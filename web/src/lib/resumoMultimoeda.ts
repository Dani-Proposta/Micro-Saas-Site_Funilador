export type MoedaResumo = 'BRL' | 'USD';
export type VisaoFinanceira = MoedaResumo | 'consolidado';
type MesResumo = {mes:string; recebido:string; recebidoAvaliadoBRL?:string|null; semReferencia?:number};
export type Resumo = {
    moeda?: MoedaResumo; hoje: string; recebidoMes: string; aReceberMes: string; totalMes: string; futuro: string; atrasado: string; semData: string;
    totalPendente: string; aposPrevisao: string; naoDistribuido: string; excedente: string;
    meses: (MesResumo & {previsto:string})[];
    proximos7?:string; atraso7?:string; atraso15?:string; atraso30?:string; atrasoMaior30?:string;
    recebidoConvertidoMesBRL?:string|null; recebimentosSemTaxaMes?:number; recebidoSemTaxaMesUSD?:string|null;
    recebidoAvaliadoMesBRL?:string|null; recebimentosPtaxMes?:number; recebimentosSemReferenciaMes?:number; recebimentosContingenciaMes?:number;
    historico?: MesResumo[];
};
// Somente valores de apresentação. Operações e exportações mantêm moeda original.
function inteiro(v:string, casas:number):bigint {
    if (typeof v !== 'string' || !/^\d+(?:\.\d+)?$/.test(v)) throw new Error('Valor inválido');
    const [i,f='']=v.split('.');
    if(f.length>casas && /[1-9]/.test(f.slice(casas))) throw new Error('Precisão inválida');
    return BigInt(i)*10n**BigInt(casas)+BigInt(f.padEnd(casas,'0').slice(0,casas));
}
function decimal(v:bigint):string {if(v>BigInt(Number.MAX_SAFE_INTEGER))throw new Error("Valor fora da precisão de apresentação");return `${v/100n}.${String(v%100n).padStart(2,'0')}`;}
export function taxaValida(taxa:string):boolean {try {return /^\d{1,4}(?:\.\d{1,6})?$/.test(taxa) && inteiro(taxa,6)>0n && inteiro(taxa,6)<10000n*1000000n;} catch {return false;}}
export function consolidarValor(brl:string,usd:string,taxa:string,base:MoedaResumo):string {
    if(!taxaValida(taxa)) throw new Error('Taxa inválida');
    const b=inteiro(brl,2),u=inteiro(usd,2),t=inteiro(taxa,6), escala=1000000n;
    const divisor=base==='BRL'?escala:t;
    const numerador=base==='BRL'?b*escala+u*t:u*t+b*escala;
    return decimal((numerador+divisor/2n)/divisor);
}
export function consolidarResumo(brl:Resumo,usd:Resumo,taxa:string,base:MoedaResumo):Resumo {
    if(brl.moeda!=='BRL'||usd.moeda!=='USD'||brl.hoje!==usd.hoje) throw new Error('Resumos incompatíveis');
    const combinar=(a:string,b:string)=>consolidarValor(a,b,taxa,base);
    const somar=(...vs:string[])=>decimal(vs.reduce((s,v)=>s+inteiro(v,2),0n));
    const series=<T extends {mes:string;recebido:string;previsto?:string}>(a:T[],b:T[])=>{
        if(a.length!==b.length||new Set(a.map(x=>x.mes)).size!==a.length||new Set(b.map(x=>x.mes)).size!==b.length)throw new Error('Séries incompatíveis');
        return a.map(x=>{const y=b.find(z=>z.mes===x.mes);if(!y)throw new Error('Séries incompatíveis');return {...x,recebido:combinar(x.recebido,y.recebido),...(x.previsto!==undefined&&y.previsto!==undefined?{previsto:combinar(x.previsto,y.previsto)}:{})};});
    };
    const r:Resumo={moeda:base,hoje:brl.hoje,recebidoMes:'0',aReceberMes:'0',totalMes:'0',futuro:'0',atrasado:'0',semData:'0',totalPendente:'0',aposPrevisao:'0',naoDistribuido:'0',excedente:'0',meses:series(brl.meses,usd.meses),historico:brl.historico&&usd.historico?series(brl.historico,usd.historico):undefined};
    for(const k of ['recebidoMes','aReceberMes','futuro','atrasado','semData','aposPrevisao','naoDistribuido','excedente'] as const)r[k]=combinar(brl[k],usd[k]);
    for(const k of ['proximos7','atraso7','atraso15','atraso30','atrasoMaior30'] as const) {const a=brl[k],b=usd[k];r[k]=a!==undefined&&b!==undefined?combinar(a,b):undefined;}
    r.totalMes=somar(r.recebidoMes,r.aReceberMes);
    r.totalPendente=somar(r.aReceberMes,r.futuro,r.atrasado,r.semData);
    return r;
}

/** Estimativa BRL a partir de USD, sem persistir nem fabricar taxa ausente. */
export function equivalenteEmBRL(valor:string,taxa:string):string|null {
    try {return consolidarValor('0',valor.trim().replace(',','.'),taxa.trim().replace(',','.'),'BRL');} catch {return null;}
}

/** BRL: soma das avaliações por recebimento; previsões permanecem na referência escolhida.
 * USD: recebimentos originais USD e BRL convertidos na referência (sem inventar taxas históricas BRL/USD).
 */
export function consolidarResumoHistorico(brl:Resumo,usd:Resumo,taxa:string,base:MoedaResumo):Resumo {
    const r=consolidarResumo(brl,usd,taxa,base);
    if(base==='USD')return r;
    const combinarHistorico=(a:string,b:string|null|undefined)=>{
        if(b==null)throw new Error('Avaliação histórica indisponível');
        return consolidarValor(a,b,'1','BRL');
    };
    r.recebidoMes=combinarHistorico(brl.recebidoMes,usd.recebidoAvaliadoMesBRL);
    r.totalMes=consolidarValor(r.recebidoMes,r.aReceberMes,'1','BRL');
    const substituir=<T extends MesResumo>(serie:T[],b:MesResumo[],u:MesResumo[]):T[]=>serie.map(m=>{
        const origem=b.find(x=>x.mes===m.mes), convertido=u.find(x=>x.mes===m.mes);
        if(!origem||!convertido||!Number.isInteger(convertido.semReferencia)||(convertido.semReferencia??-1)<0)throw new Error('Série histórica indisponível');
        return {...m,recebido:combinarHistorico(origem.recebido,convertido.recebidoAvaliadoBRL),semReferencia:convertido.semReferencia};
    });
    r.meses=substituir(r.meses,brl.meses,usd.meses);
    if(r.historico&&brl.historico&&usd.historico)r.historico=substituir(r.historico,brl.historico,usd.historico);
    r.recebimentosSemReferenciaMes=usd.recebimentosSemReferenciaMes;
    r.recebimentosContingenciaMes=usd.recebimentosContingenciaMes;
    return r;
}
