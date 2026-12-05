import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Bot, ShieldCheck } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { formatDate, formatSourceType, type KnowledgeRecord, type ProjectSummary, type StructuredRagAnswer } from '../types';
import type { AppRoute } from '../components/Layout';

interface EmployeeContribution {
  id: string;
  name: string;
  role: string;
  department: string;
  tenure_years: number;
  status: 'active' | 'departed' | 'transitioning';
  expertise: string[];
  record_count: number;
  critical_count: number;
  top_records: Array<{ id: string; title: string; source_type: string; project: string }>;
}

interface PreservationPageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function PreservationPage({ onNavigate }: PreservationPageProps) {
  const [contributions, setContributions] = useState<EmployeeContribution[]>([]);
  const [playbooks, setPlaybooks] = useState<KnowledgeRecord[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProj, setSelectedProj] = useState('proj-alpha');
  const [customQuery, setCustomQuery] = useState('');
  const [onboardingResult, setOnboardingResult] = useState<{ answer: StructuredRagAnswer; projectName: string } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{
      employeeContributions: EmployeeContribution[];
      playbooks: KnowledgeRecord[];
      projects: ProjectSummary[];
    }>('/api/preservation')
      .then((res) => {
        setContributions(res.employeeContributions);
        setPlaybooks(res.playbooks);
        setProjects(res.projects);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleGenerateOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGenerating(true);
    try {
      const res = await apiFetch<{ answer: StructuredRagAnswer; projectName: string }>('/api/preservation/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          project_id: selectedProj,
          custom_question: customQuery.trim() || undefined,
        }),
      });
      setOnboardingResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to generate onboarding brief.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          Institutional Knowledge Preservation
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Protect critical engineering knowledge from employee turnover and onboard new hires with grounded project history.
        </p>
      </div>

      {/* New Employee Knowledge Assistant */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-violet-600" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            New Employee Knowledge Assistant
          </h2>
        </div>

        <form onSubmit={handleGenerateOnboarding} className="grid md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Target Project</label>
            <select
              value={selectedProj}
              onChange={(e) => setSelectedProj(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1">Onboarding Question (Optional)</label>
            <input
              type="text"
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
              placeholder="What should I know before joining Project Alpha?"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={generating}
              className="w-full py-2 px-4 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              {generating ? 'Synthesizing Brief...' : 'Generate Onboarding Brief'}
            </button>
          </div>
        </form>

        {error && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {onboardingResult && (
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="text-xs font-medium text-blue-700">
              Grounded Onboarding Summary — {onboardingResult.projectName}
            </div>
            <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-line">
              {onboardingResult.answer.direct_answer}
            </p>
            <div className="grid md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
              <div>
                <div className="font-medium text-slate-500 mb-1">Key Supporting History</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {onboardingResult.answer.supporting_evidence.map((ev, i) => (
                    <li key={i}>{ev}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-medium text-slate-500 mb-1">Essential Reference Documents</div>
                <div className="space-y-1.5">
                  {onboardingResult.answer.source_documents.slice(0, 5).map((s) => (
                    <button
                      key={s.id}
                      onClick={() => onNavigate('record-detail', s.id)}
                      className="w-full text-left text-blue-600 hover:underline flex items-center gap-1"
                    >
                      <span className="font-mono">{s.id}</span>
                      <span className="truncate text-slate-800">{s.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Employee Knowledge Ownership Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Employee Knowledge Ownership & Continuity Risk
            </h2>
          </div>
        </div>
        {loading ? (
          <div className="h-48 animate-pulse bg-slate-50" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3 font-medium">Employee</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Authored Records</th>
                  <th className="px-4 py-3 font-medium text-right">Critical Decisions/Fixes</th>
                  <th className="px-6 py-3 font-medium">Primary Domain Expertise</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contributions.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3">
                      <div className="font-medium text-slate-900">{emp.name}</div>
                      <div className="text-slate-500">{emp.role}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{emp.department}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium capitalize ${
                          emp.status === 'departed'
                            ? 'text-red-700'
                            : emp.status === 'transitioning'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {emp.status === 'active' ? 'Active' : `${emp.status} (Handoff)`}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {emp.record_count}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {emp.critical_count}
                    </td>
                    <td className="px-6 py-3 text-slate-600">{emp.expertise.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reusable Playbooks */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Preserved Solution Playbooks & Handoff Manuals
        </h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {playbooks.slice(0, 6).map((pb) => (
            <button
              key={pb.id}
              onClick={() => onNavigate('record-detail', pb.id)}
              className="text-left p-4 border border-slate-200 rounded-xl hover:border-blue-300 transition-colors flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {pb.id} · {formatSourceType(pb.source_type)}
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1 line-clamp-2">{pb.title}</div>
                <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{pb.historical_context || pb.content}</p>
              </div>
              <div className="text-xs text-blue-600 font-medium flex items-center justify-between pt-2 border-t border-slate-100">
                <span>{pb.project} · {formatDate(pb.created_date)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
