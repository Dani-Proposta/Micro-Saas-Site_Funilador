import { textoInterface, regiaoInterface } from "../i18n/interface";

import { exibirDataCivil } from "./regionalizacao";

export type DadosSolicitacao = {
    moeda?: Moeda;
    orcamentoEsperado: string | null;
    prazoEsperado: string | null;
};

export type Moeda = "BRL" | "USD";

export type DadosProjeto = {
    moeda?: Moeda;
    moedaBloqueada?: boolean;
    valorAcordado: string | null;
    prazoAcordado: string | null;
    tecnologias: string[];
    progresso: number | null;
    modoProgresso: "manual" | "marcos";
};

export type DadosProjetoAdmin = DadosProjeto & {
    progressoManual: number | null;
    prioridade: "baixa" | "normal" | "alta" | null;
    observacoesInternas: string | null;
};

export const prioridades = [{value: "baixa", label: "Baixa"}, {value: "normal", label: "Normal"}, {value: "alta", label: "Alta"}];

//formatar valor e prazo
export function formatarValor(valor: string | null | undefined, moeda: Moeda = "BRL") {
    return valor == null ? textoInterface("Não definido") : new Intl.NumberFormat(regiaoInterface(), {style: "currency", currency: moeda}).format(Number(valor));
}

export function formatarPrazo(prazo: string | null | undefined) {
    return prazo ? exibirDataCivil(prazo, regiaoInterface()) : textoInterface("Não definido");
}
