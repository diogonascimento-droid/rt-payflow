import { PeriodPicker } from "./PeriodPicker";

/**
 * Cabeçalho único de página: título 20px, contexto curto e ações à direita.
 * O seletor de período mora sempre aqui.
 */
export function PageHeader({
  titulo,
  contexto,
  children,
  periodo = false,
  datas,
}: {
  titulo: string;
  contexto?: React.ReactNode;
  children?: React.ReactNode;
  periodo?: boolean;
  datas?: string[];
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 mb-5">
      <div className="min-w-0">
        <h1 className="m-0 font-heading text-page font-semibold text-text-strong tracking-[-0.01em]">{titulo}</h1>
        {contexto && <p className="m-0 mt-1 text-sm text-text-faint">{contexto}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {periodo && <PeriodPicker datas={datas} />}
      </div>
    </div>
  );
}
