"use client";

import { useEffect } from "react";
import { Lancamento } from "@/lib/types";
import { useStore } from "@/lib/store";

// Os dados vivem no StoreProvider (carregam uma vez e ficam entre as telas).
// Estes hooks mantêm a mesma assinatura de antes para as telas.

export function useLancamentos() {
  const r = useStore().lancamentos;
  const { garantir } = r;
  useEffect(() => garantir(), [garantir]);
  return { lancamentos: r.dados, setLancamentos: r.setDados, carregando: r.carregando, erro: r.erro, recarregar: r.recarregar };
}

export function useContas() {
  const r = useStore().contas;
  const { garantir } = r;
  useEffect(() => garantir(), [garantir]);
  return { contas: r.dados, setContas: r.setDados, carregando: r.carregando, erro: r.erro, recarregar: r.recarregar };
}

export function useCartoes() {
  const r = useStore().cartoes;
  const { garantir } = r;
  useEffect(() => garantir(), [garantir]);
  return { cartoes: r.dados, setCartoes: r.setDados, carregando: r.carregando, erro: r.erro, recarregar: r.recarregar };
}

export function usePlataformas() {
  const r = useStore().plataformas;
  const { garantir } = r;
  useEffect(() => garantir(), [garantir]);
  return { plataformas: r.dados, setPlataformas: r.setDados, carregando: r.carregando, erro: r.erro, recarregar: r.recarregar };
}

/** Conta quantos lançamentos usam cada valor de `conta` / `cartao` (pra bloquear exclusão em Cadastros). */
export function contarUso(lancamentos: Lancamento[]) {
  const porConta = new Map<string, number>();
  const porCartao = new Map<string, number>();
  lancamentos.forEach((l) => {
    porConta.set(l.conta, (porConta.get(l.conta) || 0) + 1);
    porCartao.set(l.cartao, (porCartao.get(l.cartao) || 0) + 1);
  });
  return { porConta, porCartao };
}
