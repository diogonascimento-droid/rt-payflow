"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { cartaoRotulo } from "@/lib/format";
import { Icon, IconName } from "@/components/ui/Icon";
import { Kbd } from "@/components/ui/Kbd";
import { PAGINAS, comPeriodo } from "./nav";

type Comando = { id: string; grupo: string; rotulo: string; dica?: string; icon: IconName; tecla?: string; executar: () => void };

const normalizar = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/**
 * Paleta ⌘K: ações, páginas, períodos, contas e cartões.
 * Sem animação ao reabrir em menos de 1s (uso repetido não deve esperar).
 */
export function CommandPalette() {
  const store = useStore();
  const { paletaAberta, setPaletaAberta } = store;
  if (!paletaAberta) return null;
  return <Paleta fechar={() => setPaletaAberta(false)} />;
}

let ultimoFechamento = 0;

function Paleta({ fechar }: { fechar: () => void }) {
  const store = useStore();
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [ativo, setAtivo] = useState(0);
  const [animar] = useState(() => Date.now() - ultimoFechamento > 1000);
  const lista = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const garantirContas = store.contas.garantir;
  const garantirCartoes = store.cartoes.garantir;
  useEffect(() => {
    garantirContas();
    garantirCartoes();
    const anterior = document.activeElement as HTMLElement | null;
    input.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      ultimoFechamento = Date.now();
      document.body.style.overflow = overflow;
      anterior?.focus?.();
    };
  }, [garantirContas, garantirCartoes]);

  const comandos = useMemo<Comando[]>(() => {
    const ir = (href: string) => () => {
      fechar();
      router.push(comPeriodo(href));
    };
    const hoje = new Date();
    const periodo = (inicio: Date, fim: Date) => () => {
      store.setPeriodo({ inicio, fim });
      fechar();
    };
    const lista: Comando[] = [];
    if (store.isEditor) {
      lista.push({ id: "novo", grupo: "Ações", rotulo: "Novo lançamento", icon: "plus", tecla: "N", executar: store.abrirNovo });
      lista.push({ id: "importar", grupo: "Ações", rotulo: "Importar CSV da Meta", icon: "upload", executar: ir("/importar-csv") });
    }
    lista.push({ id: "relatorio", grupo: "Ações", rotulo: "Baixar relatório em PDF", icon: "download", executar: ir("/relatorio") });
    lista.push({
      id: "atalhos",
      grupo: "Ações",
      rotulo: "Ver atalhos de teclado",
      icon: "keyboard",
      tecla: "?",
      executar: () => {
        fechar();
        store.setAtalhosAbertos(true);
      },
    });
    PAGINAS.filter((p) => store.isEditor || !p.somenteEditor).forEach((p) =>
      lista.push({ id: "p" + p.href, grupo: "Ir para", rotulo: p.label, icon: p.icon, tecla: "G " + p.tecla, executar: ir(p.href) })
    );
    lista.push({
      id: "per-atual",
      grupo: "Período",
      rotulo: "Mês atual",
      icon: "calendar",
      executar: periodo(new Date(hoje.getFullYear(), hoje.getMonth(), 1), new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0)),
    });
    lista.push({
      id: "per-passado",
      grupo: "Período",
      rotulo: "Mês passado",
      icon: "calendar",
      executar: periodo(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1), new Date(hoje.getFullYear(), hoje.getMonth(), 0)),
    });
    lista.push({
      id: "per-ano",
      grupo: "Período",
      rotulo: "Este ano",
      icon: "calendar",
      executar: periodo(new Date(hoje.getFullYear(), 0, 1), new Date(hoje.getFullYear(), 11, 31)),
    });
    store.contas.dados.forEach((c) =>
      lista.push({
        id: "c" + c.id,
        grupo: "Contas",
        rotulo: c.nome,
        dica: c.plataforma + (c.cliente ? " · " + c.cliente : ""),
        icon: "layers",
        executar: ir(`/lancamentos?conta=${encodeURIComponent(c.nome)}`),
      })
    );
    store.cartoes.dados.forEach((c) =>
      lista.push({
        id: "k" + c.id,
        grupo: "Cartões",
        rotulo: cartaoRotulo(c),
        dica: c.apelido,
        icon: "card",
        executar: ir(`/lancamentos?cartao=${encodeURIComponent(cartaoRotulo(c))}`),
      })
    );
    return lista;
  }, [store, router, fechar]);

  const filtrados = useMemo(() => {
    const q = normalizar(busca.trim());
    if (!q) return comandos.filter((c) => c.grupo !== "Contas" && c.grupo !== "Cartões");
    const termos = q.split(/\s+/);
    return comandos
      .filter((c) => {
        const alvo = normalizar(`${c.rotulo} ${c.dica ?? ""} ${c.grupo}`);
        return termos.every((t) => alvo.includes(t));
      })
      .slice(0, 40);
  }, [busca, comandos]);

  const grupos = useMemo(() => {
    const m = new Map<string, { c: Comando; i: number }[]>();
    filtrados.forEach((c, i) => {
      if (!m.has(c.grupo)) m.set(c.grupo, []);
      m.get(c.grupo)!.push({ c, i });
    });
    return Array.from(m.entries());
  }, [filtrados]);

  const mover = (n: number) => {
    const total = filtrados.length;
    if (!total) return;
    const prox = (ativo + n + total) % total;
    setAtivo(prox);
    requestAnimationFrame(() => lista.current?.querySelector(`[data-i="${prox}"]`)?.scrollIntoView({ block: "nearest" }));
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] px-4">
      <div className={"absolute inset-0 bg-ink/40 " + (animar ? "backdrop" : "")} onClick={fechar} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buscar ou agir"
        className={"relative w-full max-w-[580px] bg-surface rounded-md shadow-overlay overflow-hidden " + (animar ? "dialog" : "")}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            fechar();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            mover(1);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            mover(-1);
          } else if (e.key === "Enter") {
            e.preventDefault();
            filtrados[ativo]?.executar();
          } else if (e.key === "Tab") {
            e.preventDefault();
          }
        }}
      >
        <div className="flex items-center gap-3 px-4 h-14 border-b border-border">
          <Icon name="search" size={18} className="text-text-faint" />
          <input
            ref={input}
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setAtivo(0);
            }}
            placeholder="Busque uma ação, página, conta ou cartão…"
            aria-label="Buscar"
            role="combobox"
            aria-expanded="true"
            aria-controls="paleta-lista"
            aria-activedescendant={filtrados[ativo] ? `paleta-${filtrados[ativo].id}` : undefined}
            className="flex-1 h-full border-0 bg-transparent text-section text-text-strong placeholder:text-text-faint outline-none"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div ref={lista} id="paleta-lista" role="listbox" className="max-h-[min(420px,56vh)] overflow-y-auto p-1.5">
          {filtrados.length === 0 && (
            <div className="px-4 py-10 text-center">
              <p className="m-0 text-base text-text-strong">Nada encontrado para “{busca}”</p>
              <p className="m-0 mt-1 text-sm text-text-faint">Tente o nome de uma conta, um cartão (ex.: 4400) ou “importar”.</p>
            </div>
          )}
          {grupos.map(([grupo, itens]) => (
            <div key={grupo} role="group" aria-label={grupo} className="mb-1">
              <div className="px-2.5 pt-2 pb-1 text-cap font-medium text-text-faint">{grupo}</div>
              {itens.map(({ c, i }) => (
                <div
                  key={c.id}
                  id={`paleta-${c.id}`}
                  data-i={i}
                  role="option"
                  aria-selected={i === ativo}
                  onMouseMove={() => i !== ativo && setAtivo(i)}
                  onClick={c.executar}
                  className={
                    "flex items-center gap-3 h-10 px-2.5 rounded-sm cursor-pointer " +
                    (i === ativo ? "bg-subtle text-text-strong" : "text-text-body")
                  }
                >
                  <span className={i === ativo ? "text-text-strong" : "text-text-faint"}>
                    <Icon name={c.icon} size={16} />
                  </span>
                  <span className={"text-base truncate " + (c.grupo === "Cartões" ? "font-mono text-sm" : "")}>{c.rotulo}</span>
                  {c.dica && <span className="text-sm text-text-faint truncate">{c.dica}</span>}
                  <span className="ml-auto flex gap-1 shrink-0">
                    {c.tecla?.split(" ").map((t) => (
                      <Kbd key={t}>{t}</Kbd>
                    ))}
                    {i === ativo && !c.tecla && <Icon name="arrow-right" size={14} className="text-text-faint" />}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4 px-4 h-10 border-t border-border bg-subtle text-label text-text-faint">
          <span className="inline-flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> navegar
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>↵</Kbd> executar
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
