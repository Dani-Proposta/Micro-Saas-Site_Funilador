import i18n from "i18next";
import { useTranslation } from "react-i18next";
import { regiaoDoIdioma } from "../lib/regionalizacao";
import en from "./locales/en/interface";

export function regiaoInterface() {
    return regiaoDoIdioma(i18n.resolvedLanguage ?? i18n.language);
}

// Exact lookup for fixed interface copy; unknown values are preserved.
export function textoInterface(texto: string): string {
    if ((i18n.resolvedLanguage ?? i18n.language) !== "en") return texto;
    return Object.prototype.hasOwnProperty.call(en, texto) ? en[texto as keyof typeof en] : texto;
}
export function useInterface() {
    const { i18n: instance } = useTranslation("interface");
    const ingles = (instance.resolvedLanguage ?? instance.language) === "en";
    return (texto: string): string => ingles && Object.prototype.hasOwnProperty.call(en, texto) ? en[texto as keyof typeof en] : texto;
}
