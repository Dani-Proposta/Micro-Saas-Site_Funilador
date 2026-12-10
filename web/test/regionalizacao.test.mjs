import test from 'node:test';
import assert from 'node:assert/strict';
import {regiaoDoIdioma, dataCivilValida, exibirDataCivil, interpretarDataCivil, diaFinanceiro} from '../src/lib/regionalizacao.ts';
import {criarRelatorioCsv} from '../src/lib/csvFinanceiro.ts';

test('idioma e moeda são independentes; região tem fallback brasileiro',()=>{
 assert.equal(regiaoDoIdioma('en'),'en-US');assert.equal(regiaoDoIdioma('pt-BR'),'pt-BR');assert.equal(regiaoDoIdioma(undefined),'pt-BR');
 assert.match(new Intl.NumberFormat(regiaoDoIdioma('en'),{style:'currency',currency:'BRL'}).format(1234.56),/1,234\.56/);
 assert.match(new Intl.NumberFormat(regiaoDoIdioma('pt-BR'),{style:'currency',currency:'USD'}).format(1234.56),/1\.234,56/);
});
test('a mesma data civil possui representação regional sem trocar mês e dia',()=>{
 assert.equal(exibirDataCivil('2026-12-10','pt-BR'),'10/12/2026');assert.equal(exibirDataCivil('2026-12-10','en-US'),'12/10/2026');
 assert.equal(interpretarDataCivil('10/12/2026','pt-BR'),'2026-12-10');assert.equal(interpretarDataCivil('12/10/2026','en-US'),'2026-12-10');
});
test('datas impossíveis, formato trocado e datas não bissextas são rejeitados',()=>{
 assert.equal(interpretarDataCivil('31/02/2026','pt-BR'),null);assert.equal(interpretarDataCivil('02/29/2026','en-US'),null);assert.equal(interpretarDataCivil('31/12/2026','en-US'),null);assert.equal(interpretarDataCivil('02/29/2028','en-US'),'2028-02-29');assert.equal(dataCivilValida('2026-13-01'),false);
});
test('período financeiro vira na meia-noite de São Paulo, não na meia-noite UTC',()=>{
 assert.equal(diaFinanceiro(Date.parse('2027-01-01T02:59:59Z')),'2026-12-31');assert.equal(diaFinanceiro(Date.parse('2027-01-01T03:00:00Z')),'2027-01-01');
});
test('CSV regional preserva data ISO, moeda original e separadores decimais',()=>{
 const item={id:'p',cliente:'C',projeto:'P',marco:'M',data:'2026-12-10',moeda:'USD',valor:'1234.56',categoria:'recebidos',cobrancaIniciada:false,arquivado:false,anuladoEm:null,valorMarco:'1234.56',recebido:'1234.56'};
 const pt=criarRelatorioCsv([item],true,'pt-BR',true),en=criarRelatorioCsv([item],true,'en',true);
 assert.match(pt,/"2026-12-10";"USD";"1234,56"/);assert.match(en,/"2026-12-10";"USD";"1234\.56"/);assert.match(en,/"Original currency"/);assert.match(pt,/"Moeda original"/);
});
