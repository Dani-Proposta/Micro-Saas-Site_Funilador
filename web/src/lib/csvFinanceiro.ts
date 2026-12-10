export type ItemCsv = {id:string;clienteId?:string;projetoId?:string;marcoId?:string;ultimoLembrete?:string|null;bloqueiaProgresso?:boolean;status?:string;projetoStatus?:string;saldoDispensado?:boolean;cliente:string;projeto:string;marco:string;data:string|null;moeda:"BRL"|"USD";valor:string;categoria:string;cobrancaIniciada:boolean;arquivado:boolean;anuladoEm:string|null;valorMarco:string|null;recebido:string;taxaEfetiva?:string|null;equivalenteBRL?:string|null;dataConversaoEfetiva?:string|null;fonteEfetiva?:string|null;efetivaRevisadaEm?:string|null;taxaReferencia?:string|null;dataReferencia?:string|null;referenciaContingencia?:boolean|null;equivalenteReferenciaBRL?:string|null;referenciaProjeto?:{taxa:string;data:string;fonte:"MANUAL"|"BCB_PTAX_COMPRA";contingencia?:boolean}|null};

export function avaliacaoRecebimentoBRL(i: Pick<ItemCsv, "moeda"|"valor"|"taxaEfetiva"|"equivalenteBRL"|"taxaReferencia"|"equivalenteReferenciaBRL"|"referenciaContingencia">) {
    if (i.moeda === "BRL") return {tipo:"BRL" as const,taxa:null,valor:i.valor};
    if (i.taxaEfetiva && i.equivalenteBRL != null) return {tipo:"EFETIVA" as const,taxa:i.taxaEfetiva,valor:i.equivalenteBRL};
    if (i.taxaReferencia && i.equivalenteReferenciaBRL != null) return {tipo:i.referenciaContingencia ? "CONTINGENCIA" as const : "PTAX" as const,taxa:i.taxaReferencia,valor:i.equivalenteReferenciaBRL};
    return {tipo:"PENDENTE" as const,taxa:null,valor:null};
}

//evitar fórmulas em campos de texto exportados
function celulaCsv(valor:unknown) {
    let texto = String(valor ?? "");
    // Ignora espaços e controles iniciais ao identificar fórmulas.
    let indice = 0;
    while (indice < texto.length && (texto.charCodeAt(indice) <= 31 || /\s/u.test(texto.charAt(indice)))) indice++;
    if (/^[=+@-]/.test(texto.slice(indice)) || texto.startsWith("\t") || texto.startsWith("\r") || texto.startsWith("\n")) texto = "'" + texto;
    return '"' + texto.replaceAll('"','""') + '"';
}
export function criarCsv(itens:ItemCsv[], historico:boolean) {
    const cabecalho = ["ID","Cliente","Projeto","Marco",historico?"Data do recebimento":"Vencimento","Moeda",historico?"Valor recebido":"Saldo pendente",historico?"Valor recebido não anulado (moeda original)":"Saldo válido (moeda original)","Situação","Cobrança iniciada","Arquivado","Anulado em","Valor do marco","Recebido no marco","Taxa efetiva BRL por USD","Equivalente BRL pela taxa efetiva (antes de tarifas)","Taxa de referência do projeto BRL por USD (não efetiva)","Data da referência do projeto","Fonte da referência do projeto"];
    const dinheiro = (v:string|null) => v === null ? "" : v.replace(".",",");
    return [cabecalho,...itens.map(i=>[i.id,i.cliente,i.projeto,i.marco,i.data,i.moeda,dinheiro(i.valor),dinheiro(i.anuladoEm ? "0" : i.valor),i.categoria,i.cobrancaIniciada?"Sim":"Não",i.arquivado?"Sim":"Não",i.anuladoEm,dinheiro(i.valorMarco),dinheiro(i.recebido),dinheiro(i.taxaEfetiva??null),dinheiro(i.equivalenteBRL??null),dinheiro(i.referenciaProjeto?.taxa??null),i.referenciaProjeto?.data,i.referenciaProjeto?.fonte])].map(l=>l.map(celulaCsv).join(";")).join("\r\n");
}


// Uma linha por recebimento ou saldo de marco; não repetir totais de marco em cada pagamento.
// O modo externo é uma projeção explícita: não inclui câmbio interno, IDs internos ou cobrança.
export function criarRelatorioCsv(itens:ItemCsv[], historico:boolean, idioma:"pt-BR"|"en"="pt-BR", externo=false) {
    const en=idioma==="en";
    const tr=(pt:string,ingles:string)=>en?ingles:pt;
    const dinheiro=(v:string|null|undefined)=>v==null?"":en?v:v.replace(".",",");
    const status=(i:ItemCsv)=>historico?(i.anuladoEm?tr("Anulado","Voided"):tr("Recebido","Received")):
        i.saldoDispensado?tr("Saldo dispensado","Balance waived"):(i.status==="cancelado"||i.projetoStatus==="cancelado")?tr("Cancelado","Canceled"):
        ({atrasado:tr("Vencido","Overdue"),mes:tr("A vencer neste mês","Due this month"),futuro:tr("Futuro","Future"),sem_data:tr("Sem vencimento","No due date")} as Record<string,string>)[i.categoria]??i.categoria;
    const cabecalho=[...(externo?[]:["ID"]),tr("Cliente","Client"),tr("Projeto","Project"),tr("Marco","Milestone"),historico?tr("Data do recebimento","Payment date"):tr("Vencimento","Due date"),tr("Moeda original","Original currency"),historico?tr("Valor registrado","Recorded payment"):tr("Saldo pendente","Outstanding balance"),tr("Situação","Status")];
    if(historico) cabecalho.push(tr("Anulado em","Voided at"),tr("Recebimento válido (moeda original)","Valid payment (original currency)"));
    if(!externo) {
        cabecalho.push(tr("Arquivado","Archived"),tr("ID do cliente","Client ID"),tr("ID do projeto","Project ID"),tr("ID do marco","Milestone ID"));
        if(historico)cabecalho.push(tr("Situação da conversão histórica","Historical conversion status"));
        else cabecalho.push(tr("Saldo dispensado","Balance waived"),tr("Bloqueia progresso","Blocks progress"),tr("Último lembrete","Last reminder"));
        if(historico) cabecalho.push(tr("Taxa efetiva BRL por USD","Actual rate BRL per USD"),tr("Equivalente BRL antes de tarifas","BRL equivalent before fees"),tr("Origem da taxa efetiva","Actual rate source"),tr("Data da conversão efetiva","Actual conversion date"),tr("Taxa efetiva revisada em","Actual rate reviewed at"),tr("Referência PTAX BRL por USD (estimativa)","PTAX reference BRL per USD (estimate)"),tr("Data da referência PTAX","PTAX reference date"),tr("Fonte da referência","Reference source"),tr("Equivalente estimado BRL","Estimated BRL equivalent"),tr("Referência de contingência","Fallback reference"),tr("Recebimento válido confirmado em BRL","Valid confirmed receipt in BRL"),tr("Taxa aplicada na avaliação BRL/USD","Rate used for BRL valuation"),tr("Critério da avaliação em BRL","BRL valuation method"),tr("Equivalente válido em BRL (inclui estimativas)","Valid BRL equivalent (includes estimates)"));
        else cabecalho.push(tr("Cobrança iniciada","Billing initiated"),tr("Valor do marco (moeda original)","Milestone amount (original currency)"),tr("Recebido no marco (moeda original)","Paid on milestone (original currency)"),tr("Referência do projeto BRL por USD (não efetiva)","Project reference BRL per USD (not actual)"),tr("Data da referência","Reference date"),tr("Fonte da referência","Reference source"),tr("Referência de contingência","Fallback reference"));
    }
    const linhas=itens.map(i=>{
        const linha:unknown[]=[...(externo?[]:[i.id]),i.cliente,i.projeto,i.marco,i.data,i.moeda,dinheiro(i.valor),status(i)];
        if(historico)linha.push(i.anuladoEm,dinheiro(i.anuladoEm?"0.00":i.valor));
        if(!externo){
            linha.push(i.arquivado?tr("Sim","Yes"):tr("Não","No"),i.clienteId,i.projetoId,i.marcoId);
            const avaliacao=avaliacaoRecebimentoBRL(i);
            const criterio=({BRL:tr("BRL original","Original BRL"),EFETIVA:tr("Taxa efetiva informada","Actual rate reported"),PTAX:tr("PTAX automática — estimativa","Automatic PTAX — estimate"),CONTINGENCIA:tr("PTAX de contingência — revisar","Fallback PTAX — review"),PENDENTE:tr("Sem referência — revisar","No reference — review")})[avaliacao.tipo];
            if(historico)linha.push(criterio);
            else linha.push(i.saldoDispensado==null?"":i.saldoDispensado?tr("Sim","Yes"):tr("Não","No"),i.bloqueiaProgresso==null?"":i.bloqueiaProgresso?tr("Sim","Yes"):tr("Não","No"),i.ultimoLembrete);
            if(historico)linha.push(dinheiro(i.taxaEfetiva),dinheiro(i.equivalenteBRL),i.fonteEfetiva,i.dataConversaoEfetiva,i.efetivaRevisadaEm,dinheiro(i.taxaReferencia),i.dataReferencia,i.taxaReferencia?"BCB_PTAX_COMPRA":"",dinheiro(i.equivalenteReferenciaBRL),i.taxaReferencia?(i.referenciaContingencia?tr("Sim — revisar","Yes — review"):tr("Não","No")):"",dinheiro(i.anuladoEm?"0.00":i.moeda==="BRL"?i.valor:i.equivalenteBRL),dinheiro(avaliacao.taxa),criterio,dinheiro(i.anuladoEm?"0.00":avaliacao.valor));
            else linha.push(i.cobrancaIniciada?tr("Sim","Yes"):tr("Não","No"),dinheiro(i.valorMarco),dinheiro(i.recebido),dinheiro(i.referenciaProjeto?.taxa),i.referenciaProjeto?.data,i.referenciaProjeto?.fonte,i.referenciaProjeto?.contingencia==null?"":i.referenciaProjeto.contingencia?tr("Sim — revisar","Yes — review"):tr("Não","No"));
        }
        return linha;
    });
    return [cabecalho,...linhas].map(l=>l.map(celulaCsv).join(";")).join("\r\n");
}
