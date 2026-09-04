/**
 * 入侵检测接入层：把画面帧转发给 Python 推理服务，命中即写 intrusion_alerts 并落取证快照。
 *
 * 链路：推理服务(8000) <- http <- 本模块(/api/detect) <- http <- 大屏/推流客户端
 *
 * 环境变量：AI_SERVICE_URL(默认 http://127.0.0.1:8000)、AI_CONF(默认 0.35)
 *
 * 挂载在 /api 前缀下：
 *   POST  /api/detect                 body: { image: base64|dataURL, source?, sourceId?, loc?, conf? }
 *   GET   /api/intrusion/alerts?limit=
 *   PATCH /api/intrusion/alerts/:id   body: { status: 'new'|'processing'|'acked'|'ignored' }
 *   GET   /api/ai/status
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const database = require('./database');

const rootDir = path.resolve(__dirname, '..');
const snapshotDir = path.join(rootDir, 'reports', 'detections');

const AI_SERVICE_URL = String(process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const DEFAULT_CONF = Number(process.env.AI_CONF || 0.35);

const ALERT_STATUS = ['new', 'processing', 'acked', 'ignored'];
const router = express.Router();

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------
function httpJson(url, { method = 'GET', payload } = {}, timeout = 15000) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(url);
    } catch (error) {
      return reject(new Error(`非法 URL: ${url}`));
    }
    const body = payload ? Buffer.from(JSON.stringify(payload)) : null;
    const options = {
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method,
      timeout,
      headers: body ? { 'Content-Type': 'application/json', 'Content-Length': body.length } : {},
    };
    const req = http.request(options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (error) { /* 非 JSON 响应 */ }
        if (res.statusCode >= 400) {
          return reject(new Error(`AI 服务返回 ${res.statusCode}: ${text.slice(0, 300)}`));
        }
        resolve(json);
      });
    });
    req.on('timeout', () => req.destroy(new Error(`AI 服务超时(${timeout}ms): ${url}`)));
    req.on('error', (error) => reject(new Error(`无法连接推理服务 ${url}: ${error.message}`)));
    if (body) req.write(body);
    req.end();
  });
}

// 兼容纯 base64 与 dataURL 两种输入
function decodeImage(raw) {
  const text = String(raw || '').trim();
  if (!text) return { buf: Buffer.alloc(0), mime: 'image/jpeg' };
  const m = text.match(/^data:([^;,]+);base64,(.+)$/);
  if (m) return { buf: Buffer.from(m[2], 'base64'), mime: m[1] };
  return { buf: Buffer.from(text, 'base64'), mime: 'image/jpeg' };
}

// 返回相对仓库根目录的路径（前端可直接当 <img src> 用）
function saveSnapshot(buf, mime) {
  fs.mkdirSync(snapshotDir, { recursive: true });
  const ext = (mime && mime.includes('png')) ? 'png' : 'jpg';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const rel = path.relative(rootDir, path.join(snapshotDir, `${stamp}-${crypto.randomBytes(3).toString('hex')}.${ext}`));
  fs.writeFileSync(path.join(rootDir, rel), buf);
  return rel.split(path.sep).join('/');
}

function newEventId() {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
}

function guardStatus(status) {
  return ALERT_STATUS.includes(status) ? status : null;
}

// ---------------------------------------------------------------------------
// 路由
// ---------------------------------------------------------------------------

// 检测一帧；命中目标即写告警
router.post('/detect', async (req, res, next) => {
  try {
    const {
      image,
      source = 'uav',
      sourceId = '',
      loc = '',
      conf = DEFAULT_CONF,
      snapshot = true,
    } = req.body || {};

    if (!image) return res.status(400).json({ ok: false, error: '缺少 image(base64)' });

    const decoded = decodeImage(image);
    if (decoded.buf.length === 0) return res.status(400).json({ ok: false, error: 'image 为空' });

    const ai = await httpJson(`${AI_SERVICE_URL}/detect`, {
      method: 'POST',
      payload: { image: decoded.buf.toString('base64'), conf },
    });
    const detections = (ai && Array.isArray(ai.detections) ? ai.detections : [])
      .filter((d) => d && typeof d.conf === 'number' && d.conf >= conf);

    // 同一帧只落一张快照，多个目标共用
    let snapshotPath = '';
    if (snapshot && detections.length > 0) {
      snapshotPath = saveSnapshot(decoded.buf, decoded.mime);
    }

    const alerts = detections.map((d) => ({
      event_id: newEventId(),
      source,
      source_id: sourceId,
      loc,
      cls: d.class_name,
      conf: Math.round(Number(d.conf) * 10000) / 10000,
      bbox: d.bbox,
      snapshot: snapshotPath,
      status: 'new',
    }));
    if (alerts.length > 0) database.addIntrusionAlerts(alerts);

    res.json({
      ok: true,
      engine: (ai && ai.engine) || null,
      image: (ai && ai.image) || null,
      detections,
      alert_count: alerts.length,
      alerts,
    });
  } catch (error) {
    next(error);
  }
});

// 入侵告警（新 → 旧）
router.get('/intrusion/alerts', (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 500);
    res.json({ ok: true, rows: database.listIntrusionAlerts(limit) });
  } catch (error) {
    next(error);
  }
});

// 处置告警：置为 acked/ignored/processing 等
router.patch('/intrusion/alerts/:id', (req, res, next) => {
  try {
    const status = guardStatus((req.body || {}).status || 'acked');
    if (!status) return res.status(400).json({ ok: false, error: `非法状态，可选: ${ALERT_STATUS.join('/')}` });
    database.ackIntrusionAlert(req.params.id, status);
    res.json({ ok: true, id: Number(req.params.id), status });
  } catch (error) {
    next(error);
  }
});

// 排查用：推理服务连通状态
router.get('/ai/status', async (req, res, next) => {
  try {
    const health = await httpJson(`${AI_SERVICE_URL}/health`, { method: 'GET' }, 3000);
    res.json({ ok: true, configured: AI_SERVICE_URL, reachable: true, health });
  } catch (error) {
    res.json({ ok: true, configured: AI_SERVICE_URL, reachable: false, detail: error.message });
  }
});

module.exports = router;
