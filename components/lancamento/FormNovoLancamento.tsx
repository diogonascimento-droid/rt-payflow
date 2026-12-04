"use client";

import { useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { useToast } from "@/lib/toast";
import { criarLancamento, excluirLancamentos } from "@/lib/supabase/queries";
import { BRL, fmtData, cartaoRotulo, parseBR, mesmoDia } from "@/lib/format";
import { TAG_INVESTIMENTO_RT, temTagInvestimentoRT } from "@/lib/investimentoRT";
import { Lancamento } from "@/lib/types";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { Combobox } from "@/components/ui/Combobox";
import { Chip } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Kbd } from "@/components/ui/Kbd";
import { fieldClass } from "@/components/ui/Field";
import { PlataformaDot } from "@/components/ui/Badge";

const CHAVE_RECENTES = "payflow:contas-recentes";
const CHAVE_CARTAO = "payflow:ultimo-cartao";

function lerLocal<T>(chave: string, padrao: T): T {
  if (typeof window === "undefined") return padrao;
  try {
    const v = localStorage.getItem(chave);
    return v ? (JSON.parse(v) as T) : padrao;
  } catch {
    return padrao;
  }
}
function gravarLocal(chave: string, v: unknown) {
  try {
    localStorage.setItem(chave, JSON.stringify(v));
  } catch {
    /* sem armazenamento: só não lembra */
  }
}

const isoParaBR = (iso: string) => {
  const [a, m, d] = iso.split("-");
  return a && m && d ? `${d}/${m}/${a}` : "";
};
const brParaIso = (br: string) => {
  const [d, m, a] = br.split("/");
  return a && m && d ? `${a}-${m}-${d}` : "";
};

type Campo = "conta" | "cartao" | "valor" | "data";
type Fase = "parado" | "salvando" | "ok";

/** Grupo de chips com rótulo (fieldset). */
function Grupo({ legenda, children, erro, shake, dica }: { legenda: string; children: React.ReactNode; erro?: string; shake?: number; dica?: React.ReactNode }) {
  return (
    <fieldset className="m-0 p-0 border-0 flex flex-col gap-1.5 min-w-0">
      <legend className="p-0 mb-1.5 text-label font-medium text-text-muted">{legenda}</legend>
      <div key={shake} className={shake ? "anim-shake" : undefined}>
        {children}
      </div>
      {erro ? (
        <p role="alert" className="m-0 text-label text-danger anim-in">
          {erro}
        </p>
      ) : dica ? (
        <p className="m-0 text-label text-text-faint">{dica}</p>
      ) : null}
    </fieldset>
  );
}

export function FormNovoLancamento({ modo, onConcluir }: { modo: "sheet" | "pagina"; onConcluir?: () => void }) {
  const store = useStore();
  const { toast } = useToast();
  const lancamentos = store.lancamentos.dados;
  const setLancamentos = store.lancamentos.setDados;
  const plataformas = store.plataformas.dados.filter((p) => p.ativa !== false);
  const contas = store.contas.dados;
  const cartoes = store.cartoes.dados;

  const nomesCartoes = useMemo(() => cartoes.filter((c) => c.ativa !== false).map(cartaoRotulo), [cartoes]);

  const [recentes, setRecentes] = useState<string[]>(() => lerLocal<string[]>(CHAVE_RECENTES, []));
  const [ultimoCartao] = useState<string>(() => lerLocal<string>(CHAVE_CARTAO, ""));

  const agora = new Date();
  const hoje = fmtData(agora);
  const ontem = fmtData(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1));

  const [data, setData] = useState(hoje);
  const [escolhendoData, setEscolhendoData] = useState(false);
  const [plataforma, setPlataforma] = useState(plataformas[0]?.nome ?? "");
  const [conta, setConta] = useState("");
  const [cartao, setCartao] = useState(() =>
    ultimoCartao && nomesCartoes.includes(ultimoCartao) ? ultimoCartao : nomesCartoes[0] ?? ""
  );
  const [centavos, setCentavos] = useState(0);
  const [obs, setObs] = useState("");
  const [erros, setErros] = useState<Partial<Record<Campo, string>>>({});
  const [shake, setShake] = useState<Partial<Record<Campo, number>>>({});
  const [erroGeral, setErroGeral] = useState("");
  const [fase, setFase] = useState<Fase>("parado");
  const [confirmarRepetido, setConfirmarRepetido] = useState(false);

  const valorRef = useRef<HTMLInputElement>(null);
  const contaRef = useRef<HTMLDivElement>(null);

  const contasDaPlataforma = useMemo(
    () => contas.filter((c) => c.plataforma === plataforma && c.ativa !== false).map((c) => c.nome),
    [contas, plataforma]
  );
  const contasOrdenadas = useMemo(() => {
    const pos = (n: string) => {
      const i = recentes.indexOf(n);
      return i === -1 ? 999 : i;
    };
    return [...contasDaPlataforma].sort((a, b) => pos(a) - pos(b) || a.localeCompare(b, "pt-BR"));
  }, [contasDaPlataforma, recentes]);
  const contasRecentes = contasOrdenadas.filter((c) => recentes.includes(c)).slice(0, 4);

  const repetido = useMemo(
    () =>
      !!conta &&
      centavos > 0 &&
      lancamentos.some((l) => l.conta === conta && l.data === data && Math.round(l.valor * 100) === centavos),
    [lancamentos, conta, data, centavos]
  );

  const ultimos = lancamentos.slice(0, 5);
  const totalHoje = lancamentos.filter((l) => l.data === hoje && l.moeda === "BRL").reduce((s, l) => s + l.valor, 0);

  const limparErro = (c: Campo) => setErros((e) => ({ ...e, [c]: undefined }));
  const tremer = (c: Campo) => setShake((s) => ({ ...s, [c]: (s[c] ?? 0) + 1 }));

  function validar(): boolean {
    const novos: Partial<Record<Campo, string>> = {};
    if (!centavos) novos.valor = "Informe o valor da cobrança.";
    if (!conta) novos.conta = "Escolha a conta de anúncio.";
    if (!cartao) novos.cartao = "Escolha o cartão.";
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(data) || isNaN(+parseBR(data))) novos.data = "Data inválida.";
    setErros(novos);
    const primeiro = (["valor", "data", "conta", "cartao"] as Campo[]).find((c) => novos[c]);
    if (!primeiro) return true;
    (Object.keys(novos) as Campo[]).forEach(tremer);
    if (primeiro === "valor") valorRef.current?.focus();
    if (primeiro === "conta") contaRef.current?.querySelector<HTMLElement>("input,button")?.focus();
    return false;
  }

  async function salvar(continuar: boolean) {
    if (fase === "salvando") return;
    setErroGeral("");
    if (!validar()) return;
    if (repetido && !confirmarRepetido) {
      setConfirmarRepetido(true);
      return;
    }
    setFase("salvando");
    try {
      const registro = await criarLancamento({
        data,
        plataforma,
        conta,
        cartao,
        valor: centavos / 100,
        moeda: "BRL",
        origem: "manual",
        obs: obs.trim() || undefined,
      });
      setLancamentos((l) => [registro, ...l]);
      store.marcarDestaque([registro.id]);
      const novosRecentes = [conta, ...recentes.filter((x) => x !== conta)].slice(0, 12);
      setRecentes(novosRecentes);
      gravarLocal(CHAVE_RECENTES, novosRecentes);
      gravarLocal(CHAVE_CARTAO, cartao);
      avisarComDesfazer(registro);
      setFase("ok");
      setConfirmarRepetido(false);
      setCentavos(0);
      setObs("");
      if (!continuar) setConta("");
      window.setTimeout(() => setFase("parado"), 1100);
      if (continuar || modo === "pagina") {
        requestAnimationFrame(() => valorRef.current?.focus());
      } else {
        window.setTimeout(() => onConcluir?.(), 450);
      }
    } catch (e) {
      setFase("parado");
      setErroGeral((e as Error).message);
    }
  }

  function avisarComDesfazer(r: Lancamento) {
    toast({
      texto: `Registrado ${BRL(r.valor)} · ${r.conta}`,
      tipo: "sucesso",
      acao: {
        rotulo: "Desfazer",
        onClick: () => {
          setLancamentos((l) => l.filter((x) => x.id !== r.id));
          excluirLancamentos([r.id]).catch((e: Error) => {
            setLancamentos((l) => [r, ...l]);
            toast({ texto: `Não deu para desfazer: ${e.message}`, tipo: "erro" });
          });
        },
      },
    });
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      salvar(e.shiftKey);
    }
  };

  const rotuloSalvar =
    fase === "ok" ? "Registrado" : confirmarRepetido ? "Registrar mesmo assim" : "Registrar";

  const formulario = (
    <div className="flex flex-col gap-5">
      {/* Valor */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="nl-valor" className="text-label font-medium text-text-muted">
          Valor
        </label>
        <div key={shake.valor} className={shake.valor ? "anim-shake" : undefined}>
          <CurrencyInput
            ref={valorRef}
            id="nl-valor"
            data-autofocus
            centavos={centavos}
            onChange={(c) => {
              setCentavos(c);
              limparErro("valor");
              setConfirmarRepetido(false);
            }}
            aria-invalid={!!erros.valor}
            aria-describedby={erros.valor ? "nl-valor-erro" : undefined}
            className={fieldClass(!!erros.valor, "!h-14 font-mono font-semibold text-stat text-right")}
          />
        </div>
        {erros.valor && (
          <p id="nl-valor-erro" role="alert" className="m-0 text-label text-danger anim-in">
            {erros.valor}
          </p>
        )}
      </div>

      {/* Data */}
      <Grupo legenda="Data" erro={erros.data} shake={shake.data}>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip ativo={data === hoje && !escolhendoData} onClick={() => (setData(hoje), setEscolhendoData(false), limparErro("data"))}>
            Hoje
          </Chip>
          <Chip ativo={data === ontem && !escolhendoData} onClick={() => (setData(ontem), setEscolhendoData(false), limparErro("data"))}>
            Ontem
          </Chip>
          {escolhendoData ? (
            <input
              type="date"
              aria-label="Escolher data"
              autoFocus
              value={brParaIso(data)}
              onChange={(e) => {
                const br = isoParaBR(e.target.value);
                if (br) setData(br);
                limparErro("data");
              }}
              className={fieldClass(!!erros.data, "!h-8 !w-auto text-sm font-mono")}
            />
          ) : (
            <Chip
              icon="calendar"
              ativo={data !== hoje && data !== ontem}
              onClick={() => setEscolhendoData(true)}
            >
              {data !== hoje && data !== ontem ? data : "Escolher…"}
            </Chip>
          )}
        </div>
      </Grupo>

      {/* Plataforma */}
      {plataformas.length > 1 && (
        <Grupo legenda="Plataforma">
          <div className="flex flex-wrap gap-1.5">
            {plataformas.map((p) => (
              <Chip
                key={p.id}
                ativo={plataforma === p.nome}
                onClick={() => {
                  if (p.nome !== plataforma) {
                    setPlataforma(p.nome);
                    setConta("");
                  }
                }}
              >
                <PlataformaDot nome={p.nome} />
                {p.nome}
              </Chip>
            ))}
          </div>
        </Grupo>
      )}

      {/* Conta */}
      <Grupo
        legenda="Conta de anúncio"
        erro={erros.conta}
        shake={shake.conta}
        dica={`${contasDaPlataforma.length} contas ${plataforma} · as que você usa mais aparecem primeiro`}
      >
        <div ref={contaRef} className="flex flex-col gap-2">
          {contasRecentes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {contasRecentes.map((c) => (
                <Chip
                  key={c}
                  ativo={conta === c}
                  onClick={() => {
                    setConta(c);
                    limparErro("conta");
                    setConfirmarRepetido(false);
                  }}
                >
                  {c}
                </Chip>
              ))}
            </div>
          )}
          <Combobox
            opcoes={contasOrdenadas}
            valor={conta}
            onChange={(v) => {
              setConta(v);
              limparErro("conta");
              setConfirmarRepetido(false);
            }}
            placeholder={contasRecentes.length ? "Ou busque outra conta…" : "Buscar conta…"}
            erro={!!erros.conta}
            vazio={contasDaPlataforma.length ? "Nenhuma conta com esse nome" : `Nenhuma conta ${plataforma} cadastrada`}
          />
        </div>
      </Grupo>

      {/* Cartão */}
      <Grupo legenda="Cartão" erro={erros.cartao} shake={shake.cartao}>
        {nomesCartoes.length <= 6 ? (
          <div className="flex flex-wrap gap-1.5">
            {nomesCartoes.map((c) => (
              <Chip
                key={c}
                ativo={cartao === c}
                marcado={c === ultimoCartao ? "último" : undefined}
                onClick={() => {
                  setCartao(c);
                  limparErro("cartao");
                }}
                className="font-mono"
              >
                {c}
              </Chip>
            ))}
          </div>
        ) : (
          <Combobox opcoes={nomesCartoes} valor={cartao} onChange={(v) => (setCartao(v), limparErro("cartao"))} mono erro={!!erros.cartao} />
        )}
      </Grupo>

      {/* Observação */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="nl-obs" className="text-label font-medium text-text-muted">
          Observação <span className="font-normal text-text-faint">· opcional</span>
        </label>
        <textarea
          id="nl-obs"
          rows={2}
          value={obs}
          onChange={(e) => setObs(e.target.value)}
          className={fieldClass(false, "!h-auto py-2.5 resize-y")}
        />
        {!temTagInvestimentoRT(obs) && (
          <button
            type="button"
            onClick={() => setObs((o) => (o ? o.trim() + " " : "") + TAG_INVESTIMENTO_RT)}
            className="pressable self-start inline-flex items-center gap-1 h-7 px-2.5 rounded-pill border border-dashed border-input bg-transparent text-label text-text-muted cursor-pointer hover:border-ink hover:text-text-strong"
          >
            <Icon name="plus" size={12} /> Investimento RT
          </button>
        )}
      </div>

      {confirmarRepetido && (
        <div role="alert" className="flex gap-2.5 items-start bg-warning-bg border border-warning-border rounded-sm px-3 py-2.5 text-sm anim-in">
          <Icon name="alert" size={16} className="text-warning mt-0.5" />
          <span className="text-text-body">
            Parece repetido: já existe {BRL(centavos / 100)} na {conta} em {data}. Clique de novo para registrar mesmo assim.
          </span>
        </div>
      )}
      {erroGeral && (
        <div role="alert" className="flex gap-2.5 items-start bg-danger-bg border border-danger-border rounded-sm px-3 py-2.5 text-sm text-danger anim-in">
          <Icon name="alert" size={16} className="mt-0.5" />
          {erroGeral}
        </div>
      )}
    </div>
  );

  const conferencia = (
    <section aria-label="Últimos lançamentos" className="flex flex-col">
      <div className="flex items-baseline justify-between mb-2">
        <h3 className="m-0 font-heading text-sm font-semibold text-text-strong">Últimos lançamentos</h3>
        <span className="text-label text-text-faint tabular">Hoje: {BRL(totalHoje)}</span>
      </div>
      {ultimos.length === 0 ? (
        <p className="m-0 text-sm text-text-faint">Nenhum lançamento ainda.</p>
      ) : (
        <ul className="m-0 p-0 list-none">
          {ultimos.map((u) => (
            <li
              key={u.id}
              className={
                "flex items-center gap-2.5 py-2 px-1.5 -mx-1.5 rounded-xs border-b border-border last:border-b-0 " +
                (store.destaques.has(u.id) ? "anim-flash" : "")
              }
            >
              <span className="font-mono text-label text-text-faint w-[46px] shrink-0 tabular">
                {mesmoDia(parseBR(u.data), new Date()) ? "hoje" : u.data.slice(0, 5)}
              </span>
              <span className="text-sm flex-1 min-w-0 truncate">{u.conta}</span>
              <span className="font-mono text-sm tabular shrink-0">{BRL(u.valor)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const botoes = (
    <div className="flex items-center gap-2 flex-wrap">
      <Button
        variant="primary"
        onClick={() => salvar(false)}
        carregando={fase === "salvando"}
        className={fase === "ok" ? "!bg-success !border-success !text-text-on-dark" : ""}
        icon={fase === "ok" ? "check" : undefined}
      >
        <span className="morph" data-trocando={fase === "salvando"}>
          {rotuloSalvar}
        </span>
      </Button>
      <Button onClick={() => salvar(true)} disabled={fase === "salvando"}>
        Salvar e lançar outro
      </Button>
      <span className="ml-auto hidden sm:inline-flex items-center gap-1 text-label text-text-faint">
        <Kbd>⌘</Kbd>
        <Kbd>↵</Kbd>
        <span className="mx-1">registra</span>
        <Kbd>⇧</Kbd>
        <Kbd>⌘</Kbd>
        <Kbd>↵</Kbd>
        <span>e outro</span>
      </span>
    </div>
  );

  if (modo === "sheet") {
    return (
      <div onKeyDown={onKeyDown} className="flex flex-col h-full">
        <div className="flex flex-col gap-6">
          {formulario}
          <div className="border-t border-border pt-4">{conferencia}</div>
        </div>
        <div className="sticky bottom-[-20px] -mx-5 md:-mx-6 -mb-5 mt-6 px-5 md:px-6 py-3.5 bg-surface border-t border-border">
          {botoes}
        </div>
      </div>
    );
  }

  return (
    <div onKeyDown={onKeyDown} className="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] gap-5 items-start">
      <div className="bg-surface border border-border rounded-md p-5 md:p-6 flex flex-col gap-6">
        {formulario}
        <div className="border-t border-border pt-4">{botoes}</div>
      </div>
      <div className="bg-surface border border-border rounded-md p-5 lg:sticky lg:top-[84px]">{conferencia}</div>
    </div>
  );
}
