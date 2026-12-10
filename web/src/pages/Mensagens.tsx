import { useInterface } from "../i18n/interface";
import { apiFetch } from "../lib/api-fetch";
import { LinhaDeslizante } from "../components/expressivo/LinhaDeslizante";
import chat from "../styles/Chat.module.css";
import { FiltroConversas, IconeChat } from "../components/ElementosChat";
import { ControleChat, type OpcoesChat } from "../components/ControleChat";
import { GradeChat } from "../components/GradeChat";
import estrutura from "../styles/Estrutura.module.css";
import { Carregamento } from "../components/Carregamento";
import classes from "../styles/Usabilidade.module.css";
import { useCallback, useRef, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { destinoRetorno, estadoRetorno } from "../lib/navegacaoContextual";
import { ActionIcon, Button, Modal, Radio, Select, Alert, Badge, Box, Card, Center, Divider, Group, NavLink, ScrollArea, Stack, Text, TextInput, Title, Menu, } from "@mantine/core";
import { ReaberturaConversa } from "../components/ReaberturaConversa";
import type { PedidoReabertura } from "../components/ReaberturaConversa";
import { HistoricoMensagens } from "../components/HistoricoMensagens";
import { EVENTO_LEITURA } from "../hooks/useMensagensNaoLidas";
import { ordenarConversas, totalNaoLidas, atividadeMaisRecente } from "../lib/ordenarConversas";
import { useAtualizacaoPeriodica } from "../hooks/useAtualizacaoPeriodica";

type Conversa = {
    id: string;
    titulo: string;
    tipo: "geral" | "avulsa" | "projeto";
    projetoId: string | null;
    criadaEm: string;
    arquivadaEm: string | null;
    reabertura?: PedidoReabertura | null;
    naoLidas?: number;
    ultimaAtividadeEm?: string;
};

type ClienteConversas = {
    clienteId: string;
    clienteNome: string;
    conversas: Conversa[];
};

const tipoConversa = {
    geral: { label: "Geral", color: "violet" },
    projeto: { label: "Projeto", color: "blue" },
    avulsa: { label: "Avulsa", color: "gray" },
};

type Projeto = {
    id: string;
    clienteId: string;
    titulo: string;
};

export function Mensagens(opcoes: OpcoesChat) {
    const location = useLocation();
    return <CentralMensagens key={location.search} {...opcoes}/>;
}

function CentralMensagens({foco, alternarFoco}: OpcoesChat) {
    const ui = useInterface();
    const [listaRecolhida, setListaRecolhida] = useState(false);
    const location = useLocation();
    const navigate = useNavigate();
    const params = new URLSearchParams(location.search);
    const clienteAlvo = params.get("cliente");
    const projetoAlvo = params.get("projeto");
    const conversaAlvo = params.get("conversa");
    const voltarPara = destinoRetorno(location.state, "");
    const origemAnterior = estadoRetorno(location.state)?.estadoAnterior;
    const origemProjeto = destinoRetorno({voltarPara: location.state?.origemProjeto}, "/projetos");
    const [clientes, setClientes] = useState<ClienteConversas[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);

    const [busca, setBusca] = useState("");
    const [expandidos, setExpandidos] = useState<string[]>(clienteAlvo ? [clienteAlvo] : []);
    // undefined: seguir o atalho inicial; null: nenhuma seleção por escolha do usuário.
    const [escolha, setConversaId] = useState<string | null | undefined>(undefined);
    const clienteAtalho = clientes.find(c => conversaAlvo ? c.conversas.some(conversa => conversa.id === conversaAlvo) : c.clienteId === clienteAlvo);
    const conversaAtalho = clienteAtalho?.conversas.find(c => conversaAlvo ? c.id === conversaAlvo : projetoAlvo ? c.projetoId === projetoAlvo : c.tipo === "geral");
    const conversaId = escolha === undefined ? conversaAtalho?.id ?? null : escolha;
    const [projetoCriacao, setProjetoCriacao] = useState<string | null>(null);

    const clienteSelecionado = clientes.find((cliente) =>
        cliente.conversas.some((conversa) => conversa.id === conversaId),
    );

    const conversaSelecionada = clienteSelecionado?.conversas.find(
        (conversa) => conversa.id === conversaId,
    );

    const [clienteCriacao, setClienteCriacao] = useState<ClienteConversas | null>(
        null,
    );
    const [conversaEdicao, setConversaEdicao] = useState<Conversa | null>(null);
    const [abaArquivadas, setAbaArquivadas] = useState(false);
    const arquivadas = conversaSelecionada ? !!conversaSelecionada.arquivadaEm : abaArquivadas;
    const revisao = useRef(0);

    const clientesFiltrados = clientes.map(cliente => ({
        ...cliente,
        conversas: ordenarConversas(cliente.conversas.filter(conversa => !!conversa.arquivadaEm === arquivadas && (cliente.clienteNome.toLocaleLowerCase("pt-BR").includes(busca.trim().toLocaleLowerCase("pt-BR")) || conversa.titulo.toLocaleLowerCase("pt-BR").includes(busca.trim().toLocaleLowerCase("pt-BR"))))).sort((a, b) => Number(b.reabertura?.status === "pendente") - Number(a.reabertura?.status === "pendente")),
    })).filter(cliente =>
        (!arquivadas || cliente.conversas.length > 0) &&
        (cliente.clienteNome.toLocaleLowerCase("pt-BR").includes(busca.trim().toLocaleLowerCase("pt-BR")) || cliente.conversas.length > 0)
    ).sort((a, b) =>
        Number(b.conversas.some(c => c.reabertura?.status === "pendente")) - Number(a.conversas.some(c => c.reabertura?.status === "pendente")) ||
        Number(totalNaoLidas(b.conversas) > 0) - Number(totalNaoLidas(a.conversas) > 0) ||
        atividadeMaisRecente(b.conversas) - atividadeMaisRecente(a.conversas) ||
        a.clienteNome.localeCompare(b.clienteNome, "pt-BR")
    );
    const todasConversas = clientes.flatMap(cliente => cliente.conversas);
    const naoLidasAtivas = totalNaoLidas(todasConversas.filter(c => !c.arquivadaEm));
    const naoLidasArquivadas = totalNaoLidas(todasConversas.filter(c => !!c.arquivadaEm));
    const pedidosPendentes = todasConversas.filter(c => c.reabertura?.status === "pendente").length;
    const [conversaArquivo, setConversaArquivo] = useState<{
        conversa: Conversa;
        acao: "arquivar" | "restaurar";
    } | null>(null);

    const carregarConversas = useCallback(async (signal: AbortSignal) => {
        const versao = revisao.current;

        try {
            const resposta = await apiFetch("/api/conversas?todas=true", {signal, cache: "no-store"});
            const dados = await resposta.json();

            if (!resposta.ok) {
                if (!signal.aborted && versao === revisao.current && [401, 403].includes(resposta.status)) setClientes([]);
                throw new Error(dados.erro ?? "Erro ao carregar conversas.");
            }
            if (!Array.isArray(dados)) throw new Error("Resposta de conversas inválida.");

            if (!signal.aborted && versao === revisao.current) {
                setClientes(dados);
                setErro(null);
            }
        } catch (erroRecebido) {
            if (!signal.aborted && versao === revisao.current) setErro(erroRecebido instanceof Error ? erroRecebido.message : "Falha ao atualizar conversas.");
        } finally {
            if (!signal.aborted) setCarregando(false);
        }
    }, []);

    const atualizarConversas = useAtualizacaoPeriodica(carregarConversas, 10000);
    useEffect(() => {
        window.addEventListener(EVENTO_LEITURA, atualizarConversas);
        return () => window.removeEventListener(EVENTO_LEITURA, atualizarConversas);
    }, [atualizarConversas]);

    function alternarCliente(clienteId: string) {
        setExpandidos((anteriores) =>
            anteriores.includes(clienteId)
                ? anteriores.filter((id) => id !== clienteId)
                : [...anteriores, clienteId],
        );
    }
    function adicionarConversa(clienteId: string, conversa: Conversa) {
        revisao.current++;
        setClientes((anteriores) =>
            anteriores.map((cliente) =>
                cliente.clienteId === clienteId
                    ? {
                        ...cliente,
                        conversas: [
                            ...cliente.conversas.filter((c) => c.tipo === "geral"),
                            conversa,
                            ...cliente.conversas.filter((c) => c.tipo !== "geral" && c.id !== conversa.id),
                        ],
                    }
                    : cliente,
            ),
        );

        setExpandidos((anteriores) =>
            anteriores.includes(clienteId) ? anteriores : [...anteriores, clienteId],
        );

        setConversaId(conversa.id);
        setClienteCriacao(null);
        setProjetoCriacao(null);
        atualizarConversas();
    }
    function atualizarTitulo(conversaId: string, titulo: string) {
        revisao.current++;
        setClientes((anteriores) =>
            anteriores.map((cliente) => ({
                ...cliente,
                conversas: cliente.conversas.map((conversa) =>
                    conversa.id === conversaId ? { ...conversa, titulo } : conversa,
                ),
            })),
        );

        setConversaEdicao(null);
        atualizarConversas();
    }

    function atualizarEstado(id: string, arquivadaEm: string | null) {
        revisao.current++;
        setClientes(anteriores => anteriores.map(cliente => ({
            ...cliente,
            conversas: cliente.conversas.map(conversa =>
                conversa.id === id ? {...conversa, arquivadaEm, reabertura: null} : conversa
            ),
        })));
        atualizarConversas();
    }

    function atualizarPedido(id: string, pedido: PedidoReabertura, restaurada: boolean) {
        revisao.current++;
        setClientes(anteriores => anteriores.map(cliente => ({...cliente, conversas: cliente.conversas.map(c => c.id === id ? {...c, reabertura: restaurada ? null : pedido, arquivadaEm: restaurada ? null : c.arquivadaEm} : c)})));
        atualizarConversas();
    }

    function concluirArquivamento(id: string, arquivadaEm: string | null) {
        atualizarEstado(id, arquivadaEm);
        setConversaArquivo(null);
    }

    function alternarVisualizacao(valor: string) {
        const mostrarArquivadas = valor === "arquivadas";

        if (mostrarArquivadas === arquivadas) return;

        setAbaArquivadas(mostrarArquivadas);
        setConversaId(null);
    }

    return (
        <Stack gap={4} className={`${classes.chatPagina} ${chat.pagina}`} data-chat-mobile="true" data-selecionada={!!conversaSelecionada} data-lista-recolhida={!!conversaSelecionada && listaRecolhida}>
            <Group justify="space-between" gap="xs" className={chat.topo}><Title order={1} className={estrutura.heading}>{ui("Central de mensagens")}</Title>{voltarPara && <Button variant="subtle" size="xs" onClick={() => navigate(voltarPara, {state: origemAnterior ?? (voltarPara.startsWith("/projetos/") ? {voltarPara: origemProjeto} : undefined)})}>{ui("← Voltar à origem")}</Button>}<ControleChat foco={foco} alternarFoco={alternarFoco}/></Group>
            {!carregando && !erro && escolha === undefined && clienteAlvo && !conversaAtalho && <Alert color="gray" title={projetoAlvo ? ui("Conversa do projeto") : ui("Conversa Geral")}>{clienteAtalho && projetoAlvo ? <Stack gap="xs"><Text size="sm">{ui("Este projeto ainda não possui uma conversa.")}</Text>{location.state?.projetoArquivado ? <Text size="sm">{ui("Restaure o projeto para criar uma conversa.")}</Text> : <Button size="xs" onClick={() => {setProjetoCriacao(projetoAlvo); setClienteCriacao(clienteAtalho);}}>{ui("Criar conversa do projeto")}</Button>}</Stack> : ui("Não foi possível localizar a conversa solicitada.")}</Alert>}
            {pedidosPendentes > 0 && <Alert color="yellow"><Group justify="space-between" gap="xs"><Text size="sm">{pedidosPendentes} {ui("pedido(s) de reabertura pendente(s).")}</Text>{!arquivadas && <Button variant="light" color="yellow" size="compact-xs" onClick={() => alternarVisualizacao("arquivadas")}>{ui("Ver pedidos")}</Button>}</Group></Alert>}
            {erro && <Alert color="red">{ui(erro ?? "")}</Alert>}
            {clienteCriacao && (
                <NovaConversa
                    key={clienteCriacao.clienteId}
                    cliente={clienteCriacao}
                    projetoInicial={projetoCriacao}
                    onClose={() => {setClienteCriacao(null); setProjetoCriacao(null);}}
                    onCriada={(conversa) =>
                        adicionarConversa(clienteCriacao.clienteId, conversa)
                    }
                />
            )}
            {conversaEdicao && (
                <RenomearConversa
                    key={conversaEdicao.id}
                    conversa={conversaEdicao}
                    onClose={() => setConversaEdicao(null)}
                    onRenomeada={(titulo) => atualizarTitulo(conversaEdicao.id, titulo)}
                />
            )}
            {conversaArquivo && (
                <AlterarArquivamento
                    key={conversaArquivo.conversa.id}
                    conversa={conversaArquivo.conversa}
                    acao={conversaArquivo.acao}
                    onClose={() => setConversaArquivo(null)}
                    onConcluido={arquivadaEm => concluirArquivamento(conversaArquivo.conversa.id, arquivadaEm)}
                />
            )}

            <GradeChat selecionada={!!conversaSelecionada}
                recolhida={!!conversaSelecionada && listaRecolhida}
                onRecolhidaChange={setListaRecolhida}
                lista={<div className={`${classes.chatColuna} ${chat.lista}`}>
                    <Card withBorder padding="sm" className={classes.chatCard}>
                        <Stack gap="sm" className={classes.chatPilha}>
                            <FiltroConversas value={arquivadas ? "arquivadas" : "ativas"} onChange={alternarVisualizacao} opcoes={[{label: "Ativas", value: "ativas", quantidade: naoLidasAtivas}, {label: "Arquivadas", value: "arquivadas", quantidade: naoLidasArquivadas}]}/>

                            <TextInput
                                leftSection={<IconeChat nome="busca"/>} placeholder={ui("Buscar cliente ou conversa...")} aria-label={ui("Buscar cliente ou conversa")} size="sm"
                                value={busca}
                                onChange={(evento) => setBusca(evento.currentTarget.value)}
                            />

                            <Divider />

                            <ScrollArea className={classes.chatLista} offsetScrollbars>
                                <Stack gap={4}>
                                    {carregando && (
                                        <Center>
                                            <Carregamento tipo="compacto" texto={ui("Carregando conversas...")}/>
                                        </Center>
                                    )}

                                    {!carregando && !erro && clientesFiltrados.length === 0 && (
                                        <Text size="sm" c="dimmed">
                                            {ui("Nenhum cliente encontrado.")}</Text>
                                    )}

                                    {clientesFiltrados.map((cliente) => (
                                        <Group
                                            key={cliente.clienteId}
                                            align="flex-start"
                                            wrap="nowrap"
                                            gap={4}
                                        >
                                            <Box flex={1} miw={0}>
                                                <NavLink
                                                    label={<Group justify="space-between" wrap="nowrap" gap={4}><Text title={cliente.clienteNome} className={classes.chatTitulo} size="sm" fw={totalNaoLidas(cliente.conversas) ? 700 : 400}>{cliente.clienteNome}</Text>{totalNaoLidas(cliente.conversas) > 0 && <Badge color="red" size="sm">{totalNaoLidas(cliente.conversas)}</Badge>}</Group>}
                                                    leftSection={<IconeChat nome="cliente"/>}
                                                    description={`${cliente.conversas.length} ${ui(cliente.conversas.length === 1 ? "conversa" : "conversas")}${cliente.conversas.some(c => c.reabertura?.status === "pendente") ? ` · ${cliente.conversas.filter(c => c.reabertura?.status === "pendente").length} ${ui(cliente.conversas.filter(c => c.reabertura?.status === "pendente").length === 1 ? "pedido" : "pedidos")}` : ""}`}
                                                    opened={!!busca.trim() || expandidos.includes(cliente.clienteId) || (escolha === undefined && !!conversaAlvo && cliente.clienteId === clienteAtalho?.clienteId)}
                                                    onChange={() => alternarCliente(cliente.clienteId)}
                                                    childrenOffset={12}
                                                >
                                                    {cliente.conversas.map((conversa) => (
                                                        <LinhaDeslizante key={conversa.id} acoes={conversa.tipo === "geral" ? [] : arquivadas ? [{rotulo:"Restaurar",executar:()=>setConversaArquivo({conversa,acao:"restaurar"})}] : [{rotulo:"Renomear",executar:()=>setConversaEdicao(conversa)},{rotulo:"Arquivar",executar:()=>setConversaArquivo({conversa,acao:"arquivar"})}]} abrir={()=>{setConversaId(conversa.id);setExpandidos(anteriores=>anteriores.includes(cliente.clienteId)?anteriores:[...anteriores,cliente.clienteId]);}}><NavLink
                                                            label={<Group justify="space-between" wrap="nowrap" gap={4}><Text title={conversa.titulo} className={classes.chatTitulo} size="sm" fw={conversa.naoLidas ? 700 : 400}>{conversa.titulo}</Text>{!!conversa.naoLidas && <Badge color="red" size="sm">{conversa.naoLidas}</Badge>}</Group>}
                                                            leftSection={<IconeChat nome={conversa.tipo}/>}
                                                            description={conversa.reabertura?.status === "pendente" ? `${ui(tipoConversa[conversa.tipo].label)} · ${ui("Reabertura solicitada")}` : ui(tipoConversa[conversa.tipo].label)}
                                                            active={conversaId === conversa.id}
                                                            onClick={() => {setConversaId(conversa.id); setExpandidos(anteriores => anteriores.includes(cliente.clienteId) ? anteriores : [...anteriores, cliente.clienteId]);}}
                                                        /></LinhaDeslizante>
                                                    ))}
                                                </NavLink>
                                            </Box>

                                            {!arquivadas && (
                                                <ActionIcon
                                                    variant="subtle"
                                                    color="gray"
                                                    mt="xs"
                                                    aria-label={`Criar conversa para ${cliente.clienteNome}`}
                                                    onClick={() => {setProjetoCriacao(null); setClienteCriacao(clientes.find(c => c.clienteId === cliente.clienteId) ?? cliente);}}
                                                >
                                                    <IconeChat nome="adicionar"/>
                                                </ActionIcon>
                                            )}
                                        </Group>
                                    ))}
                                </Stack>
                            </ScrollArea>
                        </Stack>
                    </Card>
                </div>}
                conversa={<div className={`${classes.chatColuna} ${chat.conversa}`}>
                    <Card withBorder padding="sm" className={`${classes.chatCard} ${chat.painel}`}>
                        {clienteSelecionado && conversaSelecionada ? (
                            <HistoricoMensagens
                                    key={conversaSelecionada.id}
                                    conversaId={conversaSelecionada.id}
                                    projetoId={conversaSelecionada.projetoId}
                                    arquivada={!!conversaSelecionada.arquivadaEm}
                                    onAtualizarConversas={atualizarConversas}
                                    identidade={<Group gap={4} wrap="nowrap" className={chat.identidade}>
                                        <ControleChat voltar={() => {setAbaArquivadas(arquivadas); setConversaId(null);}} listaRecolhida={listaRecolhida} alternarLista={() => setListaRecolhida(v => !v)}/>
                                        <Stack gap={0} miw={0}><Title order={4} className={chat.titulo}>{clienteSelecionado.clienteNome}</Title><Text size="xs" c="dimmed" className={chat.subtitulo}>{conversaSelecionada.titulo}</Text></Stack>
                                    </Group>}
                                    estadoConversa={<><Badge size="sm" color={tipoConversa[conversaSelecionada.tipo].color}>{ui(tipoConversa[conversaSelecionada.tipo].label)}</Badge>{conversaSelecionada.arquivadaEm && <Badge size="sm" color="gray">{ui("Arquivada")}</Badge>}</>}
                                    acoesConversa={conversaSelecionada.tipo !== "geral" ? <><Menu.Label>{ui("Organização")}</Menu.Label>{arquivadas ? <Menu.Item leftSection={<IconeChat nome="restaurar"/>} color="green" onClick={() => setConversaArquivo({conversa: conversaSelecionada, acao: "restaurar"})}>{ui("Restaurar conversa")}</Menu.Item> : <><Menu.Item leftSection={<IconeChat nome="editar"/>} onClick={() => setConversaEdicao(conversaSelecionada)}>{ui("Renomear conversa")}</Menu.Item><Menu.Item leftSection={<IconeChat nome="arquivo"/>} onClick={() => setConversaArquivo({conversa: conversaSelecionada, acao: "arquivar"})}>{ui("Arquivar conversa")}</Menu.Item></>}</> : null}
                                    acoesArquivada={conversaSelecionada.arquivadaEm && <ReaberturaConversa key={conversaSelecionada.id} conversaId={conversaSelecionada.id} pedido={conversaSelecionada.reabertura} lado="admin" onAlterado={(pedido, restaurada) => atualizarPedido(conversaSelecionada.id, pedido, restaurada)} onAtualizar={atualizarConversas}/>}
                            />
                        ) : (
                            <Center style={{flex: 1, minHeight: 0}}>
                                <Stack align="center" gap="xs" p="md"><Text fw={600}>{ui("Suas conversas")}</Text><Text c="dimmed" size="sm" ta="center">{ui("Selecione uma conversa na lista para começar.")}</Text></Stack>
                            </Center>
                        )}
                    </Card>
                </div>}
            />
        </Stack>
    );
}

function NovaConversa({
    cliente,
    projetoInicial = null,
    onClose,
    onCriada,
}: {
    cliente: ClienteConversas;
    projetoInicial?: string | null;
    onClose: () => void;
    onCriada: (conversa: Conversa) => void;
}) {
    const ui = useInterface();
    const [tipo, setTipo] = useState<"avulsa" | "projeto">(projetoInicial ? "projeto" : "avulsa");
    const [titulo, setTitulo] = useState("");
    const [projetoId, setProjetoId] = useState<string | null>(projetoInicial);

    const [projetos, setProjetos] = useState<Projeto[] | null>(null);
    const [erroProjetos, setErroProjetos] = useState<string | null>(null);

    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);

    const projetosDisponiveis = (projetos ?? []).filter(
        (projeto) =>
            projeto.clienteId === cliente.clienteId &&
            !cliente.conversas.some((conversa) => conversa.projetoId === projeto.id),
    );

    const projetoValido = projetosDisponiveis.some(p => p.id === projetoId);

    useEffect(() => {
        if (tipo !== "projeto") return;

        const controller = new AbortController();

        async function carregarProjetos() {
            try {
                const resposta = await apiFetch("/api/projetos", {
                    signal: controller.signal,
                });
                const dados = await resposta.json();

                if (!resposta.ok)
                    throw new Error(
                        dados.erro ?? "Não foi possível carregar os projetos.",
                    );

                if (!controller.signal.aborted) setProjetos(dados);
            } catch (erroRecebido) {
                if (!controller.signal.aborted)
                    setErroProjetos(
                        erroRecebido instanceof Error
                            ? erroRecebido.message
                            : "Falha ao carregar projetos.",
                    );
            }
        }

        void carregarProjetos();
        return () => controller.abort();
    }, [tipo]);

    async function criarConversa() {
        if (enviando) return;

        if (tipo === "avulsa" && !titulo.trim()) return;
        if (tipo === "projeto" && !projetoValido) return;

        setEnviando(true);
        setErro(null);

        try {
            const corpo =
                tipo === "avulsa"
                    ? { clienteId: cliente.clienteId, tipo, titulo }
                    : { clienteId: cliente.clienteId, tipo, projetoId };

            const resposta = await apiFetch("/api/conversas", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(corpo),
            });

            const dados = await resposta.json();

            if (!resposta.ok)
                throw new Error(dados.erro ?? "Não foi possível criar a conversa.");

            onCriada({ ...dados, arquivadaEm: null });
        } catch (erroRecebido) {
            setErro(
                erroRecebido instanceof Error
                    ? erroRecebido.message
                    : "Falha ao criar conversa.",
            );
        } finally {
            setEnviando(false);
        }
    }

    return (
        <Modal
            opened
            onClose={onClose}
            title={ui("Nova conversa")}
            centered
            closeOnEscape={!enviando}
            closeOnClickOutside={!enviando}
            withCloseButton={!enviando}
        >
            <Stack gap="md">
                <Text size="sm" c="dimmed">
                    {ui("Cliente:")}{" "}{cliente.clienteNome}
                </Text>

                <Radio.Group
                    label={ui("Tipo de conversa")}
                    value={tipo}
                    onChange={(valor) => {
                        setTipo(valor === "projeto" ? "projeto" : "avulsa");
                        setProjetoId(null);
                        setProjetos(null);
                        setErroProjetos(null);
                        setErro(null);
                    }}
                >
                    <Stack gap="xs" mt="xs">
                        <Radio value="avulsa" label={ui("Conversa avulsa")} disabled={enviando} />
                        <Radio
                            value="projeto"
                            label={ui("Conversa de projeto")}
                            disabled={enviando}
                        />
                    </Stack>
                </Radio.Group>

                {tipo === "avulsa" && (
                    <TextInput
                        label={ui("Título")}
                        placeholder={ui("Ex.: Orçamento adicional")}
                        value={titulo}
                        onChange={(evento) => setTitulo(evento.currentTarget.value)}
                        maxLength={150}
                        disabled={enviando}
                        required
                    />
                )}

                {tipo === "projeto" && (
                    <Stack gap="xs">
                        {projetos === null && !erroProjetos && <Carregamento tipo="compacto" texto={ui("Carregando projetos...")}/>}
                        {erroProjetos && <Alert color="red">{ui(erroProjetos ?? "")}</Alert>}

                        {projetos !== null && !erroProjetos && (
                            <Select
                                label={ui("Projeto")}
                                placeholder={ui("Selecione um projeto")}
                                data={projetosDisponiveis.map((projeto) => ({
                                    value: projeto.id,
                                    label: projeto.titulo,
                                }))}
                                value={projetoId}
                                onChange={setProjetoId}
                                nothingFoundMessage={ui("Nenhum projeto disponível")}
                                searchable
                                disabled={enviando}
                                required
                            />
                        )}

                        {projetos !== null && projetosDisponiveis.length === 0 && (
                            <Text size="xs" c="dimmed">
                                {ui("Este cliente não possui projetos disponíveis para novas\r\n                                conversas.")}</Text>
                        )}
                    </Stack>
                )}

                {erro && <Alert color="red">{ui(erro ?? "")}</Alert>}

                <Group justify="flex-end">
                    <Button variant="default" disabled={enviando} onClick={onClose}>
                        {ui("Cancelar")}</Button>
                    <Button
                        loading={enviando}
                        disabled={tipo === "avulsa" ? !titulo.trim() : !projetoValido}
                        onClick={() => void criarConversa()}
                    >
                        {ui("Criar conversa")}</Button>
                </Group>
            </Stack>
        </Modal>
    );
}

function RenomearConversa({
    conversa,
    onClose,
    onRenomeada,
}: {
    conversa: Conversa;
    onClose: () => void;
    onRenomeada: (titulo: string) => void;
}) {
    const ui = useInterface();
    const [titulo, setTitulo] = useState(conversa.titulo);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);

    async function renomear() {
        if (enviando || !titulo.trim() || titulo.trim() === conversa.titulo) return;

        setEnviando(true);
        setErro(null);

        try {
            const resposta = await apiFetch(`/api/conversas/${conversa.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ titulo }),
            });

            const dados = await resposta.json();

            if (!resposta.ok)
                throw new Error(dados.erro ?? "Não foi possível renomear a conversa.");

            onRenomeada(dados.titulo);
        } catch (erroRecebido) {
            setErro(
                erroRecebido instanceof Error
                    ? erroRecebido.message
                    : "Falha ao renomear conversa.",
            );
        } finally {
            setEnviando(false);
        }
    }

    return (
        <Modal
            opened
            onClose={onClose}
            title={ui("Renomear conversa")}
            centered
            closeOnEscape={!enviando}
            closeOnClickOutside={!enviando}
            withCloseButton={!enviando}
        >
            <Stack gap="md">
                <TextInput
                    label={ui("Título da conversa")}
                    value={titulo}
                    onChange={(evento) => setTitulo(evento.currentTarget.value)}
                    maxLength={150}
                    disabled={enviando}
                    required
                />

                {erro && <Alert color="red">{ui(erro ?? "")}</Alert>}

                <Group justify="flex-end">
                    <Button variant="default" disabled={enviando} onClick={onClose}>
                        {ui("Cancelar")}</Button>
                    <Button
                        loading={enviando}
                        disabled={!titulo.trim() || titulo.trim() === conversa.titulo}
                        onClick={() => void renomear()}
                    >
                        {ui("Salvar")}</Button>
                </Group>
            </Stack>
        </Modal>
    );
}

function AlterarArquivamento({
    conversa,
    acao,
    onClose,
    onConcluido,
}: {
    conversa: Conversa;
    acao: "arquivar" | "restaurar";
    onClose: () => void;
    onConcluido: (arquivadaEm: string | null) => void;
}) {
    const ui = useInterface();
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);

    const arquivando = acao === "arquivar";

    async function confirmar() {
        if (enviando || conversa.tipo === "geral") return;

        setEnviando(true);
        setErro(null);

        try {
            const resposta = await apiFetch(`/api/conversas/${conversa.id}/${acao}`, {
                method: "PATCH",
            });

            if (!resposta.ok) {
                const dados = await resposta.json().catch(() => null);
                throw new Error(
                    dados?.erro ?? "Não foi possível alterar o arquivamento da conversa.",
                );
            }

            const dados = await resposta.json();
            onConcluido(dados.arquivadaEm);
        } catch (erroRecebido) {
            setErro(
                erroRecebido instanceof Error
                    ? erroRecebido.message
                    : "Falha ao alterar o arquivamento.",
            );
        } finally {
            setEnviando(false);
        }
    }

    return (
        <Modal
            opened
            onClose={onClose}
            title={arquivando ? ui("Arquivar conversa") : ui("Restaurar conversa")}
            centered
            closeOnEscape={!enviando}
            closeOnClickOutside={!enviando}
            withCloseButton={!enviando}
        >
            <Stack gap="md">
                <Text size="sm" fw={500}>
                    {conversa.titulo}
                </Text>

                <Text size="sm">
                    {arquivando
                        ? ui("A conversa será movida para as arquivadas. O histórico será preservado, mas não será possível enviar novas mensagens até restaurá-la.")
                        : ui("A conversa voltará à lista de ativas e poderá receber novas mensagens novamente.")}
                </Text>

                {erro && <Alert color="red">{ui(erro ?? "")}</Alert>}

                <Group justify="flex-end">
                    <Button variant="default" disabled={enviando} onClick={onClose}>
                        {ui("Cancelar")}</Button>
                    <Button
                        color={arquivando ? "gray" : "green"}
                        loading={enviando}
                        onClick={() => void confirmar()}
                    >
                        {arquivando ? ui("Arquivar") : ui("Restaurar")}
                    </Button>
                </Group>
            </Stack>
        </Modal>
    );
}
