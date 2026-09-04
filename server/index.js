const path = require('path');
const express = require('express');
const database = require('./database');
const detector = require('./detector');

const rootDir = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 3001);

async function main() {
  await database.initDatabase();
  if (process.argv.includes('--init-db')) {
    console.log(`SQLite initialized at ${database.dbPath}`);
    return;
  }

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, dbPath: database.dbPath, time: new Date().toISOString() });
  });

  app.get('/api/bootstrap', (req, res, next) => {
    try {
      res.json(database.getBootstrap());
    } catch (error) {
      next(error);
    }
  });

  // 入侵检测接入（需 Python 推理服务 ai/deploy/inference_service.py 配合）
  //   POST /api/detect | GET/PATCH /api/intrusion/alerts | GET /api/ai/status
  app.use('/api', detector);

  app.get('/api/admin/:resource', (req, res, next) => {
    try {
      res.json({ ok: true, rows: database.listResource(req.params.resource) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/admin/:resource', (req, res, next) => {
    try {
      database.saveResource(req.params.resource, req.body || {});
      res.json({ ok: true, rows: database.listResource(req.params.resource) });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/admin/:resource/:id', (req, res, next) => {
    try {
      database.deleteResource(req.params.resource, req.params.id);
      res.json({ ok: true, rows: database.listResource(req.params.resource) });
    } catch (error) {
      next(error);
    }
  });

  app.get(['/admin', '/admin/'], (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
  app.use('/admin', express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
  app.get('/', (req, res) => res.sendFile(path.join(rootDir, 'orginal.html')));
  app.use(express.static(rootDir, { index: false }));

  app.use((error, req, res, next) => {
    console.error(error);
    res.status(500).json({ ok: false, error: error.message || String(error) });
  });

  app.listen(port, () => {
    console.log(`Air-ground platform running at http://localhost:${port}`);
    console.log(`Admin console running at http://localhost:${port}/admin/`);
    console.log(`SQLite database: ${database.dbPath}`);
  });
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
