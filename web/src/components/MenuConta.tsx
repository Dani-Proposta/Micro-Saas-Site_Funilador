import { PreferenciaMoedaCliente } from "./PreferenciaMoedaCliente";
import { SeletorIdioma } from "./SeletorIdioma";
import { traduzirErroPainel } from "../i18n/errosPainel";
import { useTranslation } from "react-i18next";
import { useInterface, regiaoInterface } from "../i18n/interface";
import { apiFetch } from "../lib/api-fetch";
import { toast } from "../lib/toasts";
import { ActionIcon, Alert, Button, Divider, Drawer, Group, Menu, Modal, PasswordInput, Stack, Text, TextInput, useComputedColorScheme } from "@mantine/core";
import { useEffect, useState, useRef } from "react";
import type { SubmitEvent } from "react";
import { useExpressivo, useAparencia, useMovimentoReduzido } from "../lib/contextoAparencia";
import { normalizarAparencia } from "../lib/aparencia";
import type { Aparencia } from "../lib/aparencia";
import { EditorAparencia } from "./EditorAparencia";
import { PreferenciasPush } from "./PreferenciasPush";
import { useLocation } from "react-router";
import { authClient } from "../lib/auth-client";
import classes from "../styles/Estrutura.module.css";
import { IconLayoutDashboard, IconUsers, IconClipboardList, IconFolder, IconWallet, IconMail, IconMessageCircle, IconUserCircle, IconPalette, IconSettings, IconLogout, IconLanguage } from "@tabler/icons-react";
import { usePreferenciasExpressivo } from "../lib/expressivo";
import { useExpressivoMobile } from "../lib/contextoAparencia";
import { useRelogio } from "../hooks/useRelogio";

const caminhos = {
    marca: "M4 6h16M4 12h11M4 18h6 M18 12v6m-3-3h6",
    painel: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    clientes: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20 21v-2a4 4 0 0 0-3-3.87",
    solicitacoes: "M8 4H5v17h14V4h-3 M9 3h6v4H9z M8 12h8 M8 16h6",
    projetos: "M3 6h7l2 2h9v12H3z",
    financeiro: "M3 6h18v13H3z M16 11h5v4h-5z M3 6l13-3v3",
    convites: "M3 5h18v14H3z M3 6l9 7 9-7",
    mensagens: "M21 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 15-4z",
    conta: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a8 8 0 0 1 16 0v2",
    tema: "M20 15a8 8 0 0 1-11-11 8 8 0 1 0 11 11z",
    configuracoes: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2",
    sair: "M10 4H4v16h6 M14 8l4 4-4 4 M8 12h12",
} as const;

const iconesModernos = {painel:IconLayoutDashboard, clientes:IconUsers, solicitacoes:IconClipboardList, projetos:IconFolder, financeiro:IconWallet, convites:IconMail, mensagens:IconMessageCircle, conta:IconUserCircle, tema:IconPalette, configuracoes:IconSettings, sair:IconLogout};
export function IconePainel({nome, tamanho = 18}: {nome: keyof typeof caminhos; tamanho?: number}) {
    const {aparencia} = useAparencia();
    const expressivo = useExpressivo();

    if ((aparencia.estilo === "moderno" || expressivo) && nome !== "marca") {
        const Icone = iconesModernos[nome];
        return <Icone size={tamanho} stroke={1.75} aria-hidden="true" style={{flexShrink:0}}/>;
    }
    return <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{flexShrink:0}}><path d={caminhos[nome]}/></svg>;
}

export function MarcaPainel({lado}: {lado: "admin" | "cliente"}) {
    const {t} = useTranslation("shell");
    const {aparencia} = useAparencia();
    const tema = useComputedColorScheme("light", {getInitialValueInEffect: true});
    const simbolo = aparencia.estilo === "minimalista"
        ? `/brand/funilador-mono-${tema === "dark" ? "claro" : "escuro"}.svg`
        : "/brand/funilador-emblema.svg";
    return <Group gap={9} wrap="nowrap" className={classes.brand}>
        <span className={classes.brandMarkMobile}><img src={aparencia.estilo === "minimalista" ? simbolo : "/brand/funilador-favicon.svg"} width={30} height={30} alt="" aria-hidden="true"/></span>
        <span className={classes.brandMarkDesktop}><img src={simbolo} width={40} height={40} alt="" aria-hidden="true"/></span>
        <div className={classes.brandText}><Text fw={750} size="md" truncate>Funilador</Text><Text size="xs" c="dimmed" truncate>{lado === "admin" ? t("adminArea") : t("clientPortal")}</Text></div>
    </Group>;
}

type DadosConta = Omit<Aparencia,"tema"> & {
    nome: string;
    email: string;
    admin: boolean;
    tema: Aparencia["tema"] | null;
    proximaAlteracaoNome: string | null;
    criadaEm?: string | null;
};

async function consultarConta(caminho = "", corpo?: object, signal?: AbortSignal): Promise<DadosConta> {
    const resposta = await apiFetch(`/api/conta${caminho}`, {
        method: corpo ? "PATCH" : "GET",
        ...(corpo ? {headers: {"Content-Type":"application/json"}, body: JSON.stringify(corpo)} : {}),
        signal,
        cache: "no-store",
    });
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.erro ?? "Não foi possível acessar a conta");
    return dados;
}

function SenhaConta({voltar}: {voltar: () => void}) {
    const {t} = useTranslation("shell");
    const [atual, setAtual] = useState("");
    const [nova, setNova] = useState("");
    const [confirmacao, setConfirmacao] = useState("");
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");
    const [sucesso, setSucesso] = useState(false);

    async function salvar(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        setErro("");
        if (nova.length < 8 || nova.length > 128) {setErro("A nova senha deve possuir de 8 a 128 caracteres."); return;}
        if (nova !== confirmacao) {setErro("As senhas não coincidem."); return;}
        if (atual === nova) {setErro("A nova senha deve ser diferente da senha atual."); return;}
        setEnviando(true);
        try {
            const resposta = await apiFetch("/api/conta/senha", {method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({atual,nova}),cache:"no-store"});
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.erro ?? "Não foi possível alterar a senha.");
            setAtual(""); setNova(""); setConfirmacao(""); setSucesso(true);
        } catch (erroRecebido) {
            setErro(erroRecebido instanceof Error ? erroRecebido.message : "Não foi possível alterar a senha.");
        } finally {setEnviando(false);}
    }

    if (sucesso) return <Stack gap="sm">
        <Alert color="green">{t("passwordChanged")}</Alert>
        <Button variant="default" onClick={voltar}>{t("back")}</Button>
    </Stack>;

    return <form onSubmit={salvar}>
        <Stack gap="sm">
            <PasswordInput label={t("currentPassword")} autoComplete="current-password" required maxLength={128} value={atual} onChange={e => setAtual(e.currentTarget.value)}/>
            <PasswordInput label={t("newPassword")} autoComplete="new-password" description={t("passwordLength")} required maxLength={128} value={nova} onChange={e => setNova(e.currentTarget.value)}/>
            <PasswordInput label={t("confirmPassword")} autoComplete="new-password" required maxLength={128} value={confirmacao} onChange={e => setConfirmacao(e.currentTarget.value)}/>
            <Text size="xs" c="dimmed">{t("passwordSessionNote")}</Text>
            {erro && <Alert color="red">{traduzirErroPainel(erro, t)}</Alert>}
            <Button type="submit" loading={enviando}>{t("changePassword")}</Button>
            <Button variant="default" disabled={enviando} onClick={voltar}>{t("back")}</Button>
        </Stack>
    </form>;
}

export function MenuConta({nome, sair, saindo = false, aoAbrir, aoAlterarNome}: {nome?: string | null; email?: string | null; sair: () => void; saindo?: boolean; aoAbrir?: () => void; aoAlterarNome?: (nome: string) => void}) {
    const {t, i18n} = useTranslation("shell");
    const ui = useInterface();
    const {aparencia, aplicar} = useAparencia();
    const agora = useRelogio();
    const {pathname, key: chaveRota} = useLocation();
    const {data: sessao} = authClient.useSession();
    const usuarioId = sessao?.user.id;
    const emMensagens = /^\/(?:portal\/)?mensagens\/?$/.test(pathname);
    const minimalista = aparencia.estilo === "minimalista";
    const expressivoMobile = useExpressivoMobile();
    const {valor:preferenciasExpressivas}=usePreferenciasExpressivo();
    const lateral=expressivoMobile && preferenciasExpressivas.navMobile === "staggered";
    const moderno = aparencia.estilo === "moderno" || expressivoMobile;
    const reduzirMovimento = useMovimentoReduzido();
    const [aberta, setAberta] = useState(false);
    const [secao, setSecao] = useState<"menu" | "dados" | "preferencias" | "configuracoes" | "senha" | "idioma">("menu");
    const [conta, setConta] = useState<DadosConta | null>(null);
    const [nomeEditado, setNomeEditado] = useState("");
    const [carregando, setCarregando] = useState(false);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState("");
    const consulta = useRef<AbortController | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        consulta.current = controller;
        void consultarConta("", undefined, controller.signal).then(dados => {
            if (!controller.signal.aborted) {
                setConta(dados);
            }
        }).catch(() => {});
        return () => controller.abort();
    }, []);

    async function carregar() {
        consulta.current?.abort();
        const controller = new AbortController();
        consulta.current = controller;
        setCarregando(true);
        setConta(null);
        setErro("");
        try {
            const dados = await consultarConta("", undefined, controller.signal);
            if (controller.signal.aborted) return;
            setConta(dados);
            setNomeEditado(dados.nome);
        } catch (erroRecebido) {
            if (!controller.signal.aborted) setErro(erroRecebido instanceof Error ? erroRecebido.message : "Não foi possível carregar a conta");
        } finally {if (!controller.signal.aborted) setCarregando(false);}
    }

    function abrir(destino: typeof secao) {
        aoAbrir?.();
        setSecao(destino); setAberta(true);
        void carregar();
    }

    function fechar() {
        if (salvando) return;
        consulta.current?.abort();
        setAberta(false); setCarregando(false); setErro("");
    }

    function mudarSecao(destino: typeof secao) {
        setSecao(destino); setErro("");
        if (destino === "dados") setNomeEditado(conta?.nome ?? "");
    }

    async function salvarNome(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        setSalvando(true); setErro("");
        try {
            const dados = await consultarConta("/nome", {nome: nomeEditado});
            setConta(dados); setNomeEditado(dados.nome);
            aoAlterarNome?.(dados.nome);
            toast.mostrar("sucesso", {titulo:t("nameUpdated"), mensagem:t("nameSaved")});
        } catch (erroRecebido) {
            setErro(erroRecebido instanceof Error ? erroRecebido.message : "Não foi possível salvar o nome");
        } finally {setSalvando(false);}
    }

    async function salvarAparencia(valor: Aparencia) {
        setSalvando(true); setErro("");
        try {
            const dados = await consultarConta("/preferencias", valor);
            setConta(dados); aplicar(normalizarAparencia({...dados,tema:dados.tema ?? undefined}));
            toast.mostrar("sucesso", {titulo:t("preferencesSaved"), mensagem:t("appearanceUpdated")});
        } catch (erroRecebido) {
            setErro(erroRecebido instanceof Error ? erroRecebido.message : "Não foi possível salvar as preferências");
        } finally {setSalvando(false);}
    }

    const bloqueado = !!conta?.proximaAlteracaoNome && new Date(conta.proximaAlteracaoNome).getTime() > agora;
    const titulos = {menu:t("accountMenu"), dados:t("myAccount"), preferencias:t("preferences"), configuracoes:t("settings"), senha:t("changePassword"), idioma:t("language")};

    return <>
        {usuarioId && !aberta && <PreferenciasPush key={usuarioId} usuarioId={usuarioId} convite emMensagens={emMensagens} chaveRota={chaveRota}/>}
        <Menu shadow="md" width={232} position="bottom-end" withinPortal transitionProps={{transition:minimalista ? "fade" : "pop-top-right", duration:reduzirMovimento ? 0 : minimalista ? 120 : moderno ? 240 : 180}}>
            <Menu.Target><ActionIcon visibleFrom="sm" className={classes.account} variant="default" size="lg" radius="xl" aria-label={t("accountMenu")} title={t("accountMenu")}><IconePainel nome="conta"/></ActionIcon></Menu.Target>
            <Menu.Dropdown className={`${classes.accountDropdown} ex-conta-ramificada`}>
                <Menu.Label>{conta?.nome || nome || t("myAccount")}</Menu.Label>
                <Menu.Item leftSection={<IconePainel nome="conta"/>} onClick={() => abrir("dados")}>{t("myAccount")}</Menu.Item>
                <Menu.Divider/>
                <Menu.Item leftSection={<IconePainel nome="tema"/>} onClick={() => abrir("preferencias")}>{t("preferences")}</Menu.Item>
                <Menu.Item leftSection={<IconePainel nome="configuracoes"/>} onClick={() => abrir("configuracoes")}>{t("settings")}</Menu.Item>
                <Menu.Item leftSection={<IconLanguage size={18} stroke={1.75} aria-hidden="true"/>} onClick={() => abrir("idioma")}>{t("language")}</Menu.Item>
                <Menu.Divider/>
                <Menu.Item leftSection={<IconePainel nome="sair"/>} color="red" disabled={saindo} onClick={sair}>{t("signOut")}</Menu.Item>
            </Menu.Dropdown>
        </Menu>
        <ActionIcon hiddenFrom="sm" className={classes.account} variant="default" size="lg" radius="xl" aria-label={t("accountMenu")} aria-haspopup="dialog" aria-expanded={aberta} onClick={() => abrir("menu")}><IconePainel nome="conta"/></ActionIcon>
        <Drawer closeButtonProps={{"aria-label":t("close")}} opened={aberta && lateral && secao === "menu"} onClose={fechar} position="right" size="min(340px, 94vw)" title={t("accountMenu")} classNames={{content:"ex-mobile-drawer",body:"ex-mobile-drawer-body"}} transitionProps={{transition:"slide-left",duration:reduzirMovimento?0:340}}><Stack gap="sm" className="funilador-conta-acoes"><Text fw={700}>{conta?.nome || nome || t("myAccount")}</Text><Button fullWidth leftSection={<IconePainel nome="conta"/>} onClick={()=>mudarSecao("dados")}>{t("myAccount")}</Button><Button fullWidth variant="light" leftSection={<IconePainel nome="tema"/>} onClick={()=>mudarSecao("preferencias")}>{t("preferences")}</Button><Button fullWidth variant="light" leftSection={<IconePainel nome="configuracoes"/>} onClick={()=>mudarSecao("configuracoes")}>{t("settings")}</Button><Button fullWidth variant="light" leftSection={<IconLanguage size={18} stroke={1.75} aria-hidden="true"/>} onClick={() => mudarSecao("idioma")}>{t("language")}</Button><Button fullWidth color="red" variant="light" leftSection={<IconePainel nome="sair"/>} disabled={saindo} onClick={()=>{fechar();sair();}}>{t("signOut")}</Button></Stack></Drawer>
        <Modal closeButtonProps={{"aria-label":t("close")}} opened={aberta && !(lateral && secao === "menu")} onClose={fechar} title={titulos[secao]} centered size={secao === "preferencias" ? "lg" : "sm"} classNames={{content:`${classes.accountDialog}${moderno && secao === "menu" ? " funilador-conta-menu-mobile" : ""}${secao === "dados" ? " ex-perfil-conta" : ""}`, body:classes.accountBody}} transitionProps={{transition:"fade", duration:reduzirMovimento ? 0 : 180}} closeOnClickOutside={!salvando && secao !== "senha"} closeOnEscape={!salvando && secao !== "senha"} withCloseButton={!salvando && secao !== "senha"}>
            {secao === "menu" ? <Stack gap="xs" className="funilador-conta-acoes">
                <Text size="sm" fw={600} style={{overflowWrap:"anywhere"}}>{conta?.nome || nome || t("myAccount")}</Text>
                <Button fullWidth variant="subtle" justify="flex-start" leftSection={<IconePainel nome="conta"/>} onClick={() => mudarSecao("dados")}>{t("myAccount")}</Button>
                <Button fullWidth variant="subtle" justify="flex-start" leftSection={<IconePainel nome="tema"/>} onClick={() => mudarSecao("preferencias")}>{t("preferences")}</Button>
                <Button fullWidth variant="subtle" justify="flex-start" leftSection={<IconePainel nome="configuracoes"/>} onClick={() => mudarSecao("configuracoes")}>{t("settings")}</Button><Button fullWidth variant="subtle" justify="flex-start" leftSection={<IconLanguage size={18} stroke={1.75} aria-hidden="true"/>} onClick={() => mudarSecao("idioma")}>{t("language")}</Button>
                <Button fullWidth variant="subtle" justify="flex-start" color="red" leftSection={<IconePainel nome="sair"/>} disabled={saindo} onClick={() => {fechar(); sair();}}>{t("signOut")}</Button>
            </Stack> : secao === "idioma" ? <Stack gap="sm"><SeletorIdioma/><Text size="xs" c="dimmed">{t("localLanguage")}</Text><Button variant="subtle" onClick={() => mudarSecao("menu")}>{t("back")}</Button></Stack> : secao === "senha" ? <SenhaConta voltar={() => mudarSecao("dados")}/> : <Stack gap="sm">
                {secao !== "configuracoes" && carregando && <Text size="sm" c="dimmed">{t("loadingAccount")}</Text>}
                {secao !== "configuracoes" && erro && <Alert color="red">{traduzirErroPainel(erro, t)}</Alert>}
                {!carregando && conta && secao === "dados" && <>
                    <Text fw={700} size="sm">{ui("Dados cadastrais")}</Text>
                    <form onSubmit={salvarNome}>
                        <Stack gap="xs">
                            <TextInput label={t("name")} required maxLength={150} value={nomeEditado} disabled={bloqueado || salvando} onChange={e => setNomeEditado(e.currentTarget.value)} description={bloqueado && conta.proximaAlteracaoNome ? t("availableAt", {date: new Date(conta.proximaAlteracaoNome).toLocaleString(regiaoInterface())}) : !conta.admin ? t("nameInterval") : undefined}/>
                            <Button type="submit" loading={salvando} disabled={bloqueado || !nomeEditado.trim() || nomeEditado.trim() === conta.nome}>{t("saveName")}</Button>
                        </Stack>
                    </form>
                    <TextInput label={t("accessEmail")} value={conta.email} readOnly description={t("emailNote")}/>
                    <TextInput label={ui("Data de cadastro")} readOnly value={conta.criadaEm && Number.isFinite(Date.parse(conta.criadaEm)) ? new Intl.DateTimeFormat(i18n.resolvedLanguage === "en" ? "en-US" : "pt-BR", {dateStyle:"medium"}).format(new Date(conta.criadaEm)) : ui("Não definido")}/>
                    <Divider label={ui("Segurança da conta")}/>
                    <Button variant="default" disabled={salvando} onClick={() => mudarSecao("senha")}>{t("changePassword")}</Button>
                    {!conta.admin && usuarioId && <><Divider label={ui("Preferências da conta")}/><PreferenciaMoedaCliente key={usuarioId}/></>}
                </>}
                {!carregando && conta && secao === "preferencias" && <>
                    <EditorAparencia inicial={normalizarAparencia({...conta,tema:conta.tema ?? undefined})} salvando={salvando} salvar={v=>void salvarAparencia(v)}/>
                </>}
                {secao === "configuracoes" && usuarioId && <PreferenciasPush key={usuarioId} usuarioId={usuarioId}/>}
                {secao !== "configuracoes" && !carregando && !conta && <Button variant="default" onClick={() => void carregar()}>{t("tryAgain")}</Button>}
                <Button variant="subtle" disabled={salvando} onClick={() => mudarSecao("menu")}>{t("back")}</Button>
            </Stack>}
        </Modal>
    </>;
}
