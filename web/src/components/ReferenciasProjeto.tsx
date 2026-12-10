import { formatarPrazo } from "../lib/comercial";
import { useEffect, useId, useState } from "react";
import { Alert, Badge, Button, Card, Group, NativeSelect, Stack, Text, TextInput, Textarea, Title } from "@mantine/core";
import { useInterface } from "../i18n/interface";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../lib/api-fetch";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { CampoData } from "./CampoData";

type Fonte = "BCB_PTAX_COMPRA" | "MANUAL";
type Registro={id:string;fonte:Fonte;taxa:string;dataSolicitada:string;dataCotacao:string;motivo:string;registradoEm:string;contingencia?:boolean};
type Dados={moeda:"BRL"|"USD";moedaPreferencial:"BRL"|"USD";historico:Registro[]};
type Cotacao={compra:string;dataCotacao:string;cacheDesatualizado:boolean};
const hoje=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export function ReferenciasProjeto({projetoId,arquivado}:{projetoId:string;arquivado:boolean}){
    const ui=useInterface();
    const {i18n}=useTranslation();
    const regiao=i18n.resolvedLanguage === "en" ? "en-US" : "pt-BR";
    const formatarRegistro=(valor:string)=>Number.isFinite(Date.parse(valor)) ? new Intl.DateTimeFormat(regiao,{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"}).format(new Date(valor)) : valor;
    const [dados,setDados]=useState<Dados|null>(null);
    const [erro,setErro]=useState("");
    const [fonte,setFonte]=useState<Fonte>("BCB_PTAX_COMPRA");
    const [data,setData]=useState(hoje);
    const [taxa,setTaxa]=useState("");
    const [motivo,setMotivo]=useState("");
    const [previa,setPrevia]=useState<Cotacao|null>(null);
    const [erroConsulta,setErroConsulta]=useState(false);
    const [revisao,setRevisao]=useState(0);
    const [salvando,setSalvando]=useState(false);
    const [consultando,setConsultando]=useState(false);
    const [sucesso,setSucesso]=useState(false);
    const [revisaoHistorico,setRevisaoHistorico]=useState(0);
    const [historicoConcluido,setHistoricoConcluido]=useState<string|null>(null);
    const [historicoAberto,setHistoricoAberto]=useState(false);
    const historicoId=useId();
    const caminho=`/api/projetos/${projetoId}/referencias-cambiais`;
    const consultaHistorico = `${caminho}:${revisaoHistorico}`;
    const carregandoHistorico = historicoConcluido !== consultaHistorico;
    useEffect(()=>{
        const c=new AbortController();
        void(async()=>{try{const r=await apiFetch(caminho,{signal:c.signal,cache:"no-store"});if(!r.ok)throw Error();const d=await r.json();if(!c.signal.aborted){setDados(d);setErro("");}}catch{if(!c.signal.aborted)setErro("Não foi possível consultar as referências cambiais.");}finally{if(!c.signal.aborted)setHistoricoConcluido(consultaHistorico);}})();
        return ()=>c.abort();
    },[caminho,consultaHistorico]);
    useEffect(()=>{
        if(fonte!=="BCB_PTAX_COMPRA"||arquivado||!data)return;
        const c=new AbortController();
        void(async()=>{setConsultando(true);setPrevia(null);setErroConsulta(false);try{const r=await apiFetch(`/api/dashboard/financeiro/cambio?${new URLSearchParams({data})}`,{signal:c.signal,cache:"no-store"});if(!r.ok)throw Error();const d=await r.json();if(!c.signal.aborted)setPrevia(d);}catch{if(!c.signal.aborted)setErroConsulta(true);}finally{if(!c.signal.aborted)setConsultando(false);}})();
        return ()=>c.abort();
    },[data,fonte,arquivado,revisao]);
    const atual=dados?.historico[0];
    async function salvar(){
        if(!dados||salvando||carregandoHistorico||arquivado)return;
        setSalvando(true);setErro("");setSucesso(false);
        try{
            const r=await apiFetch(caminho,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fonte,data,taxa,motivo,anteriorId:atual?.id??null,previaTaxa:previa?.compra,previaData:previa?.dataCotacao})});
            const d=await r.json();if(!r.ok)throw Error(typeof d.erro==="string"?d.erro:"Não foi possível registrar a referência cambial.");
            setDados(v=>v?{...v,historico:[d,...v.historico].slice(0,100)}:v);setMotivo("");setTaxa("");setSucesso(true);setHistoricoAberto(true);
        }catch(e){setErro(e instanceof Error?e.message:"Não foi possível registrar a referência cambial.");}finally{setSalvando(false);}
    }
    return <Card withBorder padding="md"><Stack gap="sm">
        <Title order={4}>{ui("Referências cambiais do projeto")}</Title>
        <Text size="xs" c="dimmed">{ui("Referências administrativas em BRL por 1 USD. Não representam pagamentos efetivos nem alteram valores contratuais.")}</Text>
        {dados && <Group><Badge>{ui("Moeda contratual")}: {dados.moeda}</Badge><Badge variant="light">{ui("Moeda preferencial")}: {dados.moedaPreferencial}</Badge></Group>}
        {atual?<><Text fw={700}>BRL {atual.taxa} / USD · {formatarPrazo(atual.dataCotacao)}</Text><Text size="xs" c="dimmed">{ui(atual.fonte==="MANUAL"?"Cotação manual":"PTAX compra")} · {atual.motivo}</Text></>:<Text size="sm" c="dimmed">{ui("Nenhuma referência registrada. Pendente de revisão.")}</Text>}
        {atual?.contingencia&&<Alert color="orange">{ui("Referência de contingência — pendente de revisão")}</Alert>}
        {erro && <Alert color="red">{ui(erro)} <Button size="xs" variant="subtle" disabled={salvando} onClick={()=>{setRevisaoHistorico(v=>v+1);setRevisao(v=>v+1);}}>{ui("Atualizar")}</Button></Alert>}
        {sucesso && <Alert color="green" role="status">{ui("Referência registrada. O histórico foi preservado.")}</Alert>}
        <Group justify="space-between">
            <Title order={5}>{ui("Histórico cambial")}</Title>
            <Group gap="xs" wrap="wrap">
                <Button variant="default" size="xs" disabled={salvando} loading={carregandoHistorico} onClick={()=>setRevisaoHistorico(v=>v+1)}>{ui("Atualizar")}</Button>
                <Button variant="filled" size="sm" disabled={!dados} aria-expanded={historicoAberto} aria-controls={historicoId}
                    leftSection={historicoAberto?<IconChevronUp size={18} aria-hidden="true"/>:<IconChevronDown size={18} aria-hidden="true"/>}
                    onClick={()=>setHistoricoAberto(v=>!v)}>{ui(historicoAberto?"Ocultar histórico":"Mostrar histórico")}</Button>
            </Group>
        </Group>
        {dados && <Text size="xs" c="dimmed">{ui("Registros exibidos")}: {dados.historico.length} · {ui("Até os 100 registros mais recentes.")}</Text>}
        <div id={historicoId} hidden={!historicoAberto}>
            {historicoAberto && dados && dados.historico.length > 0 && <Stack gap="xs" role="region" aria-label={ui("Histórico cambial")} tabIndex={0} style={{maxHeight:300,overflowY:"auto"}}>
                {dados.historico.map((r,i)=><Card key={r.id} withBorder padding="sm">
                    <Group justify="space-between"><Text fw={600} size="sm">BRL {r.taxa} / USD</Text><Badge variant="light" color={i===0?"green":"gray"}>{ui(i===0?"Referência atual":"Anterior")}</Badge></Group>
                    <Text size="xs">{ui("Data da cotação")}: {formatarPrazo(r.dataCotacao)} · {ui(r.fonte==="MANUAL"?"Cotação manual":"PTAX compra")}</Text>
                    {r.contingencia&&<Text size="xs" c="orange">{ui("Referência de contingência — pendente de revisão")}</Text>}
                    <Text size="sm" style={{overflowWrap:"anywhere"}}>{ui("Motivo do registro ou correção")}: {r.motivo}</Text>
                    <Text size="xs" c="dimmed">{ui("Registrado em")}: {formatarRegistro(r.registradoEm)}</Text>
                </Card>)}
            </Stack>}
        </div>
        {!dados && !erro && <Text size="sm" c="dimmed">{ui("Carregando")}</Text>}
        {!arquivado && dados && <>
            <Title order={5}>{ui("Nova referência cambial")}</Title>
            <NativeSelect label={ui("Fonte")} value={fonte} disabled={salvando} data={[{value:"BCB_PTAX_COMPRA",label:ui("PTAX compra")},{value:"MANUAL",label:ui("Cotação manual")}]} onChange={e=>{const f=e.currentTarget.value;if(f==="MANUAL"||f==="BCB_PTAX_COMPRA"){setFonte(f);setPrevia(null);setErroConsulta(false);}}}/>
            <CampoData label={ui("Data de referência")} value={data} onChange={v=>{setData(v);setPrevia(null);}} required disabled={salvando} minDate="1994-07-01" maxDate={hoje()}/>
            {fonte==="MANUAL"?<TextInput label={ui("Taxa BRL por 1 USD")} value={taxa} disabled={salvando} inputMode="decimal" maxLength={11} onChange={e=>setTaxa(e.currentTarget.value)}/>:<>
                {consultando && <Text size="sm">{ui("Consultando PTAX…")}</Text>}
                {erroConsulta && <Alert color="orange">{ui("Serviço cambial temporariamente indisponível.")}</Alert>}
                {previa && <Alert color={previa.cacheDesatualizado?"orange":"blue"}>BRL {previa.compra} / USD · {formatarPrazo(previa.dataCotacao)}{previa.cacheDesatualizado?` · ${ui("Provedor indisponível. Exibindo a última consulta em cache.")}`:""}</Alert>}
                <Button variant="subtle" size="xs" disabled={salvando||consultando} onClick={()=>setRevisao(v=>v+1)}>{ui("Consultar PTAX")}</Button>
            </>}
            <Textarea label={ui("Motivo do registro ou correção")} required minRows={2} maxLength={500} value={motivo} disabled={salvando} onChange={e=>setMotivo(e.currentTarget.value)}/>
            <Button loading={salvando} disabled={carregandoHistorico||!data||motivo.trim().length<3||(fonte==="MANUAL"?!taxa.trim():consultando||!previa)} onClick={()=>void salvar()}>{ui("Registrar referência")}</Button>
        </>}
    </Stack></Card>;
}
