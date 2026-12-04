"use client";

import { useIndicador } from "./useIndicador";

/** Abas com sublinhado deslizante e contador. */
export function Tabs<T extends string>({
  abas,
  valor,
  onChange,
  label,
}: {
  abas: { valor: T; rotulo: string; contagem?: number }[];
  valor: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const { container, indicador } = useIndicador<HTMLDivElement, HTMLSpanElement>(valor);
  const mover = (dir: 1 | -1) => {
    const i = abas.findIndex((a) => a.valor === valor);
    const prox = abas[(i + dir + abas.length) % abas.length];
    onChange(prox.valor);
    requestAnimationFrame(() => container.current?.querySelector<HTMLElement>('[data-ativo="true"]')?.focus());
  };
  return (
    <div
      ref={container}
      role="tablist"
      aria-label={label}
      className="relative flex gap-1 border-b border-border overflow-x-auto scrollbar-none"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") mover(1);
        if (e.key === "ArrowLeft") mover(-1);
      }}
    >
      {abas.map((a) => {
        const ativo = a.valor === valor;
        return (
          <button
            key={a.valor}
            type="button"
            role="tab"
            aria-selected={ativo}
            tabIndex={ativo ? 0 : -1}
            data-ativo={ativo}
            onClick={() => onChange(a.valor)}
            className={
              "relative h-10 px-3 border-0 bg-transparent cursor-pointer text-base font-medium whitespace-nowrap inline-flex items-center gap-2 transition-colors duration-150 " +
              (ativo ? "text-text-strong" : "text-text-muted hover:text-text-strong")
            }
          >
            {a.rotulo}
            {a.contagem !== undefined && (
              <span
                className={
                  "tabular font-mono text-cap px-1.5 rounded-pill " +
                  (ativo ? "bg-ink text-text-on-dark" : "bg-subtle text-text-faint")
                }
              >
                {a.contagem}
              </span>
            )}
          </button>
        );
      })}
      <span ref={indicador} aria-hidden className="indicador absolute left-0 bottom-0 h-0.5 bg-ink rounded-pill" />
    </div>
  );
}
