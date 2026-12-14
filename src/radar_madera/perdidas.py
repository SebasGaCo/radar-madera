"""Descuenta de cada plantación lo cosechado o quemado después de la fecha de la capa.

Usa dos fuentes:
- Hansen Global Forest Change: año de pérdida de cobertura por píxel de 30 m.
  En una plantación, una pérdida suele ser cosecha (tala rasa) o incendio.
- Polígonos de incendios de magnitud de CONAF, para las temporadas que Hansen
  todavía no cubre.
"""

from __future__ import annotations

from pathlib import Path

import geopandas as gpd
import numpy as np
import rasterio
import shapely
from rasterio.features import rasterize
from rasterio.windows import from_bounds


def fraccion_perdida_hansen(plantaciones: gpd.GeoDataFrame, ruta_lossyear: Path, desde_ano) -> np.ndarray:
    """Fracción de píxeles de cada polígono con pérdida en `desde_ano` o después.

    `desde_ano` puede ser un año único o un arreglo con un año por polígono.
    """
    desde = np.broadcast_to(np.asarray(desde_ano) - 2000, (len(plantaciones),))  # Hansen: 2001 = 1
    with rasterio.open(ruta_lossyear) as src:
        g = plantaciones.to_crs(src.crs)
        w = from_bounds(*g.total_bounds, transform=src.transform).round_offsets().round_lengths()
        loss = src.read(1, window=w)
        transform = src.window_transform(w)
    ids = np.arange(1, len(g) + 1, dtype=np.int32)
    etiquetas = rasterize(
        zip(g.geometry, ids), out_shape=loss.shape, transform=transform, fill=0, dtype="int32", all_touched=False
    )
    total = np.bincount(etiquetas.ravel(), minlength=len(g) + 1)
    umbral = np.concatenate([[np.iinfo(np.int32).max], desde])[etiquetas.ravel()]
    con_perdida = (loss.ravel() >= umbral) & (loss.ravel() > 0)
    perdida = np.bincount(etiquetas.ravel(), weights=con_perdida, minlength=len(g) + 1)
    with np.errstate(invalid="ignore", divide="ignore"):
        frac = np.where(total > 0, perdida / np.maximum(total, 1), 0.0)
    return frac[1:]


def fraccion_quemada(plantaciones: gpd.GeoDataFrame, incendios: gpd.GeoDataFrame) -> np.ndarray:
    """Fracción del área de cada polígono que cae dentro de los incendios dados."""
    frac = np.zeros(len(plantaciones))
    if incendios.empty:
        return frac
    geoms_p = plantaciones.geometry.make_valid().to_numpy()
    inc = incendios.to_crs(plantaciones.crs).geometry.make_valid()
    # Solo se cruzan los pares cuyas cajas se tocan; luego se une el fuego por plantación
    # (incendios de temporadas distintas pueden superponerse).
    ip, ii = inc.sindex.query(geoms_p, predicate="intersects")
    if len(ip) == 0:
        return frac
    inc_arr = inc.to_numpy()
    for i in np.unique(ip):
        fuego = shapely.union_all(inc_arr[ii[ip == i]])
        area = geoms_p[i].area
        if area > 0:
            frac[i] = min(1.0, shapely.intersection(geoms_p[i], fuego).area / area)
    return frac
