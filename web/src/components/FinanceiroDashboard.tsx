import { usePreferenciaFinanceira } from "../lib/preferenciaFinanceira";
import "../styles/FinanceiroCentral.css";
import { ContextoMoedaResumo } from "../lib/contextoMoedaResumo";
import { consolidarResumoHistorico, consolidarValor, taxaValida, type Resumo, type MoedaResumo, type VisaoFinanceira } from "../lib/resumoMultimoeda";
import { CotacaoReferencia } from "./CotacaoReferencia";
import { useInterface } from "../i18n/interface";
import { apiFetch } from "../lib/api-fetch";
import { lazy, Suspense } from "react";
import { useExpressivo } from "../lib/contextoAparencia";
import { CartaoValor, ComparativoMensal } from "./InteracaoModerna";
import { IconeModerno } from "./AcabamentoModerno";
import { Carregamento } from "./Carregamento";
import { BentoDashboard } from "./BentoDashboard";
import { BentoFinanceiro } from "./expressivo/BentoFinanceiro";
import { useAparencia } from "../lib/contextoAparencia";
import { IconArrowUpRight } from "@tabler/icons-react";
import { useCallback, useRef, useState } from "react";
import { Alert, Badge, Button, Card, Group, SimpleGrid, Stack, Text, Title, Tooltip, SegmentedControl, TextInput, Modal } from "@mantine/core";
import classes from "../styles/Estrutura.module.css";
import { SaudeRecebiveis } from "./SaudeRecebiveis";
import { IconePainel } from "./MenuConta";
import { GraficoFinanceiro, HistoricoFinanceiro } from "./GraficosFinanceiros";
import fin from "../styles/Financeiro.module.css";
import visual from "../styles/Dashboard.module.css";
import { useNavigate } from "react-router";
import { formatarPrazo, formatarValor as formatarValorOriginal } from "../lib/comercial";
import { useAtualizacaoPeriodica } from "../hooks/useAtualizacaoPeriodica";

const ComposicaoExpressiva = lazy(()=>import("./expressivo/GraficosExpressivos").then(m=>({default:m.ComposicaoExpressiva})));

type MoedaRegistros = MoedaResumo | "todas";
type Periodo = {mes?:string;inicio?:string;fim?:string};
type Cotacao = {compra:string;dataCotacao:string;dataSolicitada:string;cacheDesatualizado:boolean;fonte:string;par:string};
type Consulta = {revisao:number;brl:Resumo;usd:Resumo;cotacao?:Cotacao};
export function FinanceiroDashboard({completo = false, onSelecionar, revisao = 0, esconderAlerta = false, visaoInicial="BRL", baseInicial="BRL", onVisaoChange, ativo = true, secao = "todas"}: {ativo?:boolean; secao?:"geral"|"analise"|"todas"; completo?: boolean; esconderAlerta?: boolean; onSelecionar?: (categoria:string, periodo?:Periodo, moeda?:MoedaRegistros)=>void; revisao?:number; visaoInicial?:VisaoFinanceira; baseInicial?:MoedaResumo; onVisaoChange?:(visao:VisaoFinanceira,base:MoedaResumo)=>void}) {
    const ui = useInterface();
    const navigate = useNavigate();
    const {aparencia} = useAparencia();
    const expressivo = useExpressivo();
    const moderno = aparencia.estilo === "moderno" || expressivo;
    const preferencia=usePreferenciaFinanceira();
    const visao=onVisaoChange?visaoInicial:preferencia.valor.visao;
    const base=onVisaoChange?baseInicial:preferencia.valor.base;
    function setVisao(v:VisaoFinanceira){preferencia.salvar(v,base);if(onVisaoChange)onVisaoChange(v,base);}
    function setBase(v:MoedaResumo){preferencia.salvar(visao,v);if(onVisaoChange)onVisaoChange(visao,v);}
    const [manual,setManual]=useState(false);
    const [taxaManual,setTaxaManual]=useState("");
    const [verPtax,setVerPtax]=useState(false);
    const [detalhesCambio,setDetalhesCambio]=useState(false);
    const [destino,setDestino]=useState<{categoria:string;periodo?:Periodo}|null>(null);
    const moeda=visao==="consolidado"?base:visao;
    const formatarValor=(v:string|null|undefined)=>formatarValorOriginal(v,moeda);
    const [consulta,setConsulta]=useState<Consulta|null>(null);
    const [erro,setErro]=useState<string|null>(null);
    const [atualizando,setAtualizando]=useState(false);
    const [repeticao,setRepeticao]=useState(0);
    const repetir=useRef(false);
    const carregar=useCallback(async(signal:AbortSignal)=>{
        if(!ativo){setAtualizando(false);return;}
        setAtualizando(true);
        try {
            const r=await apiFetch("/api/dashboard/financeiro/moedas",{signal,cache:"no-store"});
            if(!r.ok)throw new Error();
            const {brl,usd}:{brl:Resumo;usd:Resumo}=await r.json();
            if(brl?.moeda!=="BRL"||usd?.moeda!=="USD"||brl.hoje!==usd.hoje)throw new Error();
            if(signal.aborted)return;
            // As duas moedas são carregadas juntas; mudar a visualização não refaz a consulta.
            setConsulta(prev=>({revisao,brl,usd,cotacao:prev?.cotacao?.dataSolicitada===brl.hoje?prev.cotacao:undefined}));
            setErro(null);
            let cotacao:Cotacao|undefined;
            try {const resposta=await apiFetch(`/api/dashboard/financeiro/cambio?${new URLSearchParams({data:brl.hoje})}`,{signal,cache:"no-store"});if(resposta.ok){const c:Cotacao=await resposta.json();if(c.fonte==="BCB_PTAX"&&c.par==="USD/BRL"&&c.dataSolicitada===brl.hoje&&c.dataCotacao<=brl.hoje&&taxaValida(c.compra))cotacao=c;}}catch{/* sem taxa válida, não consolida */}
            if(!signal.aborted){setConsulta({revisao,brl,usd,cotacao});if(repetir.current){repetir.current=false;setRepeticao(v=>v+1);}}
        }catch{if(!signal.aborted){setErro("Não foi possível atualizar o financeiro");repetir.current=false;}}
        finally{if(!signal.aborted)setAtualizando(false);}
    },[revisao,ativo]);
    const atualizar=useAtualizacaoPeriodica(carregar,60000);
    const atual=consulta;
    const taxa=manual?taxaManual.trim().replace(",","."):atual?.cotacao?.compra??"";
    let dados:Resumo|undefined;
    let erroConsolidacao=false;
    if(atual){if(visao!=="consolidado")dados=visao==="BRL"?atual.brl:atual.usd;else if(atual.brl&&atual.usd&&taxaValida(taxa)){try{dados=consolidarResumoHistorico(atual.brl,atual.usd,taxa,base);}catch{erroConsolidacao=true;}}}
    function abrir(categoria:string, periodo?:Periodo, m?:MoedaRegistros){
        if(visao==="consolidado"&&!m){setDestino({categoria,periodo});return;}
        const original=m??moeda;
        if(onSelecionar){onSelecionar(categoria,periodo,original);return;}
        const params=new URLSearchParams({categoria,moeda:original,visao,base});
        for(const [chave,valor] of Object.entries(periodo??{}))if(valor)params.set(chave,valor);
        navigate(`/financeiro?${params}`);
    }
    const selecionar=(categoria:string)=>abrir(categoria);
    const abrirFinanceiro=()=>navigate(`/financeiro?${new URLSearchParams({moeda:visao==="consolidado"?"todas":moeda,visao,base})}`);
    function selecionarMes(mes:string,previsao:boolean){
        const [ano,numeroMes]=mes.split("-").map(Number);
        const ultimoDia=new Date(Date.UTC(ano,numeroMes,0)).getUTCDate();
        abrir(previsao?"agenda":"recebidos",previsao?{inicio:`${mes}-01`,fim:`${mes}-${String(ultimoDia).padStart(2,"0")}`}:{mes});
    }
    let recebidoHistoricoBRL:string|undefined;
    let recebidoAvaliadoBRL:string|undefined;
    if(atual?.brl && atual.usd?.recebidoAvaliadoMesBRL != null) {try{recebidoAvaliadoBRL=consolidarValor(atual.brl.recebidoMes,atual.usd.recebidoAvaliadoMesBRL,"1","BRL");}catch{/* valor inválido */}}
    if (atual?.brl && atual.usd?.recebidoConvertidoMesBRL != null) {
        try {recebidoHistoricoBRL=consolidarValor(atual.brl.recebidoMes,atual.usd.recebidoConvertidoMesBRL,"1","BRL");}catch{/* não exibe valor inválido */}
    }
    const mesAtual = dados?.hoje.slice(0,7) ?? "";
    const mesAnterior = dados?.historico?.filter(m=>m.mes < mesAtual).at(-1);
    const anterior = dados?.recebimentosSemReferenciaMes || mesAnterior?.semReferencia ? undefined : mesAnterior?.recebido;
    const historicoParcial = visao==="consolidado"&&base==="BRL"&&(dados?.historico??dados?.meses??[]).some(m=>!!m.semReferencia);
    const comparacao = dados ? <ComparativoMensal atual={dados.recebidoMes} anterior={anterior}/> : null;
    const maior = Math.max(1, ...(dados?.meses.map(m => Number(m.recebido) + Number(m.previsto)) ?? []));
    const mes = (valor: string) => valor.split("-").reverse().join("/");

    if(!ativo) return null;
    return <ContextoMoedaResumo.Provider value={moeda}><Stack gap="sm">
        <Card withBorder padding="xs" className="fc-cambio fc-cambio-compacto"><Stack gap={6}>
            <Group justify="space-between" wrap="wrap" gap="xs" className="fc-cambio-topo"><Text fw={700} size="sm">{ui("Visão financeira")}</Text>
            <SegmentedControl size="xs" value={visao} onChange={v=>{if(v==="BRL"||v==="USD"||v==="consolidado"){setVisao(v);setErro(null);setDestino(null);}}} data={[{value:"BRL",label:"BRL"},{value:"USD",label:"USD"},{value:"consolidado",label:ui("Consolidado")}]}/></Group>
            {visao==="consolidado"?<>
                <Group justify="space-between" wrap="wrap" gap={8} className="fc-cambio-linha"><Group gap={6} wrap="nowrap"><Text size="xs">{ui("Converter tudo para")}</Text><SegmentedControl size="xs" value={base} onChange={v=>{if(v==="BRL"||v==="USD")setBase(v);}} data={["BRL","USD"]}/></Group><Group gap={6} wrap="wrap"><Text size="xs" c="dimmed" className="fc-taxa-curta">{taxaValida(taxa)?`${manual?ui("Manual"):"PTAX"} · ${taxa} BRL/USD`:ui(atualizando?"Consultando referência cambial…":"Sem referência disponível")}</Text><Button size="compact-xs" variant="light" aria-expanded={detalhesCambio} onClick={()=>setDetalhesCambio(v=>!v)}>{ui(detalhesCambio?"Ocultar detalhes do câmbio":"Detalhes do câmbio")}</Button></Group></Group>
                {detalhesCambio&&<>
                <Text size="xs" c="dimmed">{ui(base==="BRL"?"Recebimentos em BRL pela avaliação histórica de cada pagamento; saldos e previsões pela referência selecionada.":"USD original e BRL convertido pela referência selecionada. Valores originais não mudam.")}</Text><Text size="xs" c="dimmed">{!manual&&atual?.cotacao?`${ui("PTAX compra")} · ${formatarPrazo(atual.cotacao.dataCotacao)}`:""}</Text>
                <Group justify="space-between" wrap="wrap"><SegmentedControl size="xs" value={manual?"manual":"ptax"} onChange={v=>setManual(v==="manual")} data={[{value:"ptax",label:"PTAX"},{value:"manual",label:ui("Manual")}]}/><Button size="xs" variant="light" onClick={()=>setVerPtax(v=>!v)}>{ui(verPtax?"Ocultar consulta PTAX":"Abrir consulta PTAX")}</Button></Group>
                {manual?<TextInput label={ui("Taxa de visualização (BRL por USD)")} value={taxaManual} onChange={e=>setTaxaManual(e.currentTarget.value)} inputMode="decimal" maxLength={11} error={taxaManual&&!taxaValida(taxa)?ui("Taxa inválida."):undefined} description={ui("Ajuste temporário; não grava nem corrige históricos.")}/>:null}
                {verPtax&&<CotacaoReferencia/>}</>}
                {recebidoHistoricoBRL!==undefined&&detalhesCambio&&<Stack gap={8} className="fc-historico-cambio">
                    <Group justify="space-between" wrap="wrap"><Text size="xs" fw={700}>{ui("Recebimentos do mês · avaliação histórica em BRL")}</Text><Tooltip className="fc-ajuda" multiline w={280} events={{hover:true,focus:true,touch:true}} label={ui("Soma BRL original e USD pela taxa efetiva informada ou PTAX histórica registrada. Exclui anulados. Não é valor líquido nem fiscal.")}><button type="button" className="fc-ajuda-texto" aria-label={ui("Entender o recebido histórico")}><span aria-hidden="true">?</span></button></Tooltip></Group>
                    <SimpleGrid cols={{base:1,xs:2,md:3}} spacing="xs" className="fc-cambio-metricas">
                      <div><Text size="xs" c="dimmed">{ui("Total avaliado em BRL (inclui PTAX)")}{!!atual?.usd?.recebimentosSemReferenciaMes&&` · ${ui("Parcial")}`}</Text><Text fw={700} size="lg">{recebidoAvaliadoBRL===undefined?"—":formatarValorOriginal(recebidoAvaliadoBRL,"BRL")}</Text></div>
                      <div><Text size="xs" c="dimmed">{ui("Recebido originalmente em BRL")}</Text><Text fw={700}>{formatarValorOriginal(atual?.brl?.recebidoMes,"BRL")}</Text></div>
                      <div><Text size="xs" c="dimmed">{ui("USD avaliado pela taxa efetiva informada")}</Text><Text fw={700}>{formatarValorOriginal(atual?.usd?.recebidoConvertidoMesBRL,"BRL")}</Text></div>
                    </SimpleGrid>
                    <Group gap="xs" wrap="wrap">{!!atual?.usd?.recebimentosPtaxMes&&<Text size="xs" c="dimmed">{ui("Avaliações pela PTAX")}: {atual.usd.recebimentosPtaxMes}</Text>}{!!atual?.usd?.recebimentosSemReferenciaMes&&<Text size="xs" c="orange">{ui("Sem referência disponível")}: {atual.usd.recebimentosSemReferenciaMes}</Text>}{!!atual?.usd?.recebimentosContingenciaMes&&<Text size="xs" c="orange">{ui("Referência de contingência — pendente de revisão")}: {atual.usd.recebimentosContingenciaMes}</Text>}</Group>
                </Stack>}
                {historicoParcial&&<Text size="xs" c="orange" role="status">{ui("Histórico parcial: pagamentos sem referência não entram nos equivalentes em BRL.")}</Text>}
                {!!dados?.recebimentosContingenciaMes&&<Text size="xs" c="orange">{ui("Referência de contingência — pendente de revisão")}: {dados.recebimentosContingenciaMes}</Text>}
                {!manual&&atual?.cotacao?.cacheDesatualizado&&<Text size="xs" c="orange">{ui("Referência de contingência — pendente de revisão")}</Text>}
                {!dados&&atual&&!atualizando&&!erroConsolidacao&&<Alert color="orange">{ui("Sem taxa válida para consolidar. Consulte a PTAX ou informe uma taxa manual.")}</Alert>}
                {erroConsolidacao&&<Alert color="red">{ui("Resumos incompatíveis. Atualize antes de consolidar.")}</Alert>}
            </>:completo?<Text size="xs" c="dimmed">{ui("Somente valores na moeda original, sem conversão.")}</Text>:null}
        </Stack></Card>
        <Modal returnFocus={false} opened={!!destino} onClose={()=>setDestino(null)} title={ui("Consultar registros originais")}><Stack><Text size="sm">{ui("Escolha a moeda original dos registros. A visão consolidada é apenas uma estimativa.")}</Text><Group grow>{(["todas","BRL","USD"] as const).map(m=><Button key={m} variant="light" onClick={()=>{if(destino)abrir(destino.categoria,destino.periodo,m);setDestino(null);}}>{m==="todas"?ui("Todas"):m}</Button>)}</Group></Stack></Modal>
        {!completo && !esconderAlerta && dados && Number(dados.atrasado) > 0 && <Alert color="red" title={ui("Pagamentos atrasados")}>
            <Group justify="space-between" align="center"><Text fw={600}>{formatarValor(dados.atrasado)}</Text><Button size="xs" color="red" variant="light" onClick={() => selecionar("atrasado")}>{ui("Ver cobranças")}</Button></Group>
        </Alert>}
        <Group justify="space-between" align="center" gap="xs" wrap="wrap" className={classes.sectionHeader}>
            <Stack gap={2} className={classes.sectionHeading}><Title order={3}>{completo ? ui(secao==="analise"?"Análise financeira":"Resumo geral") : ui("Resumo do mês")} <Badge variant="light" size="sm">{visao==="consolidado"?`${ui("Consolidado")} · ${moeda}`:moeda}</Badge></Title><Text size="sm" c="dimmed">{dados ? mes(dados.hoje.slice(0,7)) : ui("Recebimentos e previsão")}{visao==="consolidado"&&base==="BRL"?` · ${ui("Recebimentos avaliados historicamente")}`:""}</Text></Stack>
            {completo ? <Button size="xs" variant="subtle" className="funilador-atualizar" loading={atualizando} leftSection={<IconeModerno nome="atualizar"/>} onClick={()=>{repetir.current=true;atualizar();}}>{ui("Atualizar")}</Button> : <Group gap="xs">{moderno && <Button size="xs" variant="subtle" className="funilador-atualizar" loading={atualizando} leftSection={<IconeModerno nome="atualizar"/>} onClick={()=>{repetir.current=true;atualizar();}}>{ui("Atualizar")}</Button>}<Button size="xs" variant="light" onClick={() => abrirFinanceiro()}>{ui("Financeiro completo")}</Button></Group>}
        </Group>
        {erro && <Alert color="red">{ui(erro ?? "")}{dados && ui(" · Exibindo a última consulta disponível.")}</Alert>}
        {!dados && !erro && (!atual || atualizando) && <Carregamento tipo="indicadores" texto={ui("Carregando financeiro...")}/>}
        {dados && <>
            {atual?.revisao !== revisao && <Text size="xs" c="dimmed">{ui("Atualizando valores...")}</Text>}
            {secao!=="analise" && (!completo ? <BentoDashboard className={visual.financeiro}>
                {expressivo ? <BentoFinanceiro total={dados.totalMes} recebido={dados.recebidoMes} previsto={dados.aReceberMes} anterior={anterior} repeticao={repeticao} abrirFinanceiro={()=>abrirFinanceiro()} abrirRecebidos={()=>selecionar("recebidos")} abrirPrevistos={()=>selecionar("mes")}/> : <div className={visual.resumo}>
                    {moderno ? <CartaoValor className={`${visual.financeCard} ${visual.destaque}`} titulo={ui("Total estimado do mês")} valor={dados.totalMes} repeticao={repeticao} icone={<IconeModerno nome="estimado" tamanho={23}/>} descricao={ui("Recebido + previsto no mês, sem atrasados")} rotulo="Abrir Financeiro" acao={()=>abrirFinanceiro()}/> : <Card withBorder padding="sm" className={`${visual.financeCard} ${visual.destaque}`}>
                        <Group justify="space-between" wrap="nowrap" gap={6} className={visual.financeTopo}><Text size="xs" fw={500}>{ui("Total estimado do mês")}</Text><span className={visual.iconeAuxiliar}><IconePainel nome="financeiro" tamanho={18}/></span></Group>
                        <Text fw={700} className={visual.numero}>{formatarValor(dados.totalMes)}</Text>
                        <Text size="xs" c="dimmed">{ui("Recebido + previsto no mês, sem atrasados")}</Text>
                    </Card>}
                    {[{nome:"Recebido no mês",valor:dados.recebidoMes,cor:"green",categoria:"recebidos"},{nome:"A receber no mês",valor:dados.aReceberMes,cor:undefined,categoria:"mes"}].map(item => moderno ? <CartaoValor key={item.categoria} className={visual.financeCard} titulo={ui(item.nome)} valor={item.valor} cor={item.cor} repeticao={repeticao} comparacao={item.categoria === "recebidos" ? comparacao : undefined} icone={<IconeModerno nome={item.categoria === "recebidos" ? "recebido" : "prazo"}/>} acao={()=>selecionar(item.categoria)}/> : <Card withBorder padding="sm" className={visual.financeCard} key={item.categoria}>
                        <Group justify="space-between" wrap="nowrap" gap={6} className={visual.financeTopo}><Text size="xs" c="dimmed">{ui(item.nome)}</Text><span className={visual.iconeAuxiliar}><IconePainel nome="financeiro" tamanho={16}/></span></Group>
                        <Text fw={700} c={item.cor} className={visual.numero}>{formatarValor(item.valor)}</Text>
                        <Button size="compact-xs" variant="subtle" style={{alignSelf:"flex-start"}} onClick={() => selecionar(item.categoria)}>{ui("Consultar")}</Button>
                    </Card>)}
                </div>}
                {moderno ? <GraficoFinanceiro className={visual.grafico} titulo={ui("Previsão de recebimentos")} subtitulo={ui("Este mês + 5 meses")} meses={dados.meses} previsao mesAtual={dados.hoje.slice(0,7)} onMes={m=>selecionarMes(m,true)} onRecebido={m=>selecionarMes(m,false)} controle={expressivo ? undefined : <Button size="compact-xs" variant="subtle" rightSection={<IconArrowUpRight size={15}/>} onClick={()=>selecionar("recebidos")}>{ui("Recebimentos")}</Button>}/> : <Card withBorder padding="sm" className={visual.grafico}><Stack gap="xs">
                    <Group justify="space-between" wrap="wrap" gap={4}><Text fw={600} size="sm">{ui("Previsão de recebimentos")}</Text><Text size="xs" c="dimmed">{ui("Este mês + 5 meses")}</Text></Group>
                    <Group gap={6} wrap="wrap" className={visual.legendaOriginal}><Badge color="teal" variant="light" size="sm">{ui("Recebido")}</Badge><Badge color="violet" variant="light" size="sm">{ui("Previsto")}</Badge></Group>
                    <div className={visual.legendaMinimalista}><span><i className={visual.recebido} aria-hidden="true"/>{ui("Recebido")}</span><span><i className={visual.previsto} aria-hidden="true"/>{ui("Previsto")}</span></div>
                    {dados.meses.length ? <>
                        <div className={visual.barras} aria-hidden="true">{dados.meses.map(m => <div key={m.mes} title={`${mes(m.mes)} · Recebido: ${formatarValor(m.recebido)} · Previsto: ${formatarValor(m.previsto)}`} className={`${visual.coluna} ${m.mes === dados.hoje.slice(0,7) ? visual.colunaAtual : ""}`}>
                            <div className={visual.trilho}><div className={visual.previsto} style={{height:`${Math.max(0,100 * Number(m.previsto) / maior)}%`}}/><div className={visual.recebido} style={{height:`${Math.max(0,100 * Number(m.recebido) / maior)}%`}}/></div>
                            <span className={visual.rotuloMes}>{mes(m.mes).slice(0,2)}/{m.mes.slice(2,4)}</span>
                        </div>)}</div>
                        {dados.meses.every(m => Number(m.recebido) === 0 && Number(m.previsto) === 0) && <Text size="xs" c="dimmed">{ui("Sem recebimentos ou previsões neste período.")}</Text>}
                        <details className={visual.detalhesGrafico}><summary>{ui("Valores por mês")}</summary>
                            <div className={visual.linhaGrafico}><strong>{ui("Mês")}</strong><strong>{ui("Recebido")}</strong><strong>{ui("Previsto")}</strong></div>
                            {dados.meses.map(m => <div key={m.mes} className={visual.linhaGrafico}><span>{mes(m.mes)}</span><span>{formatarValor(m.recebido)}</span><span>{formatarValor(m.previsto)}</span></div>)}
                        </details>
                    </> : <Text size="xs" c="dimmed">{ui("Nenhuma previsão disponível.")}</Text>}
                    <Text size="xs" c="dimmed">{ui("Recebido por data de pagamento; previsto por vencimento, sem atrasados ou valores sem data.")}</Text>
                </Stack></Card>}
            </BentoDashboard> : (
                <SimpleGrid cols={{base: 1, xs: 2, lg: 4}} spacing="sm" className={`${classes.safeGrid} funilador-financeiro-resumo`}>
                {[{nome: "Recebido no mês", valor: dados.recebidoMes, cor: "green", categoria: "recebidos", ajuda: "Pagamentos registrados neste mês, sem os anulados."},
                  {nome: "A receber no mês", valor: dados.aReceberMes, cor: undefined, categoria: "mes", ajuda: "Saldos com vencimento de hoje até o fim do mês."},
                  {nome: "Total estimado do mês", valor: dados.totalMes, cor: undefined, categoria: null, ajuda: "Recebido mais previsto no mês. Não inclui atrasados."},
                  {nome: "Pagamentos atrasados", valor: dados.atrasado, cor: Number(dados.atrasado) > 0 ? "red" : undefined, categoria: "atrasado", ajuda: "Saldos com vencimento ultrapassado."}].map(item =>
                    moderno ? <CartaoValor key={item.nome} titulo={ui(item.nome)} valor={item.valor} cor={item.cor} comparacao={item.categoria === "recebidos" ? comparacao : undefined} descricao={ui(item.ajuda)} categoria={item.categoria ?? "estimado"} repeticao={repeticao} className={`${classes.metric} funilador-financeiro-metrica`} icone={<IconeModerno nome={item.categoria === "recebidos" ? "recebido" : item.categoria === "atrasado" ? "alerta" : item.categoria === "mes" ? "prazo" : "estimado"} tamanho={22}/>} acao={item.categoria ? ()=>selecionar(item.categoria!) : undefined}/> : <Card key={item.nome} withBorder padding="sm" className={`${classes.metric} funilador-financeiro-metrica`} data-categoria={item.categoria ?? "estimado"}><Group gap={6}><IconeModerno nome={item.categoria === "recebidos" ? "recebido" : item.categoria === "atrasado" ? "alerta" : item.categoria === "mes" ? "prazo" : "estimado"} tamanho={22}/><Text size="sm" c="dimmed">{ui(item.nome)}</Text><Tooltip label={ui(item.ajuda)} multiline w={240} events={{hover:true,focus:true,touch:true}}><Button size="compact-xs" variant="subtle" color="gray" aria-label={ui(item.ajuda)}>?</Button></Tooltip></Group><Text className={classes.metricValue} size="xl" fw={700} c={item.cor}>{formatarValor(item.valor)}</Text>{item.categoria && <Button size="compact-xs" variant="subtle" style={{alignSelf:"flex-start"}} onClick={() => selecionar(item.categoria!)}>{ui("Consultar")}{" "}<IconeModerno nome="abrir" tamanho={15}/></Button>}</Card>)}
            </SimpleGrid>
            ))}
            {completo && <>
                <div className={secao==="geral"?"fc-grafico-principal":fin.graficos}>
                    <GraficoFinanceiro titulo={ui("Previsão de recebimentos")} subtitulo={ui("Este mês + 5 meses")} meses={dados.meses} previsao mesAtual={dados.hoje.slice(0,7)} onMes={onSelecionar ? m=>selecionarMes(m,true) : undefined} onRecebido={onSelecionar ? m=>selecionarMes(m,false) : undefined}/>
                    {secao!=="geral"&&<HistoricoFinanceiro meses={dados.historico} onMes={onSelecionar ? m=>selecionarMes(m,false) : undefined}/>}
                </div>
                {secao!=="geral" && expressivo && <Suspense fallback={<Text size="sm">{ui("Carregando composição...")}</Text>}><ComposicaoExpressiva dados={dados}/></Suspense>}
                {secao!=="geral"&&<SaudeRecebiveis repeticao={repeticao} dados={dados} onAgenda={()=>selecionar("agenda")} onAtrasados={()=>selecionar("atrasado")}/>}
                {secao!=="geral"&&<Card withBorder padding="sm" className="funilador-financeiro-composicao"><Stack gap="sm">
                <Text fw={600}>{ui("Composição e valores fora da previsão")}</Text>
                <SimpleGrid cols={{base: 1, sm: 2, lg: 3}}>
                    {[{nome:"Recebimentos futuros",valor:dados.futuro,categoria:"futuro"},{nome:"Total pendente",valor:dados.totalPendente,categoria:"todos"},{nome:"Sem vencimento definido",valor:dados.semData,categoria:"sem_data"},{nome:"Após o período exibido",valor:dados.aposPrevisao,categoria:undefined},{nome:"Valor acordado não distribuído",valor:dados.naoDistribuido,categoria:undefined}].map(item => moderno ? <CartaoValor key={item.nome} titulo={ui(item.nome)} valor={item.valor} repeticao={repeticao} className="funilador-financeiro-submetrica" categoria={item.categoria??(item.nome==="Após o período exibido"?"apos":"nao-distribuido")} acao={item.categoria ? ()=>selecionar(item.categoria!) : undefined}/> : <Stack key={item.nome} gap={2} className="funilador-financeiro-submetrica"><Text size="xs" c="dimmed">{ui(item.nome)}</Text><Text fw={600}>{formatarValor(item.valor)}</Text>{item.categoria && <Button size="compact-xs" variant="subtle" style={{alignSelf:"flex-start"}} onClick={() => selecionar(item.categoria!)}>{ui("Consultar")}</Button>}</Stack>)}
                </SimpleGrid>
                {Number(dados.excedente) > 0 && <Alert color="yellow" title={ui("Marcos acima do valor acordado")}>{formatarValor(dados.excedente)} {ui("de excedente. Revise os acordos dos projetos.")}</Alert>}
                <Text size="xs" c="dimmed">{ui("Previsão baseada nos vencimentos. Atrasados, valores sem data, propostas pendentes e saldos dispensados não entram no total estimado do mês.")}</Text>
            </Stack></Card>}</>}
        </>}
    </Stack></ContextoMoedaResumo.Provider>;
}
