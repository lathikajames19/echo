import crypto from 'node:crypto';
import express, { type Response } from 'express';
import multer from 'multer';
import {
  extractDocumentText,
  extractEntitiesAndKeywords,
  generateGeminiEmbedding,
  generateLiveInsights,
  hasGeminiKey,
  hydrateRecord,
  hybridSearchRecords,
  runRagPipeline,
} from './ai.ts';
import { requireAdmin, requireAuth, signAuthToken, type AuthenticatedRequest } from './auth.ts';
import { chunkText, computeDeterministicVector, cosineSimilarity, db, hashPassword, seedDatabase, verifyPassword } from './db.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
});

const ALLOWED_EXTENSIONS = new Set(['pdf', 'docx', 'txt', 'md', 'csv', 'json']);

function handleGeminiError(err: unknown, res: Response): void {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'GEMINI_API_KEY_MISSING') {
    res.status(503).json({
      code: 'GEMINI_API_KEY_MISSING',
      error: 'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to enable AI synthesis.',
    });
    return;
  }
  if (msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') || msg.includes('403')) {
    res.status(403).json({
      code: 'GEMINI_API_KEY_INVALID',
      error: 'The configured Gemini API key was rejected. Please verify the key in Settings > Secrets.',
    });
    return;
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    res.status(429).json({
      code: 'GEMINI_QUOTA_EXCEEDED',
      error: 'Gemini API rate limit or quota reached. Please wait a moment and retry.',
    });
    return;
  }
  res.status(500).json({ error: `AI processing error: ${msg}` });
}

export function createApiRouter() {
  const router = express.Router();

  // ================= HEALTH & OPENAPI =================
  router.get('/health', (_req, res) => {
    const count = (db.prepare('SELECT COUNT(*) as cnt FROM knowledge_records').get() as { cnt: number }).cnt;
    res.json({
      status: 'ok',
      database: 'sqlite',
      geminiConfigured: hasGeminiKey(),
      totalRecords: count,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/openapi.json', (_req, res) => {
    res.json({
      openapi: '3.0.3',
      info: {
        title: 'Project Echo Organizational Memory API',
        version: '1.0.0',
        description: 'Enterprise AI Organizational Memory, Hybrid RAG, Knowledge Graph, Decision Intelligence, and Document Ingestion API.',
      },
      paths: {
        '/api/auth/login': { post: { summary: 'Authenticate user and receive JWT' } },
        '/api/auth/register': { post: { summary: 'Register user and join or create organization' } },
        '/api/dashboard': { get: { summary: 'Organization-wide knowledge analytics and metrics' } },
        '/api/records': { get: { summary: 'Hybrid semantic + BM25 search & filtering' }, post: { summary: 'Create structured knowledge record' } },
        '/api/records/{id}': { get: { summary: 'Retrieve full record details and relationships' } },
        '/api/rag/ask': { post: { summary: 'Run Hybrid RAG + Graph Expansion + Grounded LLM synthesis' } },
        '/api/graph': { get: { summary: 'Generate dynamic React Flow organizational knowledge graph' } },
        '/api/decisions': { get: { summary: 'Historical Decision Intelligence registry and causal chains' } },
        '/api/discovery': { get: { summary: 'Cross-project similar issue and solution discovery' } },
        '/api/ingest/upload': { post: { summary: 'Upload PDF, DOCX, TXT, CSV, or JSON documents' } },
        '/api/insights': { get: { summary: 'Organizational knowledge gaps and AI insights' } },
        '/api/preservation': { get: { summary: 'Institutional knowledge preservation and employee handoff risk' } },
        '/api/timeline': { get: { summary: 'Cross-organization chronological memory stream' } },
      },
    });
  });

  // ================= AUTHENTICATION =================
  router.post('/auth/register', (req, res) => {
    const { name, email, password, department, title, orgMode, newOrgName } = req.body || {};
    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Name, email, and password are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@') || password.length < 8) {
      res.status(400).json({ error: 'Provide a valid email and a password of at least 8 characters.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    let targetOrgId = 'org-nexora';
    let role: 'admin' | 'architect' | 'member' = 'member';

    if (orgMode === 'create' && typeof newOrgName === 'string' && newOrgName.trim().length >= 2) {
      targetOrgId = `org-${crypto.randomBytes(4).toString('hex')}`;
      const domain = cleanEmail.split('@')[1] || 'enterprise.local';
      db.prepare('INSERT INTO organizations (id, name, domain, industry, created_at) VALUES (?, ?, ?, ?, ?)').run(
        targetOrgId,
        newOrgName.trim(),
        domain,
        'Technology & Operations',
        new Date().toISOString()
      );
      role = 'admin';
    }

    const userId = `usr-${crypto.randomBytes(6).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const userDept = typeof department === 'string' && department.trim() ? department.trim() : 'Platform Engineering';
    const userTitle = typeof title === 'string' && title.trim() ? title.trim() : 'Software Engineer';

    db.prepare(`
      INSERT INTO users (id, org_id, name, email, password_hash, role, department, title, avatar_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, targetOrgId, name.trim(), cleanEmail, hashPassword(password), role, userDept, userTitle, '', createdAt);

    const org = db.prepare('SELECT * FROM organizations WHERE id = ?').get(targetOrgId);
    const token = signAuthToken({ id: userId, org_id: targetOrgId, email: cleanEmail, name: name.trim(), role });

    res.status(201).json({
      token,
      user: {
        id: userId,
        org_id: targetOrgId,
        name: name.trim(),
        email: cleanEmail,
        role,
        department: userDept,
        title: userTitle,
        avatar_url: '',
        created_at: createdAt,
      },
      organization: org,
    });
  });

  router.post('/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail) as any;
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const org = db.prepare('SELECT * FROM organizations WHERE id = ?').get(user.org_id);
    const token = signAuthToken(user);

    res.json({
      token,
      user: {
        id: user.id,
        org_id: user.org_id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        title: user.title,
        avatar_url: user.avatar_url,
        created_at: user.created_at,
      },
      organization: org,
    });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = db.prepare('SELECT id, org_id, name, email, role, department, title, avatar_url, created_at FROM users WHERE id = ?').get(req.user!.userId);
    const org = db.prepare('SELECT * FROM organizations WHERE id = ?').get(req.user!.orgId);
    res.json({ user, organization: org });
  });

  router.patch('/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const { name, department, title } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Valid display name is required.' });
      return;
    }
    db.prepare('UPDATE users SET name = ?, department = ?, title = ? WHERE id = ? AND org_id = ?').run(
      name.trim(),
      typeof department === 'string' ? department.trim() : 'Platform Engineering',
      typeof title === 'string' ? title.trim() : 'Engineer',
      req.user!.userId,
      req.user!.orgId
    );
    const updated = db.prepare('SELECT id, org_id, name, email, role, department, title, avatar_url, created_at FROM users WHERE id = ?').get(req.user!.userId);
    res.json({ user: updated });
  });

  // ================= EXECUTIVE DASHBOARD =================
  router.get('/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;

    const allRecords = (db.prepare('SELECT * FROM knowledge_records WHERE org_id = ? ORDER BY created_date DESC').all(orgId) as any[]).map(hydrateRecord);
    const projects = db.prepare('SELECT * FROM projects WHERE org_id = ?').all(orgId) as any[];
    const decisions = db.prepare('SELECT * FROM decisions WHERE org_id = ? ORDER BY decided_at DESC').all(orgId) as any[];
    const relCount = (db.prepare('SELECT COUNT(*) as cnt FROM relationships WHERE org_id = ?').get(orgId) as { cnt: number }).cnt;
    const insights = db.prepare('SELECT * FROM ai_insights WHERE org_id = ? ORDER BY created_at DESC LIMIT 6').all(orgId) as any[];

    const sourceCounts: Record<string, number> = {};
    const deptCounts: Record<string, number> = {};
    const monthCounts: Record<string, number> = {};
    const topicCounts: Record<string, number> = {};

    for (const r of allRecords) {
      sourceCounts[r.source_type] = (sourceCounts[r.source_type] || 0) + 1;
      deptCounts[r.department] = (deptCounts[r.department] || 0) + 1;
      const ym = r.created_date.slice(0, 7);
      monthCounts[ym] = (monthCounts[ym] || 0) + 1;
      for (const kw of r.keywords) {
        topicCounts[kw] = (topicCounts[kw] || 0) + 1;
      }
    }

    const sortedMonths = Object.keys(monthCounts).sort();
    let cumulative = 0;
    const knowledgeGrowth = sortedMonths.map((month) => {
      cumulative += monthCounts[month];
      return { month, added: monthCounts[month], cumulative };
    });

    const departmentDistribution = Object.entries(deptCounts).map(([department, count]) => ({ department, count }));
    const sourceDistribution = Object.entries(sourceCounts).map(([source_type, count]) => ({ source_type, count }));
    const trendingTopics = Object.entries(topicCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([topic, count]) => ({ topic, count }));

    // Decision trends per quarter
    const decQuarterMap: Record<string, number> = {};
    for (const d of decisions) {
      const yr = String(d.decided_at).slice(0, 4);
      const mo = Number(String(d.decided_at).slice(5, 7)) || 1;
      const q = `${yr} Q${Math.ceil(mo / 3)}`;
      decQuarterMap[q] = (decQuarterMap[q] || 0) + 1;
    }
    const decisionTrends = Object.entries(decQuarterMap)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([period, count]) => ({ period, count }));

    // Knowledge gaps computed from DB
    const departedOwners = (db.prepare("SELECT name, department FROM employees WHERE org_id = ? AND status != 'active'").all(orgId) as any[]);
    const knowledgeGaps: Array<{ area: string; severity: string; detail: string }> = [];
    for (const emp of departedOwners) {
      const authored = allRecords.filter((r) => r.author === emp.name).length;
      knowledgeGaps.push({
        area: `${emp.department} (${emp.name})`,
        severity: 'high',
        detail: `${authored} critical records authored by ${emp.name} require verified secondary ownership.`,
      });
    }
    for (const p of projects) {
      const pRecs = allRecords.filter((r) => r.project_id === p.id);
      if (pRecs.length < 5) {
        knowledgeGaps.push({
          area: p.name,
          severity: 'medium',
          detail: `Only ${pRecs.length} indexed records found for ${p.name}; consider ingesting design specs.`,
        });
      }
    }

    res.json({
      metrics: {
        totalRecords: allRecords.length,
        activeProjects: projects.length,
        meetingsIndexed: sourceCounts['meeting'] || 0,
        decisionsPreserved: decisions.length,
        problemsResolved: sourceCounts['problem_solution'] || 0,
        connectedRelationships: relCount,
      },
      knowledgeGrowth,
      departmentDistribution,
      sourceDistribution,
      decisionTrends,
      trendingTopics,
      recentKnowledge: allRecords.slice(0, 6),
      recentDecisions: decisions.slice(0, 5).map((d) => ({
        ...d,
        participants: JSON.parse(d.participants_json || '[]'),
      })),
      importantSolutions: allRecords
        .filter((r) => r.source_type === 'problem_solution')
        .sort((a, b) => b.importance_score - a.importance_score)
        .slice(0, 5),
      aiInsights: insights.map((ins) => ({
        ...ins,
        supporting_evidence: JSON.parse(ins.supporting_evidence_json || '[]'),
        related_record_ids: JSON.parse(ins.related_record_ids_json || '[]'),
      })),
      knowledgeGaps,
    });
  });

  // ================= KNOWLEDGE EXPLORER & RECORDS =================
  router.get('/records', requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const q = String(req.query.q || '').trim();
    const mode = (String(req.query.mode || 'hybrid') as 'hybrid' | 'semantic' | 'keyword');
    const source_type = String(req.query.source_type || 'all');
    const project_id = String(req.query.project_id || 'all');
    const department = String(req.query.department || 'all');
    const author_id = String(req.query.author_id || 'all');
    const date_from = String(req.query.date_from || '');
    const date_to = String(req.query.date_to || '');
    const sort = String(req.query.sort || 'relevance');

    const ranked = await hybridSearchRecords(orgId, q, {
      mode,
      source_type,
      project_id,
      department,
      author_id,
      date_from,
      date_to,
      limit: 100,
    });

    if (sort === 'newest') {
      ranked.sort((a, b) => b.record.created_date.localeCompare(a.record.created_date));
    } else if (sort === 'oldest') {
      ranked.sort((a, b) => a.record.created_date.localeCompare(b.record.created_date));
    } else if (sort === 'importance') {
      ranked.sort((a, b) => b.record.importance_score - a.record.importance_score);
    }

    if (q) {
      db.prepare(`
        INSERT INTO search_history (id, org_id, user_id, query, mode, result_count, top_record_ids_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `SRCH-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        orgId,
        req.user!.userId,
        q,
        mode,
        ranked.length,
        JSON.stringify(ranked.slice(0, 5).map((r) => r.record.id)),
        new Date().toISOString()
      );
    }

    const projects = db.prepare('SELECT id, name FROM projects WHERE org_id = ?').all(orgId);
    const departments = db.prepare('SELECT DISTINCT department FROM knowledge_records WHERE org_id = ?').all(orgId) as Array<{ department: string }>;
    const authors = db.prepare('SELECT DISTINCT author_id, author FROM knowledge_records WHERE org_id = ?').all(orgId);

    res.json({
      results: ranked,
      total: ranked.length,
      facets: {
        projects,
        departments: departments.map((d) => d.department),
        authors,
      },
    });
  });

  router.get('/records/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const row = db.prepare('SELECT * FROM knowledge_records WHERE id = ? AND org_id = ?').get(req.params.id, orgId);
    if (!row) {
      res.status(404).json({ error: 'Knowledge record not found in your organization.' });
      return;
    }

    const record = hydrateRecord(row);
    const rels = db
      .prepare('SELECT * FROM relationships WHERE org_id = ? AND (source_id = ? OR target_id = ?)')
      .all(orgId, record.id, record.id) as any[];

    const linkedIds = Array.from(
      new Set(
        rels
          .flatMap((r) => [r.source_id, r.target_id])
          .filter((id) => id !== record.id)
      )
    );

    let linkedRecords: any[] = [];
    if (linkedIds.length > 0) {
      const ph = linkedIds.map(() => '?').join(',');
      linkedRecords = (db.prepare(`SELECT * FROM knowledge_records WHERE org_id = ? AND id IN (${ph})`).all(orgId, ...linkedIds) as any[]).map(hydrateRecord);
    }

    const decision = db.prepare('SELECT * FROM decisions WHERE org_id = ? AND record_id = ?').get(orgId, record.id) as any;

    res.json({
      record,
      relationships: rels,
      linkedRecords,
      decision: decision
        ? {
            ...decision,
            participants: JSON.parse(decision.participants_json || '[]'),
            alternatives_discussed: JSON.parse(decision.alternatives_json || '[]'),
            source_chain_ids: JSON.parse(decision.source_chain_ids_json || '[]'),
          }
        : null,
    });
  });

  router.post('/records', requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const { title, content, source_type, project_id, department, importance_score } = req.body || {};

    if (typeof title !== 'string' || title.trim().length < 3 || typeof content !== 'string' || content.trim().length < 15) {
      res.status(400).json({ error: 'Title (min 3 chars) and content (min 15 chars) are required.' });
      return;
    }

    const projRow = project_id
      ? (db.prepare('SELECT id, name, department FROM projects WHERE id = ? AND org_id = ?').get(project_id, orgId) as any)
      : null;

    const now = new Date().toISOString();
    const recordId = `REC-${Date.now().toString().slice(-6)}`;
    const cleanTitle = title.trim();
    const cleanContent = content.trim();
    const recDept = typeof department === 'string' && department.trim() ? department.trim() : projRow?.department || req.user!.name;
    const recProjectName = projRow?.name || 'General Organization';
    const recProjectId = projRow?.id || 'proj-general';

    const extracted = await extractEntitiesAndKeywords(cleanTitle, cleanContent);
    const enrichedText = `${recordId} ${cleanTitle} ${recProjectName} ${recDept} ${source_type || 'document'} ${extracted.keywords.join(' ')} ${extracted.entities.join(' ')} ${cleanContent}`;
    const localVec = computeDeterministicVector(enrichedText, 256);

    // Find top 3 related records in org via cosine similarity
    const existingEmbs = db
      .prepare("SELECT record_id, vector_json FROM embeddings WHERE org_id = ? AND model = 'lexical-semantic-hash-256'")
      .all(orgId) as Array<{ record_id: string; vector_json: string }>;

    const simLinks = existingEmbs
      .map((e) => ({
        record_id: e.record_id,
        sim: cosineSimilarity(localVec, JSON.parse(e.vector_json)),
      }))
      .filter((s) => s.sim > 0.18)
      .sort((a, b) => b.sim - a.sim)
      .slice(0, 3);

    db.prepare(`
      INSERT INTO knowledge_records (
        id, org_id, title, content, source_type, author, author_id, department,
        project, project_id, created_date, updated_date, keywords_json,
        extracted_entities_json, related_record_ids_json, importance_score, historical_context
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      recordId,
      orgId,
      cleanTitle,
      cleanContent,
      String(source_type || 'document'),
      req.user!.name,
      req.user!.userId,
      recDept,
      recProjectName,
      recProjectId,
      now,
      now,
      JSON.stringify(extracted.keywords),
      JSON.stringify(extracted.entities),
      JSON.stringify(simLinks.map((s) => s.record_id)),
      Number(importance_score ?? 0.85),
      extracted.summaryContext
    );

    db.prepare(`
      INSERT INTO embeddings (id, org_id, record_id, chunk_index, chunk_text, vector_json, model, dimensions, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(`EMB-${recordId}-0`, orgId, recordId, 0, enrichedText, JSON.stringify(localVec), 'lexical-semantic-hash-256', 256, now);

    const gemVec = await generateGeminiEmbedding(enrichedText);
    if (gemVec) {
      db.prepare(`
        INSERT INTO embeddings (id, org_id, record_id, chunk_index, chunk_text, vector_json, model, dimensions, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(`EMB-${recordId}-gem`, orgId, recordId, 0, enrichedText, JSON.stringify(gemVec), 'gemini-embedding-2', gemVec.length, now);
    }

    for (const link of simLinks) {
      db.prepare('INSERT INTO relationships (id, org_id, source_id, target_id, relation_type, weight, description) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        `REL-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        orgId,
        recordId,
        link.record_id,
        'similar_to',
        Number(link.sim.toFixed(3)),
        `Semantic similarity detected during ingestion (${Math.round(link.sim * 100)}%)`
      );
    }

    db.prepare(`
      INSERT INTO activity_logs (id, org_id, user_id, user_name, action, target_id, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(`ACT-${Date.now()}`, orgId, req.user!.userId, req.user!.name, 'RECORD_CREATED', recordId, `Created ${source_type || 'document'}: ${cleanTitle}`, now);

    const created = db.prepare('SELECT * FROM knowledge_records WHERE id = ?').get(recordId);
    res.status(201).json({ record: hydrateRecord(created), detectedLinks: simLinks.length });
  });

  // ================= PROJECTS WORKSPACE =================
  router.get('/projects', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const projects = db.prepare('SELECT * FROM projects WHERE org_id = ?').all(orgId) as any[];
    const records = db.prepare('SELECT project_id, source_type FROM knowledge_records WHERE org_id = ?').all(orgId) as any[];
    const emps = db.prepare('SELECT id, name, role FROM employees WHERE org_id = ?').all(orgId) as any[];
    const empById = new Map(emps.map((e) => [e.id, e]));

    const enriched = projects.map((p) => {
      const pRecs = records.filter((r) => r.project_id === p.id);
      return {
        ...p,
        tech_stack: JSON.parse(p.tech_stack_json || '[]'),
        lead: empById.get(p.lead_id) || { name: 'Engineering Lead', role: 'Lead' },
        record_count: pRecs.length,
        meeting_count: pRecs.filter((r) => r.source_type === 'meeting').length,
        decision_count: pRecs.filter((r) => r.source_type === 'decision').length,
        incident_count: pRecs.filter((r) => r.source_type === 'problem_solution').length,
      };
    });

    res.json({ projects: enriched });
  });

  router.get('/projects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const project = db.prepare('SELECT * FROM projects WHERE id = ? AND org_id = ?').get(req.params.id, orgId) as any;
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    const timelineRecords = (
      db.prepare('SELECT * FROM knowledge_records WHERE org_id = ? AND project_id = ? ORDER BY created_date ASC').all(orgId, project.id) as any[]
    ).map(hydrateRecord);

    const decisions = (
      db.prepare('SELECT * FROM decisions WHERE org_id = ? AND project_id = ? ORDER BY decided_at ASC').all(orgId, project.id) as any[]
    ).map((d) => ({
      ...d,
      participants: JSON.parse(d.participants_json || '[]'),
      alternatives_discussed: JSON.parse(d.alternatives_json || '[]'),
      source_chain_ids: JSON.parse(d.source_chain_ids_json || '[]'),
    }));

    const authorNames = Array.from(new Set(timelineRecords.map((r) => r.author)));
    const allEmps = db.prepare('SELECT * FROM employees WHERE org_id = ?').all(orgId) as any[];
    const teamMembers = allEmps
      .filter((e) => authorNames.includes(e.name) || e.id === project.lead_id)
      .map((e) => ({ ...e, expertise: JSON.parse(e.expertise_json || '[]') }));

    // Related projects via relationships
    const recIds = timelineRecords.map((r) => r.id);
    let relatedProjects: string[] = [];
    if (recIds.length > 0) {
      const ph = recIds.map(() => '?').join(',');
      const crossRels = db
        .prepare(
          `SELECT kr.project FROM relationships r JOIN knowledge_records kr ON (kr.id = r.target_id OR kr.id = r.source_id) WHERE r.org_id = ? AND (r.source_id IN (${ph}) OR r.target_id IN (${ph})) AND kr.project_id != ?`
        )
        .all(orgId, ...recIds, ...recIds, project.id) as Array<{ project: string }>;
      relatedProjects = Array.from(new Set(crossRels.map((c) => c.project)));
    }

    res.json({
      project: { ...project, tech_stack: JSON.parse(project.tech_stack_json || '[]') },
      timeline: timelineRecords,
      decisions,
      teamMembers,
      relatedProjects,
    });
  });

  // ================= HISTORICAL DECISION INTELLIGENCE =================
  router.get('/decisions', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const project_id = String(req.query.project_id || 'all');

    let sql = 'SELECT * FROM decisions WHERE org_id = ?';
    const params: string[] = [orgId];
    if (project_id !== 'all') {
      sql += ' AND project_id = ?';
      params.push(project_id);
    }
    sql += ' ORDER BY decided_at DESC';

    const rows = db.prepare(sql).all(...params) as any[];
    const allRecs = new Map(
      (db.prepare('SELECT * FROM knowledge_records WHERE org_id = ?').all(orgId) as any[])
        .map(hydrateRecord)
        .map((r) => [r.id, r])
    );

    const hydrated = rows.map((d) => {
      const chainIds = JSON.parse(d.source_chain_ids_json || '[]') as string[];
      return {
        ...d,
        participants: JSON.parse(d.participants_json || '[]'),
        alternatives_discussed: JSON.parse(d.alternatives_json || '[]'),
        source_chain_ids: chainIds,
        source_chain: chainIds.map((id) => allRecs.get(id)).filter(Boolean),
      };
    });

    res.json({ decisions: hydrated });
  });

  // ================= KNOWLEDGE GRAPH EXPLORER =================
  router.get('/graph', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const project_id = String(req.query.project_id || 'all');
    const relation_type = String(req.query.relation_type || 'all');
    const search = String(req.query.search || '').trim().toLowerCase();
    const focus_id = String(req.query.focus_id || '');

    const allRecords = (db.prepare('SELECT * FROM knowledge_records WHERE org_id = ? ORDER BY created_date ASC').all(orgId) as any[]).map(hydrateRecord);
    const allRels = db.prepare('SELECT * FROM relationships WHERE org_id = ?').all(orgId) as any[];

    let filteredRecs = allRecords;
    if (project_id !== 'all') {
      filteredRecs = filteredRecs.filter((r) => r.project_id === project_id);
    }
    if (search) {
      const matchingIds = new Set(
        filteredRecs
          .filter(
            (r) =>
              r.id.toLowerCase().includes(search) ||
              r.title.toLowerCase().includes(search) ||
              r.author.toLowerCase().includes(search) ||
              r.project.toLowerCase().includes(search) ||
              r.extracted_entities.some((e) => e.toLowerCase().includes(search))
          )
          .map((r) => r.id)
      );
      // Include 1-hop neighbors of matching nodes so search highlights full context
      for (const rel of allRels) {
        if (matchingIds.has(rel.source_id)) matchingIds.add(rel.target_id);
        if (matchingIds.has(rel.target_id)) matchingIds.add(rel.source_id);
      }
      filteredRecs = allRecords.filter((r) => matchingIds.has(r.id));
    }

    if (focus_id) {
      const traceIds = new Set<string>([focus_id]);
      for (let hop = 0; hop < 2; hop++) {
        for (const rel of allRels) {
          if (traceIds.has(rel.source_id)) traceIds.add(rel.target_id);
          if (traceIds.has(rel.target_id)) traceIds.add(rel.source_id);
        }
      }
      filteredRecs = allRecords.filter((r) => traceIds.has(r.id));
    }

    const visibleIds = new Set(filteredRecs.map((r) => r.id));
    const filteredRels = allRels.filter(
      (r) =>
        visibleIds.has(r.source_id) &&
        visibleIds.has(r.target_id) &&
        (relation_type === 'all' || r.relation_type === relation_type)
    );

    // Deterministic layered layout grouped by Project (Y-bands) and chronological stage (X-axis)
    const projectBands = Array.from(new Set(filteredRecs.map((r) => r.project)));
    const stageOrder: Record<string, number> = {
      meeting: 0,
      email: 1,
      document: 2,
      discussion: 3,
      problem_solution: 4,
      decision: 5,
      report: 6,
    };

    const cellCounts = new Map<string, number>();
    const nodes = filteredRecs.map((rec) => {
      const bandIdx = Math.max(0, projectBands.indexOf(rec.project));
      const colIdx = stageOrder[rec.source_type] ?? 3;
      const cellKey = `${bandIdx}-${colIdx}`;
      const slot = cellCounts.get(cellKey) || 0;
      cellCounts.set(cellKey, slot + 1);

      return {
        id: rec.id,
        type: 'echoNode',
        position: {
          x: colIdx * 310 + (slot % 2) * 35,
          y: bandIdx * 420 + slot * 115,
        },
        data: {
          id: rec.id,
          title: rec.title,
          source_type: rec.source_type,
          project: rec.project,
          project_id: rec.project_id,
          author: rec.author,
          department: rec.department,
          created_date: rec.created_date,
          importance_score: rec.importance_score,
          record: rec,
        },
      };
    });

    const edges = filteredRels.map((rel) => ({
      id: rel.id,
      source: rel.source_id,
      target: rel.target_id,
      label: rel.relation_type.replace(/_/g, ' '),
      type: 'smoothstep',
      animated: rel.relation_type === 'similar_to' || rel.relation_type === 'decided_in',
      data: {
        relation_type: rel.relation_type,
        description: rel.description,
        weight: rel.weight,
      },
    }));

    const relationTypes = Array.from(new Set(allRels.map((r) => r.relation_type)));

    res.json({ nodes, edges, relationTypes, totalRecords: filteredRecs.length });
  });

  // ================= CROSS-PROJECT KNOWLEDGE DISCOVERY =================
  router.get('/discovery', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const records = (
      db
        .prepare("SELECT * FROM knowledge_records WHERE org_id = ? AND source_type IN ('problem_solution', 'decision', 'meeting') ORDER BY created_date DESC")
        .all(orgId) as any[]
    ).map(hydrateRecord);

    const embRows = db
      .prepare("SELECT record_id, vector_json FROM embeddings WHERE org_id = ? AND model = 'lexical-semantic-hash-256'")
      .all(orgId) as Array<{ record_id: string; vector_json: string }>;
    const vecMap = new Map(embRows.map((e) => [e.record_id, JSON.parse(e.vector_json) as number[]]));

    const problems = records.filter((r) => r.source_type === 'problem_solution' || r.source_type === 'meeting');
    const matches: any[] = [];

    for (const source of problems) {
      const sVec = vecMap.get(source.id);
      if (!sVec) continue;
      const candidates = records
        .filter((t) => t.project_id !== source.project_id && (t.source_type === 'problem_solution' || t.source_type === 'decision'))
        .map((target) => {
          const tVec = vecMap.get(target.id);
          const sim = tVec ? cosineSimilarity(sVec, tVec) : 0;
          const kwOverlap = source.keywords.filter((k) =>
            target.keywords.some((tk) => tk.toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(tk.toLowerCase()))
          );
          return {
            target,
            similarity: Number((sim + kwOverlap.length * 0.06).toFixed(3)),
            sharedConcepts: kwOverlap,
          };
        })
        .filter((c) => c.similarity > 0.22)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 2);

      if (candidates.length > 0) {
        matches.push({ source, crossProjectMatches: candidates });
      }
    }

    res.json({
      discoveries: matches.slice(0, 12),
      problemRecords: problems,
    });
  });

  router.post('/discovery/match', requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const { query, exclude_project_id } = req.body || {};
    if (typeof query !== 'string' || query.trim().length < 5) {
      res.status(400).json({ error: 'Provide a problem description or issue summary (at least 5 characters).' });
      return;
    }

    const hits = await hybridSearchRecords(orgId, query.trim(), { mode: 'hybrid', limit: 25 });
    const filtered = hits.filter((h) => !exclude_project_id || h.record.project_id !== exclude_project_id);

    res.json({
      matches: filtered.slice(0, 8),
    });
  });

  // ================= AI ASSISTANT (RAG) =================
  router.post('/rag/ask', requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const { question, history, project_id } = req.body || {};

    if (typeof question !== 'string' || question.trim().length < 3) {
      res.status(400).json({ error: 'Please enter a clear organizational question.' });
      return;
    }

    try {
      const answer = await runRagPipeline(
        orgId,
        question.trim(),
        Array.isArray(history) ? history : [],
        typeof project_id === 'string' && project_id !== 'all' ? project_id : undefined
      );

      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO conversations (id, org_id, user_id, question, answer_json, source_ids_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        `CONV-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        orgId,
        req.user!.userId,
        question.trim(),
        JSON.stringify(answer),
        JSON.stringify(answer.source_documents.map((s) => s.id)),
        now
      );

      db.prepare(`
        INSERT INTO search_history (id, org_id, user_id, query, mode, result_count, top_record_ids_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `SRCH-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        orgId,
        req.user!.userId,
        question.trim(),
        'rag_assistant',
        answer.source_documents.length,
        JSON.stringify(answer.source_documents.slice(0, 5).map((s) => s.id)),
        now
      );

      res.json({ answer });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  router.get('/conversations', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const rows = db
      .prepare('SELECT * FROM conversations WHERE org_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(orgId) as any[];
    res.json({
      conversations: rows.map((r) => ({
        id: r.id,
        question: r.question,
        answer: JSON.parse(r.answer_json),
        created_at: r.created_at,
      })),
    });
  });

  // ================= AI INSIGHTS =================
  router.get('/insights', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const rows = db.prepare('SELECT * FROM ai_insights WHERE org_id = ? ORDER BY created_at DESC').all(orgId) as any[];
    res.json({
      insights: rows.map((ins) => ({
        id: ins.id,
        title: ins.title,
        category: ins.category,
        impact_level: ins.impact_level,
        explanation: ins.explanation,
        supporting_evidence: JSON.parse(ins.supporting_evidence_json || '[]'),
        related_record_ids: JSON.parse(ins.related_record_ids_json || '[]'),
        suggested_action: ins.suggested_action,
        is_ai_generated: Boolean(ins.is_ai_generated),
        created_at: ins.created_at,
      })),
    });
  });

  router.post('/insights/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const generated = await generateLiveInsights(req.user!.orgId);
      res.json({ generated });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // ================= INSTITUTIONAL KNOWLEDGE PRESERVATION =================
  router.get('/preservation', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const employees = db.prepare('SELECT * FROM employees WHERE org_id = ?').all(orgId) as any[];
    const records = (db.prepare('SELECT * FROM knowledge_records WHERE org_id = ?').all(orgId) as any[]).map(hydrateRecord);
    const projects = db.prepare('SELECT * FROM projects WHERE org_id = ?').all(orgId) as any[];

    const employeeContributions = employees.map((e) => {
      const authored = records.filter((r) => r.author_id === e.id || r.author === e.name);
      const criticalDecisions = authored.filter((r) => r.source_type === 'decision' || r.source_type === 'problem_solution');
      const totalImportance = authored.reduce((sum, r) => sum + r.importance_score, 0);
      return {
        ...e,
        expertise: JSON.parse(e.expertise_json || '[]'),
        record_count: authored.length,
        critical_count: criticalDecisions.length,
        avg_importance: authored.length ? Number((totalImportance / authored.length).toFixed(2)) : 0,
        top_records: authored.slice(0, 4).map((r) => ({ id: r.id, title: r.title, source_type: r.source_type, project: r.project })),
      };
    });

    const playbooks = records.filter((r) => r.source_type === 'document' || r.source_type === 'problem_solution' || r.source_type === 'report');

    res.json({
      employeeContributions: employeeContributions.sort((a, b) => b.record_count - a.record_count),
      playbooks: playbooks.slice(0, 12),
      projects,
    });
  });

  router.post('/preservation/onboarding', requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const { project_id, custom_question } = req.body || {};
    const proj = project_id
      ? (db.prepare('SELECT id, name FROM projects WHERE id = ? AND org_id = ?').get(project_id, orgId) as any)
      : null;

    const question =
      typeof custom_question === 'string' && custom_question.trim().length > 5
        ? custom_question.trim()
        : `What essential architectural history, key decisions, past incidents, and technical lessons should a new engineer know before joining ${proj?.name || 'the engineering organization'}?`;

    try {
      const answer = await runRagPipeline(orgId, question, [], proj?.id);
      res.json({ answer, projectName: proj?.name || 'Organization-Wide' });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // ================= DOCUMENT INGESTION CENTER =================
  router.get('/ingest/documents', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const docs = db.prepare('SELECT * FROM documents WHERE org_id = ? ORDER BY uploaded_at DESC').all(orgId);
    res.json({ documents: docs });
  });

  router.post('/ingest/upload', requireAuth, upload.array('files', 10), async (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      res.status(400).json({ error: 'Please select at least one supported file (PDF, DOCX, TXT, CSV, JSON).' });
      return;
    }

    const project_id = String(req.body?.project_id || 'proj-alpha');
    const source_type = String(req.body?.source_type || 'document');
    const department = String(req.body?.department || req.user!.name);
    const proj = db.prepare('SELECT id, name, department FROM projects WHERE id = ? AND org_id = ?').get(project_id, orgId) as any;

    const results: Array<{ filename: string; status: string; record_id?: string; reason?: string; chunks?: number; links?: number }> = [];

    for (const file of files) {
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      const ext = safeName.split('.').pop()?.toLowerCase() || '';
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        results.push({ filename: safeName, status: 'rejected', reason: `Unsupported file extension .${ext}` });
        continue;
      }

      const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
      const dup = db.prepare('SELECT id, record_id FROM documents WHERE org_id = ? AND sha256 = ?').get(orgId, sha256) as any;
      if (dup) {
        results.push({ filename: safeName, status: 'duplicate', record_id: dup.record_id, reason: 'Identical file content already indexed.' });
        continue;
      }

      try {
        const extractedText = await extractDocumentText(file.buffer, safeName, file.mimetype);
        if (!extractedText || extractedText.length < 10) {
          results.push({ filename: safeName, status: 'failed', reason: 'No readable text could be extracted from file.' });
          continue;
        }

        const now = new Date().toISOString();
        const recordId = `REC-DOC-${Date.now().toString().slice(-6)}-${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
        const docId = `DOC-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex')}`;
        const title = safeName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        const chunks = chunkText(extractedText, 1200, 180);
        const nlp = await extractEntitiesAndKeywords(title, extractedText);

        const recDept = department !== req.user!.name ? department : proj?.department || 'Platform Engineering';
        const recProjName = proj?.name || 'General Organization';
        const recProjId = proj?.id || 'proj-general';

        const enriched = `${recordId} ${title} ${recProjName} ${recDept} ${nlp.keywords.join(' ')} ${nlp.entities.join(' ')} ${extractedText.slice(0, 3500)}`;
        const localVec = computeDeterministicVector(enriched, 256);

        // Relationship detection
        const existingEmbs = db
          .prepare("SELECT record_id, vector_json FROM embeddings WHERE org_id = ? AND model = 'lexical-semantic-hash-256'")
          .all(orgId) as Array<{ record_id: string; vector_json: string }>;
        const simLinks = existingEmbs
          .map((e) => ({ record_id: e.record_id, sim: cosineSimilarity(localVec, JSON.parse(e.vector_json)) }))
          .filter((s) => s.sim > 0.17)
          .sort((a, b) => b.sim - a.sim)
          .slice(0, 3);

        db.prepare(`
          INSERT INTO knowledge_records (
            id, org_id, title, content, source_type, author, author_id, department,
            project, project_id, created_date, updated_date, keywords_json,
            extracted_entities_json, related_record_ids_json, importance_score, historical_context
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          recordId,
          orgId,
          title,
          extractedText,
          source_type,
          req.user!.name,
          req.user!.userId,
          recDept,
          recProjName,
          recProjId,
          now,
          now,
          JSON.stringify(nlp.keywords),
          JSON.stringify(nlp.entities),
          JSON.stringify(simLinks.map((s) => s.record_id)),
          0.86,
          nlp.summaryContext
        );

        db.prepare(`
          INSERT INTO documents (id, org_id, record_id, filename, file_type, file_size, sha256, chunk_count, status, uploaded_by, uploaded_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(docId, orgId, recordId, safeName, ext, file.size, sha256, chunks.length, 'indexed', req.user!.name, now);

        for (let ci = 0; ci < chunks.length; ci++) {
          const cVec = computeDeterministicVector(`${title} ${chunks[ci]}`, 256);
          db.prepare(`
            INSERT INTO embeddings (id, org_id, record_id, chunk_index, chunk_text, vector_json, model, dimensions, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(`EMB-${recordId}-${ci}`, orgId, recordId, ci, chunks[ci], JSON.stringify(cVec), 'lexical-semantic-hash-256', 256, now);
        }

        const gemVec = await generateGeminiEmbedding(enriched);
        if (gemVec) {
          db.prepare(`
            INSERT INTO embeddings (id, org_id, record_id, chunk_index, chunk_text, vector_json, model, dimensions, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(`EMB-${recordId}-gem`, orgId, recordId, 0, enriched, JSON.stringify(gemVec), 'gemini-embedding-2', gemVec.length, now);
        }

        for (const link of simLinks) {
          db.prepare('INSERT INTO relationships (id, org_id, source_id, target_id, relation_type, weight, description) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
            `REL-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            orgId,
            recordId,
            link.record_id,
            'similar_to',
            Number(link.sim.toFixed(3)),
            `Auto-linked uploaded document ${safeName} (${Math.round(link.sim * 100)}% match)`
          );
        }

        db.prepare(`
          INSERT INTO activity_logs (id, org_id, user_id, user_name, action, target_id, details, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(`ACT-${Date.now()}-${crypto.randomBytes(1).toString('hex')}`, orgId, req.user!.userId, req.user!.name, 'DOCUMENT_INGESTED', recordId, `Ingested ${safeName} (${chunks.length} chunks, ${simLinks.length} links)`, now);

        results.push({ filename: safeName, status: 'indexed', record_id: recordId, chunks: chunks.length, links: simLinks.length });
      } catch (err) {
        results.push({ filename: safeName, status: 'failed', reason: err instanceof Error ? err.message : 'Extraction failed' });
      }
    }

    res.json({ results });
  });

  // ================= TIMELINE, HISTORY, EXPORT, ADMIN =================
  router.get('/timeline', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const project_id = String(req.query.project_id || 'all');
    const source_type = String(req.query.source_type || 'all');

    let sql = 'SELECT * FROM knowledge_records WHERE org_id = ?';
    const params: string[] = [orgId];
    if (project_id !== 'all') {
      sql += ' AND project_id = ?';
      params.push(project_id);
    }
    if (source_type !== 'all') {
      sql += ' AND source_type = ?';
      params.push(source_type);
    }
    sql += ' ORDER BY created_date DESC';

    const records = (db.prepare(sql).all(...params) as any[]).map(hydrateRecord);
    res.json({ records });
  });

  router.get('/history', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const searches = db.prepare('SELECT * FROM search_history WHERE org_id = ? ORDER BY created_at DESC LIMIT 50').all(orgId) as any[];
    const activities = db.prepare('SELECT * FROM activity_logs WHERE org_id = ? ORDER BY created_at DESC LIMIT 50').all(orgId) as any[];
    const conversations = db.prepare('SELECT id, question, created_at, source_ids_json FROM conversations WHERE org_id = ? ORDER BY created_at DESC LIMIT 30').all(orgId) as any[];

    res.json({
      searches: searches.map((s) => ({ ...s, top_record_ids: JSON.parse(s.top_record_ids_json || '[]') })),
      activities,
      conversations: conversations.map((c) => ({ ...c, source_ids: JSON.parse(c.source_ids_json || '[]') })),
    });
  });

  router.get('/export', requireAuth, (req: AuthenticatedRequest, res) => {
    const orgId = req.user!.orgId;
    const format = String(req.query.format || 'json');
    const records = (db.prepare('SELECT * FROM knowledge_records WHERE org_id = ? ORDER BY created_date ASC').all(orgId) as any[]).map(hydrateRecord);

    if (format === 'csv') {
      const headers = ['id', 'title', 'source_type', 'author', 'department', 'project', 'created_date', 'importance_score', 'content'];
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [headers.join(','), ...records.map((r: any) => headers.map((h) => esc(r[h])).join(','))].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="project-echo-knowledge.csv"');
      res.send(csv);
      return;
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="project-echo-knowledge.json"');
    res.json({ exported_at: new Date().toISOString(), count: records.length, records });
  });

  router.post('/admin/reseed', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    if (req.user!.orgId !== 'org-nexora') {
      res.status(403).json({ error: 'Demo dataset reset is available only in Nexora Systems workspace.' });
      return;
    }
    const result = seedDatabase(true);
    res.json({ message: 'Organizational memory reset to 80 interconnected synthetic records.', ...result });
  });

  return router;
}
