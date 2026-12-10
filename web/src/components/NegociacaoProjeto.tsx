import { useInterface } from "../i18n/interface";
import { apiFetch } from "../lib/api-fetch";
import { useExpressivo } from "../lib/contextoAparencia";
import { NumeroModerno, ProgressoModerno } from "./InteracaoModerna";
import { CampoData } from "./CampoData";
import chat from "../styles/Chat.module.css";
import { useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Card, Group, Modal, Select, SimpleGrid, Stack, Text, Textarea, TextInput } from "@mantine/core";
import { Link } from "react-router";
import { formatarPrazo, formatarValor } from "../lib/comercial";

export type EstadoProposta = "pendente" | "aceita" | "recusada" | "contraproposta" | "retirada";
export type Proposta = {
    id: string; moeda?:"BRL"|"USD"; tipo: "marco" | "dados"; autorTipo: "admin" | "cliente"; titulo: string; descricao: string | null;
    valor: string | null; prazoEntrega: string | null; vencimento: string | null; novoTotal: string | null; novoPrazo: string | null;
    totalBase: string | null; prazoBase: string | null; status: EstadoProposta; marcoId: string | null; anteriorId: string | null;
};
type Edicao = {tipo: Proposta["tipo"]; titulo: string; descricao: string; valor: string; prazoEntrega: string; vencimento: string; novoTotal: string; novoPrazo: string};
type Contexto = {endpoint: string; lado: "admin" | "cliente"; onAlterado: () => void};
const estados: Record<EstadoProposta, string> = {pendente: "Aguardando resposta", aceita: "Aceita", recusada: "Recusada", contraproposta: "Contraproposta enviada", retirada: "Retirada"};
const cores: Record<EstadoProposta, string> = {pendente: "yellow", aceita: "green", recusada: "red", contraproposta: "blue", retirada: "gray"};

function novaEdicao(p?: Proposta): Edicao {
    return {tipo: p?.tipo ?? "marco", titulo: p?.titulo ?? "", descricao: p?.descricao ?? "", valor: p?.valor ?? "", prazoEntrega: p?.prazoEntrega ?? "", vencimento: p?.vencimento ?? "", novoTotal: p?.novoTotal ?? "", novoPrazo: p?.novoPrazo ?? ""};
}

async function enviarProposta(url: string, metodo: "POST" | "PATCH", corpo: unknown) {
    const resposta = await apiFetch(url, {method: metodo, headers: {"Content-Type": "application/json"}, body: JSON.stringify(corpo)});
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.erro ?? "Não foi possível concluir a operação");
}

//formulário de proposta e contraproposta
export function FormularioProposta({endpoint, lado, onAlterado, anterior, onFechar, projetoId}: Contexto & {anterior?: Proposta; projetoId?:string; onFechar: () => void}) {
    const ui = useInterface();
    const [edicao, setEdicao] = useState(() => novaEdicao(anterior));
    const [moeda,setMoeda]=useState<"BRL"|"USD"|null>(anterior ? anterior.moeda??"BRL" : null);
    useEffect(()=>{
        if(anterior || !projetoId)return;
        const ctrl=new AbortController();
        const prefix=lado==="admin"?"/api/projetos":"/api/me/projetos";
        void (async()=>{try {const r=await apiFetch(`${prefix}/${projetoId}/marcos`,{signal:ctrl.signal,cache:"no-store"});const d=await r.json();if(!r.ok||!(d.moeda==="BRL"||d.moeda==="USD"))throw new Error();if(!ctrl.signal.aborted)setMoeda(d.moeda);}catch{if(!ctrl.signal.aborted)setErro("Não foi possível consultar a moeda contratual.");}})();
        return ()=>ctrl.abort();
    },[anterior,projetoId,lado]);
    const [erro, setErro] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);
    const bloqueio = useRef(false);
    function alterar<K extends keyof Edicao>(campo: K, valor: Edicao[K]) {setEdicao(a => ({...a, [campo]: valor}));}
    async function salvar() {
        if (bloqueio.current || !moeda) return;
        bloqueio.current = true; setSalvando(true); setErro(null);
        try {
            const dados = {...edicao, moeda, valor: edicao.tipo === "marco" ? edicao.valor : "", prazoEntrega: edicao.tipo === "marco" ? edicao.prazoEntrega : "", vencimento: edicao.tipo === "marco" ? edicao.vencimento : ""};
            await enviarProposta(anterior ? `${endpoint}/${anterior.id}` : endpoint, anterior ? "PATCH" : "POST", anterior ? {acao: "contrapor", proposta: dados} : dados);
            onAlterado(); onFechar();
        } catch (e) {setErro(e instanceof Error ? e.message : "Falha ao enviar proposta");}
        finally {bloqueio.current = false; setSalvando(false);}
    }
    return <Modal opened onClose={() => {if (!salvando) onFechar();}} title={anterior ? ui("Enviar contraproposta") : ui("Nova proposta")} centered size="lg" classNames={{content: chat.modalProposta}} closeOnClickOutside={!salvando} closeOnEscape={!salvando} withCloseButton={!salvando}>
        <Stack gap="sm">
            <Text size="sm">{ui("Moeda contratual")}: {moeda??"—"}</Text>
            <Select label={ui("Tipo")} data={[{value: "marco", label: ui("Novo marco")}, {value: "dados", label: ui("Valor ou prazo do projeto")}]} value={edicao.tipo} allowDeselect={false} disabled={salvando || !!anterior} onChange={v => {if (v === "marco" || v === "dados") alterar("tipo", v);}}/>
            <TextInput label={ui("Título")} required maxLength={150} value={edicao.titulo} disabled={salvando} onChange={e => alterar("titulo", e.currentTarget.value)}/>
            <Textarea label={ui("Descrição")} autosize minRows={2} maxRows={6} maxLength={5000} value={edicao.descricao} disabled={salvando} onChange={e => alterar("descricao", e.currentTarget.value)}/>
            {edicao.tipo === "marco" && <fieldset className={chat.secaoProposta}><legend>{ui("Dados do marco")}</legend><Stack gap="sm"><TextInput label={ui("Valor do marco")} aria-label={`${ui("Valor do marco")} (${moeda??"—"})`} leftSection={<span className="funilador-moeda" aria-hidden="true">{moeda??"—"}</span>} leftSectionWidth={36} leftSectionPointerEvents="none" inputMode="decimal" maxLength={13} value={edicao.valor} disabled={salvando} onChange={e => alterar("valor", e.currentTarget.value)}/><SimpleGrid cols={{base: 1, sm: 2}} className={`${chat.datasProposta} funilador-campos-alinhados`}><CampoData label={ui("Prazo de entrega")} value={edicao.prazoEntrega} disabled={salvando} onChange={valor => alterar("prazoEntrega", valor)}/><CampoData label={ui("Vencimento do pagamento")} value={edicao.vencimento} disabled={salvando} onChange={valor => alterar("vencimento", valor)}/></SimpleGrid></Stack></fieldset>}
            <fieldset className={chat.secaoProposta}><legend>{ui("Alterações no projeto")}</legend><Stack gap="sm">
            <TextInput label={ui("Novo valor total do projeto")} aria-label={`${ui("Novo valor total do projeto")} (${moeda??"—"})`} leftSection={<span className="funilador-moeda" aria-hidden="true">{moeda??"—"}</span>} leftSectionWidth={36} leftSectionPointerEvents="none" description={ui("Deixe vazio para manter o valor atual")} inputMode="decimal" maxLength={13} value={edicao.novoTotal} disabled={salvando} onChange={e => alterar("novoTotal", e.currentTarget.value)}/>
            <CampoData label={ui("Novo prazo do projeto")} description={ui("Deixe vazio para manter o prazo atual")} value={edicao.novoPrazo} disabled={salvando} onChange={valor => alterar("novoPrazo", valor)}/>
            </Stack></fieldset>
            <Text size="xs" c="dimmed">{lado === "cliente" ? ui("A proposta depende do aceite da administração.") : ui("A proposta depende do aceite do cliente.")} {ui("Nenhum valor será alterado antes do aceite.")}</Text>
            {erro && <Alert color="red">{ui(erro ?? "")}</Alert>}
            <Group justify="flex-end"><Button variant="default" disabled={salvando} onClick={onFechar}>{ui("Cancelar")}</Button><Button loading={salvando} disabled={!moeda || !edicao.titulo.trim() || (edicao.tipo === "dados" && !edicao.novoTotal.trim() && !edicao.novoPrazo)} onClick={() => void salvar()}>{ui("Enviar proposta")}</Button></Group>
        </Stack>
    </Modal>;
}

//card dentro do histórico
export function CartaoProposta({proposta, endpoint, lado, somenteLeitura, onAlterado}: Contexto & {proposta: Proposta; somenteLeitura: boolean}) {
    const ui = useInterface();
    const [decisao, setDecisao] = useState<"aceitar" | "recusar" | "retirar" | null>(null);
    const [contrapor, setContrapor] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);
    const [resultado, setResultado] = useState<EstadoProposta | null>(null);
    const bloqueio = useRef(false);
    const status = proposta.status === "pendente" ? resultado ?? proposta.status : proposta.status;
    const propria = proposta.autorTipo === lado;
    async function confirmar() {
        if (!decisao || bloqueio.current) return;
        bloqueio.current = true; setSalvando(true); setErro(null);
        try {
            await enviarProposta(`${endpoint}/${proposta.id}`, "PATCH", {acao: decisao});
            setResultado(decisao === "aceitar" ? "aceita" : decisao === "recusar" ? "recusada" : "retirada");
            setDecisao(null); onAlterado();
        } catch (e) {setErro(e instanceof Error ? e.message : "Falha ao responder proposta"); onAlterado();}
        finally {bloqueio.current = false; setSalvando(false);}
    }
    return <Card className={chat.proposta} withBorder padding="sm" c="var(--mantine-color-text)" miw={0} style={{overflowWrap: "anywhere"}}><Stack gap="xs">
        <Group justify="space-between" gap="xs"><Text size="xs" fw={600}>{proposta.anteriorId ? ui("Contraproposta") : proposta.tipo === "marco" ? ui("Proposta de marco") : ui("Proposta comercial")}</Text><Badge color={cores[status]} variant="light" size="sm">{ui(estados[status])}</Badge></Group>
        <Text fw={600}>{proposta.titulo}</Text>
        {proposta.descricao && <Text size="sm" style={{whiteSpace: "pre-wrap"}}>{proposta.descricao}</Text>}
        {proposta.tipo === "marco" && <><Text size="sm">{ui("Valor do marco:")}{" "}{formatarValor(proposta.valor,proposta.moeda??"BRL")}</Text><Text size="xs" c="dimmed">{ui("Entrega:")}{" "}{formatarPrazo(proposta.prazoEntrega)} {ui("· Pagamento:")}{" "}{formatarPrazo(proposta.vencimento)}</Text></>}
        <Text size="sm">{ui("Valor total do projeto:")}{" "}{proposta.novoTotal !== null ? `${formatarValor(proposta.totalBase,proposta.moeda??"BRL")} → ${formatarValor(proposta.novoTotal,proposta.moeda??"BRL")}` : `${formatarValor(proposta.totalBase,proposta.moeda??"BRL")} (mantido)`}</Text>
        <Text size="sm">{ui("Prazo do projeto:")}{" "}{proposta.novoPrazo !== null ? `${formatarPrazo(proposta.prazoBase)} → ${formatarPrazo(proposta.novoPrazo)}` : `${formatarPrazo(proposta.prazoBase)} (mantido)`}</Text>
        {!somenteLeitura && status === "pendente" && <Group gap="xs">{propria ? <Button size="compact-xs" variant="subtle" color="gray" onClick={() => {setErro(null); setDecisao("retirar");}}>{ui("Retirar")}</Button> : <><Button size="compact-xs" color="green" onClick={() => {setErro(null); setDecisao("aceitar");}}>{ui("Aceitar")}</Button><Button size="compact-xs" variant="light" onClick={() => setContrapor(true)}>{ui("Contraproposta")}</Button><Button size="compact-xs" variant="subtle" color="red" onClick={() => {setErro(null); setDecisao("recusar");}}>{ui("Recusar")}</Button></>}</Group>}
        {decisao && <Modal opened onClose={() => {if (!salvando) setDecisao(null);}} title={decisao === "aceitar" ? ui("Aceitar proposta") : decisao === "recusar" ? ui("Recusar proposta") : ui("Retirar proposta")} centered closeOnClickOutside={!salvando} closeOnEscape={!salvando} withCloseButton={!salvando}><Stack gap="sm"><Text size="sm">{decisao === "aceitar" ? ui("Os termos exibidos serão aplicados ao projeto. Confirme se estão corretos.") : ui("A proposta será encerrada e ficará no histórico.")}</Text><Text fw={600}>{proposta.titulo}</Text>{erro && <Alert color="red">{ui(erro ?? "")}</Alert>}<Group justify="flex-end"><Button variant="default" disabled={salvando} onClick={() => setDecisao(null)}>{ui("Voltar")}</Button><Button loading={salvando} disabled={somenteLeitura || status !== "pendente"} color={decisao === "aceitar" ? "green" : "red"} onClick={() => void confirmar()}>{ui("Confirmar")}</Button></Group></Stack></Modal>}
        {contrapor && <FormularioProposta endpoint={endpoint} lado={lado} anterior={proposta} onAlterado={() => {setResultado("contraproposta"); onAlterado();}} onFechar={() => setContrapor(false)}/>}
    </Stack></Card>;
}

//consultar projeto sem sair da conversa
export function ResumoProjetoChat({projetoId, lado, onFechar}: {projetoId: string; lado: "admin" | "cliente"; onFechar: () => void}) {
    const ui = useInterface();
    const expressivo = useExpressivo();
    const [dados, setDados] = useState<{moeda?:"BRL"|"USD"; valorAcordado: string | null; prazoAcordado: string | null; totalPago: string; progresso: number | null; marcos: {id: string; titulo: string; status: string}[]} | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const endpoint = lado === "admin" ? `/api/projetos/${projetoId}/marcos` : `/api/me/projetos/${projetoId}/marcos`;
    useEffect(() => {
        const controller = new AbortController();
        async function carregar() {
            try {
                const resposta = await apiFetch(endpoint, {signal: controller.signal, cache: "no-store"});
                const resultado = await resposta.json();
                if (!resposta.ok) throw new Error(resultado.erro ?? "Projeto indisponível");
                if (!controller.signal.aborted) {setDados(resultado); setErro(null);}
            } catch (e) {if (!controller.signal.aborted) setErro(e instanceof Error ? e.message : "Falha ao carregar projeto");}
        }
        void carregar(); return () => controller.abort();
    }, [endpoint]);
    return <Modal opened onClose={onFechar} title={ui("Dados do projeto")} centered size={expressivo ? "xl" : undefined}><Stack gap={expressivo ? "lg" : "sm"}>{erro ? <Alert color="red">{ui(erro ?? "")}</Alert> : !dados ? <Text size="sm">{ui("Carregando...")}</Text> : expressivo ? <><div className="ex-resumo-projeto"><div><Text c="dimmed" size="xs">{ui("Valor acordado")}</Text><Text fw={800} size="xl"><NumeroModerno valor={dados.valorAcordado} moeda codigoMoeda={dados.moeda??"BRL"}/></Text></div><div><Text c="dimmed" size="xs">{lado === "admin" ? ui("Recebido") : ui("Total pago")}</Text><Text fw={800} size="xl"><NumeroModerno valor={dados.totalPago} moeda codigoMoeda={dados.moeda??"BRL"}/></Text></div><div><Text c="dimmed" size="xs">{ui("Prazo acordado")}</Text><Text fw={650}>{formatarPrazo(dados.prazoAcordado)}</Text></div><div><Text c="dimmed" size="xs">{ui("Marcos concluídos")}</Text><Text fw={800} size="xl">{dados.marcos.filter(m=>m.status==="concluido").length}/{dados.marcos.filter(m=>m.status!=="cancelado").length}</Text></div></div><Card withBorder><Stack gap="sm"><Group justify="space-between"><Text fw={700}>{ui("Progresso do projeto")}</Text><Text fw={800} size="xl"><NumeroModerno valor={dados.progresso} percentual/></Text></Group>{dados.progresso!=null&&<ProgressoModerno valor={dados.progresso}/>}</Stack></Card></> : <><Text size="sm">{ui("Valor acordado:")}{" "}{formatarValor(dados.valorAcordado,dados.moeda??"BRL")}</Text><Text size="sm">{ui("Prazo acordado:")}{" "}{formatarPrazo(dados.prazoAcordado)}</Text><Text size="sm">{lado === "admin" ? ui("Recebido") : ui("Total pago")}: {formatarValor(dados.totalPago,dados.moeda??"BRL")}</Text><Text size="sm">{ui("Progresso:")}{" "}{dados.progresso == null ? ui("Não definido") : `${dados.progresso}%`}</Text><Text size="sm">{ui("Marcos concluídos:")}{" "}{dados.marcos.filter(m => m.status === "concluido").length}/{dados.marcos.filter(m => m.status !== "cancelado").length}</Text></>}<Button component={Link} to={lado === "admin" ? `/projetos/${projetoId}` : `/portal/projetos?projeto=${projetoId}`} variant="light">{ui("Abrir projeto")}</Button></Stack></Modal>;
}
