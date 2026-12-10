// Classificação apenas visual. Cancelamento não dispensa automaticamente saldo exigível.
export type RegistroVisual = {valor:string; categoria:string; anuladoEm?:string|null; status?:string; projetoStatus?:string; saldoDispensado?:boolean; cobrancaIniciada?:boolean; arquivado?:boolean};
export function estadoVisualFinanceiro(i:RegistroVisual,historico:boolean):string {
    if(historico)return i.anuladoEm?"fin-anulado":"fin-recebido";
    if(Number(i.valor)>0){
        if(i.categoria==="atrasado")return "fin-atrasado";
        if(i.cobrancaIniciada)return "fin-cobrado";
        if(i.categoria==="sem_data")return "fin-sem-data";
        return "fin-previsto";
    }
    return "fin-encerrado";
}
// Uma barra decorativa não é um saldo: somente a proporção efetivamente recebida do marco.
export function percentualMarco(valor:string|null,recebido:string):number|null {
    if(valor==null||!/^\d+(?:\.\d+)?$/.test(valor)||!/^\d+(?:\.\d+)?$/.test(recebido))return null;
    const total=Number(valor),pago=Number(recebido);
    if(!Number.isFinite(total)||!Number.isFinite(pago)||total<=0||pago<0||pago>total)return null;
    return 100*pago/total;
}

// Mapa de áreas: cada partição conserva a proporção do valor original, na mesma moeda.
export function mapaConcentracao<T extends {valor:number}>(itens:T[],largura=320,altura=140) {
    const positivos=itens.filter(i=>Number.isFinite(i.valor)&&i.valor>0).sort((a,b)=>b.valor-a.valor);
    const blocos:{item:T;x:number;y:number;w:number;h:number}[]=[];
    function dividir(grupo:T[],x:number,y:number,w:number,h:number) {
        if(grupo.length===0)return;
        if(grupo.length===1){blocos.push({item:grupo[0],x,y,w,h});return;}
        const total=grupo.reduce((s,i)=>s+i.valor,0);
        let soma=grupo[0].valor,corte=1;
        while(corte<grupo.length-1 && Math.abs(total/2-soma-grupo[corte].valor)<Math.abs(total/2-soma)){soma+=grupo[corte].valor;corte++;}
        const f=soma/total;
        if(w>=h){dividir(grupo.slice(0,corte),x,y,w*f,h);dividir(grupo.slice(corte),x+w*f,y,w*(1-f),h);}
        else {dividir(grupo.slice(0,corte),x,y,w,h*f);dividir(grupo.slice(corte),x,y+h*f,w,h*(1-f));}
    }
    dividir(positivos,0,0,largura,altura);return blocos;
}
