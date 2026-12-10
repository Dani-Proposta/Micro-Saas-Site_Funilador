import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { authClient } from "../lib/auth-client";
import { apiFetch } from "../lib/api-fetch";
import { alterarIdioma, idiomaInicial } from "../i18n";
import type { Idioma } from "../i18n";
import { ContextoIdioma } from "../i18n/contextoIdioma";

function valido(valor: unknown): valor is Idioma {
    return valor === "pt-BR" || valor === "en";
}

// Reinicia somente quando muda a sessão ou se entra numa rota pública.
export function ProvedorIdioma({children}: {children: ReactNode}) {
    const {data: sessao} = authClient.useSession();
    const {pathname} = useLocation();
    const rota = pathname.toLowerCase().replace(/\/+$/, "");
    const convite = rota.startsWith("/convite/");
    const publica = rota === "/login" || rota === "/redefinir" || convite;
    const id = !publica ? sessao?.user.id ?? null : null;
    return <IdiomaDaSessao key={id ? `conta:${id}:${sessao?.session.id}` : "publico"} id={id} publica={publica} convite={convite}>{children}</IdiomaDaSessao>;
}

function IdiomaDaSessao({id, publica, convite, children}: {id: string | null; publica: boolean; convite: boolean; children: ReactNode}) {
    const [estado, setEstado] = useState<"carregando" | "pronto" | "salvando" | "erro">("carregando");
    const escrita = useRef<AbortController | null>(null);
    useEffect(() => {
        if (!id) {
            if (publica && !convite) void alterarIdioma(idiomaInicial(), false);
            return;
        }
        const controller = new AbortController();
        void (async () => {
            try {
                const resposta = await apiFetch("/api/conta/idioma", {cache: "no-store", signal: controller.signal});
                if (!resposta.ok) throw new Error();
                const dados = await resposta.json();
                if (!valido(dados.idioma) || dados.usuarioId !== id) throw new Error();
                if (controller.signal.aborted) return;
                await alterarIdioma(dados.idioma, false);
                if (!controller.signal.aborted) setEstado("pronto");
            } catch {
                if (!controller.signal.aborted) setEstado("erro");
            }
        })();
        return () => {controller.abort(); escrita.current?.abort(); escrita.current = null;};
    }, [id, publica, convite]);

    async function selecionar(idioma: Idioma) {
        if (publica) {await alterarIdioma(idioma); return;}
        if (!id || escrita.current || estado === "carregando") return;
        const controller = new AbortController();
        escrita.current = controller;
        setEstado("salvando");
        try {
            const resposta = await apiFetch("/api/conta/idioma", {
                method: "PATCH", headers: {"Content-Type": "application/json"},
                body: JSON.stringify({idioma, usuarioId: id}), signal: controller.signal,
            });
            if (!resposta.ok) throw new Error();
            const dados = await resposta.json();
            if (dados.usuarioId !== id || dados.idioma !== idioma) throw new Error();
            if (controller.signal.aborted) return;
            await alterarIdioma(idioma, false);
            if (!controller.signal.aborted) setEstado("pronto");
        } catch {
            if (!controller.signal.aborted) setEstado("erro");
        } finally {
            if (escrita.current === controller) escrita.current = null;
        }
    }
    return <ContextoIdioma.Provider value={{
        ocupado: !publica && (!id || estado === "carregando" || estado === "salvando"),
        erro: !publica && estado === "erro",
        selecionar,
    }}>{children}</ContextoIdioma.Provider>;
}
