import { diaFinanceiro } from "../lib/regionalizacao";
import { usePreferenciaFinanceira } from "../lib/preferenciaFinanceira";
import { PreviaCambioRecebimento, RevisarCambioRecebimento, ValorAvaliacaoRecebimento } from "../components/CambioRecebimento";
import { useInterface, regiaoInterface } from "../i18n/interface";
import { apiFetch } from "../lib/api-fetch";
import { lazy, Suspense } from "react";
import { useExpressivo } from "../lib/contextoAparencia";
import { useModerno } from "../hooks/useInteracaoModerna";
import { useMovimentoReduzido } from "../lib/contextoAparencia";
import { NumeroModerno, TransicaoConteudo } from "../components/InteracaoModerna";
import { IconeModerno, CabecalhoModerno, CartaoRegistro } from "../components/AcabamentoModerno";
import { toast } from "../lib/toasts";
import { CampoData, CampoMes } from "../components/CampoData";
import { DistribuicaoFinanceira, type GrupoFinanceiro } from "../components/GraficosFinanceiros";
import fin from "../styles/Financeiro.module.css";
import estrutura from "../styles/Estrutura.module.css";
import { EstadoLista } from "../components/EstadoLista";
import { Carregamento } from "../components/Carregamento";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Card, Group, Menu, Modal, Pagination, Select, SimpleGrid, Stack, Text, TextInput, Title, Tabs, Tooltip } from "@mantine/core";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { FinanceiroDashboard } from "../components/FinanceiroDashboard";
import { criarRelatorioCsv, type ItemCsv } from "../lib/csvFinanceiro";
import { ContextoMoedaResumo } from "../lib/contextoMoedaResumo";
import { equivalenteEmBRL, type VisaoFinanceira, type MoedaResumo } from "../lib/resumoMultimoeda";
import { useAtualizacaoPeriodica } from "../hooks/useAtualizacaoPeriodica";
import { useRelogio } from "../hooks/useRelogio";
import { formatarPrazo, formatarValor } from "../lib/comercial";
import { caminhoMensagens, registrarOrigem } from "../lib/navegacaoContextual";

import { IconChartBar, IconCalendarDue, IconReceipt, IconFileExport, IconLayoutDashboard, IconFilter, IconChevronDown } from "@tabler/icons-react";
import { abaFinanceira, categoriaFinanceira } from "../lib/abasFinanceiras";
import "../styles/FinanceiroCentral.css";
import { estadoVisualFinanceiro, percentualMarco } from "../lib/estadosFinanceiros";
import { IconCircleCheck, IconClock, IconAlertCircle, IconReceiptOff, IconCalendarDue as IconPrazo, IconCoin } from "@tabler/icons-react";
import { motion } from "motion/react";
const DistribuicoesMoedas = lazy(()=>import("../components/expressivo/DistribuicoesMoedas").then(m=>({default:m.DistribuicoesMoedas})));

const DispersaoPagamentos = lazy(()=>import("../components/expressivo/GraficosExpressivos").then(m=>({default:m.DispersaoPagamentos})));

type MoedaRegistros = MoedaResumo | "todas";
type Item = ItemCsv & {moeda:"BRL"|"USD";taxaEfetiva?:string|null;id:string; marcoId:string; projetoId:string; clienteId:string; marco:string; projeto:string; cliente:string; data:string|null; valor:string; categoria:string; arquivado:boolean; cobrancaIniciada:boolean; bloqueiaProgresso:boolean; status:string; projetoStatus:string; saldoDispensado:boolean; anuladoEm:string|null; valorMarco:string|null; recebido:string; ultimoLembrete:string|null};
type Opcao = {value:string; label:string};
type Detalhes = {moeda:MoedaRegistros;quantidade:number; total:string|null; totalBRL:string; totalUSD:string;totalHistoricoBRL?:string|null;totalEstimadoSemEfetivaBRL?:string|null;semEfetiva?:number;semReferencia?:number;totalComEstimativasBRL?:string|null;referenciasContingencia?:number; itens:Item[]; clientes:Opcao[]; projetos:(Opcao & {clienteId:string})[]; mes:string; porCliente?:GrupoFinanceiro[]; porProjeto?:GrupoFinanceiro[]};
type Operacao = {tipo:"cobrar"|"receber"|"lembrar"; item:Item; pagamentoId:string; valor:string; data:string; taxaEfetiva:string};
const filtros = [{value:"todos",label:"Todas as pendências"},{value:"agenda",label:"Agenda de vencimentos"},{value:"atrasado",label:"Pagamentos atrasados"},{value:"mes",label:"A receber neste mês"},{value:"futuro",label:"Recebimentos futuros"},{value:"sem_data",label:"Sem vencimento"},{value:"cobrados",label:"Cobrança iniciada"},{value:"nao_cobrados",label:"Cobrança não iniciada"},{value:"recebidos",label:"Histórico de recebimentos"},{value:"cancelados",label:"Marcos e projetos cancelados"}];
const hojeBR = diaFinanceiro;

export function Financeiro() {
    const ui = useInterface();
    const agora = useRelogio();
    const hoje = hojeBR(agora);
    const modernoDesktop = useModerno();
    const expressivo = useExpressivo();
    const reduzir = useMovimentoReduzido();
    const navigate = useNavigate();
    const location = useLocation();
    const [params, setParams] = useSearchParams();
    const aba = abaFinanceira(params.get("aba"), params.get("categoria"));
    const categoria = categoriaFinanceira(aba, params.get("categoria"));
    const registrosAtivos = aba === "a-receber" || aba === "extrato" || aba === "analise" || aba === "relatorios";
    const [filtrosAbertos,setFiltrosAbertos] = useState(false);
    const [idiomaRelatorio,setIdiomaRelatorio] = useState<"pt-BR"|"en">(()=>regiaoInterface()==="en-US"?"en":"pt-BR");
    const [publicoRelatorio,setPublicoRelatorio] = useState<"interno"|"cliente">("interno");
    const moeda:MoedaRegistros = params.get("moeda") === "USD" ? "USD" : params.get("moeda") === "BRL" ? "BRL" : "todas";
    const cliente = params.get("cliente") ?? "";
    const projeto = params.get("projeto") ?? "";
    const mes = params.get("mes") ?? hoje.slice(0,7);
    const inicio = params.get("inicio") ?? "";
    const fim = params.get("fim") ?? "";
    const periodoInvalido = !!inicio && !!fim && inicio > fim;
    const pagina = /^[1-9]\d{0,5}$/.test(params.get("pagina") ?? "") ? Number(params.get("pagina")) : 1;
    const consulta = `${new URLSearchParams({categoria, moeda, pagina:String(pagina), ...(cliente ? {cliente} : {}), ...(projeto ? {projeto} : {}), ...(categoria === "recebidos" ? {mes} : {}), ...(inicio ? {inicio} : {}), ...(fim ? {fim} : {})}).toString()}`;
    const [resultado,setResultado] = useState<{consulta:string;dados:Detalhes}|null>(null);
    const [erro,setErro] = useState<string|null>(null);
    const [operacao,setOperacao] = useState<Operacao|null>(null);
    const [erroOperacao,setErroOperacao] = useState<string|null>(null);
    const [salvando,setSalvando] = useState(false);
    const [revisao,setRevisao] = useState(0);
    const [repeticaoRegistros,setRepeticaoRegistros] = useState(0);
    const repetirRegistros = useRef(false);
    const [exportando,setExportando] = useState(false);
    const [erroExportacao,setErroExportacao] = useState<string|null>(null);
    const bloqueio = useRef(false);
    const detalhesRef = useRef<HTMLDivElement>(null);
    const focoInicial = useRef(params.has("categoria"));
    const preferencia=usePreferenciaFinanceira();
    const baseResumo:MoedaResumo=params.get("base")==="USD"?"USD":params.get("base")==="BRL"?"BRL":preferencia.valor.base;
    const visaoInicial:VisaoFinanceira=params.get("visao")==="consolidado"?"consolidado":params.get("visao")==="USD"?"USD":params.get("visao")==="BRL"?"BRL":preferencia.valor.visao;
    const dados = resultado?.consulta === consulta ? resultado.dados : null;
    const [atualizando, setAtualizando] = useState(false);
    const carregar = useCallback(async (signal:AbortSignal) => {
        if (periodoInvalido || !registrosAtivos) {setAtualizando(false); return;}
        setAtualizando(true);
        try {
            const resposta = await apiFetch(`/api/dashboard/financeiro/detalhes?${consulta}`, {signal,cache:"no-store"});
            const corpo = await resposta.json();
            if (!resposta.ok || corpo.moeda !== moeda || !Array.isArray(corpo.itens) || corpo.itens.some((i:Item)=>moeda==="todas"?!["BRL","USD"].includes(i.moeda):i.moeda!==moeda)) throw new Error(corpo.erro ?? "Não foi possível carregar os registros");
            if (!signal.aborted) {setResultado({consulta,dados:corpo});setErro(null);if (repetirRegistros.current) {repetirRegistros.current=false;setRepeticaoRegistros(v=>v+1);}}
        } catch(e) {if (!signal.aborted) {setErro(e instanceof Error ? e.message : "Não foi possível carregar os registros");repetirRegistros.current=false;}} finally {if (!signal.aborted) setAtualizando(false);}
    }, [consulta,periodoInvalido,moeda,registrosAtivos]);
    const atualizar = useAtualizacaoPeriodica(carregar,60000);
    useEffect(() => {
        if (!dados || !focoInicial.current || !registrosAtivos) return;
        focoInicial.current = false;
        detalhesRef.current?.focus({preventScroll:true});
        detalhesRef.current?.scrollIntoView({block:"start",behavior:modernoDesktop && !reduzir ? "smooth" : "auto"});
    }, [dados,modernoDesktop,reduzir,registrosAtivos,aba]);

    function trocarAba(nova:string|null) {
        if (!nova || nova === aba) return;
        const novos = new URLSearchParams({aba:nova,moeda,visao:visaoInicial,base:baseResumo});
        if (nova === "extrato" || nova === "relatorios") novos.set("categoria","recebidos");
        else if (nova === "a-receber" || nova === "analise") novos.set("categoria","todos");
        setErro(null);setErroExportacao(null);setFiltrosAbertos(false);focoInicial.current=false;
        setParams(novos);
    }
    function limparFiltros(){
        setParams(new URLSearchParams({aba,moeda:"todas",categoria:aba==="extrato"||aba==="relatorios"?"recebidos":"todos",visao:visaoInicial,base:baseResumo}));
        setErro(null);setErroExportacao(null);
    }
    function periodoRelatorio(ano:boolean){
        const novos=new URLSearchParams(params);
        novos.delete("pagina");novos.delete("mes");
        if(ano){novos.set("inicio",`${hoje.slice(0,4)}-01-01`);novos.set("fim",historico?hoje:`${hoje.slice(0,4)}-12-31`);}
        else {novos.set("inicio",`${hoje.slice(0,7)}-01`);novos.set("fim",historico?hoje:`${hoje.slice(0,7)}-${String(new Date(Number(hoje.slice(0,4)),Number(hoje.slice(5,7)),0).getDate()).padStart(2,"0")}`);}
        setErro(null);setErroExportacao(null);setParams(novos);
    }
    function alterar(chave:string, valor:string) {
        const novos = new URLSearchParams(params);
        if (valor) novos.set(chave,valor); else novos.delete(chave);
        if (chave !== "pagina") novos.delete("pagina");
        if (chave === "cliente" || chave === "moeda") novos.delete("projeto");
        if(chave === "moeda") novos.set("visao",visaoInicial);
        if (chave === "categoria" || chave === "mes") {novos.delete("inicio");novos.delete("fim");}
        setErroExportacao(null);
        setErro(null);
        setParams(novos);
    }
    function mudarVisao(visao:VisaoFinanceira,base:MoedaResumo){
        const novos=new URLSearchParams(params);
        novos.set("visao",visao);novos.set("base",base);
        setParams(novos);
    }
    function selecionar(valor:string, periodo?:{mes?:string;inicio?:string;fim?:string}, moedaOriginal:MoedaRegistros=moeda) {
        //cards do resumo geral sempre consultam todos os clientes e projetos
        const novos = new URLSearchParams({aba:valor==="recebidos"?"extrato":"a-receber",categoria:valor,moeda:moedaOriginal});
        novos.set("visao",visaoInicial);
        novos.set("base",baseResumo);
        if (periodo?.mes) novos.set("mes",periodo.mes);
        if (periodo?.inicio) novos.set("inicio",periodo.inicio);
        if (periodo?.fim) novos.set("fim",periodo.fim);
        focoInicial.current=novos.toString()!==params.toString();
        setParams(novos);
        setErro(null);setErroExportacao(null);
        detalhesRef.current?.focus({preventScroll:true});
        detalhesRef.current?.scrollIntoView({block:"start",behavior:modernoDesktop && !reduzir ? "smooth" : "auto"});
    }
    function filtrarGrupo(tipo:"cliente"|"projeto", id:string, moedaGrupo?:MoedaResumo) {
        const novos = new URLSearchParams(params);
        if(aba==="analise") novos.set("aba",categoria==="recebidos"?"extrato":"a-receber");
        if(moedaGrupo)novos.set("moeda",moedaGrupo);
        novos.delete("pagina");
        if (tipo === "cliente") {novos.set("cliente",id);novos.delete("projeto");}
        else {novos.set("projeto",id);}
        setErro(null);setErroExportacao(null);focoInicial.current=true;setParams(novos);
    }
    async function exportarCsv() {
        if (exportando || periodoInvalido || (aba==="relatorios" && publicoRelatorio==="cliente" && !cliente)) return;
        setExportando(true);setErroExportacao(null);
        try {
            const resposta = await apiFetch(`/api/dashboard/financeiro/detalhes?${consulta}&exportar=true`,{cache:"no-store"});
            const corpo = await resposta.json();
            if (!resposta.ok) throw new Error(corpo.erro ?? "Não foi possível exportar");
            const dados = corpo as Detalhes;
            if (dados.moeda!==moeda || dados.itens.some(i=>moeda==="todas"?!["BRL","USD"].includes(i.moeda):i.moeda!==moeda) || dados.itens.length !== dados.quantidade) throw new Error("A exportação não contém todos os registros");
            const externo = aba==="relatorios" && publicoRelatorio==="cliente";
            if (externo && dados.itens.some(i=>i.clienteId!==cliente)) throw new Error("A exportação contém registros de outro cliente.");
            const texto = criarRelatorioCsv(dados.itens,categoria==="recebidos",aba==="relatorios"?idiomaRelatorio:regiaoInterface()==="en-US"?"en":"pt-BR",externo);
            const url = URL.createObjectURL(new Blob(["\uFEFF",texto],{type:"text/csv;charset=utf-8"}));
            const link = document.createElement("a");link.href=url;link.download=`funilador-${externo?"cliente":"interno"}-${categoria}-${moeda}-${aba==="relatorios"?idiomaRelatorio:regiaoInterface()==="en-US"?"en":"pt-BR"}-${hojeBR()}.csv`;
            document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
            toast.mostrar("sucesso", {titulo:"CSV preparado", mensagem:"O download dos registros foi solicitado."});
        } catch(e) {setErroExportacao(e instanceof Error ? e.message : "Não foi possível exportar");}
        finally {setExportando(false);}
    }
    function abrir(item:Item, conversa = false) {
        const destino = conversa ? caminhoMensagens(item.clienteId,item.projetoId) : `/projetos/${item.projetoId}?marco=${item.marcoId}`;
        navigate(destino,{state:{...registrarOrigem(location.pathname + location.search,location.state), ...(conversa ? {projetoArquivado:item.arquivado} : {})}});
    }
    function iniciar(item:Item,tipo:Operacao["tipo"]) {
        setErroOperacao(null);
        setOperacao({tipo,item,pagamentoId:crypto.randomUUID(),valor:item.valor,data:hojeBR(),taxaEfetiva:""});
    }
    async function confirmar() {
        if (!operacao || bloqueio.current) return;
        bloqueio.current = true;setSalvando(true);setErroOperacao(null);
        const {item,tipo,pagamentoId,valor,data} = operacao;
        try {
            const resposta = await apiFetch(`/api/projetos/${item.projetoId}/marcos/${item.marcoId}/${tipo === "cobrar" ? "cobranca" : tipo === "lembrar" ? "lembretes" : "pagamentos"}`,{
                method:tipo === "cobrar" ? "PATCH" : "POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(tipo === "receber" ? {pagamentoId,valor,recebidoEm:data,moeda:item.moeda,taxaEfetiva:operacao.taxaEfetiva} : {})});
            const corpo = await resposta.json();
            if (!resposta.ok) throw new Error(corpo.erro ?? "Não foi possível concluir a operação");
            setOperacao(null);
            toast.mostrar("sucesso", {titulo:tipo === "cobrar" ? "Cobrança iniciada" : tipo === "lembrar" ? "Lembrete enviado" : "Pagamento registrado", mensagem:tipo === "lembrar" ? (corpo.conversa ? "Notificação enviada no portal e na conversa." : "Notificação enviada no portal.") : "Os registros financeiros foram atualizados."});
            setRevisao(v=>v+1);atualizar();
        } catch(e) {setErroOperacao(e instanceof Error ? e.message : "Não foi possível concluir a operação");}
        finally {bloqueio.current=false;setSalvando(false);}
    }
    const historico = categoria === "recebidos";
    const totalPaginas = Math.max(1,Math.ceil((dados?.quantidade ?? 0)/25));
    const opcoes = resultado?.dados.moeda === moeda ? resultado.dados : undefined;
    return <Stack gap="md" className={`${fin.pagina} fc-pagina`}>
        <CabecalhoModerno titulo={ui("Financeiro")} descricao={ui("Acompanhe recebimentos, previsões e cobranças.")} secao={ui("Gestão financeira")} icone="financeiro" classeTitulo={estrutura.heading} original={<Stack gap={2}><Title order={1} className={estrutura.heading}>{ui("Financeiro")}</Title><Text c="dimmed">{ui("Acompanhe recebimentos, previsões e cobranças.")}</Text></Stack>}/>
        <Tabs value={aba} onChange={trocarAba} className="fc-tabs" keepMounted={false}>
            <Tabs.List aria-label={ui("Áreas financeiras")} className="fc-tabs-list">
                {([{id:"geral",nome:"Visão geral",Icon:IconLayoutDashboard},{id:"a-receber",nome:"A receber",Icon:IconCalendarDue},{id:"extrato",nome:"Extrato",Icon:IconReceipt},{id:"analise",nome:"Análise",Icon:IconChartBar},{id:"relatorios",nome:"Relatórios",Icon:IconFileExport}] as const).map(({id,nome,Icon})=><Tabs.Tab key={id} value={id} leftSection={<Icon size={19} aria-hidden="true"/>}>{ui(nome)}</Tabs.Tab>)}
            </Tabs.List>
            <Tabs.Panel value={aba} pt="sm">
            <Stack key={aba} gap="md" className="fc-area" data-area={aba}>
            <div key={aba} className="fc-intro"><Text fw={700}>{ui(({geral:"Seu financeiro agora", "a-receber":"O que falta receber", extrato:"O que já entrou", analise:"Entenda a evolução", relatorios:"Documente suas operações"} as const)[aba])}</Text><Text size="xs" c="dimmed">{ui(({geral:"Acompanhe o mês e a previsão sem misturar moedas.", "a-receber":"Controle vencimentos, cobranças e saldos originais.", extrato:"Consulte pagamentos e anulações pela data de recebimento.", analise:"Compare períodos, composição e concentração por cliente ou projeto.", relatorios:"Escolha o período, os dados e o público antes de exportar."} as const)[aba])}</Text></div>
            <FinanceiroDashboard completo ativo={aba==="geral"||aba==="analise"} secao={aba==="analise"?"analise":"geral"} onSelecionar={selecionar} revisao={revisao} visaoInicial={visaoInicial} baseInicial={baseResumo} onVisaoChange={mudarVisao}/>
            {registrosAtivos &&         <Card withBorder padding="sm" className="funilador-financeiro-registros"><Stack gap="sm" ref={detalhesRef} style={{scrollMarginTop:90}} tabIndex={-1}>
            <Group justify="space-between"><Title order={3}>{ui(aba==="relatorios"?"Configurar relatório":aba==="analise"?"Distribuição da seleção":historico?"Histórico de recebimentos":"Contas a receber")} <Badge variant="light" size="sm">{moeda==="todas"?ui("Todas"):moeda}</Badge></Title><Group gap="xs">{aba!=="relatorios" && aba!=="analise" && <Tooltip label={ui("Exporta todos os registros dos filtros atuais, não apenas esta página.")} multiline w={240} events={{hover:true,focus:true,touch:true}}><Button size="xs" variant="light" loading={exportando} disabled={!dados || periodoInvalido || !!erro} onClick={()=>void exportarCsv()}>{ui("Exportar CSV")}</Button></Tooltip>}<Button size="xs" variant="subtle" className="funilador-atualizar" loading={atualizando} disabled={periodoInvalido} leftSection={<IconeModerno nome="atualizar"/>} onClick={()=>{repetirRegistros.current=true;atualizar();}}>{ui("Atualizar")}</Button></Group></Group>
            <Text size="xs" c="dimmed">{ui("Valores originais, sem conversão. Os filtros não alteram os totais da visão geral.")}</Text>
            <Group justify="space-between" align="end" gap="xs" wrap="wrap" className="fc-filtros-principais">
            <SimpleGrid cols={{base:1,xs:2}} spacing="xs" className="fc-filtros-base">
                <Select label={ui("Moeda contratual")} data={[{value:"todas",label:ui("Todas")},{value:"BRL",label:"BRL"},{value:"USD",label:"USD"}]} value={moeda} allowDeselect={false} onChange={v=>alterar("moeda",v??"todas")}/>
                {aba!=="extrato"&&<Select label={ui(aba==="relatorios"?"Tipo de relatório":"Situação")} data={filtros.filter(o=>aba==="a-receber"?o.value!=="recebidos":aba==="relatorios"?["recebidos","todos","cancelados"].includes(o.value):["recebidos","todos","atrasado","futuro","mes","sem_data"].includes(o.value)).map(o=>({...o,label:ui(o.label)}))} value={categoria} allowDeselect={false} onChange={v=>alterar("categoria",v ?? "todos")}/>}
                </SimpleGrid>
                <Button size="xs" variant="light" leftSection={<IconFilter size={15}/>} rightSection={<IconChevronDown size={15} style={{transform:filtrosAbertos?"rotate(180deg)":undefined}}/>} aria-expanded={filtrosAbertos||aba==="relatorios"} onClick={()=>setFiltrosAbertos(v=>!v)} style={aba==="relatorios"?{display:"none"}:undefined}>{ui(filtrosAbertos?"Ocultar filtros":"Mais filtros")}</Button>
            </Group>
            {aba==="relatorios" && <SimpleGrid cols={{base:1,sm:2}} spacing="xs"><Select label={ui("Destino do relatório")} value={publicoRelatorio} allowDeselect={false} onChange={v=>setPublicoRelatorio(v==="cliente"?"cliente":"interno")} data={[{value:"interno",label:ui("Uso interno / contabilidade")},{value:"cliente",label:ui("Compartilhar com cliente")}]}/><Select label={ui("Idioma do documento")} value={idiomaRelatorio} allowDeselect={false} onChange={v=>setIdiomaRelatorio(v==="en"?"en":"pt-BR")} data={[{value:"pt-BR",label:"Português (Brasil)"},{value:"en",label:"English"}]}/></SimpleGrid>}
            {historico && !inicio && !fim && <div className="fc-mes"><CampoMes label={ui("Mês do recebimento")} value={mes} maxDate={hoje} onChange={v=>alterar("mes",v)}/></div>}
            {aba==="relatorios" && <Group gap="xs"><Text size="xs" fw={600}>{ui("Período rápido")}</Text><Button size="compact-xs" variant="light" onClick={()=>periodoRelatorio(false)}>{ui("Este mês")}</Button><Button size="compact-xs" variant="light" onClick={()=>periodoRelatorio(true)}>{ui("Este ano")}</Button></Group>}
            {(cliente||projeto||inicio||fim) && <Group gap={5} wrap="wrap">{cliente&&<Button size="compact-xs" variant="outline" onClick={()=>alterar("cliente","")} aria-label={ui("Remover filtro de cliente")}>{ui("Cliente")}: {opcoes?.clientes.find(c=>c.value===cliente)?.label??ui("Selecionado")} ×</Button>}{projeto&&<Button size="compact-xs" variant="outline" onClick={()=>alterar("projeto","")} aria-label={ui("Remover filtro de projeto")}>{ui("Projeto")}: {opcoes?.projetos.find(p=>p.value===projeto)?.label??ui("Selecionado")} ×</Button>}{inicio&&<Button size="compact-xs" variant="outline" onClick={()=>alterar("inicio","")} aria-label={ui("Remover data inicial")}>{ui("De")}: {formatarPrazo(inicio)} ×</Button>}{fim&&<Button size="compact-xs" variant="outline" onClick={()=>alterar("fim","")} aria-label={ui("Remover data final")}>{ui("Até")}: {formatarPrazo(fim)} ×</Button>}</Group>}
            {(filtrosAbertos||aba==="relatorios") && <SimpleGrid cols={{base:1,xs:2,lg:4}} spacing="xs" className="funilador-financeiro-filtros fc-filtros-avancados">
                <Select searchable clearable label={ui("Cliente")} placeholder={ui("Todos")} data={opcoes?.clientes ?? []} value={cliente || null} onChange={v=>alterar("cliente",v ?? "")}/>
                <Select searchable clearable label={ui("Projeto")} placeholder={ui("Todos")} data={opcoes?.projetos.filter(p=>!cliente || p.clienteId===cliente).map(p=>({value:p.value,label:p.label})) ?? []} value={projeto || null} onChange={v=>alterar("projeto",v ?? "")}/>
                <CampoData label={historico ? ui("Recebido a partir de") : ui("Vencimento a partir de")} value={inicio} maxDate={historico ? (fim && fim < hoje ? fim : hoje) : fim || undefined} onChange={v=>alterar("inicio",v)}/>
                <CampoData label={historico ? ui("Recebido até") : ui("Vencimento até")} value={fim} minDate={inicio || undefined} maxDate={historico ? hoje : undefined} onChange={v=>alterar("fim",v)}/>
            </SimpleGrid>}
            {categoria==="agenda" && <Text size="xs" c="dimmed">{ui("Agenda em ordem de vencimento. Sem datas selecionadas, mostra hoje e os próximos 29 dias.")}</Text>}
            {(inicio || fim) && <Text size="xs" c="dimmed">{ui("Intervalo inclusivo. Registros sem data não entram neste filtro.")}{historico ? ui(" O intervalo substitui o filtro mensal.") : ""}</Text>}
            {periodoInvalido && <Alert color="red">{ui("A data inicial deve ser anterior ou igual à final.")}</Alert>}
            {erroExportacao && <Alert color="red" withCloseButton onClose={()=>setErroExportacao(null)}>{ui(erroExportacao)}</Alert>}
            <Group className="fc-limpar-e-total" justify="space-between"><Button size="xs" variant="light" onClick={limparFiltros}>{ui("Limpar filtros")}</Button>{dados && <Stack gap={2} align="flex-end"><Text size="xs" c="dimmed">{historico ? ui("Total recebido (sem anulados)") : ui("Saldo total da seleção")} · {dados.quantidade} {ui("registros")}</Text>{moeda==="todas"?<Group gap="xs"><Text fw={700}><NumeroModerno valor={dados.totalBRL} moeda codigoMoeda="BRL" repeticao={repeticaoRegistros}/></Text><Text fw={700}><NumeroModerno valor={dados.totalUSD} moeda codigoMoeda="USD" repeticao={repeticaoRegistros}/></Text></Group>:<Text fw={700}><NumeroModerno valor={dados.total??"0"} moeda codigoMoeda={moeda} repeticao={repeticaoRegistros}/></Text>}</Stack>}</Group>
            {historico&&dados&&moeda!=="BRL"&&<div className="fc-extrato-total"><Group justify="space-between" wrap="wrap" gap={6}><Text size="sm" fw={600}>{ui("Total avaliado em BRL (inclui PTAX)")}{dados.semReferencia?` · ${ui("Parcial")}`:""}</Text><Text size="xl" fw={700}>{dados.semReferencia===dados.semEfetiva&&!!dados.semReferencia&&Number(dados.totalComEstimativasBRL)===0?"—":formatarValor(dados.totalComEstimativasBRL,"BRL")}</Text></Group><details className="fc-detalhes-discretos"><summary>{ui("Detalhes do câmbio")}</summary><Stack gap={6} mt="xs"><Text size="xs" c="dimmed">{ui("BRL original + USD pela taxa efetiva")}: {formatarValor(dados.totalHistoricoBRL,"BRL")}</Text>{!!dados.semEfetiva&&dados.semEfetiva!==dados.semReferencia&&<Text size="xs" c="dimmed">{ui("Avaliações pela PTAX")}: {dados.semEfetiva-(dados.semReferencia??0)} · {formatarValor(dados.totalEstimadoSemEfetivaBRL,"BRL")}</Text>}<Text size="xs" c="dimmed">{ui("Avaliação histórica, não conversão bancária comprovada.")}</Text></Stack></details>{!!dados.semReferencia&&<Text size="xs" c="orange">{ui("Sem referência disponível — pendente de revisão")}: {dados.semReferencia}</Text>}{!!dados.referenciasContingencia&&<Text size="xs" c="orange">{ui("Referência de contingência — pendente de revisão")}: {dados.referenciasContingencia}</Text>}</div>}
            {erro && <Alert color="red">{ui(erro ?? "")}{dados && ui(" · Última consulta disponível.")}</Alert>}
            {!dados && !erro && !periodoInvalido && <Carregamento texto={ui("Carregando registros...")}/>}
            {dados && dados.itens.length===0 && <EstadoLista titulo={ui("Nenhum registro nesta seleção")} descricao={ui("Ajuste os filtros ou o período para consultar outros lançamentos.")} acao="Limpar filtros" onAcao={limparFiltros}/>}
            {aba==="relatorios" && <Stack gap="xs" className="fc-exportacao"><Text size="sm" fw={600}>{ui("CSV · valores originais")}</Text><Text size="xs" c="dimmed">{ui(publicoRelatorio==="cliente"?"Selecione um cliente. O relatório não inclui taxas internas nem dados de outros clientes.":"Inclui identificadores, datas, valores originais, anulações e taxas registradas quando disponíveis. Documento auxiliar, não fiscal.")}</Text>{publicoRelatorio==="cliente"&&!cliente&&<Alert color="orange">{ui("Selecione um cliente para emitir o relatório externo.")}</Alert>}<Button leftSection={<IconFileExport size={17}/>} loading={exportando} disabled={!dados||periodoInvalido||!!erro||(publicoRelatorio==="cliente"&&!cliente)} onClick={()=>void exportarCsv()}>{ui("Exportar relatório CSV")}</Button></Stack>}
            {aba==="analise" && (moeda==="todas"?(expressivo&&dados?<Suspense fallback={<Text size="sm">{ui("Carregando distribuição...")}</Text>}><DistribuicoesMoedas consulta={consulta} atualizacao={dados} historico={historico} onSelecionar={(m,t,id)=>filtrarGrupo(t,id,m)}/></Suspense>:<Text size="xs" c="dimmed">{ui("Selecione BRL ou USD para ver os gráficos de distribuição dos registros sem misturar moedas.")}</Text>):<ContextoMoedaResumo.Provider value={moeda}>{expressivo && historico && dados && <Suspense fallback={<Text size="sm">{ui("Carregando dispersão...")}</Text>}><DispersaoPagamentos itens={dados.itens} pagina={pagina}/>{totalPaginas>1&&<Pagination total={totalPaginas} value={Math.min(pagina,totalPaginas)} onChange={v=>alterar("pagina",String(v))}/>}</Suspense>}
            {dados && <DistribuicaoFinanceira clientes={dados.porCliente} projetos={dados.porProjeto} total={dados.total??"0"} historico={historico} onSelecionar={filtrarGrupo}/>}
            </ContextoMoedaResumo.Provider>)}
            {(aba==="a-receber"||aba==="extrato") && <>{dados && dados.itens.length > 0 && <Text fw={600} size="sm">{ui("Lançamentos")}</Text>}
            <TransicaoConteudo identidade={resultado?.consulta ?? consulta} className={`${fin.registros} funilador-lista-registros`}>{dados?.itens.map(item => {
                const pendente = !historico && Number(item.valor)>0 && !item.arquivado;
                const podeLembrar = pendente && (item.cobrancaIniciada || item.bloqueiaProgresso || (item.data !== null && item.data <= hoje));
                const lembreteRecente = !!item.ultimoLembrete && agora - new Date(item.ultimoLembrete).getTime() < 86400000;
                const estado=estadoVisualFinanceiro(item,historico);
                const Icon=estado==="fin-recebido"?IconCircleCheck:estado==="fin-anulado"||estado==="fin-encerrado"?IconReceiptOff:estado==="fin-atrasado"?IconAlertCircle:estado==="fin-cobrado"?IconCoin:estado==="fin-sem-data"?IconClock:IconPrazo;
                const percentual=!historico?percentualMarco(item.valorMarco,item.recebido):null;
                const estimativaPendente=!historico&&item.moeda==="USD"&&item.referenciaProjeto?equivalenteEmBRL(item.valor,item.referenciaProjeto.taxa):null;
                return <CartaoRegistro key={item.id} className={`${fin.registro}${expressivo?" fc-registro":""}`} tipo="financeiro" estado={estado}><Stack gap={expressivo?10:6}>
                    {expressivo&&<Group justify="space-between" className="fc-registro-sinal" gap="xs"><span className="fc-registro-icone"><Icon size={25} stroke={1.7} aria-hidden="true"/></span><Text size="xs" fw={700} className="fc-registro-moeda">{item.moeda}</Text></Group>}
                    <Group className="ex-lancamento-topo" justify="space-between" align="start" wrap="wrap"><Stack gap={2} className={fin.identidade}><Text fw={600}>{item.marco}</Text><Text size="xs" c="dimmed">{item.projeto} · {item.cliente}</Text><Text size="xs" c="dimmed">{historico ? ui("Recebido em") : ui("Vencimento")}: {formatarPrazo(item.data)}</Text></Stack><Stack align="flex-end" gap={3} className="fc-valores-registro"><Text fw={700} td={item.anuladoEm ? "line-through" : undefined} c={item.anuladoEm ? "dimmed" : historico ? "green" : item.categoria === "atrasado" && Number(item.valor)>0 ? "red" : undefined}>{formatarValor(item.valor,item.moeda)}</Text>{historico&&item.moeda==="USD"&&<ValorAvaliacaoRecebimento dados={item} anulado={!!item.anuladoEm}/>} {!historico&&item.moeda==="USD"&&<Stack gap={2} align="flex-end"><Text fw={700} size="sm">{estimativaPendente===null?"—":formatarValor(estimativaPendente,"BRL")}</Text><Text size="xs" c={item.referenciaProjeto?.contingencia||estimativaPendente===null?"orange":"dimmed"}>{ui(estimativaPendente===null?"Sem referência cambial registrada":item.referenciaProjeto?.contingencia?"Estimativa de contingência — revisar":"Referência do projeto · estimativa")}</Text></Stack>}</Stack></Group>
                    <Group gap={5}>{historico ? <Badge color={item.anuladoEm ? "gray" : "green"} variant="light">{item.anuladoEm ? ui("Anulado") : ui("Recebido")}</Badge> : <><Badge color={item.categoria === "atrasado" && Number(item.valor)>0 ? "red" : "gray"} variant="light">{Number(item.valor)===0 ? ui("Sem saldo exigível") : ui(filtros.find(f=>f.value===item.categoria)?.label ?? item.categoria)}</Badge><Badge color="gray" variant="outline">{item.cobrancaIniciada ? ui("Cobrança iniciada") : ui("Cobrança não iniciada")}</Badge>{item.saldoDispensado && <Badge color="gray">{ui("Saldo dispensado")}</Badge>}{item.bloqueiaProgresso && Number(item.valor)>0 && <Badge color="orange">{ui("Aguardando pagamento")}</Badge>}</>}{item.arquivado && <Badge color="gray">{ui("Arquivado")}</Badge>}{(item.status==="cancelado" || item.projetoStatus==="cancelado") && <Badge color="gray">{ui("Cancelado")}</Badge>}</Group>
                    {!historico && <Text size="xs" c="dimmed">{ui("Valor do marco:")}{" "}{formatarValor(item.valorMarco,item.moeda)} {ui("· Recebido:")}{" "}{formatarValor(item.recebido,item.moeda)}</Text>}
                    {expressivo&&percentual!==null&&<div className="fc-registro-progresso"><Group justify="space-between" gap="xs"><Text size="xs" c="dimmed">{ui("Proporção recebida do marco")}</Text><Text size="xs" fw={700}>{new Intl.NumberFormat(regiaoInterface(),{maximumFractionDigits:1}).format(percentual)}%</Text></Group><div className="fc-registro-trilho" role="progressbar" aria-label={ui("Proporção recebida do marco")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentual}><motion.div initial={reduzir?false:{width:0}} animate={{width:`${percentual}%`}} transition={{duration:reduzir?0:.8,ease:"easeOut"}}/></div></div>}
                    {!historico && item.ultimoLembrete && <Text size="xs" c="dimmed">{ui("Último lembrete:")}{" "}{new Date(item.ultimoLembrete).toLocaleString(regiaoInterface(), {timeZone:"America/Sao_Paulo"})}</Text>}
                    {historico&&item.moeda==="USD"&&!item.anuladoEm&&<RevisarCambioRecebimento id={item.id} onAtualizar={()=>{setRevisao(v=>v+1);atualizar();}}/>}
                    {!historico&&item.moeda==="USD"&&<details className="fc-detalhes-discretos"><summary>{ui("Detalhes do câmbio")}</summary><Text size="xs" c="dimmed" mt={6}>{item.referenciaProjeto?`${ui("Referência cambial do projeto")}: ${item.referenciaProjeto.taxa} BRL/USD · ${formatarPrazo(item.referenciaProjeto.data)} · ${ui(item.referenciaProjeto.fonte==="MANUAL"?"Cotação manual":"PTAX compra")}`:ui("Sem referência cambial registrada")}</Text></details>}
                    {item.anuladoEm && <Text size="xs" c="dimmed">{ui("Anulado em")}{" "}{new Date(item.anuladoEm).toLocaleString(regiaoInterface(), {timeZone:"America/Sao_Paulo"})}</Text>}
                    <Group className="ex-lancamento-acoes" gap={5} justify="space-between" wrap="wrap">
                        <Button className="funilador-abrir-cartao" size="compact-xs" variant="subtle" onClick={()=>abrir(item)}>{ui("Abrir marco")}</Button>
                        <Menu position="bottom-end" withinPortal shadow="md">
                            <Menu.Target><Button size="compact-xs" variant="default" aria-label={`${ui("Ações de")} ${item.marco}`}>{ui("Ações ⋮")}</Button></Menu.Target>
                            <Menu.Dropdown>
                                <Menu.Item onClick={()=>abrir(item,true)}>{ui("Abrir conversa")}</Menu.Item>
                                {pendente && !item.cobrancaIniciada && <Menu.Item onClick={()=>iniciar(item,"cobrar")}>{ui("Iniciar cobrança")}</Menu.Item>}
                                {podeLembrar && <Menu.Item disabled={lembreteRecente} onClick={()=>iniciar(item,"lembrar")}>{lembreteRecente ? ui("Lembrete enviado nas últimas 24h") : ui("Lembrar cliente")}</Menu.Item>}
                                {pendente && <Menu.Item color="green" onClick={()=>iniciar(item,"receber")}>{ui("Registrar pagamento")}</Menu.Item>}
                            </Menu.Dropdown>
                        </Menu>
                    </Group>
                </Stack></CartaoRegistro>;
            })}</TransicaoConteudo>
            {dados && totalPaginas>1 && <Pagination total={totalPaginas} value={Math.min(pagina,totalPaginas)} onChange={v=>alterar("pagina",String(v))}/>}
            {dados && pagina>totalPaginas && <Button variant="light" onClick={()=>alterar("pagina",String(totalPaginas))}>{ui("Voltar à última página disponível")}</Button>}
        </>}
        </Stack></Card>}
        </Stack></Tabs.Panel></Tabs>
        <Modal opened={!!operacao} onClose={()=>{if (!salvando) setOperacao(null);}} title={operacao?.tipo==="cobrar" ? ui("Iniciar cobrança") : operacao?.tipo==="lembrar" ? ui("Lembrar cliente") : ui("Registrar pagamento")} closeOnClickOutside={!salvando} closeOnEscape={!salvando} withCloseButton={!salvando}>
            {operacao && <Stack gap="sm"><Text fw={600}>{operacao.item.marco}</Text><Text size="sm" c="dimmed">{ui("Saldo pendente:")}{" "}{formatarValor(operacao.item.valor,operacao.item.moeda)}</Text>
                {operacao.tipo==="cobrar" ? <Text size="sm">{ui("O marco será sinalizado como cobrado e o cliente receberá a atualização do projeto. Nenhum pagamento será registrado.")}</Text> : operacao.tipo==="lembrar" ? <Text size="sm">{ui("Envia uma notificação importante e uma mensagem na conversa do projeto, se estiver ativa. Não altera o saldo.")}</Text> : <><Text size="sm">{ui("Informe somente o dinheiro efetivamente recebido.")}</Text><TextInput label={`${ui("Valor recebido")} (${operacao.item.moeda})`} inputMode="decimal" maxLength={13} value={operacao.valor} disabled={salvando} onChange={e=>{const valor=e.currentTarget.value;setOperacao(o=>o?{...o,valor}:o);}}/>{operacao.item.moeda === "USD" && <TextInput label={ui("Taxa efetiva (BRL por USD)")} description={ui("Opcional. Informe apenas a taxa realmente utilizada; deixe vazio se não houve conversão.")} value={operacao.taxaEfetiva} onChange={e=>{const taxaEfetiva=e.currentTarget.value;setOperacao(o=>o?{...o,taxaEfetiva}:o);}} inputMode="decimal" maxLength={11} disabled={salvando}/>}<CampoData label={ui("Data do recebimento")} maxDate={hoje} value={operacao.data} required disabled={salvando} onChange={data=>setOperacao(o=>o?{...o,data}:o)}/>{operacao.item.moeda==="USD"&&<PreviaCambioRecebimento data={operacao.data} valor={operacao.valor} taxaEfetiva={operacao.taxaEfetiva}/>}</>}
                {erroOperacao && <Alert color="red">{ui(erroOperacao ?? "")}</Alert>}<Group justify="flex-end"><Button variant="default" disabled={salvando} onClick={()=>setOperacao(null)}>{ui("Cancelar")}</Button><Button loading={salvando} disabled={operacao.tipo==="receber" && (!operacao.valor.trim() || !operacao.data)} onClick={()=>void confirmar()}>{ui("Confirmar")}</Button></Group>
            </Stack>}
        </Modal>
    </Stack>;
}
