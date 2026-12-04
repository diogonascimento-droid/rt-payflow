"use client";

import { useId, useMemo, useRef, useState } from "react";
import { fieldClass } from "./Field";
import { Icon } from "./Icon";

/** Campo com busca e lista; setas navegam, Enter escolhe, Esc fecha. */
export function Combobox({
  opcoes,
  valor,
  onChange,
  placeholder,
  mono = false,
  erro = false,
  id,
  describedBy,
  vazio = "Nada encontrado",
  className = "",
}: {
  opcoes: string[];
  valor: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
  erro?: boolean;
  id?: string;
  describedBy?: string;
  vazio?: string;
  className?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [ativo, setAtivo] = useState(0);
  const listaId = useId();
  const lista = useRef<HTMLUListElement>(null);

  const filtradas = useMemo(
    () => (busca ? opcoes.filter((o) => o.toLowerCase().includes(busca.toLowerCase())) : opcoes),
    [opcoes, busca]
  );

  const escolher = (o: string) => {
    onChange(o);
    setAberto(false);
    setBusca("");
  };

  const rolarAte = (i: number) =>
    requestAnimationFrame(() => lista.current?.children[i]?.scrollIntoView({ block: "nearest" }));

  return (
    <div className={"relative " + className}>
      <input
        id={id}
        role="combobox"
        aria-expanded={aberto}
        aria-controls={listaId}
        aria-autocomplete="list"
        aria-activedescendant={aberto && filtradas[ativo] ? `${listaId}-${ativo}` : undefined}
        aria-describedby={describedBy}
        aria-invalid={erro || undefined}
        value={aberto ? busca : valor}
        placeholder={aberto && valor ? valor : placeholder}
        onFocus={() => {
          setAberto(true);
          setBusca("");
          setAtivo(Math.max(0, opcoes.indexOf(valor)));
        }}
        onBlur={() => window.setTimeout(() => setAberto(false), 120)}
        onChange={(e) => {
          setBusca(e.target.value);
          setAtivo(0);
          setAberto(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAberto(true);
            const n = Math.min(filtradas.length - 1, ativo + 1);
            setAtivo(n);
            rolarAte(n);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            const n = Math.max(0, ativo - 1);
            setAtivo(n);
            rolarAte(n);
          } else if (e.key === "Enter" && aberto && filtradas[ativo]) {
            e.preventDefault();
            escolher(filtradas[ativo]);
          } else if (e.key === "Escape" && aberto) {
            e.stopPropagation();
            setAberto(false);
          }
        }}
        autoComplete="off"
        className={fieldClass(erro, "pr-9 " + (mono ? "font-mono text-sm" : ""))}
      />
      <Icon name="chevron-down" size={14} className="absolute right-3 top-3 text-text-faint pointer-events-none" />
      {aberto && (
        <ul
          ref={lista}
          id={listaId}
          role="listbox"
          className="popover absolute top-[44px] left-0 right-0 z-[30] m-0 p-1 list-none bg-surface border border-border rounded-sm shadow-popover max-h-[220px] overflow-auto"
        >
          {filtradas.map((o, i) => (
            <li
              key={o}
              id={`${listaId}-${i}`}
              role="option"
              aria-selected={o === valor}
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(o);
              }}
              onMouseEnter={() => setAtivo(i)}
              className={
                "flex items-center gap-2 px-2.5 py-2 rounded-xs cursor-pointer text-sm " +
                (mono ? "font-mono " : "") +
                (i === ativo ? "bg-subtle text-text-strong" : "text-text-body")
              }
            >
              <span className="flex-1 truncate">{o}</span>
              {o === valor && <Icon name="check" size={14} className="text-success" />}
            </li>
          ))}
          {filtradas.length === 0 && <li className="px-2.5 py-2 text-sm text-text-faint">{vazio}</li>}
        </ul>
      )}
    </div>
  );
}
