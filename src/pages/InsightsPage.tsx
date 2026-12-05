import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Sparkles } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { formatDate, type AiInsight } from '../types';
import type { AppRoute } from '../components/Layout';

interface InsightsPageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function InsightsPage({ onNavigate }: InsightsPageProps) {
  const [insights, setInsights] = useState<AiInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInsights = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ insights: AiInsight[] }>('/api/insights');
      setInsights(res.insights);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInsights();
  }, []);

  const handleGenerate = async () => {
    setError(null);
    setGenerating(true);
    try {
      await apiFetch('/api/insights/generate', { method: 'POST' });
      await loadInsights();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to generate live AI insights.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            AI Organizational Insights
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Automated pattern analysis identifying repeated incidents, knowledge concentration risks, and missing documentation.
          </p>
        </div>

        <button
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 disabled:opacity-60 whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{generating ? 'Analyzing Organizational Records...' : 'Run Live Gemini Analysis'}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      {loading ? (
        <div className="grid md:grid-cols-2 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-56 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {insights.map((ins) => (
            <article key={ins.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-500">
                    {ins.category} · {ins.is_ai_generated ? 'Gemini Synthesis' : 'Database Audit'}
                  </span>
                  <span
                    className={`font-mono font-semibold uppercase ${
                      ins.impact_level === 'high'
                        ? 'text-red-700'
                        : ins.impact_level === 'medium'
                        ? 'text-amber-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {ins.impact_level} impact
                  </span>
                </div>

                <h2 className="font-display text-lg font-semibold text-slate-900">{ins.title}</h2>
                <p className="text-sm text-slate-700 leading-relaxed">{ins.explanation}</p>

                <div className="pt-3 border-t border-slate-100">
                  <div className="text-xs font-medium text-slate-500 mb-1.5">Documented Supporting Evidence</div>
                  <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                    {ins.supporting_evidence.map((ev, i) => (
                      <li key={i}>{ev}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <div className="text-xs font-medium text-violet-700 mb-1">Suggested Next Action (Recommendation)</div>
                  <p className="text-xs text-slate-800">{ins.suggested_action}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-2">
                  {ins.related_record_ids.slice(0, 4).map((rid) => (
                    <button
                      key={rid}
                      onClick={() => onNavigate('record-detail', rid)}
                      className="font-mono text-blue-600 hover:underline flex items-center gap-0.5"
                    >
                      {rid} <ArrowRight className="w-3 h-3" />
                    </button>
                  ))}
                </div>
                <span className="font-mono text-slate-400 tabular-nums">{formatDate(ins.created_at)}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
