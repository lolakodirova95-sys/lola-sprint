// Лола Спринт — MCP-сервер для Claude и ChatGPT.
// Участник добавляет коннектор по адресу <PUBLIC_URL>/mcp, вводит код от куратора — и работает с Лолой.
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import * as db from './lib/db.js';
import * as C from './lib/content.js';
import { adminRouter } from './lib/admin.js';
import { authorizePage, homePage } from './lib/pages.js';

const PORT = +process.env.PORT || 3000;
const BASE = C.BASE;
const ROOT = path.dirname(new URL(import.meta.url).pathname);
const DATA_DIR = process.env.DATA_DIR || path.resolve('data');

// секрет для подписи ссылок на монтажный движок
const SECRET_FILE = path.join(DATA_DIR, 'secret');
let SECRET = process.env.SECRET;
if (!SECRET) { try { SECRET = fs.readFileSync(SECRET_FILE, 'utf8').trim(); } catch { SECRET = db.rnd(32); fs.writeFileSync(SECRET_FILE, SECRET); } }
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');

const app = express();
app.set('trust proxy', true);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID');
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, WWW-Authenticate');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// ---------- OAuth: адреса для Claude и ChatGPT ----------
const asMeta = () => ({
  issuer: BASE,
  authorization_endpoint: BASE + '/authorize',
  token_endpoint: BASE + '/token',
  registration_endpoint: BASE + '/register',
  response_types_supported: ['code'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  code_challenge_methods_supported: ['S256'],
  token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
  scopes_supported: ['lola']
});
const prMeta = () => ({ resource: BASE + '/mcp', authorization_servers: [BASE], scopes_supported: ['lola'], bearer_methods_supported: ['header'], resource_name: 'Лола Спринт' });
app.get(['/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server/mcp', '/.well-known/openid-configuration'], (req, res) => res.json(asMeta()));
app.get(['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'], (req, res) => res.json(prMeta()));

app.post('/register', express.json({ limit: '50kb' }), (req, res) => {
  const b = req.body || {};
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.filter(u => typeof u === 'string' && /^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)/.test(u)) : [];
  if (!uris.length) return res.status(400).json({ error: 'invalid_redirect_uri', error_description: 'redirect_uris required' });
  const method = b.token_endpoint_auth_method || 'none';
  const meta = { client_name: String(b.client_name || '').slice(0, 100), redirect_uris: uris, token_endpoint_auth_method: method, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] };
  if (method !== 'none') meta.client_secret = db.rnd(24);
  const c = db.addClient(meta);
  res.status(201).json({ ...meta, client_id: c.client_id, client_id_issued_at: Math.floor(c.created / 1000), ...(meta.client_secret ? { client_secret_expires_at: 0 } : {}) });
});

function whichApp(client, redirect) {
  const s = ((client && client.client_name) || '') + ' ' + (redirect || '');
  if (/chatgpt|openai/i.test(s)) return 'ChatGPT';
  if (/claude|anthropic/i.test(s)) return 'Claude';
  return '';
}

app.get('/authorize', (req, res) => {
  const q = req.query, client = db.getClient(q.client_id);
  if (!client) return res.status(400).send(authorizePage({ error: 'Подключение устарело. Удали коннектор «Лола Спринт» и добавь заново.', fatal: true }));
  if (!client.redirect_uris.includes(q.redirect_uri)) return res.status(400).send(authorizePage({ error: 'Неверный адрес возврата. Добавь коннектор заново.', fatal: true }));
  if (q.response_type !== 'code' || !q.code_challenge) return res.status(400).send(authorizePage({ error: 'Приложение прислало неполный запрос. Добавь коннектор заново.', fatal: true }));
  res.send(authorizePage({ app: whichApp(client, q.redirect_uri), q }));
});

app.post('/authorize', express.urlencoded({ extended: false, limit: '20kb' }), (req, res) => {
  const b = req.body || {}, client = db.getClient(b.client_id);
  if (!client || !client.redirect_uris.includes(b.redirect_uri)) return res.status(400).send(authorizePage({ error: 'Подключение устарело. Добавь коннектор заново.', fatal: true }));
  const rec = db.getCode(b.code);
  const again = msg => res.status(400).send(authorizePage({ app: whichApp(client, b.redirect_uri), q: b, error: msg, value: b.code }));
  if (!rec) return again('Такого кода нет. Проверь, что скопировала его целиком, вместе с LL- в начале.');
  if (rec.blocked) return again('Этот код отключён. Напиши куратору Спринта.');
  const code = db.addAuthCode({ client: client.client_id, redirect: b.redirect_uri, challenge: b.code_challenge, method: b.code_challenge_method || 'S256', participant: db.normCode(rec.code) });
  const u = new URL(b.redirect_uri);
  u.searchParams.set('code', code);
  if (b.state) u.searchParams.set('state', b.state);
  res.redirect(302, u.toString());
});

app.post('/token', express.urlencoded({ extended: false, limit: '20kb' }), express.json({ limit: '20kb' }), (req, res) => {
  const b = req.body || {};
  let clientId = b.client_id, secret = b.client_secret;
  const basic = /^Basic (.+)$/i.exec(req.headers.authorization || '');
  if (basic) { const [id, sec] = Buffer.from(basic[1], 'base64').toString().split(':'); clientId = decodeURIComponent(id); secret = decodeURIComponent(sec || ''); }
  const client = db.getClient(clientId);
  const err = (e, d, s = 400) => res.status(s).json({ error: e, error_description: d });
  if (!client) return err('invalid_client', 'unknown client', 401);
  if (client.client_secret && client.client_secret !== secret) return err('invalid_client', 'bad secret', 401);
  res.setHeader('Cache-Control', 'no-store');

  if (b.grant_type === 'authorization_code') {
    const r = db.takeAuthCode(b.code);
    if (!r || r.client !== client.client_id) return err('invalid_grant', 'code expired');
    if (b.redirect_uri && b.redirect_uri !== r.redirect) return err('invalid_grant', 'redirect mismatch');
    const calc = crypto.createHash('sha256').update(String(b.code_verifier || '')).digest('base64url');
    if (calc !== r.challenge) return err('invalid_grant', 'PKCE failed');
    const p = db.getCode(r.participant);
    if (!p || p.blocked) return err('invalid_grant', 'code blocked');
    return res.json({ ...db.issueTokens(r.participant, client.client_id), scope: 'lola' });
  }
  if (b.grant_type === 'refresh_token') {
    const r = db.checkToken(b.refresh_token, 'refresh');
    if (!r) return err('invalid_grant', 'refresh expired');
    const p = db.getCode(r.code);
    if (!p || p.blocked) return err('invalid_grant', 'code blocked');
    db.dropToken(b.refresh_token);
    return res.json({ ...db.issueTokens(r.code, client.client_id), scope: 'lola' });
  }
  err('unsupported_grant_type', 'use authorization_code or refresh_token');
});

// ---------- MCP ----------
const RES_OPENAI = 'ui://lola/dashboard-chatgpt.html';
const RES_APP = 'ui://lola/dashboard.html';
const FONT_DOMAINS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];
const txt = (t, extra = {}) => ({ content: [{ type: 'text', text: t }], ...extra });
const dashUrl = p => `${BASE}/d/${p.viewToken}`;

function buildServer(p) {
  const s = new McpServer({ name: 'lola-sprint', title: 'Лола Спринт', version: '1.0.0' }, {
    instructions: 'Лола Спринт — ИИ-агент по Reels. В начале каждого нового чата сначала вызови start_lola и работай строго по инструкции, которую она вернёт.'
  });
  const ro = { readOnlyHint: true, openWorldHint: false, destructiveHint: false };

  s.registerTool('start_lola', {
    title: 'Запустить Лолу',
    description: 'ВЫЗЫВАЙ ПЕРВЫМ в каждом новом чате, когда автор обращается к Лоле или просит что угодно про рилсы, Instagram, контент, дашборд, монтаж. Возвращает полную инструкцию агента «Лола Спринт» и профиль автора.',
    inputSchema: {}, annotations: ro
  }, async () => {
    db.touch(p);
    const prof = p.profile ? `\n\n---\n## Профиль этого автора (с сервера)\n\n${p.profile}` : '\n\n---\n## Профиль этого автора\n\nПрофиля ещё нет — это первый запуск. Иди по разделу 2.';
    const dash = p.dashUpdated ? `\n\nПрошлый дашборд сохранён ${new Date(p.dashUpdated).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })} МСК — возьми его через get_dashboard перед отчётом. Ссылка для автора: ${dashUrl(p)}` : '\n\nДашборда ещё нет.';
    return txt(C.mainInstructions() + prof + dash);
  });

  s.registerTool('get_section', {
    title: 'Раздел методики Лолы',
    description: 'Правила одного раздела методики Лолы. Вызывай перед работой по разделу, как сказано в инструкции start_lola.',
    inputSchema: { name: z.enum(C.SECTIONS).describe('Имя раздела') }, annotations: ro
  }, async ({ name }) => txt(C.section(name) || 'Такого раздела нет. Есть: ' + C.SECTIONS.join(', ')));

  s.registerTool('get_profile', {
    title: 'Профиль автора',
    description: 'Профиль автора, сохранённый на сервере Лолы: ниша, аудитория, продукт, цели, конкуренты, ограничения съёмки.',
    inputSchema: {}, annotations: ro
  }, async () => txt(p.profile ? p.profile : 'Профиля ещё нет. Собери его по разделу 4 инструкции и сохрани через save_profile.'));

  s.registerTool('save_profile', {
    title: 'Сохранить профиль автора',
    description: 'Сохранить профиль автора целиком (заменяет прошлый). Вызывай после онбординга и после «Обнови профиль».',
    inputSchema: { profile: z.string().min(10).max(20000).describe('Профиль автора текстом, все пункты раздела 4') },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false, idempotentHint: true }
  }, async ({ profile }) => { db.setProfile(p, profile); return txt('Профиль сохранён. Он будет в любом новом чате — в Claude и в ChatGPT.'); });

  s.registerTool('get_dashboard', {
    title: 'Прошлый дашборд',
    description: 'Последний сохранённый дашборд автора (объект DATA целиком). Бери перед каждым отчётом, чтобы перенести блоки, которые не обновляешь.',
    inputSchema: {}, annotations: ro
  }, async () => {
    const d = db.getDashboard(p);
    if (!d) return txt('Дашборда ещё нет. Собери первый по инструкции и сохрани через save_dashboard. Поля — get_section("dashboard-fields").');
    return txt(`Сохранён ${new Date(p.dashUpdated).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })} МСК. DATA:\n` + JSON.stringify(d));
  });

  s.registerTool('save_dashboard', {
    title: 'Сохранить дашборд',
    description: 'Сохранить новый дашборд автора. Передай объект DATA целиком (все поля по get_section("dashboard-fields")). После сохранения вызови show_dashboard.',
    inputSchema: { data: z.union([z.record(z.string(), z.any()), z.string()]).describe('Объект DATA целиком (или он же строкой JSON)') },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false, idempotentHint: true }
  }, async ({ data }) => {
    let d = data;
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { return txt('Это не JSON: ' + e.message + '. Пришли объект DATA.', { isError: true }); } }
    if (!d || typeof d !== 'object' || Array.isArray(d)) return txt('Нужен объект DATA.', { isError: true });
    const size = JSON.stringify(d).length;
    if (size > 1.5e6) return txt('Слишком большой дашборд (' + Math.round(size / 1024) + ' КБ). Убери длинные повторы.', { isError: true });
    delete d.LINKS;
    db.setDashboard(p, d);
    return txt(`Дашборд сохранён. Теперь вызови show_dashboard. Постоянная ссылка для автора: ${dashUrl(p)}`);
  });

  const showMeta = {
    'openai/outputTemplate': RES_OPENAI,
    'openai/toolInvocation/invoking': 'Открываю дашборд…',
    'openai/toolInvocation/invoked': 'Дашборд открыт',
    'openai/widgetAccessible': false,
    ui: { resourceUri: RES_APP }
  };
  s.registerTool('show_dashboard', {
    title: 'Показать дашборд',
    description: 'Показать автору его дашборд прямо в чате (и дать постоянную ссылку). Вызывай после save_dashboard и когда автор просит «дашборд».',
    inputSchema: {}, annotations: ro, _meta: showMeta
  }, async () => {
    const d = db.getDashboard(p);
    const url = dashUrl(p);
    const data = C.withDefaults(d);
    return {
      content: [{ type: 'text', text: d ? `Дашборд показан в чате. Ссылка для автора (открывается и с телефона): ${url}` : `Дашборда ещё нет — показан пустой шаблон. Ссылка: ${url}` }],
      structuredContent: { url, updated: d ? new Date(p.dashUpdated).toISOString() : null, summary: data.summary || '' },
      _meta: { dashboard: data, links: C.links() }
    };
  });

  s.registerTool('get_montage_kit', {
    title: 'Монтаж рилсов',
    description: 'Пошаговая инструкция монтажа рилса: нарезка пауз, вертикаль, субтитры, вставки телефона, призывы, музыка, «до/после». Вызывай, когда автор прислал видео для монтажа.',
    inputSchema: {}, annotations: ro
  }, async () => txt(C.montageGuide()));

  s.registerTool('get_montage_kit_link', {
    title: 'Ссылка на монтажный движок',
    description: 'Свежая ссылка на архив монтажного движка (живёт 1 час). Нужна для шага 0 из get_montage_kit.',
    inputSchema: {}, annotations: ro
  }, async () => {
    const exp = Date.now() + 3600e3;
    return txt(`${BASE}/kit/lola-montage.zip?exp=${exp}&sig=${sign('kit' + exp)}`);
  });

  // виджеты дашборда
  const widget = C.widgetPage();
  s.registerResource('dashboard-chatgpt', RES_OPENAI, { title: 'Дашборд Лолы', mimeType: 'text/html+skybridge' }, async () => ({
    contents: [{ uri: RES_OPENAI, mimeType: 'text/html+skybridge', text: widget, _meta: {
      'openai/widgetDescription': 'Дашборд автора: что снимать сегодня, путь к цели, боли, тренды, статистика, деньги.',
      'openai/widgetPrefersBorder': true,
      'openai/widgetDomain': BASE,
      'openai/widgetCSP': { connect_domains: [], resource_domains: FONT_DOMAINS }
    } }]
  }));
  s.registerResource('dashboard-app', RES_APP, { title: 'Дашборд Лолы', mimeType: 'text/html;profile=mcp-app' }, async () => ({
    contents: [{ uri: RES_APP, mimeType: 'text/html;profile=mcp-app', text: widget, _meta: { ui: { csp: { resourceDomains: FONT_DOMAINS, connectDomains: [] }, prefersBorder: true } } }]
  }));
  return s;
}

function bearer(req, res) {
  const m = /^Bearer (.+)$/i.exec(req.headers.authorization || '');
  const r = m && db.checkToken(m[1]);
  const p = r && db.getCode(r.code);
  if (!p || p.blocked) {
    res.setHeader('WWW-Authenticate', `Bearer realm="lola", resource_metadata="${BASE}/.well-known/oauth-protected-resource"${m ? ', error="invalid_token"' : ''}`);
    res.status(401).json({ error: 'unauthorized', error_description: 'Нужен вход по коду участника' });
    return null;
  }
  return p;
}

app.post('/mcp', express.json({ limit: '4mb' }), async (req, res) => {
  const p = bearer(req, res); if (!p) return;
  const server = buildServer(p);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { transport.close(); server.close(); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    console.error('mcp error', e);
    if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'internal error' }, id: null });
  }
});
app.get('/mcp', (req, res) => { if (!bearer(req, res)) return; res.status(405).set('Allow', 'POST').json({ error: 'use POST' }); });
app.delete('/mcp', (req, res) => res.status(405).set('Allow', 'POST').end());

// ---------- страницы ----------
app.get('/d/:token', (req, res) => {
  const p = db.byViewToken(req.params.token);
  if (!p) return res.status(404).send('Дашборд не найден');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.send(C.dashboardPage(db.getDashboard(p)));
});

const sendIcs = (res, items, name) => { res.setHeader('Content-Type', 'text/calendar; charset=utf-8'); res.setHeader('Content-Disposition', `inline; filename="${name}"`); res.send(C.icsFor(items)); };
app.get('/events.ics', (req, res) => sendIcs(res, C.config().events?.items || [], 'lola-efiry.ics'));
app.get('/events/:i.ics', (req, res) => {
  const it = (C.config().events?.items || [])[+req.params.i];
  if (!it) return res.sendStatus(404);
  sendIcs(res, [it], `lola-efir-${+req.params.i + 1}.ics`);
});

app.get('/kit/lola-montage.zip', (req, res) => {
  const exp = +req.query.exp;
  if (!exp || exp < Date.now() || req.query.sig !== sign('kit' + exp)) return res.status(403).send('Ссылка устарела — попроси у Лолы новую (get_montage_kit_link).');
  res.download(path.join(ROOT, 'kit', 'lola-montage.zip'), 'lola-montage.zip');
});

app.get('/icon.png', (req, res) => res.sendFile(path.join(ROOT, 'public', 'icon.png'), err => err && res.sendStatus(404)));
app.get('/health', (req, res) => res.json({ ok: true }));
app.use('/admin', adminRouter);
app.get('/', (req, res) => res.send(homePage()));

app.listen(PORT, () => console.log(`Лола Спринт слушает порт ${PORT}. Адрес коннектора: ${BASE}/mcp`));
