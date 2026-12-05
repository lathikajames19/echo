import React, { useEffect, useState } from 'react';
import { ArrowRight, Bot, Calendar, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDate, formatSourceType, type DecisionRecord, type KnowledgeRecord, type ProjectSummary } from '../types';
import type { AppRoute } from '../components/Layout';

interface ProjectDetailResponse {
  project: ProjectSummary;
  timeline: KnowledgeRecord[];
  decisions: DecisionRecord[];
  teamMembers: Array<{ id: string; name: string; role: string; department: string; status: string; expertise: string[] }>;
  relatedProjects: string[];
}

interface ProjectsPageProps {
  selectedProjectId?: string;
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function ProjectsPage({ selectedProjectId, onNavigate }: ProjectsPageProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeId, setActiveId] = useState<string>(selectedProjectId || 'proj-alpha');
  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ projects: ProjectSummary[] }>('/api/projects')
      .then((res) => {
        setProjects(res.projects);
        if (!selectedProjectId && res.projects.length > 0 && !res.projects.some((p) => p.id === activeId)) {
          setActiveId(res.projects[0].id);
        }
      })
      .catch(() => {});
  }, [selectedProjectId]);

  useEffect(() => {
    if (!activeId) return;
    setLoading(true);
    apiFetch<ProjectDetailResponse>(`/api/projects/${encodeURIComponent(activeId)}`)
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [activeId]);

  const filteredTimeline = (detail?.timeline || []).filter(
    (r) => typeFilter === 'all' || r.source_type === typeFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Project Memory Workspace
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Chronological history, decisions, team ownership, and cross-project links per initiative.
          </p>
        </div>
        {detail && (
          <button
            onClick={() =>
              onNavigate(
                'assistant',
                `What should a new employee know before joining ${detail.project.name}?`
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
          >
            <Bot className="w-3.5 h-3.5" />
            Generate Onboarding Summary
          </button>
        )}
      </div>

      {/* Project Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {projects.map((p) => (
          <button
            key={p.id}
            onClick={() => setActiveId(p.id)}
            className={`px-4 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              activeId === p.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {p.name} · <span className="font-mono">{p.record_count}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : !detail ? (
        <div className="p-8 bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
          Select or create a project to view its organizational memory.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Overview Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-3">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono text-slate-800">{detail.project.code}</span>
                <span aria-hidden="true">·</span>
                <span>{detail.project.department}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize font-medium text-emerald-700">{detail.project.status}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Started {detail.project.start_date}</span>
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900">{detail.project.name}</h2>
              <p className="text-sm text-slate-700 leading-relaxed">{detail.project.summary}</p>
              <div className="pt-2 text-xs text-slate-600">
                <span className="font-medium text-slate-800">Technology Stack: </span>
                {detail.project.tech_stack.join(' · ')}
              </div>
              {detail.relatedProjects.length > 0 && (
                <div className="text-xs text-slate-600">
                  <span className="font-medium text-slate-800">Cross-Project Links: </span>
                  {detail.relatedProjects.join(' · ')}
                </div>
              )}
            </div>

            <div className="lg:border-l lg:border-slate-100 lg:pl-6 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Users className="w-3.5 h-3.5" />
                <span>Contributors & Ownership ({detail.teamMembers.length})</span>
              </div>
              <div className="divide-y divide-slate-100">
                {detail.teamMembers.map((m) => (
                  <div key={m.id} className="py-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-900">{m.name}</span>
                      {m.status !== 'active' && (
                        <span className="text-amber-700 font-medium capitalize">{m.status}</span>
                      )}
                    </div>
                    <div className="text-slate-500">{m.role}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Chronological Project Timeline */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Chronological Project Memory Timeline ({filteredTimeline.length})
                </h2>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['all', 'meeting', 'email', 'document', 'discussion', 'problem_solution', 'decision', 'report'].map((t) => (
                  <button
                    key={t}
                    onClick={() => setTypeFilter(t)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      typeFilter === t ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {t === 'all' ? 'All' : formatSourceType(t)}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative pl-6 space-y-5 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
              {filteredTimeline.map((item) => (
                <div key={item.id} className="relative">
                  <div className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-blue-600 ring-4 ring-white" />
                  <button
                    onClick={() => onNavigate('record-detail', item.id)}
                    className="w-full text-left p-4 border border-slate-200 rounded-xl hover:border-blue-300 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-slate-800">{formatDate(item.created_date)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-blue-700">{item.id}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">{formatSourceType(item.source_type)}</span>
                      </div>
                      <span>{item.author}</span>
                    </div>
                    <div className="mt-1.5 text-sm font-semibold text-slate-900 flex items-center justify-between gap-2">
                      <span>{item.title}</span>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </div>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">{item.content}</p>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
