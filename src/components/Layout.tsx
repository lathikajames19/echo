import React, { useState } from 'react';
import {
  Activity,
  Bot,
  Clock,
  Compass,
  FilePlus2,
  FolderKanban,
  GitBranch,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { Organization, User } from '../types';

export type AppRoute =
  | 'dashboard'
  | 'assistant'
  | 'explorer'
  | 'record-detail'
  | 'projects'
  | 'decisions'
  | 'graph'
  | 'discovery'
  | 'insights'
  | 'ingest'
  | 'timeline'
  | 'preservation'
  | 'history'
  | 'profile'
  | 'settings';

interface LayoutProps {
  user: User;
  organization: Organization | null;
  currentRoute: AppRoute;
  breadcrumbTitle: string;
  onNavigate: (route: AppRoute, param?: string) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

interface NavGroup {
  label: string;
  items: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Intelligence',
    items: [
      { id: 'dashboard', label: 'Executive Dashboard', icon: LayoutDashboard },
      { id: 'assistant', label: 'AI Memory Assistant', icon: Bot },
      { id: 'explorer', label: 'Knowledge Explorer', icon: Search },
      { id: 'graph', label: 'Knowledge Graph', icon: GitBranch },
    ],
  },
  {
    label: 'Institutional Memory',
    items: [
      { id: 'projects', label: 'Project Workspaces', icon: FolderKanban },
      { id: 'decisions', label: 'Decision Intelligence', icon: Activity },
      { id: 'discovery', label: 'Cross-Project Discovery', icon: Compass },
      { id: 'insights', label: 'AI Insights', icon: Sparkles },
    ],
  },
  {
    label: 'Continuity & Ingestion',
    items: [
      { id: 'ingest', label: 'Document Ingestion', icon: FilePlus2 },
      { id: 'timeline', label: 'Org Timeline', icon: Clock },
      { id: 'preservation', label: 'Knowledge Preservation', icon: ShieldCheck },
      { id: 'history', label: 'Search History', icon: History },
    ],
  },
];

export function Layout({
  user,
  organization,
  currentRoute,
  breadcrumbTitle,
  onNavigate,
  onLogout,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[#0B1220] text-slate-200 border-r border-slate-800/80">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
        <button
          onClick={() => handleNav('dashboard')}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            Project Echo
          </span>
          <span className="block text-xs text-slate-400 truncate max-w-[180px]">
            {organization?.name || 'Enterprise Memory'}
          </span>
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-2 text-[11px] font-medium text-slate-400 tracking-wide">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  currentRoute === item.id ||
                  (item.id === 'explorer' && currentRoute === 'record-detail');
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-[13px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-800/80 space-y-1">
        <button
          onClick={() => handleNav('profile')}
          className={`w-full flex items-center gap-3 px-3 py-2 text-[13px] font-medium rounded-lg transition-colors whitespace-nowrap ${
            currentRoute === 'profile'
              ? 'bg-slate-800 text-white'
              : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
          }`}
        >
          <UserIcon className="w-4 h-4 shrink-0" />
          <span className="truncate">{user.name}</span>
        </button>
        <button
          onClick={() => handleNav('settings')}
          className={`w-full flex items-center gap-3 px-3 py-2 text-[13px] font-medium rounded-lg transition-colors whitespace-nowrap ${
            currentRoute === 'settings'
              ? 'bg-slate-800 text-white'
              : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>Settings</span>
        </button>
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2 text-[13px] font-medium text-slate-400 hover:text-white hover:bg-slate-800/70 rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 h-14 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 min-w-0">
              <span className="font-medium text-slate-700 whitespace-nowrap shrink-0">
                {organization?.name || 'Project Echo'}
              </span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate">{breadcrumbTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => handleNav('assistant')}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Bot className="w-3.5 h-3.5 text-violet-600" />
              <span>Ask AI Assistant</span>
            </button>
            <button
              onClick={() => handleNav('ingest')}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Ingest Knowledge</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
