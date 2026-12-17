"""Oferta proyectada de madera por plantación y por año.

La lógica: cada polígono tiene un rango de años de plantación (INFOR los
publica en tramos de 4 años) y cada especie tiene un rango de edad de cosecha.
Suponiendo ambos uniformes, la combinación da la probabilidad de que el
polígono se coseche en cada año. Esa probabilidad por el volumen a la cosecha
da la oferta esperada por año.
"""

from __future__ import annotations

from collections import defaultdict
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd

from . import supuestos as S
from .config import CRS_TRABAJO


def probabilidad_cosecha(
    ano_ini: int, ano_fin: int, edad_min: int, edad_max: int, anos: np.ndarray, reparto_atrasado: int
) -> np.ndarray:
    """Probabilidad de cosecha en cada año de `anos`.

    La masa que cae antes del primer año (plantaciones que ya debieron
    cosecharse pero siguen en pie) se reparte en los primeros
    `reparto_atrasado` años. La que cae después del horizonte se descarta.
    """
    plantacion = np.arange(ano_ini, ano_fin + 1)
    edades = np.arange(edad_min, edad_max + 1)
    conteo: dict[int, float] = defaultdict(float)
    peso = 1.0 / (len(plantacion) * len(edades))
    for p in plantacion:
        for e in edades:
            conteo[int(p + e)] += peso
    prob = np.array([conteo.get(int(a), 0.0) for a in anos])
    atrasado = sum(v for k, v in conteo.items() if k < anos[0])
    if atrasado > 0:
        n = min(reparto_atrasado, len(anos))
        prob[:n] += atrasado / n
    return prob


def cargar_pymp(ruta: Path) -> gpd.GeoDataFrame:
    g = gpd.read_file(ruta)
    g = g.to_crs(CRS_TRABAJO)
    rangos = g["apl"].map(S.rango_ano_plantacion)
    g = g[rangos.notna()].copy()
    rangos = rangos[rangos.notna()]
    g["ano_ini"] = [r[0] for r in rangos]
    g["ano_fin"] = [r[1] for r in rangos]
    g["especie"] = g["especie_t"].astype(str)
    return g


def zonas_mns(ruta) -> gpd.GeoDataFrame:
    """Lee la capa de zonas de crecimiento de pino del MNS con la zona como número."""
    z = gpd.read_file(ruta).to_crs(CRS_TRABAJO)
    campo = next(c for c in z.columns if c.lower() == "zonas")
    z["zona"] = z[campo].map(lambda v: S.ROMANOS_ZONA.get(str(v).strip().upper()) if pd.notna(v) else None)
    return z[["zona", "geometry"]]


def asignar_zona(
    plantaciones: gpd.GeoDataFrame, comunas: gpd.GeoDataFrame, campo_cod: str, zonas: gpd.GeoDataFrame
) -> gpd.GeoDataFrame:
    """Agrega la comuna y la zona de crecimiento del lugar donde está cada rodal.

    La zona sale de la capa del MNS. Si el rodal cae en una zona sin rendimiento en el
    Cuadro 21 o fuera de toda zona, toma la zona con rendimiento más cercana (IT 261, p. 36-37).
    """
    puntos = plantaciones[["geometry"]].copy()
    puntos["geometry"] = plantaciones.geometry.representative_point()

    unidos = gpd.sjoin(puntos, comunas[[campo_cod, "geometry"]].to_crs(CRS_TRABAJO), how="left", predicate="within")
    unidos = unidos[~unidos.index.duplicated(keep="first")]
    cod = unidos[campo_cod].reindex(plantaciones.index)

    usadas = zonas[zonas["zona"].isin(S.zonas_con_rendimiento())]
    dentro = gpd.sjoin(puntos, usadas, how="left", predicate="within")
    dentro = dentro[~dentro.index.duplicated(keep="first")]["zona"].reindex(plantaciones.index)
    faltan = dentro.isna()
    if faltan.any():
        cerca = gpd.sjoin_nearest(puntos[faltan], usadas, how="left")
        cerca = cerca[~cerca.index.duplicated(keep="first")]["zona"]
        dentro.loc[cerca.index] = cerca

    out = plantaciones.copy()
    out["cod_comuna"] = cod.astype("Int64")
    out["zona"] = dentro.fillna(S.ZONA_POR_DEFECTO).astype(int)
    out["zona_asimilada"] = faltan.to_numpy()
    return out


def proyectar(plantaciones: gpd.GeoDataFrame, anos: np.ndarray, campo_superficie: str = "sup_ha_disponible"):
    """Devuelve (total, aserrable): matrices [n_poligonos, n_anos] en m³ por año.

    Solo considera las especies con manejo definido en `supuestos.MANEJOS`.
    """
    n = len(plantaciones)
    total = np.zeros((n, len(anos)), dtype=np.float32)
    aserrable = np.zeros_like(total)
    cache_prob: dict[tuple, np.ndarray] = {}
    cache_vol: dict[tuple, float] = {}
    especies = plantaciones["especie"].to_numpy()
    ini = plantaciones["ano_ini"].to_numpy()
    fin = plantaciones["ano_fin"].to_numpy()
    zona = plantaciones["zona"].to_numpy()
    sup = plantaciones[campo_superficie].to_numpy(dtype=float)
    for i in range(n):
        manejo = S.MANEJOS.get(especies[i])
        if manejo is None or sup[i] <= 0:
            continue
        kp = (especies[i], ini[i], fin[i])
        if kp not in cache_prob:
            cache_prob[kp] = probabilidad_cosecha(
                int(ini[i]), int(fin[i]), manejo.edad_min, manejo.edad_max, anos, S.ANOS_REPARTO_ATRASADO
            )
        kv = (especies[i], int(zona[i]), (ini[i] + fin[i]) / 2)
        if kv not in cache_vol:
            cache_vol[kv] = S.volumen_cosecha_ha(especies[i], int(zona[i]), kv[2])
        fila = sup[i] * cache_vol[kv] * cache_prob[kp]
        total[i] = fila
        aserrable[i] = fila * manejo.fraccion_aserrable
    return total, aserrable


def superficie_por_edad(plantaciones: gpd.GeoDataFrame, ano_ref: int, especie: str = "Pinus radiata") -> dict[int, float]:
    """Superficie (ha) por edad a `ano_ref`, repartiendo cada tramo de plantación de forma uniforme."""
    sel = plantaciones[plantaciones["especie"] == especie]
    out: dict[int, float] = defaultdict(float)
    for a0, a1, ha in zip(sel["ano_ini"], sel["ano_fin"], sel["sup_ha"]):
        anos = range(int(a0), int(a1) + 1)
        for a in anos:
            out[ano_ref - a] += ha / len(anos)
    return dict(sorted(out.items()))
