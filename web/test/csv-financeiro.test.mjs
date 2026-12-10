import test from 'node:test';
import assert from 'node:assert/strict';
import { criarCsv } from '../src/lib/csvFinanceiro.ts';
const item=(extra={})=>({id:'1',cliente:'Cliente',projeto:'Projeto',marco:'Marco',data:'2026-12-10',moeda:'USD',valor:'100.00',categoria:'recebidos',cobrancaIniciada:false,arquivado:false,anuladoEm:null,valorMarco:'200.00',recebido:'100.00',...extra});
test('CSV mantém valores originais e duas taxas históricas distintas',()=>{
 const linhas=criarCsv([item({taxaEfetiva:'7.500000',equivalenteBRL:'750.00'}),item({id:'2',taxaEfetiva:'5.500000',equivalenteBRL:'550.00'}),item({id:'3',moeda:'BRL'})],true).split('\r\n');
 assert.match(linhas[1],/"USD";"100,00"/);assert.match(linhas[1],/"7,500000";"750,00"/);assert.match(linhas[2],/"5,500000";"550,00"/);assert.match(linhas[3],/"BRL";"100,00"/);assert.equal(linhas[0].split(';').length,linhas[1].split(';').length);
});
test('taxa ausente fica vazia, sem inventar conversão',()=>{const linha=criarCsv([item()],true).split('\r\n')[1];assert.match(linha,/;"";"";"";"";""$/);});
test('referência de pendência fica em colunas separadas',()=>{const linha=criarCsv([item({categoria:'mes',referenciaProjeto:{taxa:'5.20',data:'2026-12-09',fonte:'MANUAL'}})],false).split('\r\n')[1];assert.match(linha,/;"";"";"5,20";"2026-12-09";"MANUAL"$/);});
test('proteção contra fórmula e aspas permanece',()=>{const linha=criarCsv([item({cliente:' =1+1',projeto:'A"B'})],true).split('\r\n')[1];assert.ok(linha.includes(`"' =1+1"`));assert.ok(linha.includes('"A""B"'));});
