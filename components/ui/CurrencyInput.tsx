"use client";

import { forwardRef } from "react";
import { BRL } from "@/lib/format";

const TECLAS_PERMITIDAS = ["Tab", "Shift", "Control", "Meta", "Alt", "Enter", "Escape", "ArrowLeft", "ArrowRight"];

/**
 * Campo de valor monetário controlado dígito a dígito (não faz parse do texto
 * já formatado — evita o bug clássico de digitar sobre um valor mascarado).
 */
export const CurrencyInput = forwardRef<
  HTMLInputElement,
  {
    centavos: number;
    onChange: (centavos: number) => void;
    className?: string;
    autoFocus?: boolean;
    mostrarPrefixo?: boolean;
    placeholder?: string;
    id?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
    "aria-label"?: string;
    onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
    onBlur?: () => void;
    "data-autofocus"?: boolean;
  }
>(function CurrencyInput(
  { centavos, onChange, className, autoFocus, mostrarPrefixo = true, placeholder, onKeyDown, ...rest },
  ref
) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || TECLAS_PERMITIDAS.includes(e.key)) return;
    e.preventDefault();
    if (e.key >= "0" && e.key <= "9") {
      const novo = centavos * 10 + Number(e.key);
      if (novo <= 999999999) onChange(novo);
    } else if (e.key === "Backspace") {
      onChange(Math.floor(centavos / 10));
    } else if (e.key === "Delete") {
      onChange(0);
    }
  };

  // Celular: teclados virtuais nem sempre mandam keydown com a tecla certa.
  const handleInput = (e: React.FormEvent<HTMLInputElement>) => {
    const digitos = e.currentTarget.value.replace(/\D/g, "").slice(0, 9);
    onChange(Number(digitos || 0));
  };

  const valorFormatado = mostrarPrefixo
    ? BRL(centavos / 100)
    : (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <input
      ref={ref}
      value={centavos === 0 && placeholder !== undefined ? "" : valorFormatado}
      onChange={handleInput}
      onKeyDown={handleKeyDown}
      inputMode="numeric"
      autoComplete="off"
      autoFocus={autoFocus}
      placeholder={placeholder}
      className={"tabular " + (className ?? "")}
      {...rest}
    />
  );
});
