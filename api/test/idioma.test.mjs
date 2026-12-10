import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Somente development, com duas contas fictícias distintas.
const base = 'http://localhost:3001';
const origin = 'http://localhost:5173';
const contas = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));
assert.ok(Array.isArray(contas) && contas.length === 2);
async function req(path, cookie, method = 'GET', body) {
    const headers = {Origin: origin};
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(base + path, {method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect:'manual', signal:AbortSignal.timeout(15000)});
}
const path = '/api/conta/idioma';
async function ler(cookie) {
    const r = await req(path, cookie);
    assert.equal(r.status, 200);
    const dados = await r.json();
    assert.ok(['pt-BR', 'en'].includes(dados.idioma) && typeof dados.usuarioId === 'string');
    return dados;
}
async function gravar(cookie, usuarioId, idioma, status = 200) {
    const r = await req(path, cookie, 'PATCH', {usuarioId, idioma});
    await r.arrayBuffer();
    assert.equal(r.status, status);
}
test('Idioma: autorização, validação, persistência e isolamento', async () => {
    const cookies = [];
    const anteriores = [];
    try {
        assert.equal((await req(path)).status, 401);
        assert.equal((await req(path, null, 'PATCH', {idioma:'en', usuarioId:'invalido'})).status, 401);
        for (const conta of contas) {
            const r = await req('/api/auth/sign-in/email', null, 'POST', conta);
            await r.arrayBuffer();
            assert.equal(r.status, 200, 'Falha no login de teste');
            const cookie = r.headers.getSetCookie().map(c => c.split(';',1)[0]).join('; ');
            assert.ok(cookie);
            cookies.push(cookie);
        }
        for (const cookie of cookies) anteriores.push(await ler(cookie));
        assert.notEqual(anteriores[0].usuarioId, anteriores[1].usuarioId, 'Use duas contas diferentes');
        const [a,b] = anteriores;
        const novo = a.idioma === 'en' ? 'pt-BR' : 'en';
        await gravar(cookies[0], a.usuarioId, 'fr', 400);
        await gravar(cookies[0], b.usuarioId, novo, 409);
        await gravar(cookies[0], a.usuarioId, novo);
        assert.equal((await ler(cookies[0])).idioma, novo);
        assert.equal((await ler(cookies[1])).idioma, b.idioma);
    } finally {
        let falha = false;
        for (let i=0;i<anteriores.length;i++) {
            try {await gravar(cookies[i], anteriores[i].usuarioId, anteriores[i].idioma);} catch {falha = true;}
        }
        for (const cookie of cookies) {
            try {const r = await req('/api/auth/sign-out', cookie, 'POST', {}); await r.arrayBuffer(); if (!r.ok) falha = true;} catch {falha = true;}
        }
        assert.ok(!falha, 'Confira a restauração das preferências e encerre as sessões de teste localmente.');
    }
});
