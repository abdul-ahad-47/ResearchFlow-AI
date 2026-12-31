import { useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  BookOpen,
  Compass,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  FileDown,
  FileText,
  History,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Moon,
  Plug,
  PlusCircle,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { AppPage, PersistenceMode, ResearchProject } from '../types/research';

interface WorkspaceShellProps {
  user: User | null;
  persistenceMode?: PersistenceMode;
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  projects: ResearchProject[];
  activeProject: ResearchProject | null;
  onSelectProject: (projectId: string) => void;
  onSignOut: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  emailVerified: boolean;
  onResendVerification: () => void;
  onRefreshVerification: () => void;
  children: ReactNode;
}

interface NavItem {
  id: AppPage;
  label: string;
  icon: typeof LayoutDashboard;
  requiresProject?: boolean;
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'new-project', label: 'New Research', icon: PlusCircle },
  { id: 'integrations', label: 'API & Integrations', icon: Plug },
  { id: 'history', label: 'Research History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const PROJECT_NAV: NavItem[] = [
  { id: 'agent-monitor', label: 'AI Agent Monitor', icon: Activity, requiresProject: true },
  { id: 'sources', label: 'Sources Library', icon: Library, requiresProject: true },
  { id: 'literature-review', label: 'Literature Review', icon: BookOpen, requiresProject: true },
  { id: 'gap-analysis', label: 'Gap Analysis', icon: Compass, requiresProject: true },
  { id: 'paper-editor', label: 'Paper Editor', icon: FileText, requiresProject: true },
  { id: 'verification', label: 'Verification Report', icon: FileCheck2, requiresProject: true },
  { id: 'pdf-export', label: 'PDF Export', icon: FileDown, requiresProject: true },
];

const PAGE_TITLES: Record<AppPage, string> = {
  landing: 'Overview',
  auth: 'Authentication',
  dashboard: 'Dashboard',
  'new-project': 'New Research Project',
  integrations: 'API & Integrations',
  'agent-monitor': 'AI Agent Monitoring',
  sources: 'Research Sources Library',
  'literature-review': 'Literature Review',
  'gap-analysis': 'Research Gap Analysis',
  'paper-editor': 'Research Paper Editor',
  verification: 'Verification Report',
  'pdf-export': 'PDF Export',
  history: 'Research History',
  settings: 'Settings',
};

export function WorkspaceShell({
  user,
  persistenceMode = 'firebase',
  currentPage,
  onNavigate,
  projects,
  activeProject,
  onSelectProject,
  onSignOut,
  darkMode,
  onToggleDarkMode,
  emailVerified,
  onResendVerification,
  onRefreshVerification,
  children,
}: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const isCollapsed = sidebarCollapsed && !mobileOpen;
  const accountLabel =
    user?.displayName ||
    user?.email?.split('@')[0] ||
    (persistenceMode === 'local' ? 'Local Researcher' : 'Researcher');
  const accountInitials = accountLabel
    .split(/\s+/)
    .map((part) => part[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const matchingProjects = projects
    .filter((project) => {
      const query = projectSearch.trim().toLowerCase();
      return (
        query &&
        `${project.topic} ${project.paper?.title || ''}`.toLowerCase().includes(query)
      );
    })
    .slice(0, 5);

  const handleNav = (page: AppPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const handleProjectSearchSelect = (project: ResearchProject) => {
    onSelectProject(project.id);
    handleNav(project.paper ? 'paper-editor' : 'agent-monitor');
    setProjectSearch('');
    setSearchOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white/85 dark:bg-slate-900/80 backdrop-blur-xl border-r border-slate-200 dark:border-slate-800">
      <div className={`h-[68px] ${isCollapsed ? 'px-2 justify-center' : 'px-4 justify-between'} border-b border-slate-200 dark:border-slate-800 flex items-center`}>
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className={`flex items-center gap-2.5 text-sm font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap cursor-pointer ${isCollapsed ? 'justify-center' : ''}`}
          title={isCollapsed ? 'ResearchFlow AI' : undefined}
        >
          <span className={`rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 flex items-center justify-center ${isCollapsed ? 'w-7 h-7' : 'w-8 h-8'}`}>
            <BookOpen className="w-4 h-4" />
          </span>
          {!isCollapsed && <span>ResearchFlow AI</span>}
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            className="hidden lg:inline-flex p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active Project Selector */}
      {!isCollapsed && (
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Active Project
          </label>
          {projects.length > 0 ? (
            <select
              value={activeProject?.id || ''}
              onChange={(e) => onSelectProject(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-900"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.topic.length > 44 ? `${p.topic.slice(0, 44)}...` : p.topic}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No saved projects yet
            </p>
          )}
        </div>
      )}

      {isCollapsed && (
        <button
          type="button"
          onClick={() => handleNav('history')}
          className="mx-auto mt-3 p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Open research history"
          title="Research history"
        >
          <History className="w-4 h-4" />
        </button>
      )}

      <nav className={`flex-1 overflow-y-auto py-4 space-y-6 ${isCollapsed ? 'px-2' : 'px-3'}`}>
        <div>
          {!isCollapsed && (
            <p className="px-2.5 mb-2 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              Workspace
            </p>
          )}
          <div className="space-y-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  title={isCollapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-2.5 py-2.5 text-xs font-medium border-l-4 transition-colors whitespace-nowrap cursor-pointer ${
                    isCollapsed ? 'justify-center px-2' : 'px-2.5'
                  } ${
                    active
                      ? 'border-blue-700 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-400'
                      : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!isCollapsed && <span>{item.label}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          {!isCollapsed && (
            <p className="px-2.5 mb-2 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              Active Pipeline
            </p>
          )}
          <div className="space-y-1">
            {PROJECT_NAV.map((item) => {
              const Icon = item.icon;
              const active = currentPage === item.id;
              const disabled = Boolean(item.requiresProject && !activeProject);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  title={isCollapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-2.5 py-2.5 text-xs font-medium border-l-4 transition-colors whitespace-nowrap ${
                    isCollapsed ? 'justify-center px-2' : 'px-2.5'
                  } ${
                    disabled
                      ? 'border-transparent text-slate-400 dark:text-slate-600 cursor-not-allowed'
                      : active
                        ? 'border-blue-700 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-400 cursor-pointer'
                        : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!isCollapsed && <span>{item.label}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      <div className={`p-3 border-t border-slate-200 dark:border-slate-800 ${isCollapsed ? 'flex flex-col items-center gap-2' : ''}`}>
        <div className={`flex items-center gap-2.5 mb-3 ${isCollapsed ? 'justify-center mb-1' : ''}`}>
          <span className="w-8 h-8 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 text-xs font-bold flex items-center justify-center shrink-0">
            {accountInitials}
          </span>
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {user?.displayName || (persistenceMode === 'local' ? 'Local Session' : 'Researcher')}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {persistenceMode === 'local'
                  ? 'Local Browser Storage Mode'
                  : user?.email || 'Not signed in'}
              </p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className={`inline-flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
            isCollapsed ? 'w-10 h-10' : 'w-full px-3'
          }`}
          aria-label={isCollapsed ? 'Sign out' : undefined}
          title={isCollapsed ? 'Sign out' : undefined}
        >
          <LogOut className="w-3.5 h-3.5" />
          {!isCollapsed && (user ? 'Sign Out' : 'Exit Local Mode')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative isolate min-h-screen flex bg-transparent text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className={`relative z-10 hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${sidebarCollapsed ? 'w-[76px]' : 'w-[280px]'}`}>
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div           className="w-[280px] max-w-[85vw] h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Column */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-[60px] bg-white/85 dark:bg-slate-900/80 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 dark:text-white whitespace-nowrap truncate">
                {PAGE_TITLES[currentPage]}
              </span>
              {activeProject &&
                currentPage !== 'dashboard' &&
                currentPage !== 'new-project' &&
                currentPage !== 'integrations' &&
                currentPage !== 'history' &&
                currentPage !== 'settings' && (
                  <>
                    <span className="text-slate-400" aria-hidden="true">
                      /
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 truncate max-w-[320px]">
                      {activeProject.topic}
                    </span>
                  </>
                )}
            </div>
          </div>

          <div className="hidden xl:block relative w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={projectSearch}
              onChange={(event) => {
                setProjectSearch(event.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setSearchOpen(false)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setProjectSearch('');
                  setSearchOpen(false);
                }
                if (event.key === 'Enter' && matchingProjects[0]) {
                  event.preventDefault();
                  handleProjectSearchSelect(matchingProjects[0]);
                }
              }}
              placeholder="Search research projects..."
              aria-label="Search research projects"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400"
            />
            {searchOpen && projectSearch.trim() && (
              <div className="absolute top-full mt-2 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-card overflow-hidden z-30">
                {matchingProjects.length > 0 ? (
                  matchingProjects.map((project) => (
                    <button
                      key={project.id}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => handleProjectSearchSelect(project)}
                      className="w-full px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <span className="block text-xs font-medium text-slate-900 dark:text-white truncate">
                        {project.paper?.title || project.topic}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {project.domain}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
                    No matching projects.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label={`Switch to ${darkMode ? 'Morning' : 'Night'} Mode`}
              title={`Switch to ${darkMode ? 'Morning' : 'Night'} Mode`}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <details className="relative">
              <summary
                className="list-none flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Open account menu"
                title="Account menu"
              >
                <span className="w-8 h-8 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 text-xs font-bold flex items-center justify-center">
                  {accountInitials}
                </span>
                <span className="hidden 2xl:block max-w-32 text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                  {accountLabel}
                </span>
              </summary>
              <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-card p-3 z-30">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {accountLabel}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {persistenceMode === 'local'
                    ? 'Local browser storage'
                    : user?.email || 'Not signed in'}
                </p>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="mt-3 w-full inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {user ? 'Sign Out' : 'Exit Local Mode'}
                </button>
              </div>
            </details>
            <button
              type="button"
              onClick={() => handleNav('new-project')}
              className="px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Research
            </button>
          </div>
        </header>

        {persistenceMode === 'firebase' && !emailVerified && (
          <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
            <span>
              Your email address is not verified yet. Please click the verification link in your inbox before creating or saving projects to Firestore.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onResendVerification}
                className="px-3 py-1.5 rounded-md border border-amber-300 dark:border-amber-700 font-medium hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
              >
                Resend Verification Email
              </button>
              <button
                type="button"
                onClick={onRefreshVerification}
                className="px-3 py-1.5 rounded-md bg-amber-900 text-white font-medium hover:bg-amber-800 cursor-pointer"
              >
                I&apos;ve Verified
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
