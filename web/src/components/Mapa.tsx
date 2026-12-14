import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapaMaplibre, PaddingOptions } from "maplibre-gl";
import urlWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState } from "react";
import { ajustarEstiloBase, ESTILO_BASE } from "../lib/mapa";

interface Props {
  limites: [[number, number], [number, number]];
  relleno?: Partial<PaddingOptions>;
  /** Se llama una vez, con el estilo base cargado. */
  alCargar: (mapa: MapaMaplibre) => void;
  className?: string;
}

/** Mapa base a pantalla completa. Las capas de datos las agrega cada pantalla en `alCargar`. */
export default function Mapa({ limites, relleno, alCargar, className }: Props) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [mapa, setMapa] = useState<MapaMaplibre | null>(null);
  const alCargarRef = useRef(alCargar);
  alCargarRef.current = alCargar;

  useEffect(() => {
    let cancelado = false;
    let instancia: MapaMaplibre | undefined;
    import("maplibre-gl").then(({ Map, AttributionControl, setWorkerUrl }) => {
      // El worker se empaqueta aparte y se indica su dirección: MapLibre no lo encuentra solo tras compilar.
      setWorkerUrl(urlWorker);
      if (cancelado || !contenedor.current) return;
      // En pantallas angostas el panel es una hoja inferior: el mapa se encuadra arriba de ella.
      const movil = window.innerWidth <= 760;
      const padding = movil
        ? { top: 80, left: 16, right: 16, bottom: Math.round(window.innerHeight * 0.55) }
        : { top: 40, bottom: 40, left: 40, right: 40, ...relleno };
      instancia = new Map({
        container: contenedor.current,
        style: ESTILO_BASE,
        bounds: limites,
        fitBoundsOptions: { padding },
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      });
      instancia.touchZoomRotate.disableRotation();
      instancia.addControl(new AttributionControl({ compact: true }), "bottom-left");
      instancia.on("load", () => {
        if (cancelado || !instancia) return;
        if (import.meta.env.DEV) (window as unknown as { mapa: MapaMaplibre }).mapa = instancia;
        ajustarEstiloBase(instancia);
        // La atribución parte plegada (ícono "i"); se despliega al tocarla.
        contenedor.current
          ?.querySelector(".maplibregl-ctrl-attrib")
          ?.classList.remove("maplibregl-compact-show");
        alCargarRef.current(instancia);
        setMapa(instancia);
      });
    });
    return () => {
      cancelado = true;
      instancia?.remove();
    };
    // El mapa se crea una sola vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div ref={contenedor} className={`mapa ${className ?? ""}`} />
      <div className="zoom flotante controles-zoom" aria-label="Zoom">
        <button type="button" aria-label="Acercar" onClick={() => mapa?.zoomIn()}>
          +
        </button>
        <button type="button" aria-label="Alejar" onClick={() => mapa?.zoomOut()}>
          −
        </button>
      </div>
    </>
  );
}
