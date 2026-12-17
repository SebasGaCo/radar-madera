import { type MouseEvent as ClicReact, type ReactNode, type TouchEvent as ToqueReact, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ANOS, type Minutos, UMBRALES } from "../lib/datos";

export function Marca({ compacta = false }: { compacta?: boolean }) {
  return (
    <a href="/" className="marca">
      <img className="logo" src="/marca/logo-simple.svg" alt="" width="28" height="28" />
      {!compacta && <span>Radar de madera</span>}
    </a>
  );
}

export function SelectorTiempo({
  valor,
  cambiar,
  corto = false,
  etiqueta = false,
}: {
  valor: Minutos;
  cambiar: (m: Minutos) => void;
  corto?: boolean;
  etiqueta?: boolean;
}) {
  return (
    <div className="selector-tiempo">
      {etiqueta && <span className="secundario">Viaje en camión</span>}
      <div className="segmentado" role="group" aria-label="Tiempo de viaje en camión">
        {UMBRALES.map((m) => (
          <button key={m} type="button" aria-pressed={valor === m} onClick={() => cambiar(m)}>
            {corto && m !== valor ? m : `${m} min`}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Barras anuales 2027–2036. Los primeros cinco años van en color fuerte.
 * `referencia` dibuja una línea punteada (por ejemplo, la demanda del aserradero).
 */
export function BarrasAnuales({
  valores,
  alto = 84,
  maximo,
  referencia,
  etiquetaReferencia,
  colorFuerte = "var(--oferta-5)",
  colorSuave = "var(--oferta-1)",
  resaltado,
  alElegir,
  etiqueta,
  detalle,
}: {
  valores: number[];
  alto?: number;
  maximo?: number;
  referencia?: number;
  etiquetaReferencia?: string;
  colorFuerte?: string;
  colorSuave?: string;
  resaltado?: number | null;
  alElegir?: (indice: number) => void;
  /** Cifra corta de cada barra: se muestra en la burbuja y sobre la barra al imprimir. */
  etiqueta?: (valor: number) => string;
  /** Línea extra de la burbuja que se abre al tocar una barra. */
  detalle?: (valor: number, indice: number) => ReactNode;
}) {
  const tope = (maximo ?? Math.max(...valores, referencia ?? 0) * 1.05) || 1;
  const yRef = referencia != null ? alto - (referencia / tope) * alto : null;
  const conBurbuja = !alElegir && !!etiqueta;
  const [abierta, setAbierta] = useState<number | null>(null);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (abierta == null) return;
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierta(null);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierta(null);
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierta]);

  const n = valores.length;
  const lado = (i: number) => (i < 2 ? "izquierda" : i > n - 3 ? "derecha" : "");

  return (
    <div className="barras" ref={caja}>
      <div className="barras-area" style={{ height: alto }}>
        {valores.map((v, i) => {
          const activo = abierta != null ? abierta === i : resaltado == null ? i < 5 : resaltado === i;
          const altura = Math.max(2, (v / tope) * 100);
          return (
            <button
              key={ANOS[i]}
              type="button"
              className="barra"
              title={etiqueta ? `${ANOS[i]}: ${etiqueta(v)} m³` : `${ANOS[i]}`}
              aria-pressed={conBurbuja ? abierta === i : undefined}
              disabled={!alElegir && !conBurbuja}
              onClick={() => (alElegir ? alElegir(i) : setAbierta((x) => (x === i ? null : i)))}
              style={{ height: `${altura}%`, background: activo ? colorFuerte : colorSuave }}
            >
              {etiqueta && <span className="barra-valor">{etiqueta(v)}</span>}
            </button>
          );
        })}
        {conBurbuja && abierta != null && (
          <div
            className={`burbuja-barra ${lado(abierta)}`}
            role="status"
            style={{
              left: `${((abierta + 0.5) / n) * 100}%`,
              bottom: `calc(${Math.max(2, (valores[abierta] / tope) * 100)}% + 8px)`,
            }}
          >
            <span className="tenue">{ANOS[abierta]}</span>
            <strong>{etiqueta!(valores[abierta])} m³</strong>
            {detalle && <span>{detalle(valores[abierta], abierta)}</span>}
          </div>
        )}
        {yRef != null && (
          <div className={`barras-ref ${yRef > alto * 0.55 ? "etiqueta-arriba" : ""}`} style={{ top: yRef }}>
            {etiquetaReferencia && <span>{etiquetaReferencia}</span>}
          </div>
        )}
      </div>
      <div className="barras-ejes tenue pequeno">
        <span>2027</span>
        <span>2031</span>
        <span>2036</span>
      </div>
    </div>
  );
}

export function Pista({ fraccion, color }: { fraccion: number; color: string }) {
  return (
    <div className="pista">
      <span style={{ width: `${Math.min(100, Math.max(3, fraccion * 100))}%`, background: color }} />
    </div>
  );
}

export function Fila({ izquierda, derecha }: { izquierda: ReactNode; derecha: ReactNode }) {
  return (
    <div className="fila-dato">
      <span className="secundario">{izquierda}</span>
      <strong>{derecha}</strong>
    </div>
  );
}

/**
 * Botón "?" con una explicación breve que se abre al tocarlo y se cierra al tocar fuera.
 * El globo va en <body> con posición fija: así no lo recortan paneles con desplazamiento ni lo
 * descoloca un ancestro con transform.
 */
export function Ayuda({ titulo, children, arriba = false }: { titulo: string; children: ReactNode; arriba?: boolean }) {
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const caja = useRef<HTMLSpanElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const globo = useRef<HTMLSpanElement>(null);
  const abierta = pos != null;

  const alternar = () => {
    if (abierta || !boton.current) return setPos(null);
    const r = boton.current.getBoundingClientRect();
    const ancho = Math.min(290, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left - 12, window.innerWidth - ancho - 12));
    setPos(arriba ? { left, bottom: window.innerHeight - r.top + 8 } : { left, top: r.bottom + 8 });
  };

  useEffect(() => {
    if (!abierta) return;
    const cerrar = (e: Event) => {
      const t = e.target as Node;
      if (!caja.current?.contains(t) && !globo.current?.contains(t)) setPos(null);
    };
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setPos(null);
    document.addEventListener("pointerdown", cerrar);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", cerrar);
    document.addEventListener("scroll", cerrar, true);
    return () => {
      document.removeEventListener("pointerdown", cerrar);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", cerrar);
      document.removeEventListener("scroll", cerrar, true);
    };
  }, [abierta]);

  return (
    <span className="ayuda" ref={caja}>
      <button
        ref={boton}
        type="button"
        className="ayuda-boton"
        aria-label={`Qué es: ${titulo}`}
        aria-expanded={abierta}
        onClick={alternar}
      >
        ?
      </button>
      {pos &&
        createPortal(
          <span ref={globo} className="ayuda-globo flotante" role="dialog" aria-label={titulo} style={pos}>
            <strong>{titulo}</strong>
            {children}
          </span>,
          document.body,
        )}
    </span>
  );
}

const ES_MOVIL = () => typeof window !== "undefined" && window.innerWidth <= 760;

/**
 * Hoja inferior del móvil: se pliega deslizando la manilla hacia abajo (o al mover el mapa)
 * y se despliega tocándola o deslizándola hacia arriba.
 */
export function useHoja() {
  const [plegada, setPlegada] = useState(false);
  const inicio = useRef<number | null>(null);
  const mapa = useRef<MapaConPaneo | null>(null);
  const altoAbierta = useRef(0);
  const desplazamiento = useRef(0);
  const estado = useRef(false);
  const ALTO_PLEGADA = 150;

  // Al plegar o desplegar con la manilla, el mapa se corre para que lo visible siga centrado.
  const cambiar = (plegar: boolean, desdeMapa = false) => {
    if (estado.current === plegar) return;
    estado.current = plegar;
    const panel = document.querySelector<HTMLElement>(".panel-lateral");
    if (plegar && panel) {
      altoAbierta.current = panel.getBoundingClientRect().height;
      // Plegada, la hoja muestra siempre su inicio (manilla y título), aunque se haya leído hasta abajo.
      // Al abrirla de nuevo vuelve a donde estaba.
      desplazamiento.current = panel.scrollTop;
      panel.scrollTop = 0;
    } else if (panel) {
      const y = desplazamiento.current;
      requestAnimationFrame(() => panel.scrollTo({ top: y, behavior: "smooth" }));
    }
    const delta = (altoAbierta.current - ALTO_PLEGADA) / 2;
    if (!desdeMapa && delta > 0) mapa.current?.panBy([0, plegar ? -delta : delta], { duration: 250 });
    setPlegada(plegar);
  };

  const asa = {
    className: "asa",
    type: "button" as const,
    "aria-label": plegada ? "Mostrar panel" : "Minimizar panel",
    "aria-expanded": !plegada,
    onClick: () => cambiar(!plegada),
    onTouchStart: (e: ToqueReact) => {
      inicio.current = e.touches[0].clientY;
    },
    onTouchEnd: (e: ToqueReact) => {
      if (inicio.current == null) return;
      const dy = e.changedTouches[0].clientY - inicio.current;
      inicio.current = null;
      if (Math.abs(dy) < 24) return; // un toque: lo resuelve onClick
      e.preventDefault();
      cambiar(dy > 0);
    },
  };
  // Plegada, toda la parte visible de la hoja sirve para abrirla: un toque o deslizar hacia arriba.
  // Así no hace falta acertarle a la manilla, que es chica para un dedo.
  const panel = {
    onClickCapture: (e: ClicReact) => {
      if (!estado.current || (e.target as HTMLElement).closest(".asa")) return;
      e.preventDefault();
      e.stopPropagation();
      cambiar(false);
    },
    onTouchStart: (e: ToqueReact) => {
      if (estado.current && !(e.target as HTMLElement).closest(".asa")) inicio.current = e.touches[0].clientY;
    },
    onTouchEnd: (e: ToqueReact) => {
      if (!estado.current || inicio.current == null || (e.target as HTMLElement).closest(".asa")) return;
      const dy = e.changedTouches[0].clientY - inicio.current;
      inicio.current = null;
      if (dy < -24) {
        e.preventDefault();
        cambiar(false);
      }
    },
  };
  // Al arrastrar o hacer zoom con los dedos en el mapa, la hoja se pliega sola (sin mover el mapa).
  // Los movimientos del propio sitio (encuadres) no traen evento original y no la pliegan.
  const plegarAlMoverMapa = useCallback((m: MapaConPaneo) => {
    mapa.current = m;
    const plegar = (e: { originalEvent?: unknown }) => ES_MOVIL() && e.originalEvent != null && cambiar(true, true);
    m.on("dragstart", plegar);
    m.on("zoomstart", plegar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Al cambiar de contenido (otro aserradero), la hoja se abrirá desde el inicio.
  const olvidarPosicion = useCallback(() => {
    desplazamiento.current = 0;
  }, []);
  return { plegada, asa, panel, plegarAlMoverMapa, olvidarPosicion, clase: plegada ? "plegada" : "" };
}

interface MapaConPaneo {
  on: (evento: string, fn: (e: { originalEvent?: unknown }) => void) => unknown;
  panBy: (desplazamiento: [number, number], opciones?: { duration: number }) => unknown;
}
