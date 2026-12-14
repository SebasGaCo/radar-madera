# Radar de abastecimiento de madera

Estima **cuánta madera de plantaciones de terceros llega a edad de cosecha cada año alrededor de cada aserradero**, y cuántos aserraderos compiten por ella. Usa solo datos públicos. El piloto es la **Región del Maule**.

Está pensado para pymes aserraderas, que compran trozas a pequeños y medianos propietarios y no tienen un área de planificación como las grandes empresas.

## Qué responde

- ¿Cuánta madera aserrable de terceros madura en los próximos 10 años a 60, 90 o 120 minutos de camión de mi aserradero?
- ¿Cuántos aserraderos alcanzan esa misma madera y qué parte me correspondería según mi tamaño?
- ¿Qué aserraderos del Maule tienen su abastecimiento más ajustado?

## Cómo correrlo

Requiere [uv](https://docs.astral.sh/uv/) y Python 3.12. En Windows usa el `tar.exe` del sistema para abrir los `.rar`.

1. Baja el paquete base, unos 530 MB, a `data/raw/`:

   ```powershell
   uv run radar-descargar
   ```

2. Calcula todo y escribe `web/data/`. La primera vez lee los caminos de OpenStreetMap y tarda varios minutos:

   ```powershell
   uv run radar-pipeline
   ```

3. Abre el visor en <http://localhost:8000>:

   ```powershell
   uv run python -m http.server -d web 8000
   ```

Otros comandos:

- `uv run radar-descargar --lista` muestra el catálogo completo de fuentes.
- `uv run radar-pipeline --sin-red` calcula sin tiempos de viaje.
- `uv run pytest` corre las pruebas.

## Estructura

| Ruta | Contenido |
|---|---|
| `src/radar_madera/fuentes.py` | Catálogo de fuentes con URL de descarga |
| `src/radar_madera/descarga.py` | Descarga y descompresión reproducible |
| `src/radar_madera/supuestos.py` | Todos los supuestos numéricos con su fuente |
| `src/radar_madera/oferta.py` | Proyección de cosecha por plantación y año |
| `src/radar_madera/perdidas.py` | Descuento de cosechas e incendios con Hansen y CONAF |
| `src/radar_madera/caminos.py` | Red vial OSM y tiempos de viaje de camión |
| `src/radar_madera/pipeline.py` | Orquesta todo y escribe los datos del visor |
| `data/reference/` | Tablas pequeñas extraídas de INFOR (versionadas) |
| `data/raw/`, `data/interim/`, `data/processed/` | Datos descargados y generados (no versionados) |
| `web/` | Visor estático con MapLibre |
| `docs/metodologia.md` | Método, supuestos, validación y limitaciones |

## Estado

Versión 0 (diciembre de 2026). Ver [docs/metodologia.md](docs/metodologia.md) para lo que el modelo hace y no hace todavía.
