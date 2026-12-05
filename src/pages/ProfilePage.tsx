import React, { useState } from 'react';
import { Download, RefreshCw, Save, User as UserIcon } from 'lucide-react';
import { apiFetch, getAuthToken } from '../lib/api';
import type { Organization, User } from '../types';

interface ProfilePageProps {
  user: User;
  organization: Organization | null;
  onUserUpdated: (user: User) => void;
}

export function ProfilePage({ user, organization, onUserUpdated }: ProfilePageProps) {
  const [name, setName] = useState(user.name);
  const [department, setDepartment] = useState(user.department);
  const [title, setTitle] = useState(user.title);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, department, title }),
      });
      onUserUpdated(res.user);
      setMessage('Profile updated successfully.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">User Profile</h1>
        <p className="text-sm text-slate-600 mt-1">Manage your organizational identity and department metadata.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex items-center gap-4 pb-6 border-b border-slate-100">
          {user.avatar_url && !avatarFailed ? (
            <img
              src={user.avatar_url}
              alt={user.name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-16 h-16 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
              <UserIcon className="w-7 h-7" />
            </div>
          )}
          <div>
            <div className="font-display text-lg font-semibold text-slate-900">{user.name}</div>
            <div className="text-xs text-slate-500">
              {user.email} · Role: <span className="capitalize font-medium text-slate-700">{user.role}</span> · {organization?.name}
            </div>
          </div>
        </div>

        {message && (
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">{message}</div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Display Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Profile Changes'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

interface SettingsPageProps {
  user: User;
  organization: Organization | null;
}

export function SettingsPage({ user, organization }: SettingsPageProps) {
  const [reseeding, setReseeding] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [retrievalMode, setRetrievalMode] = useState<'hybrid' | 'semantic' | 'keyword'>('hybrid');

  const handleDownload = async (format: 'json' | 'csv') => {
    const token = getAuthToken();
    const res = await fetch(`/api/export?format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `project-echo-memory.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReseed = async () => {
    setReseeding(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/reseed', { method: 'POST' });
      setStatusMsg(res.message);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Reseed failed.');
    } finally {
      setReseeding(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">Workspace Settings</h1>
        <p className="text-sm text-slate-600 mt-1">
          Configure retrieval defaults, export organizational memory, and inspect API documentation.
        </p>
      </div>

      {statusMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
          {statusMsg}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">Organization Boundary</h2>
        <div className="grid sm:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Organization Name</div>
            <div className="font-medium text-slate-900 mt-0.5">{organization?.name}</div>
          </div>
          <div>
            <div className="text-slate-500">Organization ID</div>
            <div className="font-mono text-slate-900 mt-0.5">{organization?.id}</div>
          </div>
          <div>
            <div className="text-slate-500">Access Isolation</div>
            <div className="font-medium text-emerald-700 mt-0.5">Strict Org-Scoped Queries</div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">RAG Retrieval Preferences</h2>
        <div className="flex flex-wrap gap-2">
          {(['hybrid', 'semantic', 'keyword'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setRetrievalMode(m)}
              className={`px-4 py-2 text-xs font-medium rounded-lg capitalize border transition-colors ${
                retrievalMode === m
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              {m} Search
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          Hybrid mode combines dense vector cosine similarity with BM25 lexical scoring via Reciprocal Rank Fusion and 1-hop knowledge graph expansion.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">Data Export & OpenAPI</h2>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => handleDownload('json')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export Knowledge (JSON)
          </button>
          <button
            onClick={() => handleDownload('csv')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export Knowledge (CSV)
          </button>
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
          >
            Open REST API Docs
          </a>
        </div>
      </div>

      {user.role === 'admin' && organization?.id === 'org-nexora' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900">Demonstration Dataset Control</h2>
          <p className="text-xs text-slate-600">
            Restore the baseline 80 interconnected Nexora Systems records, 10 architectural decisions, and 199 graph relationships.
          </p>
          <button
            onClick={handleReseed}
            disabled={reseeding}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reseeding ? 'animate-spin' : ''}`} />
            <span>{reseeding ? 'Reseeding Dataset...' : 'Reset & Reseed 80-Record Demo Dataset'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
