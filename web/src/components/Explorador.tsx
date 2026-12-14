import type { GeoJSONSource, Map as MapaMaplibre } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type Aserradero,
  COLOR_ESTADO,
  cobertura,
  coberturaTardia,
  competidores,
  type Estado,
  estado,
  type Minutos,
  NOMBRE_ESTADO,
  normalizar,
  pct,
  rangoCorto,
  volumen,
} from "../lib/datos";
import { aserraderosGeoJSON, VISTA_MAULE } from "../lib/mapa";
import Mapa from "./Mapa";
import { Ayuda, Marca, Pista, SelectorTiempo } from "./ui";

interface Props {
  aserraderos: Aserradero[];
}

type Columna = "nombre" | "demanda" | "cobertura" | "tardia" | "competidores";

const limiteInferior = (rango: string) => Number(rango.match(/[\d.]+/)?.[0].replace(/\./g, "") ?? 0);

export default function Explorador({ aserraderos }: Props) {
  const [minutos, setMinutos] = useState<Minutos>(90);
  const [filtroEstado, setFiltroEstado] = useState<Estado | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [rango, setRango] = useState("");
  const [orden, setOrden] = useState<{ col: Columna; asc: boolean }>({ col: "cobertura", asc: true });
  const [hover, setHover] = useState<number | null>(null);
  const mapaRef = useRef<MapaMaplibre | null>(null);

  const filas = useMemo(
    () =>
      aserraderos.map((a) => {
        const c = cobertura(a, minutos);
        return { a, c, t: coberturaTardia(a, minutos), k: competidores(a, minutos), e: estado(c) };
      }),
    [aserraderos, minutos],
  );

  const conteo = useMemo(() => {
    const n: Record<Estado, number> = { deficit: 0, ajustado: 0, holgado: 0 };
    for (const f of filas) n[f.e]++;
    return n;
  }, [filas]);

  const ciudades = useMemo(() => [...new Set(aserraderos.map((a) => a.ciudad))].sort((x, y) => x.localeCompare(y, "es")), [aserraderos]);
  const rangos = useMemo(
    () => [...new Set(aserraderos.map((a) => a.rango))].sort((x, y) => limiteInferior(x) - limiteInferior(y)),
    [aserraderos],
  );

  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim());
    const r = filas.filter(
      (f) =>
        (!filtroEstado || f.e === filtroEstado) &&
        (!ciudad || f.a.ciudad === ciudad) &&
        (!rango || f.a.rango === rango) &&
        (!q || normalizar(f.a.nombre).includes(q)),
    );
    const valor = (f: (typeof r)[number]) =>
      orden.col === "nombre" ? f.a.nombre : orden.col === "demanda" ? f.a.demanda : orden.col === "tardia" ? f.t : orden.col === "competidores" ? f.k : f.c;
    r.sort((x, y) => {
      const vx = valor(x);
      const vy = valor(y);
      const d = typeof vx === "string" ? vx.localeCompare(vy as string, "es") : vx - (vy as number);
      return orden.asc ? d : -d;
    });
    return r;
  }, [filas, filtroEstado, ciudad, rango, busqueda, orden]);

  /* ---------- Mapa ---------- */

  const datosMapa = useMemo(
    () => aserraderosGeoJSON(aserraderos, (a) => ({ color: COLOR_ESTADO[estado(cobertura(a, minutos))] })),
    [aserraderos, minutos],
  );

  const alCargar = useCallback(
    (mapa: MapaMaplibre) => {
      mapaRef.current = mapa;
      mapa.addSource("aserraderos", { type: "geojson", data: datosMapa });
      mapa.addLayer({
        id: "aserraderos",
        type: "circle",
        source: "aserraderos",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 4.5, 11, 8],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 1.5,
        },
      });
      mapa.addLayer({
        id: "seleccion",
        type: "circle",
        source: "aserraderos",
        filter: ["==", ["get", "id"], -1],
        paint: {
          "circle-radius": 11,
          "circle-color": "rgba(232,85,31,0.18)",
          "circle-stroke-color": "#E8551F",
          "circle-stroke-width": 2,
        },
      });
      mapa.on("mousemove", "aserraderos", (e) => {
        mapa.getCanvas().style.cursor = "pointer";
        setHover(Number(e.features?.[0]?.properties.id));
      });
      mapa.on("mouseleave", "aserraderos", () => {
        mapa.getCanvas().style.cursor = "";
        setHover(null);
      });
      mapa.on("click", "aserraderos", (e) => {
        const id = e.features?.[0]?.properties.id;
        if (id != null) window.location.href = `/aserradero/${id}/`;
      });
    },
    // El mapa se arma una vez; los cambios de datos se aplican abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    (mapaRef.current?.getSource("aserraderos") as GeoJSONSource | undefined)?.setData(datosMapa);
  }, [datosMapa]);

  useEffect(() => {
    if (mapaRef.current?.getLayer("seleccion")) mapaRef.current.setFilter("seleccion", ["==", ["get", "id"], hover ?? -1]);
  }, [hover]);

  /* ---------- Exportar ---------- */

  function descargar() {
    const decimal = (x: number) => (Math.round(x * 1000) / 10).toString().replace(".", ",");
    const encabezado = [
      "Aserradero",
      "Ciudad",
      "Tamaño (m³/año)",
      "Demanda de trozo (m³/año)",
      `Cobertura 2027-2031 a ${minutos} min (%)`,
      `Cobertura 2032-2036 a ${minutos} min (%)`,
      `Competidores a ${minutos} min`,
    ];
    const lineas = visibles.map(({ a, c, t, k }) =>
      [a.nombre, a.ciudad, a.rango, a.demanda, decimal(c), decimal(t), k].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";"),
    );
    const blob = new Blob(["﻿" + [encabezado.join(";"), ...lineas].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `aserraderos-maule-${minutos}min.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  const cabecera = (col: Columna, texto: string, derecha = false) => (
    <button
      type="button"
      className={`col-orden ${derecha ? "der" : ""} ${orden.col === col ? "activa" : ""}`}
      onClick={() => setOrden((o) => ({ col, asc: o.col === col ? !o.asc : col === "nombre" || col === "cobertura" || col === "tardia" }))}
    >
      {texto}
      {orden.col === col && <span aria-hidden="true">{orden.asc ? " ↑" : " ↓"}</span>}
    </button>
  );

  return (
    <div className="pantalla-mapa explorador">
      <Mapa limites={VISTA_MAULE.bounds} relleno={{ left: 920, right: 40 }} alCargar={alCargar} />

      <section className="panel flotante panel-tabla">
        <nav className="panel-encabezado">
          <div className="nav-izquierda">
            <Marca />
            <div className="segmentado claro" role="group" aria-label="Secciones">
              <a href="/" className="seccion">
                Panorama
              </a>
              <a href="/explorador/" className="seccion activa" aria-current="page">
                Explorador
              </a>
              <a href="/metodologia/" className="seccion">
                Metodología
              </a>
            </div>
          </div>
          <span className="region">Maule</span>
        </nav>

        <header className="tabla-titulo">
          <div>
            <h1 className="titulo-l">Aserraderos del Maule</h1>
            <p className="tenue con-ayuda">
              Cuánto de su demanda cubre la madera de terceros, promedio 2027–2031
              <Ayuda titulo="Cómo leer la tabla">
                Cobertura: qué parte de la demanda anual del aserradero cubriría con madera de pequeños y medianos
                propietarios dentro del tiempo elegido. Desde 2032: la misma cobertura para 2032–2036, cuando la oferta
                baja. Competidores: otros aserraderos que alcanzan parte de esa misma madera. La demanda se estima como el
                doble de la capacidad declarada a INFOR.{" "}
                <a className="enlace" href="/metodologia/#demanda">
                  Cómo se calcula →
                </a>
              </Ayuda>
            </p>
          </div>
          <button type="button" className="boton boton-contorno" onClick={descargar}>
            Descargar Excel
          </button>
        </header>

        <div className="chips" role="group" aria-label="Estado">
          <button type="button" className="chip" aria-pressed={filtroEstado == null} onClick={() => setFiltroEstado(null)}>
            Todos <span className="n">{aserraderos.length}</span>
          </button>
          {(["deficit", "ajustado", "holgado"] as Estado[]).map((e) => (
            <button
              key={e}
              type="button"
              className="chip"
              aria-pressed={filtroEstado === e}
              onClick={() => setFiltroEstado(filtroEstado === e ? null : e)}
            >
              <i className="punto" style={{ background: COLOR_ESTADO[e] }} />
              {NOMBRE_ESTADO[e]} <span className="n">{conteo[e]}</span>
            </button>
          ))}
        </div>

        <div className="filtros">
          <label className="campo buscar">
            <span className="lupa" aria-hidden="true" />
            <input type="search" placeholder="Buscar por nombre" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </label>
          <label className="campo selector">
            <select value={ciudad} onChange={(e) => setCiudad(e.target.value)} aria-label="Ciudad">
              <option value="">Ciudad: todas</option>
              {ciudades.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="campo selector">
            <select value={rango} onChange={(e) => setRango(e.target.value)} aria-label="Tamaño">
              <option value="">Tamaño: todos</option>
              {rangos.map((r) => (
                <option key={r} value={r}>
                  {rangoCorto(r)} m³/año
                </option>
              ))}
            </select>
          </label>
          <SelectorTiempo valor={minutos} cambiar={setMinutos} />
        </div>

        <div className="tabla" role="table" aria-label="Aserraderos">
          <div className="tabla-fila tabla-cabecera" role="row">
            {cabecera("nombre", "Aserradero")}
            <span className="col-tamano">Tamaño</span>
            {cabecera("demanda", "Demanda", true)}
            {cabecera("cobertura", `Cobertura a ${minutos} min`)}
            {cabecera("tardia", "Desde 2032", true)}
            {cabecera("competidores", "Competidores", true)}
          </div>
          <div className="tabla-cuerpo">
            {visibles.map(({ a, c, t, k, e }) => (
              <a
                key={a.id}
                href={`/aserradero/${a.id}/`}
                className={`tabla-fila ${hover === a.id ? "resaltada" : ""}`}
                role="row"
                onMouseEnter={() => setHover(a.id)}
                onMouseLeave={() => setHover(null)}
              >
                <span className="col-nombre">
                  <span className="nombre">{a.nombre}</span>
                  <span className="tenue pequeno">{a.ciudad}</span>
                </span>
                <span className="col-tamano secundario">{rangoCorto(a.rango)}</span>
                <span className="der">{volumen(a.demanda)} m³</span>
                <span className="col-cobertura">
                  <Pista fraccion={c} color={COLOR_ESTADO[e]} />
                  <strong style={{ color: COLOR_ESTADO[e] }}>{pct(c)}</strong>
                </span>
                <span className="der secundario">{pct(t)}</span>
                <span className="der secundario">{k}</span>
              </a>
            ))}
            {visibles.length === 0 && <p className="vacio tenue">Ningún aserradero cumple estos filtros.</p>}
          </div>
        </div>
        <p className="tabla-pie tenue pequeno">
          {visibles.length} de {aserraderos.length} aserraderos · Demanda de trozo estimada como el doble de la capacidad
          declarada a INFOR
        </p>
      </section>

      <div className="leyenda flotante">
        <strong className="pequeno">Demanda cubierta a {minutos} min</strong>
        <div className="simbolos">
          <span>
            <i className="punto" style={{ background: COLOR_ESTADO.deficit }} /> menos de 50 %
          </span>
          <span>
            <i className="punto" style={{ background: COLOR_ESTADO.ajustado }} /> 50–99 %
          </span>
          <span>
            <i className="punto" style={{ background: COLOR_ESTADO.holgado }} /> 100 % o más
          </span>
        </div>
      </div>
    </div>
  );
}
