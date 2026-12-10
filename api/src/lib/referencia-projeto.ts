import { hojeCambio } from "./cambio.ts";

export const uuidValido = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const moedaValida = (v: unknown): v is "BRL" | "USD" => v === "BRL" || v === "USD";
export function dataReferenciaValida(v: unknown, hoje = hojeCambio()): v is string {
    if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v < "1994-07-01" || v > hoje) return false;
    const d = new Date(`${v}T00:00:00Z`);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === v;
}
// Decimal textual: nenhuma conversão por ponto flutuante, arredondamento ou notação científica.
export function normalizarTaxa(v: unknown): string | null {
    if (typeof v !== "string" || !/^\d{1,4}(?:[.,]\d{1,6})?$/.test(v.trim())) return null;
    const [inteiro, fracao = ""] = v.trim().replace(",", ".").split(".");
    const canonico = `${String(Number(inteiro))}.${fracao.padEnd(6,"0")}`;
    return canonico === "0.000000" ? null : canonico;
}
export function motivoValido(v: unknown): v is string {return typeof v === "string" && v.trim().length >= 3 && v.trim().length <= 500;}
