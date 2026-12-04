"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Faz um elemento indicador deslizar até o item ativo dentro de um contêiner.
 * O item ativo é achado por `[data-ativo="true"]`. Na primeira medição não anima
 * (evita o indicador "voando" do canto ao abrir a tela).
 */
export function useIndicador<C extends HTMLElement, I extends HTMLElement>(chave: unknown) {
  const container = useRef<C>(null);
  const indicador = useRef<I>(null);
  const primeira = useRef(true);

  useLayoutEffect(() => {
    const c = container.current;
    const ind = indicador.current;
    if (!c || !ind) return;
    const posicionar = () => {
      const alvo = c.querySelector<HTMLElement>('[data-ativo="true"]');
      if (!alvo) {
        ind.style.opacity = "0";
        return;
      }
      const cr = c.getBoundingClientRect();
      const ar = alvo.getBoundingClientRect();
      if (primeira.current) ind.style.transition = "none";
      ind.style.opacity = "1";
      ind.style.width = `${ar.width}px`;
      ind.style.transform = `translateX(${ar.left - cr.left + c.scrollLeft}px)`;
      if (primeira.current) {
        void ind.offsetWidth;
        ind.style.transition = "";
        primeira.current = false;
      }
    };
    posicionar();
    const ro = new ResizeObserver(posicionar);
    ro.observe(c);
    return () => ro.disconnect();
  }, [chave]);

  return { container, indicador };
}
