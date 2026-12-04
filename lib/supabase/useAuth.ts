"use client";

import { useStore } from "@/lib/store";

/** Login e papel (editor ou leitor). Carrega uma vez no StoreProvider. */
export function useAuth() {
  const s = useStore();
  return { user: s.user, isEditor: s.isEditor, carregando: s.authCarregando, sair: s.sair };
}
