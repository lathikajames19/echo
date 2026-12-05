import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiRouter } from './server/routes.ts';
import './server/db.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.set('trust proxy', true);
  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Mount REST API routes
  app.use('/api', createApiRouter());

  // Human-readable API Documentation portal
  app.get('/api/docs', (_req, res) => {
    res.type('html').send(`<!doctype html>
<html>
<head>
  <title>Project Echo API Documentation</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 860px; margin: 40px auto; padding: 0 20px; color: #0f172a; line-height: 1.6; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 13px; }
    .endpoint { border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin-bottom: 12px; }
  </style>
</head>
<body>
  <h1>Project Echo REST API Documentation</h1>
  <p>OpenAPI 3.0 Schema: <a href="/api/openapi.json">/api/openapi.json</a></p>
  <div class="endpoint"><strong>POST /api/auth/login</strong> — Authenticate and obtain Bearer JWT</div>
  <div class="endpoint"><strong>POST /api/auth/register</strong> — Register new user or isolated organization</div>
  <div class="endpoint"><strong>GET /api/dashboard</strong> — Metrics, charts, gaps, and recent activity</div>
  <div class="endpoint"><strong>GET /api/records</strong> — Hybrid BM25 + Semantic search with multi-facet filters</div>
  <div class="endpoint"><strong>POST /api/rag/ask</strong> — Full Hybrid RAG + 1-hop Graph + Grounded Gemini synthesis</div>
  <div class="endpoint"><strong>GET /api/graph</strong> — Dynamic knowledge graph nodes and typed edges</div>
  <div class="endpoint"><strong>GET /api/decisions</strong> — Historical Decision Intelligence with causal source chains</div>
  <div class="endpoint"><strong>GET /api/discovery</strong> — Cross-project issue & reusable solution discovery</div>
  <div class="endpoint"><strong>POST /api/ingest/upload</strong> — Multi-format document ingestion (PDF, DOCX, TXT, CSV, JSON)</div>
</body>
</html>`);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Project Echo server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Project Echo server:', err);
  process.exit(1);
});
