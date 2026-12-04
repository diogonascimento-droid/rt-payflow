"use client";

import Link from "next/link";
import { forwardRef } from "react";
import { Icon, IconName } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "dark";
export type ButtonSize = "sm" | "md";

const BASE =
  "pressable inline-flex items-center justify-center gap-2 font-medium rounded-sm border cursor-pointer select-none whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 no-underline";

const VARIANTES: Record<ButtonVariant, string> = {
  primary: "bg-lima-ui text-ink border-lima-ui hover:bg-lima-marca hover:border-lima-marca",
  secondary: "bg-surface text-text-strong border-input hover:border-ink hover:bg-subtle",
  ghost: "bg-transparent text-text-muted border-transparent hover:bg-subtle hover:text-text-strong",
  danger: "bg-surface text-danger border-danger-border hover:bg-danger-bg hover:border-danger",
  dark: "bg-ink text-text-on-dark border-ink hover:bg-ink-2",
};

const TAMANHOS: Record<ButtonSize, string> = {
  sm: "h-8 pointer-coarse:h-11 px-3 text-sm",
  md: "h-10 px-4 text-base",
};

export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", extra = "") {
  return `${BASE} ${VARIANTES[variant]} ${TAMANHOS[size]} ${extra}`;
}

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
  carregando?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = "secondary", size = "md", icon, iconRight, carregando, className = "", children, disabled, type = "button", ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={buttonClass(variant, size, className)}
      {...rest}
    >
      {carregando ? <span className="spinner" aria-hidden /> : icon ? <Icon name={icon} size={size === "sm" ? 14 : 16} /> : null}
      {children}
      {iconRight && !carregando && <Icon name={iconRight} size={size === "sm" ? 14 : 16} />}
    </button>
  );
});

export function LinkButton({
  href,
  variant = "secondary",
  size = "md",
  icon,
  iconRight,
  className = "",
  children,
  ...rest
}: {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
  className?: string;
  children: React.ReactNode;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {icon && <Icon name={icon} size={size === "sm" ? 14 : 16} />}
      {children}
      {iconRight && <Icon name={iconRight} size={size === "sm" ? 14 : 16} />}
    </Link>
  );
}

/** Botão só com ícone: o rótulo é obrigatório (vira aria-label e dica). */
export const IconButton = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; size?: ButtonSize; tom?: "claro" | "escuro" | "perigo" }
>(function IconButton({ icon, label, size = "md", tom = "claro", className = "", type = "button", ...rest }, ref) {
  const cores =
    tom === "escuro"
      ? "text-text-on-dark-muted hover:text-text-on-dark hover:bg-ink-3"
      : tom === "perigo"
      ? "text-text-faint hover:text-danger hover:bg-danger-bg"
      : "text-text-faint hover:text-text-strong hover:bg-subtle";
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={`pressable inline-flex items-center justify-center rounded-sm border-0 bg-transparent cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        size === "sm" ? "w-7 h-7 pointer-coarse:w-11 pointer-coarse:h-11" : "w-9 h-9 pointer-coarse:w-11 pointer-coarse:h-11"
      } ${cores} ${className}`}
      {...rest}
    >
      <Icon name={icon} size={size === "sm" ? 14 : 16} />
    </button>
  );
});
