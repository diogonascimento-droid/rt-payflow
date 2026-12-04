"use client";

import { Suspense, useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { Icon } from "@/components/ui/Icon";

function LoginContent() {
  const searchParams = useSearchParams();
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(
    searchParams.get("erro") === "dominio"
      ? "Não foi possível entrar com essa conta. Confirme se ela pertence ao domínio rtpublicity.com.br e tente de novo."
      : null
  );

  async function entrar() {
    if (carregando) return;
    setCarregando(true);
    setErro(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { hd: "rtpublicity.com.br", prompt: "select_account" },
      },
    });
    if (error) {
      setErro(error.message);
      setCarregando(false);
    }
  }

  return (
    <main className="motion-expressivo surface-dark min-h-screen bg-ink flex items-center justify-center p-6">
      <div className="w-full max-w-[380px] flex flex-col items-center gap-8">
        <Image src="/rt-payflow-logo-lima.png" alt="RT PayFlow" width={191} height={30} priority className="anim-reveal" />

        <div
          className="anim-in w-full bg-ink-2 border border-ink-line rounded-md px-7 py-8 flex flex-col items-center gap-5 shadow-overlay"
          style={{ ["--d" as string]: "320ms" }}
        >
          <div className="text-center">
            <h1 className="m-0 font-heading text-page font-semibold text-text-on-dark">Entrar no RT PayFlow</h1>
            <p className="m-0 mt-1.5 text-sm text-text-on-dark-muted">Acesso restrito à equipe de performance da RT Publicity</p>
          </div>

          {erro && (
            <div role="alert" className="w-full flex gap-2.5 items-start bg-danger-bg border border-danger-border rounded-sm px-3 py-2.5 text-sm text-danger anim-shake">
              <Icon name="alert" size={16} className="mt-0.5" />
              <span>{erro}</span>
            </div>
          )}

          <button
            type="button"
            onClick={entrar}
            disabled={carregando}
            aria-busy={carregando || undefined}
            className="pressable w-full h-12 flex items-center justify-center gap-2.5 rounded-sm border border-border bg-surface text-text-body text-base font-medium cursor-pointer disabled:cursor-default hover:bg-subtle"
          >
            {carregando ? (
              <>
                <span className="spinner" aria-hidden />
                <span>Entrando…</span>
              </>
            ) : (
              <>
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden className="shrink-0">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 8 3l6-6C34.6 5.1 29.6 3 24 3 12.4 3 3 12.4 3 24s9.4 21 21 21 21-9.4 21-21c0-1.4-.1-2.4-.4-3.5z" />
                  <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.9 18.9 13 24 13c3.1 0 5.8 1.1 8 3l6-6C34.6 5.1 29.6 3 24 3 15.9 3 8.9 7.6 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 45c5.5 0 10.5-2.1 14.3-5.5l-6.6-5.6C29.6 35.7 26.9 37 24 37c-5.2 0-9.6-3.1-11.3-7.5l-6.6 5.1C8.8 40.3 15.8 45 24 45z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-1 2.9-3 5.3-5.6 6.9l6.6 5.6C39.9 37.6 43 31.6 43 24c0-1.4-.1-2.4-.4-3.5z" />
                </svg>
                <span>Entrar com Google</span>
              </>
            )}
          </button>

          <p className="m-0 text-label text-text-on-dark-muted text-center">Só contas @rtpublicity.com.br — sem acesso de cliente ou contador externo.</p>
        </div>

        <p className="m-0 text-cap text-text-on-dark-muted anim-in" style={{ ["--d" as string]: "480ms" }}>
          RT Publicity · uso interno
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
