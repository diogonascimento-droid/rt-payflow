import type { IconName } from "@/components/ui/Icon";

export const PAGINAS: { href: string; label: string; curto: string; icon: IconName; tecla: string; somenteEditor: boolean }[] = [
  { href: "/", label: "Visão geral", curto: "Visão", icon: "dashboard", tecla: "V", somenteEditor: false },
  { href: "/lancamentos", label: "Lançamentos", curto: "Lançamentos", icon: "list", tecla: "L", somenteEditor: false },
  { href: "/importar-csv", label: "Importar", curto: "Importar", icon: "upload", tecla: "I", somenteEditor: true },
  { href: "/cadastros", label: "Cadastros", curto: "Cadastros", icon: "sliders", tecla: "C", somenteEditor: false },
];

export const paginaAtiva = (href: string, pathname: string) =>
  href === "/" ? pathname === "/" : pathname.startsWith(href);

/** Mantém o período (?de=&ate=) ao trocar de página. */
export function comPeriodo(href: string) {
  if (typeof window === "undefined") return href;
  const q = new URLSearchParams(window.location.search);
  const de = q.get("de");
  const ate = q.get("ate");
  if (!de || !ate) return href;
  const url = new URL(href, window.location.origin);
  url.searchParams.set("de", de);
  url.searchParams.set("ate", ate);
  return url.pathname + url.search;
}
