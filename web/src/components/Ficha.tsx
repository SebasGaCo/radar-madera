import type { ExpressionSpecification, GeoJSONSource, Map as MapaMaplibre } from "maplibre-gl";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  accesible,
  type Aserradero,
  asignada,
  type Celda,
  COLOR_ESTADO,
  cobertura,
  competidores,
  estado,
  type Minutos,
  pct,
  primerTramo,
  rangoCorto,
  UMBRALES,
  volumen,
} from "../lib/datos";
import { aserraderosGeoJSON, CAPA_ROTULOS, cargarJSON, celdasGeoJSON } from "../lib/mapa";
import Mapa from "./Mapa";
import { Ayuda, BarrasAnuales, Fila, Pista, SelectorTiempo, useHoja } from "./ui";

type Vecino = Pick<Aserradero, "id" | "lon" | "lat" | "nombre" | "ciudad" | "rango">;
type Alcance = [number, number][];

interface Props {
  aserradero: Aserradero;
  vecinos: Vecino[];
}

/** Un color por banda de tiempo en camión: hasta 60, 60–90, 90–120 y 120–150 min. */
const COLOR_BANDA = ["#0C4254", "#2F7F85", "#6FAEA8", "#B5D6D0"];
const BANDAS = UMBRALES.map((m, i) => (i === 0 ? `hasta ${m} min` : `${UMBRALES[i - 1]}–${m} min`));
const DESVANECER_MS = 220;

const rutaDe = (id: number) => `/aserradero/${id}/`;
const idDeRuta = (ruta: string) => {
  const m = ruta.match(/\/aserradero\/(\d+)\/?$/);
  return m ? Number(m[1]) : null;
};
const opacidadAlcance = (minutos: Minutos): ExpressionSpecification => ["case", ["<=", ["get", "min"], minutos], 0.92, 0.18];
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Ficha({ aserradero: inicial, vecinos }: Props) {
  // El aserradero mostrado vive en el estado: al tocar un vecino se cambia sin recargar la página.
  const [a, setA] = useState(inicial);
  const [destino, setDestino] = useState<Vecino | null>(null);
  const [minutos, setMinutos] = useState<Minutos>(90);
  const [listo, setListo] = useState(false);
  const [vecino, setVecino] = useState<{ v: Vecino; x: number; y: number } | null>(null);
  const hoja = useHoja();
  const { olvidarPosicion } = hoja;

  const mapaRef = useRef<MapaMaplibre | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const celdasRef = useRef<Celda[] | null>(null);
  const minutosRef = useRef(minutos);
  minutosRef.current = minutos;
  const mostrado = useRef(inicial.id);
  const pedido = useRef(0);
  const alcances = useRef(new Map<number, Promise<Alcance>>());
  const todos = useRef<Promise<Aserradero[]> | null>(null);
  const porId = useRef(new Map(vecinos.map((v) => [v.id, v])));

  const c = cobertura(a, minutos);
  const est = estado(c);
  const parte = primerTramo(asignada(a, minutos));
  const madura = primerTramo(accesible(a, minutos));
  const faltante = a.demanda - parte;

  // Vista inicial: un recuadro de ~1,5° alrededor del aserradero; luego se ajusta al alcance real.
  const limites: [[number, number], [number, number]] = [
    [inicial.lon - 0.6, inicial.lat - 0.75],
    [inicial.lon + 1.4, inicial.lat + 0.75],
  ];

  // Descargas con memoria: un vecino ya consultado (o solo señalado con el mouse) abre al instante.
  const alcanceDe = useCallback((id: number) => {
    let p = alcances.current.get(id);
    if (!p) {
      p = cargarJSON<Alcance>(`/datos/alcance/${id}.json`);
      p.catch(() => alcances.current.delete(id));
      alcances.current.set(id, p);
    }
    return p;
  }, []);
  const listaCompleta = useCallback(() => {
    if (!todos.current) {
      todos.current = cargarJSON<Aserradero[]>("/datos/aserraderos.json");
      todos.current.catch(() => {
        todos.current = null;
      });
    }
    return todos.current;
  }, []);

  /** Dibuja en el mapa el alcance de un aserradero y lo encuadra. */
  const pintar = useCallback(
    (mapa: MapaMaplibre, aserr: Aserradero, alcance: Alcance, animar: boolean) => {
      const celdas = celdasRef.current ?? [];
      const minutosPorCelda = new Map(alcance);
      const enAlcance = celdas.filter((c) => minutosPorCelda.has(c[0]));
      const datos = celdasGeoJSON(enAlcance, (c) => ({ min: minutosPorCelda.get(c[0]) ?? 999 }));

      const fuente = mapa.getSource("alcance") as GeoJSONSource | undefined;
      if (fuente) fuente.setData(datos);
      else {
        const pasos: (string | number)[] = [];
        UMBRALES.slice(0, -1).forEach((m, i) => pasos.push(m + 0.5, COLOR_BANDA[i + 1]));
        mapa.addSource("alcance", { type: "geojson", data: datos });
        mapa.addLayer(
          {
            id: "alcance",
            type: "fill",
            source: "alcance",
            paint: {
              "fill-color": ["step", ["get", "min"], COLOR_BANDA[0], ...pasos] as never,
              "fill-opacity": opacidadAlcance(minutosRef.current),
              "fill-opacity-transition": { duration: DESVANECER_MS, delay: 0 },
            },
          },
          CAPA_ROTULOS,
        );
      }
      (mapa.getSource("este") as GeoJSONSource | undefined)?.setData(aserraderosGeoJSON([aserr], () => ({})));
      (mapa.getSource("vecinos") as GeoJSONSource | undefined)?.setData(
        aserraderosGeoJSON(
          vecinos.filter((v) => v.id !== aserr.id),
          () => ({}),
        ),
      );

      // Encuadra la madera a 120 min o menos; la banda de 150 queda alrededor, visible al alejar.
      const encuadre = enAlcance.filter((c) => (minutosPorCelda.get(c[0]) ?? 999) <= 120);
      const lons = encuadre.map((c) => c[1]).concat(aserr.lon);
      const lats = encuadre.map((c) => c[2]).concat(aserr.lat);
      const escritorio = window.innerWidth > 760;
      const plegada = document.querySelector(".pantalla-mapa.plegada") != null;
      mapa.fitBounds(
        [
          [Math.min(...lons), Math.min(...lats)],
          [Math.max(...lons), Math.max(...lats)],
        ],
        {
          padding: {
            left: escritorio ? 470 : 20,
            right: escritorio ? 60 : 20,
            top: 80,
            bottom: escritorio ? 90 : plegada ? 170 : Math.round(window.innerHeight * 0.6),
          },
          duration: animar ? 900 : 0,
          essential: true,
        },
      );
    },
    [vecinos],
  );

  /** Cambia la ficha a otro aserradero sin recargar. Solo se aplica la última petición. */
  const irA = useCallback(
    async (id: number, { historial = true } = {}) => {
      const mapa = mapaRef.current;
      if (!mapa || !celdasRef.current || id === mostrado.current) return;
      const n = ++pedido.current;
      setVecino(null);
      mapa.setFilter("vecino-activo", ["==", ["get", "id"], -1]);
      setDestino(porId.current.get(id) ?? null);
      // Mientras llegan los datos, el alcance anterior se desvanece para que no se lea como del nuevo.
      mapa.setPaintProperty("alcance", "fill-opacity", 0);
      try {
        const [lista, alcance] = await Promise.all([listaCompleta(), alcanceDe(id), esperar(DESVANECER_MS)]);
        if (n !== pedido.current) return;
        const nuevo = lista.find((x) => x.id === id);
        if (!nuevo) throw new Error(`Aserradero ${id} no encontrado`);
        mostrado.current = id;
        pintar(mapa, nuevo, alcance, true);
        mapa.setPaintProperty("alcance", "fill-opacity", opacidadAlcance(minutosRef.current));
        setA(nuevo);
        setDestino(null);
        document.title = `${nuevo.nombre} · Radar de madera`;
        if (historial) history.pushState({ id }, "", rutaDe(id));
        panelRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        olvidarPosicion();
      } catch {
        // Si algo falla (sin conexión, por ejemplo), se abre la página de forma normal.
        if (n === pedido.current) window.location.href = rutaDe(id);
      }
    },
    [alcanceDe, listaCompleta, pintar, olvidarPosicion],
  );
  const irARef = useRef(irA);
  irARef.current = irA;

  const alCargar = useCallback(
    async (mapa: MapaMaplibre) => {
      mapaRef.current = mapa;
      hoja.plegarAlMoverMapa(mapa);

      mapa.addSource("vecinos", { type: "geojson", data: aserraderosGeoJSON([], () => ({})) });
      mapa.addLayer({
        id: "vecinos",
        type: "circle",
        source: "vecinos",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 3, 11, 6],
          "circle-color": "#16181A",
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 1.5,
        },
      });
      // Zona de toque más grande e invisible: los puntos son chicos para un dedo.
      mapa.addLayer({
        id: "vecinos-toque",
        type: "circle",
        source: "vecinos",
        paint: { "circle-radius": 14, "circle-color": "#000000", "circle-opacity": 0 },
      });
      mapa.addLayer({
        id: "vecino-activo",
        type: "circle",
        source: "vecinos",
        filter: ["==", ["get", "id"], -1],
        paint: {
          "circle-radius": 8,
          "circle-color": "#16181A",
          "circle-stroke-color": "#E8551F",
          "circle-stroke-width": 3,
        },
      });
      mapa.addSource("este", { type: "geojson", data: aserraderosGeoJSON([], () => ({})) });
      mapa.addLayer({
        id: "este-halo",
        type: "circle",
        source: "este",
        paint: { "circle-radius": 18, "circle-color": "#E8551F", "circle-opacity": 0.18 },
      });
      mapa.addLayer({
        id: "este",
        type: "circle",
        source: "este",
        paint: {
          "circle-radius": 7,
          "circle-color": "#E8551F",
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 2.5,
        },
      });

      mapa.on("mousemove", "vecinos-toque", (e) => {
        const f = e.features?.[0];
        const v = f && porId.current.get(Number(f.properties.id));
        if (!v) return;
        mapa.getCanvas().style.cursor = "pointer";
        mapa.setFilter("vecino-activo", ["==", ["get", "id"], v.id]);
        setVecino({ v, x: e.point.x, y: e.point.y });
        // Adelanta la descarga: si hace clic, los datos ya están.
        alcanceDe(v.id).catch(() => {});
      });
      mapa.on("mouseleave", "vecinos-toque", () => {
        mapa.getCanvas().style.cursor = "";
        mapa.setFilter("vecino-activo", ["==", ["get", "id"], -1]);
        setVecino(null);
      });
      mapa.on("click", "vecinos-toque", (e) => {
        const f = e.features?.[0];
        if (f) irARef.current(Number(f.properties.id));
      });

      const [celdas, alcance] = await Promise.all([
        cargarJSON<Celda[]>("/datos/celdas.json"),
        alcanceDe(inicial.id),
      ]);
      celdasRef.current = celdas;
      pintar(mapa, inicial, alcance, false);
      setListo(true);
      // La lista completa se pide en segundo plano para que el primer cambio sea rápido.
      listaCompleta().catch(() => {});
    },
    [inicial, hoja.plegarAlMoverMapa, alcanceDe, listaCompleta, pintar],
  );

  // Atrás y adelante del navegador recorren los aserraderos visitados sin recargar.
  useEffect(() => {
    history.replaceState({ id: inicial.id }, "", window.location.href);
    const alVolver = () => {
      const id = idDeRuta(window.location.pathname);
      if (id != null) irARef.current(id, { historial: false });
    };
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, [inicial.id]);

  // Las celdas fuera del tiempo elegido se atenúan.
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!listo || !mapa?.getLayer("alcance") || destino) return;
    mapa.setPaintProperty("alcance", "fill-opacity", opacidadAlcance(minutos));
  }, [minutos, listo, destino]);

  return (
    <div className={`pantalla-mapa ficha ${hoja.clase}`}>
      <Mapa limites={limites} relleno={{ left: 470 }} alCargar={alCargar} />

      <aside
        ref={panelRef}
        className={`panel flotante panel-lateral panel-ficha ${destino ? "cambiando" : ""}`}
        aria-busy={destino != null}
        {...hoja.panel}
      >
        <button {...hoja.asa} />
        <div className="carga" aria-hidden="true" />
        <a className="volver secundario" href="/">
          ← Panorama del Maule
        </a>

        {destino && (
          <p className="abriendo pequeno" role="status">
            Abriendo {destino.nombre}…
          </p>
        )}

        <div className="contenido-ficha">
          <header className="ficha-titulo">
            <h1 className="titulo-l">{a.nombre}</h1>
            <p className="tenue">
              {a.ciudad} · {a.especies} · {rangoCorto(a.rango)} m³/año
            </p>
          </header>

          <section className="bloque-cifra">
            <p className="secundario con-ayuda">
              Demanda cubierta con madera de terceros a {minutos} min
              <Ayuda titulo="Demanda cubierta">
                Qué parte de la madera que necesita este aserradero al año podría comprar a pequeños y medianos
                propietarios dentro de {minutos} minutos en camión, promedio 2027–2031. La demanda se estima como 1,94
                veces su capacidad declarada a INFOR, la relación entre trozos y madera aserrada del aserrío en 2024. Bajo 50 % es déficit, entre 50 y 100 % está ajustado y sobre
                100 % está holgado.{" "}
                <a className="enlace" href="/metodologia/#demanda">
                  Cómo se calcula →
                </a>
              </Ayuda>
            </p>
            <div className="cifra-linea">
              <span className="cifra-xl" style={{ color: COLOR_ESTADO[est] }}>
                {pct(c)}
              </span>
              <span className="unidad">de {volumen(a.demanda)} m³ de trozo al año</span>
            </div>
            <div className="pista grande">
              <span style={{ width: `${Math.min(100, c * 100)}%`, background: COLOR_ESTADO[est] }} />
            </div>
            <p className="secundario">
              {c < 1
                ? `Te faltarían unos ${volumen(faltante)} m³ al año. Hay que buscarlos más lejos o con contratos.`
                : "La madera a tu alcance alcanza para cubrir tu demanda estimada."}
            </p>
          </section>

          <hr className="divisor" />

          <section>
            <div className="lista-encabezado">
              <h2 className="titulo-m con-ayuda">
                Tu parte de la oferta, año a año
                <Ayuda titulo="Tu parte de la oferta">
                  Cada barra es la madera que te correspondería ese año, en m³, ya repartida con tus competidores. Toca
                  una barra para ver su cifra. Los años oscuros (2027–2031) son el período que usa la cifra de arriba.
                  La línea punteada es tu demanda: si las barras no llegan a ella, ese año te faltaría madera.
                </Ayuda>
              </h2>
              <span className="tenue pequeno">m³</span>
            </div>
            <BarrasAnuales
              valores={asignada(a, minutos)}
              referencia={a.demanda}
              etiquetaReferencia={`Tu demanda: ${volumen(a.demanda)} m³`}
              alto={110}
              colorFuerte="var(--grafico-fuerte)"
              colorSuave="var(--grafico-suave)"
              etiqueta={volumen}
              detalle={(v) => `${pct(v / a.demanda)} de tu demanda`}
            />
          </section>

          <section className="datos">
            <Fila izquierda={`Madera madura a ${minutos} min`} derecha={`${volumen(madura)} m³/año`} />
            <Fila izquierda="Aserraderos que compiten por ella" derecha={competidores(a, minutos)} />
            <Fila
              izquierda={
                <span className="con-ayuda">
                  Tu parte estimada
                  <Ayuda titulo="Tu parte estimada" arriba>
                    La madera que te correspondería al año si toda la madera a tu alcance se reparte entre los
                    aserraderos que llegan a ella, según cuánto necesita cada uno. El porcentaje es tu parte de esa
                    madera, no tu demanda cubierta. Un aserradero chico entre muchos grandes recibe una parte pequeña,
                    aunque le alcance para lo que necesita.
                  </Ayuda>
                </span>
              }
              derecha={
                madura > 0
                  ? `${volumen(parte)} m³/año · ${parte > 0 && parte / madura < 0.005 ? "menos de 1 %" : pct(parte / madura)}`
                  : "Sin madera a tu alcance"
              }
            />
          </section>

          <section>
            <h2 className="titulo-m con-ayuda">
              Si amplías el radio de compra
              <Ayuda titulo="Radio de compra">
                Cuánto de tu demanda cubrirías comprando más lejos. Ojo: el modelo supone que los demás aserraderos
                también compran a esa distancia, así que al ampliar el radio aparece más madera pero también más
                competencia. A 150 minutos casi todo el Maule compite por la misma madera.
              </Ayuda>
            </h2>
            <div className="radios">
              {UMBRALES.map((m) => {
                const cm = cobertura(a, m);
                const activo = m === minutos;
                return (
                  <button key={m} type="button" className="radio" aria-pressed={activo} onClick={() => setMinutos(m)}>
                    <span className="radio-etiqueta">{m} min</span>
                    <Pista fraccion={cm} color={activo ? COLOR_ESTADO[estado(cm)] : "#C9C6BD"} />
                    <strong style={{ color: activo ? COLOR_ESTADO[estado(cm)] : undefined }}>{pct(cm)}</strong>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="acciones">
            <button type="button" className="boton boton-primario" onClick={() => window.print()}>
              Descargar ficha en PDF
            </button>
            <a className="boton boton-secundario" href="/explorador/">
              Comparar con otros
            </a>
          </div>

          <p className="nota tenue pequeno">
            Estimación del modelo con el inventario de pequeños y medianos propietarios (INFOR 2022) y caminos de
            OpenStreetMap. Supone que la madera se reparte entre los aserraderos que la alcanzan según su demanda.{" "}
            <a className="enlace solo-pantalla" href="/metodologia/">
              Ver la metodología →
            </a>
          </p>
        </div>
      </aside>

      <div className="arriba-derecha">
        <div className="flotante control-tiempo">
          <SelectorTiempo valor={minutos} cambiar={setMinutos} etiqueta />
        </div>
      </div>

      <div className="leyenda flotante">
        <strong className="con-ayuda">
          Madera madura según tiempo en camión
          <Ayuda titulo="Qué muestra el mapa" arriba>
            Cada cuadrado es 1 km² con plantaciones de terceros que llegan a edad de cosecha entre 2027 y 2031. El
            color indica cuánto se demora un camión desde este aserradero. Lo que queda fuera del tiempo elegido se
            ve más claro. Toca un punto negro para cambiar a ese aserradero.
          </Ayuda>
        </strong>
        <div className="simbolos">
          {BANDAS.map((t, i) => (
            <span key={t}>
              <i className="punto cuadrado" style={{ background: COLOR_BANDA[i] }} /> {t}
            </span>
          ))}
          <span>
            <i className="punto" style={{ background: "var(--tinta)" }} /> Otro aserradero
          </span>
        </div>
      </div>

      {vecino && (
        <div className="tooltip-mapa flotante" style={{ left: vecino.x, top: vecino.y }}>
          <strong>{vecino.v.nombre}</strong>
          <div className="tenue pequeno">
            {vecino.v.ciudad} · {rangoCorto(vecino.v.rango)} m³/año
          </div>
          <span className="enlace pequeno">Clic para ver su ficha →</span>
        </div>
      )}
    </div>
  );
}
