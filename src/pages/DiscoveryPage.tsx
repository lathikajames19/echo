import React, { useEffect, useState } from 'react';
import { ArrowRight, Compass, Search } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDate, formatSourceType, type KnowledgeRecord, type RankedSearchResult } from '../types';
import type { AppRoute } from '../components/Layout';

interface DiscoveryPair {
  source: KnowledgeRecord;
  crossProjectMatches: Array<{
    target: KnowledgeRecord;
    similarity: number;
    sharedConcepts: string[];
  }>;
}

interface DiscoveryPageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function DiscoveryPage({ onNavigate }: DiscoveryPageProps) {
  const [discoveries, setDiscoveries] = useState<DiscoveryPair[]>([]);
  const [problemInput, setProblemInput] = useState('');
  const [customMatches, setCustomMatches] = useState<RankedSearchResult[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [matching, setMatching] = useState(false);

  useEffect(() => {
    apiFetch<{ discoveries: DiscoveryPair[] }>('/api/discovery')
      .then((res) => setDiscoveries(res.discoveries))
      .finally(() => setLoading(false));
  }, []);

  const handleMatchIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problemInput.trim().length < 5) return;
    setMatching(true);
    try {
      const res = await apiFetch<{ matches: RankedSearchResult[] }>('/api/discovery/match', {
        method: 'POST',
        body: JSON.stringify({ query: problemInput.trim() }),
      });
      setCustomMatches(res.matches);
    } finally {
      setMatching(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          Cross-Project Knowledge Discovery
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Detect recurring technical issues across projects and reuse verified historical solutions.
        </p>
      </div>

      {/* Interactive Problem-to-Solution Matcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-blue-600" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Find Reusable Solutions for a Current Issue
          </h2>
        </div>
        <form onSubmit={handleMatchIssue} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={problemInput}
              onChange={(e) => setProblemInput(e.target.value)}
              placeholder="Describe a current bottleneck (e.g., database connection pool exhaustion under Kubernetes burst)..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={matching || problemInput.trim().length < 5}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            {matching ? 'Scanning Cross-Project Memory...' : 'Discover Historical Solutions'}
          </button>
        </form>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => setProblemInput('Kubernetes service pods exhausting database max_connections during batch traffic')}
            className="px-3 py-1 bg-slate-100 hover:bg-blue-50 text-slate-700 rounded-md"
          >
            Sample: DB connection pool exhaustion
          </button>
          <button
            type="button"
            onClick={() => setProblemInput('Concurrent mobile API requests triggering refresh token reuse lockouts')}
            className="px-3 py-1 bg-slate-100 hover:bg-blue-50 text-slate-700 rounded-md"
          >
            Sample: OAuth refresh race condition
          </button>
          <button
            type="button"
            onClick={() => setProblemInput('Duplicate billing entries when payment webhooks retry after timeout')}
            className="px-3 py-1 bg-slate-100 hover:bg-blue-50 text-slate-700 rounded-md"
          >
            Sample: Webhook retry duplicate charges
          </button>
        </div>

        {customMatches && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="text-xs font-medium text-slate-500">
              Historical Matches Found ({customMatches.length})
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              {customMatches.map((m) => (
                <button
                  key={m.record.id}
                  onClick={() => onNavigate('record-detail', m.record.id)}
                  className="text-left p-4 border border-slate-200 rounded-lg hover:border-blue-300 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono text-blue-700">{m.record.id} · {m.record.project}</span>
                    <span className="font-mono tabular-nums text-emerald-700">
                      Similarity {Math.round(m.score * 100)}%
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 mt-1">{m.record.title}</div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{m.record.content}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Automatically Discovered Cross-Project Pairs */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Automatically Discovered Cross-Project Relationships
        </h2>
        {loading ? (
          <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
        ) : (
          <div className="space-y-4">
            {discoveries.map((pair) => (
              <div key={pair.source.id} className="bg-white border border-slate-200 rounded-xl p-6 grid lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5">
                  <div className="text-xs text-slate-500 font-mono">
                    {pair.source.id} · {pair.source.project} · {formatDate(pair.source.created_date)}
                  </div>
                  <button
                    onClick={() => onNavigate('record-detail', pair.source.id)}
                    className="text-left text-base font-semibold text-slate-900 hover:text-blue-600 mt-1 block"
                  >
                    {pair.source.title}
                  </button>
                  <div className="text-xs text-slate-500 mt-1">{formatSourceType(pair.source.source_type)}</div>
                  <p className="text-xs text-slate-600 mt-2 line-clamp-3">{pair.source.content}</p>
                </div>

                <div className="lg:col-span-7 lg:border-l lg:border-slate-100 lg:pl-6 space-y-3">
                  <div className="text-xs font-medium text-violet-700">
                    Related Historical Solutions in Other Projects
                  </div>
                  {pair.crossProjectMatches.map((m) => (
                    <button
                      key={m.target.id}
                      onClick={() => onNavigate('record-detail', m.target.id)}
                      className="w-full text-left p-4 bg-slate-50 hover:bg-blue-50/70 rounded-lg transition-colors flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono text-slate-800">{m.target.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-blue-700">{m.target.project}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-emerald-700">
                            {Math.round(m.similarity * 100)}% overlap
                          </span>
                        </div>
                        <div className="text-sm font-medium text-slate-900 mt-1">{m.target.title}</div>
                        {m.sharedConcepts.length > 0 && (
                          <div className="text-[11px] text-slate-500 mt-1">
                            Shared concepts: {m.sharedConcepts.join(' · ')}
                          </div>
                        )}
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
