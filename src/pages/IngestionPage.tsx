import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, FilePlus2, Upload, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDate, type ProjectSummary } from '../types';
import type { AppRoute } from '../components/Layout';

interface UploadResult {
  filename: string;
  status: string;
  record_id?: string;
  reason?: string;
  chunks?: number;
  links?: number;
}

interface DocumentRow {
  id: string;
  record_id: string;
  filename: string;
  file_type: string;
  file_size: number;
  chunk_count: number;
  status: string;
  uploaded_by: string;
  uploaded_at: string;
}

interface IngestionPageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function IngestionPage({ onNavigate }: IngestionPageProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const [projectId, setProjectId] = useState('proj-alpha');
  const [sourceType, setSourceType] = useState('document');
  const [uploading, setUploading] = useState(false);
  const [uploadResults, setUploadResults] = useState<UploadResult[]>([]);
  const [pipelineStage, setPipelineStage] = useState<string | null>(null);

  // Manual entry form
  const [manualTitle, setManualTitle] = useState('');
  const [manualContent, setManualContent] = useState('');
  const [manualType, setManualType] = useState('meeting');
  const [manualProject, setManualProject] = useState('proj-alpha');
  const [creating, setCreating] = useState(false);
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = async () => {
    const [pRes, dRes] = await Promise.all([
      apiFetch<{ projects: ProjectSummary[] }>('/api/projects'),
      apiFetch<{ documents: DocumentRow[] }>('/api/ingest/documents'),
    ]);
    setProjects(pRes.projects);
    setDocs(dRes.documents);
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, []);

  const handleFilesAdded = (fileList: FileList | null) => {
    if (!fileList) return;
    setSelectedFiles((prev) => [...prev, ...Array.from(fileList)]);
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0) return;
    setError(null);
    setUploading(true);
    setPipelineStage('Extracting text, chunking, generating embeddings, and linking knowledge graph...');

    try {
      const formData = new FormData();
      for (const f of selectedFiles) {
        formData.append('files', f);
      }
      formData.append('project_id', projectId);
      formData.append('source_type', sourceType);

      const res = await apiFetch<{ results: UploadResult[] }>('/api/ingest/upload', {
        method: 'POST',
        body: formData,
      });

      setUploadResults(res.results);
      setSelectedFiles([]);
      setPipelineStage(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
      setPipelineStage(null);
    } finally {
      setUploading(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setManualSuccess(null);
    setCreating(true);
    try {
      const res = await apiFetch<{ record: { id: string; title: string }; detectedLinks: number }>('/api/records', {
        method: 'POST',
        body: JSON.stringify({
          title: manualTitle,
          content: manualContent,
          source_type: manualType,
          project_id: manualProject,
        }),
      });
      setManualSuccess(`Indexed ${res.record.id} with ${res.detectedLinks} auto-detected graph links.`);
      setManualTitle('');
      setManualContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create record.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          Document Ingestion Center
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Upload PDF, DOCX, TXT, CSV, or JSON files—or log structured meeting and decision records—for immediate AI indexing.
        </p>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error}</div>
      )}

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* Multi-file Drag & Drop Uploader */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-blue-600" />
            <h2 className="font-display text-base font-semibold text-slate-900">Multi-Format File Ingestion</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
                <option value="proj-general">General Organization</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Record Classification</label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="document">Project Document</option>
                <option value="meeting">Meeting Minutes</option>
                <option value="email">Email Export</option>
                <option value="report">Project Report</option>
                <option value="problem_solution">Problem & Solution</option>
                <option value="decision">Architecture Decision</option>
              </select>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFilesAdded(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              dragActive ? 'border-blue-600 bg-blue-50/60' : 'border-slate-300 hover:border-slate-400 bg-slate-50/50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.md,.csv,.json"
              onChange={(e) => handleFilesAdded(e.target.files)}
              className="hidden"
            />
            <FilePlus2 className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <div className="text-sm font-medium text-slate-800">
              Drop organizational files here or click to browse
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Supported: PDF, DOCX, TXT, CSV, JSON (max 10 MB per file · duplicate SHA-256 protection active)
            </div>
          </div>

          {selectedFiles.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-600">Queued Files ({selectedFiles.length})</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {selectedFiles.map((f, idx) => (
                  <div key={idx} className="px-3 py-2 flex items-center justify-between text-xs">
                    <span className="truncate font-medium text-slate-800">{f.name}</span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-slate-500 tabular-nums">{(f.size / 1024).toFixed(1)} KB</span>
                      <button
                        type="button"
                        onClick={() => setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={uploading}
                onClick={handleUpload}
                className="w-full py-2.5 px-4 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {uploading ? 'Processing Ingestion Pipeline...' : 'Extract, Embed & Index Files'}
              </button>
            </div>
          )}

          {pipelineStage && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
              {pipelineStage}
            </div>
          )}

          {uploadResults.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-700">Ingestion Results</div>
              {uploadResults.map((r, i) => (
                <div key={i} className="p-3 bg-slate-50 rounded-lg flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {r.status === 'indexed' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{r.filename}</div>
                      <div className="text-slate-500">
                        {r.status === 'indexed'
                          ? `Indexed as ${r.record_id} · ${r.chunks} chunks · ${r.links} auto-linked edges`
                          : `${r.status.toUpperCase()}: ${r.reason}`}
                      </div>
                    </div>
                  </div>
                  {r.record_id && (
                    <button
                      onClick={() => onNavigate('record-detail', r.record_id)}
                      className="font-mono text-blue-600 hover:underline shrink-0 flex items-center gap-0.5"
                    >
                      View <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Structured Manual Memory Entry */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Log New Organizational Memory Record
          </h2>
          {manualSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
              {manualSuccess}
            </div>
          )}
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Record Title</label>
              <input
                type="text"
                required
                minLength={3}
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="e.g., Project Beta Weekly Latency Review & Redis Tuning"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Source Type</label>
                <select
                  value={manualType}
                  onChange={(e) => setManualType(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="meeting">Meeting Minutes</option>
                  <option value="email">Email Conversation</option>
                  <option value="document">Project Document</option>
                  <option value="discussion">Technical Discussion</option>
                  <option value="problem_solution">Problem & Solution</option>
                  <option value="decision">Architecture Decision</option>
                  <option value="report">Project Report</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Project</label>
                <select
                  value={manualProject}
                  onChange={(e) => setManualProject(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                  <option value="proj-general">General Organization</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Content & Technical Context</label>
              <textarea
                rows={7}
                required
                minLength={15}
                value={manualContent}
                onChange={(e) => setManualContent(e.target.value)}
                placeholder="Capture decisions, root causes, participants, metrics, and outcomes..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 px-4 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {creating ? 'Extracting Entities & Indexing...' : 'Save & Index Memory Record'}
            </button>
          </form>
        </div>
      </div>

      {/* Indexed Document History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900">Uploaded Document History</h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">{docs.length} documents</span>
        </div>
        {docs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No uploaded files yet. Upload a PDF, DOCX, TXT, CSV, or JSON above to test live ingestion.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3 font-medium">Filename</th>
                  <th className="px-4 py-3 font-medium">Record ID</th>
                  <th className="px-4 py-3 font-medium">Format</th>
                  <th className="px-4 py-3 font-medium text-right">Chunks</th>
                  <th className="px-4 py-3 font-medium">Uploaded By</th>
                  <th className="px-6 py-3 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3 font-medium text-slate-900">{d.filename}</td>
                    <td className="px-4 py-3 font-mono">
                      <button
                        onClick={() => onNavigate('record-detail', d.record_id)}
                        className="text-blue-600 hover:underline"
                      >
                        {d.record_id}
                      </button>
                    </td>
                    <td className="px-4 py-3 uppercase font-mono text-slate-600">{d.file_type}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{d.chunk_count}</td>
                    <td className="px-4 py-3 text-slate-600">{d.uploaded_by}</td>
                    <td className="px-6 py-3 text-right font-mono tabular-nums text-slate-500">
                      {formatDate(d.uploaded_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
