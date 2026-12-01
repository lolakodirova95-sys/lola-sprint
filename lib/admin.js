// Админка Лолы: /admin — коды участников, менторство и эфиры. Пароль — переменная ADMIN_PASSWORD.
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import * as db from './db.js';
import { config, CONFIG_OVERRIDE, BASE } from './content.js';

export const adminRouter = express.Router();
adminRouter.use(express.urlencoded({ extended: false, limit: '100kb' }));

const PASS = () => process.env.ADMIN_PASSWORD || '';
const tok = () => crypto.createHmac('sha256', 'lola-admin').update(PASS()).digest('base64url');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cookie = req => (/(?:^|;\s*)lola_admin=([^;]+)/.exec(req.headers.cookie || '') || [])[1];
const ok = req => PASS() && cookie(req) === tok();
const when = t => t ? new Date(t).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

const page = (body) => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Лола · админка</title>
<style>:root{--bg:#F7F1E8;--card:#FFFDF9;--ink:#1E0F0C;--muted:#7A6A62;--line:#E8DED2;--acc:#5A1220}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,sans-serif}
.w{max-width:1000px;margin:0 auto;padding:24px 16px}h1{font:600 26px Georgia,serif;margin:0 0 4px}h2{font-size:18px;margin:28px 0 10px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin:12px 0}
input,textarea,select{border:1px solid var(--line);background:#fff;border-radius:10px;padding:9px 11px;font:inherit;width:100%}
textarea{min-height:80px}label{display:block;font-size:13px;color:var(--muted);margin:10px 0 4px}
button,.b{border:0;background:var(--ink);color:#fff;border-radius:10px;padding:10px 16px;font:600 14px system-ui;cursor:pointer;text-decoration:none;display:inline-block}
.b2{background:transparent;color:var(--ink);border:1px solid var(--line);padding:5px 10px;font-size:13px}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:8px 6px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
code{font:600 14px ui-monospace,Menlo,monospace}.m{color:var(--muted);font-size:13px}.row{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.tw{overflow-x:auto}.new{background:#FFF7D6;border-radius:10px;padding:12px;white-space:pre;font:600 15px ui-monospace,monospace;overflow-x:auto}
@media(max-width:640px){.row{grid-template-columns:1fr 1fr}}</style></head><body><div class="w">${body}</div></body></html>`;

adminRouter.get('/login', (req, res) => res.send(page(PASS() ? `<h1>Лола · админка</h1><div class="card"><form method="post" action="/admin/login"><label>Пароль</label><input type="password" name="p" autofocus><p><button>Войти</button></p></form></div>`
  : `<h1>Лола · админка</h1><div class="card">Пароль не задан. Добавь на хостинге переменную <code>ADMIN_PASSWORD</code> и перезапусти сервер.</div>`)));
adminRouter.post('/login', (req, res) => {
  const p = String(req.body.p || '');
  if (PASS() && p.length === PASS().length && crypto.timingSafeEqual(Buffer.from(p), Buffer.from(PASS()))) {
    res.setHeader('Set-Cookie', `lola_admin=${tok()}; Path=/admin; HttpOnly;${BASE.startsWith("https") ? " Secure;" : ""} SameSite=Lax; Max-Age=2592000`);
    return res.redirect('/admin');
  }
  res.status(401).send(page(`<h1>Неверный пароль</h1><p><a href="/admin/login">Ещё раз</a></p>`));
});
adminRouter.use((req, res, next) => ok(req) ? next() : res.redirect('/admin/login'));

adminRouter.get('/', (req, res) => {
  const c = config(), m = c.mentor || {}, ev = c.events || {}, items = ev.items || [];
  const codes = db.allCodes();
  const fresh = req.query.new ? String(req.query.new).split(',') : [];
  const evRows = [0, 1, 2, 3].map(i => { const e = items[i] || {}; return `<div class="row">
    <div><label>Эфир ${i + 1}: название</label><input name="e${i}_title" value="${esc(e.title)}"></div>
    <div><label>Дата</label><input type="date" name="e${i}_date" value="${esc(e.date)}"></div>
    <div><label>Время (МСК)</label><input type="time" name="e${i}_time" value="${esc(e.time)}"></div>
    <div><label>Длится, минут</label><input type="number" name="e${i}_min" value="${esc(e.minutes || '')}"></div></div>`; }).join('');
  res.send(page(`<h1>Лола Спринт · админка</h1><div class="m">Адрес коннектора для участников: <code>${esc(BASE)}/mcp</code></div>

<h2>Выдать коды</h2><div class="card"><form method="post" action="/admin/codes"><div class="row">
<div><label>Сколько кодов</label><input type="number" name="n" value="1" min="1" max="500"></div>
<div style="grid-column:span 3"><label>Подпись (имя участника или поток)</label><input name="label" placeholder="Поток декабрь · Аня"></div></div>
<p><button>Создать</button></p></form>
${fresh.length ? `<label>Новые коды — скопируй и отправь участникам:</label><div class="new">${fresh.map(esc).join('\n')}</div>` : ''}</div>

<h2>Участники (${codes.length}) <a class="b b2" href="/admin/codes.csv">Скачать CSV</a></h2>
<div class="card tw"><table><thead><tr><th>Код</th><th>Подпись</th><th>Был</th><th>Профиль</th><th>Дашборд</th><th></th></tr></thead><tbody>
${codes.map(x => `<tr><td><code>${esc(x.code)}</code></td><td>${esc(x.label)}</td><td class="m">${when(x.lastSeen)}</td><td>${x.profile ? '✓' : '—'}</td>
<td>${x.dashUpdated ? `<a href="/d/${esc(x.viewToken)}" target="_blank">${when(x.dashUpdated)}</a>` : '—'}</td>
<td><form method="post" action="/admin/block" style="margin:0"><input type="hidden" name="code" value="${esc(x.code)}"><input type="hidden" name="v" value="${x.blocked ? 0 : 1}"><button class="b2">${x.blocked ? 'Включить' : 'Отключить'}</button></form></td></tr>`).join('') || '<tr><td colspan="6" class="m">Кодов пока нет</td></tr>'}
</tbody></table></div>

<h2>Менторство и эфиры</h2><div class="card"><form method="post" action="/admin/config">
<label>Название менторства</label><input name="m_title" value="${esc(m.title)}">
<label>Что говорит Лола (2–3 фразы — агент повторит их своими словами)</label><textarea name="m_pitch">${esc(m.pitch)}</textarea>
<label>Факты: старт, мест, цена, бронь (Лола называет только их)</label><textarea name="m_details">${esc(m.details)}</textarea>
<div class="row"><div style="grid-column:span 3"><label>Ссылка на страницу менторства</label><input name="m_url" value="${esc(m.url)}" placeholder="https://..."></div>
<div><label>Текст кнопки</label><input name="m_button" value="${esc(m.button)}"></div></div>
<label>Заголовок эфиров</label><input name="ev_title" value="${esc(ev.title)}">
<label>Где будет ссылка на эфир</label><input name="ev_where" value="${esc(ev.where)}">
${evRows}
<p><button>Сохранить</button> <span class="m">Сразу работает у всех участников, перезапуск не нужен.</span></p></form></div>
`));
});

adminRouter.post('/codes', (req, res) => {
  const n = Math.max(1, Math.min(500, parseInt(req.body.n, 10) || 1));
  const out = db.createCodes(n, String(req.body.label || '').slice(0, 120), config().codePrefix || 'LL');
  res.redirect('/admin?new=' + encodeURIComponent(out.join(',')));
});
adminRouter.post('/block', (req, res) => { db.setBlocked(req.body.code, req.body.v === '1'); res.redirect('/admin'); });
adminRouter.get('/codes.csv', (req, res) => {
  const rows = [['code', 'label', 'created', 'last_seen', 'blocked', 'dashboard']].concat(db.allCodes().map(x => [x.code, x.label, when(x.created), when(x.lastSeen), x.blocked ? 'да' : '', x.dashUpdated ? `${BASE}/d/${x.viewToken}` : '']));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="lola-codes.csv"');
  res.send('﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n'));
});
adminRouter.post('/config', (req, res) => {
  const b = req.body;
  const items = [0, 1, 2, 3].map(i => ({ title: b[`e${i}_title`], date: b[`e${i}_date`], time: b[`e${i}_time`], minutes: parseInt(b[`e${i}_min`], 10) || 60 }))
    .filter(e => e.title && /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') && /^\d{2}:\d{2}$/.test(e.time || ''));
  const o = { mentor: { title: b.m_title, pitch: b.m_pitch, details: b.m_details, url: b.m_url, button: b.m_button }, events: { title: b.ev_title, where: b.ev_where, note: b.ev_where, items } };
  fs.writeFileSync(CONFIG_OVERRIDE, JSON.stringify(o, null, 2));
  res.redirect('/admin');
});
