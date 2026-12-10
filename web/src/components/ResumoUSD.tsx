import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Card, Group, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import { useNavigate } from "react-router";
import { apiFetch } from "../lib/api-fetch";
import { useInterface } from "../i18n/interface";
import { formatarValor } from "../lib/comercial";
import { useAtualizacaoPeriodica } from "../hooks/useAtualizacaoPeriodica";
type Resumo={moeda:string;recebidoMes:string;aReceberMes:string;totalPendente:string;atrasado:string};
export function ResumoUSD({revisao=0}:{revisao?:number}) {
 const ui=useInterface(),navigate=useNavigate();
 const [dados,setDados]=useState<Resumo|null>(null),[erro,setErro]=useState(false);
 const carregar=useCallback(async(signal:AbortSignal)=>{try{const r=await apiFetch("/api/dashboard/financeiro?moeda=USD",{signal,cache:"no-store"});const d=await r.json();if(!r.ok||d.moeda!=="USD")throw new Error();if(!signal.aborted){setDados(d);setErro(false);}}catch{if(!signal.aborted){setErro(true);setDados(null);}}},[]);
 const atualizar=useAtualizacaoPeriodica(carregar,60000);
 const ultimaRevisao=useRef(revisao);
 useEffect(()=>{if(ultimaRevisao.current!==revisao){ultimaRevisao.current=revisao;atualizar();}},[revisao,atualizar]);
 return <Card withBorder padding="sm"><Stack gap="sm"><Group justify="space-between"><Title order={3}>{ui("Resumo financeiro")} <Badge>USD</Badge></Title><Button size="xs" variant="light" onClick={()=>atualizar()}>{ui("Atualizar")}</Button></Group><Text size="xs" c="dimmed">{ui("Valores originais em USD, sem conversão ou soma com BRL.")}</Text>{erro?<Alert color="red">{ui("Não foi possível carregar o financeiro")}</Alert>:!dados?<Text size="sm">{ui("Carregando financeiro...")}</Text>:<SimpleGrid cols={{base:1,xs:2,lg:4}}>{([{label:"Recebido no mês",chave:"recebidoMes",categoria:"recebidos"},{label:"A receber no mês",chave:"aReceberMes",categoria:"mes"},{label:"Total pendente",chave:"totalPendente",categoria:"todos"},{label:"Pagamentos atrasados",chave:"atrasado",categoria:"atrasado"}] as const).map(item=><Card key={item.chave} withBorder><Stack gap="xs"><Text size="sm">{ui(item.label)}</Text><Text fw={700} size="xl">{formatarValor(dados[item.chave],"USD")}</Text><Button size="xs" variant="light" onClick={()=>navigate(`/financeiro?moeda=USD&categoria=${item.categoria}`)}>{ui("Consultar")}</Button></Stack></Card>)}</SimpleGrid>}</Stack></Card>;
}
