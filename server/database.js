const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const seed = require('./seedData');

const rootDir = path.resolve(__dirname, '..');
const dataDir = path.join(rootDir, 'data');
const dbPath = path.join(dataDir, 'platform.sqlite');

let SQL = null;
let db = null;

async function initDatabase() {
  if (db) return db;
  SQL = await initSqlJs({
    locateFile: () => require.resolve('sql.js/dist/sql-wasm.wasm')
  });
  fs.mkdirSync(dataDir, { recursive: true });
  if (fs.existsSync(dbPath)) {
    db = new SQL.Database(fs.readFileSync(dbPath));
  } else {
    db = new SQL.Database();
  }
  createSchema();
  seedIfEmpty();
  persist();
  return db;
}

function persist() {
  if (!db) return;
  fs.writeFileSync(dbPath, Buffer.from(db.export()));
}

function run(sql, params = [], shouldPersist = true) {
  const stmt = db.prepare(sql);
  try {
    stmt.run(params);
  } finally {
    stmt.free();
  }
  if (shouldPersist) persist();
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  const rows = [];
  try {
    stmt.bind(params);
    while (stmt.step()) rows.push(stmt.getAsObject());
  } finally {
    stmt.free();
  }
  return rows;
}

function one(sql, params = []) {
  return all(sql, params)[0] || null;
}

function createSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS uavs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      battery INTEGER NOT NULL DEFAULT 0,
      loc TEXT NOT NULL DEFAULT '',
      x REAL NOT NULL DEFAULT 0,
      y REAL NOT NULL DEFAULT 0,
      speed TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      task TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS robots (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      battery INTEGER NOT NULL DEFAULT 0,
      loc TEXT NOT NULL DEFAULT '',
      x REAL NOT NULL DEFAULT 0,
      y REAL NOT NULL DEFAULT 0,
      speed TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      task TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      level TEXT NOT NULL,
      status TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0,
      loc TEXT NOT NULL DEFAULT '',
      owner TEXT NOT NULL DEFAULT '',
      x REAL NOT NULL DEFAULT 0,
      y REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS platform_tracks (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      region TEXT NOT NULL,
      risk TEXT NOT NULL,
      length TEXT NOT NULL,
      center_lng REAL NOT NULL,
      center_lat REAL NOT NULL,
      amap_path TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS monitor_feeds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      src TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS dashboard_metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_name TEXT NOT NULL,
      label TEXT NOT NULL,
      value TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  // AI 入侵检测告警表（由 server/detector.js 写入，空表不影响原有功能）
  db.run(`
    CREATE TABLE IF NOT EXISTS intrusion_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'uav',
      source_id TEXT NOT NULL DEFAULT '',
      loc TEXT NOT NULL DEFAULT '',
      cls TEXT NOT NULL,
      conf REAL NOT NULL DEFAULT 0,
      bbox TEXT NOT NULL DEFAULT '[]',
      snapshot TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

function seedIfEmpty() {
  if (!one('SELECT id FROM uavs LIMIT 1')) {
    seed.uavs.forEach(item => upsertDevice('uavs', item, false));
  }
  if (!one('SELECT id FROM robots LIMIT 1')) {
    seed.robots.forEach(item => upsertDevice('robots', item, false));
  }
  if (!one('SELECT id FROM jobs LIMIT 1')) {
    seed.jobs.forEach(item => upsertJob(item, false));
  }
  if (!one('SELECT id FROM platform_tracks LIMIT 1')) {
    seed.platformTracks.forEach(item => upsertTrack(item, false));
  }
  if (!one('SELECT id FROM monitor_feeds LIMIT 1')) {
    seed.monitorFeeds.forEach(item => upsertMonitorFeed(item, false));
  }
  if (!one('SELECT id FROM dashboard_metrics LIMIT 1')) {
    seed.dashboardMetrics.forEach(item => upsertMetric(item, false));
  }
  if (!one('SELECT key FROM app_settings LIMIT 1')) {
    seed.settings.forEach(item => upsertSetting(item, false));
  }
}

function normalizeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function upsertDevice(table, item, shouldPersist = true) {
  run(
    `INSERT INTO ${table} (id,name,status,battery,loc,x,y,speed,link,task,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
     ON CONFLICT(id) DO UPDATE SET
       name=excluded.name,status=excluded.status,battery=excluded.battery,loc=excluded.loc,
       x=excluded.x,y=excluded.y,speed=excluded.speed,link=excluded.link,task=excluded.task,updated_at=CURRENT_TIMESTAMP`,
    [item.id, item.name, item.status, normalizeNumber(item.battery), item.loc, normalizeNumber(item.x), normalizeNumber(item.y), item.speed, item.link, item.task],
    shouldPersist
  );
}

function upsertJob(item, shouldPersist = true) {
  run(
    `INSERT INTO jobs (id,title,level,status,progress,loc,owner,x,y,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
     ON CONFLICT(id) DO UPDATE SET
       title=excluded.title,level=excluded.level,status=excluded.status,progress=excluded.progress,
       loc=excluded.loc,owner=excluded.owner,x=excluded.x,y=excluded.y,updated_at=CURRENT_TIMESTAMP`,
    [item.id, item.title, item.level, item.status, normalizeNumber(item.progress), item.loc, item.owner, normalizeNumber(item.x), normalizeNumber(item.y)],
    shouldPersist
  );
}

function upsertTrack(item, shouldPersist = true) {
  const center = Array.isArray(item.center) ? item.center : [item.center_lng, item.center_lat];
  const amapPath = typeof item.amap_path === 'string' ? item.amap_path : JSON.stringify(item.amapPath || []);
  run(
    `INSERT INTO platform_tracks (id,name,code,region,risk,length,center_lng,center_lat,amap_path,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
     ON CONFLICT(id) DO UPDATE SET
       name=excluded.name,code=excluded.code,region=excluded.region,risk=excluded.risk,length=excluded.length,
       center_lng=excluded.center_lng,center_lat=excluded.center_lat,amap_path=excluded.amap_path,updated_at=CURRENT_TIMESTAMP`,
    [item.id, item.name, item.code, item.region, item.risk, item.length, normalizeNumber(center[0]), normalizeNumber(center[1]), amapPath],
    shouldPersist
  );
}

function upsertMonitorFeed(item, shouldPersist = true) {
  if (item.id) {
    run(
      `INSERT INTO monitor_feeds (id,type,title,src,sort_order,updated_at)
       VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)
       ON CONFLICT(id) DO UPDATE SET type=excluded.type,title=excluded.title,src=excluded.src,sort_order=excluded.sort_order,updated_at=CURRENT_TIMESTAMP`,
      [normalizeNumber(item.id), item.type, item.title, item.src, normalizeNumber(item.sort_order)],
      shouldPersist
    );
    return;
  }
  run('INSERT INTO monitor_feeds (type,title,src,sort_order,updated_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP)', [item.type, item.title, item.src, normalizeNumber(item.sort_order)], shouldPersist);
}

function upsertMetric(item, shouldPersist = true) {
  if (item.id) {
    run(
      `INSERT INTO dashboard_metrics (id,group_name,label,value,unit,color,sort_order,updated_at)
       VALUES (?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
       ON CONFLICT(id) DO UPDATE SET group_name=excluded.group_name,label=excluded.label,value=excluded.value,unit=excluded.unit,color=excluded.color,sort_order=excluded.sort_order,updated_at=CURRENT_TIMESTAMP`,
      [normalizeNumber(item.id), item.group_name, item.label, item.value, item.unit || '', item.color || '', normalizeNumber(item.sort_order)],
      shouldPersist
    );
    return;
  }
  run('INSERT INTO dashboard_metrics (group_name,label,value,unit,color,sort_order,updated_at) VALUES (?,?,?,?,?,?,CURRENT_TIMESTAMP)', [item.group_name, item.label, item.value, item.unit || '', item.color || '', normalizeNumber(item.sort_order)], shouldPersist);
}

function upsertSetting(item, shouldPersist = true) {
  run(
    `INSERT INTO app_settings (key,value,note,updated_at)
     VALUES (?,?,?,CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value=excluded.value,note=excluded.note,updated_at=CURRENT_TIMESTAMP`,
    [item.key, item.value, item.note || ''],
    shouldPersist
  );
}

function getBootstrap() {
  const tracks = all('SELECT * FROM platform_tracks ORDER BY id').map(row => ({
    id: row.id,
    name: row.name,
    code: row.code,
    region: row.region,
    risk: row.risk,
    length: row.length,
    center: [row.center_lng, row.center_lat],
    amapPath: JSON.parse(row.amap_path || '[]')
  }));
  const feeds = { uav: [], robot: [] };
  all('SELECT * FROM monitor_feeds ORDER BY type, sort_order, id').forEach(row => {
    feeds[row.type] = feeds[row.type] || [];
    feeds[row.type].push({ id: row.id, title: row.title, src: row.src });
  });
  const settings = {};
  all('SELECT key,value,note FROM app_settings ORDER BY key').forEach(row => {
    settings[row.key] = row.value;
  });
  return {
    ok: true,
    uavs: all('SELECT * FROM uavs ORDER BY id'),
    robots: all('SELECT * FROM robots ORDER BY id'),
    jobs: all('SELECT * FROM jobs ORDER BY id'),
    platformTracks: tracks,
    monitorFeeds: feeds,
    dashboardMetrics: all('SELECT * FROM dashboard_metrics ORDER BY group_name, sort_order, id'),
    settings
  };
}

function listResource(resource) {
  const table = resourceTable(resource);
  const orderBy = resource === 'settings'
    ? 'key'
    : (resource === 'monitor-feeds' || resource === 'metrics' ? 'sort_order, id' : 'id');
  return all(`SELECT * FROM ${table} ORDER BY ${orderBy}`);
}

function resourceTable(resource) {
  const map = {
    uavs: 'uavs',
    robots: 'robots',
    jobs: 'jobs',
    tracks: 'platform_tracks',
    'monitor-feeds': 'monitor_feeds',
    metrics: 'dashboard_metrics',
    settings: 'app_settings'
  };
  if (!map[resource]) throw new Error(`Unknown resource: ${resource}`);
  return map[resource];
}

function saveResource(resource, item) {
  if (resource === 'uavs') return upsertDevice('uavs', item);
  if (resource === 'robots') return upsertDevice('robots', item);
  if (resource === 'jobs') return upsertJob(item);
  if (resource === 'tracks') return upsertTrack(item);
  if (resource === 'monitor-feeds') return upsertMonitorFeed(item);
  if (resource === 'metrics') return upsertMetric(item);
  if (resource === 'settings') return upsertSetting(item);
  throw new Error(`Unknown resource: ${resource}`);
}

function deleteResource(resource, id) {
  const table = resourceTable(resource);
  const key = resource === 'settings' ? 'key' : 'id';
  run(`DELETE FROM ${table} WHERE ${key}=?`, [id]);
}

// ============================= AI 入侵检测告警 =============================

function addIntrusionAlerts(items) {
  if (!items || !items.length) return [];
  const ids = [];
  for (const it of items) {
    run(
      `INSERT INTO intrusion_alerts (event_id,source,source_id,loc,cls,conf,bbox,snapshot,status,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
      [
        it.event_id || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        it.source || 'uav',
        it.source_id || '',
        it.loc || '',
        it.cls,
        normalizeNumber(it.conf),
        typeof it.bbox === 'string' ? it.bbox : JSON.stringify(it.bbox || []),
        it.snapshot || '',
        it.status || 'new'
      ]
    );
    const row = one('SELECT id FROM intrusion_alerts ORDER BY id DESC LIMIT 1');
    ids.push(row ? row.id : null);
  }
  return ids;
}

function listIntrusionAlerts(limit = 50) {
  return all('SELECT * FROM intrusion_alerts ORDER BY id DESC LIMIT ?', [normalizeNumber(limit, 50)]).map(row => ({
    id: row.id,
    event_id: row.event_id,
    source: row.source,
    source_id: row.source_id,
    loc: row.loc,
    cls: row.cls,
    conf: row.conf,
    bbox: JSON.parse(row.bbox || '[]'),
    snapshot: row.snapshot,
    status: row.status,
    created_at: row.created_at
  }));
}

function ackIntrusionAlert(id, status) {
  run('UPDATE intrusion_alerts SET status=? WHERE id=?', [status, id]);
}

module.exports = {
  initDatabase,
  getBootstrap,
  listResource,
  saveResource,
  deleteResource,
  addIntrusionAlerts,
  listIntrusionAlerts,
  ackIntrusionAlert,
  dbPath
};
