"use client";

import { useEffect, useRef, useState } from "react";

const reduzMovimento = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Conta de um valor até outro (ease-out). Na primeira vez parte de 0
 * (momento expressivo); nas trocas parte do valor anterior.
 */
export function useCountUp(alvo: number, duracao = 700) {
  const [valor, setValor] = useState(0);
  const atual = useRef(0);
  useEffect(() => {
    const de = atual.current;
    if (reduzMovimento() || de === alvo) {
      const id = requestAnimationFrame(() => {
        atual.current = alvo;
        setValor(alvo);
      });
      return () => cancelAnimationFrame(id);
    }
    const t0 = performance.now();
    let id = 0;
    const passo = (t: number) => {
      const p = Math.min(1, (t - t0) / duracao);
      const e = 1 - Math.pow(1 - p, 4);
      const v = de + (alvo - de) * e;
      atual.current = v;
      setValor(v);
      if (p < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [alvo, duracao]);
  return valor;
}

/** Número que conta até o valor e desfoca rapidinho quando muda. */
export function StatValue({
  valor,
  formatar,
  className = "",
  duracao = 700,
}: {
  valor: number;
  formatar: (n: number) => string;
  className?: string;
  duracao?: number;
}) {
  const v = useCountUp(valor, duracao);
  const el = useRef<HTMLSpanElement>(null);
  const anterior = useRef(valor);
  useEffect(() => {
    if (anterior.current !== valor && el.current && !reduzMovimento()) {
      el.current.animate([{ filter: "blur(3px)", opacity: 0.55 }, { filter: "blur(0)", opacity: 1 }], {
        duration: 260,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
      });
    }
    anterior.current = valor;
  }, [valor]);
  return (
    <span ref={el} className={"tabular inline-block " + className} aria-label={formatar(valor)}>
      <span aria-hidden>{formatar(v)}</span>
    </span>
  );
}

/** Texto que "rola" (tick) sempre que muda. Bom para totais de rodapé. */
export function Tick({ children, chave, className = "" }: { children: React.ReactNode; chave: string; className?: string }) {
  return (
    <span key={chave} className={"anim-tick tabular " + className}>
      {children}
    </span>
  );
}
