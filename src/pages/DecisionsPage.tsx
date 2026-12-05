import React, { useEffect, useState } from 'react';
import { ArrowRight, GitBranch } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDate, formatSourceType, type DecisionRecord, type ProjectSummary } from '../types';
import type { AppRoute } from '../components/Layout';

interface DecisionsPageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function DecisionsPage({ onNavigate }: DecisionsPageProps) {
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectFilter, setProjectFilter] = useState('all');
  const [selected, setSelected] = useState<DecisionRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ projects: ProjectSummary[] }>('/api/projects')
      .then((res) => setProjects(res.projects))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = projectFilter !== 'all' ? `?project_id=${encodeURIComponent(projectFilter)}` : '';
    apiFetch<{ decisions: DecisionRecord[] }>(`/api/decisions${params}`)
      .then((res) => {
        setDecisions(res.decisions);
        setSelected(res.decisions[0] || null);
      })
      .finally(() => setLoading(false));
  }, [projectFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Historical Decision Intelligence
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Trace why architecture decisions were made, what alternatives were rejected, and their verified outcomes.
          </p>
        </div>

        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : decisions.length === 0 ? (
        <div className="p-10 bg-white border border-slate-200 rounded-xl text-center text-sm text-slate-500">
          No recorded decisions found for this filter.
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Decision Timeline List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {decisions.map((d) => {
              const active = selected?.id === d.id;
              return (
                <button
                  key={d.id}
                  onClick={() => setSelected(d)}
                  className={`w-full text-left p-4 transition-colors ${
                    active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span className="font-mono text-slate-800">{d.record_id} · {d.project}</span>
                    <span className="font-mono tabular-nums">{formatDate(d.decided_at)}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{d.title}</div>
                  <div className="mt-1 text-xs text-emerald-700 font-medium capitalize">{d.status}</div>
                </button>
              );
            })}
          </div>

          {/* Decision Causal Trace Inspector */}
          {selected && (
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="text-xs text-slate-500 font-mono">
                    {selected.record_id} · {selected.project} · Decided {formatDate(selected.decided_at)}
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900 mt-1">{selected.title}</h2>
                  <div className="text-xs text-slate-600 mt-2">
                    Participants: {selected.participants.join(' · ')}
                  </div>
                </div>
                <button
                  onClick={() => onNavigate('graph', selected.record_id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 whitespace-nowrap"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  Trace Lineage in Graph
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-5 text-sm">
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Triggering Problem</div>
                  <p className="text-slate-800 leading-relaxed">{selected.trigger_problem}</p>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Selected Option</div>
                  <p className="text-slate-900 font-medium leading-relaxed">{selected.selected_option}</p>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Alternatives Evaluated</div>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1 text-xs">
                    {selected.alternatives_discussed.map((alt, i) => (
                      <li key={i}>{alt}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Selection Rationale</div>
                  <p className="text-slate-700 leading-relaxed text-xs">{selected.rationale}</p>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Expected Outcomes</div>
                  <p className="text-slate-700 text-xs">{selected.expected_outcomes}</p>
                </div>
                <div>
                  <div className="text-xs font-medium text-emerald-700 mb-1">Verified Implementation Result</div>
                  <p className="text-emerald-900 font-medium text-xs">{selected.implementation_result}</p>
                </div>
              </div>

              {/* Causal Chain Trace */}
              <div className="pt-5 border-t border-slate-200">
                <div className="text-xs font-medium text-slate-500 mb-3">
                  Causal History Chain (Meeting → Email → Discussion → Decision → Report)
                </div>
                <div className="space-y-2">
                  {(selected.source_chain || []).map((rec, idx) => (
                    <button
                      key={rec.id}
                      onClick={() => onNavigate('record-detail', rec.id)}
                      className="w-full text-left p-3 border border-slate-200 rounded-lg hover:border-blue-300 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono text-slate-700">{idx + 1}.</span>
                          <span className="font-mono text-blue-700">{rec.id}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatSourceType(rec.source_type)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatDate(rec.created_date)}</span>
                        </div>
                        <div className="text-xs font-medium text-slate-900 truncate mt-0.5">{rec.title}</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
