"""Supuestos técnicos del modelo, con su fuente.

Todo número que cambie el resultado vive aquí, para poder revisarlo y
ajustarlo en un solo lugar.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache

import pandas as pd

from .config import REFERENCIA


@dataclass(frozen=True)
class Manejo:
    """Cómo se proyecta una especie: esquema de rendimiento INFOR y rango de edad de cosecha."""

    esquema: int  # esquema del Cuadro 21 de INFOR
    edad_min: int  # rango de edad de cosecha (Cuadro 27 de INFOR)
    edad_max: int
    fraccion_aserrable: float  # parte del volumen que sirve a un aserradero


# Edades de cosecha: INFOR (2022), Informe Técnico 261, Cuadro 27.
#   pino aserrable 20-24, pulpable 18-23, podado 22-26; E. globulus 12-18; E. nitens 13-18.
# Para terceros (pequeños y medianos propietarios) se usa el esquema aserrable
# de 22 años y una ventana 20-24, que es el manejo intermedio.
# La fracción aserrable de pino: a nivel nacional INFOR proyecta 1,8 M m³ podado +
# 14,9 M m³ aserrable de 24,5 M m³ de pino (68%). Para terceros, con menos manejo,
# se supone 60%. El eucalipto se considera pulpable.
MANEJOS: dict[str, Manejo] = {
    "Pinus radiata": Manejo(esquema=3, edad_min=20, edad_max=24, fraccion_aserrable=0.60),
    "Eucalyptus globulus": Manejo(esquema=9, edad_min=12, edad_max=18, fraccion_aserrable=0.0),
    "Eucalyptus nitens": Manejo(esquema=10, edad_min=13, edad_max=18, fraccion_aserrable=0.0),
}

# Clase de sitio supuesta para terceros: promedio de los sitios 2 y 3 (de 1 = mejor a 4 = peor).
SITIOS_TERCEROS = (2, 3)

# INFOR castiga 10% el rendimiento de plantaciones anteriores a 1996 (menos tecnología).
ANO_CASTIGO = 1996
FACTOR_CASTIGO = 0.90

# Lo que ya debió cosecharse antes del inicio y sigue en pie se reparte en los
# primeros años del horizonte (INFOR hace algo similar con los rodales antiguos).
ANOS_REPARTO_ATRASADO = 5

# Metros cúbicos de troza por m³ de madera aserrada. INFOR: el aserrío consumió
# 13,9 M m³ de trozas de pino en 2025 y la producción de madera aserrada fue de
# 6,9 M m³ en 2023 (Boletín 202), lo que da cerca de 2,0.
COEF_TROZA_ASERRADA = 2.0

# Zona de crecimiento por defecto cuando una plantación cae fuera de las comunas mapeadas.
ZONA_POR_DEFECTO = 1


@lru_cache(maxsize=1)
def tabla_ima() -> pd.DataFrame:
    return pd.read_csv(REFERENCIA / "infor_ima_cuadro21.csv")


@lru_cache(maxsize=1)
def zonas_por_comuna() -> dict[int, int]:
    df = pd.read_csv(REFERENCIA / "zonas_crecimiento_maule.csv")
    return dict(zip(df["cod_comuna"].astype(int), df["zona"].astype(int)))


def volumen_cosecha_ha(especie: str, zona: int, ano_plantacion: float) -> float:
    """m³/ha a la cosecha según INFOR: IMA promedio de los sitios supuestos × edad del esquema."""
    manejo = MANEJOS[especie]
    t = tabla_ima()
    filas = t[(t["esquema"] == manejo.esquema) & (t["zona"] == zona) & (t["sitio"].isin(SITIOS_TERCEROS))]
    if filas.empty:
        filas = t[
            (t["esquema"] == manejo.esquema)
            & (t["zona"] == ZONA_POR_DEFECTO)
            & (t["sitio"].isin(SITIOS_TERCEROS))
        ]
    ima = float(filas["ima_m3_ha_ano"].mean())
    edad = int(filas["edad_referencia"].iloc[0])
    volumen = ima * edad
    if ano_plantacion < ANO_CASTIGO:
        volumen *= FACTOR_CASTIGO
    return volumen


_NUM = re.compile(r"[\d.]+")


def capacidad_m3(rango: str | None) -> float:
    """Punto medio del rango de producción anual de INFOR, en m³ de madera aserrada.

    Ejemplos: '1.001 - 3.000' -> 2000.5; '<= 1.000' -> 500; '> 300.000' -> 350000.
    """
    if not rango:
        return float("nan")
    numeros = [float(n.replace(".", "")) for n in _NUM.findall(rango) if n.strip(".")]
    if not numeros:
        return float("nan")
    texto = rango.strip()
    if texto.startswith("<"):
        return numeros[0] / 2
    if texto.startswith(">"):
        return numeros[0] * 7 / 6
    if len(numeros) >= 2:
        return (numeros[0] + numeros[1]) / 2
    return numeros[0]


def rango_ano_plantacion(apl: str) -> tuple[int, int] | None:
    """'2003 - 2006' -> (2003, 2006)."""
    numeros = [int(n) for n in re.findall(r"\d{4}", apl or "")]
    if not numeros:
        return None
    return min(numeros), max(numeros)
