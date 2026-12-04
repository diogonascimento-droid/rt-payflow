"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { useToast } from "@/lib/toast";
import { useContas, useCartoes, useLancamentos } from "@/lib/supabase/hooks";
import {
  idsTransacaoExistentes,
  criarLoteImportacao,
  inserirLancamentosEmLote,
  marcarLoteDesfeito,
  excluirLancamentosDoLote,
  criarCartao,
  atualizarConta,
} from "@/lib/supabase/queries";
import { cartaoRotulo, fmtMoeda, somarPorMoeda, parseBR } from "@/lib/format";
import { parseMetaCsv, LinhaCsv } from "@/lib/csvImport";
import { Lancamento } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/EmptyState";
import { Button, LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Combobox } from "@/components/ui/Combobox";
import { Badge } from "@/components/ui/Badge";
import { StatValue } from "@/components/ui/StatValue";
import { fieldClass } from "@/components/ui/Field";

type Step = "upload" | "analisando" | "erro" | "em-dia" | "preview" | "resultado";
type ErroInfo = {
  tipo: "invalido" | "vazio" | "conta_desconhecida" | "falha";
  nome: string;
  mensagem?: string;
  contaId?: string;
  periodo?: string;
  rows?: LinhaCsv[];
  linhasIgnoradas?: number;
};
type Arquivo = {
  nome: string;
  contaId: string;
  contaNome: string;
  periodo: string;
  transacoes: (LinhaCsv & { nova: boolean })[];
  linhasIgnoradas: number;
};
type Etapa = { rotulo: string; detalhe?: string; estado: "fazendo" | "ok" | "falhou" };
type Resultado = { qtd: number; totais: Record<string, number>; conta: string; arquivo: string; loteId: string; ids: string[] };

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mascararId = (id: string) => (id.length > 4 ? "···" + id.slice(-4) : id);

function parseCartaoCsv(raw: string): { bandeira: string; final4: string } {
  const partes = raw.trim().split(/\s+/);
  const final4 = partes[partes.length - 1];
  const bandeira = partes.slice(0, -1).join(" ").replace("····", "").trim() || partes[0];
  return { bandeira, final4 };
}

const ordenar = (ls: Lancamento[]) => [...ls].sort((a, b) => +parseBR(b.data) - +parseBR(a.data));

export default function ImportarCsvPage() {
  const store = useStore();
  const { isEditor, authCarregando, consumirArquivo } = store;
  const { toast } = useToast();
  const { contas, setContas, carregando: cc, erro: ec, recarregar: rc } = useContas();
  const { cartoes, setCartoes, carregando: ck, erro: ek, recarregar: rk } = useCartoes();
  const { setLancamentos } = useLancamentos();

  const contasMeta = useMemo(() => contas.filter((c) => c.plataforma === "Meta"), [contas]);
  const contaPorId = useMemo(
    () => Object.fromEntries(contasMeta.filter((c) => c.idConta).map((c) => [c.idConta, c.nome])),
    [contasMeta]
  );
  const nomesCartoes = useMemo(() => cartoes.map(cartaoRotulo), [cartoes]);

  const [step, setStep] = useState<Step>("upload");
  const [etapas, setEtapas] = useState<Etapa[]>([]);
  const [erro, setErro] = useState<ErroInfo | null>(null);
  const [arquivo, setArquivo] = useState<Arquivo | null>(null);
  const [contaTrocada, setContaTrocada] = useState<string | null>(null);
  const [trocandoConta, setTrocandoConta] = useState(false);
  const [contaMapeada, setContaMapeada] = useState("");
  const [mostrarImportadas, setMostrarImportadas] = useState(false);
  const [buscaImportadas, setBuscaImportadas] = useState("");
  const [cadastroAberto, setCadastroAberto] = useState<string | null>(null);
  const [bandeiraEscolhida, setBandeiraEscolhida] = useState<Record<string, string>>({});
  const [apelido, setApelido] = useState<Record<string, string>>({});
  const [recemCadastrados, setRecemCadastrados] = useState<Set<string>>(() => new Set());
  const [avisoPendencia, setAvisoPendencia] = useState(0);
  const [importando, setImportando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [desfazendo, setDesfazendo] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const execucao = useRef(0);
  const listaNovas = useRef<HTMLDivElement>(null);

  const atualizarEtapa = (i: number, e: Partial<Etapa>) => setEtapas((es) => es.map((x, j) => (j === i ? { ...x, ...e } : x)));

  async function comparar(run: number, contaId: string, contaNome: string, periodo: string, rows: LinhaCsv[], nome: string, ignoradas: number) {
    setEtapas((es) => [...es, { rotulo: "Comparando com o que já existe", estado: "fazendo" }]);
    const i = 2;
    let existentes: Set<string>;
    try {
      existentes = await idsTransacaoExistentes(rows.map((r) => r.id));
    } catch (e) {
      if (run !== execucao.current) return;
      atualizarEtapa(i, { estado: "falhou" });
      setErro({ tipo: "falha", nome, mensagem: (e as Error).message });
      setStep("erro");
      return;
    }
    if (run !== execucao.current) return;
    const transacoes = rows.map((r) => ({ ...r, nova: !existentes.has(r.id) }));
    const qtdNovas = transacoes.filter((t) => t.nova).length;
    atualizarEtapa(i, {
      estado: "ok",
      detalhe: existentes.size ? `${existentes.size} já estavam no PayFlow` : "Nenhuma repetida",
    });
    await pausa(320);
    if (run !== execucao.current) return;
    setArquivo({ nome, contaId, contaNome, periodo, transacoes, linhasIgnoradas: ignoradas });
    setContaTrocada(null);
    setTrocandoConta(false);
    setMostrarImportadas(false);
    setBuscaImportadas("");
    setStep(qtdNovas === 0 ? "em-dia" : "preview");
  }

  async function analisar(file: File) {
    const run = ++execucao.current;
    setErro(null);
    setArquivo(null);
    setStep("analisando");
    setEtapas([{ rotulo: "Lendo o arquivo", detalhe: file.name, estado: "fazendo" }]);
    let texto = "";
    try {
      texto = await file.text();
    } catch {
      setEtapas([{ rotulo: "Lendo o arquivo", estado: "falhou" }]);
      setErro({ tipo: "invalido", nome: file.name });
      setStep("erro");
      return;
    }
    await pausa(280);
    if (run !== execucao.current) return;
    const r = parseMetaCsv(texto);
    if (!r.ok && r.tipo === "invalido") {
      atualizarEtapa(0, { estado: "falhou", detalhe: "Não é um relatório de cobrança da Meta" });
      setErro({ tipo: "invalido", nome: file.name });
      setStep("erro");
      return;
    }
    const linhas = r.rows?.length ?? 0;
    atualizarEtapa(0, { estado: "ok", detalhe: `${linhas} ${linhas === 1 ? "cobrança" : "cobranças"} · ${Math.max(1, Math.round(file.size / 1024))} KB` });
    if (!r.ok && r.tipo === "vazio") {
      setErro({ tipo: "vazio", nome: file.name });
      setStep("erro");
      return;
    }
    setEtapas((es) => [...es, { rotulo: "Reconhecendo a conta", estado: "fazendo" }]);
    await pausa(300);
    if (run !== execucao.current) return;
    const contaId = r.contaId ?? "";
    const contaNome = contaPorId[contaId];
    const ignoradas = r.ok ? r.linhasIgnoradas : 0;
    if (!r.ok || !contaNome) {
      atualizarEtapa(1, { estado: "falhou", detalhe: `ID ${mascararId(contaId)} não cadastrado` });
      setErro({ tipo: "conta_desconhecida", nome: file.name, contaId, periodo: r.periodo, rows: r.rows, linhasIgnoradas: ignoradas });
      setStep("erro");
      return;
    }
    atualizarEtapa(1, { estado: "ok", detalhe: `${contaNome} · ID ${mascararId(contaId)}` });
    await comparar(run, contaId, contaNome, r.periodo, r.rows, file.name, ignoradas);
  }

  // Arquivo solto em outra tela (overlay global) chega aqui.
  const analisarRef = useRef(analisar);
  useEffect(() => {
    analisarRef.current = analisar;
  });
  const prontos = !authCarregando && !cc && !ck && isEditor;
  useEffect(() => {
    if (!prontos) return;
    const t = window.setTimeout(() => {
      const f = consumirArquivo();
      if (f) analisarRef.current(f);
    }, 0);
    return () => window.clearTimeout(t);
  }, [prontos, consumirArquivo]);

  const recomecar = () => {
    execucao.current++;
    setStep("upload");
    setErro(null);
    setArquivo(null);
    setResultado(null);
    setEtapas([]);
  };

  const novas = useMemo(() => (arquivo ? arquivo.transacoes.filter((t) => t.nova) : []), [arquivo]);
  const importadas = useMemo(() => (arquivo ? arquivo.transacoes.filter((t) => !t.nova) : []), [arquivo]);
  const totaisNovos = somarPorMoeda(novas);
  const moedas = Object.keys(totaisNovos);
  const contagemPorCartao = useMemo(() => {
    const m = new Map<string, number>();
    novas.forEach((t) => m.set(t.cartao, (m.get(t.cartao) || 0) + 1));
    return m;
  }, [novas]);
  const pendentes = useMemo(() => Array.from(new Set(novas.filter((t) => !nomesCartoes.includes(t.cartao)).map((t) => t.cartao))), [novas, nomesCartoes]);
  const busca = buscaImportadas.toLowerCase();
  const importadasFiltradas = busca ? importadas.filter((t) => (t.data + t.id + t.cartao).toLowerCase().includes(busca)) : importadas;

  async function cadastrarCartao(cartaoCsv: string) {
    const { bandeira, final4 } = parseCartaoCsv(cartaoCsv);
    try {
      const criado = await criarCartao({
        bandeira: bandeiraEscolhida[cartaoCsv] || bandeira || "Visa",
        final4,
        apelido: apelido[cartaoCsv]?.trim() || "",
        ativa: true,
      });
      setCartoes((cs) => [...cs, criado]);
      setRecemCadastrados((s) => new Set([...s, cartaoCsv]));
      setCadastroAberto(null);
    } catch (e) {
      toast({ texto: (e as Error).message, tipo: "erro" });
    }
  }

  async function confirmarImportacao() {
    if (!arquivo || importando) return;
    if (pendentes.length > 0) {
      setAvisoPendencia((n) => n + 1);
      setCadastroAberto(pendentes[0]);
      requestAnimationFrame(() =>
        listaNovas.current?.querySelector<HTMLElement>("[data-pendente] input, [data-pendente] button")?.focus()
      );
      return;
    }
    const contaFinal = contaTrocada || arquivo.contaNome;
    setImportando(true);
    try {
      const lote = await criarLoteImportacao({
        arquivoNome: arquivo.nome,
        plataforma: "Meta",
        conta: contaFinal,
        contaId: arquivo.contaId,
        periodoLabel: arquivo.periodo,
        totalLinhas: arquivo.transacoes.length,
        totalImportado: novas.length,
        totalDuplicado: importadas.length,
        valorImportado: novas.reduce((s, t) => s + t.valor, 0),
      });
      const inseridos = await inserirLancamentosEmLote(
        novas.map((t) => ({
          data: t.data,
          plataforma: "Meta",
          conta: contaFinal,
          cartao: t.cartao,
          valor: t.valor,
          moeda: t.moeda,
          origem: "csv" as const,
          idTransacaoExterna: t.id,
          loteId: lote.id,
        }))
      );
      setLancamentos((ls) => ordenar([...inseridos, ...ls]));
      setResultado({ qtd: inseridos.length, totais: totaisNovos, conta: contaFinal, arquivo: arquivo.nome, loteId: lote.id, ids: inseridos.map((i) => i.id) });
      setStep("resultado");
    } catch (e) {
      toast({ texto: (e as Error).message, tipo: "erro" });
    } finally {
      setImportando(false);
    }
  }

  async function desfazerImportacao() {
    if (!resultado) return;
    setDesfazendo(true);
    try {
      await excluirLancamentosDoLote(resultado.loteId);
      await marcarLoteDesfeito(resultado.loteId);
      setLancamentos((ls) => ls.filter((l) => l.loteId !== resultado.loteId));
      toast({ texto: "Importação desfeita. Nenhuma transação ficou no fechamento.", tipo: "info" });
      recomecar();
    } catch (e) {
      toast({ texto: `Não deu para desfazer: ${(e as Error).message}`, tipo: "erro" });
    } finally {
      setDesfazendo(false);
    }
  }

  const indicePasso = step === "preview" || step === "em-dia" ? 1 : step === "resultado" ? 2 : 0;
  const PASSOS = ["Arquivo", "Revisar", "Concluir"];

  if (cc || ck || authCarregando) {
    return (
      <>
        <PageHeader titulo="Importar CSV da Meta" />
        <Skeleton className="h-[320px] rounded-md" />
      </>
    );
  }
  if (ec || ek) {
    return (
      <>
        <PageHeader titulo="Importar CSV da Meta" />
        <ErrorState mensagem={(ec || ek)!} onTentar={() => (rc(), rk())} />
      </>
    );
  }
  if (!isEditor) {
    return (
      <>
        <PageHeader titulo="Importar CSV da Meta" />
        <EmptyState icon="info" titulo="Você não tem permissão para importar" texto="Seu acesso é somente para visualização. Fale com um dos editores se precisar lançar ou importar dados." />
      </>
    );
  }

  return (
    <div className="max-w-[1040px] mx-auto">
      <PageHeader titulo="Importar CSV da Meta" contexto="Relatório de cobrança do Gerenciador de Anúncios">
        <ol aria-label="Passos" className="m-0 p-0 list-none flex items-center gap-2">
          {PASSOS.map((p, i) => {
            const feito = i < indicePasso;
            const atual = i === indicePasso;
            return (
              <li key={p} className="flex items-center gap-2" aria-current={atual ? "step" : undefined}>
                <span
                  className={
                    "inline-flex items-center gap-1.5 h-7 pl-1 pr-2.5 rounded-pill text-label font-medium transition-colors duration-200 " +
                    (atual ? "bg-ink text-text-on-dark" : feito ? "bg-success-bg text-success" : "bg-subtle text-text-muted")
                  }
                >
                  <span
                    className={
                      "w-5 h-5 rounded-pill inline-flex items-center justify-center text-cap " +
                      (atual ? "bg-lima-ui text-ink" : feito ? "bg-success text-text-on-dark" : "bg-surface text-text-muted")
                    }
                  >
                    {feito ? <Icon name="check" size={12} strokeWidth={3} /> : i + 1}
                  </span>
                  {p}
                </span>
                {i < PASSOS.length - 1 && <Icon name="chevron-right" size={14} className="text-text-faint" />}
              </li>
            );
          })}
        </ol>
      </PageHeader>

      {step === "upload" && (
        <div className="max-w-[620px] mx-auto flex flex-col gap-3 anim-in">
          <button
            type="button"
            onDragEnter={(e) => {
              e.preventDefault();
              setArrastando(true);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setArrastando(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setArrastando(false);
              const f = e.dataTransfer.files?.[0];
              if (f) analisar(f);
            }}
            onClick={() => inputRef.current?.click()}
            className={
              "group w-full cursor-pointer rounded-md border-2 border-dashed py-14 px-6 flex flex-col items-center gap-3 text-center transition-[border-color,background-color,transform] duration-200 " +
              (arrastando ? "border-ink bg-lima-wash scale-[1.01]" : "border-input bg-surface hover:border-text-faint")
            }
          >
            <span
              className={
                "w-12 h-12 rounded-md inline-flex items-center justify-center transition-transform duration-200 " +
                (arrastando ? "bg-lima-ui text-ink -translate-y-1.5" : "bg-subtle text-text-muted group-hover:-translate-y-0.5")
              }
            >
              <Icon name="upload" size={22} />
            </span>
            <span className="font-heading text-section font-semibold text-text-strong">
              {arrastando ? "Solte para analisar" : "Arraste o CSV aqui"}
            </span>
            <span className="text-sm text-text-faint">ou clique para escolher o arquivo</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) analisar(f);
            }}
          />
          <p className="m-0 text-label text-text-faint text-center text-pretty">
            No Gerenciador de Anúncios: Faturamento → Exportar. Colunas esperadas: Data, ID da transação, Forma de pagamento, Valor e Moeda.
            Dica: dá para arrastar o arquivo para qualquer tela do PayFlow.
          </p>
        </div>
      )}

      {(step === "analisando" || (step === "erro" && etapas.length > 0)) && (
        <ol aria-live="polite" className="max-w-[520px] mx-auto m-0 mb-5 p-0 list-none bg-surface border border-border rounded-md divide-y divide-border">
          {etapas.map((e, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-3 anim-in">
              <span
                className={
                  "w-6 h-6 rounded-pill inline-flex items-center justify-center shrink-0 " +
                  (e.estado === "ok" ? "bg-success text-text-on-dark anim-pop" : e.estado === "falhou" ? "bg-danger-strong text-text-on-dark anim-pop" : "text-text-muted")
                }
              >
                {e.estado === "ok" ? <Icon name="check" size={14} strokeWidth={3} /> : e.estado === "falhou" ? <Icon name="x" size={14} strokeWidth={3} /> : <span className="spinner" />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-base text-text-strong">{e.rotulo}</span>
                {e.detalhe && <span className="block text-label text-text-faint truncate">{e.detalhe}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}

      {step === "erro" && erro && (
        <div className="max-w-[520px] mx-auto bg-surface border border-border rounded-md p-5 flex flex-col gap-4 anim-in">
          <div className="flex gap-3">
            <span className="w-9 h-9 rounded-sm bg-danger-bg text-danger inline-flex items-center justify-center shrink-0">
              <Icon name="alert" size={18} />
            </span>
            <div>
              <h2 className="m-0 font-heading text-section font-semibold text-text-strong">
                {erro.tipo === "invalido" && "Esse arquivo não é um relatório de cobrança da Meta"}
                {erro.tipo === "vazio" && "Não há cobranças no cartão nesse arquivo"}
                {erro.tipo === "conta_desconhecida" && "Não reconhecemos a conta deste arquivo"}
                {erro.tipo === "falha" && "Não foi possível comparar com o banco"}
              </h2>
              <p className="m-0 mt-1 text-sm text-text-muted">
                {erro.tipo === "invalido" &&
                  "A primeira linha deveria trazer “Informações da Meta”. Exporte pelo Gerenciador de Anúncios (Faturamento → Exportar) e tente de novo."}
                {erro.tipo === "vazio" && "O cabeçalho está certo, mas não há linhas de cobrança com cartão (só crédito ou N/D)."}
                {erro.tipo === "conta_desconhecida" &&
                  `O ID ${erro.contaId} não está em nenhuma conta Meta cadastrada. Associe abaixo: o ID fica salvo e da próxima vez o reconhecimento é automático.`}
                {erro.tipo === "falha" && erro.mensagem}
              </p>
            </div>
          </div>
          {erro.tipo === "conta_desconhecida" && (
            <div className="flex flex-col sm:flex-row gap-2">
              <Combobox className="flex-1" opcoes={contasMeta.map((c) => c.nome)} valor={contaMapeada} onChange={setContaMapeada} placeholder="Buscar conta Meta…" />
              <Button
                variant="dark"
                disabled={!contaMapeada}
                onClick={async () => {
                  if (!erro.rows || !erro.contaId) return;
                  const conta = contasMeta.find((c) => c.nome === contaMapeada);
                  try {
                    if (conta && conta.idConta !== erro.contaId) {
                      const atualizado = await atualizarConta({ ...conta, idConta: erro.contaId });
                      setContas((cs) => cs.map((x) => (x.id === atualizado.id ? atualizado : x)));
                    }
                  } catch (e) {
                    toast({ texto: (e as Error).message, tipo: "erro" });
                    return;
                  }
                  const run = ++execucao.current;
                  setStep("analisando");
                  atualizarEtapa(1, { estado: "ok", detalhe: `${contaMapeada} · ID ${mascararId(erro.contaId)}` });
                  await comparar(run, erro.contaId, contaMapeada, erro.periodo || "—", erro.rows, erro.nome, erro.linhasIgnoradas || 0);
                  setContaMapeada("");
                }}
              >
                Continuar com esta conta
              </Button>
            </div>
          )}
          <div className="pt-1">
            <Button icon="upload" onClick={recomecar}>
              Escolher outro arquivo
            </Button>
          </div>
        </div>
      )}

      {step === "em-dia" && arquivo && (
        <div className="max-w-[520px] mx-auto bg-surface border border-border rounded-md anim-in">
          <EmptyState icon="circle-check" titulo="Nada novo: este arquivo já está em dia" texto={`As ${arquivo.transacoes.length} cobranças de ${arquivo.contaNome} (${arquivo.periodo}) já estão no PayFlow.`}>
            <Button icon="upload" onClick={recomecar}>
              Importar outro arquivo
            </Button>
            <LinkButton href="/lancamentos" variant="ghost" iconRight="arrow-right">
              Ver lançamentos
            </LinkButton>
          </EmptyState>
        </div>
      )}

      {step === "preview" && arquivo && (
        <div className="flex flex-col gap-4 pb-24">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <p className="m-0 text-base font-medium text-text-strong truncate">{arquivo.nome}</p>
              <p className="m-0 text-sm text-text-faint">
                Período do relatório: <span className="tabular">{arquivo.periodo}</span>
                {arquivo.linhasIgnoradas > 0 &&
                  ` · ${arquivo.linhasIgnoradas} ${arquivo.linhasIgnoradas > 1 ? "linhas" : "linha"} sem cartão (crédito ou N/D) ${arquivo.linhasIgnoradas > 1 ? "ficam" : "fica"} de fora`}
              </p>
            </div>
            <Button size="sm" variant="ghost" icon="upload" onClick={recomecar}>
              Trocar arquivo
            </Button>
          </div>

          <div className="bg-surface border border-border rounded-md px-4 py-3 flex items-center gap-3 flex-wrap anim-in">
            <Badge tom="sucesso">
              <Icon name="check" size={12} strokeWidth={3} /> Conta reconhecida
            </Badge>
            <div className="min-w-0">
              <p className="m-0 text-base font-medium text-text-strong">{contaTrocada || arquivo.contaNome}</p>
              <p className="m-0 font-mono text-label text-text-faint">ID {arquivo.contaId}</p>
            </div>
            <div className="ml-auto">
              {trocandoConta ? (
                <Combobox
                  className="w-[240px]"
                  opcoes={contasMeta.map((c) => c.nome)}
                  valor={contaTrocada || arquivo.contaNome}
                  onChange={(v) => {
                    setContaTrocada(v);
                    setTrocandoConta(false);
                  }}
                />
              ) : (
                <Button size="sm" onClick={() => setTrocandoConta(true)}>
                  Trocar
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { r: "Transações", v: arquivo.transacoes.length },
              { r: "Já importadas", v: importadas.length },
              { r: "Novas", v: novas.length },
            ].map((s, i) => (
              <div key={s.r} className="bg-surface border border-border rounded-md px-4 py-3.5 anim-in" style={{ ["--d" as string]: `${i * 55}ms` }}>
                <p className="m-0 text-label text-text-faint">{s.r}</p>
                <StatValue valor={s.v} formatar={(n) => String(Math.round(n))} className="font-mono text-stat font-semibold text-text-strong" duracao={600} />
              </div>
            ))}
            <div className="surface-dark bg-ink text-text-on-dark rounded-md px-4 py-3.5 anim-in" style={{ ["--d" as string]: "165ms" }}>
              <p className="m-0 text-label text-text-on-dark-muted">A adicionar</p>
              {moedas.length === 1 ? (
                <StatValue valor={totaisNovos[moedas[0]]} formatar={(n) => fmtMoeda(n, moedas[0])} className="font-mono text-page font-semibold text-lima-ui whitespace-nowrap" />
              ) : (
                <p className="m-0 font-mono text-sm font-semibold text-lima-ui">{moedas.map((m) => fmtMoeda(totaisNovos[m], m)).join(" + ")}</p>
              )}
            </div>
          </div>

          {pendentes.length > 0 && (
            <div key={avisoPendencia} className={"flex items-center gap-2.5 bg-warning-bg border border-warning-border rounded-md px-3.5 py-2.5 text-sm " + (avisoPendencia ? "anim-shake" : "anim-in")} role="alert">
              <Icon name="card" size={16} className="text-warning" />
              <span className="text-text-body">
                {pendentes.length === 1 ? "1 cartão" : `${pendentes.length} cartões`} ainda não {pendentes.length === 1 ? "está cadastrado" : "estão cadastrados"}. Cadastre na própria linha para importar.
              </span>
            </div>
          )}

          <div ref={listaNovas} role="table" aria-label="Transações novas" className="bg-surface border border-border rounded-md overflow-hidden">
            <div role="row" className="hidden sm:grid grid-cols-[96px_minmax(0,1fr)_170px_130px] gap-3 px-4 h-10 items-center border-b border-border text-cap font-medium text-text-faint">
              <span role="columnheader">Data</span>
              <span role="columnheader">ID da transação</span>
              <span role="columnheader">Cartão</span>
              <span role="columnheader" className="text-right">Valor</span>
            </div>
            {(() => {
              const vistos = new Set<string>();
              return novas.map((t, i) => {
                const desconhecido = !nomesCartoes.includes(t.cartao);
                const primeira = desconhecido && !vistos.has(t.cartao);
                if (desconhecido) vistos.add(t.cartao);
                const resolvidoAgora = recemCadastrados.has(t.cartao) && !vistos.has("ok:" + t.cartao);
                if (recemCadastrados.has(t.cartao)) vistos.add("ok:" + t.cartao);
                return (
                  <div key={t.id + i} className="anim-in border-b border-border last:border-b-0" style={{ ["--d" as string]: `${Math.min(i, 14) * 45}ms` }}>
                    <div role="row" className="grid grid-cols-[1fr_auto] sm:grid-cols-[96px_minmax(0,1fr)_170px_130px] gap-x-3 gap-y-0.5 px-4 py-2.5 items-center border-l-[3px] border-l-lima-ui bg-lima-wash">
                      <span role="cell" className="font-mono text-label tabular text-text-muted">{t.data}</span>
                      <span role="cell" className="hidden sm:block font-mono text-label text-text-faint truncate">{t.id}</span>
                      <span role="cell" className={"font-mono text-label truncate " + (desconhecido ? "text-warning" : "text-text-muted")}>{t.cartao}</span>
                      <span role="cell" className="font-mono text-sm font-medium tabular text-right text-text-strong">{fmtMoeda(t.valor, t.moeda)}</span>
                    </div>
                    {primeira && (
                      <div data-pendente key={avisoPendencia} className={"px-4 pb-3 pt-1 bg-lima-wash border-l-[3px] border-l-lima-ui " + (avisoPendencia ? "anim-shake" : "")}>
                        {cadastroAberto === t.cartao ? (
                          <div className="flex flex-wrap items-center gap-2 bg-surface border border-warning-border rounded-sm p-2.5 anim-pop">
                            <span className="text-sm text-text-body">
                              Cadastrar <span className="font-mono">{t.cartao}</span>
                            </span>
                            <select
                              aria-label="Bandeira"
                              value={bandeiraEscolhida[t.cartao] || parseCartaoCsv(t.cartao).bandeira}
                              onChange={(e) => setBandeiraEscolhida((b) => ({ ...b, [t.cartao]: e.target.value }))}
                              className={fieldClass(false, "!h-8 !w-auto text-sm")}
                            >
                              {["Visa", "MasterCard", "Amex", "Elo"].map((b) => (
                                <option key={b}>{b}</option>
                              ))}
                            </select>
                            <input
                              aria-label="Apelido do cartão (opcional)"
                              placeholder="Apelido (opcional)"
                              value={apelido[t.cartao] ?? ""}
                              onChange={(e) => setApelido((a) => ({ ...a, [t.cartao]: e.target.value }))}
                              onKeyDown={(e) => e.key === "Enter" && cadastrarCartao(t.cartao)}
                              className={fieldClass(false, "!h-8 !w-[170px] text-sm")}
                            />
                            <Button size="sm" variant="dark" onClick={() => cadastrarCartao(t.cartao)}>
                              Cadastrar · vale para {contagemPorCartao.get(t.cartao) || 1}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setCadastroAberto(null)}>
                              Cancelar
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCadastroAberto(t.cartao)}
                            className="pressable inline-flex items-center gap-1.5 h-7 px-2.5 rounded-pill border border-warning-border bg-surface text-label font-medium text-warning cursor-pointer hover:bg-warning-bg"
                          >
                            <Icon name="plus" size={12} />
                            Cartão não cadastrado · cadastrar ({contagemPorCartao.get(t.cartao) || 1}×)
                          </button>
                        )}
                      </div>
                    )}
                    {resolvidoAgora && (
                      <div className="px-4 pb-2.5 bg-lima-wash border-l-[3px] border-l-lima-ui">
                        <span className="inline-flex items-center gap-1.5 text-label font-medium text-success anim-pop">
                          <Icon name="circle-check" size={14} /> Cartão cadastrado
                        </span>
                      </div>
                    )}
                  </div>
                );
              });
            })()}

            {importadas.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setMostrarImportadas((v) => !v)}
                  aria-expanded={mostrarImportadas}
                  className="w-full flex items-center gap-2 h-11 px-4 border-0 border-t border-border bg-subtle text-sm text-text-muted cursor-pointer hover:text-text-strong"
                >
                  <Icon name="chevron-down" size={14} className={"transition-transform duration-200 " + (mostrarImportadas ? "" : "-rotate-90")} />
                  {importadas.length} já {importadas.length === 1 ? "importada" : "importadas"}
                  <span className="text-text-faint">· não entram de novo</span>
                </button>
                <div className="recolhivel" data-closed={!mostrarImportadas}>
                  <div>
                    <div className="px-4 py-2.5 border-t border-border bg-subtle">
                      <input
                        value={buscaImportadas}
                        onChange={(e) => setBuscaImportadas(e.target.value)}
                        placeholder="Buscar por data, cartão ou ID…"
                        aria-label="Buscar nas já importadas"
                        className={fieldClass(false, "!h-9 text-sm")}
                      />
                    </div>
                    {importadasFiltradas.map((t, i) => (
                      <div key={t.id + i} className="grid grid-cols-[1fr_auto] sm:grid-cols-[96px_minmax(0,1fr)_170px_130px] gap-x-3 px-4 py-2 border-t border-border text-text-muted">
                        <span className="font-mono text-label tabular">{t.data}</span>
                        <span className="hidden sm:block font-mono text-label truncate">{t.id}</span>
                        <span className="font-mono text-label truncate">{t.cartao}</span>
                        <span className="font-mono text-sm tabular text-right">{fmtMoeda(t.valor, t.moeda)}</span>
                      </div>
                    ))}
                    {busca && importadasFiltradas.length === 0 && <p className="m-0 px-4 py-3 text-sm text-text-faint border-t border-border">Nada encontrado nas já importadas.</p>}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="sticky bottom-16 md:bottom-0 z-[5] -mx-4 md:mx-0 px-4 md:px-0 py-3 bg-page/95 backdrop-blur-sm border-t border-border flex items-center gap-3">
            <Button variant="ghost" onClick={recomecar}>
              Cancelar
            </Button>
            <Button variant="primary" className="ml-auto" onClick={confirmarImportacao} carregando={importando} icon={pendentes.length ? "alert" : "check"}>
              {pendentes.length
                ? `Falta cadastrar ${pendentes.length} ${pendentes.length > 1 ? "cartões" : "cartão"}`
                : `Importar ${novas.length} ${novas.length === 1 ? "transação" : "transações"}`}
            </Button>
          </div>
        </div>
      )}

      {step === "resultado" && resultado && (
        <div className="motion-expressivo max-w-[520px] mx-auto bg-surface border border-border rounded-md p-6 md:p-8 flex flex-col items-center text-center anim-pop">
          <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden className="mb-4">
            <circle cx="28" cy="28" r="27" fill="var(--color-success-bg)" stroke="var(--color-success-border)" />
            <path d="M18 29l7 7 13-15" fill="none" stroke="var(--color-success)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className="anim-draw" />
          </svg>
          <p className="m-0 text-sm font-medium text-success">Importação concluída</p>
          <h2 className="m-0 mt-1 font-heading text-page font-semibold text-text-strong">
            {resultado.qtd} {resultado.qtd === 1 ? "transação nova" : "transações novas"}
          </h2>
          {Object.keys(resultado.totais).length === 1 ? (
            <StatValue
              valor={Object.values(resultado.totais)[0]}
              formatar={(n) => fmtMoeda(n, Object.keys(resultado.totais)[0])}
              className="font-display text-display text-text-strong mt-2 tracking-[0.01em]"
              duracao={900}
            />
          ) : (
            <p className="m-0 mt-2 font-mono text-section font-semibold">
              {Object.entries(resultado.totais).map(([m, v]) => fmtMoeda(v, m)).join(" + ")}
            </p>
          )}
          <p className="m-0 mt-1 text-sm text-text-muted">
            {resultado.conta} · {resultado.arquivo}
          </p>
          <div className="flex flex-wrap justify-center gap-2 mt-6">
            <LinkButton
              href={`/lancamentos?lote=${encodeURIComponent(resultado.loteId)}`}
              variant="dark"
              iconRight="arrow-right"
              onClick={() => store.marcarDestaque(resultado.ids)}
            >
              Ver em Lançamentos
            </LinkButton>
            <Button icon="upload" onClick={recomecar}>
              Importar outro
            </Button>
          </div>
          <div className="w-full border-t border-border mt-6 pt-4">
            <Button variant="danger" size="sm" icon="undo" onClick={desfazerImportacao} carregando={desfazendo}>
              Desfazer importação
            </Button>
            <p className="m-0 mt-2 text-label text-text-faint">Remove as {resultado.qtd} transações deste arquivo do PayFlow.</p>
          </div>
        </div>
      )}
    </div>
  );
}
