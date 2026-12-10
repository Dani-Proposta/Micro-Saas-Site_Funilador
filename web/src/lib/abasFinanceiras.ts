export type AbaFinanceira = "geral" | "a-receber" | "extrato" | "analise" | "relatorios";
const abas = ["geral", "a-receber", "extrato", "analise", "relatorios"] as const;
const pendencias = ["todos","agenda","atrasado","mes","futuro","sem_data","cobrados","nao_cobrados","cancelados"];
export function abaFinanceira(aba:string|null,categoria:string|null):AbaFinanceira {
    if(abas.includes(aba as AbaFinanceira)) return aba as AbaFinanceira;
    return categoria === "recebidos" ? "extrato" : categoria && pendencias.includes(categoria) ? "a-receber" : "geral";
}
export function categoriaFinanceira(aba:AbaFinanceira,categoria:string|null):string {
    if(aba === "extrato") return "recebidos";
    if(aba === "relatorios") return categoria && ["todos","cancelados","recebidos"].includes(categoria) ? categoria : "recebidos";
    if(aba === "analise") return categoria && ["todos","recebidos","atrasado","mes","futuro","sem_data"].includes(categoria) ? categoria : "todos";
    return categoria && pendencias.includes(categoria) ? categoria : "todos";
}
