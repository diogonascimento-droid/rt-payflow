import { Icon, IconName } from "./Icon";

export function EmptyState({
  icon = "sparkle",
  titulo,
  texto,
  children,
  compacto = false,
}: {
  icon?: IconName;
  titulo: string;
  texto?: React.ReactNode;
  children?: React.ReactNode;
  compacto?: boolean;
}) {
  return (
    <div className={"flex flex-col items-center text-center anim-in " + (compacto ? "py-8 px-4" : "py-14 px-6")}>
      <span className="w-11 h-11 rounded-md bg-subtle text-text-muted inline-flex items-center justify-center mb-4">
        <Icon name={icon} size={20} />
      </span>
      <span aria-hidden className="w-6 h-[3px] bg-lima-ui rounded-pill mb-3" />
      <h2 className="m-0 font-heading text-section font-semibold text-text-strong">{titulo}</h2>
      {texto && <p className="m-0 mt-1.5 text-base text-text-muted max-w-[42ch]">{texto}</p>}
      {children && <div className="mt-5 flex flex-wrap gap-2 justify-center">{children}</div>}
    </div>
  );
}

export function ErrorState({ mensagem, onTentar }: { mensagem: string; onTentar?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 bg-danger-bg border border-danger-border rounded-md p-4 anim-in">
      <span className="text-danger mt-0.5">
        <Icon name="alert" size={18} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="m-0 font-medium text-danger">Não foi possível carregar os dados</p>
        <p className="m-0 mt-0.5 text-sm text-text-muted break-words">{mensagem}</p>
      </div>
      {onTentar && (
        <button
          type="button"
          onClick={onTentar}
          className="pressable h-8 px-3 rounded-sm border border-danger-border bg-surface text-danger text-sm font-medium cursor-pointer hover:bg-danger-bg"
        >
          Tentar de novo
        </button>
      )}
    </div>
  );
}

export function Aviso({
  tom = "aviso",
  icon = "alert",
  children,
  acao,
  onFechar,
}: {
  tom?: "aviso" | "info" | "sucesso" | "perigo";
  icon?: IconName;
  children: React.ReactNode;
  acao?: React.ReactNode;
  onFechar?: () => void;
}) {
  const cores = {
    aviso: "bg-warning-bg border-warning-border text-warning",
    info: "bg-subtle border-border text-text-muted",
    sucesso: "bg-success-bg border-success-border text-success",
    perigo: "bg-danger-bg border-danger-border text-danger",
  }[tom];
  return (
    <div className={`flex items-center gap-3 border rounded-md px-3.5 py-2.5 text-sm anim-in ${cores}`}>
      <Icon name={icon} size={16} />
      <div className="flex-1 min-w-0 text-text-body">{children}</div>
      {acao}
      {onFechar && (
        <button
          type="button"
          onClick={onFechar}
          aria-label="Dispensar"
          className="pressable w-7 h-7 inline-flex items-center justify-center rounded-sm border-0 bg-transparent cursor-pointer text-text-faint hover:text-text-strong"
        >
          <Icon name="x" size={14} />
        </button>
      )}
    </div>
  );
}
