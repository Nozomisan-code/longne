"use strict";
/*
 * Pixel Nature server. No npm packages needed: plain Node.js 18+.
 *  - serves ./public (the game page)
 *  - relays player state over WebSocket at /ws?room=NAME
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, "public");
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_ROOMS = 200, MAX_PER_ROOM = 40, MAX_FRAME = 4096, MAX_MSGS_PER_SEC = 60;
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg"
};

const server = http.createServer((req, res) => {
  let u;
  try { u = new URL(req.url, "http://x"); } catch (e) { res.writeHead(400); return res.end(); }
  if (u.pathname === "/api/auth" && req.method === "POST") {
    let body = "";
    req.on("data", c => { body += c; if (body.length > 2048) req.destroy(); });
    req.on("end", () => {
      let m = null; try { m = JSON.parse(body); } catch (e) { /* ignore */ }
      const r = m && (m.mode === "login" || m.mode === "register") ? authenticate(m.mode, m.user, m.pass, clientIp(req)) : m && m.mode === "change" ? changePassword(m.user, m.pass, m.newPass, clientIp(req)) : {err: "invalid"};
      res.writeHead(200, {"Content-Type": "application/json", "Cache-Control": "no-store"});
      res.end(JSON.stringify(r));
    });
    return;
  }
  if (u.pathname === "/healthz") { res.writeHead(200, {"Content-Type": "text/plain"}); return res.end("ok"); }
  let p;
  try { p = decodeURIComponent(u.pathname === "/" ? "/index.html" : u.pathname); } catch (e) { res.writeHead(400); return res.end(); }
  const f = path.normalize(path.join(PUB, p));
  if (f !== PUB && !f.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(f, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, {"Content-Type": "text/plain"}); return res.end("Not found"); }
    const type = MIME[path.extname(f)] || "application/octet-stream";
    const base = {"Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": path.extname(f) === ".mp3" ? "public, max-age=86400" : "no-cache"};
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (range && (range[1] !== "" || range[2] !== "")) {
      let start = range[1] === "" ? Math.max(0, st.size - Number(range[2])) : Number(range[1]);
      let end = range[1] === "" || range[2] === "" ? st.size - 1 : Math.min(Number(range[2]), st.size - 1);
      if (start > end || start >= st.size) { res.writeHead(416, {"Content-Range": "bytes */" + st.size}); return res.end(); }
      res.writeHead(206, Object.assign(base, {"Content-Range": "bytes " + start + "-" + end + "/" + st.size, "Content-Length": end - start + 1}));
      fs.createReadStream(f, {start, end}).on("error", () => res.destroy()).pipe(res);
      return;
    }
    res.writeHead(200, Object.assign(base, {"Content-Length": st.size}));
    fs.createReadStream(f).on("error", () => res.destroy()).pipe(res);
  });
});

/* ---------- accounts & saved profiles ----------
 * Every player registers an account (username + password) and logs in with it.
 *   data/players/<username>/account.json   -> username, password hash (scrypt + random salt)
 *   data/players/<username>/profile.json   -> character name, outfit, money, backpack, fish log ...
 * Nothing depends on IP address, Wi-Fi or browser any more: the same username + password always opens
 * the same folder, from any device. Changes are written a moment after they happen and when the server stops.
 * A folder copied into data/players while the server is running is picked up at the next login.
 */
const DATA_DIR = path.join(__dirname, "data", "players");
const MAX_ACCOUNTS = 5000;
const profiles = new Map();                             // key -> {data, dirty, timer}
const sessions = new Map();                             // token -> {key, user, exp}
const online = new Map();                               // key -> client
const fails = new Map();                                // ip -> {n, until}
const TRUST_PROXY = process.env.TRUST_PROXY === "1";    // set to 1 behind Render/Railway/Cloudflare so the real IP is used
try { fs.mkdirSync(DATA_DIR, {recursive: true}); } catch (e) { console.error("Cannot create data folder:", e.message); }

function clientIp(req) {
  let ip = req.socket.remoteAddress || "unknown";
  if (TRUST_PROXY) {
    const xf = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (xf) ip = xf;
  }
  return ip.replace(/^::ffff:/, "");
}
const USER_RE = /^[^\u0000-\u001f\u007f]{1,30}$/u;   // any characters, 1-30 long
function userKey(user) {   // folder name: always unique per name (case-insensitive); safe names stay readable, others get a short hash
  const low = user.normalize("NFC").toLowerCase();
  if (/^[a-z0-9_][a-z0-9_.\-]*$/.test(low)) return low;
  const plain = low.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9_\-]/g, "_").replace(/^_+|_+$/g, "").slice(0, 20) || "user";
  return plain + "-" + crypto.createHash("sha1").update(low).digest("hex").slice(0, 8);
}
const accDir = key => path.join(DATA_DIR, key);
function readAccount(key) { try { return JSON.parse(fs.readFileSync(path.join(accDir(key), "account.json"), "utf8")); } catch (e) { return null; } }
const sameName = (a, b) => a.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase() === b.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
/* The account is found by the user name stored in account.json, so a folder keeps working even if it was
 * created by an older version (different folder naming), renamed, or copied in from another install. */
function resolveKey(user) {
  const k = userKey(user);
  if (readAccount(k)) return k;
  let names = [];
  try { names = fs.readdirSync(DATA_DIR); } catch (e) { /* ignore */ }
  for (const d of names) { const a = readAccount(d); if (a && typeof a.username === "string" && sameName(a.username, user)) return d; }
  return null;
}
function hashPass(pass, salt) { return crypto.scryptSync(pass, salt, 32).toString("hex"); }
function accountCount() { try { return fs.readdirSync(DATA_DIR).length; } catch (e) { return 0; } }
function tooMany(ip) { const f = fails.get(ip); return !!(f && f.n >= 8 && f.until > Date.now()); }
function noteFail(ip) {
  const f = fails.get(ip);
  if (!f || f.until < Date.now()) fails.set(ip, {n: 1, until: Date.now() + 5 * 60000}); else f.n++;
}
function newSession(key, user) {
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(token, {key, user, exp: Date.now() + 7 * 86400000});
  return token;
}
setInterval(() => { const n = Date.now(); sessions.forEach((v, k) => { if (v.exp < n) sessions.delete(k); }); fails.forEach((v, k) => { if (v.until < n) fails.delete(k); }); }, 60000).unref();

/* returns {ok, token, user} or {err} */
function authenticate(mode, user, pass, ip) {
  if (typeof user !== "string" || typeof pass !== "string") return {err: "invalid"};
  user = user.normalize("NFC").trim().replace(/\s+/g, " ");
  if (tooMany(ip)) return {err: "toomany"};
  if (!USER_RE.test(user) || pass.length < 1 || pass.length > 64) return {err: mode === "login" ? "bad" : "invalid"};
  const found = resolveKey(user);
  const key = found || userKey(user);
  const acc = found ? readAccount(found) : null;
  if (mode === "register") {
    if (found || fs.existsSync(accDir(key))) return {err: "exists"};
    if (accountCount() >= MAX_ACCOUNTS) return {err: "full"};
    const salt = crypto.randomBytes(16).toString("hex");
    try {
      fs.mkdirSync(accDir(key), {recursive: true});
      fs.writeFileSync(path.join(accDir(key), "account.json"), JSON.stringify({username: user, salt, hash: hashPass(pass, salt), createdAt: Date.now()}, null, 2));
    } catch (e) { console.error("Cannot create account", e.message); return {err: "server"}; }
    return {ok: true, token: newSession(key, user), user, isNew: true};
  }
  if (!acc || typeof acc.salt !== "string" || typeof acc.hash !== "string") { noteFail(ip); return {err: "bad"}; }
  const a = Buffer.from(hashPass(pass, acc.salt), "hex"), b = Buffer.from(acc.hash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) { noteFail(ip); return {err: "bad"}; }
  return {ok: true, token: newSession(key, acc.username || user), user: acc.username || user};
}
/* password helpers: a player changes it with the old one; an admin can set a temporary one (no old password needed) */
function setPassword(key, pass) {
  const acc = readAccount(key); if (!acc) return false;
  const salt = crypto.randomBytes(16).toString("hex");
  acc.salt = salt; acc.hash = hashPass(pass, salt);
  try { fs.writeFileSync(path.join(accDir(key), "account.json"), JSON.stringify(acc, null, 2)); } catch (e) { return false; }
  return true;
}
function kickAccount(key, exceptToken) {
  sessions.forEach((v, k) => { if (v.key === key && k !== exceptToken) sessions.delete(k); });
}
function changePassword(user, pass, newPass, ip) {
  if (typeof user !== "string" || typeof pass !== "string" || typeof newPass !== "string") return {err: "invalid"};
  if (newPass.length < 1 || newPass.length > 64) return {err: "invalid"};
  const r = authenticate("login", user, pass, ip);
  if (!r.ok) return r;
  const key = resolveKey(r.user);
  if (!key || !setPassword(key, newPass)) return {err: "server"};
  kickAccount(key, r.token);
  return {ok: true, token: r.token};
}
function cleanProfile(p, base) {
  const out = Object.assign({}, base);
  if (!p || typeof p !== "object") return out;
  if (typeof p.name === "string") out.name = p.name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 14);
  if (p.look === null || (Number.isInteger(p.look) && p.look >= 0 && p.look <= 3)) out.look = p.look;
  if (Number.isFinite(p.apples)) out.apples = Math.max(0, Math.min(9, Math.floor(p.apples)));
  if (Number.isFinite(p.coins)) out.coins = Math.max(0, Math.min(1e9, Math.floor(p.coins)));
  if (p.dex && typeof p.dex === "object" && !Array.isArray(p.dex)) {
    const dex = {};
    for (let i = 0; i < 64; i++) {
      const d = p.dex[i];
      if (d && Number.isFinite(d.n) && d.n > 0) dex[i] = {n: Math.min(1e6, Math.floor(d.n)), best: Math.max(0, Math.min(10000, Number(d.best) || 0))};
    }
    out.dex = dex;
  }
  if (Number.isFinite(p.money)) out.money = Math.max(0, Math.min(1e9, Math.floor(p.money)));
  if (Array.isArray(p.bag)) {
    out.bag = p.bag.filter(b => b && Number.isInteger(b.s) && b.s >= 0 && b.s < 20 && Number.isFinite(b.w))
      .slice(0, 100).map(b => ({s: b.s, w: Math.max(0, Math.min(1000, Math.round(b.w * 10) / 10))}));
  }
  const cnt = (o, k, mx) => (o && typeof o === "object" && Number.isFinite(o[k]) ? Math.max(0, Math.min(mx, Math.floor(o[k]))) : 0);
  if (p.items && typeof p.items === "object") out.items = {luck: cnt(p.items, "luck", 999), slow: cnt(p.items, "slow", 999)};
  if (p.buffs && typeof p.buffs === "object") {
    const ts = v => (Number.isFinite(v) && v > 0 && v < 4e12 ? Math.floor(v) : 0);
    out.buffs = {luck: ts(p.buffs.luck), slow: ts(p.buffs.slow)};
  }
  if (p.shop && typeof p.shop === "object" && Number.isFinite(p.shop.e)) {
    out.shop = {e: Math.max(0, Math.floor(p.shop.e)), b: {luck: cnt(p.shop.b, "luck", 99), slow: cnt(p.shop.b, "slow", 99)}};
  }
  if (p.rods && typeof p.rods === "object") out.rods = {plastic: p.rods.plastic ? 1 : 0, basic: p.rods.basic ? 1 : 0};
  if (p.inst && typeof p.inst === "object") out.inst = {harmonica: p.inst.harmonica ? 1 : 0, khaen: p.inst.khaen ? 1 : 0};
  if (p.rod === null || p.rod === "plastic" || p.rod === "basic") out.rod = p.rod;
  if (Array.isArray(p.wo)) out.wo = p.wo.filter((i, k, a) => Number.isInteger(i) && i >= 0 && i < 6 && a.indexOf(i) === k);
  if (Array.isArray(p.wl)) out.wl = Array.from({length: 4}, (_, i) => (Number.isInteger(p.wl[i]) && p.wl[i] >= -1 && p.wl[i] < 6 ? p.wl[i] : -1));
  if (Array.isArray(p.sd)) out.sd = Array.from({length: 8}, (_, i) => (Number.isFinite(p.sd[i]) ? Math.max(0, Math.min(999, Math.floor(p.sd[i]))) : 0));
  if (Array.isArray(p.cr)) out.cr = p.cr.filter(c => Array.isArray(c) && Number.isInteger(c[0]) && c[0] >= 0 && c[0] < 8 && Number.isFinite(c[1])).slice(0, 300).map(c => [c[0], Math.max(0.01, Math.min(500, Math.round(c[1] * 100) / 100))]);
  if (Array.isArray(p.pl)) out.pl = Array.from({length: 12}, (_, i) => { const q = p.pl[i]; return Array.isArray(q) && Number.isInteger(q[0]) && q[0] >= 0 && q[0] < 8 && Number.isFinite(q[1]) && q[1] > 0 && q[1] < 4e12 ? [q[0], Math.floor(q[1]), Number.isFinite(q[2]) ? Math.max(0, Math.min(1e6, Math.floor(q[2]))) : 0] : 0; });
  if (p.sb && typeof p.sb === "object" && Number.isFinite(p.sb.e) && Array.isArray(p.sb.b)) out.sb = {e: Math.max(0, Math.floor(p.sb.e)), b: Array.from({length: 8}, (_, i) => (Number.isFinite(p.sb.b[i]) ? Math.max(0, Math.min(99, Math.floor(p.sb.b[i]))) : 0))};
  if (typeof p.of === "string" && /^[0-9.]{1,40}$/.test(p.of)) out.of = p.of;
  if (Array.isArray(p.pets)) out.pets = p.pets.filter(a => Array.isArray(a) && Number.isInteger(a[0]) && a[0] >= 0 && Number.isInteger(a[1]) && a[1] >= 0 && a[1] < 12).slice(0, 60).map(a => { const nm = typeof a[2] === "string" ? a[2].replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 12) : ""; return nm ? [a[0], a[1], nm] : [a[0], a[1]]; });
  if (Array.isArray(p.eb)) out.eb = Array.from({length: 4}, (_, i) => (Number.isFinite(p.eb[i]) ? Math.max(0, Math.min(99, Math.floor(p.eb[i]))) : 0));
  if (Array.isArray(p.inc)) out.inc = Array.from({length: 3}, (_, i) => { const q = p.inc[i]; return Array.isArray(q) && Number.isInteger(q[0]) && q[0] >= 0 && q[0] < 4 && Number.isFinite(q[1]) && q[1] > 0 && q[1] < 4e12 ? [q[0], Math.floor(q[1])] : 0; });
  if (Number.isFinite(p.ps)) out.ps = Math.max(1, Math.min(1e9, Math.floor(p.ps)));
  if (p.hold === null) out.hold = null;
  else if (Number.isInteger(p.hold) && p.hold >= 0 && p.hold <= 127) out.hold = p.hold;
  if (p.xm && typeof p.xm === 'object') {
    const gf = Array.isArray(p.xm.gf) ? p.xm.gf.filter(x => typeof x === 'string' && /^[0-9]{1,2}:[0-9]{1,4}(,[0-9]{1,2}:[0-9]{1,4})?$/.test(x)).slice(0, 30) : [];
    out.xm = {cd: cnt(p.xm, 'cd', 99), ch: cnt(p.xm, 'ch', 99), gb: cnt(p.xm, 'gb', 99), gl: p.xm.gl ? 1 : 0, sl: cnt(p.xm, 'sl', 9), sb: cnt(p.xm, 'sb', 20), gf};
  }
  if (p.mx && typeof p.mx === 'object') out.mx = {g: cnt(p.mx, 'g', 99), gu: cnt(p.mx, 'gu', 4), l: cnt(p.mx, 'l', 99), c: cnt(p.mx, 'c', 99), f: cnt(p.mx, 'f', 99), fu: cnt(p.mx, 'fu', 3), nd: (Array.isArray(p.mx.nd) ? p.mx.nd : []).slice(0, 8).filter(a => Array.isArray(a) && a.length === 4 && a.every(Number.isFinite)).map(a => [Math.max(0, Math.min(5, Math.floor(a[0]))), Math.max(0, Math.min(5, Math.floor(a[1]))), Math.max(0, Math.min(4e12, Math.floor(a[2]))), Math.max(0, Math.min(7, Math.floor(a[3])))])};
  if (Array.isArray(p.fl)) out.fl = Array.from({length: 7}, (_, i) => (Number.isFinite(p.fl[i]) ? Math.max(0, Math.min(99, Math.floor(p.fl[i]))) : 0));
  return out;
}
/* admin gifts: validated here, applied by the receiving player's page (offline players get them at their next login) */
const GIFT_ITEMS = new Set(["luck", "slow", "harm", "khaen", "apple", "rod_plastic", "rod_basic", "x50", "x51", "x52", "x54", "x55", "x56", "m60", "m61", "m62"]);
function validGift(g) {
  if (!g || typeof g !== "object") return false;
  const n = Number(g.n);
  if (!(Number.isInteger(n) && n >= 1 && n <= 99) && g.k !== "take") return false;
  if (g.k === "take") return Number.isInteger(g.n) && g.n >= 1 && g.n <= 1e9;
  if (g.k === "item") return typeof g.h === "string" && (GIFT_ITEMS.has(g.h) || /^fl[0-6]$/.test(g.h) || /^fish\d{1,3}$/.test(g.h));
  if (g.k === "pet") return Number.isInteger(g.sp) && g.sp >= 0 && g.sp <= 11;
  if (g.k === "egg") return Number.isInteger(g.t) && g.t >= 0 && g.t <= 3;
  return false;
}
function loadProfile(id) {
  let e = profiles.get(id);
  if (e) return e;
  const base = {name: "", look: null, apples: 0, coins: 0, dex: {}, money: 0, bag: [], items: {luck: 0, slow: 0}, buffs: {luck: 0, slow: 0}, shop: {e: 0, b: {luck: 0, slow: 0}}, hold: null, of: null, rods: {plastic: 0, basic: 0}, rod: null, inst: {harmonica: 0, khaen: 0}, pets: [], eb: [0, 0, 0], inc: [0, 0, 0], ps: 1, fl: [0, 0, 0, 0, 0, 0, 0], playMs: 0};
  let data = null, isNew = true;
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(accDir(id), "profile.json"), "utf8"));
    data = Object.assign({id, createdAt: raw.createdAt || Date.now(), lastSeen: Date.now()}, cleanProfile(raw, base));
    data.playMs = Math.max(0, Math.min(1e12, Number(raw.playMs) || 0));
    data.gifts = Array.isArray(raw.gifts) ? raw.gifts.filter(validGift).slice(0, 200) : [];
    isNew = false;
  } catch (err) { /* no file yet */ }
  if (!data) data = Object.assign({id, createdAt: Date.now(), lastSeen: Date.now()}, base);
  e = {data, dirty: isNew, timer: null, isNew};
  profiles.set(id, e);
  if (isNew) scheduleWrite(id);
  return e;
}
function writeProfile(id) {
  const e = profiles.get(id);
  if (!e || !e.dirty) return;
  e.dirty = false;
  if (e.timer) { clearTimeout(e.timer); e.timer = null; }
  try {
    const dir = accDir(id);
    fs.mkdirSync(dir, {recursive: true});
    const tmp = path.join(dir, "profile.json.tmp");
    e.data.lastSeen = Date.now();
    fs.writeFileSync(tmp, JSON.stringify(e.data, null, 2));
    fs.renameSync(tmp, path.join(dir, "profile.json"));
  } catch (err) { console.error("Could not save profile", id, err.message); e.dirty = true; }
}
function scheduleWrite(id) {
  const e = profiles.get(id);
  if (!e) return;
  e.dirty = true;
  if (!e.timer) e.timer = setTimeout(() => { e.timer = null; writeProfile(id); }, 800);
}
function flushAll() { profiles.forEach((e, id) => { if (e.dirty) writeProfile(id); }); }
["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"].forEach(sig => { try { process.on(sig, () => { flushAll(); process.exit(0); }); } catch (e) { /* not on this OS */ } });
process.on("exit", flushAll);
setInterval(flushAll, 15000).unref();

/* ---------- admin accounts ----------
 * Admins are listed in data/admins.json (account names or folder names); "long_nhon-9ef0898d" is always an admin.
 * Admins can create money for any account and teleport anywhere (the teleport happens in the game page). */
const ADMIN_DEFAULT = ["long_nhon-9ef0898d"];
function isAdmin(key, user) {
  const set = new Set(ADMIN_DEFAULT.map(x => x.toLowerCase()));
  try {
    const list = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "..", "admins.json"), "utf8"));
    if (Array.isArray(list)) list.forEach(n => { if (typeof n === "string" && n.trim()) { set.add(n.trim().toLowerCase()); set.add(userKey(n.normalize("NFC").trim().replace(/\s+/g, " "))); } });
  } catch (e) { /* no file */ }
  if (set.has(key.toLowerCase())) return true;
  return !!user && [...set].some(n => sameName(n, user));
}
/* ---------- Christmas event (switched on/off by an admin; everybody in every room sees it) ---------- */
const xmas = {on: false, t0: 0};
function xmasMsg() { return {t: "xmas", on: xmas.on, t0: xmas.t0, now: Date.now()}; }
function xmasBroadcast() { const msg = xmasMsg(); rooms.forEach(room => room.forEach(c => sendJson(c, msg))); }
function adminCommand(client, m) {
  if (!client.admin) return;
  if (m.act === "xmas") {
    const on = m.on === true || m.on === 1;
    if (on !== xmas.on) { xmas.on = on; xmas.t0 = Date.now(); xmasBroadcast(); }
    sendJson(client, {t: "admin", act: "xmas", on: xmas.on, t0: xmas.t0});
    return;
  }
  if (m.act === "accounts") {
    let list = [];
    try {
      list = fs.readdirSync(DATA_DIR).slice(0, 500).map(k => { const a = readAccount(k); return a && typeof a.username === "string" ? a.username : null; }).filter(Boolean);
    } catch (e) { /* ignore */ }
    sendJson(client, {t: "admin", act: "accounts", list});
  } else if (m.act === "give") {
    const amount = Math.floor(Number(m.amount));
    if (!(amount >= 1 && amount <= 1e9) || typeof m.to !== "string") return;
    const name = m.to.normalize("NFC").trim().replace(/\s+/g, " ");
    const key = USER_RE.test(name) ? resolveKey(name) : null;
    const acc = key ? readAccount(key) : null;
    if (!acc) { sendJson(client, {t: "admin", act: "given", ok: false}); return; }
    const target = online.get(key);
    if (target && target.alive) sendJson(target, {t: "grant", amount});       // the player's page adds it and saves
    else { const e = loadProfile(key); e.data.money = Math.min(1e9, (e.data.money || 0) + amount); e.dirty = true; writeProfile(key); profiles.delete(key); }
    sendJson(client, {t: "admin", act: "given", ok: true, to: acc.username || name, amount});
  } else if (m.act === "resetpw") {
    const name = typeof m.to === "string" ? m.to.normalize("NFC").trim().replace(/\s+/g, " ") : "";
    const pw = typeof m.pass === "string" ? m.pass : "";
    const key = USER_RE.test(name) ? resolveKey(name) : null;
    const acc = key ? readAccount(key) : null;
    if (!acc) { sendJson(client, {t: "admin", act: "pwreset", ok: false, why: "noacc"}); return; }
    if (pw.length < 1 || pw.length > 64) { sendJson(client, {t: "admin", act: "pwreset", ok: false, why: "bad"}); return; }
    const ok = setPassword(key, pw);
    if (ok) { kickAccount(key); const t = online.get(key); if (t && t.alive) { sendJson(t, {t: "needauth"}); setTimeout(() => closeWith(t, 1000), 200); } }
    sendJson(client, {t: "admin", act: "pwreset", ok, to: acc.username || name});
  } else if (m.act === "gift") {
    const g = m.g;
    if (!validGift(g) || typeof m.to !== "string") return;
    const name = m.to.normalize("NFC").trim().replace(/\s+/g, " ");
    const key = USER_RE.test(name) ? resolveKey(name) : null;
    const acc = key ? readAccount(key) : null;
    if (!acc) { sendJson(client, {t: "admin", act: "gifted", ok: false}); return; }
    const gift = g.k === "take" ? {k: "take", n: g.n} : g.k === "item" ? {k: "item", h: g.h, n: g.n} : g.k === "pet" ? {k: "pet", sp: g.sp, n: g.n} : {k: "egg", t: g.t, n: g.n};
    const target = online.get(key);
    if (target && target.alive) sendJson(target, {t: "gift", g: [gift]});
    else {
      const e = loadProfile(key);
      if (gift.k === "take") e.data.money = Math.max(0, (e.data.money || 0) - gift.n);
      else { e.data.gifts = (e.data.gifts || []).concat([gift]).slice(0, 200); }
      e.dirty = true; writeProfile(key); profiles.delete(key);
    }
    sendJson(client, {t: "admin", act: "gifted", ok: true, to: acc.username || name, g: gift});
  }
}

/* ---------- rooms ---------- */
const rooms = new Map();   // name -> Map(id -> client)
let nextId = 1;

function sendFrame(client, op, data) {
  if (!client.alive || client.socket.destroyed) return;
  const body = Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8");
  let head;
  if (body.length < 126) head = Buffer.from([0x80 | op, body.length]);
  else if (body.length < 65536) head = Buffer.from([0x80 | op, 126, body.length >> 8, body.length & 255]);
  else return;
  try { client.socket.write(Buffer.concat([head, body])); } catch (e) { /* ignore */ }
}
function sendJson(client, obj) { sendFrame(client, 1, JSON.stringify(obj)); }

function sanitize(patch, presence) {
  const num = v => typeof v === "number" && Number.isFinite(v);
  const str = (v, n) => typeof v === "string" && v.length <= n;
  for (const k of Object.keys(patch)) {
    const v = patch[k];
    if (v === null) { delete presence[k]; continue; }
    switch (k) {
      case "slot": if (Number.isInteger(v) && v >= 0 && v <= 7) presence.slot = v; break;
      case "x": case "y": if (num(v)) presence[k] = Math.max(0, Math.min(600, v)); break;
      case "dir": if (Number.isInteger(v) && v >= 0 && v <= 3) presence.dir = v; break;
      case "mv": if (typeof v === "boolean") presence.mv = v; break;
      case "pose": if (Number.isInteger(v) && v >= 0 && v <= 4) presence.pose = v; break;
      case "name": if (typeof v === "string") presence.name = v.slice(0, 60); break;
      case "joined": if (num(v)) presence.joined = v; break;
      case "sc": if (v === "lobby" || v === "fish" || v === "yard" || v === "inside" || v === "plaza" || v === "farm" || v === "sakura" || v === "weapon" || v === "wshop" || v === "arena" || v === "petshop" || v === "farm2" || v === "flower" || v === "mart" || v === "martin") presence.sc = v; break;
      case "lk": if (Number.isInteger(v) && v >= 0 && v <= 3) presence.lk = v; break;
      case "on": if (str(v, 40)) presence.on = v; break;
      case "hf": if (Number.isInteger(v) && v >= 0 && v <= 127) presence.hf = v; break;
      case "of": if (typeof v === "string" && /^[0-9.]{1,40}$/.test(v)) presence.of = v; break;
      case "mu": if (Number.isInteger(v) && v >= 0 && v <= 15) presence.mu = v; break;
      case "mp": if (num(v)) presence.mp = Math.max(0, Math.min(36000, v)); break;
      case "mt": if (num(v)) presence.mt = v; break;
      case "ty": if (typeof v === "boolean") presence.ty = v; break;
      case "chat":
        if (v && typeof v === "object" && num(v.n) && typeof v.t === "string") presence.chat = {n: v.n, t: v.t.slice(0, 400)};
        break;
      case "em":
        if (v && typeof v === "object" && num(v.n) && ["laugh", "heart", "cry", "angry", "no", "yes", "wow", "curious", "dance", "snowangel"].includes(v.k)) presence.em = {k: v.k, n: v.n};
        break;
      case "ac":
        if (v && typeof v === "object" && num(v.n) && ["eat", "shake", "pet", "catch", "coin", "rub", "lift", "throw", "pour", "drain", "stir", "open"].includes(v.k)) {
          const o = {k: v.k, n: v.n};
          if (v.d === 1 || v.d === -1) o.d = v.d;
          if (v.a === "cat" || v.a === "bird" || v.a === "pet") o.a = v.a;
          if (Number.isInteger(v.f) && v.f >= 0 && v.f < 128) o.f = v.f;
          if (Number.isInteger(v.v) && v.v >= 0 && v.v <= 4) o.v = v.v;
          if (num(v.w)) o.w = Math.max(0, Math.min(999, v.w));
          presence.ac = o;
        }
        break;
      case "rq":
        if (v && typeof v === "object" && num(v.n) && str(v.to, 40) && ["shake", "carry", "drop", "give", "gotit", "givepet", "gotpet", "snow", "opengift"].includes(v.k)) {
          const o = {k: v.k, to: v.to, n: v.n};
          if (str(v.pn, 12)) o.pn = v.pn;
          if (Number.isInteger(v.h) && v.h >= 0 && v.h <= 127) o.h = v.h;
          if (num(v.w)) o.w = Math.max(0, Math.min(1000000, v.w));
          if (v.ok === 1 || v.ok === 0) o.ok = v.ok;
          presence.rq = o;
        }
        break;
      case "fs":
        if (v && typeof v === "object" && Number.isInteger(v.s) && v.s >= 0 && v.s <= 6) {
          presence.fs = {s: v.s, bx: num(v.bx) ? Math.max(0, Math.min(600, v.bx)) : 0, by: num(v.by) ? Math.max(0, Math.min(600, v.by)) : 0};
        }
        break;
      case "fp":
        if (Array.isArray(v)) presence.fp = v.slice(0, 12).map(q => (Array.isArray(q) && Number.isInteger(q[0]) && q[0] >= 0 && q[0] < 16 && num(q[1]) ? [q[0], Math.floor(q[1]), Number.isFinite(q[2]) ? Math.max(0, Math.min(1e6, Math.floor(q[2]))) : 0] : 0));
        break;
      case "ap":
        if (Array.isArray(v)) presence.ap = v.filter(x => str(x, 20)).slice(0, 12);
        break;
      case "ph": if (Number.isInteger(v) && v >= 0 && v <= 12) presence.ph = v; break;
      case "sl": if (v === 0 || v === 1) presence.sl = v; break;
      case "sd": if (Array.isArray(v) && v.length === 4 && v.every(num)) presence.sd = [Math.max(0, Math.min(20, Math.floor(v[0]))), Math.max(0, Math.min(600, v[1])), Math.max(0, Math.min(600, v[2])), Math.max(0, Math.min(3, Math.floor(v[3])))]; else if (v === 0) presence.sd = 0; break;
      case "eg":
        if (Array.isArray(v)) presence.eg = v.slice(0, 3).map(q => (Array.isArray(q) && Number.isInteger(q[0]) && q[0] >= 0 && q[0] < 4 && num(q[1]) ? [q[0], Math.floor(q[1])] : 0));
        break;
      case "pe":
        if (Array.isArray(v)) presence.pe = v.slice(0, 4).filter(q => Array.isArray(q) && q.length >= 9 && q.slice(0, 9).every(num)).map(q => [Math.floor(q[0]), Math.max(0, Math.min(11, Math.floor(q[1]))), Math.max(0, Math.min(600, q[2])), Math.max(0, Math.min(600, q[3])), Math.max(0, Math.min(3, Math.floor(q[4]))), q[5] ? 1 : 0, Math.max(0, Math.min(20, Math.floor(q[6]))), Math.max(0, Math.min(5, Math.floor(q[7]))), q[8] ? 1 : 0, typeof q[9] === "string" ? q[9].replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 12) : ""]);
        break;
      case "hp": if (num(v)) presence.hp = Math.max(0, Math.min(100, v)); break;
      case "wp": if (Number.isInteger(v) && v >= -1 && v < 6) presence.wp = v; break;
      case "aw": if (v && typeof v === "object" && num(v.n) && Number.isInteger(v.w) && v.w >= 0 && v.w < 6 && Number.isInteger(v.d) && v.d >= 0 && v.d < 4) presence.aw = {n: v.n, w: v.w, d: v.d}; break;
      case "ht": if (v && typeof v === "object" && num(v.n) && num(v.d)) presence.ht = {n: v.n, d: Math.max(0, Math.min(40, v.d))}; break;
      case "ls":
        if (Array.isArray(v)) presence.ls = v.filter(x => str(x, 40)).slice(0, 12);
        break;
      default: break;
    }
  }
}

function tickPlay(client) {
  const now = Date.now(), e = client.pid ? profiles.get(client.pid) : null;
  if (!e || !client.lastTick) return;
  const dt = Math.max(0, Math.min(120000, now - client.lastTick));
  client.lastTick = now;
  e.data.playMs = (e.data.playMs || 0) + dt; e.dirty = true;
}
setInterval(() => online.forEach(c => { if (c.alive) tickPlay(c); }), 30000).unref();
const lbCache = {at: 0, rows: []};
function lbRows() {
  const now = Date.now();
  if (now - lbCache.at < 15000) return lbCache.rows;
  const rows = [];
  let keys = [];
  try { keys = fs.readdirSync(DATA_DIR).slice(0, 500); } catch (e) { /* none */ }
  keys.forEach(k => {
    const acc = readAccount(k); if (!acc || typeof acc.username !== "string") return;
    let d = null;
    const live = profiles.get(k);
    if (live) d = live.data;
    else { try { d = JSON.parse(fs.readFileSync(path.join(accDir(k), "profile.json"), "utf8")); } catch (e) { d = null; } }
    if (!d) return;
    const nm = (typeof d.name === "string" && d.name.trim()) ? d.name.trim().slice(0, 14) : acc.username.slice(0, 14);
    rows.push({k, name: nm, ms: Math.max(0, Number(d.playMs) || 0), money: Math.max(0, Number(d.money) || 0), fish: fishTotal(d), on: online.has(k)});
  });
  lbCache.at = now; lbCache.rows = rows;
  return rows;
}
function fishTotal(d) { let n = 0; if (d && d.dex && typeof d.dex === "object") Object.values(d.dex).forEach(x => { if (x && Number.isFinite(x.n)) n += x.n; }); return n; }
function sendBoard(client) {
  if (!client.pid) return;
  const rows = lbRows().map(r => Object.assign({}, r)), mine = client.pid;
  const mineLive = profiles.get(mine);
  rows.forEach(r => { if (r.k === mine && mineLive) { r.ms = mineLive.data.playMs || 0; r.money = mineLive.data.money || 0; r.fish = fishTotal(mineLive.data); } });
  rows.forEach(r => { const c = online.get(r.k); if (c && c.alive && c.lastTick) r.ms += Math.max(0, Math.min(120000, Date.now() - c.lastTick)); });
  const top = (key) => {
    const sorted = rows.slice().sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name));
    const idx = sorted.findIndex(r => r.k === mine);
    return {top: sorted.slice(0, 10).map(r => [r.name, r[key], r.k === mine ? 1 : 0, r.on ? 1 : 0]), me: idx < 0 ? 0 : idx + 1, total: sorted.length, mine: idx < 0 ? 0 : sorted[idx][key]};
  };
  sendJson(client, {t: "lb", play: top("ms"), rich: top("money"), fish: top("fish")});
}

function leave(client) {
  if (!client.alive) return;
  client.alive = false;
  if (client.pid && online.get(client.pid) === client) {
    tickPlay(client);
    online.delete(client.pid);
    writeProfile(client.pid); profiles.delete(client.pid);   // next login reads the folder again, so files copied in meanwhile are honoured
  }
  clearInterval(client.ping);
  const room = rooms.get(client.room);
  if (room) {
    room.delete(client.id);
    if (room.size === 0) rooms.delete(client.room);
    else room.forEach(c => sendJson(c, {t: "l", id: client.id}));
  }
  try { client.socket.destroy(); } catch (e) { /* ignore */ }
}
function closeWith(client, code) {
  if (client.alive && !client.socket.destroyed) {
    try { client.socket.write(Buffer.from([0x88, 2, code >> 8, code & 255])); } catch (e) { /* ignore */ }
  }
  leave(client);
}

function handleMessage(client, text) {
  const now = Date.now();
  if (now - client.winStart > 1000) { client.winStart = now; client.winCount = 0; }
  if (++client.winCount > MAX_MSGS_PER_SEC) return;
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  if (m && m.t === "admin") { adminCommand(client, m); return; }
  if (m && m.t === "lb") { if (!client.lbAt || now - client.lbAt > 1500) { client.lbAt = now; sendBoard(client); } return; }
  if (m && m.t === "save" && client.pid) {
    const e = profiles.get(client.pid);
    if (e && m.p && typeof m.p === "object") { e.data = Object.assign(e.data, cleanProfile(m.p, e.data)); scheduleWrite(client.pid); }
    return;
  }
  if (!m || m.t !== "p" || !m.p || typeof m.p !== "object" || Array.isArray(m.p)) return;
  sanitize(m.p, client.presence);
  const room = rooms.get(client.room);
  if (!room) return;
  const msg = {t: "u", id: client.id, p: client.presence};
  room.forEach(c => { if (c !== client) sendJson(c, msg); });
}

function onData(client, chunk) {
  client.buf = Buffer.concat([client.buf, chunk]);
  if (client.buf.length > 2 * (MAX_FRAME + 14)) return closeWith(client, 1009);
  for (;;) {
    const b = client.buf;
    if (b.length < 2) return;
    const fin = (b[0] & 0x80) !== 0, op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
    let len = b[1] & 0x7f, off = 2;
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) return closeWith(client, 1009);
    if (!masked) return closeWith(client, 1002);
    if (len > MAX_FRAME) return closeWith(client, 1009);
    if (b.length < off + 4 + len) return;
    const mask = b.subarray(off, off + 4);
    const payload = Buffer.from(b.subarray(off + 4, off + 4 + len));
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    client.buf = b.subarray(off + 4 + len);
    if (!fin || op === 0) return closeWith(client, 1003);
    if (op === 8) return closeWith(client, 1000);
    if (op === 9) sendFrame(client, 10, payload);
    else if (op === 10) client.pong = true;
    else if (op === 1) handleMessage(client, payload.toString("utf8"));
    else return closeWith(client, 1003);
  }
}

server.on("upgrade", (req, socket) => {
  let u;
  try { u = new URL(req.url, "http://x"); } catch (e) { socket.destroy(); return; }
  const key = req.headers["sec-websocket-key"];
  if (u.pathname !== "/ws" || !key || String(req.headers.upgrade).toLowerCase() !== "websocket") { socket.destroy(); return; }
  const name = (u.searchParams.get("room") || "main").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24) || "main";
  let room = rooms.get(name);
  if (!room) {
    if (rooms.size >= MAX_ROOMS) { socket.destroy(); return; }
    room = new Map(); rooms.set(name, room);
  }
  if (room.size >= MAX_PER_ROOM) { socket.destroy(); return; }
  const accept = crypto.createHash("sha1").update(key + GUID).digest("base64");
  socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
  socket.setNoDelay(true);

  const id = "p" + (nextId++).toString(36) + crypto.randomBytes(3).toString("hex");
  const sess = sessions.get(u.searchParams.get("tk") || "");
  const client = {pid: null, id, room: name, socket, presence: {}, buf: Buffer.alloc(0), alive: true, pong: true, winStart: 0, winCount: 0, ping: null};
  if (!sess || sess.exp < Date.now()) {          // not logged in (or the server restarted): ask the page to show the login form
    sendJson(client, {t: "needauth"});
    setTimeout(() => { try { socket.end(); } catch (e) { /* ignore */ } }, 200);
    return;
  }
  const old = online.get(sess.key);               // the same account on a second device: the older session is signed out
  if (old && old.alive) { sendJson(old, {t: "dup"}); closeWith(old, 1000); }
  online.set(sess.key, client);
  client.pid = sess.key;
  client.admin = isAdmin(sess.key, sess.user);
  const others = [];
  room.forEach(c => { if (Object.keys(c.presence).length) others.push({id: c.id, p: c.presence}); });
  room.set(id, client);
  sendJson(client, {t: "hello", id, peers: others});
  sendJson(client, xmasMsg());
  const pe = loadProfile(sess.key);
  pe.data.lastSeen = Date.now();
  sendJson(client, {t: "profile", isNew: !!pe.isNew, user: sess.user, admin: client.admin, p: {name: pe.data.name, look: pe.data.look, apples: pe.data.apples, coins: pe.data.coins, dex: pe.data.dex, money: pe.data.money, bag: pe.data.bag, items: pe.data.items, buffs: pe.data.buffs, shop: pe.data.shop, hold: pe.data.hold, of: pe.data.of, rods: pe.data.rods, rod: pe.data.rod, inst: pe.data.inst, wo: pe.data.wo, wl: pe.data.wl, sd: pe.data.sd, cr: pe.data.cr, pl: pe.data.pl, sb: pe.data.sb, pets: pe.data.pets, eb: pe.data.eb, inc: pe.data.inc, ps: pe.data.ps, fl: pe.data.fl, xm: pe.data.xm, mx: pe.data.mx}});
  client.lastTick = Date.now();
  pe.isNew = false;
  if (pe.data.gifts && pe.data.gifts.length) { sendJson(client, {t: "gift", g: pe.data.gifts.slice(0, 50)}); pe.data.gifts = pe.data.gifts.slice(50); scheduleWrite(sess.key); }

  client.ping = setInterval(() => {
    if (!client.pong) return closeWith(client, 1001);
    client.pong = false;
    sendFrame(client, 9, Buffer.alloc(0));
  }, 30000);
  socket.on("data", chunk => onData(client, chunk));
  socket.on("close", () => leave(client));
  socket.on("error", () => leave(client));
});

try {
  const rd = path.join(PUB, "audio", "radio");
  const have = fs.existsSync(rd) ? fs.readdirSync(rd).filter(f => /\.mp3$/i.test(f)).length : 0;
  console.log("[radio] " + have + "/17 mp3 files found in " + rd + (have < 17 ? "  <-- copy the radio-audio zips into the public folder (public/audio/radio/nj01.mp3 ...)" : ""));
} catch (e) {}
server.listen(PORT, () => console.log("Pixel Nature is running on port " + PORT));
