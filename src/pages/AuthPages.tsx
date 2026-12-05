import React, { useState } from 'react';
import { ArrowRight, Building2, Lock, Mail, User as UserIcon } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { Organization, User } from '../types';

interface AuthSuccess {
  token: string;
  user: User;
  organization: Organization;
}

interface AuthPageProps {
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register') => void;
  onAuthenticated: (data: AuthSuccess) => void;
}

export function AuthPage({ mode, onSwitchMode, onAuthenticated }: AuthPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('Platform Engineering');
  const [title, setTitle] = useState('Senior Software Engineer');
  const [orgMode, setOrgMode] = useState<'join' | 'create'>('join');
  const [newOrgName, setNewOrgName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { name, email, password, department, title, orgMode, newOrgName };

      const res = await apiFetch<AuthSuccess>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<AuthSuccess>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'elena.vance@nexora.io',
          password: 'EchoAdmin2026!',
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50">
      {/* Left Architectural Panel */}
      <div className="relative hidden lg:flex flex-col justify-between bg-[#0B1220] text-white overflow-hidden p-12">
        {!imgFailed && (
          <img
            src="/src/assets/images/echo_login_backdrop_1796483553170.jpg"
            alt="Nexora Systems enterprise engineering workspace"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/75 to-[#0B1220]/50" />

        <div className="relative z-10">
          <div className="font-display text-2xl font-bold tracking-tight text-white">
            Project Echo
          </div>
          <p className="mt-1 text-sm text-slate-300">
            Organizational Memory & Intelligence Platform
          </p>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <h1 className="font-display text-3xl font-bold tracking-tight leading-tight text-balance">
            Turn scattered meetings, decisions, and incident history into living institutional memory.
          </h1>
          <div className="grid grid-cols-2 gap-6 pt-4 border-t border-slate-800">
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums">80+</div>
              <div className="text-xs text-slate-300 mt-1">Interconnected historical records indexed</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums">Hybrid RAG</div>
              <div className="text-xs text-slate-300 mt-1">Dense vectors + BM25 + graph expansion</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Nexora Systems · Enterprise Knowledge Continuity
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-8">
          <div>
            <div className="lg:hidden font-display text-xl font-bold text-slate-900 mb-6">
              Project Echo
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {mode === 'login' ? 'Sign in to your workspace' : 'Create an organizational account'}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {mode === 'login'
                ? 'Access historical decisions, knowledge graphs, and grounded AI answers.'
                : 'Join Nexora Systems or provision a separate isolated organization.'}
            </p>
          </div>

          {error && (
            <div className="p-3.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jordan Patel"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Department</label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Role Title</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Organization Workspace</label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setOrgMode('join')}
                      className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors ${
                        orgMode === 'join' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Join Nexora Systems
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgMode('create')}
                      className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors ${
                        orgMode === 'create' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      New Organization
                    </button>
                  </div>
                </div>

                {orgMode === 'create' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">New Organization Name</label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={newOrgName}
                        onChange={(e) => setNewOrgName(e.target.value)}
                        placeholder="Vanguard Cloud Inc."
                        className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Work Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="elena.vance@nexora.io"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              <span>{loading ? 'Authenticating...' : mode === 'login' ? 'Sign in' : 'Create account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {mode === 'login' && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="text-xs text-slate-500">
                Hackathon Evaluation Workspace (80 indexed records · Nexora Systems)
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={handleDemoLogin}
                className="w-full px-4 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Sign in with Demo Admin (Elena Vance · VP Engineering)
              </button>
            </div>
          )}

          <div className="text-center text-sm text-slate-600">
            {mode === 'login' ? (
              <>
                Need an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    onSwitchMode('register');
                  }}
                  className="font-medium text-blue-600 hover:underline"
                >
                  Register workspace access
                </button>
              </>
            ) : (
              <>
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    onSwitchMode('login');
                  }}
                  className="font-medium text-blue-600 hover:underline"
                >
                  Sign in instead
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
