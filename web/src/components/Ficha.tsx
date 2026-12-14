import type { Map as MapaMaplibre } from "maplibre-gl";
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
import { BarrasAnuales, Fila, Pista, SelectorTiempo } from "./ui";

interface Props {
  aserradero: Aserradero;
  vecinos: Pick<Aserradero, "id" | "lon" | "lat">[];
}

const COLOR_BANDA = ["#0C4254", "#3F8C8E", "#9CC7C0"];

export default function Ficha({ aserradero: a, vecinos }: Props) {
  const [minutos, setMinutos] = useState<Minutos>(90);
  const mapaRef = useRef<MapaMaplibre | null>(null);
  const [listo, setListo] = useState(false);

  const c = cobertura(a, minutos);
  const est = estado(c);
  const parte = primerTramo(asignada(a, minutos));
  const madura = primerTramo(accesible(a, minutos));
  const faltante = a.demanda - parte;

  // Vista inicial: un recuadro de ~1,5° alrededor del aserradero; luego se ajusta al alcance real.
  const limites: [[number, number], [number, number]] = [
    [a.lon - 0.6, a.lat - 0.75],
    [a.lon + 1.4, a.lat + 0.75],
  ];

  const alCargar = useCallback(
    async (mapa: MapaMaplibre) => {
      mapaRef.current = mapa;
      const [celdas, alcance] = await Promise.all([
        cargarJSON<Celda[]>("/datos/celdas.json"),
        cargarJSON<[number, number][]>(`/datos/alcance/${a.id}.json`),
      ]);
      const minutosPorCelda = new Map(alcance);
      const enAlcance = celdas.filter((c) => minutosPorCelda.has(c[0]));
      const datos = celdasGeoJSON(enAlcance, (c) => ({ min: minutosPorCelda.get(c[0]) ?? 999 }));

      mapa.addSource("alcance", { type: "geojson", data: datos });
      mapa.addLayer(
        {
          id: "alcance",
          type: "fill",
          source: "alcance",
          paint: {
            "fill-color": ["step", ["get", "min"], COLOR_BANDA[0], 60.5, COLOR_BANDA[1], 90.5, COLOR_BANDA[2]],
            "fill-opacity": 0.9,
          },
        },
        CAPA_ROTULOS,
      );

      mapa.addSource("vecinos", {
        type: "geojson",
        data: aserraderosGeoJSON(
          vecinos.filter((v) => v.id !== a.id),
          () => ({}),
        ),
      });
      mapa.addLayer({
        id: "vecinos",
        type: "circle",
        source: "vecinos",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 2.5, 11, 5],
          "circle-color": "#16181A",
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 1.2,
        },
      });
      mapa.addSource("este", { type: "geojson", data: aserraderosGeoJSON([a], () => ({})) });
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

      // Ajusta la vista a la madera alcanzable en 120 min.
      if (enAlcance.length) {
        const lons = enAlcance.map((c) => c[1]);
        const lats = enAlcance.map((c) => c[2]);
        const panelAncho = window.innerWidth > 760 ? 470 : 20;
        mapa.fitBounds(
          [
            [Math.min(...lons, a.lon), Math.min(...lats, a.lat)],
            [Math.max(...lons, a.lon), Math.max(...lats, a.lat)],
          ],
          {
            padding: {
              left: panelAncho,
              right: 60,
              top: 80,
              bottom: window.innerWidth > 760 ? 90 : window.innerHeight * 0.55,
            },
            duration: 0,
          },
        );
      }
      setListo(true);
    },
    [a, vecinos],
  );

  // Las celdas fuera del tiempo elegido se atenúan.
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!listo || !mapa?.getLayer("alcance")) return;
    mapa.setPaintProperty("alcance", "fill-opacity", ["case", ["<=", ["get", "min"], minutos], 0.92, 0.18]);
  }, [minutos, listo]);

  return (
    <div className="pantalla-mapa ficha">
      <Mapa limites={limites} relleno={{ left: 470 }} alCargar={alCargar} />

      <aside className="panel flotante panel-lateral panel-ficha">
        <a className="volver secundario" href="/">
          ← Panorama del Maule
        </a>

        <header className="ficha-titulo">
          <h1 className="titulo-l">{a.nombre}</h1>
          <p className="tenue">
            {a.ciudad} · {a.especies} · {rangoCorto(a.rango)} m³/año
          </p>
        </header>

        <section className="bloque-cifra">
          <p className="secundario">Demanda cubierta con madera de terceros a {minutos} min</p>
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
            <h2 className="titulo-m">Tu parte de la oferta, año a año</h2>
            <span className="tenue pequeno">m³</span>
          </div>
          <BarrasAnuales
            valores={asignada(a, minutos)}
            referencia={a.demanda}
            etiquetaReferencia={`Tu demanda: ${volumen(a.demanda)} m³`}
            alto={110}
            colorFuerte="var(--oferta-5)"
            colorSuave="var(--oferta-3)"
          />
        </section>

        <section className="datos">
          <Fila izquierda={`Madera madura a ${minutos} min`} derecha={`${volumen(madura)} m³/año`} />
          <Fila izquierda="Aserraderos que compiten por ella" derecha={competidores(a, minutos)} />
          <Fila izquierda="Tu parte estimada" derecha={`${volumen(parte)} m³/año · ${pct(parte / madura)}`} />
        </section>

        <section>
          <h2 className="titulo-m">Si amplías el radio de compra</h2>
          <div className="radios">
            {UMBRALES.map((m) => {
              const cm = cobertura(a, m);
              const activo = m === minutos;
              return (
                <button key={m} type="button" className="radio" aria-pressed={activo} onClick={() => setMinutos(m)}>
                  <span className="radio-etiqueta">{m} min</span>
                  <Pista fraccion={cm} color={activo ? COLOR_ESTADO[estado(cm)] : "#D9D6CE"} />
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
          OpenStreetMap. Supone que la madera se reparte entre los aserraderos que la alcanzan según su demanda.
        </p>
      </aside>

      <div className="arriba-derecha">
        <div className="flotante control-tiempo">
          <SelectorTiempo valor={minutos} cambiar={setMinutos} etiqueta />
        </div>
      </div>

      <div className="leyenda flotante">
        <strong className="pequeno">Plantaciones con madera madura, según tiempo en camión</strong>
        <div className="simbolos">
          {["hasta 60 min", "60–90 min", "90–120 min"].map((t, i) => (
            <span key={t}>
              <i className="punto cuadrado" style={{ background: COLOR_BANDA[i] }} /> {t}
            </span>
          ))}
          <span>
            <i className="punto" style={{ background: "var(--tinta)" }} /> Otro aserradero
          </span>
        </div>
      </div>
    </div>
  );
}
