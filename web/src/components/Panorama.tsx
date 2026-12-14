import type { Map as MapaMaplibre } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ANOS,
  type Aserradero,
  type Celda,
  COLOR_ESTADO,
  competidores,
  cobertura,
  deRegion,
  estado,
  type Minutos,
  normalizar,
  pct,
  promedio,
  rangoCorto,
  type Resumen,
  volumen,
} from "../lib/datos";
import {
  aserraderosGeoJSON,
  CAPA_ROTULOS,
  cargarJSON,
  celdasGeoJSON,
  cortes,
  expresionRampa,
  VISTA_MAULE,
} from "../lib/mapa";
import Mapa from "./Mapa";
import { Ayuda, BarrasAnuales, Marca, Pista, SelectorTiempo, useHoja } from "./ui";

interface Props {
  aserraderos: Aserradero[];
  resumen: Resumen;
}

type Pestana = "presionados" | "holgados";
interface Hover {
  id: number;
  x: number;
  y: number;
}

export default function Panorama({ aserraderos, resumen }: Props) {
  const [minutos, setMinutos] = useState<Minutos>(90);
  const [anio, setAnio] = useState<number | null>(null);
  const [pestana, setPestana] = useState<Pestana>("presionados");
  const [busqueda, setBusqueda] = useState("");
  const [hover, setHover] = useState<Hover | null>(null);
  const hoja = useHoja();
  const [reproduciendo, setReproduciendo] = useState(false);
  const [capas, setCapas] = useState({ oferta: true, aserraderos: true, otras: true });
  const [verCapas, setVerCapas] = useState(false);
  const [limitesOferta, setLimitesOferta] = useState<number[] | null>(null);
  const mapaRef = useRef<MapaMaplibre | null>(null);
  // Cuadrados elegidos en el mapa: id → m³ aserrables de cada año 2027–2036.
  const [elegidas, setElegidas] = useState<Map<number, number[]>>(() => new Map());

  const delMaule = useMemo(() => deRegion(aserraderos), [aserraderos]);
  const porId = useMemo(() => new Map(aserraderos.map((a) => [a.id, a])), [aserraderos]);

  const serie = resumen.oferta.aserrable;
  const promedioInicial = promedio(serie.slice(0, 5));
  const caida = 1 - serie[5] / promedioInicial;

  const ordenados = useMemo(() => {
    const conCob = delMaule.map((a) => ({ a, c: cobertura(a, minutos) }));
    conCob.sort((x, y) => x.c - y.c);
    return pestana === "presionados" ? conCob.slice(0, 4) : conCob.slice(-4).reverse();
  }, [delMaule, minutos, pestana]);

  const resultados = useMemo(() => {
    const q = normalizar(busqueda.trim());
    if (q.length < 2) return [];
    return delMaule
      .filter((a) => normalizar(`${a.nombre} ${a.ciudad}`).includes(q))
      .slice(0, 6);
  }, [busqueda, delMaule]);

  /* ---------- Mapa ---------- */

  const alCargar = useCallback(
    async (mapa: MapaMaplibre) => {
      mapaRef.current = mapa;
      hoja.plegarAlMoverMapa(mapa);
      const celdas = await cargarJSON<Celda[]>("/datos/celdas.json");
      const datos = celdasGeoJSON(celdas, (c) => {
        const valores = c.slice(3) as number[];
        const props: Record<string, number> = { p: promedio(valores.slice(0, 5)) };
        valores.forEach((v, i) => (props[`a${i}`] = v));
        return props;
      });
      const limites = cortes(datos.features.map((f) => f.properties.p));
      setLimitesOferta(limites);

      mapa.addSource("celdas", { type: "geojson", data: datos });
      mapa.addLayer(
        {
          id: "celdas",
          type: "fill",
          source: "celdas",
          paint: {
            "fill-color": expresionRampa("p", limites) as never,
            "fill-opacity": 0.88,
            "fill-outline-color": "rgba(255,255,255,0.35)",
          },
        },
        CAPA_ROTULOS,
      );

      mapa.addSource("aserraderos", {
        type: "geojson",
        data: aserraderosGeoJSON(aserraderos, (a) => ({
          maule: a.region === 7 ? 1 : 0,
          tam: a.demanda,
        })),
      });
      mapa.addLayer({
        id: "aserraderos",
        type: "circle",
        source: "aserraderos",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, ["step", ["get", "tam"], 2.5, 10000, 3.5, 60000, 5], 11, ["step", ["get", "tam"], 5, 10000, 7, 60000, 9]],
          "circle-color": ["case", ["==", ["get", "maule"], 1], "#16181A", "#FFFFFF"],
          "circle-stroke-color": ["case", ["==", ["get", "maule"], 1], "#FFFFFF", "#6B6F73"],
          "circle-stroke-width": 1.4,
        },
      });
      mapa.addLayer({
        id: "aserraderos-seleccion",
        type: "circle",
        source: "aserraderos",
        filter: ["==", ["get", "id"], -1],
        paint: {
          "circle-radius": 9,
          "circle-color": "#E8551F",
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 2.5,
        },
      });

      // Contorno de los cuadrados elegidos.
      mapa.addLayer(
        {
          id: "celdas-elegidas",
          type: "line",
          source: "celdas",
          filter: ["in", ["id"], ["literal", []]],
          paint: { "line-color": "#E8551F", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.5, 12, 3] },
        },
        CAPA_ROTULOS,
      );

      mapa.on("mouseenter", "celdas", () => {
        mapa.getCanvas().style.cursor = "pointer";
      });
      mapa.on("mouseleave", "celdas", () => {
        mapa.getCanvas().style.cursor = "";
      });
      // Tocar un cuadrado lo agrega a la selección; tocarlo de nuevo lo quita.
      mapa.on("click", "celdas", (e) => {
        if (mapa.queryRenderedFeatures(e.point, { layers: ["aserraderos"] }).length) return;
        const f = e.features?.[0];
        if (f?.id == null) return;
        const id = Number(f.id);
        const valores = ANOS.map((_, i) => Number(f.properties[`a${i}`]) || 0);
        setElegidas((previas) => {
          const nuevas = new Map(previas);
          if (nuevas.has(id)) nuevas.delete(id);
          else nuevas.set(id, valores);
          return nuevas;
        });
      });

      mapa.on("mousemove", "aserraderos", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        mapa.getCanvas().style.cursor = "pointer";
        setHover({ id: Number(f.properties.id), x: e.point.x, y: e.point.y });
      });
      mapa.on("mouseleave", "aserraderos", () => {
        mapa.getCanvas().style.cursor = "";
        setHover(null);
      });
      mapa.on("click", "aserraderos", (e) => {
        const f = e.features?.[0];
        if (f) window.location.href = `/aserradero/${f.properties.id}/`;
      });
    },
    [aserraderos, hoja.plegarAlMoverMapa],
  );

  // Año elegido en la línea de tiempo → color de las celdas.
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || !limitesOferta || !mapa.getLayer("celdas")) return;
    mapa.setPaintProperty("celdas", "fill-color", expresionRampa(anio == null ? "p" : `a${anio}`, limitesOferta) as never);
  }, [anio, limitesOferta]);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa?.getLayer("celdas-elegidas")) return;
    mapa.setFilter("celdas-elegidas", ["in", ["id"], ["literal", [...elegidas.keys()]]]);
  }, [elegidas]);

  // Escape limpia la selección de cuadrados.
  useEffect(() => {
    if (!elegidas.size) return;
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && setElegidas(new Map());
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [elegidas.size]);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa?.getLayer("aserraderos")) return;
    mapa.setFilter("aserraderos-seleccion", ["==", ["get", "id"], hover?.id ?? -1]);
  }, [hover]);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa?.getLayer("celdas")) return;
    mapa.setLayoutProperty("celdas", "visibility", capas.oferta ? "visible" : "none");
    mapa.setLayoutProperty("celdas-elegidas", "visibility", capas.oferta ? "visible" : "none");
    mapa.setLayoutProperty("aserraderos", "visibility", capas.aserraderos ? "visible" : "none");
    mapa.setFilter("aserraderos", capas.otras ? null : ["==", ["get", "maule"], 1]);
  }, [capas, limitesOferta]);

  // Reproducir la línea de tiempo año a año.
  useEffect(() => {
    if (!reproduciendo) return;
    const t = setInterval(() => {
      setAnio((a) => {
        if (a === ANOS.length - 1) {
          setReproduciendo(false);
          return null;
        }
        return a == null ? 0 : a + 1;
      });
    }, 1100);
    return () => clearInterval(t);
  }, [reproduciendo]);

  const seleccionado = hover ? porId.get(hover.id) : undefined;
  const valorAnio = anio == null ? promedioInicial : serie[anio];
  const sumaElegidas = ANOS.map((_, i) => [...elegidas.values()].reduce((t, v) => t + v[i], 0));
  const valorElegidas = anio == null ? promedio(sumaElegidas.slice(0, 5)) : sumaElegidas[anio];

  return (
    <div className={`pantalla-mapa panorama ${hoja.clase}`}>
      <Mapa limites={VISTA_MAULE.bounds} relleno={{ left: 420, right: 80, bottom: 90 }} alCargar={alCargar} />

      <aside className="panel flotante panel-lateral" {...hoja.panel}>
        <button {...hoja.asa} />
        <div className="panel-encabezado">
          <Marca />
          <div className="encabezado-derecha">
            <a className="boton-guia" href="/metodologia/">
              Cómo funciona
            </a>
            <span className="region">Maule</span>
          </div>
        </div>

        <div className="buscador">
          <label className="campo">
            <span className="lupa" aria-hidden="true" />
            <input
              type="search"
              placeholder="Busca tu aserradero o una ciudad"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </label>
          {resultados.length > 0 && (
            <ul className="resultados flotante">
              {resultados.map((a) => (
                <li key={a.id}>
                  <a href={`/aserradero/${a.id}/`}>
                    <span>{a.nombre}</span>
                    <span className="tenue pequeno">{a.ciudad}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <section className="bloque-cifra">
          <p className="secundario con-ayuda">
            Oferta de terceros que madura
            <Ayuda titulo="Oferta de terceros">
              Madera de plantaciones de pequeños y medianos propietarios del Maule que llega a edad de cosecha cada
              año, en m³ de troza aserrable. Es la madera que una pyme aserradera puede comprar fuera de las grandes
              empresas. Toca una barra para ver ese año en el mapa.
            </Ayuda>
          </p>
          <div className="cifra-linea">
            <span className="cifra-xl">{volumen(valorAnio)}</span>
            <span className="unidad">{anio == null ? "m³ por año" : `m³ en ${ANOS[anio]}`}</span>
          </div>
          <p className="secundario">
            Madera aserrable de pequeños y medianos propietarios
            {anio == null ? `, 2027–2031. En 2032 baja ${pct(caida)}.` : `. Promedio 2027–2031: ${volumen(promedioInicial)} m³.`}
          </p>
          <BarrasAnuales
            valores={serie}
            resaltado={anio}
            alElegir={(i) => setAnio(anio === i ? null : i)}
            colorSuave="var(--oferta-1)"
          />
        </section>

        <hr className="divisor" />

        <section className="bloque-lista">
          <div className="lista-encabezado">
            <h2 className="titulo-m con-ayuda">
              Aserraderos
              <Ayuda titulo="Porcentaje de cada aserradero">
                Qué parte de su demanda anual cubriría con madera de terceros a {minutos} minutos en camión, promedio
                2027–2031. Rojo es déficit (bajo 50 %), amarillo ajustado y verde holgado (sobre 100 %).
              </Ayuda>
            </h2>
            <div className="segmentado claro" role="group" aria-label="Orden de la lista">
              <button type="button" aria-pressed={pestana === "presionados"} onClick={() => setPestana("presionados")}>
                Más presionados
              </button>
              <button type="button" aria-pressed={pestana === "holgados"} onClick={() => setPestana("holgados")}>
                Más holgados
              </button>
            </div>
          </div>
          <ul className="lista">
            {ordenados.map(({ a, c }) => (
              <li key={a.id}>
                <a href={`/aserradero/${a.id}/`} className="fila-aserradero">
                  <span className="texto">
                    <span className="nombre">{a.nombre}</span>
                    <span className="tenue pequeno">
                      {a.ciudad} · {rangoCorto(a.rango)} m³/año
                    </span>
                  </span>
                  <span className="indicador">
                    <strong style={{ color: COLOR_ESTADO[estado(c)] }}>{pct(c)}</strong>
                    <Pista fraccion={c} color={COLOR_ESTADO[estado(c)]} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <a className="enlace" href="/explorador/">
            Ver los {delMaule.length} aserraderos →
          </a>
        </section>
      </aside>

      <div className="arriba-derecha">
        <div className="capas">
          <button type="button" className="flotante boton" aria-expanded={verCapas} onClick={() => setVerCapas((v) => !v)}>
            Capas
          </button>
          {verCapas && (
            <div className="menu-capas flotante">
              {(
                [
                  ["oferta", "Oferta de madera"],
                  ["aserraderos", "Aserraderos"],
                  ["otras", "Aserraderos de otras regiones"],
                ] as const
              ).map(([k, t]) => (
                <label key={k}>
                  <input type="checkbox" checked={capas[k]} onChange={() => setCapas((c) => ({ ...c, [k]: !c[k] }))} />
                  {t}
                </label>
              ))}
            </div>
          )}
        </div>
        <div className="flotante control-tiempo">
          <SelectorTiempo valor={minutos} cambiar={setMinutos} etiqueta />
        </div>
      </div>

      <div className="linea-tiempo flotante">
        <button
          type="button"
          className="reproducir"
          aria-label={reproduciendo ? "Pausar" : "Reproducir año a año"}
          onClick={() => setReproduciendo((r) => !r)}
        >
          {reproduciendo ? <span className="icono-pausa" /> : <span className="icono-play" />}
        </button>
        <Ayuda titulo="Línea de tiempo" arriba>
          Muestra en el mapa la madera que madura cada año entre 2027 y 2036. Sin un año elegido, el mapa muestra el
          promedio 2027–2031 (los años marcados). Toca un año para verlo solo, tócalo de nuevo para volver al
          promedio, o usa ▶ para recorrerlos uno a uno.
        </Ayuda>
        <div className="anios" role="group" aria-label="Año">
          {ANOS.map((a, i) => {
            const activo = anio == null ? i < 5 : anio === i;
            return (
              <button
                key={a}
                type="button"
                aria-pressed={activo}
                className={anio == null && i < 5 ? `tramo ${i === 0 ? "ini" : ""} ${i === 4 ? "fin" : ""}` : ""}
                onClick={() => setAnio(anio === i ? null : i)}
              >
                {a}
              </button>
            );
          })}
        </div>
      </div>

      <div className="leyenda flotante">
        <strong className="con-ayuda">
          Madera aserrable {anio == null ? "2027–2031" : ANOS[anio]}
          <Ayuda titulo="Qué muestra el mapa" arriba>
            Cada cuadrado es 1 km². Mientras más oscuro, más m³ de madera de terceros maduran ahí. Toca uno o varios
            cuadrados, aunque estén lejos entre sí, para ver cuánta madera suman. Los puntos negros son aserraderos del
            Maule y los blancos, de regiones vecinas que compiten por la misma madera. Toca un aserradero para abrir su
            ficha.
          </Ayuda>
        </strong>
        <div className="rampa" />
        <div className="ejes tenue">
          <span>Menos</span>
          <span>Más</span>
        </div>
        <div className="simbolos">
          <span>
            <i className="punto" style={{ background: "var(--tinta)" }} /> Aserradero
          </span>
          <span>
            <i className="punto" style={{ background: "#fff", border: "1.2px solid #6B6F73" }} /> Otra región
          </span>
        </div>
      </div>

      {elegidas.size > 0 && (
        <section className="seleccion-celdas flotante" aria-live="polite">
          <div className="seleccion-titulo">
            <strong className="con-ayuda">
              {elegidas.size === 1 ? "1 cuadrado elegido" : `${elegidas.size} cuadrados elegidos`}
              <Ayuda titulo="Madera en los cuadrados">
                Madera de pino aserrable de pequeños y medianos propietarios que el modelo estima que madura en los
                cuadrados que elegiste. Es una estimación hecha con el catastro de INFOR, no una cifra oficial por
                predio. Toca otros cuadrados para sumarlos o el mismo para quitarlo.{" "}
                <a className="enlace" href="/metodologia/#volumen">
                  Cómo se calcula →
                </a>
              </Ayuda>
            </strong>
            <button type="button" className="limpiar" onClick={() => setElegidas(new Map())}>
              Limpiar
            </button>
          </div>
          <div className="cifra-linea">
            <span className="cifra-l">{volumen(valorElegidas)}</span>
            <span className="unidad">{anio == null ? "m³ al año, 2027–2031" : `m³ en ${ANOS[anio]}`}</span>
          </div>
          <BarrasAnuales
            valores={sumaElegidas}
            resaltado={anio}
            alElegir={(i) => setAnio(anio === i ? null : i)}
            alto={56}
            colorSuave="var(--oferta-1)"
          />
          <p className="tenue pequeno">
            {sumaElegidas.slice(5).some((v) => v > 0)
              ? `Promedio 2032–2036: ${volumen(promedio(sumaElegidas.slice(5)))} m³ al año.`
              : "Sin madera madura entre 2032 y 2036."}{" "}
            Toca más cuadrados para sumarlos.
          </p>
        </section>
      )}

      {seleccionado && hover && (
        <div className="tooltip-mapa flotante" style={{ left: hover.x, top: hover.y }}>
          <strong>{seleccionado.nombre}</strong>
          <div className="tenue pequeno">
            {seleccionado.ciudad} · {rangoCorto(seleccionado.rango)} m³/año
          </div>
          <div className="tooltip-datos">
            <div>
              <span className="cifra-s" style={{ color: COLOR_ESTADO[estado(cobertura(seleccionado, minutos))] }}>
                {pct(cobertura(seleccionado, minutos))}
              </span>
              <span className="pequeno secundario">demanda cubierta</span>
            </div>
            <div>
              <span className="cifra-s">{competidores(seleccionado, minutos)}</span>
              <span className="pequeno secundario">competidores a {minutos} min</span>
            </div>
          </div>
          <span className="enlace pequeno">Clic para ver la ficha →</span>
        </div>
      )}
    </div>
  );
}
