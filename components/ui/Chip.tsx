"use client";

import { Icon, IconName } from "./Icon";

/** Chip de escolha/filtro. `ativo` = selecionado; `contagem` aparece à direita. */
export function Chip({
  ativo,
  onClick,
  children,
  contagem,
  icon,
  marcado,
  disabled,
  className = "",
  title,
}: {
  ativo?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  contagem?: number;
  icon?: IconName;
  /** marca discreta (ex.: "último usado") */
  marcado?: string;
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={ativo}
      title={title}
      className={
        "pressable inline-flex items-center gap-1.5 h-8 pointer-coarse:h-11 px-3 rounded-pill border text-sm cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed " +
        (ativo
          ? "bg-ink text-text-on-dark border-ink"
          : "bg-surface text-text-body border-input hover:border-ink") +
        " " +
        className
      }
    >
      {icon && <Icon name={icon} size={14} />}
      {children}
      {marcado && (
        <span className={"text-cap font-medium " + (ativo ? "text-lima-ui" : "text-lima-text")}>{marcado}</span>
      )}
      {contagem !== undefined && (
        <span
          className={
            "tabular font-mono text-cap px-1.5 rounded-pill " +
            (ativo ? "bg-ink-3 text-text-on-dark-muted" : "bg-subtle text-text-faint")
          }
        >
          {contagem}
        </span>
      )}
    </button>
  );
}
