import { servicoCambio } from './cambio.ts';
import { criarConsultaPtaxPersistente, type CotacaoCache } from './ptax-contingencia.ts';
import { pool } from '../db.ts';
// Cache durável: nunca buscar uma cotação posterior à data solicitada.
export const consultarPtaxPersistente = criarConsultaPtaxPersistente({
 consultar: data=>servicoCambio.consultar(data),
 guardar: async c=>{await pool.query(`INSERT INTO public.ptax_fechamentos_cache(data_cotacao,compra,venda,publicado_em,consultada_em) VALUES ($1,$2,$3,$4,$5) ON CONFLICT(data_cotacao) DO NOTHING`,[c.dataCotacao,c.compra,c.venda,c.horarioPublicado,c.consultadaEm]);},
 buscarAnterior: async data=>(await pool.query<CotacaoCache>(`SELECT to_char(data_cotacao,'YYYY-MM-DD') AS dia,compra::text,venda::text,publicado_em,consultada_em FROM public.ptax_fechamentos_cache WHERE data_cotacao <= $1 ORDER BY data_cotacao DESC LIMIT 1`,[data])).rows[0],
 aviso:e=>console.error('Falha ao persistir cache PTAX',e),
});
