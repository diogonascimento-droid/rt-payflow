export function Skeleton({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden className={"skeleton " + className} style={style} />;
}

/** Esqueleto no formato de uma página padrão: cabeçalho, faixa de números e tabela. */
export function PaginaSkeleton({ hero = false, linhas = 6 }: { hero?: boolean; linhas?: number }) {
  return (
    <div role="status" aria-label="Carregando" className="flex flex-col gap-5">
      {hero && <Skeleton className="h-[148px] rounded-md" />}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[84px] rounded-md" />
        ))}
      </div>
      <div className="bg-surface border border-border rounded-md p-4 flex flex-col gap-3">
        {Array.from({ length: linhas }).map((_, i) => (
          <div key={i} className="flex gap-4 items-center">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3.5 flex-1" style={{ maxWidth: `${60 - (i % 3) * 12}%` }} />
            <Skeleton className="h-3.5 w-24 ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}
