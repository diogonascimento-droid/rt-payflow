"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "./Button";

const FOCAVEIS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Mantém montado durante a animação de saída. */
function useSaida(aberto: boolean) {
  const [montado, setMontado] = useState(aberto);
  const [anterior, setAnterior] = useState(aberto);
  if (aberto !== anterior) {
    setAnterior(aberto);
    if (aberto) setMontado(true);
  }
  return { montado, saindo: montado && !aberto, desmontar: () => setMontado(false) };
}

/** Prende o foco, fecha no Esc, trava a rolagem do fundo e devolve o foco ao sair. */
function useModal(ativo: boolean, painel: React.RefObject<HTMLElement | null>, onFechar: () => void) {
  const fecharRef = useRef(onFechar);
  useEffect(() => {
    fecharRef.current = onFechar;
  });
  useEffect(() => {
    if (!ativo) return;
    const anterior = document.activeElement as HTMLElement | null;
    const el = painel.current;
    const inicial = el?.querySelector<HTMLElement>("[data-autofocus]") ?? el?.querySelector<HTMLElement>(FOCAVEIS);
    requestAnimationFrame(() => inicial?.focus());
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        fecharRef.current();
        return;
      }
      if (e.key !== "Tab" || !el) return;
      const itens = Array.from(el.querySelectorAll<HTMLElement>(FOCAVEIS)).filter((n) => n.offsetParent !== null);
      if (itens.length === 0) return;
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
      anterior?.focus?.();
    };
  }, [ativo, painel]);
}

/**
 * Painel lateral no computador; folha inferior no celular (arrastar para baixo fecha,
 * por distância ou por velocidade).
 */
export function Sheet({
  aberto,
  onFechar,
  titulo,
  subtitulo,
  children,
  rodape,
  largura = 480,
}: {
  aberto: boolean;
  onFechar: () => void;
  titulo: string;
  subtitulo?: React.ReactNode;
  children: React.ReactNode;
  rodape?: React.ReactNode;
  largura?: number;
}) {
  const { montado, saindo, desmontar } = useSaida(aberto);
  const painel = useRef<HTMLDivElement>(null);
  useModal(aberto, painel, onFechar);

  const arraste = useRef<{ y0: number; t0: number; dy: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (window.matchMedia("(min-width: 768px)").matches || arraste.current) return;
    arraste.current = { y0: e.clientY, t0: performance.now(), dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (painel.current) painel.current.style.transition = "none";
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const a = arraste.current;
    if (!a || !painel.current) return;
    const bruto = e.clientY - a.y0;
    // para cima: atrito crescente em vez de parede
    a.dy = bruto < 0 ? -Math.sqrt(-bruto) * 2 : bruto;
    painel.current.style.transform = `translateY(${a.dy}px)`;
  };
  const onPointerUp = () => {
    const a = arraste.current;
    arraste.current = null;
    const el = painel.current;
    if (!a || !el) return;
    const vel = Math.abs(a.dy) / Math.max(1, performance.now() - a.t0);
    el.style.transition = "transform 240ms cubic-bezier(0.32, 0.72, 0, 1)";
    if (a.dy > 120 || (a.dy > 20 && vel > 0.11)) {
      el.style.transform = "translateY(100%)";
      window.setTimeout(onFechar, 200);
    } else {
      el.style.transform = "";
    }
  };

  if (!montado) return null;

  return createPortal(
    <div className="fixed inset-0 z-[50] flex items-end md:items-stretch md:justify-end">
      <div
        className="backdrop absolute inset-0 bg-ink/40"
        data-saindo={saindo}
        onClick={onFechar}
        aria-hidden
      />
      <div
        ref={painel}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        data-saindo={saindo}
        onAnimationEnd={(e) => {
          if (saindo && e.target === e.currentTarget) {
            desmontar();
          }
        }}
        style={{ ["--w" as string]: `${largura}px` }}
        className="sheet motion-sutil relative w-full md:w-[var(--w)] max-h-[94dvh] md:max-h-none md:h-full bg-surface rounded-t-md md:rounded-none shadow-overlay flex flex-col"
      >
        <div
          className="md:hidden flex justify-center pt-2.5 pb-1 touch-none cursor-grab"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          aria-hidden
        >
          <span className="w-10 h-1 rounded-pill bg-input" />
        </div>
        <header className="flex items-start gap-3 px-5 md:px-6 pt-2 md:pt-5 pb-4 border-b border-border">
          <div className="flex-1 min-w-0">
            <h2 className="m-0 font-heading text-section font-semibold text-text-strong">{titulo}</h2>
            {subtitulo && <p className="m-0 mt-0.5 text-sm text-text-faint">{subtitulo}</p>}
          </div>
          <IconButton icon="x" label="Fechar (Esc)" onClick={onFechar} />
        </header>
        <div className="flex-1 overflow-y-auto px-5 md:px-6 py-5">{children}</div>
        {rodape && (
          <footer className="px-5 md:px-6 py-3.5 border-t border-border bg-surface pb-[max(14px,env(safe-area-inset-bottom))]">
            {rodape}
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
}

/** Diálogo central pequeno (confirmações raras). */
export function Dialog({
  aberto,
  onFechar,
  titulo,
  children,
  rodape,
}: {
  aberto: boolean;
  onFechar: () => void;
  titulo: string;
  children: React.ReactNode;
  rodape?: React.ReactNode;
}) {
  const { montado, saindo, desmontar } = useSaida(aberto);
  const painel = useRef<HTMLDivElement>(null);
  useModal(aberto, painel, onFechar);
  if (!montado) return null;
  return createPortal(
    <div className="fixed inset-0 z-[50] flex items-center justify-center p-4">
      <div className="backdrop absolute inset-0 bg-ink/40" data-saindo={saindo} onClick={onFechar} aria-hidden />
      <div
        ref={painel}
        role="alertdialog"
        aria-modal="true"
        aria-label={titulo}
        data-saindo={saindo}
        onAnimationEnd={(e) => saindo && e.target === e.currentTarget && desmontar()}
        className="dialog relative w-full max-w-[420px] bg-surface rounded-md shadow-overlay p-5"
      >
        <h2 className="m-0 font-heading text-section font-semibold text-text-strong">{titulo}</h2>
        <div className="mt-2 text-base text-text-muted">{children}</div>
        {rodape && <div className="mt-5 flex justify-end gap-2">{rodape}</div>}
      </div>
    </div>,
    document.body
  );
}
