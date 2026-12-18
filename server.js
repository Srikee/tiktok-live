import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { normalizeGift, matchesGift } from './gifts.js';
const app = express(), server = createServer(app), io = new Server(server);
const port = Number(process.env.PORT) || 3001;
app.use(express.json({ limit: '16kb' }));
app.use((req, res, next) => {
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host || '')) return res.sendStatus(403);
    if (req.method === 'POST' && req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) return res.sendStatus(403);
    next();
});
app.use(express.static(fileURLToPath(new URL('./public', import.meta.url))));
let connection = null, generation = 0, timer = null, queue = [], current = null, history = [], seen = new Set();
let status = 'disconnected', username = '', message = '', filter = '', duration = 6500, total = 0;
const snapshot = () => ({ status, username, message, filter, duration, total, pending: queue.length, current, history: history.slice(0, 30) });
const update = () => io.emit('state', snapshot());
function play() {
    if (current || !queue.length) { update(); return; }
    current = { ...queue.shift(), startedAt: Date.now(), duration };
    const item = current;
    io.emit('print', item); update();
    timer = setTimeout(() => { current = null; timer = null; play(); }, duration);
}
function enqueue(item) {
    if (queue.length >= 100) return false;
    if (item.messageId && seen.has(item.messageId)) return false;
    if (item.messageId) { seen.add(item.messageId); if (seen.size > 2000) seen.delete(seen.values().next().value); }
    queue.push(item); history.unshift(item); history = history.slice(0, 30); total++; play(); return true;
}
async function disconnect() {
    generation++; const old = connection; connection = null; status = 'disconnected'; message = ''; update();
    if (old) try { await old.disconnect(); } catch { }
}
app.get('/api/state', (_, res) => res.json(snapshot()));
app.post('/api/settings', (req, res) => { filter = String(req.body.filter ?? '').slice(0, 200); duration = Math.max(4000, Math.min(12000, Number(req.body.duration) || 6500)); update(); res.json(snapshot()); });
function sanitizeAvatarUrl(raw) {
    const value = String(raw || '').trim().slice(0, 500);
    if (!value) return '/demo-avatar.svg';
    try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '/demo-avatar.svg';
    } catch {
        return '/demo-avatar.svg';
    }
}
app.post('/api/test', (req, res) => {
    const name = String(req.body.name || 'Demo Viewer').slice(0, 60);
    const count = Math.max(1, Math.min(99, Math.floor(Number(req.body.count) || 1)));
    const avatar = sanitizeAvatarUrl(req.body.avatar);
    const ok = enqueue({ id: randomUUID(), name, username: 'demo_viewer', gift: 'Rose', count, avatar, source: 'test' });
    res.status(ok ? 200 : 429).json({ ok });
});
app.post('/api/clear', (_, res) => { queue = []; current = null; if (timer) clearTimeout(timer); timer = null; io.emit('clear'); update(); res.json({ ok: true }); });
app.post('/api/disconnect', async (_, res) => { await disconnect(); res.json(snapshot()); });
app.post('/api/connect', async (req, res) => {
    const name = String(req.body.username || '').trim().replace(/^@/, '');
    if (!/^[\w.]{2,40}$/.test(name)) return res.status(400).json({ error: 'กรอก Username TikTok ให้ถูกต้อง' });
    if (status === 'connecting') return res.status(409).json({ error: 'กำลังเชื่อมต่อ' });
    await disconnect(); const token = ++generation; username = name; status = 'connecting'; update();
    res.json({ ok: true });
    try {
        const { TikTokLiveConnection, WebcastEvent } = await import('tiktok-live-connector');
        if (token !== generation) return;
        const c = new TikTokLiveConnection(name, { processInitialData: false, enableExtendedGiftInfo: true, ...(process.env.EULER_API_KEY ? { apiKey: process.env.EULER_API_KEY } : {}) });
        connection = c;
        c.on(WebcastEvent.GIFT, d => { if (token !== generation) return; const gift = normalizeGift(d); if (gift && matchesGift(gift, filter)) enqueue(gift); });
        c.on('error', e => { if (token !== generation) return; message = String(e?.message || e?.info || 'Connector error').slice(0, 250); update(); });
        c.on('disconnected', () => { if (token !== generation) return; status = 'disconnected'; message = 'การเชื่อมต่อสิ้นสุด โปรดเชื่อมต่อใหม่'; update(); });
        await c.connect();
        if (token !== generation) { await c.disconnect(); return; }
        status = 'connected'; message = ''; update();
    } catch (e) { if (token === generation) { status = 'error'; message = String(e.message || e).slice(0, 250); update(); } }
});
io.on('connection', s => s.emit('state', snapshot()));
server.listen(port, '127.0.0.1', () => console.log('Live Gift Printer: http://localhost:' + port + ' | Overlay: /overlay.html'));
