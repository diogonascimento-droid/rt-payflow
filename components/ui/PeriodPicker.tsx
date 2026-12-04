"use client";

import { useEffect, useRef } from "react";
import { usePeriod } from "@/lib/usePeriod";
import { Icon } from "./Icon";
import { Button } from "./Button";

const DIAS = ["S", "T", "Q", "Q", "S", "S", "D"];

/**
 * Seletor de período único do app: ‹ período › + calendário com atalhos.
 * O período é global (vale para todas as telas e vai para a URL).
 */
export function PeriodPicker({ datas, escuro = false }: { datas?: string[]; escuro?: boolean }) {
  const p = usePeriod(undefined, datas);
  const raiz = useRef<HTMLDivElement>(null);
  const { aberto, fechar } = p;

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) fechar();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        fechar();
      }
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc, true);
    };
  }, [aberto, fechar]);

  const seta =
    "pressable w-8 h-9 inline-flex items-center justify-center border-0 bg-transparent cursor-pointer " +
    (escuro ? "text-text-on-dark-muted hover:text-text-on-dark" : "text-text-faint hover:text-text-strong");

  return (
    <div ref={raiz} className="relative">
      <div
        className={
          "inline-flex items-center rounded-sm border " +
          (escuro ? "bg-ink-2 border-ink-line surface-dark" : "bg-surface border-input")
        }
      >
        <button type="button" className={seta} onClick={() => p.deslocar(-1)} aria-label="Período anterior">
          <Icon name="chevron-left" size={16} />
        </button>
        <button
          type="button"
          onClick={() => (aberto ? fechar() : p.abrir())}
          aria-expanded={aberto}
          aria-haspopup="dialog"
          className={
            "pressable h-9 px-2 inline-flex items-center gap-2 border-0 bg-transparent cursor-pointer text-sm font-medium tabular " +
            (escuro ? "text-text-on-dark" : "text-text-strong")
          }
        >
          <Icon name="calendar" size={14} className={escuro ? "text-lima-ui" : "text-text-faint"} />
          <span className="capitalize">{p.rotuloCurto}</span>
        </button>
        <button type="button" className={seta} onClick={() => p.deslocar(1)} aria-label="Próximo período">
          <Icon name="chevron-right" size={16} />
        </button>
      </div>

      {aberto && (
        <div
          role="dialog"
          aria-label="Escolher período"
          className="popover popover-right absolute right-0 top-[calc(100%+6px)] z-[30] bg-surface text-text-body border border-border rounded-md shadow-popover flex flex-col sm:flex-row w-[min(92vw,460px)]"
        >
          <div className="flex sm:flex-col gap-1 p-2 sm:w-[150px] border-b sm:border-b-0 sm:border-r border-border overflow-x-auto scrollbar-none">
            {[
              { r: "Mês atual", f: p.mesAtual },
              { r: "Mês passado", f: p.mesPassado },
              { r: "Este ano", f: p.esteAno },
              ...(p.temDatasDisponiveis ? [{ r: "Tudo", f: p.periodoTotal }] : []),
            ].map((a) => (
              <button
                key={a.r}
                type="button"
                onClick={a.f}
                className="pressable text-left whitespace-nowrap h-8 px-2.5 rounded-sm border-0 bg-transparent cursor-pointer text-sm text-text-body hover:bg-subtle"
              >
                {a.r}
              </button>
            ))}
          </div>
          <div className="p-3 flex-1">
            <div className="flex items-center justify-between mb-2">
              <button type="button" onClick={p.mesAnterior} className={seta} aria-label="Mês anterior no calendário">
                <Icon name="chevron-left" size={16} />
              </button>
              <span className="text-sm font-semibold text-text-strong font-heading">{p.calLabel}</span>
              <button type="button" onClick={p.mesProximo} className={seta} aria-label="Próximo mês no calendário">
                <Icon name="chevron-right" size={16} />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {DIAS.map((d, i) => (
                <span key={i} className="text-cap text-text-faint py-1">
                  {d}
                </span>
              ))}
              {p.celulas.map((c, i) =>
                c.vazio ? (
                  <span key={i} />
                ) : (
                  <button
                    key={i}
                    type="button"
                    onClick={() => c.data && p.selecionarData(c.data)}
                    aria-pressed={c.selecionado}
                    className={
                      "h-8 rounded-sm border-0 cursor-pointer text-sm tabular transition-colors duration-100 " +
                      (c.selecionado
                        ? "bg-ink text-text-on-dark font-semibold"
                        : c.emIntervalo
                        ? "bg-lima-soft text-text-strong"
                        : "bg-transparent text-text-body hover:bg-subtle") +
                      (c.hoje && !c.selecionado ? " underline decoration-lima-ui decoration-2 underline-offset-4" : "")
                    }
                  >
                    {c.dia}
                  </button>
                )
              )}
            </div>
            <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-border">
              <span className="text-label text-text-faint tabular">{p.rotuloSelecao}</span>
              <Button variant="dark" size="sm" onClick={p.aplicar}>
                Aplicar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
