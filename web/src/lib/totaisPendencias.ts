import type { Moeda } from "./comercial";

export type TotaisPendencia = {totalValor: string | null; totalBRL?: string | null; totalUSD?: string | null};
export function totaisPendencia(p: TotaisPendencia | undefined): {moeda: Moeda; valor: string}[] {
    if (!p) return [];
    const brl = p.totalBRL === undefined ? p.totalValor : p.totalBRL;
    const resultado: {moeda: Moeda; valor: string}[] = [];
    if (brl != null) resultado.push({moeda: "BRL", valor: brl});
    if (p.totalUSD != null) resultado.push({moeda: "USD", valor: p.totalUSD});
    return resultado;
}
