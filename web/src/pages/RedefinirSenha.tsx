import { useTranslation } from "react-i18next";
import { SeletorIdioma } from "../components/SeletorIdioma";
import { traduzirErroAcesso } from "../i18n/errosAcesso";
import { apiFetch } from "../lib/api-fetch";
import { MolduraAcesso } from "../components/MolduraAcesso";
import { useState } from "react";
import type { SubmitEvent } from "react";
import { Alert, Button, Paper, PasswordInput, Stack, Text, TextInput, Title } from "@mantine/core";
import { useNavigate } from "react-router";
import { authClient } from "../lib/auth-client";

export function RedefinirSenha({provisoria = false}: {provisoria?: boolean}) {
    const {t, i18n} = useTranslation("auth");
    const navigate = useNavigate();
    const [token, setToken] = useState(()=>provisoria ? "" : window.location.hash.slice(1));
    const [nova, setNova] = useState("");
    const [confirmar, setConfirmar] = useState("");
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");
    const [feito, setFeito] = useState(false);

    async function salvar(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (enviando) return;
        setErro("");
        if (nova.length < 8 || nova.length > 128) {setErro("A nova senha deve possuir de 8 a 128 caracteres."); return;}
        if (nova !== confirmar) {setErro("As senhas não coincidem."); return;}
        setEnviando(true);
        try {
            const resposta = await apiFetch(provisoria ? "/api/conta/senha" : "/api/recuperacao", {method:provisoria ? "PATCH" : "POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(provisoria ? {provisoria:true,nova} : {token:token.trim(),senha:nova}),cache:"no-store"});
            const info = await resposta.json();
            if (!resposta.ok) throw new Error(info.erro ?? "Não foi possível redefinir a senha");
            setToken(""); setNova(""); setConfirmar(""); setFeito(true);
            if (!provisoria) window.history.replaceState(window.history.state,"",window.location.pathname);
        } catch (e) {setErro(e instanceof Error ? e.message : "Falha ao redefinir a senha");}
        finally {setEnviando(false);}
    }
    async function voltar() {
        try {await authClient.signOut();} catch { /* a sessão já pode estar encerrada */ }
        //recarregar para descartar a sessão antiga no cliente
        window.location.replace("/login");
    }
    const formulario = <Paper withBorder p="lg" radius="md" maw={440} mx="auto" mt="xl" style={{maxWidth:"calc(100% - 24px)"}}>
        <SeletorIdioma/>
        {feito ? <Stack gap="sm"><Title order={2}>{t("reset.success")}</Title><Alert color="green">{t("reset.signInAgain")}</Alert><Button onClick={()=>void voltar()}>{t("reset.goLogin")}</Button></Stack> : <form onSubmit={salvar}><Stack gap="sm">
            <Title order={2}>{provisoria ? t("reset.choose") : t("reset.title")}</Title>
            <Text size="sm" c="dimmed">{provisoria ? t("reset.temporaryHelp") : t("reset.codeHelp")}</Text>
            {!provisoria && <TextInput label={t("reset.code")} required maxLength={43} autoComplete="off" value={token} onChange={e=>setToken(e.currentTarget.value)}/>}
            <PasswordInput label={t("reset.newPassword")} required autoComplete="new-password" maxLength={128} value={nova} onChange={e=>setNova(e.currentTarget.value)}/>
            <PasswordInput label={t("reset.confirm")} required autoComplete="new-password" maxLength={128} value={confirmar} onChange={e=>setConfirmar(e.currentTarget.value)}/>
            {erro && <Alert color="red">{erro === "A nova senha deve possuir de 8 a 128 caracteres." ? t("reset.length") : erro === "As senhas não coincidem." ? t("reset.mismatch") : traduzirErroAcesso(erro, i18n.resolvedLanguage ?? "pt-BR")}</Alert>}
            <Button type="submit" loading={enviando}>{t("reset.title")}</Button>
            <Button variant="subtle" disabled={enviando} onClick={()=>provisoria ? void voltar() : navigate("/login", {replace:true})}>{provisoria ? t("reset.signOut") : t("reset.back")}</Button>
        </Stack></form>}
    </Paper>;
    return provisoria ? formulario : <MolduraAcesso etapa="recuperacao">{formulario}</MolduraAcesso>;
}
