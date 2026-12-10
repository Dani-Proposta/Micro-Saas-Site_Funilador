export type Regiao = "pt-BR" | "en-US";
export function regiaoDoIdioma(idioma?: string): Regiao {
    return idioma === "en" || idioma === "en-US" ? "en-US" : "pt-BR";
}
// Datas civis nunca passam pelo fuso do navegador.
export function dataCivilValida(valor: string): boolean {
    if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(valor)) return false;
    const d = new Date(`${valor}T00:00:00Z`);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === valor;
}
export function exibirDataCivil(valor: string, regiao: Regiao): string {
    if (!dataCivilValida(valor)) return valor;
    const [a,m,d] = valor.split("-");
    return regiao === "en-US" ? `${m}/${d}/${a}` : `${d}/${m}/${a}`;
}
export function interpretarDataCivil(entrada: string, regiao: Regiao): string | null {
    const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(entrada.trim());
    if (!partes) return null;
    const [,p,s,a] = partes;
    const iso = regiao === "en-US" ? `${a}-${p}-${s}` : `${a}-${s}-${p}`;
    return dataCivilValida(iso) ? iso : null;
}
export function diaFinanceiro(agora = Date.now()): string {
    return new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(agora));
}
