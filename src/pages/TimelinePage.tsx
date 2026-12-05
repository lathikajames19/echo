import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDate, formatSourceType, type KnowledgeRecord, type ProjectSummary } from '../types';
import type { AppRoute } from '../components/Layout';

interface TimelinePageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function TimelinePage({ onNavigate }: TimelinePageProps) {
  const [records, setRecords] = useState<KnowledgeRecord[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectFilter, setProjectFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ projects: ProjectSummary[] }>('/api/projects')
      .then((res) => setProjects(res.projects))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      project_id: projectFilter,
      source_type: sourceFilter,
    });
    apiFetch<{ records: KnowledgeRecord[] }>(`/api/timeline?${params.toString()}`)
      .then((res) => setRecords(res.records))
      .finally(() => setLoading(false));
  }, [projectFilter, sourceFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Organizational Timeline
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Chronological history across all projects, departments, meetings, incidents, and resolutions.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All Source Types</option>
            <option value="meeting">Meeting Minutes</option>
            <option value="email">Email Threads</option>
            <option value="document">Documents</option>
            <option value="discussion">Discussions</option>
            <option value="problem_solution">Problem & Solutions</option>
            <option value="decision">Decisions</option>
            <option value="report">Reports</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
            {records.map((rec) => (
              <div key={rec.id} className="relative">
                <div className="absolute -left-[21px] top-2 w-2.5 h-2.5 rounded-full bg-slate-400 ring-4 ring-white" />
                <button
                  onClick={() => onNavigate('record-detail', rec.id)}
                  className="w-full text-left p-4 border border-slate-200 rounded-xl hover:border-blue-300 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums text-slate-800">{formatDate(rec.created_date)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-blue-700">{rec.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatSourceType(rec.source_type)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700">{rec.project}</span>
                    </div>
                    <span>{rec.author}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900 flex items-center justify-between gap-3">
                    <span>{rec.title}</span>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">{rec.historical_context || rec.content}</p>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
