"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { useToast } from "@/lib/toast";
import { useLancamentos, usePlataformas, useContas, useCartoes } from "@/lib/supabase/hooks";
import { atualizarLancamento } from "@/lib/supabase/queries";
import { filtrarPorPeriodo } from "@/lib/aggregate";
import { cartaoRotulo, fmtMoeda, somarPorMoeda, parseBR } from "@/lib/format";
import { Lancamento } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { PaginaSkeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/EmptyState";
import { Chip } from "@/components/ui/Chip";
import { Combobox } from "@/components/ui/Combobox";
import { Segmented } from "@/components/ui/Segmented";
import { Button, IconButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { OrigemBadge, PlataformaDot } from "@/components/ui/Badge";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { Tick } from "@/components/ui/StatValue";
import { EditarLancamentoSheet } from "@/components/lancamento/EditarLancamentoSheet";

// ---------- filtros na URL ----------

const SEM_CONTA = "__sem_conta__"; // usado pelo alerta da Visão geral (?conta=__sem_conta__)
type Origem = "" | "manual" | "csv";
type Filtros = { plataforma: string; conta: string; cartao: string; origem: Origem; lote: string };
const VAZIO: Filtros = { plataforma: "", conta: "", cartao: "", origem: "", lote: "" };

function lerFiltros(): Filtros {
  if (typeof window === "undefined") return VAZIO;
  const q = new URLSearchParams(window.location.search);
  const o = q.get("origem");
  return {
    plataforma: q.get("plataforma") ?? "",
    conta: q.get("conta") ?? "",
    cartao: q.get("cartao") ?? "",
    origem: o === "manual" || o === "csv" ? o : "",
    lote: q.get("lote") ?? "",
  };
}

type Campo = "data" | "conta" | "cartao" | "valor";
type Ordem = { campo: Campo; dir: 1 | -1 };
type Densidade = "confortavel" | "compacta";

const COLUNAS =
  "md:grid md:grid-cols-[32px_92px_96px_minmax(0,1fr)_150px_128px_72px_minmax(0,170px)_72px] md:items-center md:gap-x-3";

const reduzMovimento = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Linhas deslizam até a nova posição quando a ordem muda (FLIP). */
function useFlip(container: React.RefObject<HTMLElement | null>, chave: string) {
  const posicoes = useRef(new Map<string, number>());
  const anterior = useRef(chave);
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const topo = el.getBoundingClientRect().top;
    const linhas = el.querySelectorAll<HTMLElement>("[data-flip]");
    const novas = new Map<string, number>();
    linhas.forEach((n) => novas.set(n.dataset.flip!, n.getBoundingClientRect().top - topo));
    if (anterior.current !== chave && linhas.length <= 300 && !reduzMovimento()) {
      linhas.forEach((n) => {
        const a = posicoes.current.get(n.dataset.flip!);
        const b = novas.get(n.dataset.flip!);
        if (a === undefined || b === undefined || Math.abs(a - b) < 1) return;
        n.animate([{ transform: `translateY(${a - b}px)` }, { transform: "translateY(0)" }], {
          duration: 320,
          easing: "cubic-bezier(0.77, 0, 0.175, 1)",
        });
      });
    }
    anterior.current = chave;
    posicoes.current = novas;
  });
}

export default function LancamentosPage() {
  const store = useStore();
  const { isEditor, periodo, destaques, excluirComDesfazer } = store;
  const { toast } = useToast();
  const { lancamentos, setLancamentos, carregando, erro, recarregar } = useLancamentos();
  const { plataformas } = usePlataformas();
  const { contas } = useContas();
  const { cartoes } = useCartoes();

  const [filtros, setFiltros] = useState<Filtros>(lerFiltros);
  const [ordem, setOrdem] = useState<Ordem>({ campo: "data", dir: -1 });
  const [agrupar, setAgrupar] = useState(true);
  const [densidade, setDensidade] = useState<Densidade>(() =>
    typeof window !== "undefined" && localStorage.getItem("payflow:densidade") === "compacta" ? "compacta" : "confortavel"
  );
  const [recolhidos, setRecolhidos] = useState<Set<string>>(() => new Set());
  const [selecionados, setSelecionados] = useState<Set<string>>(() => new Set());
  const [saindo, setSaindo] = useState<Set<string>>(() => new Set());
  const [editando, setEditando] = useState<Lancamento | null>(null);
  const [valorEmEdicao, setValorEmEdicao] = useState<{ id: string; centavos: number } | null>(null);

  // filtros → URL (visões compartilháveis)
  useEffect(() => {
    const url = new URL(window.location.href);
    (Object.keys(filtros) as (keyof Filtros)[]).forEach((k) => {
      if (filtros[k]) url.searchParams.set(k, filtros[k]);
      else url.searchParams.delete(k);
    });
    window.history.replaceState(window.history.state, "", url.toString());
  }, [filtros]);

  const mudarDensidade = (d: Densidade) => {
    setDensidade(d);
    try {
      localStorage.setItem("payflow:densidade", d);
    } catch {
      /* só não lembra */
    }
  };

  const noPeriodo = useMemo(
    () => (filtros.lote ? lancamentos.filter((l) => l.loteId === filtros.lote) : filtrarPorPeriodo(lancamentos, periodo.inicio, periodo.fim)),
    [lancamentos, periodo, filtros.lote]
  );

  const aplicar = (ls: Lancamento[], f: Filtros, exceto?: keyof Filtros) =>
    ls.filter(
      (l) =>
        (exceto === "plataforma" || !f.plataforma || l.plataforma === f.plataforma) &&
        (exceto === "conta" || !f.conta || (f.conta === SEM_CONTA ? !l.conta : l.conta === f.conta)) &&
        (exceto === "cartao" || !f.cartao || l.cartao === f.cartao) &&
        (exceto === "origem" || !f.origem || l.origem === f.origem)
    );

  const filtrados = useMemo(() => {
    const out = aplicar(noPeriodo, filtros);
    const chave = (l: Lancamento): number | string =>
      ordem.campo === "data" ? +parseBR(l.data) : ordem.campo === "valor" ? l.valor : ordem.campo === "conta" ? l.conta : l.cartao;
    return [...out].sort((a, b) => {
      const x = chave(a);
      const y = chave(b);
      const c = typeof x === "number" ? x - (y as number) : x.localeCompare(y as string, "pt-BR");
      return c * ordem.dir || +parseBR(b.data) - +parseBR(a.data);
    });
  }, [noPeriodo, filtros, ordem]);

  // contadores dos chips (cada um ignora o próprio filtro)
  const contagem = useMemo(() => {
    const porPlat = new Map<string, number>();
    aplicar(noPeriodo, filtros, "plataforma").forEach((l) => porPlat.set(l.plataforma, (porPlat.get(l.plataforma) ?? 0) + 1));
    const porOrigem = { manual: 0, csv: 0 };
    aplicar(noPeriodo, filtros, "origem").forEach((l) => porOrigem[l.origem]++);
    return { porPlat, porOrigem, totalPlat: aplicar(noPeriodo, filtros, "plataforma").length, totalOrigem: aplicar(noPeriodo, filtros, "origem").length };
  }, [noPeriodo, filtros]);

  const grupos = useMemo(() => {
    if (!agrupar) return null;
    const m = new Map<string, Lancamento[]>();
    filtrados.forEach((l) => {
      if (!m.has(l.data)) m.set(l.data, []);
      m.get(l.data)!.push(l);
    });
    const arr = Array.from(m.entries()).map(([data, itens]) => ({ data, itens, totais: somarPorMoeda(itens) }));
    if (ordem.campo === "data") arr.sort((a, b) => (+parseBR(a.data) - +parseBR(b.data)) * ordem.dir);
    else arr.sort((a, b) => +parseBR(b.data) - +parseBR(a.data));
    return arr;
  }, [filtrados, agrupar, ordem]);

  const listaRef = useRef<HTMLDivElement>(null);
  useFlip(listaRef, `${ordem.campo}${ordem.dir}${agrupar}`);

  const temFiltro = !!(filtros.plataforma || filtros.conta || filtros.cartao || filtros.origem || filtros.lote);
  const totais = somarPorMoeda(filtrados);
  const textoTotal = Object.entries(totais).map(([m, v]) => fmtMoeda(v, m)).join("  +  ") || fmtMoeda(0);
  const selecionadosVisiveis = filtrados.filter((l) => selecionados.has(l.id));
  const textoSelecionados = Object.entries(somarPorMoeda(selecionadosVisiveis)).map(([m, v]) => fmtMoeda(v, m)).join(" + ");
  const todosMarcados = filtrados.length > 0 && selecionadosVisiveis.length === filtrados.length;

  const contasOpcoes = useMemo(() => {
    const nomes = contas.filter((c) => !filtros.plataforma || c.plataforma === filtros.plataforma).map((c) => c.nome);
    return ["Todas as contas", ...nomes];
  }, [contas, filtros.plataforma]);
  const cartoesOpcoes = useMemo(() => ["Todos os cartões", ...cartoes.map(cartaoRotulo)], [cartoes]);

  const set = (p: Partial<Filtros>) => {
    setFiltros((f) => ({ ...f, ...p }));
    setSelecionados(new Set());
  };

  const ordenarPor = (campo: Campo) =>
    setOrdem((o) => (o.campo === campo ? { campo, dir: o.dir === 1 ? -1 : 1 } : { campo, dir: campo === "data" || campo === "valor" ? -1 : 1 }));

  const excluir = (itens: Lancamento[]) => {
    const ids = itens.map((i) => i.id);
    setSaindo((s) => new Set([...s, ...ids]));
    window.setTimeout(() => {
      excluirComDesfazer(itens);
      setSaindo((s) => {
        const n = new Set(s);
        ids.forEach((i) => n.delete(i));
        return n;
      });
      setSelecionados((s) => {
        const n = new Set(s);
        ids.forEach((i) => n.delete(i));
        return n;
      });
    }, 200);
  };

  const salvarValor = async (l: Lancamento) => {
    if (!valorEmEdicao || valorEmEdicao.id !== l.id) return;
    const novo = valorEmEdicao.centavos / 100;
    setValorEmEdicao(null);
    if (!novo || novo === l.valor) return;
    const otimista = { ...l, valor: novo };
    setLancamentos((ls) => ls.map((x) => (x.id === l.id ? otimista : x)));
    try {
      await atualizarLancamento(otimista);
      store.marcarDestaque([l.id]);
    } catch (e) {
      setLancamentos((ls) => ls.map((x) => (x.id === l.id ? l : x)));
      toast({ texto: `Não foi possível salvar o valor: ${(e as Error).message}`, tipo: "erro" });
    }
  };

  const alternarSel = (id: string) =>
    setSelecionados((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const rotuloConta = (c: string) => (c === SEM_CONTA ? "Sem conta vinculada" : c);

  const sortAria = (campo: Campo): "ascending" | "descending" | "none" =>
    ordem.campo === campo ? (ordem.dir === 1 ? "ascending" : "descending") : "none";

  const cabecalho = (campo: Campo, rotulo: string, direita = false) => {
    const ativo = ordem.campo === campo;
    return (
      <button
        type="button"
        onClick={() => ordenarPor(campo)}
        aria-label={`Ordenar por ${rotulo}`}
        className={
          "group inline-flex items-center gap-1 border-0 bg-transparent p-0 cursor-pointer text-cap font-medium " +
          (direita ? "justify-end w-full " : "") +
          (ativo ? "text-text-strong" : "text-text-faint hover:text-text-strong")
        }
      >
        {rotulo}
        <Icon
          name={ativo ? (ordem.dir === 1 ? "arrow-up" : "arrow-down") : "sort"}
          size={12}
          className={ativo ? "" : "opacity-0 group-hover:opacity-100 transition-opacity"}
        />
      </button>
    );
  };

  const linha = (l: Lancamento) => (
    <Linha
      key={l.id}
      l={l}
      isEditor={isEditor}
      densidade={densidade}
      selecionado={selecionados.has(l.id)}
      saindo={saindo.has(l.id)}
      destaque={destaques.has(l.id)}
      onSelecionar={() => alternarSel(l.id)}
      onEditar={() => setEditando(l)}
      onExcluir={() => excluir([l])}
      valorEmEdicao={valorEmEdicao?.id === l.id ? valorEmEdicao.centavos : null}
      onEditarValor={() => isEditor && setValorEmEdicao({ id: l.id, centavos: Math.round(l.valor * 100) })}
      onMudarValor={(c) => setValorEmEdicao({ id: l.id, centavos: c })}
      onSalvarValor={() => salvarValor(l)}
      onCancelarValor={() => setValorEmEdicao(null)}
    />
  );

  return (
    <>
      <PageHeader
        titulo="Lançamentos"
        contexto={filtros.lote ? "Mostrando uma importação" : carregando ? " " : `${filtrados.length} de ${noPeriodo.length} no período`}
        periodo={!filtros.lote}
        datas={lancamentos.map((l) => l.data)}
      >
        <span className="hidden md:inline-flex">
          <Segmented<Densidade>
            label="Densidade da lista"
            size="sm"
            valor={densidade}
            onChange={mudarDensidade}
            opcoes={[
              { valor: "confortavel", rotulo: "Confortável" },
              { valor: "compacta", rotulo: "Compacta" },
            ]}
          />
        </span>
      </PageHeader>

      {erro ? (
        <ErrorState mensagem={erro} onTentar={recarregar} />
      ) : carregando ? (
        <PaginaSkeleton linhas={10} />
      ) : (
        <>
          {/* Filtros */}
          <div className="flex flex-col gap-3 mb-4" role="search" aria-label="Filtros">
            <div className="flex flex-wrap items-center gap-1.5">
              <Chip ativo={!filtros.plataforma} onClick={() => set({ plataforma: "", conta: "" })} contagem={contagem.totalPlat}>
                Todas
              </Chip>
              {plataformas.map((p) => (
                <Chip
                  key={p.id}
                  ativo={filtros.plataforma === p.nome}
                  onClick={() => set({ plataforma: filtros.plataforma === p.nome ? "" : p.nome, conta: "" })}
                  contagem={contagem.porPlat.get(p.nome) ?? 0}
                >
                  <PlataformaDot nome={p.nome} />
                  {p.nome}
                </Chip>
              ))}
              <span className="w-px h-5 bg-border mx-1.5" aria-hidden />
              <Chip ativo={filtros.origem === "manual"} onClick={() => set({ origem: filtros.origem === "manual" ? "" : "manual" })} contagem={contagem.porOrigem.manual}>
                Manual
              </Chip>
              <Chip ativo={filtros.origem === "csv"} onClick={() => set({ origem: filtros.origem === "csv" ? "" : "csv" })} contagem={contagem.porOrigem.csv}>
                CSV Meta
              </Chip>
              <label className="ml-auto inline-flex items-center gap-2 text-sm text-text-muted cursor-pointer select-none">
                <input type="checkbox" checked={agrupar} onChange={() => setAgrupar((v) => !v)} className="w-4 h-4 accent-ink cursor-pointer" />
                Agrupar por dia
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Combobox
                className="w-full sm:w-[240px]"
                opcoes={contasOpcoes}
                valor={filtros.conta ? rotuloConta(filtros.conta) : "Todas as contas"}
                onChange={(v) => set({ conta: v === "Todas as contas" ? "" : v })}
                placeholder="Todas as contas"
              />
              <Combobox
                className="w-full sm:w-[210px]"
                opcoes={cartoesOpcoes}
                valor={filtros.cartao || "Todos os cartões"}
                onChange={(v) => set({ cartao: v === "Todos os cartões" ? "" : v })}
                placeholder="Todos os cartões"
                mono
              />
              {filtros.lote && (
                <Chip ativo onClick={() => set({ lote: "" })} icon="x">
                  Importação
                </Chip>
              )}
              {temFiltro && (
                <Button variant="ghost" size="sm" icon="x" onClick={() => set(VAZIO)}>
                  Limpar filtros
                </Button>
              )}
            </div>
          </div>

          {filtrados.length === 0 ? (
            <div className="bg-surface border border-border rounded-md">
              {temFiltro ? (
                <EmptyState icon="search" titulo="Nada com esses filtros" texto="Nenhum lançamento do período combina com os filtros escolhidos.">
                  <Button variant="dark" onClick={() => set(VAZIO)}>
                    Limpar filtros
                  </Button>
                </EmptyState>
              ) : (
                <EmptyState icon="list" titulo="Nenhum lançamento no período" texto="Escolha outro período acima ou registre a primeira cobrança.">
                  {isEditor && (
                    <Button variant="primary" icon="plus" onClick={store.abrirNovo}>
                      Novo lançamento
                    </Button>
                  )}
                </EmptyState>
              )}
            </div>
          ) : (
            <div role="table" aria-label="Lançamentos" className="bg-surface border border-border rounded-md">
              <div role="row" className={`hidden ${COLUNAS} px-4 h-10 border-b border-border sticky top-16 z-[2] bg-surface rounded-t-md`}>
                <span role="columnheader">
                  {isEditor && (
                    <input
                      type="checkbox"
                      aria-label="Selecionar todos"
                      checked={todosMarcados}
                      onChange={() => setSelecionados(todosMarcados ? new Set() : new Set(filtrados.map((l) => l.id)))}
                      className="w-4 h-4 accent-ink cursor-pointer"
                    />
                  )}
                </span>
                <span role="columnheader" aria-sort={sortAria("data")}>{cabecalho("data", "Data")}</span>
                <span role="columnheader" className="text-cap font-medium text-text-faint">Plataforma</span>
                <span role="columnheader" aria-sort={sortAria("conta")}>{cabecalho("conta", "Conta")}</span>
                <span role="columnheader" aria-sort={sortAria("cartao")}>{cabecalho("cartao", "Cartão")}</span>
                <span role="columnheader" aria-sort={sortAria("valor")} className="text-right">{cabecalho("valor", "Valor", true)}</span>
                <span role="columnheader" className="text-cap font-medium text-text-faint">Origem</span>
                <span role="columnheader" className="text-cap font-medium text-text-faint">Observação</span>
                <span role="columnheader" className="sr-only">Ações</span>
              </div>
              <div ref={listaRef} className="relative">
                {grupos
                  ? grupos.map((g) => {
                      const fechado = recolhidos.has(g.data);
                      return (
                        <div key={g.data} role="rowgroup">
                          <div role="row" className="flex items-center gap-3 px-4 h-9 bg-subtle border-b border-border">
                            <button
                              type="button"
                              onClick={() =>
                                setRecolhidos((s) => {
                                  const n = new Set(s);
                                  if (n.has(g.data)) n.delete(g.data);
                                  else n.add(g.data);
                                  return n;
                                })
                              }
                              aria-expanded={!fechado}
                              className="inline-flex items-center gap-2 border-0 bg-transparent p-0 cursor-pointer text-label font-medium text-text-muted hover:text-text-strong"
                            >
                              <Icon
                                name="chevron-down"
                                size={14}
                                className={"transition-transform duration-200 " + (fechado ? "-rotate-90" : "")}
                              />
                              <span className="font-mono tabular">{g.data}</span>
                              <span className="text-text-faint font-normal">
                                · {g.itens.length} {g.itens.length === 1 ? "lançamento" : "lançamentos"}
                              </span>
                            </button>
                            <span className="ml-auto font-mono text-sm font-semibold tabular text-text-strong md:mr-[calc(72px+170px+72px+36px)]">
                              {Object.entries(g.totais).map(([m, v]) => fmtMoeda(v, m)).join(" + ")}
                            </span>
                          </div>
                          <div className="recolhivel" data-closed={fechado}>
                            <div>{g.itens.map(linha)}</div>
                          </div>
                        </div>
                      );
                    })
                  : filtrados.map(linha)}
              </div>
              <div
                role="row"
                className="sticky bottom-16 md:bottom-0 z-[2] flex items-center gap-3 px-4 h-12 bg-surface border-t border-border rounded-b-md"
              >
                <span className="text-sm text-text-faint tabular">
                  {filtrados.length} {filtrados.length === 1 ? "lançamento" : "lançamentos"}
                </span>
                <span className="ml-auto text-label text-text-faint">Total</span>
                <Tick chave={textoTotal} className="font-mono text-section font-semibold text-text-strong">
                  {textoTotal}
                </Tick>
              </div>
            </div>
          )}

          {selecionadosVisiveis.length > 0 && (
            <div className="surface-dark fixed left-1/2 -translate-x-1/2 bottom-[148px] md:bottom-20 z-[25] w-[calc(100%-32px)] max-w-[620px]">
              <div role="region" aria-label="Seleção" className="anim-in flex items-center gap-3 bg-ink text-text-on-dark rounded-md pl-4 pr-2 h-12 shadow-overlay">
                <span className="text-sm">
                  <strong className="font-semibold">{selecionadosVisiveis.length}</strong> selecionado{selecionadosVisiveis.length > 1 ? "s" : ""}
                </span>
                <span className="font-mono text-sm text-lima-ui tabular truncate">{textoSelecionados}</span>
                <span className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => excluir(selecionadosVisiveis)}
                    className="pressable inline-flex items-center gap-1.5 h-8 px-3 rounded-sm border-0 bg-danger-strong text-text-on-dark text-sm font-medium cursor-pointer hover:bg-danger"
                  >
                    <Icon name="trash" size={14} />
                    Excluir
                  </button>
                  <IconButton icon="x" label="Limpar seleção" tom="escuro" onClick={() => setSelecionados(new Set())} />
                </span>
              </div>
            </div>
          )}
        </>
      )}

      <EditarLancamentoSheet lancamento={editando} onFechar={() => setEditando(null)} />
    </>
  );
}

function Linha({
  l,
  isEditor,
  densidade,
  selecionado,
  saindo,
  destaque,
  onSelecionar,
  onEditar,
  onExcluir,
  valorEmEdicao,
  onEditarValor,
  onMudarValor,
  onSalvarValor,
  onCancelarValor,
}: {
  l: Lancamento;
  isEditor: boolean;
  densidade: Densidade;
  selecionado: boolean;
  saindo: boolean;
  destaque: boolean;
  onSelecionar: () => void;
  onEditar: () => void;
  onExcluir: () => void;
  valorEmEdicao: number | null;
  onEditarValor: () => void;
  onMudarValor: (c: number) => void;
  onSalvarValor: () => void;
  onCancelarValor: () => void;
}) {
  // Deslizar para a esquerda (toque) exclui, com desfazer.
  const el = useRef<HTMLDivElement>(null);
  const toque = useRef<{ x: number; y: number; dx: number; travado: boolean | null } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== "touch" || !isEditor) return;
    toque.current = { x: e.clientX, y: e.clientY, dx: 0, travado: null };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const t = toque.current;
    if (!t || !el.current) return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    if (t.travado === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) t.travado = Math.abs(dx) > Math.abs(dy);
    if (!t.travado) return;
    t.dx = Math.min(0, dx);
    el.current.style.transition = "none";
    el.current.style.transform = `translateX(${t.dx}px)`;
  };
  const onPointerUp = () => {
    const t = toque.current;
    toque.current = null;
    if (!t || !el.current) return;
    el.current.style.transition = "transform 220ms cubic-bezier(0.23, 1, 0.32, 1)";
    if (t.dx < -96) {
      el.current.style.transform = "translateX(-100%)";
      onExcluir();
    } else {
      el.current.style.transform = "";
    }
  };

  const py = densidade === "compacta" ? "md:py-1" : "md:py-2.5";

  return (
    <div className="relative overflow-hidden border-b border-border last:border-b-0" data-flip={l.id}>
      {isEditor && (
        <div aria-hidden className="md:hidden absolute inset-0 bg-danger-strong text-text-on-dark flex items-center justify-end pr-5">
          <Icon name="trash" size={18} />
        </div>
      )}
      <div
        ref={el}
        role="row"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={
          `row-host relative ${COLUNAS} px-4 py-3 ${py} text-sm touch-pan-y transition-[background-color,opacity,transform] duration-200 ` +
          (selecionado ? "bg-lima-wash " : "bg-surface hover:bg-page ") +
          (destaque ? "anim-flash " : "") +
          (saindo ? "row-out" : "")
        }
      >
        {/* celular: cartão empilhado */}
        <div className="md:hidden flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <p className="m-0 text-base text-text-strong truncate">{l.conta || <span className="text-warning">Sem conta</span>}</p>
            <p className="m-0 mt-0.5 text-label text-text-faint flex items-center gap-1.5 flex-wrap">
              <PlataformaDot nome={l.plataforma} />
              <span className="font-mono">{l.cartao}</span>
              <OrigemBadge origem={l.origem} />
            </p>
          </div>
          <button
            type="button"
            onClick={isEditor ? onEditar : undefined}
            className="border-0 bg-transparent p-0 font-mono text-base font-semibold tabular text-text-strong cursor-pointer"
          >
            {fmtMoeda(l.valor, l.moeda)}
          </button>
        </div>

        {/* computador: grade */}
        <span role="cell" className="hidden md:block">
          {isEditor && (
            <input type="checkbox" aria-label={`Selecionar ${l.conta} ${l.data}`} checked={selecionado} onChange={onSelecionar} className="w-4 h-4 accent-ink cursor-pointer" />
          )}
        </span>
        <span role="cell" className="hidden md:block font-mono text-label tabular text-text-muted">
          {l.data}
        </span>
        <span role="cell" className="hidden md:inline-flex items-center gap-1.5 text-label text-text-muted truncate">
          <PlataformaDot nome={l.plataforma} />
          {l.plataforma}
        </span>
        <span role="cell" className="hidden md:block truncate text-text-body" title={l.conta}>
          {l.conta || <span className="text-warning">Sem conta vinculada</span>}
        </span>
        <span role="cell" className="hidden md:block font-mono text-label text-text-muted truncate">
          {l.cartao}
        </span>
        <span role="cell" className="hidden md:block text-right">
          {valorEmEdicao !== null ? (
            <CurrencyInput
              autoFocus
              aria-label="Novo valor"
              centavos={valorEmEdicao}
              onChange={onMudarValor}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onSalvarValor();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  onCancelarValor();
                }
              }}
              onBlur={onSalvarValor}
              className="field w-full h-8 px-2 rounded-xs border border-ink bg-surface font-mono text-sm text-right"
            />
          ) : (
            <span
              onDoubleClick={onEditarValor}
              title={isEditor ? "Dois cliques para editar" : undefined}
              className={"font-mono font-medium tabular text-text-strong " + (isEditor ? "cursor-text" : "")}
            >
              {fmtMoeda(l.valor, l.moeda)}
            </span>
          )}
        </span>
        <span role="cell" className="hidden md:block">
          <OrigemBadge origem={l.origem} />
        </span>
        <span role="cell" className="hidden md:block text-label text-text-faint truncate" title={l.obs}>
          {l.obs || "—"}
        </span>
        <span role="cell" className="hidden md:flex justify-end gap-0.5">
          {isEditor && (
            <span className="row-actions inline-flex gap-0.5">
              <IconButton icon="edit" label="Editar" size="sm" onClick={onEditar} />
              <IconButton icon="trash" label="Excluir" size="sm" tom="perigo" onClick={onExcluir} />
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
