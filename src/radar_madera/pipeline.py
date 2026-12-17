"""Pipeline completo del Radar para la región piloto.

Uso:
    uv run radar-descargar      # una vez, baja el paquete base
    uv run radar-pipeline       # calcula todo y escribe web/modelo/
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from shapely.geometry import box

from . import supuestos as S
from .caminos import acercar, leer_red, tiempos
from .config import (
    ANO_INICIO,
    BBOX_MAULE,
    CELDA_M,
    CRS_TRABAJO,
    CRS_WEB,
    CRUDOS,
    HORIZONTE_ANOS,
    INTERMEDIOS,
    PROCESADOS,
    REGION_PILOTO,
    REGIONES_COMPETENCIA,
    UMBRALES_MINUTOS,
    WEB_DATOS,
    asegurar_carpetas,
)
from .oferta import asignar_zona, cargar_pymp, proyectar, superficie_por_edad, zonas_mns
from .perdidas import fraccion_perdida_hansen, fraccion_quemada

ANO_CAPA_PYMP = 2022


def _paso(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def buscar_archivo(fuente_id: str, patron: str) -> Path:
    encontrados = sorted((CRUDOS / fuente_id).rglob(patron))
    if not encontrados:
        raise FileNotFoundError(
            f"No hay '{patron}' en data/raw/{fuente_id}. Corre primero: uv run radar-descargar {fuente_id}"
        )
    return encontrados[0]


def buscar_campo(gdf: gpd.GeoDataFrame, candidatos: list[str]) -> str:
    cols = {c.lower(): c for c in gdf.columns}
    for c in candidatos:
        if c.lower() in cols:
            return cols[c.lower()]
    raise KeyError(f"Ninguno de {candidatos} está en {list(gdf.columns)}")


def cargar_comunas() -> tuple[gpd.GeoDataFrame, str]:
    com = gpd.read_file(buscar_archivo("comunas_2022", "*.shp"))
    campo = buscar_campo(com, ["codcom", "cod_comuna", "cut_com", "cut", "codigo_com", "cod_com"])
    reg = pd.to_numeric(com[buscar_campo(com, ["codreg", "cod_region"])], errors="coerce")
    com = com[reg.isin(REGIONES_COMPETENCIA)].copy()
    com[campo] = pd.to_numeric(com[campo], errors="coerce")
    return com, campo


def cargar_aserraderos() -> gpd.GeoDataFrame:
    ruta = buscar_archivo("industria_2025", "*.shp")
    g = gpd.read_file(ruta, encoding="utf-8")
    g = g[g["industria"].str.contains("serr", case=False, na=False)].copy()
    g["region"] = pd.to_numeric(g["codreg"], errors="coerce").astype("Int64")
    g = g[g["region"].isin(REGIONES_COMPETENCIA)].to_crs(CRS_TRABAJO)
    caja = gpd.GeoSeries([box(*BBOX_MAULE)], crs=CRS_WEB).to_crs(CRS_TRABAJO).iloc[0]
    g = g[g.within(caja)].copy()
    rangos_2026 = S.rangos_directorio_2026()
    ids = pd.to_numeric(g["id"], errors="coerce").astype("Int64")
    g["rango_fuente"] = ["directorio_2026" if i in rangos_2026 else "capa_2025" for i in ids]
    g["rango_pro"] = [rangos_2026.get(i, r) for i, r in zip(ids, g["rango_pro"])]
    g["capacidad_m3"] = g["rango_pro"].map(S.capacidad_m3)
    g["capacidad_m3"] = g["capacidad_m3"].fillna(g["capacidad_m3"].median())
    g["demanda_troza_m3"] = g["capacidad_m3"] * S.COEF_TROZA_ASERRADA
    return g.reset_index(drop=True)


def incendios_posteriores(desde_temporada: int) -> gpd.GeoDataFrame:
    """Polígonos de incendios de magnitud desde la temporada indicada (las descargadas)."""
    partes = []
    for t in range(desde_temporada, 2030):
        carpeta = CRUDOS / f"incendios_magnitud_{t}_{t + 1}"
        if carpeta.exists():
            for shp in carpeta.rglob("*.shp"):
                partes.append(gpd.read_file(shp).to_crs(CRS_TRABAJO)[["geometry"]])
    if not partes:
        return gpd.GeoDataFrame(geometry=[], crs=CRS_TRABAJO)
    return gpd.GeoDataFrame(pd.concat(partes, ignore_index=True), crs=CRS_TRABAJO)


def agregar_celdas(pl: gpd.GeoDataFrame, total: np.ndarray, aserrable: np.ndarray):
    pts = pl.geometry.representative_point()
    cx = np.floor(pts.x.to_numpy() / CELDA_M).astype(np.int64)
    cy = np.floor(pts.y.to_numpy() / CELDA_M).astype(np.int64)
    clave = pd.Series(list(zip(cx, cy)))
    codigos, unicos = pd.factorize(clave)
    n = len(unicos)
    agg_total = np.zeros((n, total.shape[1]), dtype=np.float64)
    agg_aserr = np.zeros_like(agg_total)
    np.add.at(agg_total, codigos, total)
    np.add.at(agg_aserr, codigos, aserrable)
    edad = ANO_INICIO - (pl["ano_ini"].to_numpy() + pl["ano_fin"].to_numpy()) / 2
    es_pino = (pl["especie"] == "Pinus radiata").to_numpy()
    ha = pl["sup_ha_disponible"].to_numpy()
    ha_pino = np.bincount(codigos, weights=ha * es_pino, minlength=n)
    ha_pino_madura = np.bincount(codigos, weights=ha * es_pino * (edad >= 18), minlength=n)
    ha_euca = np.bincount(codigos, weights=ha * pl["especie"].str.startswith("Eucalyptus").to_numpy(), minlength=n)
    xs = np.array([u[0] for u in unicos]) * CELDA_M
    ys = np.array([u[1] for u in unicos]) * CELDA_M
    celdas = gpd.GeoDataFrame(
        {"ha_pino": ha_pino, "ha_pino_madura": ha_pino_madura, "ha_eucalipto": ha_euca},
        geometry=[box(x, y, x + CELDA_M, y + CELDA_M) for x, y in zip(xs, ys)],
        crs=CRS_TRABAJO,
    )
    return celdas, agg_total, agg_aserr


def asignar_oferta(alcance: np.ndarray, demanda: np.ndarray, oferta_celdas: np.ndarray):
    """Reparte la oferta de cada celda entre los aserraderos que la alcanzan, según su demanda.

    alcance: bool [n_aserraderos, n_celdas]; demanda: [n_aserraderos]; oferta: [n_celdas, n_anos].
    Devuelve (accesible, asignada) [n_aserraderos, n_anos].
    """
    a = alcance.astype(np.float64)
    accesible = a @ oferta_celdas
    demanda_celda = demanda @ a  # demanda total que compite en cada celda
    with np.errstate(invalid="ignore", divide="ignore"):
        cuota = np.where(demanda_celda > 0, (a * demanda[:, None]) / demanda_celda[None, :], 0.0)
    asignada = cuota @ oferta_celdas
    return accesible, asignada


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Calcula el Radar de abastecimiento para el Maule")
    p.add_argument("--sin-red", action="store_true", help="omitir el cálculo de tiempos por caminos")
    a = p.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    asegurar_carpetas()
    anos = np.arange(ANO_INICIO, ANO_INICIO + HORIZONTE_ANOS)

    _paso("Cargando plantaciones de pequeños y medianos propietarios (INFOR PYMP 2022)")
    pl = cargar_pymp(buscar_archivo(f"pymp_07_{ANO_CAPA_PYMP}", "*.shp"))
    comunas, campo_cod = cargar_comunas()
    zonas = zonas_mns(buscar_archivo("mns_zonas_pino", "*.shp"))
    pl = asignar_zona(pl, comunas, campo_cod, zonas)

    _paso("Descontando cosechas e incendios no reflejados en la capa (Hansen 2001-2024 y CONAF)")
    # Una pérdida de cobertura cuenta si ocurre después de la fecha de la capa o, en rodales
    # que ya tenían 8+ años, en cualquier año: significa que fueron cosechados o quemados y la
    # capa no se actualizó. Los primeros 3 años tras plantar se ignoran (preparación del sitio).
    desde = np.maximum(pl["ano_fin"] + 3, np.minimum(ANO_CAPA_PYMP, pl["ano_fin"] + 8)).to_numpy()
    perd_hansen = fraccion_perdida_hansen(pl, buscar_archivo("hansen_lossyear", "*.tif"), desde)
    inc = incendios_posteriores(ANO_CAPA_PYMP)
    perd_fuego = fraccion_quemada(pl, inc)
    restante = (1 - perd_hansen) * (1 - perd_fuego)
    pl["frac_perdida_hansen"] = perd_hansen
    pl["frac_quemada"] = perd_fuego
    pl["sup_ha_disponible"] = pl["sup_ha"].astype(float) * restante

    _paso("Proyectando oferta por año")
    total, aserrable = proyectar(pl, anos)

    celdas, cel_total, cel_aserr = agregar_celdas(pl, total, aserrable)
    _paso(f"{len(pl):,} polígonos agregados en {len(celdas):,} celdas de {CELDA_M} m")

    aserr = cargar_aserraderos()
    _paso(f"{len(aserr)} aserraderos en el área (regiones {REGIONES_COMPETENCIA})")

    resultados_umbral: dict[int, dict] = {}
    alcance_web: dict[str, list] = {}
    if not a.sin_red:
        _paso("Leyendo red vial de OpenStreetMap (la primera vez tarda varios minutos)")
        red = leer_red(buscar_archivo("osm_chile", "*.osm.pbf"), BBOX_MAULE, cache=INTERMEDIOS / "red_maule.npz")
        _paso(f"Red: {len(red.x):,} nodos")
        cpts = celdas.geometry.centroid
        c_nodo, c_acc = acercar(red, cpts.x.to_numpy(), cpts.y.to_numpy())
        s_nodo, s_acc = acercar(red, aserr.geometry.x.to_numpy(), aserr.geometry.y.to_numpy())
        limite = float(max(UMBRALES_MINUTOS))
        _paso("Calculando tiempos de viaje aserradero → celdas")
        T = tiempos(red, s_nodo, s_acc, c_nodo, c_acc, limite)
        np.save(INTERMEDIOS / "tiempos.npy", T)
        for u in UMBRALES_MINUTOS:
            alc = T <= u
            acc, asig = asignar_oferta(alc, aserr["demanda_troza_m3"].to_numpy(dtype=float), cel_aserr)
            comp = (alc.astype(np.int32) @ alc.T.astype(np.int32)) > 0
            np.fill_diagonal(comp, False)
            resultados_umbral[u] = {"accesible": acc, "asignada": asig, "competidores": comp.sum(axis=1)}
        for i in range(len(aserr)):
            idx = np.flatnonzero(np.isfinite(T[i]))
            alcance_web[str(i)] = [[int(c), round(float(T[i, c]))] for c in idx]

    _paso("Escribiendo resultados")
    aser_out = aserr[["r_social", "ciudad", "codcom", "region", "movilidad", "rango_pro", "especies",
                      "capacidad_m3", "demanda_troza_m3", "geometry"]].copy()
    aser_out.insert(0, "id", np.arange(len(aser_out)))
    for u, r in resultados_umbral.items():
        aser_out[f"accesible_{u}"] = [json.dumps([round(float(v)) for v in fila]) for fila in r["accesible"]]
        aser_out[f"asignada_{u}"] = [json.dumps([round(float(v)) for v in fila]) for fila in r["asignada"]]
        aser_out[f"competidores_{u}"] = r["competidores"].astype(int)
    aser_out.to_crs(CRS_WEB).to_file(WEB_DATOS / "aserraderos.geojson", driver="GeoJSON")

    cel_out = celdas.copy()
    cel_out.insert(0, "id", np.arange(len(cel_out)))
    cel_out["aserrable"] = [json.dumps([round(float(v)) for v in fila]) for fila in cel_aserr]
    cel_out["total"] = [json.dumps([round(float(v)) for v in fila]) for fila in cel_total]
    cel_out["aserrable_5"] = cel_aserr[:, :5].sum(axis=1).round()
    for c in ("ha_pino", "ha_pino_madura", "ha_eucalipto"):
        cel_out[c] = cel_out[c].round(1)
    cel_out.to_crs(CRS_WEB).to_file(WEB_DATOS / "celdas.geojson", driver="GeoJSON", COORDINATE_PRECISION=5)
    with open(WEB_DATOS / "alcance.json", "w", encoding="utf-8") as f:
        json.dump(alcance_web, f, separators=(",", ":"))

    pl.drop(columns=["geometry"]).to_csv(PROCESADOS / "plantaciones_pymp.csv", index=False)

    # Validación contra INFOR: superficie de pino por edad (PYMP a dic. 2020) y totales.
    pino = pl[pl["especie"] == "Pinus radiata"]
    resumen = {
        "region": REGION_PILOTO,
        "anos": anos.tolist(),
        "umbrales_minutos": list(UMBRALES_MINUTOS),
        "plantaciones": {
            "poligonos": len(pl),
            "ha_total": round(float(pl["sup_ha"].sum())),
            "ha_pino": round(float(pino["sup_ha"].sum())),
            "ha_disponible_total": round(float(pl["sup_ha_disponible"].sum())),
            "ha_perdida_hansen": round(float((pl["sup_ha"] * pl["frac_perdida_hansen"]).sum())),
            "ha_quemada_magnitud": round(float((pl["sup_ha"] * pl["frac_quemada"]).sum())),
        },
        "oferta_region_m3": {
            "total": [round(float(v)) for v in total.sum(axis=0)],
            "aserrable": [round(float(v)) for v in aserrable.sum(axis=0)],
        },
        "superficie_pino_por_edad_2020": {str(k): round(v) for k, v in superficie_por_edad(pl, 2020).items()
                                           if 0 <= k <= 40},
        "aserraderos": len(aserr),
        "aserraderos_maule": int((aserr["region"] == REGION_PILOTO).sum()),
        "supuestos": {
            "manejos": {k: vars(v) for k, v in S.MANEJOS.items()},
            "sitios_terceros": list(S.SITIOS_TERCEROS),
            "coef_troza_aserrada": S.COEF_TROZA_ASERRADA,
            "anos_reparto_atrasado": S.ANOS_REPARTO_ATRASADO,
            "castigo_pre_1996": S.FACTOR_CASTIGO,
        },
        "generado": time.strftime("%Y-%m-%d %H:%M"),
    }
    with open(WEB_DATOS / "resumen.json", "w", encoding="utf-8") as f:
        json.dump(resumen, f, ensure_ascii=False, indent=1)
    _paso("Listo. Para el sitio: cd web, npm run datos y npm run dev")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
