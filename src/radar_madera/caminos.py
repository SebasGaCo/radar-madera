"""Red vial de OpenStreetMap y tiempos de viaje de camión.

Se lee el extracto .osm.pbf con DuckDB (extensión spatial), se arma un grafo
no dirigido de caminos dentro de una caja y se calculan tiempos mínimos con
Dijkstra (scipy).
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd
from pyproj import Transformer
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

from .config import CRS_TRABAJO

# Velocidad de un camión forestal cargado por tipo de camino (km/h).
# Supuesto v0: valores conservadores para camiones de 45 t; caminos de tierra
# y forestales (track) lentos.
VELOCIDAD_KMH = {
    "motorway": 80, "motorway_link": 50, "trunk": 70, "trunk_link": 45,
    "primary": 60, "primary_link": 40, "secondary": 50, "secondary_link": 35,
    "tertiary": 40, "tertiary_link": 30, "unclassified": 30, "residential": 25,
    "living_street": 15, "service": 15, "track": 15, "road": 25,
}
# Velocidad para llegar desde el centro de la plantación al camino más cercano (en línea recta).
VELOCIDAD_ACCESO_KMH = 10.0


@dataclass
class Red:
    x: np.ndarray  # coordenadas de nodos en CRS_TRABAJO
    y: np.ndarray
    grafo: csr_matrix  # pesos en minutos
    arbol: cKDTree


def leer_red(ruta_pbf: Path, bbox: tuple[float, float, float, float], cache: Path | None = None) -> Red:
    """Lee caminos con `highway` dentro de bbox (oeste, sur, este, norte) y arma el grafo."""
    if cache is not None and cache.exists():
        z = np.load(cache)
        return _armar_red(z["x"], z["y"], z["u"], z["v"], z["minutos"])

    w, s, e, n = bbox
    tipos = ", ".join(f"'{t}'" for t in VELOCIDAD_KMH)
    con = duckdb.connect()
    con.execute("INSTALL spatial; LOAD spatial;")
    con.execute("SET threads TO 4;")
    p = str(ruta_pbf).replace("\\", "/")
    con.execute(
        f"""
        CREATE TEMP TABLE nodos AS
        SELECT id, lon, lat FROM ST_ReadOSM('{p}')
        WHERE kind = 'node' AND lat BETWEEN {s} AND {n} AND lon BETWEEN {w} AND {e};
        """
    )
    con.execute(
        f"""
        CREATE TEMP TABLE vias AS
        SELECT id, tags['highway'] AS hw, refs FROM ST_ReadOSM('{p}')
        WHERE kind = 'way' AND tags['highway'] IN ({tipos});
        """
    )
    tramos = con.execute(
        """
        WITH r AS (
            SELECT v.id AS via, v.hw, unnest(v.refs) AS nodo, generate_subscripts(v.refs, 1) AS pos FROM vias v
        ),
        p AS (
            SELECT r.via, r.hw, r.pos, n.id AS nodo, n.lon, n.lat
            FROM r JOIN nodos n ON n.id = r.nodo
        )
        SELECT a.hw, a.nodo AS u, b.nodo AS v, a.lon AS lon1, a.lat AS lat1, b.lon AS lon2, b.lat AS lat2
        FROM p a JOIN p b ON a.via = b.via AND b.pos = a.pos + 1
        """
    ).df()
    con.close()
    if tramos.empty:
        raise RuntimeError("No se encontraron caminos en la caja indicada")

    tr = Transformer.from_crs("EPSG:4326", CRS_TRABAJO, always_xy=True)
    x1, y1 = tr.transform(tramos["lon1"].to_numpy(), tramos["lat1"].to_numpy())
    x2, y2 = tr.transform(tramos["lon2"].to_numpy(), tramos["lat2"].to_numpy())
    largo_m = np.hypot(x2 - x1, y2 - y1)
    vel = tramos["hw"].map(VELOCIDAD_KMH).fillna(20).to_numpy()
    minutos = largo_m / 1000 / vel * 60

    ids = pd.Index(pd.unique(np.concatenate([tramos["u"].to_numpy(), tramos["v"].to_numpy()])))
    u = ids.get_indexer(tramos["u"])
    v = ids.get_indexer(tramos["v"])
    x = np.zeros(len(ids))
    y = np.zeros(len(ids))
    x[u], y[u] = x1, y1
    x[v], y[v] = x2, y2
    if cache is not None:
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(cache, x=x, y=y, u=u, v=v, minutos=minutos)
    return _armar_red(x, y, u, v, minutos)


def _armar_red(x, y, u, v, minutos) -> Red:
    n = len(x)
    m = coo_matrix((np.concatenate([minutos, minutos]), (np.concatenate([u, v]), np.concatenate([v, u]))),
                   shape=(n, n)).tocsr()
    # Quedarse con el componente conectado más grande para evitar islas.
    _, etiqueta = connected_components(m, directed=False)
    mayor = np.bincount(etiqueta).argmax()
    keep = np.flatnonzero(etiqueta == mayor)
    m = m[keep][:, keep]
    return Red(x=x[keep], y=y[keep], grafo=m, arbol=cKDTree(np.column_stack([x[keep], y[keep]])))


def acercar(red: Red, x: np.ndarray, y: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Nodo más cercano y minutos de acceso en línea recta para cada punto."""
    dist, idx = red.arbol.query(np.column_stack([x, y]))
    return idx, dist / 1000 / VELOCIDAD_ACCESO_KMH * 60


def tiempos(red: Red, origenes_nodo: np.ndarray, origenes_acceso: np.ndarray,
            destinos_nodo: np.ndarray, destinos_acceso: np.ndarray, limite: float, lote: int = 16) -> np.ndarray:
    """Matriz [n_origenes, n_destinos] de minutos de viaje (inf si supera `limite`)."""
    out = np.full((len(origenes_nodo), len(destinos_nodo)), np.inf, dtype=np.float32)
    for i in range(0, len(origenes_nodo), lote):
        nodos = origenes_nodo[i:i + lote]
        d = dijkstra(red.grafo, directed=False, indices=nodos, limit=limite)
        t = d[:, destinos_nodo] + origenes_acceso[i:i + lote, None] + destinos_acceso[None, :]
        t[t > limite] = np.inf
        out[i:i + lote] = t
    return out
