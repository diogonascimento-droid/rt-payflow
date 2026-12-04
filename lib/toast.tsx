"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";

export type ToastTipo = "info" | "sucesso" | "erro";

export type ToastOpts = {
  texto: string;
  tipo?: ToastTipo;
  acao?: { rotulo: string; onClick: () => void };
  /** ms até sumir. Padrão 6000 com ação, 3500 sem. */
  duracao?: number;
  /** Chamado quando o toast some sem que a ação tenha sido usada. */
  aoExpirar?: () => void;
};

type ToastItem = ToastOpts & { id: number };

type ToastCtx = {
  toast: (o: ToastOpts) => number;
  dispensar: (id: number) => void;
};

const Ctx = createContext<ToastCtx | null>(null);

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useToast fora do ToastProvider");
  return c;
}

let proximoId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [itens, setItens] = useState<ToastItem[]>([]);
  const atuais = useRef<ToastItem[]>([]);

  const dispensar = useCallback((id: number) => {
    atuais.current = atuais.current.filter((t) => t.id !== id);
    setItens(atuais.current);
  }, []);

  const toast = useCallback((o: ToastOpts) => {
    const id = proximoId++;
    // No máximo 3 na tela: o mais antigo sai (e conta como expirado).
    const novos = [...atuais.current, { ...o, id }];
    while (novos.length > 3) {
      const velho = novos.shift();
      velho?.aoExpirar?.();
    }
    atuais.current = novos;
    setItens(novos);
    return id;
  }, []);

  const valor = useMemo(() => ({ toast, dispensar }), [toast, dispensar]);

  return (
    <Ctx.Provider value={valor}>
      {children}
      <div
        className="no-print fixed z-[60] left-4 right-4 bottom-[84px] md:bottom-5 md:right-auto md:left-5 flex flex-col gap-2 items-center md:items-start pointer-events-none"
        aria-live="polite"
        role="status"
      >
        {itens.map((t) => (
          <ToastView key={t.id} item={t} onFim={() => dispensar(t.id)} />
        ))}
      </div>
    </Ctx.Provider>
  );
}

function ToastView({ item, onFim }: { item: ToastItem; onFim: () => void }) {
  const barra = useRef<HTMLSpanElement>(null);
  const anim = useRef<Animation | null>(null);
  const usado = useRef(false);
  const duracao = item.duracao ?? (item.acao ? 6000 : 3500);
  const onFimRef = useRef(onFim);
  const expirarRef = useRef(item.aoExpirar);

  useEffect(() => {
    onFimRef.current = onFim;
    expirarRef.current = item.aoExpirar;
  });

  useEffect(() => {
    const el = barra.current;
    if (!el) return;
    const a = el.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], {
      duration: duracao,
      easing: "linear",
      fill: "forwards",
    });
    anim.current = a;
    a.onfinish = () => {
      if (!usado.current) expirarRef.current?.();
      onFimRef.current();
    };
    return () => a.cancel();
  }, [duracao]);

  const cor =
    item.tipo === "erro" ? "text-danger-on-dark" : item.tipo === "sucesso" ? "text-success-on-dark" : "text-text-on-dark-muted";

  return (
    <div
      className="surface-dark pointer-events-auto relative overflow-hidden flex items-center gap-3 bg-ink text-text-on-dark rounded-md pl-3.5 pr-2 py-2.5 text-sm shadow-overlay anim-pop max-w-[460px] w-full md:w-auto"
      onMouseEnter={() => anim.current?.pause()}
      onMouseLeave={() => anim.current?.play()}
      onFocus={() => anim.current?.pause()}
      onBlur={() => anim.current?.play()}
    >
      <span className={cor}>
        <Icon name={item.tipo === "erro" ? "alert" : item.tipo === "sucesso" ? "circle-check" : "info"} size={16} />
      </span>
      <span className="flex-1 min-w-0">{item.texto}</span>
      {item.acao && (
        <button
          onClick={() => {
            usado.current = true;
            item.acao?.onClick();
            onFim();
          }}
          className="pressable font-bold text-lima-ui bg-transparent border-0 rounded-sm px-2 py-1 cursor-pointer whitespace-nowrap hover:bg-ink-3"
        >
          {item.acao.rotulo}
        </button>
      )}
      <button
        onClick={() => {
          if (!usado.current) item.aoExpirar?.();
          usado.current = true;
          onFim();
        }}
        aria-label="Fechar aviso"
        className="pressable text-text-on-dark-muted bg-transparent border-0 rounded-sm p-1 cursor-pointer hover:text-text-on-dark"
      >
        <Icon name="x" size={14} />
      </button>
      <span ref={barra} className="absolute left-0 bottom-0 h-[3px] w-full bg-lima-ui origin-left" aria-hidden />
    </div>
  );
}
