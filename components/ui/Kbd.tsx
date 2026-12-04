export function Kbd({ children, escuro = false }: { children: React.ReactNode; escuro?: boolean }) {
  return (
    <kbd
      className={
        "inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-xs font-mono text-cap border " +
        (escuro ? "bg-ink-3 border-ink-line text-text-on-dark-muted" : "bg-subtle border-border text-text-muted")
      }
    >
      {children}
    </kbd>
  );
}
