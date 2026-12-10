export type Moeda = "BRL" | "USD";

// Omitir o parâmetro preserva o contrato legado em BRL, nunca "todas".
export function moedaConsulta(valor: unknown): Moeda | null {
    if (valor === undefined) return "BRL";
    return valor === "BRL" || valor === "USD" ? valor : null;
}
