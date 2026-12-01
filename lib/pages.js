// HTML-страницы: вход по коду, главная.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
import { BASE } from './content.js';

const STYLE = `
:root{--bg:#F7F1E8;--card:#FFFDF9;--ink:#1E0F0C;--muted:#7A6A62;--line:#E8DED2;--acc:#5A1220;--bad:#B3261E}
@media (prefers-color-scheme: dark){:root{--bg:#1B1412;--card:#251C19;--ink:#F6EEE3;--muted:#B3A398;--line:#3A2E29;--acc:#E07A8C;--bad:#FF8A80}}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Onest,system-ui,-apple-system,Segoe UI,sans-serif}
.wrap{min-height:100vh;display:grid;place-items:center;padding:24px 16px}
.box{width:100%;max-width:440px}
.k{font:600 12px/1 Onest,system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:var(--acc);margin-bottom:14px}
h1{font:400 30px/1.15 "Bona Nova",Georgia,serif;margin:0 0 10px}
p{margin:0 0 18px;color:var(--muted)}
input{width:100%;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:12px;padding:14px 16px;font:600 18px/1 ui-monospace,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase}
input:focus{outline:2px solid var(--acc);outline-offset:1px}
button,.btn{display:inline-block;margin-top:14px;border:0;border-radius:12px;background:var(--ink);color:var(--bg);padding:13px 22px;font:600 16px Onest,system-ui,sans-serif;cursor:pointer;text-decoration:none}
.err{background:color-mix(in srgb,var(--bad) 12%,transparent);color:var(--bad);border-radius:10px;padding:10px 14px;margin:0 0 14px;font-size:15px}
.small{font-size:13px;color:var(--muted);margin-top:16px}
code{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:2px 8px;font-size:15px;word-break:break-all}`;
const head = title => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><link rel="icon" href="/icon.png"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bona+Nova&family=Onest:wght@400;600&display=swap" rel="stylesheet"><style>${STYLE}</style></head>`;

export function authorizePage({ app = '', q = {}, error = '', fatal = false, value = '' }) {
  const to = app ? ` к ${app}` : '';
  const hidden = ['client_id', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'scope', 'resource']
    .map(k => q[k] ? `<input type="hidden" name="${k}" value="${esc(q[k])}">` : '').join('');
  const where = app === 'Claude' ? 'Claude (claude.ai)' : app === 'ChatGPT' ? 'ChatGPT (chatgpt.com)' : 'приложение, из которого ты подключаешь Лолу';
  return `${head('Подключить Лолу' + to)}<body><div class="wrap"><div class="box">
<div class="k">Лола · Спринт</div>
<h1>Подключить Лолу${esc(to)}</h1>
${error ? `<div class="err">${esc(error)}</div>` : ''}
${fatal ? '' : `<p>Введи код, который дал куратор Спринта.</p>
<form method="post" action="/authorize" autocomplete="off">${hidden}
<input name="code" placeholder="LL-XXXX-XXXX-XXXX-XXXX" value="${esc(value)}" required autofocus spellcheck="false" aria-label="Код участника">
<button type="submit">Подключить</button></form>
<div class="small">После ввода доступ к Лоле получит ${esc(where)}. Код личный — не передавай его другим.</div>`}
</div></div></body></html>`;
}

export function homePage() {
  return `${head('Лола Спринт')}<body><div class="wrap"><div class="box">
<div class="k">Лола · Спринт</div>
<h1>Лола Спринт — ИИ-агент по Reels</h1>
<p>Подключи Лолу в Claude или ChatGPT: Плагины → Добавить → свой коннектор (сервер MCP), название «Лола Спринт», адрес:</p>
<p><code>${esc(BASE)}/mcp</code></p>
<p>Потом введи код от куратора Спринта и напиши в новом чате: «Привет, Лола! Открой мой дашборд».</p>
</div></div></body></html>`;
}
