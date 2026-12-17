"""Supuestos técnicos del modelo, con su fuente.

Todo número que cambie el resultado vive aquí, para poder revisarlo y
ajustarlo en un solo lugar. Cada valor indica si sale de una fuente oficial
(documento, cuadro y página) o si es un supuesto propio del modelo.

Fuente principal: INFOR (2022). Disponibilidad de madera en plantaciones de pino
radiata y eucaliptos, regiones de Valparaíso a Los Lagos, período 2021-2051.
Informe Técnico N° 261. https://doi.org/10.52904/20.500.12220/32647
(en adelante, "IT 261").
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


# Edades de cosecha: IT 261, Cuadro 27 (sección 4.8). INFOR no las distingue por
#   tipo de propietario "debido a la similitud de los valores de cosecha".
#   Pino aserrable 20-24, pulpable 18-23, podado 22-26; E. globulus 12-18; E. nitens 13-18.
# Esquema de rendimiento del pino: se usa el aserrable de 22 años (esquema 3 del Cuadro 21)
#   con su ventana 20-24. Elegir un solo esquema para todo el pino es un SUPUESTO PROPIO:
#   INFOR publica la superficie por esquema solo a nivel nacional (Cuadro 14).
# Fracción aserrable del pino (trozo aserrable + podado sobre el total de pino) para
#   pequeños y medianos propietarios: IT 261, Apéndice 5 (disponibilidad media anual por
#   tipo de propietario y producto, escenario Base 2022), cifras nacionales en m³ssc:
#     medianos: podado 41.160 + aserrable 1.303.218 + pulpable 854.851
#     pequeños: podado 22.669 + aserrable 2.129.461 + pulpable 1.313.899
#     (41.160 + 1.303.218 + 22.669 + 2.129.461) / 5.665.258 = 0,617
#   Es el valor nacional del segmento: INFOR no lo publica por región. La página 42 del
#   mismo informe atribuye la baja de raleos y podas "principalmente" a este segmento.
# Eucalipto: se cuenta como pulpable. IT 261, sección 3.2.2 (p. 41): "el objetivo
#   pulpable sigue siendo el principal destino de estas plantaciones".
FRACCION_ASERRABLE_PINO_PYMP = (41_160 + 1_303_218 + 22_669 + 2_129_461) / (
    41_160 + 1_303_218 + 854_851 + 22_669 + 2_129_461 + 1_313_899
)
MANEJOS: dict[str, Manejo] = {
    "Pinus radiata": Manejo(esquema=3, edad_min=20, edad_max=24, fraccion_aserrable=FRACCION_ASERRABLE_PINO_PYMP),
    "Eucalyptus globulus": Manejo(esquema=9, edad_min=12, edad_max=18, fraccion_aserrable=0.0),
    "Eucalyptus nitens": Manejo(esquema=10, edad_min=13, edad_max=18, fraccion_aserrable=0.0),
}

# Clase de sitio: SUPUESTO PROPIO. INFOR usa 4 clases de sitio por zona (IT 261, Cuadros 10,
# 11 y 21), pero no publica qué clase tiene cada plantación ni su distribución por tipo de
# propietario o comuna. Se usa el promedio de las dos clases centrales (2 y 3).
SITIOS_TERCEROS = (2, 3)

# Rendimiento 10% menor para plantaciones anteriores a 1996: IT 261, sección 4.7,
# aplicado por INFOR "en todos los propietarios".
ANO_CASTIGO = 1996
FACTOR_CASTIGO = 0.90

# Rodales que ya debieron cosecharse antes de 2027 y siguen en pie: INFOR los cosecha
# "solo durante los 10 primeros períodos de planificación" (IT 261, sección 4.8).
# Repartirlos en los primeros 5 años es un SUPUESTO PROPIO del radar.
ANOS_REPARTO_ATRASADO = 5

# Metros cúbicos de troza por m³ de madera aserrada, con cifras de INFOR del mismo año
# (2024) y la misma unidad de volumen que la oferta (m³ sólidos sin corteza):
#   consumo de trozas del aserrío 13.638 miles de m³ssc / producción de madera aserrada
#   7.037 miles de m³ = 1,94. INFOR, Estadísticas del sector forestal, Resumen de
#   indicadores (https://wef.infor.cl/index.php/sector-forestal).
COEF_TROZA_ASERRADA = 13_638 / 7_037

# Zonas de crecimiento: capa del Modelo Nacional de Simulación (MNS, Universidad de Concepción),
# https://mnssimulacion.cl/sobre-el-mns/. Es la zonificación que usa el IT 261 (sección 3.1 y
# Figura N° 11). El MNS tiene más zonas que las que el informe proyecta (Cuadro 21): según el
# IT 261 (p. 36-37), las plantaciones de las zonas no usadas "son asimiladas a las zonas vecinas,
# analizando caso a caso, de acuerdo a su localización específica y proximidad". El radar aplica
# esa regla con la zona usada más cercana a cada rodal (en el Maule: la zona III del valle de
# Parral y el sector sin zona de la cordillera y el valle de Curicó).
ROMANOS_ZONA = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10}

# Zona usada solo si un rodal no pudiera ubicarse en la capa (no ocurre en el Maule).
ZONA_POR_DEFECTO = 1


def zonas_con_rendimiento() -> set[int]:
    """Zonas de pino que tienen rendimiento en el Cuadro 21 del IT 261."""
    t = tabla_ima()
    return set(t.loc[t["especie"] == "Pinus radiata", "zona"].astype(int))


@lru_cache(maxsize=1)
def tabla_ima() -> pd.DataFrame:
    return pd.read_csv(REFERENCIA / "infor_ima_cuadro21.csv")


@lru_cache(maxsize=1)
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


# Rango de producción de cada aserradero: INFOR, Directorio de la Industria Forestal Chilena
# 2026 (catastro del primer cuatrimestre de 2026), cruzado con la capa industria_forestal_2025
# en data/reference/infor_directorio_2026_aserraderos.csv. Los aserraderos que no aparecen en
# el directorio conservan el rango de la capa 2025.
def rangos_directorio_2026() -> dict[int, str]:
    """id de la capa 2025 -> rango del Directorio 2026, con la notación de la capa."""
    df = pd.read_csv(REFERENCIA / "infor_directorio_2026_aserraderos.csv", dtype=str).fillna("")
    df = df[df["rango_2026"] != ""]
    notacion = {"Menor a 1.000": "<= 1.000", "Mayor a 300.000": "> 300.000"}
    return {int(i): notacion.get(r, r) for i, r in zip(df["id_capa_2025"], df["rango_2026"])}


def capacidad_m3(rango: str | None) -> float:
    """Punto medio del rango de producción anual de INFOR, en m³ de madera aserrada.

    Ejemplos: '1.001 - 3.000' -> 2000.5; '<= 1.000' -> 500; '> 300.000' -> 350000.
    Los rangos abiertos ('<= 1.000' y '> 300.000') no tienen punto medio: la mitad del
    límite y el límite + 1/6 son SUPUESTOS PROPIOS.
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
