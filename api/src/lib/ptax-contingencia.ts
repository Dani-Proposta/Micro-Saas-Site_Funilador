import { ErroCambio, type CotacaoPtax } from './cambio.ts';
import { dataReferenciaValida, normalizarTaxa } from './referencia-projeto.ts';
export type CotacaoCache={dia:string;compra:string;venda:string;publicado_em:string;consultada_em:string|Date};
export function criarConsultaPtaxPersistente(deps:{consultar:(data:string)=>Promise<CotacaoPtax>;guardar:(c:CotacaoPtax)=>Promise<void>;buscarAnterior:(data:string)=>Promise<CotacaoCache|undefined>;aviso?:(erro:unknown)=>void},hoje?:()=>string){
 return async(data:string):Promise<CotacaoPtax>=>{
  if(!dataReferenciaValida(data,hoje?.()))throw new ErroCambio(400,'Data de cotação inválida.');
  try{
   const c=await deps.consultar(data);
   if(!c.cacheDesatualizado){try{await deps.guardar(c);}catch(e){deps.aviso?.(e);}}
   return c;
  }catch(e){
   if(e instanceof ErroCambio&&e.status===400)throw e;
   const r=await deps.buscarAnterior(data);
   if(!r||!dataReferenciaValida(r.dia,data)||!normalizarTaxa(r.compra)||!normalizarTaxa(r.venda)||Number(r.compra)>Number(r.venda))throw e;
   return {fonte:'BCB_PTAX',par:'USD/BRL',dataSolicitada:data,dataCotacao:r.dia,compra:r.compra,venda:r.venda,horarioPublicado:r.publicado_em,consultadaEm:new Date(r.consultada_em).toISOString(),cacheDesatualizado:true};
  }
 };
}
