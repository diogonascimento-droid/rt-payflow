"use client";

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { useToast } from "@/lib/toast";
import { atualizarLancamento } from "@/lib/supabase/queries";
import { cartaoRotulo, parseBR } from "@/lib/format";
import { Lancamento } from "@/lib/types";
import { Sheet } from "@/components/ui/Sheet";
import { Field, fieldClass } from "@/components/ui/Field";
import { Combobox } from "@/components/ui/Combobox";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { Chip } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { PlataformaDot } from "@/components/ui/Badge";

const isoParaBR = (iso: string) => {
  const [a, m, d] = iso.split("-");
  return a && m && d ? `${d}/${m}/${a}` : "";
};
const brParaIso = (br: string) => {
  const [d, m, a] = br.split("/");
  return a && m && d ? `${a}-${m}-${d}` : "";
};

export function EditarLancamentoSheet({ lancamento, onFechar }: { lancamento: Lancamento | null; onFechar: () => void }) {
  return (
    <Sheet aberto={!!lancamento} onFechar={onFechar} titulo="Editar lançamento" subtitulo={lancamento ? `${lancamento.data} · ${lancamento.conta || "sem conta"}` : undefined}>
      {lancamento && <Formulario key={lancamento.id} original={lancamento} onFechar={onFechar} />}
    </Sheet>
  );
}

function Formulario({ original, onFechar }: { original: Lancamento; onFechar: () => void }) {
  const store = useStore();
  const { toast } = useToast();
  const [form, setForm] = useState(original);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const plataformas = store.plataformas.dados.map((p) => p.nome);
  const contas = useMemo(
    () => store.contas.dados.filter((c) => c.plataforma === form.plataforma).map((c) => c.nome),
    [store.contas.dados, form.plataforma]
  );
  const cartoes = useMemo(() => store.cartoes.dados.map(cartaoRotulo), [store.cartoes.dados]);

  async function salvar() {
    if (!form.conta) return setErro("Escolha a conta de anúncio.");
    if (!form.valor) return setErro("Informe o valor.");
    if (isNaN(+parseBR(form.data))) return setErro("Data inválida.");
    setSalvando(true);
    setErro("");
    try {
      const atualizado = await atualizarLancamento(form);
      store.lancamentos.setDados((ls) => ls.map((l) => (l.id === atualizado.id ? atualizado : l)));
      store.marcarDestaque([atualizado.id]);
      toast({
        texto: "Lançamento atualizado",
        tipo: "sucesso",
        acao: {
          rotulo: "Desfazer",
          onClick: () => {
            atualizarLancamento(original)
              .then((v) => {
                store.lancamentos.setDados((ls) => ls.map((l) => (l.id === v.id ? v : l)));
                store.marcarDestaque([v.id]);
              })
              .catch((e: Error) => toast({ texto: `Não deu para desfazer: ${e.message}`, tipo: "erro" }));
          },
        },
      });
      onFechar();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  }

  return (
    <div
      className="flex flex-col gap-5"
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          salvar();
        }
      }}
    >
      <Field label="Valor">
        {({ id }) => (
          <CurrencyInput
            id={id}
            data-autofocus
            centavos={Math.round(form.valor * 100)}
            onChange={(c) => setForm((f) => ({ ...f, valor: c / 100 }))}
            className={fieldClass(false, "!h-12 font-mono font-semibold text-page text-right")}
          />
        )}
      </Field>
      <Field label="Data">
        {({ id }) => (
          <input
            id={id}
            type="date"
            value={brParaIso(form.data)}
            onChange={(e) => {
              const br = isoParaBR(e.target.value);
              if (br) setForm((f) => ({ ...f, data: br }));
            }}
            className={fieldClass(false, "font-mono")}
          />
        )}
      </Field>
      {plataformas.length > 1 && (
        <fieldset className="m-0 p-0 border-0">
          <legend className="p-0 mb-1.5 text-label font-medium text-text-muted">Plataforma</legend>
          <div className="flex flex-wrap gap-1.5">
            {plataformas.map((p) => (
              <Chip key={p} ativo={form.plataforma === p} onClick={() => p !== form.plataforma && setForm((f) => ({ ...f, plataforma: p, conta: "" }))}>
                <PlataformaDot nome={p} />
                {p}
              </Chip>
            ))}
          </div>
        </fieldset>
      )}
      <Field label="Conta de anúncio">
        {({ id }) => <Combobox id={id} opcoes={contas} valor={form.conta} onChange={(v) => setForm((f) => ({ ...f, conta: v }))} />}
      </Field>
      <Field label="Cartão">
        {({ id }) => <Combobox id={id} opcoes={cartoes} valor={form.cartao} onChange={(v) => setForm((f) => ({ ...f, cartao: v }))} mono />}
      </Field>
      <Field label="Observação" opcional>
        {({ id }) => (
          <textarea
            id={id}
            rows={2}
            value={form.obs || ""}
            onChange={(e) => setForm((f) => ({ ...f, obs: e.target.value }))}
            className={fieldClass(false, "!h-auto py-2.5 resize-y")}
          />
        )}
      </Field>
      {erro && (
        <p role="alert" className="m-0 text-sm text-danger anim-in">
          {erro}
        </p>
      )}
      <div className="flex gap-2 pt-2">
        <Button variant="primary" onClick={salvar} carregando={salvando}>
          Salvar alterações
        </Button>
        <Button variant="ghost" onClick={onFechar}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
