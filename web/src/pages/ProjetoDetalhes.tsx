import { ReferenciasProjeto } from "../components/ReferenciasProjeto";
import { useInterface, regiaoInterface } from "../i18n/interface";
import { apiFetch } from "../lib/api-fetch";
import { useExpressivo } from "../lib/contextoAparencia";
import { celebrarProjeto } from "../lib/celebrarProjeto";
import { NumeroModerno } from "../components/InteracaoModerna";
import { IconeModerno } from "../components/AcabamentoModerno";
import { toast } from "../lib/toasts";
import { AbasNavegacao } from "../components/NavegacaoPainel";
import { formatarPrazo } from "../lib/comercial";
import classes from "../styles/Trabalho.module.css";
import estrutura from "../styles/Estrutura.module.css";
import { Carregamento } from "../components/Carregamento";
import { MarcosProjeto } from "../components/MarcosProjeto";
import type { ResumoMarcos } from "../components/MarcosProjeto";
import { DadosComerciaisProjeto } from "../components/DadosComerciaisProjeto";
import type { DadosProjetoAdmin } from "../lib/comercial";

import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { caminhoMensagens, destinoRetorno, registrarOrigem, estadoRetorno } from "../lib/navegacaoContextual";
import { Alert, Badge, Button, Card, Group, Stack, Text, Title, Modal, Textarea, TextInput, Select, Tabs } from "@mantine/core";

type Projeto = DadosProjetoAdmin & {
    id: string;
    clienteId: string;
    clienteNome: string;
    solicitacaoId: string | null;
    titulo: string;
    descricao: string;
    status: "planejado" | "em_andamento" | "concluido" | "cancelado";
    criadaEm: string;
    atualizadaEm: string;
    arquivadaEm: string | null;
};

const nomesStatus: Record<Projeto["status"], string> = {
    planejado: "Planejado",
    em_andamento: "Em andamento",
    concluido: "Concluído",
    cancelado: "Cancelado",
};

const coresStatus: Record<Projeto["status"], string> = {
    planejado: "violet",
    em_andamento: "blue",
    concluido: "green",
    cancelado: "red",
};

export function ProjetoDetalhes() {
    const ui = useInterface();
    const expressivo=useExpressivo();
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const voltarPara = destinoRetorno(location.state, "/projetos");
    const origemAnterior = estadoRetorno(location.state)?.estadoAnterior;
    const rotuloVoltar = voltarPara.startsWith("/clientes/") ? "Voltar ao cliente" : voltarPara === "/" ? "Voltar à visão geral" : voltarPara.startsWith("/financeiro") ? "Voltar ao financeiro" : "Voltar aos projetos";

    const contextoAtual = JSON.stringify([id, location.search]);
    const abaInicial = new URLSearchParams(location.search).has("marco") ? "marcos" : "geral";
    const [contextoAba, setContextoAba] = useState(contextoAtual);
    const [aba, setAba] = useState<string | null>(abaInicial);
    // Reinicia apenas a aba ao trocar de projeto ou de parâmetros da URL.
    if (contextoAba !== contextoAtual) {
        setContextoAba(contextoAtual);
        setAba(abaInicial);
    }
    const [projeto, setProjeto] = useState<Projeto | null>(null);
    const atualizarMarcos = useCallback((dados: ResumoMarcos) => setProjeto(anterior => anterior && anterior.id === dados.id ? {...anterior, progresso: dados.progresso, modoProgresso: dados.modoProgresso, atualizadaEm: dados.atualizadaEm, valorAcordado: dados.valorAcordado, prazoAcordado: dados.prazoAcordado, moeda: dados.moeda ?? anterior.moeda, moedaBloqueada:dados.moedaBloqueada??anterior.moedaBloqueada} : anterior), []);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);

    const [editando, setEditando] = useState(false);
    const [tituloEdicao, setTituloEdicao] = useState("");
    const [descricaoEdicao, setDescricaoEdicao] = useState("");
    const [salvando, setSalvando] = useState(false);
    const [erroEdicao, setErroEdicao] = useState<string | null>(null);

    const [confirmarArquivamento, setConfirmarArquivamento] = useState(false);
    const [processandoArquivo, setProcessandoArquivo] = useState(false);
    const [erroArquivo, setErroArquivo] = useState<string | null>(null);
    const [alterandoStatus, setAlterandoStatus] = useState(false);
    const [erroStatus, setErroStatus] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();

        async function carregarProjeto() {
            setCarregando(true);
            setErro(null);

            try {
                if (!id) {
                    throw new Error("ID do projeto não informado");
                }

                const resposta = await apiFetch(`/api/projetos/${id}`, { signal: controller.signal, });

                if (!resposta.ok) {
                    throw new Error("não foi possível buscar o projeto");
                }

                const dados: Projeto = await resposta.json();
                setProjeto(dados);
            } catch (erroRecebido) {
                if (!controller.signal.aborted) {
                    console.error(erroRecebido);
                    setErro("não foi possível carregar o projeto");
                }
            } finally {
                if (!controller.signal.aborted) {
                    setCarregando(false);
                }
            }
        }

        void carregarProjeto();

        return () => controller.abort();
    }, [id]);


    function abrirEdicao() {
        if (!projeto || projeto.arquivadaEm) return;

        setTituloEdicao(projeto.titulo);
        setDescricaoEdicao(projeto.descricao);
        setErroEdicao(null);
        setEditando(true);
    }

    async function salvarEdicao() {
        if (!projeto) return;

        if (!tituloEdicao.trim() || !descricaoEdicao.trim()) {
            setErroEdicao("Preencha o título e a descrição");
            return;
        }

        setSalvando(true);
        setErroEdicao(null);

        try {
            const resposta = await apiFetch(`/api/projetos/${projeto.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json", },
                body: JSON.stringify({
                    titulo: tituloEdicao.trim(),
                    descricao: descricaoEdicao.trim(),
                }),
            });

            if (!resposta.ok) {
                throw new Error("Falha ao salvar alterações");
            }

            const dados: Pick<
                Projeto,
                "id" | "titulo" | "descricao" | "atualizadaEm"
            > = await resposta.json();

            setProjeto((anterior) =>
                anterior ? { ...anterior, ...dados } : anterior
            );

            setEditando(false);
            toast.mostrar("sucesso", {titulo:"Projeto atualizado", mensagem:"As alterações foram salvas."});
        } catch (erro) {
            console.error(erro);
            setErroEdicao("Não foi possível salvar as alterações");
        } finally {
            setSalvando(false);
        }
    }


    async function alterarArquivamento(acao: "arquivar" | "restaurar") {
        if (!projeto || processandoArquivo) return;

        setProcessandoArquivo(true);
        setErroArquivo(null);

        try {
            const resposta = await apiFetch(`/api/projetos/${projeto.id}/${acao}`,{ method: "PATCH" });

            if (!resposta.ok) {
                throw new Error("Falha ao alterar arquivamento");
            }

            const dados: Pick< Projeto, "id" | "arquivadaEm" | "atualizadaEm"> = await resposta.json();

            setProjeto((anterior) =>
            anterior ? {
                    ...anterior,
                    arquivadaEm: dados.arquivadaEm,
                    atualizadaEm: dados.atualizadaEm,
                } : anterior
            );

            setConfirmarArquivamento(false);
            toast.mostrar("sucesso", {titulo:acao === "arquivar" ? "Projeto arquivado" : "Projeto restaurado", mensagem:"A lista de projetos foi atualizada."});
    } catch (erro) {
        console.error(erro);
        setErroArquivo("Não foi possível concluir a operação.");
    } finally {
            setProcessandoArquivo(false);
        }
    }



    async function alterarStatus(status: Projeto["status"]) {
        if (!projeto || projeto.arquivadaEm || alterandoStatus || processandoArquivo || projeto.status === status) return;
        setAlterandoStatus(true);
        setErroStatus(null);
        try {
            const resposta = await apiFetch(`/api/projetos/${projeto.id}/status`, {method: "PATCH", headers: {"Content-Type": "application/json"}, body: JSON.stringify({status})});
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.erro ?? "Não foi possível atualizar o status.");
            setProjeto(anterior => anterior && anterior.id === dados.id ? {...anterior, status: dados.status, atualizadaEm: dados.atualizadaEm} : anterior);
            toast.mostrar("sucesso", {titulo:"Status atualizado", mensagem:"O status do projeto foi salvo."});
            if (dados.status === "concluido" && projeto.status !== "concluido") celebrarProjeto();
        } catch (e) {setErroStatus(e instanceof Error ? e.message : "Falha ao atualizar status.");}
        finally {setAlterandoStatus(false);}
    }

    if (carregando) {
        return <Carregamento tipo="detalhes" quantidade={3}/>;
    }

    if (erro || !projeto) {
        return (
            <Stack>
                <Alert color="red">
                    {erro ?? ui("Projeto não encontrado")}
                </Alert>
                <Button variant="light" onClick={() => navigate(voltarPara, {state: origemAnterior})}>
                    {ui(rotuloVoltar)}
                </Button>
            </Stack>
        );
    }

    return (
        <Stack gap="md" className={classes.pagina}>

            <Modal opened={editando} onClose={() => { if (!salvando) setEditando(false);}} title={ui("Editar projeto")} centered closeOnEscape={!salvando}closeOnClickOutside={!salvando} withCloseButton={!salvando}>
                <Stack gap="md">
                    <TextInput label={ui("Título")} required value={tituloEdicao} onChange={(event) => setTituloEdicao(event.currentTarget.value)}/>
                    <Textarea label={ui("Descrição")} required autosize minRows={4} maxRows={10} value={descricaoEdicao} onChange={(event) => setDescricaoEdicao(event.currentTarget.value)}/> {erroEdicao && (<Alert color="red">{ui(erroEdicao ?? "")}</Alert>)}

                    <Group justify="flex-end">
                        <Button variant="default" disabled={salvando} onClick={() => setEditando(false)}>{ui("Cancelar")}</Button>
                        <Button loading={salvando} onClick={() => void salvarEdicao()}>{ui("Salvar alterações")}</Button>
                    </Group>
                </Stack>
            </Modal>
            <Modal opened={confirmarArquivamento} onClose={() => {if (!processandoArquivo) {setConfirmarArquivamento(false);}}} title={ui("Arquivar projeto")} centered closeOnEscape={!processandoArquivo}closeOnClickOutside={!processandoArquivo} withCloseButton={!processandoArquivo}>
                <Stack gap="md">
                    <Text size="sm">{ui("Deseja arquivar este projeto? Ele deixará de aparecer na lista principal, mas suas informações serão preservadas.")}{" "}</Text>
                        {erroArquivo && (<Alert color="red">{ui(erroArquivo ?? "")}</Alert>)}
                        <Group justify="flex-end">
                            <Button variant="default" disabled={processandoArquivo} onClick={() => setConfirmarArquivamento(false)}>{ui("Voltar")}</Button>
                            <Button color="gray" loading={processandoArquivo} onClick={() => void alterarArquivamento("arquivar")}>{ui("Confirmar arquivamento")}</Button>
                        </Group>
                </Stack>
            </Modal>
            <Group justify="space-between" align="start" className="funilador-projeto-hero" data-ex-estado={projeto.arquivadaEm ? "arquivado" : projeto.status}>
                {expressivo && !projeto.arquivadaEm && projeto.status === "em_andamento" && projeto.progresso != null && Number.isFinite(projeto.progresso) && <span className="ex-hero-progress-fill" aria-hidden="true" style={{width:`${Math.max(0,Math.min(100,projeto.progresso))}%`}}><span/></span>}
                <Stack gap="xs" style={{ minWidth: 0, flex: "1 1 220px" }}>
                    <Button variant="subtle" size="xs" style={{alignSelf: "flex-start"}} onClick={() => navigate(voltarPara, {state: origemAnterior})}> ← {ui(rotuloVoltar)}</Button>
                    <Group gap="sm" wrap="nowrap" className="funilador-projeto-identidade"><IconeModerno nome="projetos" tamanho={30}/><Stack gap={3} miw={0}><Text size="xs" className="funilador-sobretitulo">{ui("Projeto ·")}{" "}{ui(nomesStatus[projeto.status])}</Text><Title order={1} className={estrutura.heading} style={{ overflowWrap: "anywhere" }}>{projeto.titulo}</Title>{expressivo && <span className="ex-hero-progresso-label">{projeto.progresso == null ? ui("Progresso não definido") : <>{ui("Progresso ·")}{" "}<strong><NumeroModerno valor={projeto.progresso} percentual/></strong></>}</span>}</Stack></Group>
                </Stack>

                {expressivo ? <div className="ex-projeto-controles">
                <Group gap="xs" wrap="wrap" className="funilador-projeto-acoes">
                    <Button size="xs" onClick={() => navigate(caminhoMensagens(projeto.clienteId, projeto.id), {state: {...registrarOrigem(`/projetos/${projeto.id}`, location.state), projetoArquivado: !!projeto.arquivadaEm}})}>{ui("Conversa do projeto")}</Button>
                    {!projeto.arquivadaEm && (<Button size="xs" variant="light" onClick={abrirEdicao}>{ui("Editar")}</Button>)}
                    {projeto.arquivadaEm ? (<Button size="xs" variant="light" color="green" loading={processandoArquivo} onClick={() => void alterarArquivamento("restaurar")}>{ui("Restaurar")}</Button>) : (<Button size="xs" variant="light" color="gray" disabled={alterandoStatus} onClick={() => {setErroArquivo(null); setConfirmarArquivamento(true);}}>{ui("Arquivar")}</Button>)}
                </Group>
                <Group gap="xs" wrap="wrap" className="ex-projeto-status" data-ex-estado={projeto.arquivadaEm ? "arquivado" : projeto.status}>
                    {projeto.arquivadaEm && (<Badge color="gray">{ui("Arquivado")}</Badge>)}
                    {projeto.arquivadaEm ? <Badge color={coresStatus[projeto.status]}>{ui(nomesStatus[projeto.status])}</Badge> : <Select aria-label={ui("Status do projeto")} size="xs" w={150} allowDeselect={false} value={projeto.status} disabled={alterandoStatus || processandoArquivo || confirmarArquivamento} data={Object.entries(nomesStatus).map(([value, label]) => ({value, label:ui(label)}))} onChange={valor => {if (valor === "planejado" || valor === "em_andamento" || valor === "concluido" || valor === "cancelado") void alterarStatus(valor);}}/>}
                </Group>
                </div> : <Group gap="xs" wrap="wrap" className="funilador-projeto-acoes">
                    <Button size="xs" onClick={() => navigate(caminhoMensagens(projeto.clienteId, projeto.id), {state: {...registrarOrigem(`/projetos/${projeto.id}`, location.state), projetoArquivado: !!projeto.arquivadaEm}})}>{ui("Conversa do projeto")}</Button>
                    {projeto.arquivadaEm && (<Badge color="gray">{ui("Arquivado")}</Badge>)}
                    {projeto.arquivadaEm ? <Badge color={coresStatus[projeto.status]}>{ui(nomesStatus[projeto.status])}</Badge> : <Select aria-label={ui("Status do projeto")} size="xs" w={150} allowDeselect={false} value={projeto.status} disabled={alterandoStatus || processandoArquivo || confirmarArquivamento} data={Object.entries(nomesStatus).map(([value, label]) => ({value, label:ui(label)}))} onChange={valor => {if (valor === "planejado" || valor === "em_andamento" || valor === "concluido" || valor === "cancelado") void alterarStatus(valor);}}/>}
                    {!projeto.arquivadaEm && (<Button size="xs" variant="light" onClick={abrirEdicao}>{ui("Editar")}</Button>)}
                    {projeto.arquivadaEm ? (<Button size="xs" variant="light" color="green" loading={processandoArquivo} onClick={() => void alterarArquivamento("restaurar")}>{ui("Restaurar")}</Button>) : (<Button size="xs" variant="light" color="gray" disabled={alterandoStatus} onClick={() => {setErroArquivo(null); setConfirmarArquivamento(true);}}>{ui("Arquivar")}</Button>)}
                </Group>}

            </Group>

            {erroStatus && <Alert color="red">{ui(erroStatus ?? "")}</Alert>}
            {erroArquivo && !confirmarArquivamento && (<Alert color="red">{ui(erroArquivo ?? "")}</Alert>)}
            
            <div className={`${classes.dados} funilador-projeto-metricas`}><div><IconeModerno nome="financeiro" tamanho={22}/><Text size="xs" c="dimmed">{ui("Valor acordado")}</Text><Text size="sm" fw={600}>{<NumeroModerno valor={projeto.valorAcordado} moeda codigoMoeda={projeto.moeda ?? "BRL"}/>}</Text></div><div><IconeModerno nome="calendario" tamanho={22}/><Text size="xs" c="dimmed">{ui("Prazo acordado")}</Text><Text size="sm" fw={600}>{formatarPrazo(projeto.prazoAcordado)}</Text></div><div><IconeModerno nome="grafico" tamanho={22}/><Text size="xs" c="dimmed">{ui("Progresso")}</Text><Text size="sm" fw={600}>{projeto.progresso == null ? ui("Não definido") : <NumeroModerno valor={projeto.progresso} percentual/>}</Text></div></div>
            <Tabs value={aba} onChange={setAba} keepMounted className={classes.pagina}>
                <AbasNavegacao className={classes.abas}><Tabs.Tab value="geral">{ui("Visão geral")}</Tabs.Tab><Tabs.Tab value="comercial">{ui("Dados comerciais")}</Tabs.Tab><Tabs.Tab value="marcos">{ui("Marcos e pagamentos")}</Tabs.Tab></AbasNavegacao>
                <Tabs.Panel value="geral" pt="sm"><Stack gap="sm">
            <Card withBorder padding="sm" className="funilador-projeto-info">
                <Stack gap="sm">
                    <Title order={4}>{ui("Informações gerais")}</Title>
                    <Group justify="space-between">
                        <Text c="dimmed"><IconeModerno nome="pessoa" tamanho={18}/>{ui("Cliente")}</Text>
                        <Button variant="subtle" size="sm" className={classes.clienteLongo} onClick={() => navigate(`/clientes/${projeto.clienteId}`, {state: registrarOrigem(`/projetos/${projeto.id}`, location.state)})}>{projeto.clienteNome}</Button>
                    </Group>

                    <Group justify="space-between">
                        <Text c="dimmed">{ui("Criado em")}</Text>
                        <Text>{new Date(projeto.criadaEm).toLocaleDateString(regiaoInterface())}</Text>
                    </Group>

                    <Group justify="space-between">
                        <Text c="dimmed">{ui("Última atualização")}</Text>
                        <Text>{new Date(projeto.atualizadaEm).toLocaleDateString(regiaoInterface())}</Text>
                    </Group>

                    <Group justify="space-between">
                        <Text c="dimmed">{ui("Origem")}</Text>
                        <Text size="sm">{projeto.solicitacaoId ? ui("Solicitação aprovada") : ui("Cadastro manual")}</Text>
                    </Group>
                </Stack>
            </Card>



            <Card withBorder padding="sm" className="funilador-projeto-escopo">
                <Stack gap="sm">
                    <Title order={4}>{ui("Descrição e escopo")}</Title>

                    <Text style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", }}>{projeto.descricao}</Text>
                </Stack>
            </Card>
                </Stack></Tabs.Panel>
                <Tabs.Panel value="comercial" pt="sm"><Stack gap="sm"><DadosComerciaisProjeto key={projeto.id} projeto={projeto} onSalvo={dados => setProjeto(anterior => anterior && anterior.id === dados.id ? {...anterior, ...dados} : anterior)}/>{aba === "comercial" && projeto.moeda === "USD" && <ReferenciasProjeto key={`${projeto.id}-${projeto.moeda}`} projetoId={projeto.id} arquivado={!!projeto.arquivadaEm}/>}</Stack></Tabs.Panel>
                <Tabs.Panel value="marcos" pt="sm"><MarcosProjeto key={`marcos-${projeto.id}-${new URLSearchParams(location.search).get("marco") ?? ""}`} projeto={projeto} onAtualizado={atualizarMarcos} focoMarco={new URLSearchParams(location.search).get("marco") ?? undefined}/></Tabs.Panel>
            </Tabs>
        </Stack>
    );
}
