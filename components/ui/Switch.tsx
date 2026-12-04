"use client";

export function Switch({
  ligado,
  onChange,
  label,
  disabled,
}: {
  ligado: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!ligado)}
      className={
        "switch relative inline-flex items-center w-[34px] h-5 shrink-0 rounded-pill border-0 p-0.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed " +
        (ligado ? "bg-success" : "bg-input")
      }
    >
      <span className="block w-4 h-4 rounded-pill bg-surface shadow-[0_1px_2px_rgba(16,18,16,0.3)]" />
    </button>
  );
}
