import { createContext, useContext } from 'react';
import { formatarValor, type Moeda } from './comercial';
export const ContextoMoedaResumo = createContext<Moeda>('BRL');
export function useMoedaResumo(){return useContext(ContextoMoedaResumo);}
export function useFormatoResumo(){const moeda=useMoedaResumo();return (valor:string|null|undefined)=>formatarValor(valor,moeda);}
