"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { useLancamentos, useCartoes } from "@/lib/supabase/hooks";
import { periodoAnterior, rotuloPeriodo } from "@/lib/usePeriod";
import { filtrarPorPeriodo, agruparPorCartao, agruparPorConta, agruparPorDiaContaCartao } from "@/lib/aggregate";
import { BRL, cartaoRotulo, fmtData, fmtMoeda, somarPorMoeda } from "@/lib/format";
import { Lancamento } from "@/lib/types";
import { PeriodPicker } from "@/components/ui/PeriodPicker";
import { PaginaSkeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState, Aviso } from "@/components/ui/EmptyState";
import { Button, LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StatValue } from "@/components/ui/StatValue";
import { Chip } from "@/components/ui/Chip";
import { fieldClass } from "@/components/ui/Field";
import { corPlataforma, PlataformaDot } from "@/components/ui/Badge";
import { comPeriodo } from "@/components/shell/nav";

const PCT = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`;
const chaveDia = (d: Date) => fmtData(d);

export default function VisaoGeralPage() {
  const router = useRouter();
  const store = useStore();
  const { isEditor, periodo } = store;
  const { lancamentos, carregando, erro, recarregar } = useLancamentos();
  const { cartoes: cadastroCartoes } = useCartoes();

  const [filtroCartao, setFiltroCartao] = useState<string | null>(null);
  const [filtroDia, setFiltroDia] = useState<string | null>(null);
  const [buscaGrupos, setBuscaGrupos] = useState("");
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set());
  const [dispensados, setDispensados] = useState<Set<string>>(() => new Set());

  const noPeriodo = useMemo(() => filtrarPorPeriodo(lancamentos, periodo.inicio, periodo.fim), [lancamentos, periodo]);
  // Totais em reais; outras moedas ficam à parte, sem conversão.
  const doPeriodo = useMemo(() => noPeriodo.filter((l) => l.moeda === "BRL"), [noPeriodo]);
  const outrasMoedas = useMemo(() => somarPorMoeda(noPeriodo.filter((l) => l.moeda !== "BRL")), [noPeriodo]);

  const porCartao = useMemo(() => (filtroCartao ? doPeriodo.filter((l) => l.cartao === filtroCartao) : doPeriodo), [doPeriodo, filtroCartao]);
  const filtrados = useMemo(() => (filtroDia ? porCartao.filter((l) => l.data === filtroDia) : porCartao), [porCartao, filtroDia]);

  const anterior = useMemo(() => {
    const p = periodoAnterior(periodo.inicio, periodo.fim);
    // Período em andamento (contém hoje): compara só os mesmos dias já
    // decorridos, senão "dez até dia 4" contra "nov inteiro" dá −88% falso.
    const hoje = new Date();
    const hojeDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    if (hojeDia >= periodo.inicio && hojeDia < periodo.fim) {
      const decorridos = Math.round((+hojeDia - +periodo.inicio) / 86400000);
      p.fim = new Date(p.inicio.getFullYear(), p.inicio.getMonth(), p.inicio.getDate() + decorridos);
    }
    const ls = filtrarPorPeriodo(lancamentos, p.inicio, p.fim).filter((l) => l.moeda === "BRL" && (!filtroCartao || l.cartao === filtroCartao));
    return { total: ls.reduce((s, l) => s + l.valor, 0), rotulo: rotuloPeriodo(p.inicio, p.fim) };
  }, [lancamentos, periodo, filtroCartao]);

  const total = filtrados.reduce((s, l) => s + l.valor, 0);
  const totalSemDia = porCartao.reduce((s, l) => s + l.valor, 0);
  const variacao = !filtroDia && anterior.total > 0 ? ((totalSemDia - anterior.total) / anterior.total) * 100 : null;
  const nCsv = filtrados.filter((l) => l.origem === "csv").length;
  const porPlataforma = useMemo(() => {
    const m = new Map<string, number>();
    filtrados.forEach((l) => m.set(l.plataforma, (m.get(l.plataforma) ?? 0) + l.valor));
    return Array.from(m.entries()).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  }, [filtrados]);

  // ---- gráfico diário ----
  const dias = useMemo(() => {
    const out: { chave: string; data: Date; porPlat: Map<string, number>; total: number }[] = [];
    const n = Math.round((+periodo.fim - +periodo.inicio) / 86400000) + 1;
    if (n > 62) return out;
    const idx = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const d = new Date(periodo.inicio.getFullYear(), periodo.inicio.getMonth(), periodo.inicio.getDate() + i);
      idx.set(chaveDia(d), out.length);
      out.push({ chave: chaveDia(d), data: d, porPlat: new Map(), total: 0 });
    }
    porCartao.forEach((l) => {
      const i = idx.get(l.data);
      if (i === undefined) return;
      out[i].total += l.valor;
      out[i].porPlat.set(l.plataforma, (out[i].porPlat.get(l.plataforma) ?? 0) + l.valor);
    });
    return out;
  }, [porCartao, periodo]);
  const maxDia = Math.max(1, ...dias.map((d) => d.total));
  const plataformasNoGrafico = useMemo(() => {
    const s = new Set<string>();
    dias.forEach((d) => d.porPlat.forEach((v, k) => v > 0 && s.add(k)));
    return Array.from(s);
  }, [dias]);
  const [diaHover, setDiaHover] = useState<number | null>(null);

  // ---- cartões ----
  const cartoes = useMemo(() => agruparPorCartao(doPeriodo), [doPeriodo]);
  const maiorCartao = Math.max(1, ...cartoes.map((c) => c.total));
  const serieCartao = useMemo(() => {
    const m = new Map<string, number[]>();
    if (dias.length === 0) return m;
    const idx = new Map(dias.map((d, i) => [d.chave, i]));
    doPeriodo.forEach((l) => {
      const i = idx.get(l.data);
      if (i === undefined) return;
      if (!m.has(l.cartao)) m.set(l.cartao, new Array(dias.length).fill(0));
      m.get(l.cartao)![i] += l.valor;
    });
    return m;
  }, [doPeriodo, dias]);
  const infoCartao = useMemo(() => new Map(cadastroCartoes.map((c) => [cartaoRotulo(c), c])), [cadastroCartoes]);

  // ---- contas ----
  const contas = useMemo(() => agruparPorConta(filtrados), [filtrados]);
  const totalContas = contas.reduce((s, c) => s + c.total, 0);

  // ---- grupos ----
  const grupos = useMemo(() => {
    const busca = buscaGrupos.toLowerCase();
    return agruparPorDiaContaCartao(filtrados).filter((g) => !busca || (g.conta + " " + g.cartao).toLowerCase().includes(busca));
  }, [filtrados, buscaGrupos]);

  // ---- alertas ----
  const semConta = doPeriodo.filter((l) => !l.conta).length;
  const pico = useMemo(() => picoDeGasto(doPeriodo), [doPeriodo]);

  const irParaConta = (nome: string) => router.push(comPeriodo(`/lancamentos?conta=${encodeURIComponent(nome)}`));

  return (
    <>
      <section aria-label="Resumo do período" className="motion-expressivo surface-dark -mx-4 md:mx-0 -mt-5 md:mt-0 mb-5 bg-ink text-text-on-dark md:rounded-md px-4 md:px-7 pt-5 pb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="m-0 font-heading text-page font-semibold">Visão geral</h1>
            <p className="m-0 mt-0.5 text-sm text-text-on-dark-muted tabular">
              {fmtData(periodo.inicio)} a {fmtData(periodo.fim)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <LinkButton href={comPeriodo("/relatorio")} size="sm" variant="ghost" icon="download" className="!text-text-on-dark-muted hover:!text-text-on-dark hover:!bg-ink-3">
              Exportar PDF
            </LinkButton>
            <PeriodPicker escuro datas={lancamentos.map((l) => l.data)} />
          </div>
        </div>

        {carregando ? (
          <div className="mt-6 flex flex-wrap gap-8">
            <div className="skeleton !bg-none !bg-ink-2 h-[64px] w-[260px]" />
            <div className="skeleton !bg-none !bg-ink-2 h-[48px] w-[140px]" />
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap items-end gap-x-10 gap-y-5">
            <div>
              <p className="m-0 text-label text-text-on-dark-muted">
                {filtroDia ? `Total em ${filtroDia}` : filtroCartao ? "Total no cartão selecionado" : "Total do período"}
              </p>
              <StatValue valor={total} formatar={BRL} className="font-display text-display text-lima-ui tracking-[0.01em] leading-none mt-1" />
              {variacao !== null && (
                <p className="m-0 mt-1.5 inline-flex items-center gap-1.5 text-sm text-text-on-dark-muted anim-in" style={{ ["--d" as string]: "500ms" }}>
                  <span className={"inline-flex items-center gap-1 font-medium " + (variacao >= 0 ? "text-lima-ui" : "text-success-on-dark")}>
                    <Icon name={variacao >= 0 ? "trend-up" : "trend-down"} size={14} />
                    {variacao >= 0 ? "+" : "−"}
                    {PCT(Math.abs(variacao))}
                  </span>
                  vs. {anterior.rotulo}
                </p>
              )}
            </div>
            <div className="anim-in" style={{ ["--d" as string]: "120ms" }}>
              <p className="m-0 text-label text-text-on-dark-muted">Lançamentos</p>
              <p className="m-0 font-mono text-stat font-semibold tabular">{filtrados.length}</p>
              <p className="m-0 text-label text-text-on-dark-muted">
                {nCsv} CSV · {filtrados.length - nCsv} manuais
              </p>
            </div>
            {porPlataforma.map(([plat, v], i) => (
              <div key={plat} className="anim-in" style={{ ["--d" as string]: `${180 + i * 60}ms` }}>
                <p className="m-0 text-label text-text-on-dark-muted inline-flex items-center gap-1.5">
                  <PlataformaDot nome={plat} /> {plat}
                </p>
                <p className="m-0 font-mono text-section font-semibold tabular">{BRL(v)}</p>
                <p className="m-0 text-label text-text-on-dark-muted">{PCT(total ? (v / total) * 100 : 0)} do total</p>
              </div>
            ))}
            {Object.entries(outrasMoedas).map(([m, v]) => (
              <div key={m}>
                <p className="m-0 text-label text-text-on-dark-muted">Em {m} (à parte)</p>
                <p className="m-0 font-mono text-section font-semibold tabular">{fmtMoeda(v, m)}</p>
                <p className="m-0 text-label text-text-on-dark-muted">sem conversão</p>
              </div>
            ))}
          </div>
        )}

        {!carregando && dias.length > 0 && doPeriodo.length > 0 && (
          <div className="mt-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-label text-text-on-dark-muted">Gasto por dia · clique num dia para filtrar</span>
              <span className="flex items-center gap-3 text-label text-text-on-dark-muted">
                {plataformasNoGrafico.map((p) => (
                  <span key={p} className="inline-flex items-center gap-1.5">
                    <PlataformaDot nome={p} /> {p}
                  </span>
                ))}
              </span>
            </div>
            <div className="relative h-[120px] flex items-end gap-[3px]" onMouseLeave={() => setDiaHover(null)}>
              {dias.map((d, i) => {
                const ativo = filtroDia === d.chave;
                const apagado = filtroDia && !ativo;
                return (
                  <button
                    key={d.chave}
                    type="button"
                    aria-label={`${d.chave}: ${BRL(d.total)}`}
                    aria-pressed={ativo}
                    onMouseEnter={() => setDiaHover(i)}
                    onFocus={() => setDiaHover(i)}
                    onClick={() => setFiltroDia(ativo ? null : d.chave)}
                    className="group relative flex-1 h-full flex flex-col justify-end border-0 bg-transparent p-0 cursor-pointer"
                  >
                    <span
                      className={"anim-grow-y w-full flex flex-col-reverse rounded-t-[2px] overflow-hidden transition-opacity duration-150 " + (apagado ? "opacity-30" : "")}
                      style={{ height: `${Math.max(d.total ? 3 : 1, (d.total / maxDia) * 100)}%`, ["--d" as string]: `${i * 12}ms` }}
                    >
                      {d.total === 0 ? (
                        <span className="block w-full h-full bg-ink-line" />
                      ) : (
                        Array.from(d.porPlat.entries()).map(([p, v]) => (
                          <span key={p} className={"block w-full " + corPlataforma(p)} style={{ height: `${(v / d.total) * 100}%` }} />
                        ))
                      )}
                    </span>
                    {diaHover === i && <span aria-hidden className="absolute inset-x-0 -top-1 bottom-0 border-x border-ink-line/0 bg-text-on-dark/5 rounded-xs" />}
                  </button>
                );
              })}
              {diaHover !== null && dias[diaHover] && (
                <div
                  role="tooltip"
                  className="pointer-events-none absolute -top-2 z-[3] -translate-y-full bg-surface text-text-body rounded-sm shadow-popover px-3 py-2 text-label whitespace-nowrap"
                  style={{ left: `clamp(0px, calc(${((diaHover + 0.5) / dias.length) * 100}% - 70px), calc(100% - 150px))` }}
                >
                  <p className="m-0 font-medium text-text-strong tabular">
                    {dias[diaHover].chave} · {BRL(dias[diaHover].total)}
                  </p>
                  {Array.from(dias[diaHover].porPlat.entries()).map(([p, v]) => (
                    <p key={p} className="m-0 text-text-muted inline-flex items-center gap-1.5 mr-3">
                      <PlataformaDot nome={p} /> {p} {BRL(v)}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-between mt-1.5 font-mono text-cap text-text-on-dark-muted tabular">
              <span>{dias[0].chave.slice(0, 5)}</span>
              <span>{dias[Math.floor(dias.length / 2)].chave.slice(0, 5)}</span>
              <span>{dias[dias.length - 1].chave.slice(0, 5)}</span>
            </div>
          </div>
        )}
      </section>

      {erro ? (
        <ErrorState mensagem={erro} onTentar={recarregar} />
      ) : carregando ? (
        <PaginaSkeleton />
      ) : doPeriodo.length === 0 ? (
        <div className="bg-surface border border-border rounded-md">
          <EmptyState
            icon="calendar"
            titulo={`Nenhum lançamento em ${rotuloPeriodo(periodo.inicio, periodo.fim)}`}
            texto={isEditor ? "Escolha outro período ou registre a primeira cobrança. A importação do CSV da Meta lança o mês inteiro de uma vez." : "Escolha outro período para ver lançamentos de outras datas."}
          >
            {isEditor && (
              <>
                <Button variant="primary" icon="plus" onClick={store.abrirNovo}>
                  Novo lançamento
                </Button>
                <LinkButton href="/importar-csv" icon="upload">
                  Importar CSV da Meta
                </LinkButton>
              </>
            )}
          </EmptyState>
        </div>
      ) : (
        <>
          {/* Alertas e filtros ativos */}
          <div className="flex flex-col gap-2 mb-5 empty:hidden">
            {semConta > 0 && !dispensados.has("semConta") && (
              <Aviso
                onFechar={() => setDispensados((s) => new Set([...s, "semConta"]))}
                acao={
                  <LinkButton href={comPeriodo(`/lancamentos?conta=__sem_conta__`)} size="sm" iconRight="arrow-right">
                    Resolver
                  </LinkButton>
                }
              >
                {semConta === 1 ? "1 lançamento está" : `${semConta} lançamentos estão`} sem conta vinculada neste período.
              </Aviso>
            )}
            {pico && !dispensados.has("pico") && (
              <Aviso
                tom="info"
                icon="trend-up"
                onFechar={() => setDispensados((s) => new Set([...s, "pico"]))}
                acao={
                  <Button size="sm" variant="ghost" onClick={() => setFiltroDia(pico.dia)}>
                    Ver o dia
                  </Button>
                }
              >
                <strong className="font-medium">{pico.conta}</strong> gastou {PCT(pico.acima)} acima da média diária em {pico.dia} ({BRL(pico.valor)}).
              </Aviso>
            )}
            {(filtroCartao || filtroDia) && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-label text-text-faint">Filtrando por</span>
                {filtroCartao && (
                  <Chip ativo icon="x" onClick={() => setFiltroCartao(null)} className="font-mono">
                    {filtroCartao}
                  </Chip>
                )}
                {filtroDia && (
                  <Chip ativo icon="x" onClick={() => setFiltroDia(null)}>
                    Dia {filtroDia.slice(0, 5)}
                  </Chip>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-6 items-start">
            <div className="flex flex-col gap-6 min-w-0">
              <section aria-labelledby="t-cartoes">
                <div className="flex items-baseline justify-between gap-3 mb-3">
                  <h2 id="t-cartoes" className="m-0 font-heading text-section font-semibold text-text-strong">
                    Fechamento por cartão
                  </h2>
                  <span className="text-label text-text-faint">clique para filtrar</span>
                </div>
                <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
                  {cartoes.map((c, i) => {
                    const ativo = filtroCartao === c.nome;
                    const info = infoCartao.get(c.nome);
                    return (
                      <button
                        key={c.nome}
                        type="button"
                        aria-pressed={ativo}
                        onClick={() => setFiltroCartao(ativo ? null : c.nome)}
                        style={{ ["--d" as string]: `${i * 55}ms` }}
                        className={
                          "anim-in lift pressable relative overflow-hidden text-left bg-surface border rounded-md p-4 cursor-pointer " +
                          (ativo ? "border-ink" : "border-border hover:border-input") +
                          (filtroCartao && !ativo ? " opacity-55" : "")
                        }
                      >
                        <span
                          aria-hidden
                          className={"absolute left-0 top-0 bottom-0 w-[3px] bg-lima-ui origin-top transition-transform duration-200 " + (ativo ? "scale-y-100" : "scale-y-0")}
                        />
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0">
                            <span className="block font-mono text-sm text-text-strong truncate">{c.nome}</span>
                            <span className="block text-label text-text-faint truncate">
                              {info?.apelido || `${c.n} ${c.n === 1 ? "lançamento" : "lançamentos"}`}
                              {info?.fechamento ? ` · fecha dia ${info.fechamento}` : ""}
                            </span>
                          </span>
                          <Sparkline valores={serieCartao.get(c.nome)} />
                        </span>
                        <span className="block mt-3 font-mono text-section font-semibold tabular text-text-strong">{BRL(c.total)}</span>
                        <span className="block mt-2 h-1 rounded-pill bg-subtle overflow-hidden">
                          <span
                            className="anim-grow-x block h-full bg-ink rounded-pill"
                            style={{ width: `${(c.total / maiorCartao) * 100}%`, ["--d" as string]: `${120 + i * 55}ms` }}
                          />
                        </span>
                        <span className="block mt-1.5 text-label text-text-faint">
                          {c.csv} CSV · {c.manual} manuais
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section aria-labelledby="t-grupos">
                <div className="flex items-baseline justify-between gap-3 mb-3">
                  <h2 id="t-grupos" className="m-0 font-heading text-section font-semibold text-text-strong">
                    Lançamentos agrupados
                  </h2>
                  <span className="text-label text-text-faint">dia · conta · cartão</span>
                </div>
                <div className="relative mb-2">
                  <Icon name="search" size={14} className="absolute left-3 top-3 text-text-faint pointer-events-none" />
                  <input
                    value={buscaGrupos}
                    onChange={(e) => setBuscaGrupos(e.target.value)}
                    placeholder="Buscar por conta ou cartão…"
                    aria-label="Buscar nos grupos"
                    className={fieldClass(false, "pl-9")}
                  />
                </div>
                <div className="bg-surface border border-border rounded-md overflow-hidden">
                  {grupos.length === 0 && <p className="m-0 px-4 py-6 text-sm text-text-faint text-center">Nada encontrado para “{buscaGrupos}”.</p>}
                  {grupos.slice(0, 40).map((g) => {
                    const aberto = abertos.has(g.chave);
                    return (
                      <div key={g.chave} className="border-b border-border last:border-b-0">
                        <button
                          type="button"
                          aria-expanded={aberto}
                          onClick={() =>
                            setAbertos((s) => {
                              const n = new Set(s);
                              if (n.has(g.chave)) n.delete(g.chave);
                              else n.add(g.chave);
                              return n;
                            })
                          }
                          className="w-full flex items-center gap-3 px-4 h-12 border-0 bg-transparent text-left cursor-pointer hover:bg-page"
                        >
                          <span className="font-mono text-label text-text-faint tabular w-[48px] shrink-0">{g.data.slice(0, 5)}</span>
                          <span className="text-sm text-text-body flex-1 min-w-0 truncate">{g.conta || "Sem conta"}</span>
                          <span className="hidden sm:inline font-mono text-label text-text-faint truncate max-w-[150px]">{g.cartao}</span>
                          <span className="text-cap text-text-muted bg-subtle rounded-pill px-2 h-5 inline-flex items-center tabular">{g.itens.length}</span>
                          <span className="font-mono text-sm font-medium tabular w-[110px] shrink-0 text-right text-text-strong">{BRL(g.total)}</span>
                          <Icon name="chevron-down" size={14} className={"text-text-faint transition-transform duration-200 " + (aberto ? "rotate-180" : "")} />
                        </button>
                        <div className="recolhivel" data-closed={!aberto}>
                          <div>
                            <div className="bg-page border-t border-border px-4 py-1">
                              {g.itens.map((i: Lancamento) => (
                                <div key={i.id} className="flex items-center gap-3 py-2 pl-[60px] border-b border-border last:border-b-0">
                                  <span className="font-mono text-label text-text-faint flex-1 min-w-0 truncate">
                                    {i.idTransacaoExterna || i.obs || "Lançamento manual"}
                                  </span>
                                  <span className="text-label text-text-faint shrink-0">{i.origem === "csv" ? "CSV Meta" : "Manual"}</span>
                                  <span className="font-mono text-sm tabular w-[110px] shrink-0 text-right">{BRL(i.valor)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <LinkButton href={comPeriodo("/lancamentos")} variant="ghost" iconRight="arrow-right" className="w-full !justify-start !rounded-none !h-11 border-t !border-t-border">
                    Ver todos os {filtrados.length} lançamentos
                  </LinkButton>
                </div>
              </section>
            </div>

            <section aria-labelledby="t-contas" className="min-w-0 lg:sticky lg:top-[84px]">
              <div className="flex items-baseline justify-between gap-3 mb-3">
                <h2 id="t-contas" className="m-0 font-heading text-section font-semibold text-text-strong">
                  Investimento por conta
                </h2>
                <span className="text-label text-text-faint">{contas.length} contas · clique para ver</span>
              </div>
              <div className="bg-surface border border-border rounded-md">
                <ol className="m-0 p-0 list-none">
                  {contas.map((a, i) => {
                    const pct = totalContas ? (a.total / totalContas) * 100 : 0;
                    return (
                      <li key={a.nome} className="border-b border-border">
                        <button
                          type="button"
                          onClick={() => irParaConta(a.nome)}
                          className="group w-full flex items-center gap-3 px-4 py-3 border-0 bg-transparent text-left cursor-pointer hover:bg-page"
                        >
                          <span className="w-5 font-mono text-label text-text-faint tabular">{i + 1}</span>
                          <span className="flex-1 min-w-0 flex flex-col gap-1.5">
                            <span className="flex items-center gap-1.5 text-sm text-text-body truncate">
                              <PlataformaDot nome={a.plataforma} />
                              <span className="truncate">{a.nome || "Sem conta"}</span>
                            </span>
                            <span className="block h-1.5 rounded-pill bg-subtle overflow-hidden">
                              <span
                                className="anim-grow-x block h-full bg-ink rounded-pill"
                                style={{ width: `${Math.max(1, pct)}%`, ["--d" as string]: `${i * 40}ms` }}
                              />
                            </span>
                          </span>
                          <span className="text-right shrink-0">
                            <span className="block font-mono text-sm font-medium tabular text-text-strong">{BRL(a.total)}</span>
                            <span className="block font-mono text-label text-text-faint tabular">{PCT(pct)}</span>
                          </span>
                          <Icon name="chevron-right" size={14} className="text-text-faint opacity-0 group-hover:opacity-100 transition-opacity" />
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <div className="flex items-center justify-between gap-3 px-4 h-12">
                  <span className="text-sm font-medium text-text-strong">Total</span>
                  <span className="font-mono text-section font-semibold tabular text-text-strong">{BRL(totalContas)}</span>
                </div>
              </div>
              <p className="m-0 mt-3 text-label text-text-faint text-pretty">
                Contas Meta aparecem no nível da conta. Lançamentos com <span className="font-mono">Investimento RT</span> na observação entram no total
                normalmente.
              </p>
            </section>
          </div>
        </>
      )}
    </>
  );
}

function Sparkline({ valores }: { valores?: number[] }) {
  if (!valores || valores.length < 2) return null;
  const max = Math.max(...valores, 1);
  const w = 64;
  const h = 22;
  const pts = valores.map((v, i) => `${(i / (valores.length - 1)) * w},${h - (v / max) * (h - 2) - 1}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="shrink-0 text-text-faint">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Conta com o dia mais acima da própria média diária (≥ 50% acima, com pelo menos 4 dias de gasto). */
function picoDeGasto(ls: Lancamento[]) {
  const porConta = new Map<string, Map<string, number>>();
  ls.forEach((l) => {
    if (!l.conta) return;
    if (!porConta.has(l.conta)) porConta.set(l.conta, new Map());
    const m = porConta.get(l.conta)!;
    m.set(l.data, (m.get(l.data) ?? 0) + l.valor);
  });
  let melhor: { conta: string; dia: string; valor: number; acima: number } | null = null;
  porConta.forEach((dias, conta) => {
    if (dias.size < 4) return;
    const vals = Array.from(dias.values());
    const media = vals.reduce((s, v) => s + v, 0) / vals.length;
    dias.forEach((v, dia) => {
      const acima = ((v - media) / media) * 100;
      if (acima >= 50 && (!melhor || acima > melhor.acima)) melhor = { conta, dia, valor: v, acima };
    });
  });
  return melhor as { conta: string; dia: string; valor: number; acima: number } | null;
}

