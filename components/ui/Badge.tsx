export type BadgeTom = "neutro" | "sucesso" | "aviso" | "perigo" | "lima" | "escuro";

const TONS: Record<BadgeTom, string> = {
  neutro: "bg-subtle text-text-muted border-border",
  sucesso: "bg-success-bg text-success border-success-border",
  aviso: "bg-warning-bg text-warning border-warning-border",
  perigo: "bg-danger-bg text-danger border-danger-border",
  lima: "bg-lima-soft text-lima-text border-warning-border",
  escuro: "bg-ink text-text-on-dark border-ink",
};

export function Badge({ tom = "neutro", children, className = "" }: { tom?: BadgeTom; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 h-5 px-2 rounded-pill border text-cap font-medium whitespace-nowrap ${TONS[tom]} ${className}`}
    >
      {children}
    </span>
  );
}

const COR_PLATAFORMA: Record<string, string> = {
  meta: "bg-plat-meta",
  google: "bg-plat-google",
  tiktok: "bg-plat-tiktok",
  linkedin: "bg-plat-linkedin",
};

export function corPlataforma(nome: string) {
  return COR_PLATAFORMA[nome.trim().toLowerCase().split(" ")[0]] ?? "bg-text-faint";
}

export function PlataformaDot({ nome, className = "" }: { nome: string; className?: string }) {
  return <span aria-hidden className={`inline-block w-2 h-2 rounded-pill shrink-0 ${corPlataforma(nome)} ${className}`} />;
}

export function OrigemBadge({ origem }: { origem: "manual" | "csv" }) {
  return origem === "csv" ? <Badge tom="lima">CSV</Badge> : <Badge>Manual</Badge>;
}
