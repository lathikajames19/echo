import React, { useEffect, useState } from 'react';
import { Bot, Send, AlertCircle, FileText, GitBranch, Users, Calendar, Lightbulb } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { ProjectSummary, StructuredRagAnswer } from '../types';
import type { AppRoute } from '../components/Layout';

interface ConversationTurn {
  question: string;
  answer: StructuredRagAnswer;
  timestamp: string;
}

const DEMO_QUESTIONS = [
  'Why did Project Alpha change its database architecture?',
  'Did any other project face a similar problem?',
  'What solution was implemented for the authentication failure?',
  'Summarize all decisions related to the payment module.',
  'What knowledge should a new employee know before joining Project Alpha?',
  'Who originally identified the API performance issue?',
];

interface AssistantPageProps {
  initialQuestion?: string;
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function AssistantPage({ initialQuestion, onNavigate }: AssistantPageProps) {
  const [question, setQuestion] = useState(initialQuestion || '');
  const [projectFilter, setProjectFilter] = useState('all');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ projects: ProjectSummary[] }>('/api/projects')
      .then((res) => setProjects(res.projects))
      .catch(() => {});
    apiFetch<{ conversations: Array<{ question: string; answer: StructuredRagAnswer; created_at: string }> }>('/api/conversations')
      .then((res) => {
        if (res.conversations.length > 0) {
          setTurns(
            res.conversations
              .slice(0, 4)
              .reverse()
              .map((c) => ({
                question: c.question,
                answer: c.answer,
                timestamp: c.created_at,
              }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const askQuestion = async (qText: string) => {
    const clean = qText.trim();
    if (!clean || loading) return;
    setError(null);
    setLoading(true);
    setQuestion('');

    try {
      const historyPayload = turns.slice(-3).map((t) => ({
        question: t.question,
        answer: t.answer.direct_answer,
      }));
      const res = await apiFetch<{ answer: StructuredRagAnswer }>('/api/rag/ask', {
        method: 'POST',
        body: JSON.stringify({
          question: clean,
          project_id: projectFilter,
          history: historyPayload,
        }),
      });
      setTurns((prev) => [
        ...prev,
        { question: clean, answer: res.answer, timestamp: new Date().toISOString() },
      ]);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to reach AI retrieval service.');
      }
      setQuestion(clean);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askQuestion(question);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            AI Organizational Memory Assistant
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Hybrid vector + BM25 retrieval with 1-hop knowledge graph expansion and verified source citations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap">Project Scope:</label>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Prompt Bar */}
      <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about past decisions, technical incidents, project history, or solutions..."
            className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={loading || question.trim().length < 3}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>{loading ? 'Retrieving & Synthesizing...' : 'Ask Echo'}</span>
          </button>
        </form>

        <div>
          <div className="text-xs font-medium text-slate-500 mb-2">Recommended Organizational Queries</div>
          <div className="flex flex-wrap gap-2">
            {DEMO_QUESTIONS.map((dq) => (
              <button
                key={dq}
                type="button"
                disabled={loading}
                onClick={() => askQuestion(dq)}
                className="text-left px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded-lg transition-colors"
              >
                {dq}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-medium">Unable to synthesize AI response</div>
            <div className="text-xs mt-1">{error}</div>
          </div>
        </div>
      )}

      {loading && (
        <div className="p-6 bg-white border border-slate-200 rounded-xl space-y-3 animate-pulse">
          <div className="h-4 w-48 bg-slate-200 rounded" />
          <div className="h-4 w-full bg-slate-100 rounded" />
          <div className="h-4 w-5/6 bg-slate-100 rounded" />
        </div>
      )}

      {/* Conversation Responses */}
      {turns.length === 0 && !loading && (
        <div className="p-10 bg-white border border-slate-200 rounded-xl text-center space-y-2">
          <Bot className="w-8 h-8 text-violet-600 mx-auto" />
          <h2 className="font-display text-base font-semibold text-slate-900">Ready to query institutional memory</h2>
          <p className="text-sm text-slate-500 max-w-lg mx-auto">
            Select a demonstration question above or ask your own question. Every answer cites verified meetings, emails, decisions, and reports.
          </p>
        </div>
      )}

      <div className="space-y-8">
        {[...turns].reverse().map((turn, idx) => {
          const ans = turn.answer;
          return (
            <article key={idx} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {/* Question Header */}
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900">{turn.question}</h2>
                <div className="text-xs text-slate-500 font-mono shrink-0">
                  Query: {ans.rewritten_query.slice(0, 60)}
                </div>
              </div>

              <div className="p-6 space-y-6">
                {ans.insufficient_evidence && (
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                    Evidence Guardrail Triggered: Available organizational records did not meet the verification threshold. No history was fabricated.
                  </div>
                )}

                {/* 1. Direct Answer & 2. Historical Context */}
                <div className="grid lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 space-y-4">
                    <div>
                      <div className="text-xs font-medium text-blue-700 mb-1">1. Direct Answer</div>
                      <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-line">{ans.direct_answer}</p>
                    </div>
                    <div className="pt-4 border-t border-slate-100">
                      <div className="text-xs font-medium text-slate-500 mb-1">2. Historical Context</div>
                      <p className="text-sm text-slate-700 leading-relaxed">{ans.historical_context}</p>
                    </div>
                    {ans.supporting_evidence.length > 0 && (
                      <div className="pt-4 border-t border-slate-100">
                        <div className="text-xs font-medium text-slate-500 mb-2">3. Supporting Evidence</div>
                        <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                          {ans.supporting_evidence.map((ev, i) => (
                            <li key={i}>{ev}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Right Evidence Rail: People, Recommendations */}
                  <div className="space-y-5 lg:border-l lg:border-slate-100 lg:pl-6">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2">
                        <Users className="w-3.5 h-3.5" />
                        <span>8. People Involved</span>
                      </div>
                      <div className="text-sm text-slate-800">
                        {ans.people_involved.length > 0 ? ans.people_involved.join(' · ') : 'None cited'}
                      </div>
                    </div>

                    {ans.relevant_recommendations.length > 0 && (
                      <div className="pt-4 border-t border-slate-100">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-violet-700 mb-2">
                          <Lightbulb className="w-3.5 h-3.5" />
                          <span>10. Recommendations (AI Synthesis)</span>
                        </div>
                        <ul className="space-y-1.5 text-xs text-slate-700">
                          {ans.relevant_recommendations.map((rec, i) => (
                            <li key={i} className="leading-relaxed">• {rec}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. Source Documents + 5/6/7 Related Meetings, Emails, Decisions */}
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-slate-200">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2">
                      <FileText className="w-3.5 h-3.5" />
                      <span>4. Source Documents ({ans.source_documents.length})</span>
                    </div>
                    <div className="space-y-1.5">
                      {ans.source_documents.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => onNavigate('record-detail', s.id)}
                          className="w-full text-left p-2 bg-slate-50 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <div className="text-xs font-medium text-slate-900 line-clamp-1">{s.title}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {s.id} · {s.project} · {Math.round(s.relevance * 100)}%
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-500 mb-2">
                      5. Related Meetings ({ans.related_meetings.length})
                    </div>
                    {ans.related_meetings.length === 0 ? (
                      <div className="text-xs text-slate-400">No direct meetings cited</div>
                    ) : (
                      <div className="space-y-1.5">
                        {ans.related_meetings.map((m) => (
                          <button
                            key={m.id}
                            onClick={() => onNavigate('record-detail', m.id)}
                            className="w-full text-left p-2 bg-slate-50 hover:bg-blue-50 rounded-lg"
                          >
                            <div className="text-xs font-medium text-slate-900 line-clamp-1">{m.title}</div>
                            <div className="text-[11px] text-slate-500 font-mono">{m.id} · {m.date}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-500 mb-2">
                      6. Related Emails ({ans.related_emails.length})
                    </div>
                    {ans.related_emails.length === 0 ? (
                      <div className="text-xs text-slate-400">No direct emails cited</div>
                    ) : (
                      <div className="space-y-1.5">
                        {ans.related_emails.map((em) => (
                          <button
                            key={em.id}
                            onClick={() => onNavigate('record-detail', em.id)}
                            className="w-full text-left p-2 bg-slate-50 hover:bg-blue-50 rounded-lg"
                          >
                            <div className="text-xs font-medium text-slate-900 line-clamp-1">{em.title}</div>
                            <div className="text-[11px] text-slate-500 font-mono">{em.id} · {em.date}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2">
                      <GitBranch className="w-3.5 h-3.5" />
                      <span>7. Important Decisions ({ans.important_decisions.length})</span>
                    </div>
                    {ans.important_decisions.length === 0 ? (
                      <div className="text-xs text-slate-400">No formal ADRs cited</div>
                    ) : (
                      <div className="space-y-1.5">
                        {ans.important_decisions.map((d) => (
                          <button
                            key={d.id}
                            onClick={() => onNavigate('record-detail', d.id)}
                            className="w-full text-left p-2 bg-slate-50 hover:bg-blue-50 rounded-lg"
                          >
                            <div className="text-xs font-medium text-slate-900 line-clamp-1">{d.title}</div>
                            <div className="text-[11px] text-slate-500 font-mono">{d.id}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* 9. Timeline of Events */}
                {ans.timeline_of_events.length > 0 && (
                  <div className="pt-5 border-t border-slate-200">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-3">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>9. Chronological Timeline of Events</span>
                    </div>
                    <div className="space-y-2">
                      {ans.timeline_of_events.map((ev, i) => (
                        <div key={i} className="flex items-baseline gap-3 text-xs">
                          <span className="font-mono text-slate-500 shrink-0 tabular-nums">{ev.date}</span>
                          <button
                            onClick={() => onNavigate('record-detail', ev.record_id)}
                            className="font-mono text-blue-600 hover:underline shrink-0"
                          >
                            {ev.record_id}
                          </button>
                          <span className="text-slate-800">{ev.event}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
