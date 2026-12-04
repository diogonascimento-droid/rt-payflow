"use client";

/**
 * Store do app: um só lugar para dados, login, período e estado de interface.
 *
 * Antes cada tela buscava tudo de novo no Supabase a cada navegação. Agora os
 * dados carregam uma vez e ficam vivos entre as telas — por isso a paleta ⌘K,
 * o painel de Novo lançamento e o Desfazer funcionam de qualquer lugar.
 * Os hooks públicos (useLancamentos, useAuth, usePeriod…) mantêm a mesma assinatura.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase/client";
import {
  listarLancamentos,
  listarContas,
  listarCartoes,
  listarPlataformas,
  excluirLancamentos,
} from "./supabase/queries";
import { Lancamento, ContaCadastro, CartaoCadastro, PlataformaCadastro } from "./types";
import { parseBR } from "./format";
import { useToast } from "./toast";

// ---------- Recurso carregado sob demanda ----------

type Recurso<T> = { dados: T[]; carregando: boolean; erro: string | null };
type SetDados<T> = (u: T[] | ((prev: T[]) => T[])) => void;

function useRecurso<T>(fetcher: () => Promise<T[]>, aoCarregar?: (d: T[]) => void) {
  const [estado, setEstado] = useState<Recurso<T>>({ dados: [], carregando: true, erro: null });
  const carregado = useRef(false);
  const emAndamento = useRef(false);
  const aoCarregarRef = useRef(aoCarregar);
  useEffect(() => {
    aoCarregarRef.current = aoCarregar;
  });

  const recarregar = useCallback(() => {
    emAndamento.current = true;
    setEstado((e) => ({ ...e, carregando: !carregado.current || !!e.erro, erro: null }));
    fetcher()
      .then((d) => {
        carregado.current = true;
        setEstado({ dados: d, carregando: false, erro: null });
        aoCarregarRef.current?.(d);
      })
      .catch((e: Error) => setEstado((s) => ({ ...s, carregando: false, erro: e.message })))
      .finally(() => {
        emAndamento.current = false;
      });
  }, [fetcher]);

  const garantir = useCallback(() => {
    if (!carregado.current && !emAndamento.current) recarregar();
  }, [recarregar]);

  const setDados = useCallback<SetDados<T>>((u) => {
    setEstado((s) => ({ ...s, dados: typeof u === "function" ? (u as (p: T[]) => T[])(s.dados) : u }));
  }, []);

  return useMemo(() => ({ ...estado, recarregar, garantir, setDados }), [estado, recarregar, garantir, setDados]);
}

// ---------- Período ----------

export type Periodo = { inicio: Date; fim: Date };

const isoDia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const deIso = (s: string | null): Date | null => {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [a, m, d] = s.split("-").map(Number);
  return new Date(a, m - 1, d);
};

function mesDe(d: Date): Periodo {
  return { inicio: new Date(d.getFullYear(), d.getMonth(), 1), fim: new Date(d.getFullYear(), d.getMonth() + 1, 0) };
}

function periodoInicial(): { p: Periodo; escolhido: boolean } {
  if (typeof window !== "undefined") {
    const q = new URLSearchParams(window.location.search);
    const de = deIso(q.get("de"));
    const ate = deIso(q.get("ate"));
    if (de && ate) return { p: { inicio: de, fim: ate }, escolhido: true };
    try {
      const salvo = JSON.parse(sessionStorage.getItem("payflow:periodo") || "null");
      const i = deIso(salvo?.de);
      const f = deIso(salvo?.ate);
      if (i && f) return { p: { inicio: i, fim: f }, escolhido: true };
    } catch {
      /* sessão sem período salvo */
    }
  }
  return { p: mesDe(new Date()), escolhido: false };
}

// ---------- Contexto ----------

type Store = {
  // login
  user: User | null;
  isEditor: boolean;
  authCarregando: boolean;
  sair: () => Promise<void>;
  // dados
  lancamentos: ReturnType<typeof useRecurso<Lancamento>>;
  contas: ReturnType<typeof useRecurso<ContaCadastro>>;
  cartoes: ReturnType<typeof useRecurso<CartaoCadastro>>;
  plataformas: ReturnType<typeof useRecurso<PlataformaCadastro>>;
  // período global
  periodo: Periodo;
  setPeriodo: (p: Periodo) => void;
  // interface
  paletaAberta: boolean;
  setPaletaAberta: (v: boolean) => void;
  atalhosAbertos: boolean;
  setAtalhosAbertos: (v: boolean) => void;
  novoAberto: boolean;
  abrirNovo: () => void;
  fecharNovo: () => void;
  entregarArquivo: (f: File) => void;
  consumirArquivo: () => File | null;
  destaques: Set<string>;
  marcarDestaque: (ids: string[]) => void;
  excluirComDesfazer: (itens: Lancamento[]) => void;
};

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore fora do StoreProvider");
  return s;
}

const ordenarPorData = (ls: Lancamento[]) => [...ls].sort((a, b) => +parseBR(b.data) - +parseBR(a.data));

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();

  // ----- login -----
  const [user, setUser] = useState<User | null>(null);
  const [isEditor, setIsEditor] = useState(false);
  const [authCarregando, setAuthCarregando] = useState(true);

  useEffect(() => {
    let ativo = true;
    async function carregar(u: User | null) {
      if (!ativo) return;
      setUser(u);
      if (!u?.email) {
        setIsEditor(false);
        setAuthCarregando(false);
        return;
      }
      const { data } = await supabase.from("editores").select("email").eq("email", u.email.toLowerCase()).maybeSingle();
      if (ativo) {
        setIsEditor(!!data);
        setAuthCarregando(false);
      }
    }
    supabase.auth.getUser().then(({ data }) => carregar(data.user));
    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => carregar(session?.user ?? null));
    return () => {
      ativo = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const sair = useCallback(async () => {
    await supabase.auth.signOut();
    window.location.href = new URL("/login", window.location.href).toString();
  }, []);

  // ----- período -----
  const [estadoPeriodo, setEstadoPeriodo] = useState(periodoInicial);
  const setPeriodo = useCallback((p: Periodo) => setEstadoPeriodo({ p, escolhido: true }), []);

  useEffect(() => {
    if (!estadoPeriodo.escolhido) return;
    const de = isoDia(estadoPeriodo.p.inicio);
    const ate = isoDia(estadoPeriodo.p.fim);
    try {
      sessionStorage.setItem("payflow:periodo", JSON.stringify({ de, ate }));
    } catch {
      /* armazenamento indisponível: segue só em memória */
    }
    const url = new URL(window.location.href);
    if (url.pathname.startsWith("/login")) return;
    url.searchParams.set("de", de);
    url.searchParams.set("ate", ate);
    window.history.replaceState(window.history.state, "", url.toString());
  }, [estadoPeriodo]);

  // Na primeira carga, sem período escolhido, vai para o mês do lançamento mais recente.
  const ajustarPeriodo = useCallback((ls: Lancamento[]) => {
    if (ls.length === 0) return;
    setEstadoPeriodo((atual) => {
      if (atual.escolhido) return atual;
      const maisRecente = ls.reduce((m, l) => {
        const d = parseBR(l.data);
        return d > m ? d : m;
      }, parseBR(ls[0].data));
      return { p: mesDe(maisRecente), escolhido: false };
    });
  }, []);

  // ----- dados -----
  const lancamentos = useRecurso<Lancamento>(listarLancamentos, ajustarPeriodo);
  const contas = useRecurso<ContaCadastro>(listarContas);
  const cartoes = useRecurso<CartaoCadastro>(listarCartoes);
  const plataformas = useRecurso<PlataformaCadastro>(listarPlataformas);

  // ----- interface -----
  const [paletaAberta, setPaletaAberta] = useState(false);
  const [atalhosAbertos, setAtalhosAbertos] = useState(false);
  const [novoAberto, setNovoAberto] = useState(false);
  const abrirNovo = useCallback(() => {
    setPaletaAberta(false);
    setNovoAberto(true);
  }, []);
  const fecharNovo = useCallback(() => setNovoAberto(false), []);

  const arquivo = useRef<File | null>(null);
  const entregarArquivo = useCallback((f: File) => {
    arquivo.current = f;
  }, []);
  const consumirArquivo = useCallback(() => {
    const f = arquivo.current;
    arquivo.current = null;
    return f;
  }, []);

  const [destaques, setDestaques] = useState<Set<string>>(() => new Set());
  const marcarDestaque = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setDestaques((s) => new Set([...s, ...ids]));
    window.setTimeout(() => {
      setDestaques((s) => {
        const n = new Set(s);
        ids.forEach((id) => n.delete(id));
        return n;
      });
    }, 2200);
  }, []);

  // ----- exclusão com desfazer -----
  // A linha some na hora; a exclusão no banco só acontece quando o aviso expira.
  // Se a aba fechar antes, a exclusão é enviada no pagehide. Se o envio falhar,
  // as linhas voltam e aparece um aviso de erro (nunca se perde dado em silêncio).
  const pendentes = useRef(new Map<number, () => void>());
  const setLancamentos = lancamentos.setDados;

  const excluirComDesfazer = useCallback(
    (itens: Lancamento[]) => {
      if (itens.length === 0) return;
      const ids = itens.map((i) => i.id);
      const chave = Date.now() + Math.random();
      let estado: "pendente" | "gravado" | "desfeito" = "pendente";
      const restaurar = () => setLancamentos((ls) => ordenarPorData([...ls.filter((l) => !ids.includes(l.id)), ...itens]));

      setLancamentos((ls) => ls.filter((l) => !ids.includes(l.id)));

      const gravar = () => {
        if (estado !== "pendente") return;
        estado = "gravado";
        pendentes.current.delete(chave);
        excluirLancamentos(ids).catch((e: Error) => {
          restaurar();
          toast({ texto: `${e.message}. Os lançamentos voltaram para a lista.`, tipo: "erro" });
        });
      };
      pendentes.current.set(chave, gravar);

      toast({
        texto: ids.length === 1 ? "Lançamento excluído" : `${ids.length} lançamentos excluídos`,
        acao: {
          rotulo: "Desfazer",
          onClick: () => {
            if (estado === "gravado") {
              toast({ texto: "Não deu para desfazer: a exclusão já tinha sido gravada.", tipo: "erro" });
              return;
            }
            estado = "desfeito";
            pendentes.current.delete(chave);
            restaurar();
            marcarDestaque(ids);
          },
        },
        aoExpirar: gravar,
      });
    },
    [setLancamentos, toast, marcarDestaque]
  );

  useEffect(() => {
    const mapa = pendentes.current;
    const gravarTudo = () => Array.from(mapa.values()).forEach((g) => g());
    window.addEventListener("pagehide", gravarTudo);
    return () => window.removeEventListener("pagehide", gravarTudo);
  }, []);

  const valor = useMemo<Store>(
    () => ({
      user,
      isEditor,
      authCarregando,
      sair,
      lancamentos,
      contas,
      cartoes,
      plataformas,
      periodo: estadoPeriodo.p,
      setPeriodo,
      paletaAberta,
      setPaletaAberta,
      atalhosAbertos,
      setAtalhosAbertos,
      novoAberto,
      abrirNovo,
      fecharNovo,
      entregarArquivo,
      consumirArquivo,
      destaques,
      marcarDestaque,
      excluirComDesfazer,
    }),
    [
      user, isEditor, authCarregando, sair, lancamentos, contas, cartoes, plataformas, estadoPeriodo, setPeriodo,
      paletaAberta, atalhosAbertos, novoAberto, abrirNovo, fecharNovo, entregarArquivo, consumirArquivo,
      destaques, marcarDestaque, excluirComDesfazer,
    ]
  );

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
