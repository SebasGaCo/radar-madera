"""Catálogo de fuentes de datos públicas usadas por el Radar.

Cada fuente indica de dónde se descarga, qué trae y si forma parte del
paquete base (lo mínimo para correr el modelo del Maule).
"""

from __future__ import annotations

from dataclasses import dataclass

IDE = "https://ide.minagri.gob.cl/wp-content/uploads/DESCARGAS/CAPAS"


@dataclass(frozen=True)
class Fuente:
    id: str
    url: str
    descripcion: str
    proveedor: str
    base: bool = False
    tamano_mb: float | None = None


FUENTES: dict[str, Fuente] = {}


def _agregar(f: Fuente) -> None:
    FUENTES[f.id] = f


# --- Plantaciones de pequeños y medianos propietarios (INFOR) -------------
_PYMP_URLS = {
    2015: f"{IDE}/BIOTA/Pymp_07_2015v2.zip",
    2016: f"{IDE}/BIOTA/Pymp_07_2016.zip",
    2017: f"{IDE}/BIOTA/pymp_07_2017.rar",
    2018: f"{IDE}/BIOTA/pymp_07_2018.rar",
    2019: f"{IDE}/BIOTA/pymp_07_2019.rar",
    2020: f"{IDE}/BIOTA/PYMP/pymp_07_2020_des_pub.rar",
    2021: f"{IDE}/BIOTA/PYMP/pymp_07_2021.rar",
    2022: f"{IDE}/BIOTA/PYMP/pymp_07_2022.rar",
}
for _ano, _url in _PYMP_URLS.items():
    _agregar(
        Fuente(
            id=f"pymp_07_{_ano}",
            url=_url,
            descripcion=f"Plantaciones de pequeños y medianos propietarios del Maule, actualización {_ano}",
            proveedor="INFOR vía IDE Minagri",
            base=_ano == 2022,
            tamano_mb=38 if _ano == 2022 else None,
        )
    )

# --- Mapa industrial forestal (INFOR) --------------------------------------
_INDUSTRIA_URLS = {
    2019: "industria_forestal_2019.rar",
    2020: "industria_forestal_2020.rar",
    2021: "industria_forestal_2021.rar",
    2022: "industria_forestal_2022.rar",
    2023: "industria_forestal_2023_des_pub.rar",
    2024: "industria_forestal_2024.rar",
    2025: "industria_forestal_2025.rar",
}
for _ano, _archivo in _INDUSTRIA_URLS.items():
    _agregar(
        Fuente(
            id=f"industria_{_ano}",
            url=f"{IDE}/ECONOMIA/MAPA_INDUSTRIAL_INFOR/{_archivo}",
            descripcion=f"Plantas de la industria forestal primaria con ubicación, {_ano}",
            proveedor="INFOR vía IDE Minagri",
            base=_ano == 2025,
            tamano_mb=0.1,
        )
    )

# --- Incendios (CONAF) ------------------------------------------------------
for _t in range(2013, 2025):
    _temp = f"{_t}_{_t + 1}"
    _agregar(
        Fuente(
            id=f"incendios_magnitud_{_temp}",
            url=f"{IDE}/DESASTRES/INCENDIOS_FORESTALES_CONAF/if_magnitud_{_temp}.rar",
            descripcion=f"Polígonos de incendios de magnitud, temporada {_temp.replace('_', '-')}",
            proveedor="CONAF vía IDE Minagri",
            base=_t >= 2022,
        )
    )
for _t in range(2010, 2025):
    _temp = f"{_t}_{_t + 1}"
    _agregar(
        Fuente(
            id=f"incendios_temporada_{_temp}",
            url=f"{IDE}/DESASTRES/INCENDIOS_FORESTALES_CONAF/if_temporada_{_temp}.rar",
            descripcion=f"Puntos de incendios con superficie quemada por tipo, temporada {_temp.replace('_', '-')}",
            proveedor="CONAF vía IDE Minagri",
        )
    )

# --- Zonas de crecimiento (Modelo Nacional de Simulación) ------------------
_agregar(
    Fuente(
        id="mns_zonas_pino",
        url="https://mnssimulacion.cl/maps/zonas/zonaspino_shape.zip",
        descripcion="Zonas de crecimiento de pino radiata (las de la Figura N° 11 del Informe Técnico 261 de INFOR)",
        proveedor="Modelo Nacional de Simulación, Universidad de Concepción",
        base=True,
        tamano_mb=0.2,
    )
)

# --- Límites, uso de suelo y otras capas ------------------------------------
_agregar(
    Fuente(
        id="comunas_2022",
        url=f"{IDE}/LIMITES/DIVA_ODEPA/chile_comupol_2022.rar",
        descripcion="Polígonos comunales de Chile, 2022",
        proveedor="ODEPA vía IDE Minagri",
        base=True,
        tamano_mb=63,
    )
)
_agregar(
    Fuente(
        id="snaspe_2016",
        url=f"{IDE}/MEDIO_AMBIENTE/AREAS_SILVESTRES_CONAF/limite_snaspe_2016.zip",
        descripcion="Áreas silvestres protegidas del Estado (SNASPE), 2016",
        proveedor="CONAF vía IDE Minagri",
    )
)
_agregar(
    Fuente(
        id="catastro_07_2024",
        url=f"{IDE}/PLANIFICACION_CATASTRAL/CATASTRO_CONAF/cbn_07reg_2024.rar",
        descripcion="Catastro de vegetación y uso de la tierra del Maule, 2024",
        proveedor="CONAF vía IDE Minagri",
        tamano_mb=363,
    )
)
_agregar(
    Fuente(
        id="cambio_uso_07_2001_2023",
        url=f"{IDE}/PLANIFICACION_CATASTRAL/CAMBIO_USO_TIERRA_CONAF/cut_2001_2023_r07.rar",
        descripcion="Cambio de uso de la tierra del Maule, 2001-2023",
        proveedor="CONAF vía IDE Minagri",
        tamano_mb=281,
    )
)
_agregar(
    Fuente(
        id="bonificaciones_forestacion_2000_2011",
        url=f"{IDE}/ECONOMIA/BONIFICACIONES_CONAF/bonificaciones_forestacion_dl_701_2000_2011.rar",
        descripcion="Predios bonificados por forestación DL 701, 2000-2011",
        proveedor="CONAF vía IDE Minagri",
        tamano_mb=19,
    )
)

# --- Satélite y caminos -----------------------------------------------------
_agregar(
    Fuente(
        id="hansen_lossyear",
        url=(
            "https://storage.googleapis.com/earthenginepartners-hansen/GFC-2024-v1.12/"
            "Hansen_GFC-2024-v1.12_lossyear_30S_080W.tif"
        ),
        descripcion="Año de pérdida de cobertura arbórea 2001-2024 (tile 30S 80W, cubre el Maule)",
        proveedor="Hansen et al. / Universidad de Maryland",
        base=True,
        tamano_mb=34,
    )
)
_agregar(
    Fuente(
        id="osm_chile",
        url="https://download.geofabrik.de/south-america/chile-latest.osm.pbf",
        descripcion="Extracto de OpenStreetMap de Chile (caminos)",
        proveedor="OpenStreetMap vía Geofabrik",
        base=True,
        tamano_mb=354,
    )
)


def fuentes_base() -> list[Fuente]:
    return [f for f in FUENTES.values() if f.base]
