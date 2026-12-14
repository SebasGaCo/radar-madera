# Radar de abastecimiento de madera

Estima **cuánta madera de plantaciones de terceros llega a edad de cosecha cada año alrededor de cada aserradero**, y cuántos aserraderos compiten por ella. Usa solo datos públicos. El piloto es la **Región del Maule**.

Está pensado para pymes aserraderas, que compran trozas a pequeños y medianos propietarios y no tienen un área de planificación como las grandes empresas.

## Qué responde

- ¿Cuánta madera aserrable de terceros madura en los próximos 10 años a 60, 90, 120 o 150 minutos de camión de mi aserradero?
- ¿Cuántos aserraderos alcanzan esa misma madera y qué parte me correspondería según mi tamaño?
- ¿Qué aserraderos del Maule tienen su abastecimiento más ajustado?

## Cómo correrlo

Requiere [uv](https://docs.astral.sh/uv/) con Python 3.12 para el modelo y Node.js 22 o superior para el sitio. En Windows usa el `tar.exe` del sistema para abrir los `.rar`.

1. Baja el paquete base, unos 530 MB, a `data/raw/`:

   ```powershell
   uv run radar-descargar
   ```

2. Calcula todo y escribe `web/modelo/`. La primera vez lee los caminos de OpenStreetMap y tarda varios minutos:

   ```powershell
   uv run radar-pipeline
   ```

3. Pasa esa salida a los archivos compactos del sitio (`web/public/datos/`, que sí se versionan) y abre el sitio en <http://localhost:4321>:

   ```powershell
   cd web
   npm install
   npm run datos
   npm run dev
   ```

4. Para publicar, `npm run build` deja el sitio estático en `web/dist/`, y `npx wrangler deploy` lo sube a Cloudflare según `web/wrangler.jsonc`.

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
| `web/` | Sitio en Astro con islas de React y MapLibre: Panorama, Ficha de cada aserradero y Explorador |
| `web/scripts/preparar-datos.mjs` | Pasa la salida del modelo (`web/modelo/`, no versionada) a `web/public/datos/` |
| `docs/metodologia.md` | Método, supuestos, validación y limitaciones |

## Estado

Versión 0 (diciembre de 2026). Ver [docs/metodologia.md](docs/metodologia.md) para lo que el modelo hace y no hace todavía.
