import test from 'node:test';
import assert from 'node:assert/strict';
import { criarRelatorioCsv, avaliacaoRecebimentoBRL } from '../src/lib/csvFinanceiro.ts';
import { consolidarValor, equivalenteEmBRL } from '../src/lib/resumoMultimoeda.ts';
const item=(x={})=>({id:'p',cliente:'Cliente',projeto:'Projeto',marco:'Marco',data:'2026-12-10',moeda:'USD',valor:'100.00',categoria:'recebidos',cobrancaIniciada:false,arquivado:false,anuladoEm:null,valorMarco:'100.00',recebido:'100.00',...x});
const ref={taxaReferencia:'5.684700',dataReferencia:'2026-12-09',referenciaContingencia:true,equivalenteReferenciaBRL:'568.47'};
test('CSV separa referência, contingência e taxa efetiva ausente',()=>{const csv=criarRelatorioCsv([item(ref)],true);assert.match(csv,/PTAX de contingência — revisar/);assert.match(csv,/"5,684700";"2026-12-09";"BCB_PTAX_COMPRA";"568,47";"Sim — revisar";"";"5,684700";"PTAX de contingência — revisar";"568,47"$/);});
test('taxa efetiva continua separada da referência, anulação zera valor válido',()=>{const csv=criarRelatorioCsv([item({...ref,taxaEfetiva:'7.500000',equivalenteBRL:'750.00',anuladoEm:'2026-12-10'})],true);assert.match(csv,/"7,500000";"750,00"/);assert.match(csv,/"0,00"$/);});
test('relatório externo não expõe nenhuma referência nova',()=>{const csv=criarRelatorioCsv([item(ref)],true,'en',true);assert.doesNotMatch(csv,/5\.684700|568\.47|Fallback|PTAX/);});
test('BRL válido é exportado sem taxa fictícia',()=>{const csv=criarRelatorioCsv([item({moeda:'BRL'})],true);assert.match(csv,/"100,00";"";"BRL original";"100,00"$/);});
test('dois recebimentos a taxas efetivas diferentes: 750 + 550 = 1300',()=>{assert.equal(consolidarValor('0','100','7.5','BRL'),'750.00');assert.equal(consolidarValor('0','100','5.5','BRL'),'550.00');assert.equal(consolidarValor('750','550','1','BRL'),'1300.00');});

test('PTAX applies to historical valuation but never becomes an actual rate',()=>{const x=item({...ref,referenciaContingencia:false});assert.deepEqual(avaliacaoRecebimentoBRL(x),{tipo:'PTAX',taxa:'5.684700',valor:'568.47'});assert.match(criarRelatorioCsv([x],true),/"";"5,684700";"PTAX automática — estimativa";"568,47"$/);});
test('actual rate overrides PTAX; without either no value is manufactured',()=>{assert.deepEqual(avaliacaoRecebimentoBRL(item({...ref,taxaEfetiva:'7.5',equivalenteBRL:'750.00'})),{tipo:'EFETIVA',taxa:'7.5',valor:'750.00'});assert.deepEqual(avaliacaoRecebimentoBRL(item()),{tipo:'PENDENTE',taxa:null,valor:null});});

// O servidor entrega a taxa vigente. Após retorno explícito à PTAX, a avaliação e o CSV usam a referência.
test('retorno à avaliação automática usa PTAX vigente sem inventar conversão efetiva',()=>{const x=item({taxaEfetiva:null,equivalenteBRL:null,taxaReferencia:'5.684700',equivalenteReferenciaBRL:'710.59',valor:'125.00'});assert.deepEqual(avaliacaoRecebimentoBRL(x),{tipo:'PTAX',taxa:'5.684700',valor:'710.59'});assert.match(criarRelatorioCsv([x],true),/"5,684700";"PTAX automática — estimativa";"710,59"$/);});
test('saldo pendente USD é avaliado pela referência do projeto, preservando centavos',()=>{assert.equal(equivalenteEmBRL('110.00','5.684700'),'625.32');assert.equal(equivalenteEmBRL('125.00','5.684700'),'710.59');assert.equal(equivalenteEmBRL('125.00','5'),'625.00');assert.equal(equivalenteEmBRL('110.00',''),null);});
