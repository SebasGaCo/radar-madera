// Convierte la salida del pipeline (web/modelo) en los archivos compactos que usa el sitio
// (web/public/datos). Se corre después de `uv run radar-pipeline`:  npm run datos
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const entrada = join(raiz, "modelo");
const salida = join(raiz, "public", "datos");

const leer = (nombre) => JSON.parse(readFileSync(join(entrada, nombre), "utf-8"));
const escribir = (nombre, datos) => {
  const ruta = join(salida, nombre);
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, JSON.stringify(datos));
};
const redondear = (v, d = 4) => Math.round(v * 10 ** d) / 10 ** d;
const lista = (v) => (typeof v === "string" ? JSON.parse(v) : v);

// Algunas ciudades vienen sin tilde en el registro de INFOR.
const NOMBRE_CIUDAD = { Hualañe: "Hualañé", Licanten: "Licantén", Putu: "Putú" };
const ciudad = (c) => NOMBRE_CIUDAD[c] ?? c;

rmSync(salida, { recursive: true, force: true });

// Celdas de 1 km: solo las que tienen pino aserrable en algún año.
// Formato: [id, lon, lat, aserrable_2027, ..., aserrable_2036]
const resumenModelo = leer("resumen.json");
const celdas = leer("celdas.geojson");
const filas = [];
for (const f of celdas.features) {
  const aserrable = lista(f.properties.aserrable);
  if (!aserrable.some((v) => v > 0)) continue;
  const anillo = f.geometry.coordinates[0].slice(0, 4);
  const lon = anillo.reduce((s, p) => s + p[0], 0) / 4;
  const lat = anillo.reduce((s, p) => s + p[1], 0) / 4;
  filas.push([f.properties.id, redondear(lon), redondear(lat), ...aserrable.map(Math.round)]);
}
escribir("celdas.json", filas);
const conOferta = new Set(filas.map((f) => f[0]));

// Aserraderos con lo necesario para mapa, listas y fichas.
const aserraderos = leer("aserraderos.geojson").features.map((f) => {
  const p = f.properties;
  const fila = {
    id: p.id,
    nombre: p.r_social,
    ciudad: ciudad(p.ciudad),
    region: p.region,
    rango: p.rango_pro,
    especies: p.especies,
    movilidad: p.movilidad,
    demanda: Math.round(p.demanda_troza_m3),
    lon: redondear(f.geometry.coordinates[0], 5),
    lat: redondear(f.geometry.coordinates[1], 5),
  };
  for (const m of resumenModelo.umbrales_minutos) {
    fila[`accesible${m}`] = lista(p[`accesible_${m}`]);
    fila[`asignada${m}`] = lista(p[`asignada_${m}`]);
    fila[`competidores${m}`] = p[`competidores_${m}`];
  }
  return fila;
});
escribir("aserraderos.json", aserraderos);

// Alcance por aserradero: [id_celda, minutos], solo celdas con oferta.
const alcance = leer("alcance.json");
for (const [indice, pares] of Object.entries(alcance)) {
  const id = aserraderos[Number(indice)].id;
  escribir(`alcance/${id}.json`, pares.filter(([c]) => conOferta.has(c)));
}

const resumen = resumenModelo;
escribir("resumen.json", {
  anos: resumen.anos,
  umbrales: resumen.umbrales_minutos,
  oferta: resumen.oferta_region_m3,
  plantaciones: resumen.plantaciones,
  generado: resumen.generado,
});

console.log(`celdas: ${filas.length}, aserraderos: ${aserraderos.length}, alcances: ${Object.keys(alcance).length}`);
