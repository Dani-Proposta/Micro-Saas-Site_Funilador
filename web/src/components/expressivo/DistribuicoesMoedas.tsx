import { useEffect, useState } from "react";
import { Alert, Card, Group, Stack, Text, Badge } from "@mantine/core";
import { apiFetch } from "../../lib/api-fetch";
import { ContextoMoedaResumo } from "../../lib/contextoMoedaResumo";
import { DistribuicaoFinanceira, type GrupoFinanceiro } from "../GraficosFinanceiros";
import { useInterface } from "../../i18n/interface";
import { formatarValor } from "../../lib/comercial";

type Moeda = "BRL"|"USD";
type Dados = {moeda:Moeda; total:string; porCliente:GrupoFinanceiro[]; porProjeto:GrupoFinanceiro[]};
type Props = {consulta:string; atualizacao:unknown; historico:boolean; onSelecionar:(moeda:Moeda,tipo:"cliente"|"projeto",id:string)=>void};
function DistribuicaoMoeda({moeda,consulta,atualizacao,historico,onSelecionar}:Props&{moeda:Moeda}) {
    const ui=useInterface();
    const [estado,setEstado]=useState<{consulta:string;dados?:Dados;erro?:boolean}|null>(null);
    useEffect(()=>{
        const controller=new AbortController();
        const p=new URLSearchParams(consulta);p.set("moeda",moeda);p.set("pagina","1");
        void (async()=>{
            try{
                const r=await apiFetch(`/api/dashboard/financeiro/detalhes?${p}`,{signal:controller.signal,cache:"no-store"});
                const d=await r.json() as Dados;
                if(!r.ok||d.moeda!==moeda||typeof d.total!=="string"||!Array.isArray(d.porCliente)||!Array.isArray(d.porProjeto))throw new Error("Dados incompatíveis");
                if(!controller.signal.aborted)setEstado({consulta,dados:d});
            }catch{if(!controller.signal.aborted)setEstado({consulta,erro:true});}
        })();
        return ()=>controller.abort();
    },[consulta,moeda,atualizacao]);
    const atual=estado?.consulta===consulta?estado:null;
    return <ContextoMoedaResumo.Provider value={moeda}><Stack gap="xs" className="fc-moeda-painel" data-moeda={moeda}>
        <Card withBorder className="fc-moeda-titulo"><Group justify="space-between" wrap="wrap"><Badge variant="light">{moeda}</Badge><Text fw={800}>{atual?.dados?formatarValor(atual.dados.total,moeda):"—"}</Text></Group><Text size="xs" c="dimmed">{ui("Total original de toda a seleção")}</Text></Card>
        {atual?.erro?<Alert color="orange">{ui("Não foi possível carregar a distribuição desta moeda.")}</Alert>:atual?.dados?<DistribuicaoFinanceira mostrarTotal={false} clientes={atual.dados.porCliente} projetos={atual.dados.porProjeto} total={atual.dados.total} historico={historico} onSelecionar={(tipo,id)=>onSelecionar(moeda,tipo,id)}/>:<Text size="sm" c="dimmed" role="status">{ui("Carregando distribuição...")}</Text>}
    </Stack></ContextoMoedaResumo.Provider>;
}
export function DistribuicoesMoedas(props:Props){
    const ui=useInterface();
    return <Stack gap="sm"><Text size="xs" c="dimmed">{ui("Distribuições independentes: cada gráfico tem sua própria moeda e escala.")}</Text><div className="fc-moedas-grade">{(["BRL","USD"] as const).map(m=><DistribuicaoMoeda key={m} moeda={m} {...props}/>)}</div></Stack>;
}
