import React, { useEffect, useState } from 'react';
import { ArrowLeft, GitBranch, ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDate, formatSourceType, type DecisionRecord, type KnowledgeRecord } from '../types';
import type { AppRoute } from '../components/Layout';

interface RecordDetailResponse {
  record: KnowledgeRecord;
  relationships: Array<{ id: string; source_id: string; target_id: string; relation_type: string; weight: number; description: string }>;
  linkedRecords: KnowledgeRecord[];
  decision: DecisionRecord | null;
}

interface RecordDetailPageProps {
  recordId: string;
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function RecordDetailPage({ recordId, onNavigate }: RecordDetailPageProps) {
  const [data, setData] = useState<RecordDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    apiFetch<RecordDetailResponse>(`/api/records/${encodeURIComponent(recordId)}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load record.'))
      .finally(() => setLoading(false));
  }, [recordId]);

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-white border border-red-200 rounded-xl text-sm text-red-700">
        {error || 'Record not found.'}
      </div>
    );
  }

  const { record, relationships, linkedRecords, decision } = data;
  const linkedMap = new Map(linkedRecords.map((r) => [r.id, r]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={() => onNavigate('explorer')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Knowledge Explorer
        </button>

        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('graph', record.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <GitBranch className="w-3.5 h-3.5 text-violet-600" />
            Trace Lineage in Graph
          </button>
          <button
            onClick={() => onNavigate('assistant', `Explain the context and impact of ${record.id}: ${record.title}`)}
            className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            Ask AI About This Record
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
              <span className="font-mono text-slate-800">{record.id}</span>
              <span aria-hidden="true">·</span>
              <span>{formatSourceType(record.source_type)}</span>
              <span aria-hidden="true">·</span>
              <span>{record.project}</span>
              <span aria-hidden="true">·</span>
              <span>{record.department}</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">{record.title}</h1>
          </div>

          <div className="pt-4 border-t border-slate-100 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
            {record.content}
          </div>

          {record.historical_context && (
            <div className="pt-4 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-500 mb-1">Historical Significance</div>
              <p className="text-sm text-slate-700">{record.historical_context}</p>
            </div>
          )}

          {decision && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900">Decision Intelligence Profile</h2>
              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="font-medium text-slate-500">Triggering Problem</div>
                  <p className="mt-1 text-slate-800">{decision.trigger_problem}</p>
                </div>
                <div>
                  <div className="font-medium text-slate-500">Selected Option</div>
                  <p className="mt-1 text-slate-800">{decision.selected_option}</p>
                </div>
                <div>
                  <div className="font-medium text-slate-500">Rationale</div>
                  <p className="mt-1 text-slate-800">{decision.rationale}</p>
                </div>
                <div>
                  <div className="font-medium text-slate-500">Implementation Result</div>
                  <p className="mt-1 text-emerald-800 font-medium">{decision.implementation_result}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Metadata & Relationships Rail */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="font-display text-sm font-semibold text-slate-900">Record Metadata</h2>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Author</span>
              <span className="font-medium text-slate-900">{record.author}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Created</span>
              <span className="font-mono tabular-nums text-slate-900">{formatDate(record.created_date)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Importance Score</span>
              <span className="font-mono tabular-nums text-slate-900">{Math.round(record.importance_score * 100)}%</span>
            </div>
            <div className="py-1.5">
              <div className="text-slate-500 mb-1">Extracted Entities</div>
              <div className="text-slate-800">{record.extracted_entities.join(' · ') || 'None'}</div>
            </div>
            <div className="py-1.5 border-t border-slate-100">
              <div className="text-slate-500 mb-1">Keywords</div>
              <div className="text-slate-800">{record.keywords.join(' · ') || 'None'}</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Connected Relationships ({relationships.length})
            </h2>
            {relationships.length === 0 ? (
              <p className="text-xs text-slate-500">No linked records detected yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {relationships.map((rel) => {
                  const otherId = rel.source_id === record.id ? rel.target_id : rel.source_id;
                  const direction = rel.source_id === record.id ? 'Outgoing' : 'Incoming';
                  const other = linkedMap.get(otherId);
                  return (
                    <button
                      key={rel.id}
                      onClick={() => onNavigate('record-detail', otherId)}
                      className="w-full text-left py-2.5 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-medium text-violet-700 capitalize">
                          {direction} · {rel.relation_type.replace(/_/g, ' ')}
                        </span>
                        <span className="font-mono">{otherId}</span>
                      </div>
                      <div className="text-xs font-medium text-slate-900 mt-0.5 flex items-center justify-between gap-2">
                        <span className="line-clamp-1">{other?.title || otherId}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                      </div>
                      {rel.description && (
                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{rel.description}</div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
