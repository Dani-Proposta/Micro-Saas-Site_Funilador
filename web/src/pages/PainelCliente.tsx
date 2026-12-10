import { EscolhaMoedaInicial } from "../components/EscolhaMoedaInicial";
import { traduzirErroPainel } from "../i18n/errosPainel";
import { useTranslation } from "react-i18next";
import { AssinaturaAteliezinho } from "../components/AssinaturaAteliezinho";
import { apiFetch } from "../lib/api-fetch";
import { NavegacaoExpressiva } from "../components/expressivo/NavegacaoExpressiva";
import { useAnimacaoConteudo } from "../hooks/useInteracaoModerna";
import { Carregamento } from "../components/Carregamento";

import { lazy, Suspense, useEffect, useState } from "react";
import { AppShell, Alert, Burger, Group, Stack, Text } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { Navigate, useLocation, useNavigate, Routes, Route } from "react-router";
import { authClient } from "../lib/auth-client";
import { useAparencia, useExpressivoDesktop, useExpressivoMobile } from "../lib/contextoAparencia";
import { MarcaPainel, MenuConta } from "../components/MenuConta";
import { NavegacaoMobile, NavegacaoPainel } from "../components/NavegacaoPainel";
import classes from "../styles/Estrutura.module.css";
import { CentralNotificacoes } from "../components/CentralNotificacoes";
import { useMensagensNaoLidas } from "../hooks/useMensagensNaoLidas";

//por dps em um index proprio
import { RedefinirSenha } from "./RedefinirSenha";

// Mantém o shell do portal montado durante o carregamento das páginas.
const MeusProjetos = lazy(() => import("./MeusProjetos").then(m => ({default: m.MeusProjetos})));
const MinhasSolicitacoes = lazy(() => import("./MinhasSolicitacoes").then(m => ({default: m.MinhasSolicitacoes})));
const DashboardCliente = lazy(() => import("./DashboardCliente").then(m => ({default: m.DashboardCliente})));
const MensagensCliente = lazy(() => import("./MensagensCliente").then(m => ({default: m.MensagensCliente})));

type Cliente = {
    id: string;
    nome: string;
    email: string | null;
};

export function PainelCliente() {
    const {t} = useTranslation("shell");

    const { data: sessao, isPending, error } = authClient.useSession();

    if (isPending) return <Carregamento tipo="sessao" texto={t("checkingSession")}/>;

    if (error) return <Text>{t("sessionError")}</Text>;

    if (!sessao) return <Navigate to="/login" replace/>;

    const papeis = sessao.user.role?.split(",") ?? [];

    if (papeis.includes("admin")) return <Navigate to="/" replace/>;

    if (!papeis.includes("user")) return <Text>{t("portalDenied")}</Text>;

    return <PortalCliente key={sessao.user.id}/>;
}

function PortalCliente() {
    const {t} = useTranslation("shell");

    const [opened, { toggle, close, open }] = useDisclosure(false);
    const {aparencia} = useAparencia();
    const moderno = aparencia.estilo === "moderno";
  const expressivoDesktop = useExpressivoDesktop();
    const expressivoMobile = useExpressivoMobile();
    const navigate = useNavigate();
    const local = useLocation();
    const mainRef = useAnimacaoConteudo(local.pathname);
    const [estadoFoco, setEstadoFoco] = useState({chave: local.key, ativo: false});
    if (estadoFoco.chave !== local.key) {
      setEstadoFoco({chave: local.key, ativo: false});
    }
    const foco = local.pathname === "/portal/mensagens" && estadoFoco.chave === local.key && estadoFoco.ativo;

    const [trocaObrigatoria, setTrocaObrigatoria] = useState(false);
    const [cliente, setCliente] = useState<Cliente | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const [saindo, setSaindo] = useState(false);
    const [erroSaida, setErroSaida] = useState<string | null>(null);

    const carregando = cliente === null && erro === null;
    const mensagensNaoLidas = useMensagensNaoLidas("cliente", !!cliente, cliente?.id);

    useEffect(() => {
        const controller = new AbortController();

        async function carregarCliente() {
            try {
                const resposta = await apiFetch("/api/me", {signal: controller.signal});
                const dados = await resposta.json();

                if (resposta.status === 403 && dados.codigo === "TROCA_SENHA_OBRIGATORIA") {if (!controller.signal.aborted) setTrocaObrigatoria(true); return;}
                if (!resposta.ok) throw new Error(dados.erro ?? "Não foi possível carregar seus dados.");

                if (!controller.signal.aborted) setCliente(dados);

            } catch (erroRecebido) {
                if (!controller.signal.aborted) setErro(erroRecebido instanceof Error ? erroRecebido.message : "Falha ao carregar cliente.");
            }
        }

        void carregarCliente();
        return () => controller.abort();
    }, []);

    async function sair() {
        setSaindo(true);
        setErroSaida(null);

        try {
            const { error } = await authClient.signOut();

            if (error) throw new Error("Não foi possível sair.");

            navigate("/login", {replace: true});

        } catch {
            setErroSaida("Não foi possível encerrar sua sessão.");
        } finally {
            setSaindo(false);
        }
    }

    if (trocaObrigatoria) return <RedefinirSenha provisoria/>;

    return (
        <AppShell className={classes.shell} header={{height: 60}} padding={{base:"xs", sm:"md"}} navbar={{width: moderno ? 264 : 236, breakpoint: "sm", collapsed: {mobile: moderno || expressivoMobile || !opened, desktop: foco || expressivoDesktop}}}>

            <AppShell.Header className={classes.header}>
                <div className={classes.headerInner}>
                    <Group gap="xs" wrap="nowrap" className={classes.headerIdentity}>
                        <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label={t("navMenu")} aria-expanded={opened} aria-haspopup={moderno ? "dialog" : undefined}/>
                        <MarcaPainel lado="cliente"/><NavegacaoExpressiva lado="cliente" naoLidas={mensagensNaoLidas} local="header" foco={foco}/>
                    </Group>
                    <Group gap="xs" wrap="nowrap" className={classes.headerActions}>
                        {cliente && <CentralNotificacoes lado="cliente"/>}
                        <MenuConta nome={cliente?.nome} email={cliente?.email} aoAlterarNome={nome => setCliente(anterior => anterior ? {...anterior, nome} : anterior)} sair={() => void sair()} aoAbrir={close} saindo={saindo}/>
                    </Group>
                </div>
            </AppShell.Header>
            <AppShell.Navbar className={classes.navbar}>
                <NavegacaoPainel lado="cliente" naoLidas={mensagensNaoLidas} fechar={close} aberto={opened}/>
            </AppShell.Navbar>
            <NavegacaoMobile lado="cliente" naoLidas={mensagensNaoLidas} fechar={close} aberto={opened} abrir={open}/>

            <NavegacaoExpressiva lado="cliente" naoLidas={mensagensNaoLidas} local="dock" foco={foco}/>
      <AppShell.Main ref={mainRef} className={classes.main}>
                <Stack gap="md">

                    {cliente && <EscolhaMoedaInicial key={cliente.id} clienteId={cliente.id}/>}
                    {erroSaida && <Alert color="red">{traduzirErroPainel(erroSaida, t)}</Alert>}
                    {carregando && <Carregamento tipo="detalhes" texto={t("loadingYourAccount")} quantidade={2}/>}
                    {erro && <Alert color="red">{traduzirErroPainel(erro, t)}</Alert>}

                {cliente && (
                    <Suspense fallback={<Carregamento texto={t("loadingPage")}/>}>
                    <Routes>
                        <Route index element={<DashboardCliente key={cliente.id} cliente={cliente} mensagensNaoLidas={mensagensNaoLidas}/>}/>
                        <Route path="projetos" element={<MeusProjetos/>}/>
                        <Route path="solicitacoes" element={<MinhasSolicitacoes/>}/>
                        <Route path="mensagens" element={<MensagensCliente foco={foco} alternarFoco={() => setEstadoFoco({chave: local.key, ativo: !foco})}/>}/>
                        <Route path="*" element={<Navigate to="/portal" replace/>}/>
                    </Routes>
                    </Suspense>
                )}
                </Stack>
                {cliente && !/^\/portal\/mensagens(?:\/|$)/.test(local.pathname) && <AssinaturaAteliezinho/>}
            </AppShell.Main>

        </AppShell>
    );
}
