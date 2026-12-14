import type { ReactNode } from "react";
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
}) {
  const tope = maximo ?? Math.max(...valores, referencia ?? 0) * 1.05;
  const yRef = referencia != null ? alto - (referencia / tope) * alto : null;
  return (
    <div className="barras">
      <div className="barras-area" style={{ height: alto }}>
        {valores.map((v, i) => {
          const activo = resaltado == null ? i < 5 : resaltado === i;
          return (
            <button
              key={ANOS[i]}
              type="button"
              className="barra"
              title={`${ANOS[i]}`}
              disabled={!alElegir}
              onClick={() => alElegir?.(i)}
              style={{
                height: `${Math.max(2, (v / tope) * 100)}%`,
                background: activo ? colorFuerte : colorSuave,
              }}
            />
          );
        })}
        {yRef != null && (
          <div className="barras-ref" style={{ top: yRef }}>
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
