import { useEffect, useState } from "react";
import { Alert, Button, Group, Modal, Radio, Stack, Text } from "@mantine/core";
import { apiFetch } from "../lib/api-fetch";
import { useInterface } from "../i18n/interface";
type Moeda="BRL"|"USD";
type Dados={clienteId:string;moedaPreferencial:Moeda;moedaSugerida:Moeda;confirmada:boolean};
export function EscolhaMoedaInicial({clienteId}:{clienteId:string}){
 const ui=useInterface();
 const [dados,setDados]=useState<Dados|null>(null),[escolha,setEscolha]=useState<Moeda|null>(null),[erro,setErro]=useState(false),[salvando,setSalvando]=useState(false),[revisao,setRevisao]=useState(0);
 useEffect(()=>{const c=new AbortController();void (async()=>{try{const r=await apiFetch("/api/me/moeda-preferencial",{signal:c.signal,cache:"no-store"});if(!r.ok)throw new Error();const d:Dados=await r.json();if(d.clienteId!==clienteId||typeof d.confirmada!=="boolean"||!["BRL","USD"].includes(d.moedaSugerida))throw new Error();if(!c.signal.aborted){setDados(d);setErro(false);}}catch{if(!c.signal.aborted)setErro(true);}})();return()=>c.abort();},[clienteId,revisao]);
 async function salvar(m:Moeda){if(!dados||salvando)return;setSalvando(true);setErro(false);try{const r=await apiFetch("/api/me/moeda-preferencial",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({clienteId,moedaPreferencial:m})});const d=await r.json();if(!r.ok||d.clienteId!==clienteId||d.moedaPreferencial!==m||!d.confirmada)throw new Error();setDados({...dados,...d});}catch{setErro(true);}finally{setSalvando(false);}}
 return <>{!dados&&erro&&<Alert color="orange" title={ui("Não foi possível consultar a moeda preferencial.")}><Button variant="light" onClick={()=>{setErro(false);setRevisao(v=>v+1);}}>{ui("Tentar novamente")}</Button></Alert>}
 <Modal opened={!!dados&&!dados.confirmada} onClose={()=>{}} closeOnEscape={false} closeOnClickOutside={false} withCloseButton={false} centered title={ui("Escolha sua moeda preferencial")}>
 <Stack gap="md"><Text size="sm">{ui("Esta moeda será usada nas novas solicitações. Você poderá alterá-la em Minha conta, sem mudar contratos existentes.")}</Text>
 <Radio.Group label={ui("Moeda preferencial")} value={escolha??""} onChange={v=>{if(v==="BRL"||v==="USD")setEscolha(v);}}><Stack gap="sm" mt="xs"><Radio value="BRL" disabled={salvando} label={ui("BRL — Real brasileiro")}/><Radio value="USD" disabled={salvando} label={ui("USD — Dólar americano")}/></Stack></Radio.Group>
 <Text size="xs" c="dimmed">{ui("Sugestão conforme seu idioma")}: {dados?.moedaSugerida}</Text>
 {erro&&<Alert color="red">{ui("Não foi possível salvar a moeda preferencial.")}</Alert>}
 <Group grow><Button variant="default" disabled={salvando} onClick={()=>dados&&void salvar(dados.moedaSugerida)}>{ui("Usar padrão")}</Button><Button loading={salvando} disabled={!escolha} onClick={()=>escolha&&void salvar(escolha)}>{ui("Confirmar")}</Button></Group></Stack></Modal></>;
}
