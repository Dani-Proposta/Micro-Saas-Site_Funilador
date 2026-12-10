type Evento = {tipo: string; titulo: string; resumo?: string};
type Traduzir = (texto: string) => string;
const estados = new Set(["Planejado", "Em andamento", "Concluído", "Cancelado"]);
const titulos = new Set(["Conversa arquivada", "Dados do projeto atualizados", "Marco excluído", "Novo marco", "Marco concluído", "Marco cancelado", "Marco aguardando validação", "Status do marco atualizado", "Saldo do marco dispensado", "Marco aguardando pagamento", "Marco atualizado", "Pagamento registrado", "Recebimento anulado", "Novo projeto", "Pedido de reabertura", "Reabertura aprovada", "Reabertura recusada", "Solicitação aprovada", "Solicitação recusada", "Solicitação reconsiderada", "Nova solicitação", "Lembrete de pagamento", "Entrega validada"]);
const campos = new Set(["Título", "Descrição", "Valor acordado", "Prazo acordado", "Tecnologias", "Progresso"]);
// Localiza apenas os textos gerados pelo sistema; não altera o histórico armazenado.
export function tituloNotificacao(evento: Evento, t: Traduzir): string {
    const {tipo, titulo} = evento;
    if (tipo === "mensagem") {
        // O título da mensagem inclui nomes e títulos de conversa; preserve-o integralmente.
        return titulo;
    }
    const prefixo = "Projeto atualizado: ";
    if (tipo === "projeto" && titulo.startsWith(prefixo)) {
        const estado = titulo.slice(prefixo.length);
        if (estados.has(estado)) return `${t("Projeto atualizado:")} ${t(estado)}`;
    }
    return titulos.has(titulo) ? t(titulo) : titulo;
}
export function resumoNotificacao(evento: Evento, t: Traduzir): string {
    const resumo = evento.resumo ?? "";
    if (evento.tipo !== "projeto" || evento.titulo !== "Dados do projeto atualizados") return resumo;
    const indice = resumo.lastIndexOf(" · ");
    if (indice < 0) return resumo;
    const lista = resumo.slice(indice+3).split(", ");
    if (!lista.every(c => campos.has(c))) return resumo;
    return `${resumo.slice(0, indice)} · ${lista.map(t).join(", ")}`;
}
