"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { PAGINAS, paginaAtiva } from "./nav";

/** Barra inferior do celular, com o + central que abre o Novo lançamento. */
export function BottomBar() {
  const pathname = usePathname();
  const { isEditor, abrirNovo } = useStore();
  const itens = PAGINAS.filter((p) => isEditor || !p.somenteEditor);
  const meio = Math.ceil(itens.length / 2);

  const item = (p: (typeof PAGINAS)[number]) => {
    const ativo = paginaAtiva(p.href, pathname);
    return (
      <Link
        key={p.href}
        href={p.href}
        aria-current={ativo ? "page" : undefined}
        className={
          "flex-1 min-w-0 h-full flex flex-col items-center justify-center gap-1 no-underline text-cap " +
          (ativo ? "text-text-on-dark" : "text-text-on-dark-muted")
        }
      >
        <span className={"relative inline-flex " + (ativo ? "text-lima-ui" : "")}>
          <Icon name={p.icon} size={20} />
        </span>
        <span className="truncate max-w-full">{p.curto}</span>
      </Link>
    );
  };

  return (
    <nav
      aria-label="Principal"
      className="no-print surface-dark md:hidden fixed bottom-0 inset-x-0 z-[20] bg-ink border-t border-ink-line pb-[env(safe-area-inset-bottom)]"
    >
      <div className="h-16 flex items-stretch px-1">
        {itens.slice(0, meio).map(item)}
        {isEditor && (
          <div className="flex-1 flex items-center justify-center">
            <button
              type="button"
              onClick={abrirNovo}
              aria-label="Novo lançamento"
              className="pressable w-12 h-12 rounded-pill bg-lima-ui text-ink border-0 inline-flex items-center justify-center shadow-popover cursor-pointer"
            >
              <Icon name="plus" size={22} strokeWidth={2.4} />
            </button>
          </div>
        )}
        {itens.slice(meio).map(item)}
      </div>
    </nav>
  );
}
