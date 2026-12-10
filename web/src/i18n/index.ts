import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import ptCommon from "./locales/pt-BR/common";
import ptAuth from "./locales/pt-BR/auth";
import enCommon from "./locales/en/common";
import enAuth from "./locales/en/auth";
import ptShell from "./locales/pt-BR/shell";
import enShell from "./locales/en/shell";

import ptInterface from "./locales/pt-BR/interface";
import enInterface from "./locales/en/interface";

export type Idioma = "pt-BR" | "en";
const chave = "funilador-idioma";
export function idiomaInicial(): Idioma {
    try { return localStorage.getItem(chave) === "en" ? "en" : "pt-BR"; }
    catch { return "pt-BR"; }
}

function atualizarDocumento(idioma: string) {
    document.documentElement.lang = idioma === "en" ? "en" : "pt-BR";
}

const inicial = idiomaInicial();
atualizarDocumento(inicial);
i18n.on("languageChanged", atualizarDocumento);
void i18n.use(initReactI18next).init({
    resources: {
        "pt-BR": {common: ptCommon, auth: ptAuth, shell: ptShell, interface: ptInterface},
        en: {common: enCommon, auth: enAuth, shell: enShell, interface: enInterface},
    },
    lng: inicial,
    fallbackLng: "pt-BR",
    supportedLngs: ["pt-BR", "en"],
    ns: ["common", "auth", "shell", "interface"],
    defaultNS: "common",
    initAsync: false,
    interpolation: {escapeValue: false},
    react: {useSuspense: false},
});

export async function alterarIdioma(idioma: Idioma, persistirNoNavegador = true) {
    await i18n.changeLanguage(idioma);
    if (!persistirNoNavegador) return;
    try { localStorage.setItem(chave, idioma); } catch { /* funciona sem armazenamento */ }
}
