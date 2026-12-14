// Visor del Radar de abastecimiento de madera.
// Lee los archivos que genera `uv run radar-pipeline` en web/data/.

const fmt = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });
const fmtM = (v) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString("es-CL", { maximumFractionDigits: 1 })} M` : fmt.format(v));
const $ = (id) => document.getElementById(id);

const estado = { umbral: null, seleccionado: null };

const [resumen, celdas, aserraderos, alcance] = await Promise.all([
  fetch("data/resumen.json").then((r) => r.json()),
  fetch("data/celdas.geojson").then((r) => r.json()),
  fetch("data/aserraderos.geojson").then((r) => r.json()),
  fetch("data/alcance.json").then((r) => r.json()).catch(() => ({})),
]);

const anos = resumen.anos;
const umbrales = resumen.umbrales_minutos;
estado.umbral = umbrales.includes(90) ? 90 : umbrales[0];
for (const f of aserraderos.features) {
  for (const u of umbrales) {
    for (const k of ["accesible", "asignada"]) {
      const v = f.properties[`${k}_${u}`];
      f.properties[`${k}_${u}`] = typeof v === "string" ? JSON.parse(v) : v;
    }
  }
}
$("generado").textContent = `Generado: ${resumen.generado}`;

// --- Control de umbral -------------------------------------------------------
const seg = $("umbral");
for (const u of umbrales) {
  const b = document.createElement("button");
  b.type = "button";
  b.role = "radio";
  b.textContent = `${u} min`;
  b.setAttribute("aria-checked", String(u === estado.umbral));
  b.addEventListener("click", () => {
    estado.umbral = u;
    for (const x of seg.children) x.setAttribute("aria-checked", String(x === b));
    pintarRanking();
    if (estado.seleccionado != null) seleccionar(estado.seleccionado);
  });
  seg.appendChild(b);
}

// --- Gráficos (SVG simple, sin dependencias) --------------------------------
function barras(contenedor, series, { referencia } = {}) {
  const W = 356, H = 170, m = { t: 16, r: 6, b: 22, l: 6 };
  const n = anos.length;
  const max = Math.max(1, ...series.flatMap((s) => s.valores), referencia || 0) * 1.08;
  const bw = (W - m.l - m.r) / n;
  const y = (v) => H - m.b - (v / max) * (H - m.t - m.b);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img">`;
  series.forEach((s, si) => {
    const ancho = (bw - 4) / series.length;
    s.valores.forEach((v, i) => {
      const x = m.l + i * bw + 2 + si * ancho;
      svg += `<rect x="${x}" y="${y(v)}" width="${ancho - 1}" height="${Math.max(0, y(0) - y(v))}" fill="${s.color}" rx="2"><title>${anos[i]} · ${s.nombre}: ${fmt.format(v)} m³</title></rect>`;
    });
  });
  if (referencia) {
    svg += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(referencia)}" y2="${y(referencia)}" stroke="#b45f2b" stroke-dasharray="4 3"/>`;
    svg += `<text x="${W - m.r}" y="${y(referencia) - 4}" text-anchor="end" style="fill:#b45f2b">demanda ${fmtM(referencia)} m³</text>`;
  }
  anos.forEach((a, i) => {
    if (n <= 10 || i % 2 === 0) svg += `<text x="${m.l + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${a}</text>`;
  });
  const top = series[0].valores;
  const iMax = top.indexOf(Math.max(...top));
  svg += `<text class="val" x="${m.l + iMax * bw + bw / 2}" y="${y(top[iMax]) - 4}" text-anchor="middle">${fmtM(top[iMax])}</text>`;
  svg += "</svg>";
  const leyenda = series.map((s) => `<span style="display:inline-flex;gap:4px;align-items:center;margin-right:10px"><i style="width:10px;height:10px;background:${s.color};border-radius:2px;display:inline-block"></i>${s.nombre}</span>`).join("");
  contenedor.innerHTML = svg + `<p class="nota">${leyenda} m³ sólidos sin corteza por año</p>`;
}

barras($("chart-region"), [
  { nombre: "aserrable", valores: resumen.oferta_region_m3.aserrable, color: "#2f6f4f" },
  { nombre: "total (incl. pulpable)", valores: resumen.oferta_region_m3.total, color: "#a8cdb5" },
]);

// --- Ranking ----------------------------------------------------------------
const suma5 = (arr) => (arr || []).slice(0, 5).reduce((a, b) => a + b, 0);
function cobertura(p, u) {
  return suma5(p[`asignada_${u}`]) / (5 * p.demanda_troza_m3);
}
function pintarRanking() {
  const u = estado.umbral;
  const filas = aserraderos.features
    .map((f, i) => ({ i, p: f.properties }))
    .filter((x) => x.p.region === resumen.region && x.p[`asignada_${u}`])
    .map((x) => ({ ...x, c: cobertura(x.p, u) }))
    .sort((a, b) => b.c - a.c);
  const ol = $("ranking");
  ol.innerHTML = "";
  for (const x of filas) {
    const li = document.createElement("li");
    const pct = Math.min(1, x.c);
    li.innerHTML = `<span class="n" title="${x.p.r_social}">${x.p.r_social || "Sin nombre"} <small>${x.p.ciudad || ""}</small></span>
      <span class="bar" title="${Math.round(x.c * 100)}%"><span style="width:${pct * 100}%"></span></span>`;
    li.addEventListener("click", () => seleccionar(x.i, true));
    ol.appendChild(li);
  }
  if (!filas.length) ol.innerHTML = `<li>Sin cálculo de caminos. Corre el pipeline sin <code>--sin-red</code>.</li>`;
}
pintarRanking();

// --- Mapa -------------------------------------------------------------------
const map = new maplibregl.Map({
  container: "map",
  style: {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        attribution: "© OpenStreetMap",
      },
    },
    layers: [{ id: "osm", type: "raster", source: "osm", paint: { "raster-saturation": -0.85, "raster-opacity": 0.75 } }],
  },
  bounds: [[-72.8, -36.6], [-70.4, -34.7]],
  fitBoundsOptions: { padding: 20 },
});
map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

map.on("load", () => {
  map.addSource("celdas", { type: "geojson", data: celdas, promoteId: "id" });
  map.addSource("aserraderos", { type: "geojson", data: aserraderos, promoteId: "id" });
  map.addLayer({
    id: "celdas",
    type: "fill",
    source: "celdas",
    filter: [">", ["get", "aserrable_5"], 0],
    paint: {
      "fill-color": ["interpolate", ["linear"], ["get", "aserrable_5"],
        0, "#edf5e9", 2000, "#a8d5a0", 8000, "#4e9a5b", 20000, "#1d5b36", 50000, "#0b3320"],
      "fill-opacity": ["case", ["boolean", ["feature-state", "fuera"], false], 0.08, 0.85],
    },
  });
  map.addLayer({
    id: "aserraderos",
    type: "circle",
    source: "aserraderos",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["sqrt", ["get", "capacidad_m3"]], 20, 3.5, 600, 13],
      "circle-color": ["case", ["==", ["get", "region"], resumen.region], "#b45f2b", "#8a8f8c"],
      "circle-stroke-color": ["case", ["boolean", ["feature-state", "sel"], false], "#111", "#fff"],
      "circle-stroke-width": ["case", ["boolean", ["feature-state", "sel"], false], 3, 1.2],
    },
  });

  const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
  map.on("mousemove", "aserraderos", (e) => {
    map.getCanvas().style.cursor = "pointer";
    const p = e.features[0].properties;
    popup.setLngLat(e.lngLat).setHTML(`<b>${p.r_social}</b><br>${p.ciudad || ""} · ${p.rango_pro || "sin rango"} m³/año`).addTo(map);
  });
  map.on("mouseleave", "aserraderos", () => { map.getCanvas().style.cursor = ""; popup.remove(); });
  map.on("click", "aserraderos", (e) => seleccionar(e.features[0].id, false));
  map.on("click", "celdas", (e) => {
    if (map.queryRenderedFeatures(e.point, { layers: ["aserraderos"] }).length) return;
    const p = e.features[0].properties;
    new maplibregl.Popup({ offset: 4 }).setLngLat(e.lngLat).setHTML(
      `<b>Celda de 1 km²</b><br>Pino: ${fmt.format(p.ha_pino)} ha (${fmt.format(p.ha_pino_madura)} ha con 18+ años)<br>` +
      `Eucalipto: ${fmt.format(p.ha_eucalipto)} ha<br>Aserrable 2027–2031: ${fmt.format(p.aserrable_5)} m³`
    ).addTo(map);
  });
});

let celdasMarcadas = [];
function seleccionar(i, volar) {
  const f = aserraderos.features[i];
  const p = f.properties;
  const u = estado.umbral;
  if (estado.seleccionado != null) map.setFeatureState({ source: "aserraderos", id: estado.seleccionado }, { sel: false });
  estado.seleccionado = i;
  map.setFeatureState({ source: "aserraderos", id: i }, { sel: true });

  // Atenuar celdas fuera del alcance.
  const dentro = new Set((alcance[String(i)] || []).filter(([, t]) => t <= u).map(([c]) => c));
  for (const c of celdasMarcadas) map.setFeatureState({ source: "celdas", id: c }, { fuera: false });
  celdasMarcadas = [];
  for (const cf of celdas.features) {
    if (!dentro.has(cf.properties.id)) {
      map.setFeatureState({ source: "celdas", id: cf.properties.id }, { fuera: true });
      celdasMarcadas.push(cf.properties.id);
    }
  }

  $("detalle").hidden = false;
  $("region").hidden = true;
  $("d-nombre").textContent = p.r_social || "Aserradero";
  $("d-meta").textContent = `${p.ciudad || ""} · ${p.movilidad || ""} · produce ${p.rango_pro || "?"} m³/año de madera aserrada`;
  $("d-demanda").textContent = `${fmtM(p.demanda_troza_m3)} m³/año`;
  const acc = p[`accesible_${u}`] || [];
  const asig = p[`asignada_${u}`] || [];
  $("d-cobertura").textContent = asig.length ? `${Math.round(cobertura(p, u) * 100)}%` : "—";
  $("d-accesible").textContent = acc.length ? `${fmtM(suma5(acc) / 5)} m³/año` : "—";
  $("d-comp").textContent = p[`competidores_${u}`] ?? "—";
  if (asig.length) {
    barras($("chart-aserradero"), [
      { nombre: "madera aserrable que le corresponde", valores: asig, color: "#2f6f4f" },
    ], { referencia: p.demanda_troza_m3 });
  }
  $("panel").scrollTo({ top: 0, behavior: "smooth" });
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (volar) map.flyTo({ center: f.geometry.coordinates, zoom: 9 });
}

$("cerrar").addEventListener("click", () => {
  $("detalle").hidden = true;
  $("region").hidden = false;
  if (estado.seleccionado != null) map.setFeatureState({ source: "aserraderos", id: estado.seleccionado }, { sel: false });
  estado.seleccionado = null;
  for (const c of celdasMarcadas) map.setFeatureState({ source: "celdas", id: c }, { fuera: false });
  celdasMarcadas = [];
});
