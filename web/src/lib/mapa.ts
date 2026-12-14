import type { Map as MapaMaplibre, StyleSpecification } from "maplibre-gl";
import type { Aserradero, Celda } from "./datos";

export const ESTILO_BASE = "https://tiles.openfreemap.org/styles/positron";

/** Primera capa de rótulos del estilo base: los datos se dibujan debajo de ella. */
export const CAPA_ROTULOS = "waterway_line_label";

export const VISTA_MAULE = {
  bounds: [
    [-72.9, -36.6],
    [-70.4, -34.75],
  ] as [[number, number], [number, number]],
};

export const RAMPA_OFERTA = ["#CFE2DE", "#97C4BD", "#559E99", "#21707A", "#0C4254"];

/** Suaviza el estilo base para que los datos manden. */
export function ajustarEstiloBase(mapa: MapaMaplibre) {
  const estilo = mapa.getStyle() as StyleSpecification;
  for (const capa of estilo.layers) {
    if (capa.id === "background") mapa.setPaintProperty(capa.id, "background-color", "#F2F1ED");
    if (capa.id === "water") mapa.setPaintProperty(capa.id, "fill-color", "#D3D6D8");
    if (capa.id === "landcover_wood" || capa.id === "park") mapa.setLayoutProperty(capa.id, "visibility", "none");
  }
}

/** Celdas de 1 km como cuadrados alrededor de su centro. */
export function celdasGeoJSON(celdas: Celda[], propiedades: (c: Celda) => Record<string, number>) {
  const medioLat = 0.0045;
  return {
    type: "FeatureCollection" as const,
    features: celdas.map((c) => {
      const [id, lon, lat] = c;
      const medioLon = medioLat / Math.cos((lat * Math.PI) / 180);
      return {
        type: "Feature" as const,
        id,
        properties: propiedades(c),
        geometry: {
          type: "Polygon" as const,
          coordinates: [
            [
              [lon - medioLon, lat - medioLat],
              [lon + medioLon, lat - medioLat],
              [lon + medioLon, lat + medioLat],
              [lon - medioLon, lat + medioLat],
              [lon - medioLon, lat - medioLat],
            ],
          ],
        },
      };
    }),
  };
}

export function aserraderosGeoJSON<T extends Pick<Aserradero, "id" | "lon" | "lat">>(
  lista: T[],
  propiedades: (a: T) => Record<string, unknown>,
) {
  return {
    type: "FeatureCollection" as const,
    features: lista.map((a) => ({
      type: "Feature" as const,
      id: a.id,
      properties: { id: a.id, ...propiedades(a) },
      geometry: { type: "Point" as const, coordinates: [a.lon, a.lat] },
    })),
  };
}

/** Cortes por cuantiles para la rampa de 5 clases. */
export function cortes(valores: number[], q = [0.3, 0.55, 0.75, 0.9]) {
  const v = valores.filter((x) => x > 0).sort((a, b) => a - b);
  return q.map((p) => v[Math.min(v.length - 1, Math.floor(p * v.length))]);
}

export function expresionRampa(propiedad: string, limites: number[]) {
  return [
    "step",
    ["get", propiedad],
    RAMPA_OFERTA[0],
    limites[0],
    RAMPA_OFERTA[1],
    limites[1],
    RAMPA_OFERTA[2],
    limites[2],
    RAMPA_OFERTA[3],
    limites[3],
    RAMPA_OFERTA[4],
  ];
}

export async function cargarJSON<T>(ruta: string): Promise<T> {
  const r = await fetch(ruta);
  if (!r.ok) throw new Error(`No se pudo cargar ${ruta}`);
  return r.json() as Promise<T>;
}
