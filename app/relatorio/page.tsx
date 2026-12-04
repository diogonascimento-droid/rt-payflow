"use client";

import { useMemo } from "react";
import Image from "next/image";
import { useStore } from "@/lib/store";
import { useToast } from "@/lib/toast";
import { useLancamentos } from "@/lib/supabase/hooks";
import { filtrarPorPeriodo, agruparPorCartao, agruparPorConta } from "@/lib/aggregate";
import { BRL, fmtData, fmtMoeda, somarPorMoeda } from "@/lib/format";
import { temTagInvestimentoRT } from "@/lib/investimentoRT";
import { rotuloPeriodo } from "@/lib/usePeriod";
import { PeriodPicker } from "@/components/ui/PeriodPicker";
import { Button, LinkButton } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/EmptyState";
import { comPeriodo } from "@/components/shell/nav";

const pct = (v: number, t: number) => (t ? ((v / t) * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "0,0") + "%";

export default function RelatorioPage() {
  const { periodo } = useStore();
  const { toast } = useToast();
  const { lancamentos, carregando, erro, recarregar } = useLancamentos();
  const noPeriodo = useMemo(() => filtrarPorPeriodo(lancamentos, periodo.inicio, periodo.fim), [lancamentos, periodo]);
  const doPeriodo = useMemo(() => noPeriodo.filter((l) => l.moeda === "BRL"), [noPeriodo]);
  const outrasMoedas = useMemo(() => somarPorMoeda(noPeriodo.filter((l) => l.moeda !== "BRL")), [noPeriodo]);

  const cartoes = useMemo(() => agruparPorCartao(doPeriodo), [doPeriodo]);
  const contas = useMemo(() => agruparPorConta(doPeriodo), [doPeriodo]);
  const totalGeral = doPeriodo.reduce((s, l) => s + l.valor, 0);
  const nLanc = doPeriodo.length;
  const csv = doPeriodo.filter((l) => l.origem === "csv").length;
  const investimentoRT = doPeriodo.filter((l) => temTagInvestimentoRT(l.obs)).reduce((s, l) => s + l.valor, 0);

  const plataformasPorCartao = useMemo(() => {
    const m = new Map<string, Set<string>>();
    doPeriodo.forEach((l) => {
      if (!m.has(l.cartao)) m.set(l.cartao, new Set());
      m.get(l.cartao)!.add(l.plataforma);
    });
    return m;
  }, [doPeriodo]);

  const dias = useMemo(() => {
    const n = Math.round((+periodo.fim - +periodo.inicio) / 86400000) + 1;
    if (n > 62) return [];
    const out: { chave: string; total: number }[] = [];
    const idx = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const d = new Date(periodo.inicio.getFullYear(), periodo.inicio.getMonth(), periodo.inicio.getDate() + i);
      idx.set(fmtData(d), out.length);
      out.push({ chave: fmtData(d), total: 0 });
    }
    doPeriodo.forEach((l) => {
      const i = idx.get(l.data);
      if (i !== undefined) out[i].total += l.valor;
    });
    return out;
  }, [doPeriodo, periodo]);
  const maxDia = Math.max(1, ...dias.map((d) => d.total));

  const kpis = [
    { label: "Total do período", value: BRL(totalGeral), hint: `${fmtData(periodo.inicio)} a ${fmtData(periodo.fim)}` },
    { label: "Lançamentos", value: String(nLanc), hint: `${csv} importados · ${nLanc - csv} manuais` },
    { label: "Ticket médio", value: BRL(nLanc ? totalGeral / nLanc : 0), hint: "por lançamento" },
    { label: "Investimento RT", value: BRL(investimentoRT), hint: totalGeral ? `${pct(investimentoRT, totalGeral)} do período` : "—" },
  ];

  const imprimir = () => {
    toast({ texto: `Relatório de ${rotuloPeriodo(periodo.inicio, periodo.fim)} pronto. Na janela de impressão, escolha “Salvar como PDF”.`, tipo: "sucesso" });
    window.setTimeout(() => window.print(), 250);
  };

  const th = "text-left font-normal py-1.5 px-1 border-b border-input text-cap text-text-muted";
  const td = "py-1.5 px-1 border-b border-border";

  return (
    <div className="min-h-screen flex flex-col bg-subtle print:bg-surface">
      <div className="no-print surface-dark sticky top-0 z-[20] bg-ink text-text-on-dark">
        <div className="mx-auto max-w-[1280px] h-14 px-4 md:px-7 flex items-center gap-3">
          <LinkButton href={comPeriodo("/")} size="sm" variant="ghost" icon="chevron-left" className="!text-text-on-dark-muted hover:!text-text-on-dark hover:!bg-ink-3">
            Voltar
          </LinkButton>
          <span className="hidden sm:inline font-heading text-sm font-semibold">Relatório do período</span>
          <div className="ml-auto flex items-center gap-2">
            <PeriodPicker escuro datas={lancamentos.map((l) => l.data)} />
            <Button variant="primary" size="sm" icon="printer" onClick={imprimir} disabled={carregando || !!erro}>
              Baixar PDF
            </Button>
          </div>
        </div>
      </div>

      {erro ? (
        <div className="p-6 max-w-[720px] mx-auto w-full">
          <ErrorState mensagem={erro} onTentar={recarregar} />
        </div>
      ) : carregando ? (
        <div className="flex justify-center py-8 px-4">
          <Skeleton className="w-full max-w-[210mm] h-[297mm] rounded-xs" />
        </div>
      ) : (
        <div className="flex-1 flex justify-center py-8 px-4 print:p-0 anim-page">
          <section className="bg-surface text-ink flex flex-col w-full max-w-[210mm] min-h-[297mm] p-[16mm] pb-[14mm] shadow-popover print:shadow-none">
            <header className="flex items-end justify-between gap-4 border-b-2 border-ink pb-3">
              <div className="flex items-center gap-3">
                <Image src="/rt-payflow-logo-ink.png" alt="RT PayFlow" width={140} height={22} priority />
                <span className="w-px h-[26px] bg-input" aria-hidden />
                <div>
                  <p className="m-0 text-cap text-text-muted">RT Publicity · uso interno</p>
                  <p className="m-0 font-heading text-section font-semibold">Relatório do período</p>
                </div>
              </div>
              <div className="text-right">
                <p className="m-0 text-cap text-text-muted">Período</p>
                <p className="m-0 font-heading text-section font-semibold tabular">
                  {fmtData(periodo.inicio)} — {fmtData(periodo.fim)}
                </p>
              </div>
            </header>

            <div className="grid grid-cols-4 gap-2.5 mt-4">
              {kpis.map((k) => (
                <div key={k.label} className="border border-ink px-3 py-2.5 flex flex-col gap-0.5">
                  <span className="text-cap text-text-muted">{k.label}</span>
                  <span className="font-mono text-base font-semibold tabular whitespace-nowrap">{k.value}</span>
                  <span className="text-cap text-text-muted">{k.hint}</span>
                </div>
              ))}
            </div>

            {dias.length > 0 && (
              <div className="mt-5">
                <div className="flex items-baseline justify-between border-b-[1.5px] border-ink pb-1.5">
                  <h2 className="m-0 font-heading text-sm font-semibold">Gasto por dia</h2>
                  <span className="text-cap text-text-muted">maior dia: {BRL(maxDia)}</span>
                </div>
                <div className="h-[70px] flex items-end gap-[2px] mt-2" aria-hidden>
                  {dias.map((d) => (
                    <span
                      key={d.chave}
                      className={"flex-1 " + (d.total ? "bg-text-muted" : "bg-border")}
                      style={{ height: `${Math.max(d.total ? 3 : 1, (d.total / maxDia) * 100)}%`, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
                    />
                  ))}
                </div>
                <div className="flex justify-between mt-1 font-mono text-cap text-text-muted tabular">
                  <span>{dias[0].chave.slice(0, 5)}</span>
                  <span>{dias[dias.length - 1].chave.slice(0, 5)}</span>
                </div>
              </div>
            )}

            <div className="mt-5">
              <div className="flex items-baseline justify-between border-b-[1.5px] border-ink pb-1.5">
                <h2 className="m-0 font-heading text-sm font-semibold">Fechamento por cartão</h2>
                <span className="text-cap text-text-muted">soma dos lançamentos do período · não é fatura</span>
              </div>
              <table className="w-full border-collapse text-label mt-0.5">
                <thead>
                  <tr>
                    <th className={th}>Cartão</th>
                    <th className={th}>Plataformas</th>
                    <th className={th + " text-right"}>Lançamentos</th>
                    <th className={th + " text-right"}>Participação</th>
                    <th className={th + " text-right"}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {cartoes.map((c) => (
                    <tr key={c.nome}>
                      <td className={td + " font-mono"}>{c.nome}</td>
                      <td className={td + " text-text-muted"}>{Array.from(plataformasPorCartao.get(c.nome) || []).join(" · ")}</td>
                      <td className={td + " text-right font-mono tabular text-text-muted"}>{c.n}</td>
                      <td className={td + " text-right font-mono tabular text-text-muted"}>{pct(c.total, totalGeral)}</td>
                      <td className={td + " text-right font-mono tabular font-semibold"}>{BRL(c.total)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={4} className="py-2 px-1 border-t-[1.5px] border-ink font-semibold">
                      Total do período
                    </td>
                    <td className="py-2 px-1 border-t-[1.5px] border-ink text-right font-mono font-semibold tabular text-sm">{BRL(totalGeral)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-5">
              <div className="flex items-baseline justify-between border-b-[1.5px] border-ink pb-1.5">
                <h2 className="m-0 font-heading text-sm font-semibold">Investimento por conta de anúncio</h2>
                <span className="text-cap text-text-muted">{contas.length} contas com gasto no período</span>
              </div>
              <table className="w-full border-collapse text-label mt-0.5">
                <thead>
                  <tr>
                    <th className={th + " w-[76px]"}>Plataforma</th>
                    <th className={th}>Conta</th>
                    <th className={th + " text-right w-[80px]"}>Participação</th>
                    <th className={th + " text-right w-[110px]"}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {contas.map((a) => (
                    <tr key={a.nome}>
                      <td className={td + " text-cap text-text-muted"}>{a.plataforma}</td>
                      <td className={td}>{a.nome || "Sem conta"}</td>
                      <td className={td + " text-right font-mono tabular text-text-muted"}>{pct(a.total, totalGeral)}</td>
                      <td className={td + " text-right font-mono tabular font-semibold"}>{BRL(a.total)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={3} className="py-2 px-1 border-t-[1.5px] border-ink font-semibold">
                      Total do período
                    </td>
                    <td className="py-2 px-1 border-t-[1.5px] border-ink text-right font-mono font-semibold tabular text-sm">{BRL(totalGeral)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <footer className="mt-auto pt-3.5 border-t border-input flex justify-between gap-4 text-cap text-text-muted">
              <span>RT PayFlow · relatório gerado agora</span>
              <span className="text-right">
                Valores somados por data de lançamento — não correspondem à fatura de cada cartão
                {Object.entries(outrasMoedas).map(([m, v]) => ` · não inclui ${fmtMoeda(v, m)} (${m}, à parte)`).join("")}
              </span>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
