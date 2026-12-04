"use client";

import { useStore } from "@/lib/store";
import { useLancamentos, usePlataformas, useContas, useCartoes } from "@/lib/supabase/hooks";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/EmptyState";
import { FormNovoLancamento } from "@/components/lancamento/FormNovoLancamento";

export default function NovoLancamentoPage() {
  const { isEditor, authCarregando } = useStore();
  const l = useLancamentos();
  const p = usePlataformas();
  const c = useContas();
  const k = useCartoes();
  const carregando = authCarregando || l.carregando || p.carregando || c.carregando || k.carregando;
  const erro = l.erro || p.erro || c.erro || k.erro;

  return (
    <>
      <PageHeader titulo="Novo lançamento" contexto="Dica: aperte N em qualquer tela para lançar sem sair de onde está." />
      {erro ? (
        <ErrorState mensagem={erro} onTentar={() => [l, p, c, k].forEach((r) => r.erro && r.recarregar())} />
      ) : carregando ? (
        <div className="grid grid-cols-1 lg:grid-cols-[560px_1fr] gap-5">
          <Skeleton className="h-[520px] rounded-md" />
          <Skeleton className="h-[260px] rounded-md" />
        </div>
      ) : !isEditor ? (
        <EmptyState icon="info" titulo="Você não tem permissão para lançar" texto="Seu acesso é somente para visualização. Fale com um dos editores se precisar lançar ou importar dados." />
      ) : (
        <FormNovoLancamento modo="pagina" />
      )}
    </>
  );
}
