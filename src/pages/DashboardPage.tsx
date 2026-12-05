import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDate, formatSourceType, type AiInsight, type KnowledgeRecord } from '../types';
import type { AppRoute } from '../components/Layout';

interface DashboardData {
  metrics: {
    totalRecords: number;
    activeProjects: number;
    meetingsIndexed: number;
    decisionsPreserved: number;
    problemsResolved: number;
    connectedRelationships: number;
  };
  knowledgeGrowth: Array<{ month: string; added: number; cumulative: number }>;
  departmentDistribution: Array<{ department: string; count: number }>;
  sourceDistribution: Array<{ source_type: string; count: number }>;
  decisionTrends: Array<{ period: string; count: number }>;
  trendingTopics: Array<{ topic: string; count: number }>;
  recentKnowledge: KnowledgeRecord[];
  recentDecisions: Array<{ id: string; record_id: string; title: string; project: string; decided_at: string; status: string }>;
  importantSolutions: KnowledgeRecord[];
  aiInsights: AiInsight[];
  knowledgeGaps: Array<{ area: string; severity: string; detail: string }>;
}

const CHART_COLORS = ['#2563EB', '#6D28D9', '#0EA5E9', '#16A34A', '#D97706', '#475569', '#DC2626'];

interface DashboardPageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardData>('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-white border border-red-200 rounded-xl text-sm text-red-700">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  const kpis = [
    { label: 'Knowledge Records', value: data.metrics.totalRecords, route: 'explorer' as AppRoute },
    { label: 'Active Projects', value: data.metrics.activeProjects, route: 'projects' as AppRoute },
    { label: 'Meetings Indexed', value: data.metrics.meetingsIndexed, route: 'explorer' as AppRoute },
    { label: 'Decisions Preserved', value: data.metrics.decisionsPreserved, route: 'decisions' as AppRoute },
    { label: 'Problems Resolved', value: data.metrics.problemsResolved, route: 'discovery' as AppRoute },
    { label: 'Graph Relationships', value: data.metrics.connectedRelationships, route: 'graph' as AppRoute },
  ];

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Organizational Knowledge Overview
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Live metrics calculated directly from indexed meetings, emails, decisions, and incident records.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('graph')}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Explore Knowledge Graph
          </button>
          <button
            onClick={() => onNavigate('assistant')}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            Query Organizational Memory
          </button>
        </div>
      </div>

      {/* 6 KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map((k) => (
          <button
            key={k.label}
            onClick={() => onNavigate(k.route)}
            className="text-left p-4 bg-white border border-slate-200 rounded-xl hover:border-blue-300 transition-colors"
          >
            <div className="text-xs font-medium text-slate-500">{k.label}</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {k.value}
            </div>
          </button>
        ))}
      </div>

      {/* Primary Charts Row */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-6 bg-white border border-slate-200 rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">Knowledge Growth Over Time</h2>
              <p className="text-xs text-slate-500">Cumulative institutional memory indexed by month</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.knowledgeGrowth}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Area type="monotone" dataKey="cumulative" name="Total Records" stroke="#2563EB" fill="#DBEAFE" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 bg-white border border-slate-200 rounded-xl">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Department Knowledge Distribution</h2>
            <p className="text-xs text-slate-500">Records authored and preserved per engineering function</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.departmentDistribution} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis dataKey="department" type="category" width={145} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Bar dataKey="count" name="Records" fill="#6D28D9" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="p-6 bg-white border border-slate-200 rounded-xl">
          <h2 className="font-display text-base font-semibold text-slate-900">Knowledge Source Breakdown</h2>
          <p className="text-xs text-slate-500 mb-3">Distribution across meetings, emails, docs, and decisions</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.sourceDistribution}
                  dataKey="count"
                  nameKey="source_type"
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={76}
                  paddingAngle={2}
                >
                  {data.sourceDistribution.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val, name) => [val ?? 0, formatSourceType(String(name ?? ''))]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600 pt-2 border-t border-slate-100">
            {data.sourceDistribution.map((s, idx) => (
              <div key={s.source_type} className="flex items-center justify-between">
                <span className="truncate flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                  {formatSourceType(s.source_type)}
                </span>
                <span className="font-mono tabular-nums text-slate-900">{s.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 bg-white border border-slate-200 rounded-xl">
          <h2 className="font-display text-base font-semibold text-slate-900">Decision Preservation Trend</h2>
          <p className="text-xs text-slate-500 mb-3">Architectural decisions recorded per quarter</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.decisionTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="count" name="Decisions" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 bg-white border border-slate-200 rounded-xl flex flex-col">
          <h2 className="font-display text-base font-semibold text-slate-900">Most Discussed Topics</h2>
          <p className="text-xs text-slate-500 mb-4">Top recurring technical & architectural keywords</p>
          <div className="flex-1 divide-y divide-slate-100">
            {data.trendingTopics.slice(0, 8).map((t) => (
              <button
                key={t.topic}
                onClick={() => onNavigate('explorer', t.topic)}
                className="w-full py-2 flex items-center justify-between text-xs hover:text-blue-600 transition-colors"
              >
                <span className="font-medium text-slate-800 truncate">{t.topic}</span>
                <span className="font-mono tabular-nums text-slate-500">{t.count} records</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Lists & Insights */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Recent Knowledge */}
        <div className="p-6 bg-white border border-slate-200 rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Recently Indexed Knowledge</h2>
            <button
              onClick={() => onNavigate('explorer')}
              className="text-xs font-medium text-blue-600 hover:underline flex items-center gap-1"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentKnowledge.map((rec) => (
              <button
                key={rec.id}
                onClick={() => onNavigate('record-detail', rec.id)}
                className="w-full text-left py-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="text-sm font-medium text-slate-900 line-clamp-1">{rec.title}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono text-slate-700">{rec.id}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatSourceType(rec.source_type)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{rec.project}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatDate(rec.created_date)}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Recent Decisions */}
        <div className="p-6 bg-white border border-slate-200 rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Recent Architectural Decisions</h2>
            <button
              onClick={() => onNavigate('decisions')}
              className="text-xs font-medium text-blue-600 hover:underline flex items-center gap-1"
            >
              Trace decisions <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentDecisions.map((dec) => (
              <button
                key={dec.id}
                onClick={() => onNavigate('record-detail', dec.record_id)}
                className="w-full text-left py-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="text-sm font-medium text-slate-900 line-clamp-1">{dec.title}</div>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono text-slate-700">{dec.record_id}</span>
                  <span aria-hidden="true">·</span>
                  <span>{dec.project}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 font-medium capitalize">{dec.status}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatDate(dec.decided_at)}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Organizational Insights & Knowledge Gaps */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-6 bg-white border border-slate-200 rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Organizational Insights</h2>
            <button
              onClick={() => onNavigate('insights')}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              Open Insights Module
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.aiInsights.slice(0, 4).map((ins) => (
              <div key={ins.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-900">{ins.title}</span>
                  <span
                    className={`text-xs font-medium shrink-0 ${
                      ins.impact_level === 'high' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {ins.impact_level.toUpperCase()} IMPACT
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2">{ins.explanation}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 bg-white border border-slate-200 rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Detected Knowledge Gaps</h2>
            <button
              onClick={() => onNavigate('preservation')}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              Preservation Hub
            </button>
          </div>
          {data.knowledgeGaps.length === 0 ? (
            <p className="text-sm text-slate-500">All active projects and departed roles have verified coverage.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.knowledgeGaps.map((gap, i) => (
                <div key={i} className="py-3 flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-medium text-slate-900">{gap.area}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{gap.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
