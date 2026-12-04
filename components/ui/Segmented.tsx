"use client";

import { useIndicador } from "./useIndicador";

/** Controle segmentado com pílula deslizante. */
export function Segmented<T extends string>({
  opcoes,
  valor,
  onChange,
  label,
  escuro = false,
  size = "md",
}: {
  opcoes: { valor: T; rotulo: React.ReactNode }[];
  valor: T;
  onChange: (v: T) => void;
  label: string;
  escuro?: boolean;
  size?: "sm" | "md";
}) {
  const { container, indicador } = useIndicador<HTMLDivElement, HTMLSpanElement>(valor);
  return (
    <div
      ref={container}
      role="radiogroup"
      aria-label={label}
      className={
        "relative inline-flex p-0.5 rounded-pill border " + (escuro ? "bg-ink-2 border-ink-line" : "bg-subtle border-border")
      }
    >
      <span
        ref={indicador}
        aria-hidden
        className={
          "indicador absolute left-0 top-0.5 bottom-0.5 rounded-pill " +
          (escuro ? "bg-lima-ui" : "bg-surface shadow-[0_1px_3px_rgba(16,18,16,0.14)]")
        }
      />
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={ativo}
            data-ativo={ativo}
            onClick={() => onChange(o.valor)}
            className={
              "relative z-[1] border-0 bg-transparent rounded-pill cursor-pointer font-medium transition-colors duration-150 " +
              (size === "sm" ? "h-7 px-3 text-label " : "h-8 px-3.5 text-sm ") +
              (escuro
                ? ativo
                  ? "text-ink"
                  : "text-text-on-dark-muted hover:text-text-on-dark"
                : ativo
                ? "text-text-strong"
                : "text-text-muted hover:text-text-strong")
            }
          >
            {o.rotulo}
          </button>
        );
      })}
    </div>
  );
}
