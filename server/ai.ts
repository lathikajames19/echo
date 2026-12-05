import { GoogleGenAI, Type } from '@google/genai';
import { parse as parseCsv } from 'csv-parse/sync';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { computeDeterministicVector, cosineSimilarity, db } from './db.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function hasGeminiKey(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export interface HydratedRecord {
  id: string;
  org_id: string;
  title: string;
  content: string;
  source_type: string;
  author: string;
  author_id: string;
  department: string;
  project: string;
  project_id: string;
  created_date: string;
  updated_date: string;
  keywords: string[];
  extracted_entities: string[];
  related_record_ids: string[];
  importance_score: number;
  historical_context: string;
}

export function hydrateRecord(row: any): HydratedRecord {
  return {
    id: row.id,
    org_id: row.org_id,
    title: row.title,
    content: row.content,
    source_type: row.source_type,
    author: row.author,
    author_id: row.author_id,
    department: row.department,
    project: row.project,
    project_id: row.project_id,
    created_date: row.created_date,
    updated_date: row.updated_date,
    keywords: JSON.parse(row.keywords_json || '[]'),
    extracted_entities: JSON.parse(row.extracted_entities_json || '[]'),
    related_record_ids: JSON.parse(row.related_record_ids_json || '[]'),
    importance_score: Number(row.importance_score ?? 0.75),
    historical_context: row.historical_context || '',
  };
}

export async function generateGeminiEmbedding(text: string): Promise<number[] | null> {
  if (!hasGeminiKey()) return null;
  try {
    const ai = getAiClient();
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: text.slice(0, 8000),
    });
    const values = res.embeddings?.[0]?.values;
    if (Array.isArray(values) && values.length > 0) {
      return values;
    }
    return null;
  } catch {
    return null;
  }
}

export interface SearchFilters {
  source_type?: string;
  project_id?: string;
  department?: string;
  author_id?: string;
  date_from?: string;
  date_to?: string;
  mode?: 'hybrid' | 'semantic' | 'keyword';
  limit?: number;
}

export interface RankedSearchResult {
  record: HydratedRecord;
  score: number;
  semanticScore: number;
  keywordScore: number;
  matchedTerms: string[];
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_\-\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'were', 'was', 'are', 'have', 'has',
  'had', 'what', 'why', 'how', 'when', 'where', 'who', 'which', 'did', 'does', 'any', 'other',
  'about', 'into', 'before', 'after', 'during', 'related', 'should', 'know', 'between', 'all',
]);

export async function hybridSearchRecords(
  orgId: string,
  query: string,
  filters: SearchFilters = {}
): Promise<RankedSearchResult[]> {
  const mode = filters.mode || 'hybrid';
  const limit = Math.min(filters.limit || 20, 100);

  let sql = 'SELECT * FROM knowledge_records WHERE org_id = ?';
  const params: (string | number)[] = [orgId];

  if (filters.source_type && filters.source_type !== 'all') {
    sql += ' AND source_type = ?';
    params.push(filters.source_type);
  }
  if (filters.project_id && filters.project_id !== 'all') {
    sql += ' AND project_id = ?';
    params.push(filters.project_id);
  }
  if (filters.department && filters.department !== 'all') {
    sql += ' AND department = ?';
    params.push(filters.department);
  }
  if (filters.author_id && filters.author_id !== 'all') {
    sql += ' AND author_id = ?';
    params.push(filters.author_id);
  }
  if (filters.date_from) {
    sql += ' AND created_date >= ?';
    params.push(filters.date_from);
  }
  if (filters.date_to) {
    sql += ' AND created_date <= ?';
    params.push(filters.date_to + 'T23:59:59Z');
  }

  const rows = db.prepare(sql).all(...params) as any[];
  const records = rows.map(hydrateRecord);
  if (records.length === 0) return [];

  const trimmedQuery = query.trim();
  if (!trimmedQuery) {
    return records
      .sort((a, b) => b.created_date.localeCompare(a.created_date))
      .slice(0, limit)
      .map((record) => ({
        record,
        score: record.importance_score,
        semanticScore: record.importance_score,
        keywordScore: 0,
        matchedTerms: [],
      }));
  }

  const queryTerms = tokenize(trimmedQuery).filter((t) => !STOPWORDS.has(t));
  const queryVecLocal = computeDeterministicVector(trimmedQuery, 256);

  // Load stored embeddings for this org
  const embRows = db
    .prepare('SELECT record_id, vector_json, model FROM embeddings WHERE org_id = ?')
    .all(orgId) as Array<{ record_id: string; vector_json: string; model: string }>;

  const localVecMap = new Map<string, number[]>();
  const geminiVecMap = new Map<string, number[]>();
  for (const er of embRows) {
    const parsed = JSON.parse(er.vector_json) as number[];
    if (er.model === 'gemini-embedding-2') {
      geminiVecMap.set(er.record_id, parsed);
    } else if (!localVecMap.has(er.record_id)) {
      localVecMap.set(er.record_id, parsed);
    }
  }

  let queryVecGemini: number[] | null = null;
  if (geminiVecMap.size > 0 && mode !== 'keyword') {
    queryVecGemini = await generateGeminiEmbedding(trimmedQuery);
  }

  // Compute IDF across org corpus for BM25-style keyword scoring
  const docTokensMap = new Map<string, string[]>();
  const df = new Map<string, number>();
  let totalDocLen = 0;

  for (const rec of records) {
    const full = `${rec.id} ${rec.title} ${rec.project} ${rec.department} ${rec.keywords.join(' ')} ${rec.extracted_entities.join(' ')} ${rec.content}`;
    const toks = tokenize(full);
    docTokensMap.set(rec.id, toks);
    totalDocLen += toks.length;
    const uniq = new Set(toks);
    for (const qt of queryTerms) {
      if (uniq.has(qt)) {
        df.set(qt, (df.get(qt) || 0) + 1);
      }
    }
  }
  const avgDocLen = totalDocLen / Math.max(records.length, 1);
  const k1 = 1.5;
  const b = 0.75;

  const rawScored = records.map((rec) => {
    // 1. Semantic similarity
    let semSim = 0;
    const gemVec = geminiVecMap.get(rec.id);
    if (queryVecGemini && gemVec) {
      semSim = Math.max(0, cosineSimilarity(queryVecGemini, gemVec));
    } else {
      const localVec = localVecMap.get(rec.id) || computeDeterministicVector(`${rec.title} ${rec.content}`, 256);
      semSim = Math.max(0, cosineSimilarity(queryVecLocal, localVec));
    }

    // 2. BM25 keyword score + exact ID / title boost
    const docToks = docTokensMap.get(rec.id) || [];
    const tf = new Map<string, number>();
    for (const tok of docToks) tf.set(tok, (tf.get(tok) || 0) + 1);

    let bm25 = 0;
    const matchedTerms: string[] = [];
    const titleLower = rec.title.toLowerCase();
    const idLower = rec.id.toLowerCase();

    for (const qt of queryTerms) {
      const freq = tf.get(qt) || 0;
      if (freq > 0) {
        matchedTerms.push(qt);
        const docFreq = df.get(qt) || 0;
        const idf = Math.log(1 + (records.length - docFreq + 0.5) / (docFreq + 0.5));
        const denom = freq + k1 * (1 - b + (b * docToks.length) / Math.max(avgDocLen, 1));
        bm25 += idf * ((freq * (k1 + 1)) / denom);
      }
      if (idLower === qt) bm25 += 8.0;
      if (titleLower.includes(qt)) bm25 += 1.4;
    }

    return {
      record: rec,
      semSim,
      bm25,
      matchedTerms: Array.from(new Set(matchedTerms)),
    };
  });

  // Reciprocal Rank Fusion (RRF) for hybrid mode
  const semRanked = [...rawScored].sort((a, b) => b.semSim - a.semSim);
  const kwRanked = [...rawScored].sort((a, b) => b.bm25 - a.bm25);
  const semRankMap = new Map(semRanked.map((item, idx) => [item.record.id, idx + 1]));
  const kwRankMap = new Map(kwRanked.map((item, idx) => [item.record.id, idx + 1]));
  const maxBm25 = Math.max(...rawScored.map((r) => r.bm25), 1);

  const fused = rawScored.map((item) => {
    const normKw = item.bm25 / maxBm25;
    let finalScore = 0;
    if (mode === 'semantic') {
      finalScore = item.semSim;
    } else if (mode === 'keyword') {
      finalScore = normKw;
    } else {
      const sRank = semRankMap.get(item.record.id) || records.length;
      const kRank = kwRankMap.get(item.record.id) || records.length;
      const rrf = 1 / (60 + sRank) + (item.bm25 > 0 ? 1.25 / (60 + kRank) : 0);
      finalScore = Math.min(0.99, rrf * 28 + item.semSim * 0.28 + normKw * 0.35 + item.record.importance_score * 0.05);
    }

    return {
      record: item.record,
      score: Number(finalScore.toFixed(4)),
      semanticScore: Number(item.semSim.toFixed(4)),
      keywordScore: Number(normKw.toFixed(4)),
      matchedTerms: item.matchedTerms,
    };
  });

  // Duplicate suppression by normalized title & sort
  const seenTitles = new Set<string>();
  const deduped: RankedSearchResult[] = [];
  for (const item of fused.sort((a, b) => b.score - a.score)) {
    const normTitle = item.record.title.trim().toLowerCase();
    if (seenTitles.has(normTitle)) continue;
    seenTitles.add(normTitle);
    deduped.push(item);
    if (deduped.length >= limit) break;
  }

  return deduped;
}

export interface StructuredRagAnswer {
  insufficient_evidence: boolean;
  rewritten_query: string;
  direct_answer: string;
  historical_context: string;
  supporting_evidence: string[];
  source_documents: Array<{ id: string; title: string; source_type: string; project: string; relevance: number }>;
  related_meetings: Array<{ id: string; title: string; date: string }>;
  related_emails: Array<{ id: string; title: string; date: string }>;
  important_decisions: Array<{ id: string; title: string; summary: string }>;
  people_involved: string[];
  timeline_of_events: Array<{ date: string; record_id: string; event: string }>;
  relevant_recommendations: string[];
}

export async function runRagPipeline(
  orgId: string,
  question: string,
  history: Array<{ question: string; answer: string }> = [],
  projectFilter?: string
): Promise<StructuredRagAnswer> {
  const ai = getAiClient(); // Throws GEMINI_API_KEY_MISSING if unset

  // Step 1: Query rewriting using conversation memory if present
  let rewrittenQuery = question.trim();
  if (history.length > 0) {
    try {
      const historyContext = history
        .slice(-3)
        .map((h) => `Q: ${h.question}\nA: ${h.answer.slice(0, 220)}`)
        .join('\n');
      const rewriteResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Rewrite the follow-up question into a standalone organizational memory search query. Return ONLY the rewritten query text.\n\nConversation:\n${historyContext}\n\nFollow-up: ${question}`,
      });
      if (rewriteResp.text?.trim()) {
        rewrittenQuery = rewriteResp.text.trim();
      }
    } catch {
      rewrittenQuery = question.trim();
    }
  }

  // Step 2: Hybrid Retrieval
  const primaryHits = await hybridSearchRecords(orgId, rewrittenQuery, {
    project_id: projectFilter,
    mode: 'hybrid',
    limit: 8,
  });

  // Step 3: 1-hop Knowledge Graph Expansion
  const topIds = primaryHits.slice(0, 5).map((h) => h.record.id);
  const expandedMap = new Map<string, HydratedRecord>();
  for (const hit of primaryHits) {
    expandedMap.set(hit.record.id, hit.record);
  }

  if (topIds.length > 0) {
    const placeholders = topIds.map(() => '?').join(',');
    const edges = db
      .prepare(
        `SELECT source_id, target_id FROM relationships WHERE org_id = ? AND (source_id IN (${placeholders}) OR target_id IN (${placeholders}))`
      )
      .all(orgId, ...topIds, ...topIds) as Array<{ source_id: string; target_id: string }>;

    const neighborIds = new Set<string>();
    for (const e of edges) {
      if (!expandedMap.has(e.source_id)) neighborIds.add(e.source_id);
      if (!expandedMap.has(e.target_id)) neighborIds.add(e.target_id);
    }

    if (neighborIds.size > 0) {
      const nList = Array.from(neighborIds).slice(0, 8);
      const nPlaceholders = nList.map(() => '?').join(',');
      const neighborRows = db
        .prepare(`SELECT * FROM knowledge_records WHERE org_id = ? AND id IN (${nPlaceholders})`)
        .all(orgId, ...nList) as any[];
      for (const nr of neighborRows) {
        expandedMap.set(nr.id, hydrateRecord(nr));
      }
    }
  }

  const allContextRecords = Array.from(expandedMap.values());
  const topScore = primaryHits[0]?.score ?? 0;
  const hasKeywordOverlap = primaryHits.some((h) => h.matchedTerms.length > 0);

  // Evidence abstention gate
  if (allContextRecords.length === 0 || (topScore < 0.16 && !hasKeywordOverlap)) {
    return {
      insufficient_evidence: true,
      rewritten_query: rewrittenQuery,
      direct_answer:
        'The available organizational memory records for your organization do not contain sufficient documented evidence to answer this question reliably. Try ingesting relevant project documents or broadening your query terms.',
      historical_context: 'No matching historical meetings, emails, decisions, or reports exceeded the minimum evidence threshold.',
      supporting_evidence: [],
      source_documents: [],
      related_meetings: [],
      related_emails: [],
      important_decisions: [],
      people_involved: [],
      timeline_of_events: [],
      relevant_recommendations: ['Upload or ingest documents related to this topic in the Document Ingestion Center.'],
    };
  }

  // Fetch matching structured decisions too
  const recordIdsForDec = allContextRecords.map((r) => r.id);
  const decPlaceholders = recordIdsForDec.map(() => '?').join(',');
  const decisionRows = db
    .prepare(`SELECT * FROM decisions WHERE org_id = ? AND record_id IN (${decPlaceholders})`)
    .all(orgId, ...recordIdsForDec) as any[];

  const contextBlock = allContextRecords
    .map(
      (r) =>
        `[${r.id}] (${r.source_type.toUpperCase()} | ${r.created_date.slice(0, 10)} | Project: ${r.project} | Dept: ${r.department} | Author: ${r.author})\nTitle: ${r.title}\nEntities: ${r.extracted_entities.join(', ')}\nHistorical Context: ${r.historical_context}\nContent: ${r.content}`
    )
    .join('\n\n---\n\n');

  const decisionBlock =
    decisionRows.length > 0
      ? '\n\nSTRUCTURED DECISIONS:\n' +
        decisionRows
          .map(
            (d) =>
              `[${d.record_id}] ${d.title}\nTrigger: ${d.trigger_problem}\nSelected: ${d.selected_option}\nRationale: ${d.rationale}\nOutcome: ${d.implementation_result}`
          )
          .join('\n\n')
      : '';

  const prompt = `You are Project Echo, an enterprise Organizational Memory Intelligence Assistant.
Answer the user's question STRICTLY using ONLY the retrieved organizational records below.
Rules:
1. Never fabricate facts, dates, metrics, people, or decisions not explicitly present in the records.
2. Cite exact record IDs (e.g., REC-001, REC-066) in your direct answer, historical context, and supporting evidence.
3. If the records genuinely do not contain enough information to answer the question, set insufficient_evidence=true and explain clearly what is missing.
4. Distinguish documented historical facts from forward-looking recommendations.

User Question: ${question}
Rewritten Search Query: ${rewrittenQuery}

RETRIEVED ORGANIZATIONAL RECORDS:
${contextBlock}${decisionBlock}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You synthesize grounded enterprise answers strictly from verified organizational records and return structured JSON matching the requested schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          insufficient_evidence: { type: Type.BOOLEAN },
          direct_answer: { type: Type.STRING },
          historical_context: { type: Type.STRING },
          supporting_evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
          cited_record_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
          people_involved: { type: Type.ARRAY, items: { type: Type.STRING } },
          timeline_of_events: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                date: { type: Type.STRING },
                record_id: { type: Type.STRING },
                event: { type: Type.STRING },
              },
            },
          },
          relevant_recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'insufficient_evidence',
          'direct_answer',
          'historical_context',
          'supporting_evidence',
          'cited_record_ids',
          'people_involved',
          'timeline_of_events',
          'relevant_recommendations',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    insufficient_evidence: boolean;
    direct_answer: string;
    historical_context: string;
    supporting_evidence: string[];
    cited_record_ids: string[];
    people_involved: string[];
    timeline_of_events: Array<{ date: string; record_id: string; event: string }>;
    relevant_recommendations: string[];
  };

  const scoreById = new Map(primaryHits.map((h) => [h.record.id, h.score]));
  const citedSet = new Set(parsed.cited_record_ids || []);
  const relevantRecords = allContextRecords.filter((r) => citedSet.has(r.id) || scoreById.has(r.id));
  const sortedSources = relevantRecords
    .map((r) => ({
      id: r.id,
      title: r.title,
      source_type: r.source_type,
      project: r.project,
      created_date: r.created_date,
      content: r.content,
      relevance: scoreById.get(r.id) ?? 0.65,
    }))
    .sort((a, b) => b.relevance - a.relevance);

  return {
    insufficient_evidence: Boolean(parsed.insufficient_evidence),
    rewritten_query: rewrittenQuery,
    direct_answer: parsed.direct_answer,
    historical_context: parsed.historical_context,
    supporting_evidence: parsed.supporting_evidence || [],
    source_documents: sortedSources.slice(0, 8).map((s) => ({
      id: s.id,
      title: s.title,
      source_type: s.source_type,
      project: s.project,
      relevance: s.relevance,
    })),
    related_meetings: sortedSources
      .filter((s) => s.source_type === 'meeting')
      .map((s) => ({ id: s.id, title: s.title, date: s.created_date.slice(0, 10) })),
    related_emails: sortedSources
      .filter((s) => s.source_type === 'email')
      .map((s) => ({ id: s.id, title: s.title, date: s.created_date.slice(0, 10) })),
    important_decisions: sortedSources
      .filter((s) => s.source_type === 'decision')
      .map((s) => ({ id: s.id, title: s.title, summary: s.content.slice(0, 200) })),
    people_involved: parsed.people_involved || [],
    timeline_of_events: (parsed.timeline_of_events || []).sort((a, b) => a.date.localeCompare(b.date)),
    relevant_recommendations: parsed.relevant_recommendations || [],
  };
}

export async function extractDocumentText(buffer: Buffer, filename: string, mimetype: string): Promise<string> {
  const ext = filename.split('.').pop()?.toLowerCase() || '';

  if (ext === 'pdf' || mimetype === 'application/pdf') {
    const result = await extractText(new Uint8Array(buffer), { mergePages: true });
    return String(result.text || '').trim();
  }

  if (ext === 'docx' || mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const result = await mammoth.extractRawText({ buffer });
    return (result.value || '').trim();
  }

  if (ext === 'csv' || mimetype === 'text/csv') {
    const rows = parseCsv(buffer.toString('utf-8'), { columns: true, skip_empty_lines: true }) as Record<string, string>[];
    return rows
      .map((row) => Object.entries(row).map(([k, v]) => `${k}: ${v}`).join(' | '))
      .join('\n');
  }

  if (ext === 'json' || mimetype === 'application/json') {
    const parsed = JSON.parse(buffer.toString('utf-8'));
    return JSON.stringify(parsed, null, 2);
  }

  // TXT / Markdown / log
  return buffer.toString('utf-8').trim();
}

export async function extractEntitiesAndKeywords(title: string, content: string): Promise<{
  keywords: string[];
  entities: string[];
  summaryContext: string;
}> {
  if (hasGeminiKey()) {
    try {
      const ai = getAiClient();
      const resp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Extract keywords (max 6), named technical/people/project entities (max 8), and a 1-sentence historical context summary from this organizational record.\n\nTitle: ${title}\nContent: ${content.slice(0, 5000)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              entities: { type: Type.ARRAY, items: { type: Type.STRING } },
              summaryContext: { type: Type.STRING },
            },
            required: ['keywords', 'entities', 'summaryContext'],
          },
        },
      });
      const data = JSON.parse((resp.text ?? '{}').trim());
      if (Array.isArray(data.keywords) && Array.isArray(data.entities)) {
        return {
          keywords: data.keywords.slice(0, 8),
          entities: data.entities.slice(0, 10),
          summaryContext: String(data.summaryContext || ''),
        };
      }
    } catch {
      // Fall through to deterministic extraction if API call fails transiently during ingestion
    }
  }

  // Deterministic NLP keyword & entity extraction
  const tokens = tokenize(`${title} ${content}`).filter((t) => !STOPWORDS.has(t) && t.length > 3);
  const freq = new Map<string, number>();
  for (const t of tokens) freq.set(t, (freq.get(t) || 0) + 1);
  const topKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([w]) => w);

  const entityMatches = content.match(/\b[A-Z][a-zA-Z0-9]+(?:\s+[A-Z][a-zA-Z0-9]+){0,2}\b/g) || [];
  const uniqueEntities = Array.from(new Set(entityMatches)).slice(0, 8);

  return {
    keywords: topKeywords,
    entities: uniqueEntities,
    summaryContext: content.replace(/\s+/g, ' ').slice(0, 180) + (content.length > 180 ? '...' : ''),
  };
}

export async function generateLiveInsights(orgId: string) {
  const ai = getAiClient(); // Throws GEMINI_API_KEY_MISSING if unset

  const records = (db
    .prepare('SELECT * FROM knowledge_records WHERE org_id = ? ORDER BY created_date DESC LIMIT 45')
    .all(orgId) as any[]).map(hydrateRecord);

  if (records.length === 0) {
    throw new Error('NO_RECORDS_AVAILABLE');
  }

  const digest = records
    .map((r) => `[${r.id}] (${r.source_type}, ${r.project}, ${r.department}, Author: ${r.author}, Date: ${r.created_date.slice(0, 10)}) ${r.title} :: ${r.historical_context}`)
    .join('\n');

  const resp = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze these organizational records and identify 4 high-impact patterns: repeated technical issues, knowledge concentration risks, unresolved dependencies, or reusable cross-project solutions. Cite exact record IDs in supporting_evidence and related_record_ids. Clearly frame suggested_action as a recommendation.\n\nRECORDS:\n${digest}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            category: { type: Type.STRING },
            impact_level: { type: Type.STRING },
            explanation: { type: Type.STRING },
            supporting_evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
            related_record_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggested_action: { type: Type.STRING },
          },
          required: ['title', 'category', 'impact_level', 'explanation', 'supporting_evidence', 'related_record_ids', 'suggested_action'],
        },
      },
    },
  });

  const insights = JSON.parse((resp.text ?? '[]').trim()) as Array<{
    title: string;
    category: string;
    impact_level: string;
    explanation: string;
    supporting_evidence: string[];
    related_record_ids: string[];
    suggested_action: string;
  }>;

  const insertInsight = db.prepare(`
    INSERT INTO ai_insights (
      id, org_id, title, category, impact_level, explanation,
      supporting_evidence_json, related_record_ids_json, suggested_action, is_ai_generated, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const createdAt = new Date().toISOString();
  const saved: any[] = [];

  db.prepare('DELETE FROM ai_insights WHERE org_id = ? AND is_ai_generated = 1').run(orgId);

  for (let i = 0; i < insights.length; i++) {
    const ins = insights[i];
    const id = `INS-AI-${Date.now()}-${i}`;
    const level = ['high', 'medium', 'low'].includes(ins.impact_level.toLowerCase())
      ? ins.impact_level.toLowerCase()
      : 'medium';
    insertInsight.run(
      id,
      orgId,
      ins.title,
      ins.category,
      level,
      ins.explanation,
      JSON.stringify(ins.supporting_evidence),
      JSON.stringify(ins.related_record_ids),
      ins.suggested_action,
      1,
      createdAt
    );
    saved.push({
      id,
      org_id: orgId,
      title: ins.title,
      category: ins.category,
      impact_level: level,
      explanation: ins.explanation,
      supporting_evidence: ins.supporting_evidence,
      related_record_ids: ins.related_record_ids,
      suggested_action: ins.suggested_action,
      is_ai_generated: true,
      created_at: createdAt,
    });
  }

  return saved;
}
