"use client";

import { useState, useMemo, useCallback } from "react";
import { fmtData, mesmoDia, MESES, parseBR } from "./format";
import { useStore } from "./store";

export type PeriodoCelula = {
  vazio: boolean;
  dia?: number;
  selecionado?: boolean;
  emIntervalo?: boolean;
  hoje?: boolean;
  data?: Date;
};

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function gradeDoMes(mesExibido: Date): (Date | null)[] {
  const ano = mesExibido.getFullYear();
  const mes = mesExibido.getMonth();
  const offset = (new Date(ano, mes, 1).getDay() + 6) % 7;
  const ultimoDia = new Date(ano, mes + 1, 0).getDate();
  const celulas: (Date | null)[] = [];
  for (let i = 0; i < offset; i++) celulas.push(null);
  for (let d = 1; d <= ultimoDia; d++) celulas.push(new Date(ano, mes, d));
  while (celulas.length < 42) celulas.push(null);
  return celulas;
}

export function ehMesInteiro(inicio: Date, fim: Date) {
  return (
    inicio.getDate() === 1 &&
    inicio.getFullYear() === fim.getFullYear() &&
    inicio.getMonth() === fim.getMonth() &&
    fim.getDate() === new Date(fim.getFullYear(), fim.getMonth() + 1, 0).getDate()
  );
}

/** "dez 2025" para mês inteiro; "05/12 – 18/12/2025" para intervalo. */
export function rotuloPeriodo(inicio: Date, fim: Date) {
  if (ehMesInteiro(inicio, fim)) return `${MESES_CURTOS[inicio.getMonth()]} ${inicio.getFullYear()}`;
  if (inicio.getFullYear() === fim.getFullYear())
    return `${fmtData(inicio).slice(0, 5)} – ${fmtData(fim)}`;
  return `${fmtData(inicio)} – ${fmtData(fim)}`;
}

/** Período anterior de mesmo tamanho (mês inteiro → mês anterior inteiro). */
export function periodoAnterior(inicio: Date, fim: Date) {
  if (ehMesInteiro(inicio, fim)) {
    return { inicio: new Date(inicio.getFullYear(), inicio.getMonth() - 1, 1), fim: new Date(inicio.getFullYear(), inicio.getMonth(), 0) };
  }
  const dias = Math.round((+fim - +inicio) / 86400000) + 1;
  return { inicio: new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() - dias), fim: new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() - 1) };
}

/**
 * Período compartilhado por todas as telas (vive no store, vai para a URL e
 * para a sessão). O calendário aberto tem rascunho local até "Aplicar".
 */
export function usePeriod(_inicial?: { inicio: Date; fim: Date }, datasDisponiveis?: string[]) {
  const { periodo, setPeriodo } = useStore();
  const periodoInicio = periodo.inicio;
  const periodoFim = periodo.fim;

  const [aberto, setAberto] = useState(false);
  const [calInicio, setCalInicio] = useState<Date | null>(periodoInicio);
  const [calFim, setCalFim] = useState<Date | null>(periodoFim);
  const [calMesExibido, setCalMesExibido] = useState(new Date(periodoInicio.getFullYear(), periodoInicio.getMonth(), 1));

  const abrir = useCallback(() => {
    setCalInicio(periodoInicio);
    setCalFim(periodoFim);
    setCalMesExibido(new Date(periodoInicio.getFullYear(), periodoInicio.getMonth(), 1));
    setAberto(true);
  }, [periodoInicio, periodoFim]);

  const fechar = useCallback(() => setAberto(false), []);

  const selecionarData = useCallback(
    (d: Date) => {
      if (!calInicio || (calInicio && calFim)) {
        setCalInicio(d);
        setCalFim(null);
        return;
      }
      if (d < calInicio) {
        setCalFim(calInicio);
        setCalInicio(d);
      } else {
        setCalFim(d);
      }
    },
    [calInicio, calFim]
  );

  const definirIntervalo = useCallback(
    (inicio: Date, fim: Date, fecharDepois: boolean) => {
      setPeriodo({ inicio, fim });
      setCalInicio(inicio);
      setCalFim(fim);
      setCalMesExibido(new Date(inicio.getFullYear(), inicio.getMonth(), 1));
      if (fecharDepois) setAberto(false);
    },
    [setPeriodo]
  );

  const aplicar = useCallback(() => {
    const ini = calInicio ?? periodoInicio;
    const fim = calFim ?? ini;
    definirIntervalo(ini < fim ? ini : fim, ini < fim ? fim : ini, true);
  }, [calInicio, calFim, periodoInicio, definirIntervalo]);

  const periodoTotal = useCallback(() => {
    if (!datasDisponiveis || datasDisponiveis.length === 0) return;
    const datas = datasDisponiveis.map(parseBR);
    const min = datas.reduce((m, d) => (d < m ? d : m), datas[0]);
    const max = datas.reduce((m, d) => (d > m ? d : m), datas[0]);
    definirIntervalo(min, max, true);
  }, [datasDisponiveis, definirIntervalo]);

  /** Anda o período inteiro para trás/frente (mês a mês, ou pelo tamanho do intervalo). */
  const deslocar = useCallback(
    (passo: -1 | 1) => {
      if (ehMesInteiro(periodoInicio, periodoFim)) {
        const m = periodoInicio.getMonth() + passo;
        definirIntervalo(new Date(periodoInicio.getFullYear(), m, 1), new Date(periodoInicio.getFullYear(), m + 1, 0), false);
        return;
      }
      const dias = Math.round((+periodoFim - +periodoInicio) / 86400000) + 1;
      const d = dias * passo;
      definirIntervalo(
        new Date(periodoInicio.getFullYear(), periodoInicio.getMonth(), periodoInicio.getDate() + d),
        new Date(periodoFim.getFullYear(), periodoFim.getMonth(), periodoFim.getDate() + d),
        false
      );
    },
    [periodoInicio, periodoFim, definirIntervalo]
  );

  const celulas = useMemo(() => {
    const hoje = new Date();
    return gradeDoMes(calMesExibido).map((d): PeriodoCelula => {
      if (!d) return { vazio: true };
      return {
        vazio: false,
        dia: d.getDate(),
        selecionado: mesmoDia(d, calInicio) || mesmoDia(d, calFim),
        emIntervalo: !!(calInicio && calFim && d > calInicio && d < calFim),
        hoje: mesmoDia(d, hoje),
        data: d,
      };
    });
  }, [calMesExibido, calInicio, calFim]);

  const mesAtual = useCallback(() => {
    const h = new Date();
    definirIntervalo(new Date(h.getFullYear(), h.getMonth(), 1), new Date(h.getFullYear(), h.getMonth() + 1, 0), true);
  }, [definirIntervalo]);
  const mesPassado = useCallback(() => {
    const h = new Date();
    definirIntervalo(new Date(h.getFullYear(), h.getMonth() - 1, 1), new Date(h.getFullYear(), h.getMonth(), 0), true);
  }, [definirIntervalo]);
  const esteAno = useCallback(() => {
    const h = new Date();
    definirIntervalo(new Date(h.getFullYear(), 0, 1), new Date(h.getFullYear(), 11, 31), true);
  }, [definirIntervalo]);

  return {
    aberto,
    abrir,
    fechar,
    periodoInicio,
    periodoFim,
    rotulo: fmtData(periodoInicio) + " – " + fmtData(periodoFim),
    rotuloCurto: rotuloPeriodo(periodoInicio, periodoFim),
    mesInteiro: ehMesInteiro(periodoInicio, periodoFim),
    calLabel: MESES[calMesExibido.getMonth()] + " " + calMesExibido.getFullYear(),
    celulas,
    rotuloSelecao:
      calInicio && calFim
        ? fmtData(calInicio) + " – " + fmtData(calFim)
        : calInicio
        ? "Escolha a data final"
        : "Escolha a data inicial",
    selecionarData,
    mesAnterior: () => setCalMesExibido((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)),
    mesProximo: () => setCalMesExibido((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)),
    mesAtual,
    mesPassado,
    esteAno,
    periodoTotal,
    temDatasDisponiveis: !!datasDisponiveis && datasDisponiveis.length > 0,
    aplicar,
    deslocar,
    definir: (inicio: Date, fim: Date) => definirIntervalo(inicio, fim, true),
  };
}

export type UsePeriodReturn = ReturnType<typeof usePeriod>;
