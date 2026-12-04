"use client";

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { useToast } from "@/lib/toast";
import { useLancamentos, usePlataformas, useContas, useCartoes, contarUso } from "@/lib/supabase/hooks";
import {
  criarPlataforma, atualizarPlataforma, excluirPlataforma,
  criarConta, atualizarConta, excluirConta,
  criarCartao, atualizarCartao, excluirCartao,
} from "@/lib/supabase/queries";
import { PlataformaCadastro, ContaCadastro, CartaoCadastro } from "@/lib/types";
import { cartaoRotulo } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { PaginaSkeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/EmptyState";
import { Tabs } from "@/components/ui/Tabs";
import { Button, IconButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Switch } from "@/components/ui/Switch";
import { Badge, PlataformaDot } from "@/components/ui/Badge";
import { Sheet } from "@/components/ui/Sheet";
import { Field, fieldClass } from "@/components/ui/Field";
import { Chip } from "@/components/ui/Chip";

type Aba = "plataformas" | "contas" | "cartoes";
type Painel =
  | { tipo: "plataforma"; item: PlataformaCadastro }
  | { tipo: "conta"; item: ContaCadastro }
  | { tipo: "cartao"; item: CartaoCadastro }
  | null;

const lerAba = (): Aba => {
  if (typeof window === "undefined") return "contas";
  const a = new URLSearchParams(window.location.search).get("aba");
  return a === "plataformas" || a === "cartoes" ? a : "contas";
};

export default function CadastrosPage() {
  const { isEditor } = useStore();
  const { toast } = useToast();
  const [aba, setAbaEstado] = useState<Aba>(lerAba);
  const [busca, setBusca] = useState("");
  const [painel, setPainel] = useState<Painel>(null);

  const P = usePlataformas();
  const C = useContas();
  const K = useCartoes();
  const { lancamentos } = useLancamentos();
  const { porConta, porCartao } = useMemo(() => contarUso(lancamentos), [lancamentos]);

  const carregando = P.carregando || C.carregando || K.carregando;
  const erro = P.erro || C.erro || K.erro;

  const setAba = (a: Aba) => {
    setAbaEstado(a);
    setBusca("");
    const url = new URL(window.location.href);
    url.searchParams.set("aba", a);
    window.history.replaceState(window.history.state, "", url.toString());
  };

  const q = busca.trim().toLowerCase();
  const contasVis = C.contas.filter((c) => !q || `${c.nome} ${c.cliente} ${c.idConta} ${c.plataforma}`.toLowerCase().includes(q));
  const cartoesVis = K.cartoes.filter((c) => !q || `${cartaoRotulo(c)} ${c.apelido}`.toLowerCase().includes(q));
  const platsVis = P.plataformas.filter((p) => !q || p.nome.toLowerCase().includes(q));

  // ---- ações genéricas ----
  async function alternarAtiva<T extends { id: string; ativa: boolean }>(
    item: T,
    salvar: (x: T) => Promise<T>,
    set: (u: (prev: T[]) => T[]) => void,
    nome: string
  ) {
    const novo = { ...item, ativa: !item.ativa };
    set((xs) => xs.map((x) => (x.id === item.id ? novo : x)));
    try {
      await salvar(novo);
      toast({
        texto: `${nome} ${novo.ativa ? "ativada" : "desativada"}`,
        acao: {
          rotulo: "Desfazer",
          onClick: () => {
            set((xs) => xs.map((x) => (x.id === item.id ? item : x)));
            salvar(item).catch((e: Error) => toast({ texto: `Não deu para desfazer: ${e.message}`, tipo: "erro" }));
          },
        },
      });
    } catch (e) {
      set((xs) => xs.map((x) => (x.id === item.id ? item : x)));
      toast({ texto: (e as Error).message, tipo: "erro" });
    }
  }

  /** Some da lista na hora; a exclusão só vai para o banco quando o aviso expira. */
  function excluirAdiado<T extends { id: string }>(item: T, excluir: (id: string) => Promise<void>, set: (u: (prev: T[]) => T[]) => void, nome: string) {
    let indice = -1;
    set((xs) => {
      indice = xs.findIndex((x) => x.id === item.id);
      return xs.filter((x) => x.id !== item.id);
    });
    const restaurar = () =>
      set((xs) => {
        if (xs.some((x) => x.id === item.id)) return xs;
        const n = [...xs];
        n.splice(indice < 0 ? n.length : indice, 0, item);
        return n;
      });
    let feito = false;
    toast({
      texto: `${nome} excluído`,
      acao: {
        rotulo: "Desfazer",
        onClick: () => {
          if (feito) return;
          feito = true;
          restaurar();
        },
      },
      aoExpirar: () => {
        if (feito) return;
        feito = true;
        excluir(item.id).catch((e: Error) => {
          restaurar();
          toast({ texto: `${e.message}. O item voltou para a lista.`, tipo: "erro" });
        });
      },
    });
  }

  async function salvar<T extends { id: string }>(
    item: T,
    criar: (x: T) => Promise<T>,
    atualizar: (x: T) => Promise<T>,
    set: (u: (prev: T[]) => T[]) => void,
    nome: string
  ) {
    const salvo = item.id ? await atualizar(item) : await criar(item);
    set((xs) => (item.id ? xs.map((x) => (x.id === item.id ? salvo : x)) : [...xs, salvo]));
    toast({ texto: item.id ? `${nome} atualizado` : `${nome} cadastrado`, tipo: "sucesso" });
    setPainel(null);
  }

  const novo = () => {
    if (aba === "plataformas") setPainel({ tipo: "plataforma", item: { id: "", nome: "", ativa: true } });
    if (aba === "contas")
      setPainel({ tipo: "conta", item: { id: "", nome: "", plataforma: P.plataformas[0]?.nome || "", cliente: "", idConta: "", ativa: true, qtdLancamentos: 0 } });
    if (aba === "cartoes")
      setPainel({ tipo: "cartao", item: { id: "", bandeira: "Visa", final4: "", apelido: "", ativa: true, qtdLancamentos: 0 } });
  };
  const rotuloNovo = aba === "plataformas" ? "Nova plataforma" : aba === "contas" ? "Nova conta" : "Novo cartão";

  const acoes = (uso: number, ativa: boolean, onEditar: () => void, onExcluir: () => void, onDesativar: () => void, nomeUso: string) =>
    isEditor && (
      <span className="row-actions inline-flex items-center gap-0.5">
        <IconButton icon="edit" label="Editar" size="sm" onClick={onEditar} />
        {uso === 0 ? (
          <IconButton icon="trash" label="Excluir" size="sm" tom="perigo" onClick={onExcluir} />
        ) : ativa ? (
          <Button size="sm" variant="ghost" onClick={onDesativar} title={`Não dá para excluir: ${uso} ${nomeUso}. Desative para esconder dos formulários.`}>
            Desativar
          </Button>
        ) : null}
      </span>
    );

  const linhaBase = "row-host flex items-center gap-3 px-4 min-h-[52px] py-2 border-b border-border last:border-b-0 hover:bg-page transition-colors";

  return (
    <div className="max-w-[1040px] mx-auto">
      <PageHeader titulo="Cadastros" contexto="Plataformas, contas de anúncio e cartões usados nos lançamentos">
        {isEditor && (
          <Button variant="primary" icon="plus" onClick={novo}>
            {rotuloNovo}
          </Button>
        )}
      </PageHeader>

      <Tabs<Aba>
        label="Tipo de cadastro"
        valor={aba}
        onChange={setAba}
        abas={[
          { valor: "contas", rotulo: "Contas de anúncio", contagem: C.contas.length },
          { valor: "cartoes", rotulo: "Cartões", contagem: K.cartoes.length },
          { valor: "plataformas", rotulo: "Plataformas", contagem: P.plataformas.length },
        ]}
      />

      <div className="mt-4">
        {erro ? (
          <ErrorState mensagem={erro} onTentar={() => [P, C, K].forEach((r) => r.erro && r.recarregar())} />
        ) : carregando ? (
          <PaginaSkeleton linhas={6} />
        ) : (
          <div key={aba} className="anim-in flex flex-col gap-3">
            <div className="relative max-w-[360px]">
              <Icon name="search" size={14} className="absolute left-3 top-3 text-text-faint pointer-events-none" />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder={aba === "contas" ? "Buscar por nome, cliente ou ID…" : aba === "cartoes" ? "Buscar por final ou apelido…" : "Buscar plataforma…"}
                aria-label="Buscar"
                className={fieldClass(false, "pl-9")}
              />
            </div>

            <div className="bg-surface border border-border rounded-md overflow-hidden">
              {aba === "contas" &&
                (contasVis.length === 0 ? (
                  <EmptyState compacto icon="layers" titulo={q ? "Nenhuma conta encontrada" : "Nenhuma conta cadastrada"} />
                ) : (
                  contasVis.map((c) => {
                    const uso = porConta.get(c.nome) || 0;
                    return (
                      <div key={c.id} className={linhaBase + (c.ativa ? "" : " opacity-60")}>
                        <PlataformaDot nome={c.plataforma} />
                        <div className="flex-1 min-w-0">
                          <p className="m-0 text-base text-text-strong truncate">{c.nome}</p>
                          <p className="m-0 text-label text-text-faint truncate">
                            {c.plataforma}
                            {c.cliente && ` · ${c.cliente}`}
                            {c.idConta ? (
                              <span className="font-mono"> · ID {c.idConta}</span>
                            ) : c.plataforma === "Meta" ? (
                              <span className="text-warning"> · sem ID (a importação não reconhece)</span>
                            ) : null}
                          </p>
                        </div>
                        <span className="hidden sm:block text-label text-text-faint tabular w-[110px] text-right">{uso} {uso === 1 ? "lançamento" : "lançamentos"}</span>
                        {isEditor ? (
                          <Switch ligado={c.ativa} label={`Conta ${c.nome} ativa`} onChange={() => alternarAtiva(c, atualizarConta, C.setContas, "Conta")} />
                        ) : (
                          <Badge tom={c.ativa ? "sucesso" : "neutro"}>{c.ativa ? "Ativa" : "Inativa"}</Badge>
                        )}
                        {acoes(
                          uso,
                          c.ativa,
                          () => setPainel({ tipo: "conta", item: c }),
                          () => excluirAdiado(c, excluirConta, C.setContas, "Conta"),
                          () => alternarAtiva(c, atualizarConta, C.setContas, "Conta"),
                          "lançamentos usam esta conta"
                        )}
                      </div>
                    );
                  })
                ))}

              {aba === "cartoes" &&
                (cartoesVis.length === 0 ? (
                  <EmptyState compacto icon="card" titulo={q ? "Nenhum cartão encontrado" : "Nenhum cartão cadastrado"} />
                ) : (
                  cartoesVis.map((c) => {
                    const uso = porCartao.get(cartaoRotulo(c)) || 0;
                    return (
                      <div key={c.id} className={linhaBase + (c.ativa ? "" : " opacity-60")}>
                        <span className="w-9 h-6 rounded-xs bg-ink text-lima-ui inline-flex items-center justify-center shrink-0">
                          <Icon name="card" size={14} />
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="m-0 font-mono text-sm text-text-strong truncate">{cartaoRotulo(c)}</p>
                          <p className="m-0 text-label text-text-faint truncate">
                            {c.apelido || "Sem apelido"}
                            {c.fechamento ? ` · fecha dia ${c.fechamento}` : ""}
                            {c.vencimento ? ` · vence dia ${c.vencimento}` : ""}
                          </p>
                        </div>
                        <span className="hidden sm:block text-label text-text-faint tabular w-[110px] text-right">{uso} {uso === 1 ? "lançamento" : "lançamentos"}</span>
                        {isEditor ? (
                          <Switch ligado={c.ativa} label={`Cartão ${cartaoRotulo(c)} ativo`} onChange={() => alternarAtiva(c, atualizarCartao, K.setCartoes, "Cartão")} />
                        ) : (
                          <Badge tom={c.ativa ? "sucesso" : "neutro"}>{c.ativa ? "Ativo" : "Inativo"}</Badge>
                        )}
                        {acoes(
                          uso,
                          c.ativa,
                          () => setPainel({ tipo: "cartao", item: c }),
                          () => excluirAdiado(c, excluirCartao, K.setCartoes, "Cartão"),
                          () => alternarAtiva(c, atualizarCartao, K.setCartoes, "Cartão"),
                          "lançamentos usam este cartão"
                        )}
                      </div>
                    );
                  })
                ))}

              {aba === "plataformas" &&
                (platsVis.length === 0 ? (
                  <EmptyState compacto icon="dashboard" titulo="Nenhuma plataforma" />
                ) : (
                  platsVis.map((p) => {
                    const uso = C.contas.filter((c) => c.plataforma === p.nome).length;
                    return (
                      <div key={p.id} className={linhaBase + (p.ativa ? "" : " opacity-60")}>
                        <PlataformaDot nome={p.nome} />
                        <p className="m-0 flex-1 text-base text-text-strong">{p.nome}</p>
                        <span className="text-label text-text-faint tabular w-[110px] text-right">{uso} contas</span>
                        {isEditor ? (
                          <Switch ligado={p.ativa} label={`Plataforma ${p.nome} ativa`} onChange={() => alternarAtiva(p, atualizarPlataforma, P.setPlataformas, "Plataforma")} />
                        ) : (
                          <Badge tom={p.ativa ? "sucesso" : "neutro"}>{p.ativa ? "Ativa" : "Inativa"}</Badge>
                        )}
                        {acoes(
                          uso,
                          p.ativa,
                          () => setPainel({ tipo: "plataforma", item: p }),
                          () => excluirAdiado(p, excluirPlataforma, P.setPlataformas, "Plataforma"),
                          () => alternarAtiva(p, atualizarPlataforma, P.setPlataformas, "Plataforma"),
                          "contas usam esta plataforma"
                        )}
                      </div>
                    );
                  })
                ))}
            </div>
          </div>
        )}
      </div>

      <Sheet
        aberto={!!painel}
        onFechar={() => setPainel(null)}
        titulo={
          painel?.tipo === "plataforma"
            ? painel.item.id ? "Editar plataforma" : "Nova plataforma"
            : painel?.tipo === "conta"
            ? painel.item.id ? "Editar conta de anúncio" : "Nova conta de anúncio"
            : painel?.item.id ? "Editar cartão" : "Novo cartão"
        }
      >
        {painel?.tipo === "plataforma" && (
          <FormPlataforma key={painel.item.id || "novo"} item={painel.item} onCancelar={() => setPainel(null)} onSalvar={(x) => salvar(x, criarPlataforma, atualizarPlataforma, P.setPlataformas, "Plataforma")} />
        )}
        {painel?.tipo === "conta" && (
          <FormConta
            key={painel.item.id || "novo"}
            item={painel.item}
            plataformas={P.plataformas.map((p) => p.nome)}
            onCancelar={() => setPainel(null)}
            onSalvar={(x) => salvar(x, criarConta, atualizarConta, C.setContas, "Conta")}
          />
        )}
        {painel?.tipo === "cartao" && (
          <FormCartao key={painel.item.id || "novo"} item={painel.item} onCancelar={() => setPainel(null)} onSalvar={(x) => salvar(x, criarCartao, atualizarCartao, K.setCartoes, "Cartão")} />
        )}
      </Sheet>
    </div>
  );
}

// ---------- formulários ----------

function useEnvio<T>(onSalvar: (x: T) => Promise<void>) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const enviar = async (x: T, validar?: () => string) => {
    const msg = validar?.() ?? "";
    if (msg) return setErro(msg);
    setSalvando(true);
    setErro("");
    try {
      await onSalvar(x);
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };
  return { salvando, erro, enviar };
}

function Rodape({ salvando, onCancelar }: { salvando: boolean; onCancelar: () => void }) {
  return (
    <div className="flex gap-2 pt-2">
      <Button type="submit" variant="primary" carregando={salvando}>
        Salvar
      </Button>
      <Button variant="ghost" onClick={onCancelar}>
        Cancelar
      </Button>
    </div>
  );
}

function AtivaCampo({ ativa, onChange }: { ativa: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3">
      <Switch ligado={ativa} onChange={onChange} label="Ativa" />
      <span className="text-sm text-text-body">{ativa ? "Ativa — aparece nos formulários" : "Inativa — some dos formulários"}</span>
    </div>
  );
}

function FormPlataforma({ item, onSalvar, onCancelar }: { item: PlataformaCadastro; onSalvar: (x: PlataformaCadastro) => Promise<void>; onCancelar: () => void }) {
  const [f, setF] = useState(item);
  const { salvando, erro, enviar } = useEnvio(onSalvar);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        enviar(f, () => (!f.nome.trim() ? "Dê um nome à plataforma." : ""));
      }}
    >
      <Field label="Nome" erro={erro && !f.nome.trim() ? erro : undefined}>
        {({ id }) => <input id={id} data-autofocus value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} className={fieldClass(!!erro && !f.nome.trim())} />}
      </Field>
      <AtivaCampo ativa={f.ativa} onChange={(v) => setF({ ...f, ativa: v })} />
      {erro && f.nome.trim() && <p role="alert" className="m-0 text-sm text-danger">{erro}</p>}
      <Rodape salvando={salvando} onCancelar={onCancelar} />
    </form>
  );
}

function FormConta({
  item,
  plataformas,
  onSalvar,
  onCancelar,
}: {
  item: ContaCadastro;
  plataformas: string[];
  onSalvar: (x: ContaCadastro) => Promise<void>;
  onCancelar: () => void;
}) {
  const [f, setF] = useState(item);
  const { salvando, erro, enviar } = useEnvio(onSalvar);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        enviar(f, () => (!f.nome.trim() ? "Dê um nome à conta." : ""));
      }}
    >
      <Field label="Nome da conta" erro={erro && !f.nome.trim() ? erro : undefined}>
        {({ id }) => <input id={id} data-autofocus value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} className={fieldClass(!!erro && !f.nome.trim())} />}
      </Field>
      <fieldset className="m-0 p-0 border-0">
        <legend className="p-0 mb-1.5 text-label font-medium text-text-muted">Plataforma</legend>
        <div className="flex flex-wrap gap-1.5">
          {plataformas.map((p) => (
            <Chip key={p} ativo={f.plataforma === p} onClick={() => setF({ ...f, plataforma: p })}>
              <PlataformaDot nome={p} />
              {p}
            </Chip>
          ))}
        </div>
      </fieldset>
      <Field label="Cliente vinculado" opcional>
        {({ id }) => <input id={id} value={f.cliente} onChange={(e) => setF({ ...f, cliente: e.target.value })} placeholder="Nome do cliente da agência" className={fieldClass()} />}
      </Field>
      <Field label="ID da conta na plataforma" hint="Usado para reconhecer a conta ao importar o CSV da Meta.">
        {({ id, describedBy }) => (
          <input
            id={id}
            aria-describedby={describedBy}
            value={f.idConta}
            onChange={(e) => setF({ ...f, idConta: e.target.value.trim() })}
            placeholder="ex.: 100000000000001"
            inputMode="numeric"
            className={fieldClass(false, "font-mono")}
          />
        )}
      </Field>
      <AtivaCampo ativa={f.ativa} onChange={(v) => setF({ ...f, ativa: v })} />
      {erro && f.nome.trim() && <p role="alert" className="m-0 text-sm text-danger">{erro}</p>}
      <Rodape salvando={salvando} onCancelar={onCancelar} />
    </form>
  );
}

const soDia = (v: string) => (v ? Math.min(31, parseInt(v.replace(/\D/g, "").slice(0, 2), 10)) || undefined : undefined);

function FormCartao({ item, onSalvar, onCancelar }: { item: CartaoCadastro; onSalvar: (x: CartaoCadastro) => Promise<void>; onCancelar: () => void }) {
  const [f, setF] = useState(item);
  const { salvando, erro, enviar } = useEnvio(onSalvar);
  const finalInvalido = !/^\d{4}$/.test(f.final4);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        enviar(f, () => (finalInvalido ? "Informe os 4 últimos dígitos." : ""));
      }}
    >
      <fieldset className="m-0 p-0 border-0">
        <legend className="p-0 mb-1.5 text-label font-medium text-text-muted">Bandeira</legend>
        <div className="flex flex-wrap gap-1.5">
          {["Visa", "MasterCard", "Amex", "Elo"].map((b) => (
            <Chip key={b} ativo={f.bandeira === b} onClick={() => setF({ ...f, bandeira: b })}>
              {b}
            </Chip>
          ))}
        </div>
      </fieldset>
      <Field label="4 últimos dígitos" erro={erro && finalInvalido ? erro : undefined}>
        {({ id }) => (
          <input
            id={id}
            data-autofocus
            value={f.final4}
            maxLength={4}
            inputMode="numeric"
            onChange={(e) => setF({ ...f, final4: e.target.value.replace(/\D/g, "").slice(0, 4) })}
            className={fieldClass(!!erro && finalInvalido, "font-mono w-[120px]")}
          />
        )}
      </Field>
      <Field label="Apelido" opcional>
        {({ id }) => <input id={id} value={f.apelido} onChange={(e) => setF({ ...f, apelido: e.target.value })} placeholder="ex.: Cartão do Bruno" className={fieldClass()} />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Dia de fechamento" opcional>
          {({ id }) => <input id={id} value={f.fechamento ?? ""} inputMode="numeric" onChange={(e) => setF({ ...f, fechamento: soDia(e.target.value) })} className={fieldClass(false, "font-mono")} />}
        </Field>
        <Field label="Dia de vencimento" opcional>
          {({ id }) => <input id={id} value={f.vencimento ?? ""} inputMode="numeric" onChange={(e) => setF({ ...f, vencimento: soDia(e.target.value) })} className={fieldClass(false, "font-mono")} />}
        </Field>
      </div>
      <p className="m-0 text-label text-text-faint">
        Aparece assim nos lançamentos: <span className="font-mono text-text-muted">{cartaoRotulo({ bandeira: f.bandeira, final4: f.final4 || "0000" })}</span>
      </p>
      <AtivaCampo ativa={f.ativa} onChange={(v) => setF({ ...f, ativa: v })} />
      {erro && !finalInvalido && <p role="alert" className="m-0 text-sm text-danger">{erro}</p>}
      <Rodape salvando={salvando} onCancelar={onCancelar} />
    </form>
  );
}
