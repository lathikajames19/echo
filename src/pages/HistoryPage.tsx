import React, { useEffect, useState } from 'react';
import { ArrowRight, History, Search } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDate } from '../types';
import type { AppRoute } from '../components/Layout';

interface HistoryResponse {
  searches: Array<{
    id: string;
    query: string;
    mode: string;
    result_count: number;
    top_record_ids: string[];
    created_at: string;
  }>;
  activities: Array<{
    id: string;
    user_name: string;
    action: string;
    target_id: string;
    details: string;
    created_at: string;
  }>;
  conversations: Array<{
    id: string;
    question: string;
    source_ids: string[];
    created_at: string;
  }>;
}

interface HistoryPageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function HistoryPage({ onNavigate }: HistoryPageProps) {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<HistoryResponse>('/api/history')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          Search History & Audit Trail
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Replay past organizational searches, AI assistant queries, and ingestion events.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <Search className="w-4 h-4 text-blue-600" />
            <h2 className="font-display text-base font-semibold text-slate-900">Recent Queries</h2>
          </div>
          {!data || data.searches.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No searches recorded yet. Query the AI Assistant or Knowledge Explorer to build history.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.searches.map((s) => (
                <div key={s.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{s.query}</div>
                    <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      {s.mode} · {s.result_count} hits · {formatDate(s.created_at)}
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      onNavigate(s.mode === 'rag_assistant' ? 'assistant' : 'explorer', s.query)
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline shrink-0"
                  >
                    Replay <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <h2 className="font-display text-base font-semibold text-slate-900">Workspace Activity Log</h2>
          </div>
          {!data || data.activities.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No workspace events logged yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.activities.map((act) => (
                <div key={act.id} className="p-4 text-xs">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="font-mono font-semibold text-slate-700">{act.action}</span>
                    <span className="font-mono tabular-nums">{formatDate(act.created_at)}</span>
                  </div>
                  <div className="text-sm text-slate-900 mt-1">{act.details}</div>
                  <div className="text-slate-500 mt-0.5">By {act.user_name} · Target {act.target_id}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
