"use client";

import { useId } from "react";

/** Classe dos campos de texto/seleção. Erro = borda vermelha; foco = borda tinta + anel lima (globals.css). */
export function fieldClass(erro = false, extra = "") {
  return (
    "field w-full h-10 px-3 rounded-sm bg-surface text-base text-text-body placeholder:text-text-faint border transition-[border-color,box-shadow] duration-150 " +
    (erro ? "border-danger-strong " : "border-input hover:border-text-faint ") +
    extra
  );
}

/**
 * Rótulo + campo + dica/erro. Passe uma função como filho para receber o id
 * (liga o <label> ao campo e o erro ao aria-describedby).
 */
export function Field({
  label,
  hint,
  erro,
  opcional,
  children,
  className = "",
  shake,
}: {
  label: string;
  hint?: React.ReactNode;
  erro?: string | null;
  opcional?: boolean;
  children: React.ReactNode | ((p: { id: string; describedBy?: string; invalid: boolean }) => React.ReactNode);
  className?: string;
  /** muda de valor para tremer de novo */
  shake?: number;
}) {
  const id = useId();
  const descId = `${id}-desc`;
  const temDesc = !!erro || !!hint;
  return (
    <div className={"flex flex-col gap-1.5 " + className}>
      <label htmlFor={id} className="text-label font-medium text-text-muted">
        {label}
        {opcional && <span className="font-normal text-text-faint"> · opcional</span>}
      </label>
      <div key={shake} className={shake ? "anim-shake" : undefined}>
        {typeof children === "function"
          ? children({ id, describedBy: temDesc ? descId : undefined, invalid: !!erro })
          : children}
      </div>
      {erro ? (
        <p id={descId} role="alert" className="m-0 text-label text-danger anim-in">
          {erro}
        </p>
      ) : hint ? (
        <p id={descId} className="m-0 text-label text-text-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
