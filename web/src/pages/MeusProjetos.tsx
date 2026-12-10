import { useInterface, regiaoInterface } from "../i18n/interface";
import { apiFetch } from "../lib/api-fetch";
import { ProgressoCartaoExpressivo } from "../components/expressivo/ProgressoExpressivo";
import { useExpressivo } from "../lib/contextoAparencia";
import { TransicaoConteudo, ProgressoModerno, NumeroModerno } from "../components/InteracaoModerna";
import { CabecalhoModerno, CartaoRegistro, IconeModerno } from "../components/AcabamentoModerno";
import classes from "../styles/Trabalho.module.css";
import { FiltrosTrabalho } from "../components/FiltrosTrabalho";
import { correspondeBusca } from "../lib/buscaRegistros";
import { EstadoLista } from "../components/EstadoLista";
import { ordenarRegistros, type OrdemRegistros } from "../lib/ordenacaoRegistros";
import { formatarPrazo } from "../lib/comercial";
import estrutura from "../styles/Estrutura.module.css";
import { Carregamento } from "../components/Carregamento";
import { MarcosProjeto } from "../components/MarcosProjeto";
import type { ResumoMarcos } from "../components/MarcosProjeto";
import { ResumoProjeto } from "../components/DadosComerciaisProjeto";
import type { DadosProjeto } from "../lib/comercial";
import { TextoExpansivel } from "../components/TextoExpansivel";

import { useCallback, useEffect, useState } from "react";
import { useNavigate, useLocation, useSearchParams } from "react-router";
import { comStatus, filtroStatus, statusProjetos } from "../lib/navegacaoContextual";
import { Alert, Badge, Button, Card, Group, Select, Stack, Text, Title } from "@mantine/core";

type Projeto = DadosProjeto & {
    id: string;
    titulo: string;
    descricao: string;
    status: "planejado" | "em_andamento" | "concluido" | "cancelado";
    criadaEm: string;
    atualizadaEm: string;
    entregasPendentes: number;
};

const statusProjeto = {
    planejado: {label: "Planejado", color: "violet"},
    em_andamento: {label: "Em andamento", color: "blue"},
    concluido: {label: "Concluído", color: "green"},
    cancelado: {label: "Cancelado", color: "red"},
};

export function MeusProjetos() {
    const ui = useInterface();
    const expressivo=useExpressivo();

    const [projetos, setProjetos] = useState<Projeto[]>([]);
    const atualizarMarcos = useCallback((dados: ResumoMarcos) => setProjetos(anteriores => anteriores.map(p => p.id === dados.id ? {...p, progresso: dados.progresso, modoProgresso: dados.modoProgresso, atualizadaEm: dados.atualizadaEm, valorAcordado: dados.valorAcordado, moeda:dados.moeda??p.moeda, prazoAcordado: dados.prazoAcordado, entregasPendentes: p.status === "cancelado" ? 0 : dados.marcos.filter(m => m.status === "aguardando_validacao").length} : p)), []);
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const location = useLocation();
    const status = filtroStatus(params, statusProjetos);
    const alvoNotificacao = params.get("projeto");
    const eventoNotificacao = params.get("notificacao");
    const focoValidacao = !!alvoNotificacao && params.get("validar") === "1";
    const focoPagamento = !!alvoNotificacao && !focoValidacao && params.get("pagar") === "1";
    const focoMarco = params.get("marco") ?? undefined;
    const projetosPendentes = projetos.filter(p => p.entregasPendentes > 0 && p.status !== "cancelado");
    function abrirValidacao(id: string) {
        setParams(new URLSearchParams({projeto: id, validar: "1"}));
    }
    function sairValidacao() {
        const proximo = new URLSearchParams(params);
        proximo.delete("validar"); proximo.delete("pagar"); proximo.delete("marco");
        setParams(proximo);
    }
    const [busca, setBusca] = useState("");
    const [ordem, setOrdem] = useState<OrdemRegistros>("padrao");
    const projetosVisiveis = ordenarRegistros(projetos.filter(p => alvoNotificacao ? p.id === alvoNotificacao : (status === "todos" || p.status === status) && correspondeBusca(busca,p.titulo,p.descricao)), ordem);
    const filtrosAtivos = !!busca.trim() || status !== "todos" || ordem !== "padrao";
    function limparFiltros() {
        setBusca(""); setOrdem("padrao");
        setParams(comStatus(params, "todos"));
    }
    function abrirProjeto(id: string) {
        const proximo = new URLSearchParams(params);
        proximo.set("projeto", id);
        proximo.delete("notificacao"); proximo.delete("validar"); proximo.delete("pagar"); proximo.delete("marco");
        setParams(proximo);
    }
    function limparAtalho() {
        const proximo = new URLSearchParams(params);
        proximo.delete("projeto");
        proximo.delete("notificacao");
        proximo.delete("validar"); proximo.delete("pagar"); proximo.delete("marco");
        setParams(proximo);
    }
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();

        async function carregarProjetos() {
            try {
                const resposta = await apiFetch("/api/me/projetos", {signal: controller.signal});
                const dados = await resposta.json();

                if (!resposta.ok) throw new Error(dados.erro ?? "Não foi possível carregar os projetos.");

                if (!controller.signal.aborted) setProjetos(dados);

            } catch (erroRecebido) {
                if (!controller.signal.aborted) setErro(erroRecebido instanceof Error ? erroRecebido.message : "Falha ao carregar projetos.");
            } finally {
                if (!controller.signal.aborted) setCarregando(false);
            }
        }

        void carregarProjetos();
        return () => controller.abort();
    }, [eventoNotificacao]);

    return (
        <Stack gap="md" className={classes.pagina}>

            <CabecalhoModerno titulo={ui("Meus projetos")} descricao={ui("Acompanhe o progresso e as entregas.")} icone="projetos" classeTitulo={estrutura.heading} original={<Title order={1} className={estrutura.heading}>{ui("Meus projetos")}</Title>}/>
            <Text c="dimmed" size="sm">{ui("Acompanhe o andamento dos seus projetos.")}</Text>

            {!carregando && !erro && !alvoNotificacao && projetosPendentes.length > 0 && <Card withBorder padding="md"><Stack gap="sm">
                <Group justify="space-between"><Title order={4}>{ui("Entregas aguardando validação")}</Title><Badge color="yellow">{projetosPendentes.reduce((n, p) => n + p.entregasPendentes, 0)}</Badge></Group>
                {projetosPendentes.map(p => <Group key={p.id} justify="space-between" wrap="wrap">
                    <Stack gap={2} style={{minWidth: 0, flex: 1}}><Text fw={500} style={{overflowWrap: "anywhere"}}>{p.titulo}</Text><Text size="xs" c="dimmed">{p.entregasPendentes} {p.entregasPendentes === 1 ? ui("entrega pendente") : ui("entregas pendentes")}</Text></Stack>
                    <Button size="xs" variant="light" onClick={() => abrirValidacao(p.id)}>{ui("Validar entregas")}</Button>
                </Group>)}
            </Stack></Card>}
            {!alvoNotificacao && <FiltrosTrabalho ordem={ordem} onOrdem={setOrdem} onLimpar={limparFiltros} filtrosAtivos={filtrosAtivos} busca={busca} onBusca={setBusca} total={projetos.length} visiveis={projetosVisiveis.length} carregando={carregando || !!erro}><Select label="Status" value={status} allowDeselect={false} data={[{value: "todos", label: ui("Todos os status")}, ...statusProjetos.map(o=>({...o,label:ui(o.label)}))]} onChange={valor => {const proximo = comStatus(params, valor); proximo.delete("projeto"); proximo.delete("notificacao"); proximo.delete("validar"); proximo.delete("pagar"); proximo.delete("marco"); setParams(proximo);}}/></FiltrosTrabalho>}
            {alvoNotificacao && <Group gap="xs"><Text size="sm" c="dimmed">{focoValidacao ? ui("Entregas para validar") : focoPagamento ? ui("Pagamentos pendentes") : ui("Exibindo projeto selecionado.")}</Text><Button size="compact-xs" variant="subtle" onClick={limparAtalho}>{ui("Voltar à lista")}</Button></Group>}
            {carregando && <Carregamento/>}
            {erro && <Alert color="red">{ui(erro ?? "")}</Alert>}
            {!carregando && !erro && projetosVisiveis.length === 0 && <EstadoLista titulo={filtrosAtivos ? ui("Nenhum resultado") : ui("Nenhum projeto encontrado")} descricao={filtrosAtivos ? ui("Tente ajustar a pesquisa ou os filtros.") : ui("Não há projetos nesta seleção.")} acao={!alvoNotificacao && filtrosAtivos ? "Limpar filtros" : undefined} onAcao={limparFiltros}/>}

            {!carregando && !erro && !alvoNotificacao && projetosVisiveis.length > 0 && <TransicaoConteudo identidade={projetosVisiveis.map(p=>p.id).join("|")} className={`${classes.grade} funilador-lista-registros`}>
                {projetosVisiveis.map(projeto=><CartaoRegistro key={projeto.id} className={classes.card} tipo="projetos" estado={projeto.status}>
                    <div className={classes.cardTopo}><IconeModerno nome="projetos" tamanho={22}/><Text fw={650} className={`${classes.quebra} funilador-registro-titulo`}>{projeto.titulo}</Text><Badge variant="light" color={statusProjeto[projeto.status].color}>{ui(statusProjeto[projeto.status].label)}</Badge></div>
                    <Text size="sm" c="dimmed" lineClamp={2} className={`${classes.quebra} funilador-registro-descricao`}>{projeto.descricao}</Text>
                    <div className={classes.dados}><div><Text size="xs" c="dimmed">{ui("Valor acordado")}</Text><Text size="sm" fw={500}>{<NumeroModerno valor={projeto.valorAcordado} moeda codigoMoeda={projeto.moeda ?? "BRL"}/>}</Text></div><div><Text size="xs" c="dimmed">{ui("Prazo acordado")}</Text><Text size="sm" fw={500}>{formatarPrazo(projeto.prazoAcordado)}</Text></div></div>
                    {expressivo ? <ProgressoCartaoExpressivo valor={projeto.progresso}/> : <><Group justify="space-between"><Text size="xs" c="dimmed">{ui("Progresso")}</Text><Text size="xs">{projeto.progresso == null ? ui("Não definido") : <NumeroModerno valor={projeto.progresso} percentual/>}</Text></Group>{projeto.progresso != null && <ProgressoModerno valor={projeto.progresso}/>}</>}
                    <div className={classes.cardAcoes}>{projeto.entregasPendentes > 0 && <Button size="xs" color="yellow" variant="light" onClick={()=>abrirValidacao(projeto.id)}>{ui("Validar (")}{projeto.entregasPendentes})</Button>}<Button className="funilador-abrir-cartao funilador-acao-compacta" aria-label={`Ver projeto ${projeto.titulo}`} size="xs" variant="light" onClick={()=>abrirProjeto(projeto.id)}><span>{ui("Ver projeto")}</span> <IconeModerno nome="abrir" tamanho={15}/></Button></div>
                </CartaoRegistro>)}
            </TransicaoConteudo>}
            {!carregando && !erro && !!alvoNotificacao && projetosVisiveis.map((projeto) => (
                <Card key={projeto.id} withBorder padding="md">
                    <Stack gap="xs">
                        <Group justify="space-between">
                            <Text fw={600} style={{overflowWrap: "anywhere", minWidth: 0}}>{projeto.titulo}</Text>
                            <Badge color={statusProjeto[projeto.status].color}>{ui(statusProjeto[projeto.status].label)}</Badge>
                        </Group>

                        {focoValidacao || focoPagamento ? <>
                            <MarcosProjeto key={`${projeto.id}-${focoValidacao ? "validacao" : "pagamento"}-${focoMarco ?? "todos"}-${eventoNotificacao ?? "direto"}`} projeto={projeto} lado="cliente" onAtualizado={atualizarMarcos} focoValidacao={focoValidacao} focoPagamento={focoPagamento} focoMarco={focoMarco}/>
                            <Button size="xs" variant="subtle" onClick={sairValidacao}>{ui("Ver todos os dados do projeto")}</Button>
                        </> : <>
                            {projeto.entregasPendentes > 0 && <Button size="sm" color="yellow" variant="light" onClick={() => abrirValidacao(projeto.id)}>{ui("Validar entregas (")}{projeto.entregasPendentes})</Button>}
                            <TextoExpansivel texto={projeto.descricao} linhas={5}/>
                            <ResumoProjeto projeto={projeto}/>
                            <MarcosProjeto key={projeto.id} projeto={projeto} lado="cliente" onAtualizado={atualizarMarcos}/>
                            <Text size="xs" c="dimmed">{ui("Criado em:")}{" "}{new Date(projeto.criadaEm).toLocaleString(regiaoInterface())}</Text>
                            <Text size="xs" c="dimmed">{ui("Última atualização:")}{" "}{new Date(projeto.atualizadaEm).toLocaleString(regiaoInterface())}</Text>
                        </>}
                        <Group justify="flex-end"><Button size="xs" variant="light" onClick={() => navigate(`/portal/mensagens?projeto=${encodeURIComponent(projeto.id)}`, {state: {voltarPara: location.pathname + location.search}})}>{ui("Conversa do projeto")}</Button></Group>
                    </Stack>
                </Card>
            ))}

        </Stack>
    );
}
