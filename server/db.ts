import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface DbUser {
  id: string;
  org_id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'admin' | 'architect' | 'member';
  department: string;
  title: string;
  avatar_url: string;
  created_at: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'echo.db');

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    domain TEXT NOT NULL,
    industry TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    department TEXT NOT NULL DEFAULT 'Engineering',
    title TEXT NOT NULL DEFAULT 'Engineer',
    avatar_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS departments (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    name TEXT NOT NULL,
    lead_id TEXT NOT NULL,
    focus TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS employees (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL,
    department TEXT NOT NULL,
    tenure_years REAL NOT NULL,
    status TEXT NOT NULL,
    expertise_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    department TEXT NOT NULL,
    lead_id TEXT NOT NULL,
    status TEXT NOT NULL,
    start_date TEXT NOT NULL,
    summary TEXT NOT NULL,
    tech_stack_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS knowledge_records (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    source_type TEXT NOT NULL,
    author TEXT NOT NULL,
    author_id TEXT NOT NULL,
    department TEXT NOT NULL,
    project TEXT NOT NULL,
    project_id TEXT NOT NULL,
    created_date TEXT NOT NULL,
    updated_date TEXT NOT NULL,
    keywords_json TEXT NOT NULL,
    extracted_entities_json TEXT NOT NULL,
    related_record_ids_json TEXT NOT NULL,
    importance_score REAL NOT NULL DEFAULT 0.75,
    historical_context TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    record_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    chunk_count INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'indexed',
    uploaded_by TEXT NOT NULL,
    uploaded_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS embeddings (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    record_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL DEFAULT 0,
    chunk_text TEXT NOT NULL,
    vector_json TEXT NOT NULL,
    model TEXT NOT NULL,
    dimensions INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS relationships (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    source_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    relation_type TEXT NOT NULL,
    weight REAL NOT NULL DEFAULT 0.8,
    description TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS decisions (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    record_id TEXT NOT NULL,
    title TEXT NOT NULL,
    project_id TEXT NOT NULL,
    project TEXT NOT NULL,
    decided_at TEXT NOT NULL,
    participants_json TEXT NOT NULL,
    trigger_problem TEXT NOT NULL,
    alternatives_json TEXT NOT NULL,
    selected_option TEXT NOT NULL,
    rationale TEXT NOT NULL,
    expected_outcomes TEXT NOT NULL,
    implementation_result TEXT NOT NULL,
    status TEXT NOT NULL,
    source_chain_ids_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS search_history (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    query TEXT NOT NULL,
    mode TEXT NOT NULL,
    result_count INTEGER NOT NULL,
    top_record_ids_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    question TEXT NOT NULL,
    answer_json TEXT NOT NULL,
    source_ids_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_insights (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    impact_level TEXT NOT NULL,
    explanation TEXT NOT NULL,
    supporting_evidence_json TEXT NOT NULL,
    related_record_ids_json TEXT NOT NULL,
    suggested_action TEXT NOT NULL,
    is_ai_generated INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    action TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_kr_org_date ON knowledge_records(org_id, created_date DESC);
  CREATE INDEX IF NOT EXISTS idx_kr_org_project ON knowledge_records(org_id, project_id);
  CREATE INDEX IF NOT EXISTS idx_kr_org_type ON knowledge_records(org_id, source_type);
  CREATE INDEX IF NOT EXISTS idx_rel_org_src ON relationships(org_id, source_id);
  CREATE INDEX IF NOT EXISTS idx_rel_org_tgt ON relationships(org_id, target_id);
  CREATE INDEX IF NOT EXISTS idx_emb_org_rec ON embeddings(org_id, record_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_org_hash ON documents(org_id, sha256);
`);

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

// Deterministic 256-dim semantic feature hashing vector so every record has a fast vector representation immediately,
// augmented with Gemini `gemini-embedding-2` whenever API calls run.
export function computeDeterministicVector(text: string, dims = 256): number[] {
  const vec = new Float64Array(dims);
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9_\-\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);

  const addFeature = (token: string, weight: number) => {
    const hash = crypto.createHash('sha256').update(token).digest();
    const idx1 = hash.readUInt16BE(0) % dims;
    const idx2 = hash.readUInt16BE(2) % dims;
    const sign1 = (hash[4] & 1) === 0 ? 1 : -1;
    const sign2 = (hash[5] & 1) === 0 ? 1 : -1;
    vec[idx1] += sign1 * weight;
    vec[idx2] += sign2 * weight * 0.7;
  };

  for (let i = 0; i < normalized.length; i++) {
    const tok = normalized[i];
    addFeature(tok, 1.0);
    if (tok.length >= 4) {
      addFeature(`stem:${tok.slice(0, 4)}`, 0.55);
    }
    if (i + 1 < normalized.length) {
      addFeature(`bg:${tok}_${normalized[i + 1]}`, 0.85);
    }
  }

  let norm = 0;
  for (let i = 0; i < dims; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  return Array.from(vec, (v) => Number((v / norm).toFixed(6)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

export function chunkText(text: string, maxChars = 1200, overlap = 180): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return [cleaned];
  const chunks: string[] = [];
  let start = 0;
  while (start < cleaned.length) {
    const end = Math.min(start + maxChars, cleaned.length);
    chunks.push(cleaned.slice(start, end));
    if (end >= cleaned.length) break;
    start += maxChars - overlap;
  }
  return chunks;
}

export function seedDatabase(forceReset = false): { seeded: boolean; records: number } {
  const existingCountRow = db.prepare('SELECT COUNT(*) as cnt FROM knowledge_records WHERE org_id = ?').get('org-nexora') as { cnt: number };
  if (existingCountRow.cnt > 0 && !forceReset) {
    return { seeded: false, records: existingCountRow.cnt };
  }

  const datasetDir = path.resolve(process.cwd(), 'dataset');
  const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(path.join(datasetDir, file), 'utf-8')) as T;

  const orgs = readJson<any[]>('organizations.json');
  const depts = readJson<any[]>('departments.json');
  const emps = readJson<any[]>('employees.json');
  const projs = readJson<any[]>('projects.json');
  const records = readJson<any[]>('knowledge_records.json');
  const decs = readJson<any[]>('decisions.json');
  const rels = readJson<any[]>('relationships.json');

  db.exec('BEGIN TRANSACTION');
  try {
    if (forceReset) {
      for (const tbl of [
        'activity_logs',
        'ai_insights',
        'conversations',
        'search_history',
        'decisions',
        'relationships',
        'embeddings',
        'documents',
        'knowledge_records',
        'projects',
        'employees',
        'departments',
      ]) {
        db.prepare(`DELETE FROM ${tbl} WHERE org_id = ?`).run('org-nexora');
      }
    }

    const insertOrg = db.prepare('INSERT OR REPLACE INTO organizations (id, name, domain, industry, created_at) VALUES (?, ?, ?, ?, ?)');
    for (const o of orgs) insertOrg.run(o.id, o.name, o.domain, o.industry, o.created_at);

    const insertDept = db.prepare('INSERT OR REPLACE INTO departments (id, org_id, name, lead_id, focus) VALUES (?, ?, ?, ?, ?)');
    for (const d of depts) insertDept.run(d.id, d.org_id, d.name, d.lead_id, d.focus);

    const insertEmp = db.prepare('INSERT OR REPLACE INTO employees (id, org_id, name, email, role, department, tenure_years, status, expertise_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const e of emps) {
      insertEmp.run(e.id, e.org_id, e.name, e.email, e.role, e.department, e.tenure_years, e.status, JSON.stringify(e.expertise));
    }

    const insertProj = db.prepare('INSERT OR REPLACE INTO projects (id, org_id, name, code, department, lead_id, status, start_date, summary, tech_stack_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const p of projs) {
      insertProj.run(p.id, p.org_id, p.name, p.code, p.department, p.lead_id, p.status, p.start_date, p.summary, JSON.stringify(p.tech_stack));
    }

    const insertRec = db.prepare(`
      INSERT OR REPLACE INTO knowledge_records (
        id, org_id, title, content, source_type, author, author_id, department,
        project, project_id, created_date, updated_date, keywords_json,
        extracted_entities_json, related_record_ids_json, importance_score, historical_context
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertEmb = db.prepare(`
      INSERT OR REPLACE INTO embeddings (
        id, org_id, record_id, chunk_index, chunk_text, vector_json, model, dimensions, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of records) {
      insertRec.run(
        r.id,
        r.org_id,
        r.title,
        r.content,
        r.source_type,
        r.author,
        r.author_id,
        r.department,
        r.project,
        r.project_id,
        r.created_date,
        r.updated_date,
        JSON.stringify(r.keywords),
        JSON.stringify(r.extracted_entities),
        JSON.stringify(r.related_record_ids),
        r.importance_score,
        r.historical_context
      );

      const enrichedText = `${r.id} ${r.title} ${r.project} ${r.department} ${r.source_type} ${r.keywords.join(' ')} ${r.extracted_entities.join(' ')} ${r.content}`;
      const vec = computeDeterministicVector(enrichedText, 256);
      insertEmb.run(
        `EMB-${r.id}-0`,
        r.org_id,
        r.id,
        0,
        enrichedText,
        JSON.stringify(vec),
        'lexical-semantic-hash-256',
        256,
        r.created_date
      );
    }

    const insertRel = db.prepare('INSERT OR REPLACE INTO relationships (id, org_id, source_id, target_id, relation_type, weight, description) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const rel of rels) {
      insertRel.run(rel.id, rel.org_id, rel.source_id, rel.target_id, rel.relation_type, rel.weight, rel.description);
    }

    const insertDec = db.prepare(`
      INSERT OR REPLACE INTO decisions (
        id, org_id, record_id, title, project_id, project, decided_at, participants_json,
        trigger_problem, alternatives_json, selected_option, rationale, expected_outcomes,
        implementation_result, status, source_chain_ids_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const d of decs) {
      insertDec.run(
        d.id,
        d.org_id,
        d.record_id,
        d.title,
        d.project_id,
        d.project,
        d.decided_at,
        JSON.stringify(d.participants),
        d.trigger_problem,
        JSON.stringify(d.alternatives_discussed),
        d.selected_option,
        d.rationale,
        d.expected_outcomes,
        d.implementation_result,
        d.status,
        JSON.stringify(d.source_chain_ids)
      );
    }

    // Seed baseline AI insights computed from real dataset relationships
    const insertInsight = db.prepare(`
      INSERT OR REPLACE INTO ai_insights (
        id, org_id, title, category, impact_level, explanation,
        supporting_evidence_json, related_record_ids_json, suggested_action, is_ai_generated, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const baselineInsights = [
      {
        id: 'INS-001',
        title: 'Recurring Database Connection Pool Exhaustion Across Projects',
        category: 'Repeated Technical Issue',
        impact_level: 'high',
        explanation: 'Both Project Alpha (April 2025) and Project Beta (June 2025) experienced production outages caused by unbounded container connection pools saturating database limits.',
        evidence: ['REC-003: Alpha mongos 3,900 socket saturation', 'REC-006: Beta INC-2025-0618 14-minute 503 outage', 'REC-059: Reused Alpha pooling fix via PgBouncer'],
        records: ['REC-003', 'REC-018', 'REC-056', 'REC-006', 'REC-059', 'REC-069'],
        action: 'Enforce Terraform/Helm Service Template v4 connection ceiling checks in CI/CD before deploying new microservices.',
      },
      {
        id: 'INS-002',
        title: 'High Knowledge Concentration Risk in Payments & Security Modules',
        category: 'Knowledge Concentration',
        impact_level: 'high',
        explanation: 'Senior Identity Engineer Claire Dupont authored key OAuth2 grace-window specifications prior to departing, and Hannah Brooks (transitioning) holds critical Stripe webhook retry history.',
        evidence: ['REC-025: Claire Dupont departure handoff email', 'REC-039: Security continuity manual', 'REC-027 / REC-063: Hannah Brooks webhook incident documentation'],
        records: ['REC-025', 'REC-039', 'REC-078', 'REC-027', 'REC-063'],
        action: 'Pair two secondary maintainers on Project Delta webhook workers and schedule quarterly Auth walkthroughs.',
      },
      {
        id: 'INS-003',
        title: 'Synchronous Downstream API Calls Triggering Webhook Retry Storms',
        category: 'Architectural Anti-Pattern',
        impact_level: 'medium',
        explanation: 'Calling third-party tax services synchronously inside webhook HTTP handlers amplified latency into duplicate invoice settlements before async outbox decoupling.',
        evidence: ['REC-012: 18,000 queued retry events', 'REC-041: Webhook Inbox + BullMQ guide', 'REC-073: ADR-008 zero duplicates across 2.4M events'],
        records: ['REC-012', 'REC-027', 'REC-041', 'REC-053', 'REC-073'],
        action: 'Audit all external webhook handlers across departments to confirm HTTP 202 fast-ack + durable unique-constraint inbox.',
      },
      {
        id: 'INS-004',
        title: 'Cross-Department Onboarding Gap Around Polyglot Persistence',
        category: 'Undocumented Onboarding Friction',
        impact_level: 'medium',
        explanation: 'New Project Alpha hires repeatedly questioned why relational billing stays in PostgreSQL while memory payloads run in MongoDB until ADR-001 was linked into onboarding.',
        evidence: ['REC-019: Rachel Kim onboarding request', 'REC-033: Project Alpha onboarding handbook', 'REC-066: ADR-001 rationale'],
        records: ['REC-019', 'REC-033', 'REC-066', 'REC-076'],
        action: 'Make Project Memory Onboarding Briefs mandatory Day-1 reading for engineers joining stabilized systems.',
      },
    ];
    for (const ins of baselineInsights) {
      insertInsight.run(
        ins.id,
        'org-nexora',
        ins.title,
        ins.category,
        ins.impact_level,
        ins.explanation,
        JSON.stringify(ins.evidence),
        JSON.stringify(ins.records),
        ins.action,
        0,
        '2026-06-15T10:00:00Z'
      );
    }

    // Seed default demo user for Nexora Systems
    const existingDemo = db.prepare('SELECT id FROM users WHERE email = ?').get('elena.vance@nexora.io');
    if (!existingDemo) {
      db.prepare(`
        INSERT INTO users (id, org_id, name, email, password_hash, role, department, title, avatar_url, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        'usr-elena',
        'org-nexora',
        'Elena Vance',
        'elena.vance@nexora.io',
        hashPassword('EchoAdmin2026!'),
        'admin',
        'Platform Engineering',
        'VP of Engineering',
        '/src/assets/images/avatar_elena_vance_1796483553980.jpg',
        '2025-01-10T09:00:00Z'
      );
    }

    db.prepare(`
      INSERT INTO activity_logs (id, org_id, user_id, user_name, action, target_id, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `ACT-${Date.now()}`,
      'org-nexora',
      'usr-elena',
      'Elena Vance',
      'DATASET_INITIALIZED',
      'org-nexora',
      `Indexed ${records.length} organizational records, ${decs.length} decisions, and ${rels.length} graph relationships.`,
      new Date().toISOString()
    );

    db.exec('COMMIT');
    return { seeded: true, records: records.length };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

seedDatabase(false);
