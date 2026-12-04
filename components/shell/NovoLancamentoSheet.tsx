"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/EmptyState";
import { FormNovoLancamento } from "@/components/lancamento/FormNovoLancamento";

export function NovoLancamentoSheet() {
  const s = useStore();
  const { novoAberto, fecharNovo } = s;
  const g1 = s.lancamentos.garantir;
  const g2 = s.contas.garantir;
  const g3 = s.cartoes.garantir;
  const g4 = s.plataformas.garantir;
  useEffect(() => {
    if (!novoAberto) return;
    g1();
    g2();
    g3();
    g4();
  }, [novoAberto, g1, g2, g3, g4]);

  const recursos = [s.lancamentos, s.contas, s.cartoes, s.plataformas];
  const carregando = recursos.some((r) => r.carregando);
  const erro = recursos.find((r) => r.erro);

  return (
    <Sheet aberto={novoAberto} onFechar={fecharNovo} titulo="Novo lançamento" subtitulo="Cobrança manual no cartão">
      {erro ? (
        <ErrorState mensagem={erro.erro!} onTentar={erro.recarregar} />
      ) : carregando ? (
        <div className="flex flex-col gap-4" aria-label="Carregando">
          <Skeleton className="h-14" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-10" />
          <Skeleton className="h-8 w-3/4" />
        </div>
      ) : !s.isEditor ? (
        <p className="m-0 text-base text-text-muted">Seu acesso é somente para visualização.</p>
      ) : (
        <FormNovoLancamento modo="sheet" onConcluir={fecharNovo} />
      )}
    </Sheet>
  );
}
