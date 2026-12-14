"""Rutas, sistemas de referencia y parámetros generales del proyecto."""

from __future__ import annotations

from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
DATOS = RAIZ / "data"
CRUDOS = DATOS / "raw"
INTERMEDIOS = DATOS / "interim"
PROCESADOS = DATOS / "processed"
REFERENCIA = DATOS / "reference"
WEB_DATOS = RAIZ / "web" / "modelo"

# Las capas de INFOR y CONAF del Maule vienen en UTM 19S (WGS84).
CRS_TRABAJO = "EPSG:32719"
CRS_WEB = "EPSG:4326"

REGION_PILOTO = 7  # Región del Maule
# Regiones vecinas cuyos aserraderos compiten por la misma madera.
REGIONES_COMPETENCIA = (6, 7, 16)

# Caja (lon/lat) que cubre el Maule con un margen de ~30 km para no cortar
# caminos ni aserraderos de borde.
BBOX_MAULE = (-72.95, -36.75, -70.25, -34.55)  # (oeste, sur, este, norte)

# Año desde el que se proyecta la oferta y largo del horizonte.
ANO_INICIO = 2027
HORIZONTE_ANOS = 10

# Umbrales de tiempo de viaje de camión (minutos) para zonas de abastecimiento.
UMBRALES_MINUTOS = (60, 90, 120, 150)

# Tamaño de celda (m) para agregar la oferta en el visor web.
CELDA_M = 1000


def asegurar_carpetas() -> None:
    for carpeta in (CRUDOS, INTERMEDIOS, PROCESADOS, WEB_DATOS):
        carpeta.mkdir(parents=True, exist_ok=True)
