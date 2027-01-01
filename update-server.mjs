#!/usr/bin/env node
/*
 * 页边 · Margin — 零依赖本地服务与更新脚本（需要 Node 18+）
 *
 * 用法：
 *   node update-server.mjs              启动 http://127.0.0.1:4173 并开放 POST /api/refresh
 *   node update-server.mjs --update-only  只抓取一次并写入 live-cache.json 后退出
 *   node update-server.mjs --port 5000 --key YOUR_RSS2JSON_KEY
 * 也可以设置环境变量 PORT / RSS2JSON_KEY。
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CACHE_FILE = path.join(ROOT, 'live-cache.json');
const SYNC_FILE = process.env.MARGIN_SYNC_FILE || path.join(ROOT, '.sync-store.json');
const SYNC_ROOM_RE = /^[A-Za-z0-9_-]{6,80}$/;
const SYNC_MAX_BODY = 2 * 1024 * 1024;

const AEON_FEED = 'https://aeon.co/feed.rss';
const BC_INDEX = 'https://learnenglish.britishcouncil.org/free-resources/general/magazine-zone';
const BBC_FEED = 'https://podcasts.files.bbci.co.uk/p02pc9tn.rss';
const VOA_FEED = 'https://learningenglish.voanews.com/podcast/';
const RSS2JSON = 'https://api.rss2json.com/v1/api.json?rss_url=';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function parseArgs(argv) {
  const out = { updateOnly: false, port: Number(process.env.PORT) || 4173, key: process.env.RSS2JSON_KEY || '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--update-only') out.updateOnly = true;
    else if (a === '--port' && argv[i + 1]) out.port = Number(argv[++i]) || out.port;
    else if (a.startsWith('--port=')) out.port = Number(a.slice(7)) || out.port;
    else if (a === '--key' && argv[i + 1]) out.key = argv[++i];
    else if (a.startsWith('--key=')) out.key = a.slice(6);
  }
  return out;
}
const ARGS = parseArgs(process.argv.slice(2));

function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function hashStr(str) {
  let h = 5381;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h;
}

function normUrl(u) {
  return String(u || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
}

function decodeEntities(s) {
  return String(s == null ? '' : s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ''; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(parseInt(d, 10)); } catch { return ''; } })
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function cleanText(s) {
  let t = decodeEntities(s).replace(/<[^>]+>/g, ' ');
  t = decodeEntities(t).replace(/\s+/g, ' ').trim();
  return t;
}

function clipText(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s;
}

function isoDate(str) {
  if (!str) return '';
  const d = new Date(String(str).replace(' ', 'T'));
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  const m = String(str).match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : '';
}

async function fetchText(url, opts = {}, ms = 18000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, {
      ...opts,
      signal: ctrl.signal,
      headers: { 'User-Agent': UA, 'Accept': '*/*', ...(opts.headers || {}) }
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return text;
  } finally {
    clearTimeout(timer);
  }
}

function xmlTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? m[1] : '';
}

/* ---------- 来源 1：Aeon RSS（服务端直连，不受 CORS 限制） ---------- */
async function fetchAeon() {
  const xml = await fetchText(AEON_FEED, { headers: { Accept: 'application/rss+xml, application/xml, text/xml, */*' } });
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  const items = [];
  for (const block of blocks) {
    const title = cleanText(xmlTag(block, 'title'));
    let link = cleanText(xmlTag(block, 'link'));
    if (!link) {
      const guid = cleanText(xmlTag(block, 'guid'));
      if (/^https?:\/\//i.test(guid)) link = guid;
    }
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const desc = cleanText(xmlTag(block, 'description') || xmlTag(block, 'content:encoded'));
    const author = cleanText(xmlTag(block, 'dc:creator') || xmlTag(block, 'author'));
    const date = isoDate(cleanText(xmlTag(block, 'pubDate')));
    const kind = /\/videos\//i.test(link) ? 'video' : 'article';
    items.push({
      id: 'srv-' + hashStr(link + '|' + title),
      kind, source: 'Aeon', title, author,
      summary: clipText(desc, 220),
      url: link, date
    });
    if (items.length >= 24) break;
  }
  if (!items.length) throw new Error('RSS 里没有解析到条目');
  return items;
}

/* ---------- 来源 2：British Council Magazine Zone 栏目页 ---------- */
async function fetchBritishCouncil() {
  const html = await fetchText(BC_INDEX, { headers: { Accept: 'text/html,application/xhtml+xml' } });
  const found = new Map();
  const re = /<a[^>]+href="([^"]*?\/free-resources\/general\/magazine-zone\/([a-z0-9-]+))"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const href = m[1];
    const slug = m[2].toLowerCase();
    if (!slug || slug === 'magazine-zone') continue;
    if (/^(page|category|tag|level|search)(-|$)/.test(slug)) continue;
    const url = href.startsWith('http') ? href : 'https://learnenglish.britishcouncil.org' + (href.startsWith('/') ? '' : '/') + href;
    const cleanUrl = url.split('#')[0].split('?')[0];
    if (found.has(cleanUrl)) continue;
    let title = cleanText(m[3]);
    if (!title || title.length < 4) {
      title = slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    }
    found.set(cleanUrl, { title, url: cleanUrl });
    if (found.size >= 16) break;
  }
  if (!found.size) throw new Error('栏目页没有解析出文章链接（页面结构可能已变化）');
  const today = todayKey();
  return Array.from(found.values()).map((x) => ({
    id: 'srv-' + hashStr(x.url + '|' + x.title),
    kind: 'news',
    source: 'British Council',
    title: x.title,
    summary: 'British Council LearnEnglish Magazine Zone 的最新文章，点击去原站阅读全文与练习。',
    url: x.url,
    date: today
  }));
}

/* ---------- 来源 3/4：经 rss2json 转换 BBC / VOA 播客 ---------- */
async function fetchViaRss2Json(feedUrl, source, kind) {
  if (!feedUrl) throw new Error('未配置 Feed 地址');
  let api = RSS2JSON + encodeURIComponent(feedUrl);
  if (ARGS.key) api += '&api_key=' + encodeURIComponent(ARGS.key);
  const text = await fetchText(api, { headers: { Accept: 'application/json' } }, 20000);
  let json;
  try { json = JSON.parse(text); } catch { throw new Error('转换服务返回的不是 JSON'); }
  if (!json || json.status !== 'ok') {
    const msg = (json && json.message) || '转换服务返回异常';
    if (/429|short period|too many|api key/i.test(msg)) throw new Error('rss2json 免费额度限流，稍后再试或加 --key');
    throw new Error(msg);
  }
  const items = [];
  for (const it of json.items || []) {
    const link = it.link || it.guid || '';
    const title = cleanText(it.title);
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const audio = (it.enclosure && (it.enclosure.link || it.enclosure.url)) || '';
    items.push({
      id: 'srv-' + hashStr(link + '|' + title),
      kind, source, title,
      author: it.author || '',
      summary: clipText(cleanText(it.description || it.content || ''), 220),
      url: link,
      date: isoDate(it.pubDate),
      audio
    });
    if (items.length >= 20) break;
  }
  if (!items.length) throw new Error('返回了 0 条内容');
  return items;
}

function readExistingCache() {
  try {
    const j = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    return j && Array.isArray(j.items) ? j : null;
  } catch {
    return null;
  }
}

function dedupe(items) {
  const seen = new Set();
  const out = [];
  for (const it of items) {
    if (!it || !it.url) continue;
    const k = normUrl(it.url);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(it);
  }
  out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  return out;
}

async function refreshAll() {
  const status = [];
  const tasks = [
    { label: 'Aeon RSS', run: fetchAeon },
    { label: 'British Council 栏目页', run: fetchBritishCouncil },
    { label: 'BBC 6 Minute English', run: () => fetchViaRss2Json(BBC_FEED, 'BBC Learning English', 'listening') },
    { label: 'VOA Learning English', run: () => fetchViaRss2Json(VOA_FEED, 'VOA Learning English', 'listening') }
  ];
  const newItems = [];
  await Promise.all(tasks.map(async (t) => {
    try {
      const items = await t.run();
      newItems.push(...items);
      status.push({ source: t.label, ok: true, count: items.length, message: `已更新 ${items.length} 条` });
    } catch (err) {
      let msg = String((err && err.message) || err || '未知错误');
      if (err && err.name === 'AbortError') msg = '请求超时';
      else if (/fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT/i.test(msg)) msg = '当前网络无法连接到该来源';
      status.push({ source: t.label, ok: false, count: 0, message: msg });
    }
  }));
  const prev = readExistingCache();
  const items = dedupe([...newItems, ...((prev && prev.items) || [])]);
  const out = { updatedAt: new Date().toISOString(), status, items };
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(out, null, 2), 'utf8');
  } catch (err) {
    console.error('写入 live-cache.json 失败：', err.message);
  }
  for (const s of status) {
    console.log(`${s.ok ? '✓' : '✗'} ${s.source}：${s.ok ? `更新 ${s.count} 条` : s.message}`);
  }
  return out;
}

let inflight = null;
function runRefresh() {
  if (!inflight) {
    inflight = refreshAll().finally(() => { inflight = null; });
  }
  return inflight;
}

/* ---------- 学习记录同步（POST /api/sync，逐条时间戳 LWW 合并，落盘到 .sync-store.json） ---------- */
function loadSyncStore() {
  try {
    const j = JSON.parse(fs.readFileSync(SYNC_FILE, 'utf8'));
    if (j && j.rooms && typeof j.rooms === 'object' && !Array.isArray(j.rooms)) return j;
  } catch { /* 首次运行或文件损坏 */ }
  return { rooms: {} };
}

function saveSyncStore(store) {
  try {
    const tmp = SYNC_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store), 'utf8');
    fs.renameSync(tmp, SYNC_FILE);
  } catch (err) {
    console.error('写入同步数据失败：', err.message);
  }
}

function sanitizeSyncRecords(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const rk of Object.keys(raw)) {
    if (Object.keys(out).length > 5000) break;
    if (rk === 'font') { /* ok */ } else if (!/^[vdrl]:/.test(rk) || rk.length > 240) continue;
    const r = raw[rk];
    if (!r || typeof r !== 'object') continue;
    let t = Number(r.t);
    if (!Number.isFinite(t) || t < 0) t = 0;
    const v = r.v === undefined ? null : r.v;
    out[rk] = { t, d: String(r.d || '').slice(0, 80), v };
  }
  return out;
}

function mergeSyncRecords(cur, inc) {
  const out = { ...cur };
  for (const rk of Object.keys(inc)) {
    const a = out[rk], b = inc[rk];
    if (!a) { out[rk] = b; continue; }
    const bt = Number(b.t) || 0, at = Number(a.t) || 0;
    const bd = String(b.d || ''), ad = String(a.d || '');
    if (bt > at || (bt === at && bd > ad)) out[rk] = b;
  }
  return out;
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0, done = false;
    const chunks = [];
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        done = true;
        const err = new Error('body too large');
        err.code = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks).toString('utf8')); } });
    req.on('error', (err) => { if (!done) { done = true; reject(err); } });
  });
}

async function handleSync(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    });
    res.end();
    return;
  }
  if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: '请使用 POST /api/sync' }); return; }
  let bodyText;
  try {
    bodyText = await readBody(req, SYNC_MAX_BODY);
  } catch (err) {
    if (err && err.code === 413) sendJson(res, 413, { ok: false, error: '同步数据太大' });
    else sendJson(res, 400, { ok: false, error: '读取请求失败' });
    return;
  }
  let body;
  try { body = JSON.parse(bodyText || '{}'); }
  catch { sendJson(res, 400, { ok: false, error: '请求不是合法 JSON' }); return; }
  const room = String((body && body.room) || '').trim();
  if (!SYNC_ROOM_RE.test(room)) { sendJson(res, 400, { ok: false, error: '同步口令格式不正确' }); return; }
  const incoming = sanitizeSyncRecords(body && body.records);
  const store = loadSyncStore();
  const prev = (store.rooms[room] && store.rooms[room].records) || {};
  const merged = mergeSyncRecords(prev, incoming);
  const changed = JSON.stringify(merged) !== JSON.stringify(prev);
  const now = new Date().toISOString();
  store.rooms[room] = { records: merged, updatedAt: changed ? now : ((store.rooms[room] && store.rooms[room].updatedAt) || now) };
  if (changed || !store.rooms[room].updatedAt) saveSyncStore(store);
  sendJson(res, 200, { ok: true, room, records: merged, updatedAt: store.rooms[room].updatedAt, serverTime: Date.now() });
}

/* ---------- 静态文件服务 ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(body);
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { rel = '/'; }
  if (rel === '/' || rel === '') rel = '/index.html';
  if (/(^|\/)\./.test(rel)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  const filePath = path.resolve(ROOT, '.' + rel);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== ROOT) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const headers = {
      'Content-Type': type,
      'Cache-Control': ext === '.html' || ext === '.json' ? 'no-cache' : 'no-cache'
    };
    if (req.method === 'HEAD') { res.writeHead(200, headers); res.end(); return; }
    res.writeHead(200, headers);
    fs.createReadStream(filePath).on('error', () => { try { res.end(); } catch { /* ignore */ } }).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  let pathname = '/';
  try {
    const u = new URL(req.url, 'http://localhost');
    pathname = u.pathname;
  } catch {
    pathname = '/';
  }
  if (pathname === '/api/refresh') {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
      res.end();
      return;
    }
    if (req.method !== 'POST') { sendJson(res, 405, { error: '请使用 POST /api/refresh' }); return; }
    runRefresh().then((out) => {
      sendJson(res, 200, out);
    }).catch((err) => {
      sendJson(res, 500, { error: String((err && err.message) || err), status: [], items: [], updatedAt: new Date().toISOString() });
    });
    return;
  }
  if (pathname === '/api/sync') {
    handleSync(req, res).catch((err) => {
      sendJson(res, 500, { ok: false, error: '同步服务出错：' + String((err && err.message) || err) });
    });
    return;
  }
  if (pathname.startsWith('/api/')) { sendJson(res, 404, { error: '未知接口' }); return; }
  serveStatic(req, res, pathname);
});

async function main() {
  if (ARGS.updateOnly) {
    console.log('开始抓取更新（仅更新 live-cache.json）…');
    const out = await runRefresh();
    console.log(`完成：${out.items.length} 条在缓存中，updatedAt=${out.updatedAt}`);
    process.exit(0);
  }
  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.error(`端口 ${ARGS.port} 已被占用。换一个：node update-server.mjs --port 5000`);
    } else {
      console.error('服务启动失败：', err.message);
    }
    process.exit(1);
  });
  const host = process.env.HOST || '127.0.0.1';
  server.listen(ARGS.port, host, () => {
    console.log(`页边 · Margin 已启动：http://127.0.0.1:${ARGS.port}`);
    console.log('点页面上的“检查更新”会调用 POST /api/refresh；也可运行 node update-server.mjs --update-only 定时刷新。');
    console.log(`多设备同步：POST /api/sync（数据保存在 ${SYNC_FILE}）。`);
    if (host === '0.0.0.0' || host === '::') {
      const nets = os.networkInterfaces();
      for (const list of Object.values(nets)) {
        for (const ni of list || []) {
          if (ni && ni.family === 'IPv4' && !ni.internal) {
            console.log(`局域网地址：http://${ni.address}:${ARGS.port}/ （手机连同一 Wi-Fi 可打开）`);
          }
        }
      }
    }
    console.log('按 Ctrl+C 停止。');
  });
}

main().catch((err) => {
  console.error('运行出错：', err);
  process.exit(1);
});
