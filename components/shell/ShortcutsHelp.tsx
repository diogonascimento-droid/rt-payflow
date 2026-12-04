"use client";

import { useStore } from "@/lib/store";
import { Dialog } from "@/components/ui/Sheet";
import { Kbd } from "@/components/ui/Kbd";
import { Button } from "@/components/ui/Button";

const ATALHOS: { teclas: string[]; o: string }[] = [
  { teclas: ["⌘", "K"], o: "Buscar ou agir" },
  { teclas: ["/"], o: "Buscar ou agir" },
  { teclas: ["N"], o: "Novo lançamento" },
  { teclas: ["G", "V"], o: "Ir para Visão geral" },
  { teclas: ["G", "L"], o: "Ir para Lançamentos" },
  { teclas: ["G", "I"], o: "Ir para Importar" },
  { teclas: ["G", "C"], o: "Ir para Cadastros" },
  { teclas: ["⌘", "↵"], o: "Registrar (no formulário)" },
  { teclas: ["⇧", "⌘", "↵"], o: "Registrar e lançar outro" },
  { teclas: ["Esc"], o: "Fechar painel" },
  { teclas: ["?"], o: "Esta lista" },
];

export function ShortcutsHelp() {
  const { atalhosAbertos, setAtalhosAbertos } = useStore();
  return (
    <Dialog
      aberto={atalhosAbertos}
      onFechar={() => setAtalhosAbertos(false)}
      titulo="Atalhos de teclado"
      rodape={
        <Button variant="dark" size="sm" onClick={() => setAtalhosAbertos(false)}>
          Entendi
        </Button>
      }
    >
      <ul className="m-0 p-0 list-none">
        {ATALHOS.map((a) => (
          <li key={a.o + a.teclas.join()} className="flex items-center justify-between gap-3 py-2 border-b border-border last:border-b-0">
            <span className="text-sm text-text-body">{a.o}</span>
            <span className="flex gap-1">
              {a.teclas.map((t) => (
                <Kbd key={t}>{t}</Kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
