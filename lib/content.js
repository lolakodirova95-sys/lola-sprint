// Инструкции Лолы, шаблон дашборда, ссылки на менторство и эфиры.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

export const BASE = (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/+$/, '');

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
export const CONFIG_OVERRIDE = path.join(DATA_DIR, 'config.json');
// config.json из репозитория + правки из админки (data/config.json) поверх
export function config() {
  const base = JSON.parse(read('config.json'));
  try { const o = JSON.parse(fs.readFileSync(CONFIG_OVERRIDE, 'utf8')); return { ...base, ...o, mentor: { ...base.mentor, ...o.mentor }, events: { ...base.events, ...o.events } }; } catch { return base; }
}

export const SECTIONS = ['metricool', 'rost', 'boli-i-spros', 'scenarii-i-semka', 'dengi-i-voronki', 'vizual-i-avatarka', 'nochnaya-zadacha', 'ssha-i-plan', 'dashboard-fields'];

function stripFrontmatter(s) { return s.replace(/^---[\s\S]*?\n---\n/, ''); }

function fillMentor(s) {
  const c = config(), m = c.mentor || {}, ev = c.events || {};
  const evText = (ev.items || []).map(e => `${e.title} — ${fmtDay(e.date)} в ${e.time} по Москве`).join('; ') || 'дат пока нет';
  return s
    .replaceAll('{{MENTOR_PITCH}}', m.pitch || '')
    .replaceAll('{{MENTOR_BUTTON}}', m.button || 'Узнать про менторство')
    .replaceAll('{{MENTOR_URL}}', m.url || '(ссылка на бронь появится в канале Лолы — пока скажи автору следить за каналом и прийти на эфиры)')
    .replaceAll('{{MENTOR_DETAILS}}', m.details || '')
    .replaceAll('{{EVENTS_TEXT}}', evText + '.')
    .replaceAll('{{EVENTS_WHERE}}', ev.where || '');
}

export function mainInstructions() { return fillMentor(stripFrontmatter(read('content/SKILL.md'))); }
export function section(name) {
  if (!SECTIONS.includes(name)) return null;
  return fillMentor(read(`content/references/${name}.md`));
}
export function montageGuide() { return read('content/montage/MONTAGE.md').replaceAll('{{KIT_URL}}', BASE + '/kit/lola-montage.zip'); }

// ---------- даты эфиров ----------
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
function fmtDay(d) { const [y, m, dd] = d.split('-').map(Number); return `${dd} ${MONTHS[m - 1]}`; }
// Москва = UTC+3 круглый год
function utcStamp(date, time, addMin = 0) {
  const [y, m, d] = date.split('-').map(Number), [hh, mm] = time.split(':').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, hh - 3, mm + addMin));
  return t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function icsFor(items) {
  const c = config(), ev = c.events || {};
  const esc = s => String(s || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lola Sprint//RU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + esc(ev.title || 'Эфиры Лолы')];
  items.forEach((e, i) => {
    L.push('BEGIN:VEVENT', `UID:lola-${e.date}-${i}@lolasprint`, 'DTSTAMP:' + utcStamp('2026-11-29', '12:00'),
      'DTSTART:' + utcStamp(e.date, e.time), 'DTEND:' + utcStamp(e.date, e.time, e.minutes || 60),
      'SUMMARY:' + esc(e.title), 'DESCRIPTION:' + esc(ev.note || ''),
      'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.title + ' через час'), 'END:VALARM',
      'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.title + ' начинается'), 'END:VALARM',
      'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.join('\r\n') + '\r\n';
}

export function links() {
  const c = config(), m = c.mentor || {}, ev = c.events || {};
  const items = (ev.items || []).map((e, i) => ({
    title: e.title,
    when: `${fmtDay(e.date)} в ${e.time} по Москве`,
    ics: `${BASE}/events/${i}.ics`,
    gcal: 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(e.title) +
      `&dates=${utcStamp(e.date, e.time)}/${utcStamp(e.date, e.time, e.minutes || 60)}&ctz=Europe/Moscow&details=` + encodeURIComponent(ev.note || '')
  }));
  return { mentor: m.url || m.pitch ? m : null, events: { title: ev.title, where: ev.where, items, all_ics: `${BASE}/events.ics` } };
}

// ---------- дашборд ----------
export function emptyDashboard() {
  return {
    setup: { done: false, steps: { claude: false, instagram: false, metricool: false, connector: false, competitors: false, search: false, chrome: false, chatplace: false, night: false } },
    author: { name: '', handle: '', link: '', niche: '' }, badge: '', updated: '', source: '',
    summary: 'Дашборд появится после первого отчёта. Напиши Лоле «Обнови».',
    date: '', today: {}, night: {},
    goal: { now: null, target: null, deadline: '', day: null, week: null, status: '', history: { labels: [], values: [] }, wins: [], story: '' },
    networks: { items: [], summary: [] }, hooks: { today: [], tests: [] }, carousels: [], channel: { name: '', url: '', posts: [] },
    magnets: { items: [] }, playbook: [], sales: {}, pains: { niche: '', items: [] }, wave: { main: [], items: [] },
    creators: { analysis: [], accounts: [], top_reels: [], new: [] }, reels: [], shoot: { general: [] }, montage: { note: '', done: [] },
    stats: { kpis: [], views_by_day: { labels: [], values: [] }, followers_by_day: { labels: [], came: [], left: [] }, reels: [] },
    money: { followers: null, reach30: null, views: null, price: null, audience: 'mid', note: '' },
    funnel: { steps: [], advice: [], schemes: [] }, visual: {}, avatar: {},
    week: { summary: [], actions: [], plan: [], worked: [], failed: [], check: [] }
  };
}
// верхний уровень: сохранённое поверх пустого, чтобы шаблон не падал на отсутствующих полях
export function withDefaults(d) {
  const e = emptyDashboard(); const out = { ...e, ...(d || {}) };
  for (const k of Object.keys(e)) if (e[k] && typeof e[k] === 'object' && !Array.isArray(e[k]) && (out[k] == null || typeof out[k] !== 'object')) out[k] = e[k];
  for (const k of ['setup', 'goal', 'stats', 'money', 'funnel', 'week', 'creators', 'pains', 'wave', 'networks', 'hooks', 'magnets', 'channel', 'montage', 'shoot'])
    if (out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) out[k] = { ...e[k], ...out[k] };
  return out;
}

const TEMPLATE = () => read('templates/dashboard.html');
const json = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, c => c === '\u2028' ? '\\u2028' : '\\u2029');

// полная страница с данными — для ссылки /d/<token>
export function dashboardPage(data) {
  const inject = `<script>window.__LOLA_DATA__=${json(withDefaults(data))};window.__LOLA_LINKS__=${json(links())};</script>`;
  return TEMPLATE().replace('<head>', '<head>\n' + inject);
}

// виджет для показа прямо в чате (ChatGPT Apps и MCP Apps в Claude): ждёт данные от чата и рисует дашборд
export function widgetPage() {
  const tpl = JSON.stringify(TEMPLATE()).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;font:15px system-ui,sans-serif;background:#FBF6F0;color:#1E0F0C}.wait{padding:28px;text-align:center;color:#7A6A62}</style></head>
<body><div class="wait">Открываю дашборд…</div>
<script>
(function(){
  var TPL = ${tpl};
  var done = false, isMcpApp = false, nextId = 1;
  function post(msg){ try{ window.parent.postMessage(msg, '*'); }catch(e){} }
  function sizeLoop(){
    var last = 0;
    function send(){
      var h = Math.ceil(document.documentElement.scrollHeight);
      if (Math.abs(h - last) < 4) return; last = h;
      if (isMcpApp) post({jsonrpc:'2.0', method:'ui/notifications/size-changed', params:{height:h}});
      if (window.openai && window.openai.notifyIntrinsicHeight) try{ window.openai.notifyIntrinsicHeight(h); }catch(e){}
    }
    try{ new ResizeObserver(send).observe(document.documentElement); }catch(e){}
    setInterval(send, 1000); send();
  }
  function render(sc, meta){
    sc = sc || {}; meta = meta || {};
    var d = meta.dashboard || sc.dashboard; if (done || !d) return; done = true;
    sc = { dashboard: d, links: meta.links || sc.links };
    var inj = '<script>window.__LOLA_DATA__=' + JSON.stringify(sc.dashboard).replace(/</g,'\\\\u003c') + ';window.__LOLA_LINKS__=' + JSON.stringify(sc.links||{}).replace(/</g,'\\\\u003c') + ';<\\/script>';
    var html = TPL.replace('<head>', '<head>' + inj);
    document.open(); document.write(html); document.close();
    setTimeout(sizeLoop, 50);
  }
  // ChatGPT
  function fromOpenAI(){ try{ var w = window.openai; if (w && (w.toolOutput || w.toolResponseMetadata)) render(w.toolOutput, w.toolResponseMetadata); }catch(e){} }
  fromOpenAI();
  window.addEventListener('openai:set_globals', fromOpenAI);
  // MCP Apps (Claude и другие)
  window.addEventListener('message', function(ev){
    var m = ev.data; if (!m || m.jsonrpc !== '2.0') return;
    if (m.method === 'ui/notifications/tool-result' && m.params) { isMcpApp = true; render(m.params.structuredContent, m.params._meta); }
    else if (m.id === 1 && m.result) { isMcpApp = true; post({jsonrpc:'2.0', method:'ui/notifications/initialized', params:{}}); }
  });
  if (!(window.openai && (window.openai.toolOutput || window.openai.toolResponseMetadata))) {
    post({jsonrpc:'2.0', id: nextId++, method:'ui/initialize', params:{protocolVersion:'2025-11-21', appInfo:{name:'Лола Спринт', version:'1.0.0'}, appCapabilities:{}}});
  }
  setTimeout(function(){ if(!done){ document.querySelector('.wait').innerHTML = 'Дашборд не загрузился здесь — открой его по ссылке из ответа Лолы.'; } }, 8000);
})();
</script></body></html>`;
}
