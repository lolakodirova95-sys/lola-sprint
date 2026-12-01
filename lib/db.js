// Простое хранилище на файлах: один JSON для кодов/токенов, отдельный файл на дашборд каждого участника.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DIR = process.env.DATA_DIR || path.resolve('data');
const DASH = path.join(DIR, 'dashboards');
const FILE = path.join(DIR, 'db.json');
fs.mkdirSync(DASH, { recursive: true });

const empty = () => ({ codes: {}, clients: {}, authCodes: {}, tokens: {} });
let db = empty();
try { db = Object.assign(empty(), JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch { /* первый запуск */ }

let timer = null;
function writeNow() {
  timer = null;
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
}
export function save() { if (!timer) timer = setTimeout(writeNow, 200); }
export function flush() { if (timer) { clearTimeout(timer); writeNow(); } }
process.on('SIGTERM', () => { flush(); process.exit(0); });
process.on('SIGINT', () => { flush(); process.exit(0); });

export const rnd = (n = 32) => crypto.randomBytes(n).toString('base64url');
export const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');

// ---------- коды участников ----------
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // без 0/O/1/I
function block() { let s = ''; for (let i = 0; i < 4; i++) s += ALPH[crypto.randomInt(ALPH.length)]; return s; }
export function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

export function createCodes(n, label, prefix = 'LL') {
  const out = [];
  for (let i = 0; i < n; i++) {
    let code;
    do code = `${prefix}-${block()}-${block()}-${block()}-${block()}`; while (db.codes[normCode(code)]);
    db.codes[normCode(code)] = { code, label: label || '', created: Date.now(), blocked: false, viewToken: rnd(18), profile: '', dashUpdated: null, lastSeen: null };
    out.push(code);
  }
  save();
  return out;
}
export const getCode = c => db.codes[normCode(c)] || null;
export const allCodes = () => Object.values(db.codes).sort((a, b) => b.created - a.created);
export function setBlocked(c, v) { const x = getCode(c); if (x) { x.blocked = !!v; save(); } return x; }
export function touch(x) { x.lastSeen = Date.now(); save(); }
export function byViewToken(t) { return Object.values(db.codes).find(x => x.viewToken === t) || null; }

// ---------- профиль и дашборд ----------
export function setProfile(x, text) { x.profile = String(text || '').slice(0, 20000); x.profileUpdated = Date.now(); save(); }
const dashFile = x => path.join(DASH, normCode(x.code) + '.json');
export function getDashboard(x) { try { return JSON.parse(fs.readFileSync(dashFile(x), 'utf8')); } catch { return null; } }
export function setDashboard(x, data) {
  const tmp = dashFile(x) + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, dashFile(x));
  x.dashUpdated = Date.now(); save();
}

// ---------- OAuth ----------
export function addClient(meta) { const id = 'c_' + rnd(12); db.clients[id] = { ...meta, client_id: id, created: Date.now() }; save(); return db.clients[id]; }
export const getClient = id => db.clients[id] || null;

export function addAuthCode(rec) { const c = rnd(24); db.authCodes[c] = { ...rec, exp: Date.now() + 10 * 60e3 }; save(); return c; }
export function takeAuthCode(c) { const r = db.authCodes[c]; delete db.authCodes[c]; save(); return r && r.exp > Date.now() ? r : null; }

const DAY = 864e5;
export function issueTokens(code, clientId) {
  const access = rnd(32), refresh = rnd(32);
  db.tokens[sha(access)] = { code: normCode(code), client: clientId, kind: 'access', exp: Date.now() + 30 * DAY };
  db.tokens[sha(refresh)] = { code: normCode(code), client: clientId, kind: 'refresh', exp: Date.now() + 365 * DAY };
  save();
  return { access_token: access, token_type: 'Bearer', expires_in: 30 * 86400, refresh_token: refresh };
}
export function checkToken(t, kind = 'access') {
  const r = db.tokens[sha(t)];
  if (!r || r.kind !== kind || r.exp < Date.now()) return null;
  return r;
}
export function dropToken(t) { delete db.tokens[sha(t)]; save(); }

// уборка просроченного раз в час
setInterval(() => {
  const now = Date.now(); let n = 0;
  for (const [k, v] of Object.entries(db.tokens)) if (v.exp < now) { delete db.tokens[k]; n++; }
  for (const [k, v] of Object.entries(db.authCodes)) if (v.exp < now) { delete db.authCodes[k]; n++; }
  if (n) save();
}, 3600e3).unref();
