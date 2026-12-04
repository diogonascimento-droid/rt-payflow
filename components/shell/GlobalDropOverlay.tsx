"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";

/** Arrastar um CSV para qualquer tela leva direto à importação. */
export function GlobalDropOverlay() {
  const pathname = usePathname();
  const router = useRouter();
  const { isEditor, entregarArquivo } = useStore();
  const [visivel, setVisivel] = useState(false);
  const contador = useRef(0);
  const ativo = isEditor && !pathname.startsWith("/importar-csv") && !pathname.startsWith("/login");

  useEffect(() => {
    if (!ativo) return;
    const temArquivo = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
    const enter = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      contador.current += 1;
      setVisivel(true);
    };
    const leave = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      contador.current = Math.max(0, contador.current - 1);
      if (contador.current === 0) setVisivel(false);
    };
    const over = (e: DragEvent) => {
      if (temArquivo(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      e.preventDefault();
      contador.current = 0;
      setVisivel(false);
      const f = e.dataTransfer?.files[0];
      if (f) {
        entregarArquivo(f);
        router.push("/importar-csv");
      }
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [ativo, entregarArquivo, router]);

  if (!ativo || !visivel) return null;
  return (
    <div className="fixed inset-0 z-[60] bg-ink/70 flex items-center justify-center p-6 pointer-events-none backdrop">
      <div className="dialog w-full max-w-[520px] rounded-md border-2 border-dashed border-lima-ui bg-ink-2 text-text-on-dark p-10 text-center">
        <span className="inline-flex w-12 h-12 rounded-md bg-lima-ui text-ink items-center justify-center mb-4">
          <Icon name="upload" size={22} />
        </span>
        <p className="m-0 font-heading text-section font-semibold">Solte para importar</p>
        <p className="m-0 mt-1 text-sm text-text-on-dark-muted">CSV de faturamento da Meta</p>
      </div>
    </div>
  );
}
