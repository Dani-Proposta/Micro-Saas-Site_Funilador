import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Group, Modal, Popover, Stack, Text, TextInput, Textarea } from '@mantine/core';
import { useInterface, regiaoInterface } from '../i18n/interface';
import { apiFetch } from '../lib/api-fetch';
import { equivalenteEmBRL as equivalente, taxaValida } from '../lib/resumoMultimoeda';
import { formatarValor, formatarPrazo } from '../lib/comercial';
import { avaliacaoRecebimentoBRL } from '../lib/csvFinanceiro';
import { CampoData } from './CampoData';
import { IconChevronDown, IconChevronUp } from '@tabler/icons-react';
import { useMediaQuery } from '@mantine/hooks';
import '../styles/FinanceiroCentral.css';
type Previa={compra:string;dataCotacao:string;dataSolicitada:string;cacheDesatualizado:boolean;fonte:string;par:string};
export type DadosCambioRecebimento={taxaEfetiva?:string|null;equivalenteBRL?:string|null;taxaReferencia?:string|null;dataReferencia?:string|null;referenciaContingencia?:boolean|null;equivalenteReferenciaBRL?:string|null};
export function PreviaCambioRecebimento({data,valor,taxaEfetiva}:{data:string;valor:string;taxaEfetiva:string}){
 const ui=useInterface();
 const [estado,setEstado]=useState<{data:string;cotacao:Previa|null}|null>(null);
 const [revisao,setRevisao]=useState(0);
 useEffect(()=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(data))return;const c=new AbortController();void(async()=>{try{const r=await apiFetch(`/api/dashboard/financeiro/cambio?${new URLSearchParams({data})}`,{signal:c.signal,cache:'no-store'});if(!r.ok)throw Error();const p:Previa=await r.json();if(p.fonte!=='BCB_PTAX'||p.par!=='USD/BRL'||p.dataSolicitada!==data||p.dataCotacao>data||!taxaValida(p.compra))throw Error();if(!c.signal.aborted)setEstado({data,cotacao:p});}catch{if(!c.signal.aborted)setEstado({data,cotacao:null});}})();return()=>c.abort();},[data,revisao]);
 const atual=estado?.data===data?estado:null;
 const p=atual?.cotacao;
 const efetivo=taxaEfetiva.trim()?equivalente(valor,taxaEfetiva):null;
 return <Stack gap={6}>
  {!atual?<Text size="xs" c="dimmed">{ui('Consultando PTAX…')}</Text>:p?<Alert color={p.cacheDesatualizado?'orange':'blue'}><Text size="sm">{ui('Referência automática')}: {p.compra} BRL/USD · {formatarPrazo(p.dataCotacao)}</Text><Text size="xs">{ui('Equivalente estimado em BRL')}: {formatarValor(equivalente(valor,p.compra),'BRL')}</Text>{p.cacheDesatualizado&&<Text size="xs">{ui('Referência de contingência — pendente de revisão')}</Text>}</Alert>:<Alert color="orange">{ui('Sem referência disponível — pendente de revisão')} <Button size="compact-xs" variant="light" onClick={()=>{setEstado(null);setRevisao(v=>v+1);}}>{ui('Consultar PTAX')}</Button></Alert>}
  {efetivo!==null&&<Text size="sm" fw={600}>{ui('Equivalente histórico antes de tarifas')}: {formatarValor(efetivo,'BRL')}</Text>}
  <Text size="xs" c="dimmed">{ui('Sem taxa manual, a PTAX histórica será usada para avaliação em BRL; não é uma conversão bancária comprovada.')}</Text>
 </Stack>;
}
export function ValorAvaliacaoRecebimento({dados,anulado=false}:{dados:DadosCambioRecebimento;anulado?:boolean}){
 const ui=useInterface(); const a=avaliacaoRecebimentoBRL({...dados,moeda:'USD',valor:'0'});
 return <Stack gap={2} align="flex-end">
 <Text fw={700} size="sm" td={anulado?'line-through':undefined}>{a.valor===null?'—':formatarValor(a.valor,'BRL')}</Text>
 <Group gap={5} wrap="nowrap" justify="flex-end"><Text size="xs" c={a.tipo==='CONTINGENCIA'||a.tipo==='PENDENTE'?'orange':'dimmed'}>{ui(a.tipo==='EFETIVA'?'Taxa efetiva':a.tipo==='PTAX'?'PTAX · estimativa':a.tipo==='CONTINGENCIA'?'Contingência — revisar':'Sem referência — revisar')}</Text><Popover width="min(280px, 85vw)" withArrow position="bottom-end"><Popover.Target><button type="button" className="fc-ajuda-texto fc-ajuda-pequena" aria-label={ui('Taxa aplicada na avaliação')}>?</button></Popover.Target><Popover.Dropdown><Text size="sm">{ui(a.tipo==='EFETIVA'?'Equivalente pela taxa efetiva':a.tipo==='PTAX'?'Avaliação histórica, não conversão bancária comprovada.':a.tipo==='CONTINGENCIA'?'Estimativa de contingência — revisar':'Sem referência disponível — pendente de revisão')}</Text>{a.taxa&&<Text size="xs" mt={5}>{a.taxa} BRL/USD{dados.dataReferencia&&a.tipo!=='EFETIVA'?` · ${formatarPrazo(dados.dataReferencia)}`:''}</Text>}{a.tipo==='EFETIVA'&&dados.taxaReferencia&&<Text size="xs" c="dimmed" mt={5}>{ui('Referência automática')}: {dados.taxaReferencia} BRL/USD · {formatarPrazo(dados.dataReferencia)}</Text>}</Popover.Dropdown></Popover></Group>
 </Stack>;
}
export function ResumoCambioRecebimento({dados}:{dados:DadosCambioRecebimento}){
 const ui=useInterface();const a=avaliacaoRecebimentoBRL({...dados,moeda:'USD',valor:'0'});
 return <details className="fc-detalhes-discretos"><summary>{ui("Detalhes do câmbio")}</summary><Stack gap={6} mt="xs">
 <Group justify="space-between" wrap="wrap"><Text size="xs" fw={600}>{ui('Taxa aplicada na avaliação')}</Text><Badge variant="light" color={a.tipo==='CONTINGENCIA'||a.tipo==='PENDENTE'?'orange':a.tipo==='EFETIVA'?'green':'blue'}>{ui(a.tipo==='EFETIVA'?'Taxa efetiva informada':a.tipo==='PTAX'?'PTAX automática — estimativa':a.tipo==='CONTINGENCIA'?'PTAX de contingência — revisar':'Sem referência — revisar')}</Badge></Group>
 <Text size="sm" fw={600}>{a.taxa?`${a.taxa} BRL/USD`:'—'}{a.tipo==='PTAX'||a.tipo==='CONTINGENCIA'?` · ${dados.dataReferencia?formatarPrazo(dados.dataReferencia):'—'}`:''}</Text>
 {a.tipo==='EFETIVA'&&dados.taxaReferencia&&<Text size="xs" c="dimmed">{ui('Referência automática')}: {dados.taxaReferencia} BRL/USD · {formatarPrazo(dados.dataReferencia)}</Text>}
 {a.tipo==='PTAX'||a.tipo==='CONTINGENCIA'?<Text size="xs" c="dimmed">{ui('Avaliação histórica, não conversão bancária comprovada.')}</Text>:null}
 </Stack></details>;
}
type HistoricoCambio={taxaOriginal:string|null;taxaVigente:string|null;referenciaVigente:string|null;referenciaContingencia:boolean|null;historico:{id:string;tipo:string;taxa:string;dataCotacao:string|null;contingencia:boolean;motivo:string;registradoEm:string}[]};
export function RevisarCambioRecebimento({id,onAtualizar}:{id:string;onAtualizar:()=>void}){
 const ui=useInterface();
 const [aberto,setAberto]=useState(false);
 const mobile=useMediaQuery('(max-width: 36em)',false,{getInitialValueInEffect:false});
 const [historico,setHistorico]=useState<HistoricoCambio|null>(null);
 const [expandido,setExpandido]=useState(false);
 const [revisao,setRevisao]=useState(0);
 const [taxa,setTaxa]=useState('');const [motivo,setMotivo]=useState('');const [dataConversao,setData]=useState('');
 const [salvando,setSalvando]=useState(false);const [erro,setErro]=useState('');const [aviso,setAviso]=useState('');
 useEffect(()=>{if(!aberto)return;const c=new AbortController();void(async()=>{try{const r=await apiFetch(`/api/dashboard/financeiro/recebimentos/${id}/cambio`,{signal:c.signal,cache:"no-store"});if(!r.ok)throw Error();const d=await r.json();if(!c.signal.aborted)setHistorico(d);}catch{if(!c.signal.aborted){setHistorico(null);setErro('Não foi possível carregar o histórico cambial.');}}})();return()=>c.abort();},[aberto,id,revisao]);
 async function salvar(tipo:'REFERENCIA'|'EFETIVA'|'AUTOMATICA'){
  if(salvando)return;setSalvando(true);setErro('');setAviso('');
  try{const r=await apiFetch(`/api/dashboard/financeiro/recebimentos/${id}/cambio`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tipo,taxa:tipo==='EFETIVA'?taxa:undefined,dataConversao:tipo==='EFETIVA'?dataConversao:undefined,motivo:tipo==='REFERENCIA'?'Reconsulta da referência histórica':tipo==='AUTOMATICA'?'Retorno explícito à avaliação automática':motivo})});const d=await r.json();if(!r.ok)throw Error(d.erro??'Não foi possível concluir a operação');
   if(tipo==='REFERENCIA'){setHistorico(null);setRevisao(v=>v+1);setAviso('Referência consultada. A taxa manual não foi alterada.');}
   else{setAberto(false);setTaxa('');setMotivo('');setData('');}onAtualizar();
  }catch(e){setErro(e instanceof Error?e.message:'Não foi possível concluir a operação');}finally{setSalvando(false);}
 }
 return <><Button size="compact-xs" variant="light" onClick={()=>{setErro('');setAviso('');setHistorico(null);setExpandido(false);setTaxa('');setMotivo('');setData('');setAberto(true);}}>{ui('Revisar câmbio')}</Button>
 <Modal opened={aberto} onClose={()=>{if(!salvando)setAberto(false);}} title={ui('Revisar câmbio')} size="lg" fullScreen={mobile} closeOnClickOutside={!salvando} closeOnEscape={!salvando} withCloseButton={!salvando} classNames={{content:'fc-revisao-modal'}}>
 <Stack gap="md">
 <Text size="sm">{ui('A revisão acrescenta um registro; o pagamento e as taxas anteriores são preservados.')}</Text>
 {historico&&<Card withBorder padding="md"><Stack gap="sm">
 <Group justify="space-between" wrap="wrap"><Text fw={700}>{ui('Taxa aplicada na avaliação')}</Text><Badge color={historico.taxaVigente?'green':historico.referenciaContingencia||!historico.referenciaVigente?'orange':'blue'}>{ui(historico.taxaVigente?'Taxa efetiva informada':historico.referenciaVigente?(historico.referenciaContingencia?'PTAX de contingência — revisar':'PTAX automática — estimativa'):'Sem referência — revisar')}</Badge></Group>
 <Text fw={700} size="lg">{historico.taxaVigente??historico.referenciaVigente??'—'} BRL/USD</Text>
 <Text size="xs" c="dimmed">{ui('Referência automática')}: {historico.referenciaVigente??'—'}</Text>
 <Button variant="default" onClick={()=>void salvar('REFERENCIA')} disabled={salvando}>{ui('Consultar PTAX da data do recebimento')}</Button>
 {historico.taxaVigente&&<><Text size="xs" c="dimmed">{ui('Usar PTAX retira a taxa manual da avaliação vigente, mas preserva o registro anterior no histórico. Não confirma uma conversão bancária.')}</Text><Button variant="filled" color="blue" disabled={salvando||!historico.referenciaVigente} onClick={()=>void salvar('AUTOMATICA')}>{ui('Usar PTAX na avaliação')}</Button></>}
 </Stack></Card>}
 {!historico&&!erro&&<Text size="sm" c="dimmed">{ui('Carregando histórico cambial…')}</Text>}{!historico&&erro&&<Button variant="light" onClick={()=>{setErro('');setRevisao(v=>v+1);}}>{ui('Atualizar')}</Button>}
 {aviso&&<Alert color="blue">{ui(aviso)}</Alert>}
 <Text fw={700}>{ui('Taxa efetiva informada')}</Text>
 <TextInput label={ui('Taxa efetiva (BRL por USD)')} value={taxa} disabled={salvando} inputMode="decimal" maxLength={11} onChange={e=>setTaxa(e.currentTarget.value)}/>
 <CampoData label={ui('Data da conversão (se conhecida)')} value={dataConversao} onChange={setData} disabled={salvando}/>
 <Textarea label={ui('Motivo do registro ou correção')} value={motivo} onChange={e=>setMotivo(e.currentTarget.value)} maxLength={500} disabled={salvando}/>
 {erro&&<Alert color="red">{ui(erro)}</Alert>}
 <Button loading={salvando} disabled={!taxaValida(taxa.trim().replace(',','.'))||motivo.trim().length<3} onClick={()=>void salvar('EFETIVA')}>{ui('Confirmar taxa efetiva')}</Button>
 {historico&&<Stack gap="sm"><Group justify="space-between" wrap="wrap"><Text fw={600}>{ui('Histórico cambial')} ({historico.historico.length+(historico.taxaOriginal?1:0)})</Text><Button variant="filled" size="xs" rightSection={expandido?<IconChevronUp size={16}/>:<IconChevronDown size={16}/>} aria-expanded={expandido} onClick={()=>setExpandido(v=>!v)}>{ui(expandido?'Ocultar histórico':'Mostrar histórico')}</Button></Group>
 {expandido&&<Stack gap="sm"><Text size="xs" c="dimmed">{ui("Até os 100 registros mais recentes.")}</Text>{historico.historico.map((r,i)=><Card key={r.id} withBorder padding="md" radius="md"><Stack gap={6}><Group justify="space-between" wrap="wrap"><Badge color={r.tipo==='EFETIVA'?'green':r.contingencia?'orange':'blue'} variant="light">{ui(r.tipo==='AUTOMATICA'?'Avaliação automática selecionada':r.tipo==='EFETIVA'?'Taxa efetiva informada':r.contingencia?'PTAX de contingência — revisar':'PTAX automática — estimativa')}</Badge>{!historico.historico.slice(0,i).some(x=>x.tipo===r.tipo)&&<Badge variant="outline">{ui('Última taxa deste tipo')}</Badge>}</Group><Text fw={700}>{r.taxa} BRL/USD</Text><Text size="xs" c="dimmed">{ui('Data da cotação')}: {r.dataCotacao?formatarPrazo(r.dataCotacao):'—'}</Text><Text size="sm">{ui(r.motivo)}</Text><Text size="xs" c="dimmed">{ui('Registrado em')}: {new Date(r.registradoEm).toLocaleString(regiaoInterface(), {timeZone:"America/Sao_Paulo"})}</Text></Stack></Card>)}{historico.taxaOriginal&&<Card withBorder padding="md"><Text size="xs" c="dimmed">{ui('Taxa efetiva original')}</Text><Text fw={600}>{historico.taxaOriginal} BRL/USD</Text></Card>}</Stack>}
 </Stack>}
 </Stack></Modal></>;
}
