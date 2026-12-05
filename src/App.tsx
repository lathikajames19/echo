import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Layout, type AppRoute } from './components/Layout';
import { setAuthToken } from './lib/api';
import { AssistantPage } from './pages/AssistantPage';
import { AuthPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { DecisionsPage } from './pages/DecisionsPage';
import { DiscoveryPage } from './pages/DiscoveryPage';
import { ExplorerPage } from './pages/ExplorerPage';
import { HistoryPage } from './pages/HistoryPage';
import { IngestionPage } from './pages/IngestionPage';
import { InsightsPage } from './pages/InsightsPage';
import { KnowledgeGraphPage } from './pages/KnowledgeGraphPage';
import { PreservationPage } from './pages/PreservationPage';
import { ProfilePage, SettingsPage } from './pages/ProfilePage';
import { ProjectsPage } from './pages/ProjectsPage';
import { RecordDetailPage } from './pages/RecordDetailPage';
import { TimelinePage } from './pages/TimelinePage';
import type { Organization, User } from './types';

const ROUTE_TITLES: Record<AppRoute, string> = {
  dashboard: 'Executive Dashboard',
  assistant: 'AI Memory Assistant',
  explorer: 'Knowledge Explorer',
  'record-detail': 'Knowledge Record Details',
  projects: 'Project Memory Workspace',
  decisions: 'Historical Decision Intelligence',
  graph: 'Knowledge Graph Explorer',
  discovery: 'Cross-Project Discovery',
  insights: 'AI Insights',
  ingest: 'Document Ingestion Center',
  timeline: 'Organizational Timeline',
  preservation: 'Institutional Knowledge Preservation',
  history: 'Search History',
  profile: 'User Profile',
  settings: 'Workspace Settings',
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [routeParam, setRouteParam] = useState<string | undefined>(undefined);

  const handleNavigate = (nextRoute: AppRoute, param?: string) => {
    setRoute(nextRoute);
    setRouteParam(param);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setOrganization(null);
    setRoute('dashboard');
    setRouteParam(undefined);
    setAuthMode('login');
  };

  if (!user) {
    return (
      <AuthPage
        mode={authMode}
        onSwitchMode={setAuthMode}
        onAuthenticated={({ user: authedUser, organization: authedOrg }) => {
          setUser(authedUser);
          setOrganization(authedOrg);
          setRoute('dashboard');
        }}
      />
    );
  }

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardPage onNavigate={handleNavigate} />;
      case 'assistant':
        return <AssistantPage initialQuestion={routeParam} onNavigate={handleNavigate} />;
      case 'explorer':
        return <ExplorerPage initialQuery={routeParam} onNavigate={handleNavigate} />;
      case 'record-detail':
        return <RecordDetailPage recordId={routeParam || 'REC-066'} onNavigate={handleNavigate} />;
      case 'projects':
        return <ProjectsPage selectedProjectId={routeParam} onNavigate={handleNavigate} />;
      case 'decisions':
        return <DecisionsPage onNavigate={handleNavigate} />;
      case 'graph':
        return <KnowledgeGraphPage initialFocusId={routeParam} onNavigate={handleNavigate} />;
      case 'discovery':
        return <DiscoveryPage onNavigate={handleNavigate} />;
      case 'insights':
        return <InsightsPage onNavigate={handleNavigate} />;
      case 'ingest':
        return <IngestionPage onNavigate={handleNavigate} />;
      case 'timeline':
        return <TimelinePage onNavigate={handleNavigate} />;
      case 'preservation':
        return <PreservationPage onNavigate={handleNavigate} />;
      case 'history':
        return <HistoryPage onNavigate={handleNavigate} />;
      case 'profile':
        return (
          <ProfilePage
            user={user}
            organization={organization}
            onUserUpdated={(updated) => setUser(updated)}
          />
        );
      case 'settings':
        return <SettingsPage user={user} organization={organization} />;
      default:
        return <DashboardPage onNavigate={handleNavigate} />;
    }
  };

  return (
    <Layout
      user={user}
      organization={organization}
      currentRoute={route}
      breadcrumbTitle={ROUTE_TITLES[route]}
      onNavigate={handleNavigate}
      onLogout={handleLogout}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={`${route}-${routeParam || ''}`}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        >
          {renderPage()}
        </motion.div>
      </AnimatePresence>
    </Layout>
  );
}
