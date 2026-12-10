import test from 'node:test';
import assert from 'node:assert/strict';
import { consolidarValor, consolidarResumo, taxaValida } from '../src/lib/resumoMultimoeda.ts';
const resumo=(moeda,recebido='0.00',previsto='0.00')=>({moeda,hoje:'2026-12-10',recebidoMes:recebido,aReceberMes:previsto,totalMes:'0.00',futuro:'0.00',atrasado:'0.00',semData:'0.00',totalPendente:'0.00',aposPrevisao:'0.00',naoDistribuido:'0.00',excedente:'0.00',meses:[{mes:'2026-12',recebido,previsto}],historico:[{mes:'2026-12',recebido}]});
test('BRL: soma após conversão, preserva centavos',()=>assert.equal(consolidarValor('1500.00','400.00','5.20','BRL'),'3580.00'));
test('USD: divide somente BRL',()=>assert.equal(consolidarValor('520.00','400.00','5.20','USD'),'500.00'));
test('USD: arredonda metade para cima',()=>assert.equal(consolidarValor('0.01','0','2','USD'),'0.01'));
test('BRL: arredonda metade para cima',()=>assert.equal(consolidarValor('0','0.01','5.5','BRL'),'0.06'));
test('zero nas duas moedas',()=>assert.equal(consolidarValor('0','0','5.6847','BRL'),'0.00'));
test('taxas negativas, zero, notação científica e inválidas recusadas',()=>{for(const t of ['0','-1','NaN','1e5','5,2','10000','0.0000001',''])assert.equal(taxaValida(t),false);});
test('taxa positiva com seis decimais',()=>assert.equal(taxaValida('5.684700'),true));
test('valores inválidos não viram zero',()=>{for(const v of ['NaN','-1','1.234',''])assert.throws(()=>consolidarValor(v,'0','5','BRL'));});
test('gráficos e total mensal usam a mesma base',()=>{const b=resumo('BRL','520','260'),u=resumo('USD','100','50');const r=consolidarResumo(b,u,'5.2','USD');assert.equal(r.recebidoMes,'200.00');assert.equal(r.aReceberMes,'100.00');assert.equal(r.totalMes,'300.00');assert.equal(r.meses[0].recebido,r.recebidoMes);assert.equal(r.historico[0].recebido,r.recebidoMes);assert.equal(b.recebidoMes,'520');assert.equal(u.moeda,'USD');});
test('composição pendente concilia centavos exibidos',()=>{const b=resumo('BRL','0','0.01'),u=resumo('USD','0','0.01');b.atrasado='0.01';u.semData='0.01';const r=consolidarResumo(b,u,'5.5','BRL');assert.equal(r.totalPendente,'0.14');});
test('rejeita moedas trocadas ou dias diferentes',()=>{assert.throws(()=>consolidarResumo(resumo('USD'),resumo('BRL'),'5','BRL'));assert.throws(()=>consolidarResumo(resumo('BRL'),{...resumo('USD'),hoje:'2026-12-09'},'5','BRL'));});
test('não combina períodos diferentes',()=>{const u=resumo('USD');u.meses[0].mes='2026-11';assert.throws(()=>consolidarResumo(resumo('BRL'),u,'5','USD'));});
test('não inventa faixa opcional ausente',()=>{const b=resumo('BRL');b.atraso7='1.00';assert.equal(consolidarResumo(b,resumo('USD'),'5','BRL').atraso7,undefined);});
test('não apresenta valor fora da precisão numérica dos gráficos',()=>assert.throws(()=>consolidarValor('99999999999999999.99','0','5','BRL')));

// B06.7 — a soma histórica da API é a mesma nos cards e séries; não recalcula USD já recebido.
import { consolidarResumoHistorico } from '../src/lib/resumoMultimoeda.ts';
function historicoUSD(valor,avaliado,sem=0){
  const u=resumo('USD',valor,'20');u.recebidoAvaliadoMesBRL=avaliado;u.recebimentosSemReferenciaMes=sem;
  for(const m of [...u.meses,...u.historico]){m.recebidoAvaliadoBRL=avaliado;m.semReferencia=sem;}return u;
}
test('1175 USD: valor histórico 6679.53 preservado em todos os cards e gráficos',()=>{
 const b=resumo('BRL','0','273'),u=historicoUSD('1175','6679.53');const r=consolidarResumoHistorico(b,u,'5.6847','BRL');
 assert.equal(consolidarValor('0','1175','5.6847','BRL'),'6679.52');assert.equal(r.recebidoMes,'6679.53');assert.equal(r.meses[0].recebido,'6679.53');assert.equal(r.historico[0].recebido,'6679.53');assert.equal(r.totalMes,'7066.22');
});
test('alterar taxa de previsão não reavalia os recebimentos históricos',()=>{
 const b=resumo('BRL','100','273'),u=historicoUSD('200','1300');const a=consolidarResumoHistorico(b,u,'7.5','BRL'),c=consolidarResumoHistorico(b,u,'5.5','BRL');assert.equal(a.recebidoMes,'1400.00');assert.equal(c.recebidoMes,a.recebidoMes);assert.notEqual(a.aReceberMes,c.aReceberMes);assert.equal(c.totalMes,'1783.00');
});
test('histórico sem referência é parcial e não fabrica taxa',()=>{const r=consolidarResumoHistorico(resumo('BRL','100'),historicoUSD('200','750',1),'5.5','BRL');assert.equal(r.recebidoMes,'850.00');assert.equal(r.recebimentosSemReferenciaMes,1);assert.equal(r.historico[0].semReferencia,1);});
test('consolidado USD continua usando USD original e BRL pela taxa de visualização',()=>{const r=consolidarResumoHistorico(resumo('BRL','550'),historicoUSD('200','1300'),'5.5','USD');assert.equal(r.recebidoMes,'300.00');});
test('backend sem avaliação histórica não cai silenciosamente na cotação atual',()=>{assert.throws(()=>consolidarResumoHistorico(resumo('BRL'),resumo('USD','200'),'5.5','BRL'));});
