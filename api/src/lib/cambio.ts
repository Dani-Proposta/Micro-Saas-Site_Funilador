// Provedor de referencia isolado. Nunca usar como taxa efetiva ou fiscal sem regra explicita.
export type CotacaoPtax = {
    fonte: "BCB_PTAX";
    par: "USD/BRL";
    dataSolicitada: string;
    dataCotacao: string;
    horarioPublicado: string;
    compra: string;
    venda: string;
    consultadaEm: string;
    cacheDesatualizado: boolean;
};

const endpoint = "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)";
const ttl = 15 * 60_000;
const ttlContingencia = 24 * 60 * 60_000;
const maxCache = 64;

export class ErroCambio extends Error {
    status: number;
    constructor(status: number, mensagem: string) { super(mensagem); this.status = status; }
}

export function hojeCambio(agora = new Date()): string {
    return new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit"}).format(agora);
}
function dataValida(data: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
    const d = new Date(`${data}T00:00:00Z`);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === data;
}
function deslocar(data: string, dias: number): string {
    const d = new Date(`${data}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate()+dias);
    return d.toISOString().slice(0,10);
}
function dataBcb(data: string): string { return `${data.slice(5,7)}-${data.slice(8,10)}-${data.slice(0,4)}`; }
function taxa(valor: unknown): string | null {
    if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0 || valor >= 10000) return null;
    const s = valor.toFixed(6);
    return Number(s) > 0 ? s : null;
}

export function criarServicoCambio(buscar: typeof fetch = fetch, agora: () => Date = () => new Date()) {
    const cache = new Map<string, {cotacao:CotacaoPtax; instante:number}>();
    const emAndamento = new Map<string, Promise<CotacaoPtax>>();
    async function consultar(data: string): Promise<CotacaoPtax> {
        const instante = agora();
        if (!dataValida(data) || data < "1994-07-01" || data > hojeCambio(instante)) {
            throw new ErroCambio(400, "Data de cotação inválida.");
        }
        const salvo = cache.get(data);
        if (salvo && instante.getTime()-salvo.instante < ttl) return salvo.cotacao;
        const pendente = emAndamento.get(data);
        if (pendente) return pendente;
        if (emAndamento.size >= 4) throw new ErroCambio(503, "Serviço cambial temporariamente indisponível.");
        const tarefa = (async () => {
            try {
                // Busca em intervalo limitado para cobrir fins de semana e feriados.
                const inicio = deslocar(data,-14) < "1994-07-01" ? "1994-07-01" : deslocar(data,-14);
                const url = new URL(endpoint);
                url.searchParams.set("@dataInicial", `'${dataBcb(inicio)}'`);
                url.searchParams.set("@dataFinalCotacao", `'${dataBcb(data)}'`);
                url.searchParams.set("$format", "json");
                url.searchParams.set("$top", "100");
                const resposta = await buscar(url, {signal:AbortSignal.timeout(8000), redirect:"error", headers:{Accept:"application/json"}});
                if (!resposta.ok) { console.warn("PTAX: resposta HTTP", resposta.status); throw new Error("Falha no provedor PTAX"); }
                const corpo: unknown = await resposta.json();
                if (!corpo || typeof corpo !== "object" || !("value" in corpo) || !Array.isArray(corpo.value)) throw new Error("Resposta PTAX inválida");
                if ("@odata.nextLink" in corpo && corpo["@odata.nextLink"]) throw new Error("Resposta PTAX paginada; intervalo incompleto");
                const registros = corpo.value.flatMap((linha:unknown) => {
                    if (!linha || typeof linha !== "object" || !("dataHoraCotacao" in linha) || typeof linha.dataHoraCotacao !== "string") return [];
                    const horario = linha.dataHoraCotacao;
                    const dia = horario.slice(0,10);
                    if (!dataValida(dia) || dia < inicio || dia > data || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(horario)) return [];
                    const compra = taxa("cotacaoCompra" in linha ? linha.cotacaoCompra : undefined);
                    const venda = taxa("cotacaoVenda" in linha ? linha.cotacaoVenda : undefined);
                    if (!compra || !venda || Number(compra)>Number(venda)) return [];
                    return [{dia,horario,compra,venda}];
                }).sort((a,b) => b.horario.localeCompare(a.horario));
                const registro = registros[0];
                if (!registro) {
                    if (corpo.value.length) throw new Error("Registros PTAX inválidos");
                    throw new ErroCambio(404, "Nenhuma cotação encontrada no período consultado.");
                }
                const cotacao: CotacaoPtax = {fonte:"BCB_PTAX",par:"USD/BRL",dataSolicitada:data,dataCotacao:registro.dia,horarioPublicado:registro.horario,compra:registro.compra,venda:registro.venda,consultadaEm:agora().toISOString(),cacheDesatualizado:false};
                cache.delete(data);
                cache.set(data,{cotacao,instante:agora().getTime()});
                if (cache.size>maxCache) { const primeiro=cache.keys().next().value; if (primeiro !== undefined) cache.delete(primeiro); }
                return cotacao;
            } catch (erro) {
                if (erro instanceof ErroCambio) throw erro;
                if (salvo && agora().getTime()-salvo.instante < ttlContingencia) return {...salvo.cotacao,cacheDesatualizado:true};
                throw new ErroCambio(503, "Serviço cambial temporariamente indisponível.");
            }
        })();
        emAndamento.set(data,tarefa);
        try { return await tarefa; } finally { emAndamento.delete(data); }
    }
    return {consultar};
}

export const servicoCambio = criarServicoCambio();
