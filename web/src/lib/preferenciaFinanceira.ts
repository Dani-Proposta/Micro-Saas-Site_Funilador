import { useSyncExternalStore } from 'react';
import { authClient } from './auth-client';
import type { VisaoFinanceira, MoedaResumo } from './resumoMultimoeda';
const evento='funilador:financeiro:preferencia';
const memoria=new Map<string,string>();
const padrao={visao:'BRL' as VisaoFinanceira,base:'BRL' as MoedaResumo};
function subscribe(fn:()=>void){window.addEventListener(evento,fn);const externo=(e:StorageEvent)=>{if(e.key)memoria.delete(e.key);else memoria.clear();fn();};window.addEventListener('storage',externo);return()=>{window.removeEventListener(evento,fn);window.removeEventListener('storage',externo);};}
export function usePreferenciaFinanceira(){
 const {data}=authClient.useSession();
 const chave=data?.user.id?`funilador:financeiro:v1:${data.user.id}`:null;
 const raw=useSyncExternalStore(subscribe,()=>{try{return chave?memoria.get(chave)??localStorage.getItem(chave)??'':'';}catch{return chave?memoria.get(chave)??'':''; }},()=> '');
 let valor=padrao;
 try{const p=JSON.parse(raw);valor={visao:p.visao==='USD'||p.visao==='consolidado'?p.visao:'BRL',base:p.base==='USD'?'USD':'BRL'};}catch{/* padrão */}
 function salvar(visao:VisaoFinanceira,base:MoedaResumo){if(!chave)return;const raw=JSON.stringify({visao,base});memoria.set(chave,raw);try{localStorage.setItem(chave,raw);}catch{/* memória continua disponível */}window.dispatchEvent(new Event(evento));}
 return {valor,salvar};
}
