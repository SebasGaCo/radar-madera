export type Minutos = 60 | 90 | 120 | 150;
export const UMBRALES: Minutos[] = [60, 90, 120, 150];
export const ANOS = [2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036];
export const REGION = 7;

export interface Aserradero {
  id: number;
  nombre: string;
  ciudad: string;
  region: number;
  rango: string;
  especies: string;
  movilidad: string;
  demanda: number;
  lon: number;
  lat: number;
  accesible60: number[];
  asignada60: number[];
  competidores60: number;
  accesible90: number[];
  asignada90: number[];
  competidores90: number;
  accesible120: number[];
  asignada120: number[];
  competidores120: number;
  accesible150: number[];
  asignada150: number[];
  competidores150: number;
}

export interface Resumen {
  anos: number[];
  umbrales: number[];
  oferta: { total: number[]; aserrable: number[] };
  generado: string;
}

/** [id, lon, lat, aserrable 2027 … 2036] */
export type Celda = [number, number, number, ...number[]];

export type Estado = "deficit" | "ajustado" | "holgado";

export const promedio = (v: number[]) => v.reduce((s, x) => s + x, 0) / (v.length || 1);

/** Promedio de los primeros cinco años (2027–2031), el período con oferta más alta. */
export const primerTramo = (v: number[]) => promedio(v.slice(0, 5));
export const segundoTramo = (v: number[]) => promedio(v.slice(5));

export const asignada = (a: Aserradero, m: Minutos) => a[`asignada${m}`];
export const accesible = (a: Aserradero, m: Minutos) => a[`accesible${m}`];
export const competidores = (a: Aserradero, m: Minutos) => a[`competidores${m}`];

/** Fracción de la demanda de trozo cubierta con oferta de terceros (promedio 2027–2031). */
export const cobertura = (a: Aserradero, m: Minutos) => primerTramo(asignada(a, m)) / a.demanda;
export const coberturaTardia = (a: Aserradero, m: Minutos) => segundoTramo(asignada(a, m)) / a.demanda;

export const estado = (c: number): Estado => (c < 0.5 ? "deficit" : c < 1 ? "ajustado" : "holgado");
export const COLOR_ESTADO: Record<Estado, string> = {
  deficit: "#D2462E",
  ajustado: "#C68A12",
  holgado: "#2D8A5F",
};
export const NOMBRE_ESTADO: Record<Estado, string> = {
  deficit: "En déficit",
  ajustado: "Ajustados",
  holgado: "Holgados",
};

/* ---------- Formatos (es-CL) ---------- */

const nf = (d = 0) => new Intl.NumberFormat("es-CL", { maximumFractionDigits: d, minimumFractionDigits: d });

export const pct = (x: number) => `${nf(0).format(Math.round(x * 100))} %`;

/** 2.294.133 → "2,3 M"; 645.000 → "645 mil"; 8.000 → "8 mil" */
export function volumen(m3: number): string {
  if (m3 >= 1_000_000) return `${nf(1).format(m3 / 1_000_000)} M`;
  if (m3 >= 1_000) return `${nf(0).format(m3 / 1_000)} mil`;
  return nf(0).format(m3);
}

/** "50.001 - 100.000" → "50–100 mil" */
export function rangoCorto(rango: string): string {
  const n = rango.match(/[\d.]+/g)?.map((s) => Number(s.replace(/\./g, ""))) ?? [];
  const mil = (x: number) => nf(0).format(Math.round(x / 1000));
  if (rango.includes("<=") && n[0]) return `hasta ${mil(n[0])} mil`;
  if (rango.includes(">") && n[0]) return `más de ${mil(n[0])} mil`;
  if (n.length === 2) return `${mil(n[0])}–${mil(n[1])} mil`;
  return rango;
}

export const tituloCiudad = (s: string) =>
  s.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());

export const deRegion = (lista: Aserradero[]) => lista.filter((a) => a.region === REGION);

export const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
