"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ToastProvider } from "@/lib/toast";
import { StoreProvider, useStore } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { NavBar } from "./NavBar";
import { BottomBar } from "./BottomBar";
import { CommandPalette } from "./CommandPalette";
import { ShortcutsHelp } from "./ShortcutsHelp";
import { NovoLancamentoSheet } from "./NovoLancamentoSheet";
import { GlobalDropOverlay } from "./GlobalDropOverlay";
import { PAGINAS, comPeriodo } from "./nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <StoreProvider>
        <Casco>{children}</Casco>
      </StoreProvider>
    </ToastProvider>
  );
}

const assinarRede = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

function Casco({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const semCasco = pathname.startsWith("/login") || pathname.startsWith("/relatorio");
  useAtalhosGlobais(!pathname.startsWith("/login"));
  const online = useSyncExternalStore(assinarRede, () => navigator.onLine, () => true);
  const { user, authCarregando } = useStore();
  const sessaoExpirou = !authCarregando && !user && !pathname.startsWith("/login");

  if (semCasco) {
    return (
      <>
        {children}
        <CommandPalette />
      </>
    );
  }

  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:bg-lima-ui focus:text-ink focus:px-3 focus:py-2 focus:rounded-sm"
      >
        Pular para o conteúdo
      </a>
      <NavBar />
      {!online && (
        <div role="status" className="no-print bg-warning-bg border-b border-warning-border text-warning text-sm">
          <div className="mx-auto max-w-[1280px] px-4 md:px-7 py-2 flex items-center gap-2">
            <Icon name="alert" size={14} />
            Sem conexão. O que você vê pode estar desatualizado; as ações voltam a funcionar quando a internet voltar.
          </div>
        </div>
      )}
      {sessaoExpirou && (
        <div role="alert" className="no-print bg-danger-bg border-b border-danger-border text-danger text-sm">
          <div className="mx-auto max-w-[1280px] px-4 md:px-7 py-2 flex items-center gap-2">
            <Icon name="alert" size={14} />
            Sua sessão expirou.
            <a href="/login" className="font-medium underline underline-offset-2">
              Entrar de novo
            </a>
          </div>
        </div>
      )}
      <main
        id="conteudo"
        key={pathname}
        className="anim-page motion-sutil flex-1 w-full mx-auto max-w-[1280px] px-4 md:px-7 pt-5 md:pt-7 pb-28 md:pb-12"
      >
        {children}
      </main>
      <BottomBar />
      <CommandPalette />
      <ShortcutsHelp />
      <NovoLancamentoSheet />
      <GlobalDropOverlay />
    </>
  );
}

const digitando = (el: EventTarget | null) => {
  const n = el as HTMLElement | null;
  if (!n) return false;
  const tag = n.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || n.isContentEditable;
};

function useAtalhosGlobais(ativo: boolean) {
  const router = useRouter();
  const store = useStore();
  const ref = useRef(store);
  useEffect(() => {
    ref.current = store;
  });
  const esperandoG = useRef(0);

  useEffect(() => {
    if (!ativo) return;
    const onKey = (e: KeyboardEvent) => {
      const s = ref.current;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        s.setPaletaAberta(!s.paletaAberta);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || digitando(e.target)) return;
      if (s.paletaAberta || s.novoAberto || s.atalhosAbertos || document.querySelector('[aria-modal="true"]')) return;

      if (esperandoG.current && performance.now() - esperandoG.current < 1000) {
        esperandoG.current = 0;
        const p = PAGINAS.find((x) => x.tecla.toLowerCase() === e.key.toLowerCase());
        if (p && (s.isEditor || !p.somenteEditor)) {
          e.preventDefault();
          router.push(comPeriodo(p.href));
        }
        return;
      }
      if (e.key === "g" || e.key === "G") {
        esperandoG.current = performance.now();
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        s.setPaletaAberta(true);
      } else if ((e.key === "n" || e.key === "N") && s.isEditor) {
        e.preventDefault();
        s.abrirNovo();
      } else if (e.key === "?") {
        e.preventDefault();
        s.setAtalhosAbertos(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ativo, router]);
}
