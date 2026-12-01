// Проверка сервера целиком, как это делают Claude и ChatGPT:
// админка → код → регистрация клиента → вход по коду → токен → все функции MCP.
// Запуск: BASE=http://localhost:3000 ADMIN_PASSWORD=... node scripts/smoke-test.js
import crypto from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const BASE = process.env.BASE || 'http://localhost:3000';
const PASS = process.env.ADMIN_PASSWORD;
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exit(1); } console.log('✓', m); };

// 1. админка: вход и новый код
let r = await fetch(BASE + '/admin/login', { method: 'POST', body: new URLSearchParams({ p: PASS }), redirect: 'manual' });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
ok(r.status === 302 && cookie, 'вход в админку');
r = await fetch(BASE + '/admin/codes', { method: 'POST', headers: { cookie }, body: new URLSearchParams({ n: '1', label: 'Тест' }), redirect: 'manual' });
const code = decodeURIComponent(new URL(r.headers.get('location'), BASE).searchParams.get('new'));
ok(/^LL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code), 'код создан: ' + code);

// 2. OAuth как у Claude
const meta = await (await fetch(BASE + '/.well-known/oauth-authorization-server')).json();
ok(meta.registration_endpoint && meta.code_challenge_methods_supported.includes('S256'), 'метаданные OAuth');
const redirect = 'https://claude.ai/api/mcp/auth_callback';
const reg = await (await fetch(meta.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: [redirect], token_endpoint_auth_method: 'none' }) })).json();
ok(reg.client_id, 'регистрация клиента');
const verifier = crypto.randomBytes(32).toString('base64url');
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
const q = { response_type: 'code', client_id: reg.client_id, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: 'S256', state: 'xyz', scope: 'lola' };
const page = await (await fetch(meta.authorization_endpoint + '?' + new URLSearchParams(q))).text();
ok(page.includes('Подключить Лолу к Claude'), 'страница ввода кода');
r = await fetch(meta.authorization_endpoint, { method: 'POST', body: new URLSearchParams({ ...q, code: 'LL-AAAA-BBBB-CCCC-DDDD' }), redirect: 'manual' });
ok(r.status === 400 && (await r.text()).includes('Такого кода нет'), 'неверный код отклонён');
r = await fetch(meta.authorization_endpoint, { method: 'POST', body: new URLSearchParams({ ...q, code: code.toLowerCase() }), redirect: 'manual' });
const loc = new URL(r.headers.get('location'));
ok(r.status === 302 && loc.searchParams.get('state') === 'xyz', 'верный код (даже маленькими буквами) принят');
const tok = await (await fetch(meta.token_endpoint, { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: loc.searchParams.get('code'), redirect_uri: redirect, client_id: reg.client_id, code_verifier: verifier }) })).json();
ok(tok.access_token && tok.refresh_token, 'токен выдан');
const tok2 = await (await fetch(meta.token_endpoint, { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id: reg.client_id }) })).json();
ok(tok2.access_token, 'токен обновляется');

// 3. MCP
const client = new Client({ name: 'smoke', version: '1' });
await client.connect(new StreamableHTTPClientTransport(new URL(BASE + '/mcp'), { requestInit: { headers: { Authorization: 'Bearer ' + tok2.access_token } } }));
const tools = (await client.listTools()).tools.map(t => t.name).sort();
ok(tools.join() === 'get_dashboard,get_montage_kit,get_montage_kit_link,get_profile,get_section,save_dashboard,save_profile,show_dashboard,start_lola', 'функции: ' + tools.join(', '));
const call = async (name, args = {}) => { const x = await client.callTool({ name, arguments: args }); return x; };
const text = x => x.content.map(c => c.text).join('');
let x = await call('start_lola');
ok(text(x).includes('Лола Спринт') && text(x).includes('Профиля ещё нет') && !text(x).includes('loladlx'), 'start_lola: инструкция без личных данных Лолы');
x = await call('get_section', { name: 'dengi-i-voronki' });
ok(text(x).includes('Менторство Лолы') && !text(x).includes('{{'), 'раздел денег с менторством');
x = await call('save_profile', { profile: 'Ник @test, ниша — маникюр, цель 5000 к 01.03.2027' });
x = await call('get_profile'); ok(text(x).includes('маникюр'), 'профиль сохраняется');
x = await call('save_dashboard', { data: { author: { name: 'Тест', handle: '@test' }, summary: 'Проверка', stats: { kpis: [{ label: 'Подписчики', value: '1 000' }] }, money: { followers: 1000, reach30: 20000, views: 800, price: 3000, audience: 'mid' } } });
ok(text(x).includes('/d/'), 'дашборд сохранён');
x = await call('show_dashboard');
ok(x.structuredContent.url && x._meta.dashboard.summary === 'Проверка' && x._meta.links.events.items.length === 3, 'show_dashboard: данные для виджета и ссылки на эфиры');
const url = x.structuredContent.url;
x = await call('get_montage_kit'); ok(text(x).includes('lola-montage'), 'инструкция монтажа');
x = await call('get_montage_kit_link'); const kit = text(x);
r = await fetch(kit); ok(r.status === 200 && +r.headers.get('content-length') > 100000, 'архив движка скачивается');
r = await fetch(kit.replace(/sig=[^&]+/, 'sig=bad')); ok(r.status === 403, 'поддельная ссылка не работает');
const res = await client.listResources();
ok(res.resources.length === 2, 'виджеты дашборда: ' + res.resources.map(r => r.mimeType).join(', '));
const w = await client.readResource({ uri: 'ui://lola/dashboard-chatgpt.html' });
ok(w.contents[0].text.includes('openai:set_globals') && w.contents[0].text.includes('ui/initialize'), 'виджет понимает ChatGPT и MCP Apps');
await client.close();

// 4. страницы
const d = await (await fetch(url)).text(); ok(d.includes('Проверка') && d.includes('__LOLA_LINKS__'), 'страница дашборда по ссылке');
const ics = await (await fetch(BASE + '/events.ics')).text(); ok((ics.match(/BEGIN:VEVENT/g) || []).length === 3 && ics.includes('TRIGGER:-PT1H'), 'календарь эфиров с напоминаниями');
console.log('\nВсё работает.');
