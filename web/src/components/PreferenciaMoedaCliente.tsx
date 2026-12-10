import { useEffect, useState } from "react";
import { Alert, Button, NativeSelect, Stack, Text } from "@mantine/core";
import { apiFetch } from "../lib/api-fetch";
import { useInterface } from "../i18n/interface";
type Moeda = "BRL" | "USD";
type Dados = {clienteId:string;moedaPreferencial:Moeda};
export function PreferenciaMoedaCliente() {
    const ui=useInterface();
    const [dados,setDados]=useState<Dados|null>(null);
    const [moeda,setMoeda]=useState<Moeda>("BRL");
    const [ocupado,setOcupado]=useState(false);
    const [erro,setErro]=useState("");
    const [sucesso,setSucesso]=useState(false);
    const [revisao,setRevisao]=useState(0);
    useEffect(()=>{
        const controller=new AbortController();
        void (async()=>{try {
            const r=await apiFetch("/api/me/moeda-preferencial",{signal:controller.signal,cache:"no-store"});
            if(!r.ok) throw new Error();
            const d:Dados=await r.json();
            if(!controller.signal.aborted){setDados(d);setMoeda(d.moedaPreferencial);setErro("");}
        } catch {if(!controller.signal.aborted)setErro("Não foi possível consultar a moeda preferencial.");}})();
        return ()=>controller.abort();
    },[revisao]);
    async function salvar(){
        if(!dados || ocupado)return;
        setOcupado(true);setErro("");setSucesso(false);
        try{
            const r=await apiFetch("/api/me/moeda-preferencial",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({clienteId:dados.clienteId,moedaPreferencial:moeda})});
            const d=await r.json();
            if(!r.ok || d.clienteId!==dados.clienteId || d.moedaPreferencial!==moeda)throw new Error();
            setDados(d);setSucesso(true);
        }catch{setErro("Não foi possível salvar a moeda preferencial.");}finally{setOcupado(false);}
    }
    return <Stack gap="xs">
        <NativeSelect label={ui("Moeda preferencial")} data={[{value:"BRL",label:ui("BRL — Real brasileiro")},{value:"USD",label:ui("USD — Dólar americano")}]} value={moeda} disabled={!dados || ocupado} onChange={e=>{const m=e.currentTarget.value;if(m==="BRL"||m==="USD"){setMoeda(m);setSucesso(false);}}}/>
        <Text c="dimmed" size="xs">{ui("Preferência para futuros contratos. Não altera projetos existentes.")}</Text>
        {erro && <Alert color="red">{ui(erro)}</Alert>}
        {sucesso && <Alert color="green">{ui("Moeda preferencial salva.")}</Alert>}
        {!dados && erro && <Button variant="default" onClick={()=>setRevisao(v=>v+1)}>{ui("Tentar novamente")}</Button>}
        <Button loading={ocupado} disabled={!dados || dados.moedaPreferencial===moeda} onClick={()=>void salvar()}>{ui("Salvar")}</Button>
    </Stack>;
}
