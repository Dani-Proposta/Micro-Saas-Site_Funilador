import test from 'node:test';
import assert from 'node:assert/strict';
import { estadoVisualFinanceiro, percentualMarco, mapaConcentracao } from '../src/lib/estadosFinanceiros.ts';
import { criarRelatorioCsv } from '../src/lib/csvFinanceiro.ts';
const i={id:'id',clienteId:'cli-id',projetoId:'pro-id',marcoId:'mar-id',cliente:'Cliente',projeto:'Projeto',marco:'Marco',data:'2026-12-10',moeda:'USD',valor:'100.00',categoria:'atrasado',cobrancaIniciada:false,arquivado:false,anuladoEm:null,valorMarco:'200',recebido:'100'};
test('estado de pagamento tem prioridade sobre estado de projeto',()=>{assert.equal(estadoVisualFinanceiro({...i,status:'cancelado'},false),'fin-atrasado');assert.equal(estadoVisualFinanceiro({...i,anuladoEm:'2026-12-10'},true),'fin-anulado');assert.equal(estadoVisualFinanceiro({...i,arquivado:true},true),'fin-recebido');assert.equal(estadoVisualFinanceiro({...i,valor:'0'},false),'fin-encerrado');});
test('proporção real e ausência de base válida',()=>{assert.equal(percentualMarco('250','150'),60);assert.equal(percentualMarco(null,'0'),null);assert.equal(percentualMarco('0','0'),null);assert.equal(percentualMarco('100','101'),null);assert.equal(percentualMarco('100','0'),0);});
test('CSV interno distingue taxa ausente, BRL original e identificadores; externo não expõe IDs',()=>{const s=criarRelatorioCsv([i,{...i,moeda:'BRL'},{...i,taxaEfetiva:'5.5',equivalenteBRL:'550.00'}],true);assert.match(s,/Sem referência — revisar/);assert.match(s,/BRL original/);assert.match(s,/Taxa efetiva informada/);assert.match(s,/cli-id/);const externo=criarRelatorioCsv([i],true,'pt-BR',true);assert.doesNotMatch(externo,/cli-id|pro-id|mar-id|Situação da conversão histórica/);});

test('mapa conserva proporções e não inventa áreas para zeros',()=>{const b=mapaConcentracao([{valor:75},{valor:25},{valor:0}],100,100);assert.equal(b.length,2);assert.equal(b[0].w*b[0].h,7500);assert.equal(b[1].w*b[1].h,2500);assert.deepEqual(mapaConcentracao([{valor:0}]),[]);});
