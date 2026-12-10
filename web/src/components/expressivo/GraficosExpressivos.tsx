import { useTranslation } from "react-i18next";
import { useInterface, regiaoInterface } from "../../i18n/interface";
import { useId, useState } from "react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Button, Card, Group, Modal, Select, Stack, Text, Table, Center } from "@mantine/core";
import { useElementSize, useMediaQuery } from "@mantine/hooks";
import { Area, Bar, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, Pie, PieChart, ReferenceLine, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { IconMaximize, IconMinimize, IconRotateClockwise, IconChartBar, IconTable } from "@tabler/icons-react";
import { useMovimentoReduzido } from "../../lib/contextoAparencia";
import { usePreferenciasExpressivo } from "../../lib/expressivo";
import { useFormatoResumo, useMoedaResumo } from "../../lib/contextoMoedaResumo";
import "@mantine/charts/styles.css";
import { mapaConcentracao } from "../../lib/estadosFinanceiros";

type Modo = "barras"|"linha"|"area"|"pontos"|"combinado"|"rosca"|"bolhas"|"medidor"|"anel"|"horizontal"|"faixas"|"mapa";
const rotulos:Record<Modo,string>={barras:"Barras",linha:"Linhas",area:"Área",pontos:"Dispersão / pontos",combinado:"Combinado",rosca:"Rosca",bolhas:"Bolhas",medidor:"Medidor",anel:"Anel de composição",horizontal:"Barras horizontais",faixas:"Faixas proporcionais",mapa:"Mapa de concentração"};
type Linha = {id:string;nome:string;valor:number;secundario?:number;acumulado?:number;dia?:number;cor?:string};
const cores=["var(--mantine-color-teal-5)","var(--mantine-primary-color-5)","var(--mantine-color-orange-5)","var(--mantine-color-blue-5)","var(--mantine-color-pink-5)","var(--mantine-color-cyan-5)","var(--mantine-color-violet-5)","var(--mantine-color-yellow-5)","var(--mantine-color-gray-5)"];


const numero=(v:string|undefined)=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;

// Medição do espaço real: o canvas nunca depende de height:100% de uma Stack.
function AreaGrafico({altura,children}:{altura:number;children:(largura:number)=>ReactNode}) {
    const ui = useInterface();
    const {ref,width}=useElementSize<HTMLDivElement>();
    return <div ref={ref} className="ex-plot" onTouchMoveCapture={e=>e.stopPropagation()} style={{height:altura,minHeight:altura,flex:`0 0 ${altura}px`,minWidth:0,width:"100%"}}>{width>0 ? children(Math.floor(width)) : <Center h={altura}><Text size="xs" c="dimmed">{ui("Preparando gráfico…")}</Text></Center>}</div>;
}

// Anel com valores reais, setores focáveis pela legenda e leitura por mouse/toque.
function AnelComposicao({dados,total}: {dados:Linha[];total:number}) {
    const formatarValor=useFormatoResumo();
    const moeda=(v:number)=>formatarValor(String(v));
    const ui = useInterface();
    const reduzir=useMovimentoReduzido();
    const [ativo,setAtivo]=useState<string|null>(null);
    const positivo=dados.filter(d=>d.valor>0);
    const atual=dados.find(d=>d.id===ativo);
    const ponto=(angulo:number)=>`${85+67*Math.cos(angulo)} ${85+67*Math.sin(angulo)}`;
    const arco=(inicio:number,fracao:number)=>{
        const a=inicio*2*Math.PI-Math.PI/2;
        if(fracao>=1-1e-12)return `M ${ponto(a)} A 67 67 0 0 1 ${ponto(a+Math.PI)} A 67 67 0 0 1 ${ponto(a+2*Math.PI)}`;
        return `M ${ponto(a)} A 67 67 0 ${fracao>.5?1:0} 1 ${ponto(a+fracao*2*Math.PI)}`;
    };
    const pct=(v:number)=>`${(100*v/total).toLocaleString(regiaoInterface(),{maximumFractionDigits:1})}%`;
    return <div className="ex-anel-layout" onPointerLeave={e=>{if(e.pointerType==="mouse")setAtivo(null);}}>
        <div className="ex-anel-grafico"><svg viewBox="0 0 170 170" role="img" aria-label={ui("Composição dos recebíveis")}>
            <circle cx="85" cy="85" r="67" stroke="var(--mantine-color-default-border)" strokeWidth="22" fill="none"/>
            {positivo.map((d,i)=>{const inicio=positivo.slice(0,i).reduce((s,item)=>s+item.valor,0)/total;return <motion.path key={d.id} d={arco(inicio,d.valor/total)} fill="none" stroke={d.cor??cores[i%cores.length]} initial={reduzir?false:{pathLength:0}} animate={{pathLength:1,strokeWidth:ativo===d.id?28:22,opacity:ativo && ativo!==d.id ? .4 : 1}} transition={{duration:reduzir?0:.55,ease:"easeOut"}} onPointerEnter={e=>{if(e.pointerType==="mouse")setAtivo(d.id);}} onClick={()=>setAtivo(d.id)}><title>{d.nome}: {pct(d.valor)} · {moeda(d.valor)}</title></motion.path>;})}
        </svg><div className="ex-anel-centro" aria-live="polite"><Text size="xs" c="dimmed">{atual?.nome??"Total"}</Text><Text fw={800} size="lg" className="ex-anel-centro-total" data-longo={(atual?pct(atual.valor):moeda(total)).length>12} title={atual?pct(atual.valor):moeda(total)}>{atual?pct(atual.valor):moeda(total)}</Text>{atual&&<Text size="xs" className="ex-anel-centro-valor" data-longo={moeda(atual.valor).length>12}>{moeda(atual.valor)}</Text>}</div></div>
        <div className="ex-anel-legenda">{dados.map((d,i)=><button type="button" key={d.id} data-ativo={ativo===d.id} onPointerEnter={e=>{if(e.pointerType==="mouse")setAtivo(d.id);}} onFocus={()=>setAtivo(d.id)} onBlur={()=>setAtivo(null)} onClick={()=>setAtivo(d.id)} aria-label={`${d.nome}: ${pct(d.valor)}, ${moeda(d.valor)}`}><span className="ex-anel-amostra" style={{background:d.cor??cores[i%cores.length]}}/><span className="ex-anel-nome">{d.nome}</span><strong>{pct(d.valor)}</strong><span className="ex-anel-valor">{moeda(d.valor)}</span></button>)}</div>
    </div>;
}

// Medidor responsivo: a mesma proporção financeira, sem a caixa fixa da biblioteca.
function MedidorExpressivo({valor,dados}: {valor:number;dados:Linha[]}) {
    const formatar=useFormatoResumo();
    const vencido=dados.find(d=>d.id==="vencido")?.valor??0;
    const aVencer=dados.find(d=>d.id==="a-vencer")?.valor??0;
    const semData=dados.find(d=>d.id==="sem-data")?.valor??0;
    const ui = useInterface();
    const reduzir=useMovimentoReduzido();
    const v=Math.min(100,Math.max(0,valor));
    const texto=`${v.toLocaleString(regiaoInterface(),{maximumFractionDigits:1})}%`;
    const arco="M 48 168 A 94 94 0 1 1 192 168";
    // O arco cobre aproximadamente 260 graus, com o número no centro geométrico.
    return <div className="ex-medidor-layout"><div className="ex-medidor-figura"><svg viewBox="0 0 240 206" role="meter" aria-label={ui("Saldos com vencimento atrasados")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}><path d={arco} fill="none" stroke="var(--mantine-color-default-border)" strokeWidth="16" strokeLinecap="round"/>{v>0&&<motion.path d={arco} fill="none" stroke="var(--mantine-color-red-5)" strokeWidth="16" strokeLinecap="round" initial={reduzir?false:{pathLength:0}} animate={{pathLength:v/100}} transition={{duration:reduzir?0:1.1,ease:[.22,1,.36,1]}}/>}<text x="120" y="114" textAnchor="middle" fontSize="30" fontWeight="800" fill="currentColor">{texto}</text><text x="120" y="133" textAnchor="middle" fontSize="11" fill="var(--mantine-color-dimmed)">{ui("Em atraso").toUpperCase()}</text><text x="37" y="193" textAnchor="middle" fontSize="11" fill="var(--mantine-color-dimmed)">0%</text><text x="203" y="193" textAnchor="middle" fontSize="11" fill="var(--mantine-color-dimmed)">100%</text></svg></div><div className="ex-medidor-descricao"><Text size="sm" fw={750}>{ui("Saldos com vencimento")}</Text><Text size="sm" c="dimmed">{texto} {ui("dos saldos com data estão atrasados.")}</Text><Text size="xs" c="dimmed">{ui("Valores sem vencimento não entram neste cálculo.")}</Text><div className="fc-medidor-dados">{[{nome:ui("Atrasado"),valor:vencido,cor:"red"},{nome:ui("Não vencido"),valor:aVencer,cor:"teal"},{nome:ui("Saldos com vencimento"),valor:vencido+aVencer,cor:"blue"},{nome:ui("Sem vencimento"),valor:semData,cor:"yellow"}].map(d=><div key={d.nome}><Text size="xs" c="dimmed">{d.nome}</Text><Text fw={750} c={d.cor}>{formatar(String(d.valor))}</Text></div>)}</div></div></div>;
}

function PainelGrafico({id,titulo,descricao,modos,dados,serie2=false,rotulo="Valor",rotulo2="A receber",acoes,medidor,className,selecionadoId}: {id:string;titulo:string;descricao:string;modos:Modo[];dados:Linha[];serie2?:boolean;rotulo?:string;rotulo2?:string;acoes?:ReactNode;medidor?:number|null;className?:string;selecionadoId?:string}) {
    const codigoMoeda=useMoedaResumo();
    const formatarValor=useFormatoResumo();
    const moeda=(v:number)=>formatarValor(String(v));
    const ui = useInterface();
    const {i18n}=useTranslation();
    const abreviar=(v:number)=>new Intl.NumberFormat(i18n.resolvedLanguage === "en" ? "en-US" : "pt-BR",{notation:"compact",maximumFractionDigits:1}).format(v);
    const {chave}=usePreferenciasExpressivo();
    const reduzir=useMovimentoReduzido();
    const mobile=useMediaQuery("(max-width:47.99em)",false,{getInitialValueInEffect:false});
    const chaveGrafico=chave?`${chave}:${mobile?"mobile":"desktop"}:grafico:${id}`:null;
    const lerModo=():Modo=>{try{const v=chaveGrafico?localStorage.getItem(chaveGrafico):null;return modos.find(m=>m===v)??modos[0];}catch{return modos[0];}};
    const [preferencia,setPreferencia]=useState(()=>({chave:chaveGrafico,modo:lerModo()}));
    const modo=preferencia.chave===chaveGrafico?preferencia.modo:lerModo();
    const [expandido,setExpandido]=useState(false);
    const [saindoParaConsulta,setSaindoParaConsulta]=useState(false);
    const [virado,setVirado]=useState(false);
    const virar=()=>setVirado(v=>!v);
    const [paginaTabela,setPaginaTabela]=useState(0);
    const [focoAlternativo,setFocoAlternativo]=useState<string|null>(null);
    const {ref:refPlot,height:alturaPlot,width:larguraPlot}=useElementSize<HTMLDivElement>();
    const selecionado=dados.find(d=>d.id===selecionadoId);
    const grad=useId().replace(/[^a-zA-Z0-9_-]/g,"");
    const escolhido=modos.includes(modo)?modo:modos[0];
    const trocar=(v:string|null)=>{const m=modos.find(m=>m===v);if(!m)return;setFocoAlternativo(null);setPreferencia({chave:chaveGrafico,modo:m});try{if(chaveGrafico)localStorage.setItem(chaveGrafico,m);}catch{/* uso em sessão continua disponível */}};
    const total=dados.reduce((s,d)=>s+d.valor,0);
    const tooltip=<Tooltip trigger={mobile?"click":"hover"} formatter={v=>moeda(Number(v))} contentStyle={{background:"var(--mantine-color-body)",border:"1px solid var(--mantine-color-default-border)",borderRadius:12,color:"var(--mantine-color-text)"}} itemStyle={{color:"var(--mantine-color-text)"}} labelStyle={{color:"var(--mantine-color-text)"}}/>;
    const desenhar=(altura:number)=>{
        if (!dados.length || (total===0 && !dados.some(d=>(d.secundario??0)>0))) return <Center h={180}><Text c="dimmed" size="sm">{ui("Não há valores para esta visualização.")}</Text></Center>;
        if(escolhido==="medidor") return medidor==null?<Center h={altura}><Text c="dimmed">{ui("Não há base para calcular o percentual.")}</Text></Center>:<MedidorExpressivo valor={medidor} dados={dados}/>;
        if(escolhido==="anel")return <AnelComposicao dados={dados} total={total}/>;
        if(escolhido==="horizontal"||escolhido==="faixas"||escolhido==="mapa") {
            const positivos=dados.filter(d=>d.valor>0);
            const max=positivos.length?Math.max(...positivos.map(d=>d.valor)):1;
            const larguraMapa=Math.max(220,Math.floor((larguraPlot||600)-28));
            const pct=(v:number)=>`${(100*v/total).toLocaleString(i18n.resolvedLanguage==="en"?"en-US":"pt-BR",{maximumFractionDigits:1})}%`;
            const cor=(d:Linha)=>d.cor??cores[dados.indexOf(d)%cores.length];
            const foco=positivos.find(d=>d.id===focoAlternativo);
            const alternar=(d:Linha)=>setFocoAlternativo(v=>v===d.id?null:d.id);
            return <div className="fc-chart-alternativo" data-forma={escolhido}>
                <div className="fc-chart-leitura" aria-live="polite"><div><Text size="xs" c="dimmed">{foco?.nome??ui("Total")}</Text><Text fw={800} size="xl">{moeda(foco?.valor??total)}</Text></div>{foco&&<div><Text size="xs" c="dimmed">{ui("Total")}</Text><Text fw={700}>{moeda(total)}</Text><Text size="xs" c="dimmed">{pct(foco.valor)}</Text></div>}</div>
                {escolhido==="mapa"&&<svg className="fc-chart-mapa" viewBox={`0 0 ${larguraMapa} 170`} role="group" aria-label={ui("Mapa de concentração")}>
                    {mapaConcentracao(positivos,larguraMapa,170).map(({item:d,x,y,w,h},i)=><motion.g key={d.id} role="button" tabIndex={0} aria-label={`${d.nome}: ${moeda(d.valor)} · ${pct(d.valor)}`} aria-pressed={foco?.id===d.id} onClick={()=>alternar(d)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();alternar(d);}}} initial={reduzir?false:{opacity:0}} animate={{opacity:foco&&foco.id!==d.id? .48:1}} transition={{duration:reduzir?0:.25,delay:reduzir?0:i*.035}}>
                        <rect x={x} y={y} width={w} height={h} fill={cor(d)} stroke="var(--mantine-color-body)" strokeWidth={2}/><title>{d.nome}: {moeda(d.valor)}</title>
                        {w>85&&h>44&&<><text x={x+w/2} y={y+h/2-7} textAnchor="middle" fontSize={12} className="fc-mapa-label">{d.nome.length>24?d.nome.slice(0,22)+"…":d.nome}</text><text x={x+w/2} y={y+h/2+12} textAnchor="middle" fontSize={15} fontWeight={800} className="fc-mapa-label">{pct(d.valor)}</text></>}
                    </motion.g>)}
                </svg>}
                {escolhido==="faixas"&&<div className="fc-chart-faixas" role="group" aria-label={ui("Faixas proporcionais")}>{positivos.map((d,i)=><motion.button type="button" key={d.id} aria-label={`${d.nome}: ${moeda(d.valor)} · ${pct(d.valor)}`} aria-pressed={foco?.id===d.id} onClick={()=>alternar(d)} style={{flexGrow:d.valor,background:cor(d)}} initial={reduzir?false:{opacity:0,scaleY:.55}} animate={{opacity:foco&&foco.id!==d.id? .45:1,scaleY:1}} transition={{duration:reduzir?0:.35,delay:reduzir?0:i*.04}}>{d.valor/total>.12&&<span>{pct(d.valor)}</span>}</motion.button>)}</div>}
                <div className="fc-chart-legenda-interativa">{positivos.map((d,i)=><button type="button" className="fc-chart-linha" key={d.id} aria-pressed={foco?.id===d.id} onClick={()=>alternar(d)} style={{borderInlineStart:`3px solid ${cor(d)}`}}><Group justify="space-between" gap={6} wrap="wrap"><Text size="xs" fw={650}><span className="fc-chart-ponto" style={{background:cor(d)}}/>{d.nome}</Text><Text size="xs" fw={700}>{moeda(d.valor)} · {pct(d.valor)}</Text></Group>{escolhido==="horizontal"&&<div className="fc-chart-trilho"><motion.div style={{background:cor(d)}} initial={reduzir?false:{width:0}} animate={{width:`${100*d.valor/max}%`}} transition={{duration:reduzir?0:.65,delay:reduzir?0:i*.045}}/></div>}</button>)}</div>
            </div>;
        }
        if(escolhido==="rosca") return <AreaGrafico altura={altura}>{largura=><PieChart width={largura} height={altura}><Pie data={dados.filter(d=>d.valor>0)} dataKey="valor" nameKey="nome" innerRadius="53%" outerRadius={mobile?"76%":"82%"} paddingAngle={2} isAnimationActive={!reduzir} label={mobile?false:({percent})=>percent!=null&&percent>=.05?`${Math.round(percent*100)}%`:""} labelLine={!mobile}>{dados.filter(d=>d.valor>0).map((d,i)=><Cell key={d.id} fill={d.cor??cores[i%cores.length]} fillOpacity={!selecionadoId||d.id===selecionadoId?1:.48}/>)}</Pie>{tooltip}<Legend layout={mobile?"vertical":"horizontal"} align="center" verticalAlign="bottom" wrapperStyle={{fontSize:mobile?13:12}} formatter={value=>{const d=dados.find(item=>item.nome===String(value));return mobile&&d&&total>0?`${d.nome} · ${(d.valor/total*100).toLocaleString(regiaoInterface(),{maximumFractionDigits:1})}%`:String(value);}}/></PieChart>}</AreaGrafico>;
        if(escolhido==="pontos"||escolhido==="bolhas") {
            const pontos=dados.map((d,i)=>({...d,x:d.dia??i+1,z:d.valor}));
            return <AreaGrafico altura={altura}>{largura=><ScatterChart width={largura} height={altura} margin={{top:16,right:mobile?12:22,bottom:16,left:mobile?0:8}}><CartesianGrid stroke="var(--mantine-color-default-border)" strokeDasharray="3 5"/><XAxis type="number" dataKey="x" name={ui(id==="pagamentos"?"Data":"Posição")} tickFormatter={v=>id==="pagamentos"&&Number.isFinite(Number(v))?new Date(Number(v)*86400000).toLocaleDateString(regiaoInterface(),{day:"2-digit",month:"2-digit",timeZone:"UTC"}):String(v)} allowDecimals={false} tick={{fontSize:11,fill:"var(--mantine-color-dimmed)"}}/><YAxis type="number" dataKey="valor" name={ui(rotulo)} tickFormatter={abreviar} width={mobile?42:60} tick={{fontSize:mobile?11:11,fill:"var(--mantine-color-text)"}}/><ZAxis type="number" dataKey={escolhido==="bolhas"?"z":undefined} range={escolhido==="bolhas"?[45,900]:[55,55]}/><Tooltip trigger={mobile?"click":"hover"} cursor={{strokeDasharray:"3 3"}} content={({active,payload})=>{const p=payload?.[0]?.payload as Linha|undefined;return active&&p?<Card withBorder padding="xs"><Text fw={700} size="sm">{p.nome}</Text><Text size="xs">{moeda(p.valor)}</Text></Card>:null;}}/><Scatter name={ui(rotulo)} data={pontos} fill="var(--mantine-primary-color-5)" isAnimationActive={!reduzir}>{pontos.map((p,i)=><Cell key={p.id} fill={cores[i%cores.length]} fillOpacity={!selecionadoId||p.id===selecionadoId?1:.42}/>)}</Scatter></ScatterChart>}</AreaGrafico>;
        }
        return <AreaGrafico altura={altura}>{largura=><ComposedChart width={largura} height={altura} data={dados} margin={{top:26,right:mobile?8:12,bottom:mobile?18:12,left:0}}><defs><linearGradient id={grad} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={cores[0]} stopOpacity={.65}/><stop offset="100%" stopColor={cores[0]} stopOpacity={.05}/></linearGradient></defs><CartesianGrid stroke="var(--mantine-color-default-border)" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="nome" tick={{fontSize:mobile?11:11,fill:"var(--mantine-color-text)"}} minTickGap={mobile?14:5} interval={mobile?"preserveStartEnd":0} tickFormatter={v=>mobile&&v===ui("Sem vencimento")?ui("Sem data"):String(v).length>(mobile?10:14)?String(v).slice(0,mobile?8:12)+"…":String(v)}/><YAxis domain={[0,"auto"]} tickFormatter={abreviar} tick={{fontSize:mobile?11:11,fill:"var(--mantine-color-text)"}} width={mobile?42:50}/>{tooltip}{(!mobile||serie2||escolhido==="combinado")&&<Legend wrapperStyle={{fontSize:mobile?13:12}}/>}{selecionado && <ReferenceLine x={selecionado.nome} stroke="var(--mantine-primary-color-5)" strokeWidth={2} strokeDasharray="5 4"/>}{escolhido==="barras"||escolhido==="combinado"?<Bar name={ui(rotulo)} dataKey="valor" fill={cores[0]} radius={[6,6,0,0]} isAnimationActive={!reduzir} animationBegin={0} animationDuration={850} animationEasing="ease-out">{dados.some(d=>d.cor)&&dados.map((d,i)=><Cell key={d.id} fill={d.cor??cores[i%cores.length]}/>)}{dados.length<=6&&<LabelList dataKey="valor" position="top" formatter={v=>abreviar(Number(v))} fill="var(--mantine-color-text)" fontSize={mobile?12:11}/>}</Bar>:escolhido==="area"?<Area type="linear" name={ui(rotulo)} dataKey="valor" stroke={cores[0]} fill={`url(#${grad})`} strokeWidth={3} isAnimationActive={!reduzir}/>:<Line type="linear" name={ui(rotulo)} dataKey="valor" stroke={cores[0]} strokeWidth={3} dot={{r:4}} isAnimationActive={!reduzir}/>} {serie2&&(escolhido==="barras"?<Bar name={ui(rotulo2)} dataKey="secundario" fill={cores[1]} radius={[6,6,0,0]} isAnimationActive={!reduzir} animationBegin={0} animationDuration={850} animationEasing="ease-out"/>:escolhido==="area"?<Area type="linear" name={ui(rotulo2)} dataKey="secundario" stroke={cores[1]} fill={cores[1]} fillOpacity={.20} strokeWidth={3} isAnimationActive={!reduzir}/>:<Line type="linear" name={ui(rotulo2)} dataKey="secundario" stroke={cores[1]} strokeWidth={3} dot={{r:4}} isAnimationActive={!reduzir}/>)}{escolhido==="combinado"&&!serie2&&<Line type="linear" name={ui("Acumulado no período")} dataKey="acumulado" stroke={cores[1]} strokeWidth={3} isAnimationActive={!reduzir}/>}</ComposedChart>}</AreaGrafico>;
    };
    // Paginação local mantém as duas faces com a mesma altura sem scrollbar para séries normais.
    const linhasPagina=mobile?3:6;
    const paginas=Math.max(1,Math.ceil(dados.length/linhasPagina));
    const paginaAtual=Math.min(paginaTabela,paginas-1);
    const registrosPagina=dados.slice(paginaAtual*linhasPagina,(paginaAtual+1)*linhasPagina);
    const tabela=<div className="ex-tabela-face">{mobile?<div className="ex-tabela-mobile" aria-label={ui("Valores exatos")}>{registrosPagina.map(d=><dl key={d.id} data-selecionado={d.id===selecionadoId}><div className="ex-tabela-referencia"><dt>{ui("Referência")}</dt><dd>{d.nome}</dd></div><div className="ex-tabela-valores"><div><dt>{ui(rotulo)}</dt><dd>{moeda(d.valor)}</dd></div>{serie2&&<div><dt>{ui(rotulo2)}</dt><dd>{moeda(d.secundario??0)}</dd></div>}</div></dl>)}</div>:<Table striped highlightOnHover><Table.Thead><Table.Tr><Table.Th>{ui("Referência")}</Table.Th><Table.Th>{ui(rotulo)}</Table.Th>{serie2&&<Table.Th>{ui(rotulo2)}</Table.Th>}</Table.Tr></Table.Thead><Table.Tbody>{registrosPagina.map(d=><Table.Tr key={d.id} data-selecionado={d.id===selecionadoId}><Table.Td>{d.nome}</Table.Td><Table.Td>{moeda(d.valor)}</Table.Td>{serie2&&<Table.Td>{moeda(d.secundario??0)}</Table.Td>}</Table.Tr>)}</Table.Tbody></Table>}{paginas>1&&<Group justify="space-between" gap="xs" className="ex-tabela-paginacao"><Button size="compact-xs" variant="light" disabled={paginaAtual===0} onClick={()=>setPaginaTabela(paginaAtual-1)}>{ui("Anterior")}</Button><Text size="xs" c="dimmed">{paginaAtual+1} / {paginas}</Text><Button size="compact-xs" variant="light" disabled={paginaAtual===paginas-1} onClick={()=>setPaginaTabela(paginaAtual+1)}>{ui("Próxima")}</Button></Group>}</div>;
    const conteudo=()=><Stack gap="sm" className="ex-chart-conteudo">
        <div className="ex-chart-toolbar"><Select label={ui("Visualização")} size="sm" value={escolhido} allowDeselect={false} onChange={trocar} data={modos.map(m=>({value:m,label:ui(rotulos[m])}))}/><Button variant="light" size="sm" leftSection={expandido?<IconMinimize size={16}/>:<IconMaximize size={16}/>} onClick={()=>{setSaindoParaConsulta(false);setExpandido(v=>!v);}}>{expandido?ui("Recolher"):ui("Expandir gráfico")}</Button></div>
        {acoes && <div className="ex-chart-consulta" onClickCapture={e=>{if(expandido&&e.target instanceof Element&&e.target.closest("[data-consulta-grafico]")){setSaindoParaConsulta(true);setExpandido(false);}}}>{acoes}</div>}
        <div className="ex-flip-cabecalho"><Group gap={7}><span className="ex-flip-icon">{virado?<IconTable size={19}/>:<IconChartBar size={19}/>}</span><Text fw={700} size="sm">{virado?ui("Valores exatos"):ui("Visualização gráfica")}</Text></Group>{!mobile&&<Button size="xs" variant="light" aria-pressed={virado} leftSection={<IconRotateClockwise size={16}/>} onClick={virar}>{virado?ui("Voltar ao gráfico"):ui("Virar · valores exatos")}</Button>}</div>
        <div ref={refPlot} className="ex-flip-viewport" data-virado={virado} data-modo={escolhido} data-paginado={paginas>1} data-altura-natural={["horizontal","faixas","mapa"].includes(escolhido)}><div className="ex-flip-inner"><motion.div key={mobile?"mobile-front":"desktop-front"} className="ex-flip-face ex-flip-front" aria-hidden={virado} inert={virado} initial={false} animate={mobile?{rotateY:virado?-48:0,opacity:virado?0:1}:undefined} transition={{duration:reduzir?0:.32,ease:[.22,1,.36,1]}}>{desenhar(Math.max(1,Math.floor(alturaPlot||300)))}</motion.div><motion.div key={mobile?"mobile-back":"desktop-back"} className="ex-flip-face ex-flip-back" aria-hidden={!virado} inert={!virado} initial={false} animate={mobile?{rotateY:virado?0:48,opacity:virado?1:0}:undefined} transition={{duration:reduzir?0:.32,ease:[.22,1,.36,1]}}>{tabela}</motion.div></div></div>
        {mobile&&<button type="button" className="ex-flip-borda" aria-pressed={virado} onClick={virar}><IconRotateClockwise size={17} aria-hidden="true"/><span>{virado?ui("Voltar ao gráfico"):ui("Virar para ver os valores")}</span></button>}
    </Stack>;
    return <Card withBorder className={`ex-chart ${className??""}`}><Stack gap="sm"><Text fw={800} size="lg">{titulo} · {codigoMoeda}</Text><details className="fc-detalhes-discretos"><summary>{ui("Sobre o gráfico")}</summary><Text size="xs" c="dimmed" mt={6}>{descricao}</Text></details>{!expandido&&conteudo()}{expandido&&<Text size="sm" c="dimmed">{ui("Visualização expandida.")}</Text>}</Stack><Modal returnFocus={!saindoParaConsulta} opened={expandido} onClose={()=>setExpandido(false)} title={`${titulo} · ${codigoMoeda}`} fullScreen classNames={{content:"ex-chart-modal",body:"ex-chart-modal-body",header:"ex-chart-modal-header"}}><Text size="xs" c="dimmed" mb="xs">{descricao}</Text>{expandido&&conteudo()}</Modal></Card>;
}

export function SerieExpressiva({meses,previsao,titulo,onMes,onRecebido,mesAtual,controle,className}: {meses:{mes:string;recebido:string;previsto?:string}[];previsao:boolean;titulo:string;onMes?:(m:string)=>void;onRecebido?:(m:string)=>void;mesAtual?:string;controle?:ReactNode;className?:string}) {
    const formatarValor=useFormatoResumo();
    const moeda=(v:number)=>formatarValor(String(v));
    const ui = useInterface();
    const [mes,setMes]=useState("");const escolhido=meses.some(m=>m.mes===mes)?mes:mesAtual && meses.some(m=>m.mes===mesAtual)?mesAtual:meses.at(-1)?.mes??"";
    const dados=meses.map((m,index)=>({
        id:m.mes,
        nome:`${m.mes.slice(5)}/${m.mes.slice(2,4)}`,
        valor:numero(m.recebido),
        secundario:numero(m.previsto),
        acumulado:meses.slice(0,index+1).reduce((total,item)=>total+numero(item.recebido),0),
    }));
    const registro=dados.find(d=>d.id===escolhido);
    return <PainelGrafico className={className} id={previsao?"previsao":"historico"} titulo={titulo} descricao={previsao?ui("Este mês + 5 meses. Recebimentos efetivos e saldos por vencimento, sem atrasados ou valores sem data."):ui("Pagamentos efetivos, sem anulados, incluindo o mês atual.")} modos={previsao?["barras","linha","area","combinado"]:["barras","linha","area","pontos","combinado","rosca","horizontal","faixas"]} dados={dados} serie2={previsao} rotulo={ui("Recebido")} selecionadoId={escolhido} acoes={<Stack gap="xs"><Group align="end" justify="space-between" gap="xs">{controle}<Select label={ui("Mês em foco")} size="sm" value={escolhido||null} allowDeselect={false} onChange={v=>setMes(v??"")} data={dados.map(d=>({value:d.id,label:d.nome}))}/></Group>{registro&&<div className="ex-mes-foco"><div><Text size="xs" c="dimmed">{ui("Recebido ·")}{" "}{registro.nome}</Text><Text fw={800}>{moeda(registro.valor)}</Text></div>{previsao&&<div><Text size="xs" c="dimmed">{ui("A receber ·")}{" "}{registro.nome}</Text><Text fw={800}>{moeda(registro.secundario??0)}</Text></div>}</div>}<Group gap="xs" wrap="wrap">{onMes&&<Button size="xs" variant="filled" disabled={!escolhido} data-consulta-grafico onClick={()=>onMes(escolhido)}>{previsao?ui("Consultar vencimentos"):ui("Consultar recebimentos")} ↗</Button>}{previsao&&onRecebido&&<Button size="xs" variant="light" disabled={!escolhido||!!mesAtual&&escolhido>mesAtual} data-consulta-grafico onClick={()=>onRecebido(escolhido)}>{ui("Consultar recebimentos ↗")}</Button>}</Group><Text size="xs" c="dimmed">{ui("O mês em foco destaca os valores acima. Consultar abre os registros filtrados; a série mantém o período completo.")}</Text></Stack>}/>;
}
export function DistribuicaoExpressiva({grupos,tipo,selecionar}: {grupos:{id:string;nome:string;valor:string}[];tipo:"cliente"|"projeto";selecionar?:(id:string)=>void}) {
    const ui = useInterface();
    const codigoMoeda=useMoedaResumo();
    const [grupo,setGrupo]=useState("");const dados=grupos.map(g=>({id:g.id,nome:g.id==="outros"?ui("Outros"):g.nome,valor:numero(g.valor)}));const escolhido=grupos.some(g=>g.id===grupo&&g.id!=="outros")?grupo:grupos.find(g=>g.id!=="outros")?.id??"";
    return <PainelGrafico key={tipo} id={`distribuicao-${tipo}-${codigoMoeda}`} titulo={ui(tipo==='cliente'?"Distribuição por cliente":"Distribuição por projeto")} descricao={ui("Todos os registros da seleção; até oito grupos e Outros (agrupados pela API). Nas bolhas, a posição é a ordem dos grupos e o tamanho representa o valor.")} modos={["barras","horizontal","rosca","anel","faixas","mapa","bolhas"]} dados={dados} acoes={<Group align="end"><Select label={ui("Grupo")} size="xs" value={escolhido||null} onChange={v=>setGrupo(v??"")} data={grupos.filter(g=>g.id!=="outros").map(g=>({value:g.id,label:g.nome}))}/>{selecionar&&<Button size="xs" variant="light" disabled={!escolhido} data-consulta-grafico onClick={()=>selecionar(escolhido)}>{ui("Consultar ↗")}</Button>}</Group>}/>;
}
export function ComposicaoExpressiva({dados}: {dados:{atrasado:string;semData:string;totalPendente:string}}) {
    const ui = useInterface();
    const total=numero(dados.totalPendente),atrasado=numero(dados.atrasado),semData=numero(dados.semData),comData=Math.max(0,total-semData);
    const linhas=[{id:"vencido",nome:ui("Atrasado"),valor:atrasado,cor:"var(--mantine-color-red-5)"},{id:"a-vencer",nome:ui("Não vencido"),valor:Math.max(0,comData-atrasado),cor:"var(--mantine-color-teal-5)"},{id:"sem-data",nome:ui("Sem vencimento"),valor:semData,cor:"var(--mantine-color-yellow-6)"}];
    return <PainelGrafico id="composicao" titulo={ui("Saúde e composição dos recebíveis")} descricao={ui("O medidor usa apenas saldos com vencimento; as demais visualizações incluem saldos sem data.")} modos={["rosca","barras","anel","medidor","horizontal","faixas","mapa"]} dados={linhas} medidor={comData>0?Math.min(100,atrasado/comData*100):null}/>;
}
export function DispersaoPagamentos({itens,pagina}: {itens:{id:string;data:string|null;valor:string;projeto:string;anuladoEm:string|null}[];pagina:number}) {
    const ui = useInterface();
    const dados=itens.filter(i=>!i.anuladoEm&&i.data&&Number(i.valor)>0).map(i=>({id:i.id,nome:`${i.data} · ${i.projeto}`,dia:Date.parse(`${i.data}T00:00:00Z`)/86400000,valor:numero(i.valor)}));
    return <PainelGrafico id="pagamentos" titulo={ui("Dispersão de pagamentos")} descricao={`${ui("Somente pagamentos válidos da página")} ${pagina} ${ui("dos registros filtrados (até 25). Eixo X: data; eixo Y: valor. Não representa a seleção integral.")}`} modos={["pontos","bolhas"]} dados={dados} rotulo={ui("Pagamento")}/>;
}
