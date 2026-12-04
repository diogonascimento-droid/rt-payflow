"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useStore } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Kbd } from "@/components/ui/Kbd";
import { useIndicador } from "@/components/ui/useIndicador";
import { PAGINAS, paginaAtiva } from "./nav";

export function NavBar() {
  const pathname = usePathname();
  const { user, isEditor, sair, abrirNovo, setPaletaAberta, setAtalhosAbertos } = useStore();
  const itens = PAGINAS.filter((p) => isEditor || !p.somenteEditor);
  const { container, indicador } = useIndicador<HTMLDivElement, HTMLSpanElement>(pathname + itens.length);

  return (
    <header className="no-print surface-dark sticky top-0 z-[20] bg-ink text-text-on-dark border-b border-ink-line">
      <div className="mx-auto max-w-[1280px] h-14 md:h-16 px-4 md:px-7 flex items-center gap-4 md:gap-6">
        <Link href="/" aria-label="RT PayFlow — Visão geral" className="block shrink-0 rounded-xs">
          <Image src="/rt-payflow-logo-lima.png" alt="RT PayFlow" width={140} height={22} priority />
        </Link>

        <nav aria-label="Principal" ref={container} className="relative hidden md:flex items-center gap-1">
          <span ref={indicador} aria-hidden className="indicador absolute left-0 top-0 h-full rounded-pill bg-ink-3" />
          {itens.map((p) => {
            const ativo = paginaAtiva(p.href, pathname);
            return (
              <Link
                key={p.href}
                href={p.href}
                data-ativo={ativo}
                aria-current={ativo ? "page" : undefined}
                className={
                  "relative z-[1] h-9 px-3.5 inline-flex items-center rounded-pill text-sm whitespace-nowrap no-underline transition-colors duration-150 " +
                  (ativo ? "text-text-on-dark font-medium" : "text-text-on-dark-muted hover:text-text-on-dark")
                }
              >
                {p.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaletaAberta(true)}
            className="pressable hidden lg:inline-flex items-center gap-2 h-9 w-[230px] pl-3 pr-1.5 rounded-sm border border-ink-line bg-ink-2 text-text-on-dark-muted text-sm cursor-pointer hover:border-text-on-dark-muted"
          >
            <Icon name="search" size={14} />
            <span className="flex-1 text-left">Buscar ou agir…</span>
            <Kbd escuro>⌘K</Kbd>
          </button>
          <button
            type="button"
            onClick={() => setPaletaAberta(true)}
            aria-label="Buscar ou agir (⌘K)"
            className="pressable lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-sm border-0 bg-transparent text-text-on-dark-muted cursor-pointer hover:text-text-on-dark hover:bg-ink-3"
          >
            <Icon name="search" size={18} />
          </button>
          {isEditor && (
            <button
              type="button"
              onClick={abrirNovo}
              className="pressable hidden md:inline-flex items-center gap-2 h-9 px-3.5 rounded-sm border-0 bg-lima-ui text-ink text-sm font-medium cursor-pointer hover:bg-lima-marca"
              title="Novo lançamento (N)"
            >
              <Icon name="plus" size={16} />
              Novo lançamento
            </button>
          )}
          {user && <MenuConta email={user.email ?? ""} isEditor={isEditor} onSair={sair} onAtalhos={() => setAtalhosAbertos(true)} />}
        </div>
      </div>
    </header>
  );
}

function MenuConta({ email, isEditor, onSair, onAtalhos }: { email: string; isEditor: boolean; onSair: () => void; onAtalhos: () => void }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => raiz.current && !raiz.current.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);
  const inicial = (email[0] ?? "?").toUpperCase();
  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        aria-label="Conta"
        className="pressable w-9 h-9 rounded-pill border border-ink-line bg-ink-2 text-text-on-dark font-heading font-semibold text-sm cursor-pointer hover:border-text-on-dark-muted"
      >
        {inicial}
      </button>
      {aberto && (
        <div
          role="menu"
          className="popover popover-right absolute right-0 top-[calc(100%+8px)] z-[30] w-[260px] bg-surface text-text-body border border-border rounded-md shadow-popover p-1.5"
        >
          <div className="px-2.5 py-2">
            <p className="m-0 text-sm font-medium text-text-strong truncate">{email}</p>
            <p className="m-0 mt-0.5 text-label text-text-faint">{isEditor ? "Editor · pode lançar e importar" : "Somente visualização"}</p>
          </div>
          <div className="h-px bg-border my-1" />
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setAberto(false);
              onAtalhos();
            }}
            className="w-full flex items-center gap-2.5 h-9 px-2.5 rounded-sm border-0 bg-transparent cursor-pointer text-sm text-text-body hover:bg-subtle"
          >
            <Icon name="keyboard" size={16} className="text-text-faint" />
            Atalhos de teclado
            <span className="ml-auto">
              <Kbd>?</Kbd>
            </span>
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={onSair}
            className="w-full flex items-center gap-2.5 h-9 px-2.5 rounded-sm border-0 bg-transparent cursor-pointer text-sm text-text-body hover:bg-subtle"
          >
            <Icon name="logout" size={16} className="text-text-faint" />
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
