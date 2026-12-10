import { createContext, useContext } from "react";
import type { Idioma } from "./index";

export type ControleIdioma = {
    ocupado: boolean;
    erro: boolean;
    selecionar: (idioma: Idioma) => Promise<void>;
};
export const ContextoIdioma = createContext<ControleIdioma | null>(null);
export function useControleIdioma() {
    const contexto = useContext(ContextoIdioma);
    if (!contexto) throw new Error("ProvedorIdioma ausente");
    return contexto;
}
