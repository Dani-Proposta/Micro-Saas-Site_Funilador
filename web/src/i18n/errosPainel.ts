import type { TFunction } from "i18next";
import pt from "./locales/pt-BR/shell";

const chaves = Object.keys(pt).filter(chave => chave.startsWith("error")) as (keyof typeof pt)[];

export function traduzirErroPainel(mensagem: string, t: TFunction<"shell">): string {
    const normalizar = (valor: string) => valor.trim().replace(/\.$/, "");
    const chave = chaves.find(item => normalizar(pt[item]) === normalizar(mensagem));
    return chave ? t(chave) : mensagem;
}
