import React, { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, ArrowUpRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDate, formatSourceType, type RankedSearchResult } from '../types';
import type { AppRoute } from '../components/Layout';

interface ExplorerResponse {
  results: RankedSearchResult[];
  total: number;
  facets: {
    projects: Array<{ id: string; name: string }>;
    departments: string[];
    authors: Array<{ author_id: string; author: string }>;
  };
}

interface ExplorerPageProps {
  initialQuery?: string;
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function ExplorerPage({ initialQuery = '', onNavigate }: ExplorerPageProps) {
  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<'hybrid' | 'semantic' | 'keyword'>('hybrid');
  const [sourceType, setSourceType] = useState('all');
  const [projectId, setProjectId] = useState('all');
  const [department, setDepartment] = useState('all');
  const [authorId, setAuthorId] = useState('all');
  const [sort, setSort] = useState('relevance');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [data, setData] = useState<ExplorerResponse | null>(null);
  const [preview, setPreview] = useState<RankedSearchResult | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q: query,
        mode,
        source_type: sourceType,
        project_id: projectId,
        department,
        author_id: authorId,
        sort,
      });
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);

      const res = await apiFetch<ExplorerResponse>(`/api/records?${params.toString()}`);
      setData(res);
      if (res.results.length > 0) {
        setPreview(res.results[0]);
      } else {
        setPreview(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [mode, sourceType, projectId, department, authorId, sort]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchRecords();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">Knowledge Explorer</h1>
        <p className="text-sm text-slate-600 mt-1">
          Search across all organizational meetings, emails, architecture decisions, and incident histories.
        </p>
      </div>

      {/* Search & Filter Bar */}
      <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by topic, error code (ADR-001, PgBouncer), person, or problem..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            {(['hybrid', 'semantic', 'keyword'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            Run Search
          </button>
        </form>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 pt-2 border-t border-slate-100">
          <select
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All Categories</option>
            <option value="meeting">Meeting Minutes</option>
            <option value="email">Email Threads</option>
            <option value="document">Project Docs</option>
            <option value="discussion">Tech Discussions</option>
            <option value="problem_solution">Problem & Solutions</option>
            <option value="decision">Decisions (ADRs)</option>
            <option value="report">Reports</option>
          </select>

          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All Projects</option>
            {data?.facets.projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All Departments</option>
            {data?.facets.departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select
            value={authorId}
            onChange={(e) => setAuthorId(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All Authors</option>
            {data?.facets.authors.map((a) => (
              <option key={a.author_id} value={a.author_id}>{a.author}</option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Date from"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          />

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="relevance">Sort: Relevance</option>
            <option value="newest">Sort: Newest</option>
            <option value="oldest">Sort: Oldest</option>
            <option value="importance">Sort: Importance</option>
          </select>
        </div>
      </div>

      {/* Results Split Pane */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1.5 font-medium text-slate-700">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="tabular-nums">{data?.total ?? 0}</span> matching records
            </span>
            <span>Mode: {mode}</span>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : !data || data.results.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No records match the active query and filters.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {data.results.map((item) => {
                const isSelected = preview?.record.id === item.record.id;
                return (
                  <div
                    key={item.record.id}
                    onClick={() => setPreview(item)}
                    className={`p-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-sm font-medium text-slate-900">{item.record.title}</div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate('record-detail', item.record.id);
                        }}
                        className="text-xs font-medium text-blue-600 hover:underline shrink-0 flex items-center gap-0.5"
                      >
                        Open <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono text-slate-700">{item.record.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatSourceType(item.record.source_type)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.record.project}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.record.author}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatDate(item.record.created_date)}</span>
                      {query && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-violet-700 tabular-nums">
                            Match {Math.round(item.score * 100)}%
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{item.record.content}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Record Preview Inspector */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sticky top-20">
          {preview ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono text-slate-800">{preview.record.id}</span>
                <span className="font-mono tabular-nums">{formatDate(preview.record.created_date)}</span>
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900">{preview.record.title}</h2>
              <div className="text-xs text-slate-600">
                {formatSourceType(preview.record.source_type)} · {preview.record.project} · {preview.record.department} · {preview.record.author}
              </div>

              <div className="pt-3 border-t border-slate-100 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {preview.record.content}
              </div>

              {preview.record.historical_context && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-xs font-medium text-slate-500 mb-1">Historical Context</div>
                  <p className="text-xs text-slate-700">{preview.record.historical_context}</p>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100">
                <div className="text-xs font-medium text-slate-500 mb-1">Extracted Entities</div>
                <div className="text-xs text-slate-700">{preview.record.extracted_entities.join(' · ')}</div>
              </div>

              <div className="pt-4 flex items-center gap-3">
                <button
                  onClick={() => onNavigate('record-detail', preview.record.id)}
                  className="flex-1 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Open Full Record & Relationships
                </button>
                <button
                  onClick={() => onNavigate('graph', preview.record.id)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Trace in Graph
                </button>
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500 text-center py-12">
              Select a record from the list to inspect its full content and entities.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
