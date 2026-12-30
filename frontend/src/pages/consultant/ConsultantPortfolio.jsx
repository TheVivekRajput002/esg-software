import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Target,
  FileSpreadsheet,
  Users,
  Sliders,
  UploadCloud,
  ArrowRight,
  Activity,
  Loader2,
  Check,
  LogOut,
  Zap,
  Calendar,
  ShieldAlert,
  ChevronRight,
  FileText
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const formatRelativeTime = (isoDate) => {
  if (!isoDate) return '—';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (diffMs < 0) {
    return new Date(isoDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const ConsultantPortfolio = () => {
  const navigate = useNavigate();
  const { user, role, activePeriod, organization: activeOrg, switchOrganization, logout } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [totals, setTotals] = useState({
    totalOrganizations: 0,
    avgProgressPct: 0,
    pendingValidations: 0,
    correctionNeeded: 0,
    approvedSubmissions: 0,
    totalTargets: 0,
    totalEvidences: 0
  });
  const [orgSummaries, setOrgSummaries] = useState([]);

  const fetchPortfolio = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const res = await api.get('/organizations/consultant-summary');
      if (res.data.success) {
        const list = res.data.data.organizations || [];
        setTotals(res.data.data.totals || {});
        setOrgSummaries(list);

        if (list.length > 0) {
          setSelectedOrgId((prev) => {
            if (prev && list.some((item) => String(item.organization.id) === String(prev))) {
              return prev;
            }
            const currentId = activeOrg?.id || activeOrg?._id;
            if (currentId && list.some((item) => String(item.organization.id) === String(currentId))) {
              return String(currentId);
            }
            return String(list[0].organization.id);
          });
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load consultant portfolio summary');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchPortfolio();
  }, []);

  const handleOpenWorkspace = (org, targetRoute = '/dashboard') => {
    switchOrganization({
      id: org.id || org._id,
      _id: org._id || org.id,
      name: org.name,
      code: org.code,
      industry: org.industry
    });
    toast.info(`Switched active workspace to ${org.name}`);
    navigate(targetRoute);
  };

  const filteredOrgs = orgSummaries.filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const o = item.organization;
    return (
      (o.name || '').toLowerCase().includes(q) ||
      (o.code || '').toLowerCase().includes(q) ||
      (o.industry || '').toLowerCase().includes(q) ||
      (o.country || '').toLowerCase().includes(q)
    );
  });

  const selectedItem =
    filteredOrgs.find((item) => String(item.organization.id) === String(selectedOrgId)) ||
    orgSummaries.find((item) => String(item.organization.id) === String(selectedOrgId)) ||
    filteredOrgs[0] ||
    null;

  const activeOrgId = activeOrg?.id || activeOrg?._id || '';

  return (
    <div className="h-screen bg-[var(--background)] text-[var(--text-main)] flex flex-col overflow-hidden">
      {/* Slim Standalone Enterprise Top Bar */}
      <header className="h-14 bg-[var(--surface)] border-b border-[var(--border)] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-700 shrink-0">
            <Briefcase className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-bold tracking-tight text-[var(--text-main)] truncate">
              ESG Advisory Console
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800 border border-teal-200 hidden sm:inline">
              {role === 'platform_admin' ? 'Platform Admin' : 'Consultant'}
            </span>
          </div>
        </div>

        {/* Inline Portfolio Summary Strip (Desktop) */}
        <div className="hidden xl:flex items-center gap-5 text-xs border-x border-[var(--border)] px-5">
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--text-muted)]">Orgs:</span>
            <span className="font-mono font-bold text-[var(--text-main)]">{totals.totalOrganizations || 0}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--text-muted)]">Avg Progress:</span>
            <span className="font-mono font-bold text-emerald-700">{totals.avgProgressPct || 0}%</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--text-muted)]">Pending Validation:</span>
            <span className="font-mono font-bold text-amber-700">{totals.pendingValidations || 0}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--text-muted)]">Approved:</span>
            <span className="font-mono font-bold text-blue-700">{totals.approvedSubmissions || 0}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--surface-container)] border border-[var(--border)] text-[11px] font-semibold text-[var(--text-main)]">
            <Calendar className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>{activePeriod}</span>
          </div>

          <Link
            to="/cheat-login"
            className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-800 text-[11px] font-bold hover:border-amber-500 transition-colors"
            title="Switch Demo Role"
          >
            <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            <span className="hidden sm:inline">Switch Role</span>
          </Link>

          <div className="hidden sm:flex flex-col text-right leading-tight px-2 border-l border-[var(--border)]">
            <span className="text-[11px] font-bold text-[var(--text-main)]">{user?.name || 'Consultant'}</span>
            <span className="text-[10px] text-[var(--text-muted)]">{user?.email || ''}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-[11px] font-semibold text-[var(--text-muted)] inline-flex items-center gap-1 transition-colors"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Master-Detail Split-Pane Body */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* LEFT COLUMN: Organizations Directory List */}
        <aside className="w-full lg:w-[340px] xl:w-[380px] border-b lg:border-b-0 lg:border-r border-[var(--border)] bg-[var(--surface)] flex flex-col shrink-0 max-h-[38vh] lg:max-h-none">
          {/* Directory Toolbar */}
          <div className="p-3 border-b border-[var(--border)] bg-[var(--surface-container)] flex flex-col gap-2 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Client Organizations ({filteredOrgs.length})
              </span>
              <button
                type="button"
                disabled={refreshing}
                onClick={() => fetchPortfolio(true)}
                className="p-1 rounded hover:bg-[var(--surface-high)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors disabled:opacity-50"
                title="Refresh organizations"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by name, code, or industry..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[var(--surface)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>
          </div>

          {/* Organization Rows */}
          <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
            {loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
                <span>Loading organizations...</span>
              </div>
            ) : filteredOrgs.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-[var(--text-muted)]">
                No matching organizations found.
              </div>
            ) : (
              filteredOrgs.map((item) => {
                const org = item.organization;
                const isSelected = selectedItem && String(selectedItem.organization.id) === String(org.id);
                const isActiveWs = String(activeOrgId) === String(org.id);

                return (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => setSelectedOrgId(String(org.id))}
                    className={`w-full text-left px-3.5 py-3 transition-colors flex items-center justify-between gap-3 border-l-3 ${
                      isSelected
                        ? 'border-l-[var(--primary)] bg-[var(--primary-light)]/50'
                        : 'border-l-transparent hover:bg-[var(--surface-container)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--surface-high)] border border-[var(--border)] font-mono text-[10px] font-bold text-[var(--text-main)] shrink-0">
                          {org.code || org.name.slice(0, 3).toUpperCase()}
                        </span>
                        <span className="text-xs font-bold text-[var(--text-main)] truncate">
                          {org.name}
                        </span>
                        {isActiveWs && (
                          <span
                            className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                            title="Currently active workspace"
                          />
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                        {org.industry || 'General Enterprise'} · {org.country || 'Global'}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5">
                        <div className="w-24 h-1.5 rounded-full bg-[var(--surface-high)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--primary)]"
                            style={{ width: `${Math.min(100, item.progress.overallPct)}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono font-semibold text-[var(--text-main)]">
                          {item.progress.overallPct}%
                        </span>
                        {item.submissions.pending > 0 && (
                          <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded">
                            {item.submissions.pending} pending
                          </span>
                        )}
                      </div>
                    </div>

                    <ChevronRight
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isSelected ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]/60'
                      }`}
                    />
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT SIDE PANE: Selected Organization Data, Progress & Current Updates */}
        <section className="flex-1 overflow-y-auto bg-[var(--background)]">
          {loading ? (
            <div className="h-full flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
              <span>Loading organization workspace summary...</span>
            </div>
          ) : !selectedItem ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-xs text-[var(--text-muted)]">
              <Building2 className="w-8 h-8 mb-2 opacity-40" />
              <p className="font-semibold text-[var(--text-main)]">Select an organization</p>
              <p className="mt-1">Choose a client organization from the left column to view its progress and updates.</p>
            </div>
          ) : (() => {
            const {
              organization: org,
              progress,
              submissions,
              targets,
              counts,
              recentUpdates,
              lastActivityAt
            } = selectedItem;
            const isActiveWs = String(activeOrgId) === String(org.id);

            return (
              <div className="flex flex-col">
                {/* Detail Top Header Bar */}
                <div className="px-6 py-4 bg-[var(--surface)] border-b border-[var(--border)] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-lg font-bold text-[var(--text-main)] truncate">
                        {org.name}
                      </h1>
                      <span className="px-1.5 py-0.5 rounded bg-[var(--surface-container)] border border-[var(--border)] font-mono text-[10px] font-bold text-[var(--text-muted)]">
                        {org.code}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                        {org.status || 'active'}
                      </span>
                      {isActiveWs && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--primary)] text-white inline-flex items-center gap-1">
                          <Check className="w-3 h-3" /> Active Workspace
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {org.industry || 'General Enterprise'} · {org.country || 'Global'} · {org.adoptedStandardsCount} adopted standard{org.adoptedStandardsCount === 1 ? '' : 's'} · Last updated {formatRelativeTime(lastActivityAt)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenWorkspace(org, '/dashboard')}
                    className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-1.5 shadow-sm shrink-0"
                  >
                    <span>Open Organization Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Quick Module Navigation Strip for This Organization */}
                <div className="px-6 py-2.5 bg-[var(--surface-container)] border-b border-[var(--border)] flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[var(--text-muted)] font-semibold mr-1">Go directly to:</span>
                  {[
                    { label: 'Submissions', path: '/submissions', icon: UploadCloud },
                    { label: 'Data Validation', path: '/validation', icon: CheckCircle2 },
                    { label: 'Targets', path: '/targets', icon: Target },
                    { label: 'ESG Standards & KPIs', path: '/esg-management', icon: Sliders },
                    { label: 'Reports', path: '/reporting', icon: FileSpreadsheet },
                    { label: 'Audit Logs', path: '/audit', icon: ShieldAlert },
                    { label: 'Users & Roles', path: '/users', icon: Users }
                  ].map((lnk) => {
                    const Icon = lnk.icon;
                    return (
                      <button
                        key={lnk.path}
                        type="button"
                        onClick={() => handleOpenWorkspace(org, lnk.path)}
                        className="px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] hover:text-[var(--primary)] text-[var(--text-main)] font-medium inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Icon className="w-3 h-3" />
                        <span>{lnk.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Main Structured Data Area */}
                <div className="p-6 flex flex-col gap-6">
                  {/* 1. Compact Progress & Key Figures Table Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-[var(--border)] rounded-lg bg-[var(--surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] overflow-hidden">
                    <div className="p-4">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                        <span>Overall ESG Progress</span>
                        <span className="font-mono text-sm font-bold text-[var(--text-main)]">{progress.overallPct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[var(--surface-high)] overflow-hidden mt-2">
                        <div
                          className="h-full rounded-full bg-[var(--primary)]"
                          style={{ width: `${Math.min(100, progress.overallPct)}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] mt-1.5">
                        Combined submission & target completion
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                        <span>Submission Completion</span>
                        <span className="font-mono text-sm font-bold text-emerald-700">{progress.submissionPct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[var(--surface-high)] overflow-hidden mt-2">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.min(100, progress.submissionPct)}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] mt-1.5">
                        {submissions.approved + submissions.validated} of {submissions.total} validated/approved
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                        <span>Target Progress</span>
                        <span className="font-mono text-sm font-bold text-blue-700">{progress.targetPct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[var(--surface-high)] overflow-hidden mt-2">
                        <div
                          className="h-full rounded-full bg-blue-500"
                          style={{ width: `${Math.min(100, progress.targetPct)}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] mt-1.5">
                        {targets.achieved} of {targets.total} targets achieved
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">
                        Workspace Inventory
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-[var(--text-muted)]">KPIs</span>
                          <span className="font-mono font-bold text-[var(--text-main)]">{counts.kpis}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[var(--text-muted)]">Evidence</span>
                          <span className="font-mono font-bold text-[var(--text-main)]">{counts.evidences}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[var(--text-muted)]">Reports</span>
                          <span className="font-mono font-bold text-[var(--text-main)]">{counts.reports}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[var(--text-muted)]">Users</span>
                          <span className="font-mono font-bold text-[var(--text-main)]">{counts.users}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 2. Submission Pipeline Breakdown Table */}
                  <div className="border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-hidden">
                    <div className="px-4 py-2.5 bg-[var(--surface-container)] border-b border-[var(--border)] flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-main)] inline-flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[var(--primary)]" />
                        Submission Pipeline Breakdown
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenWorkspace(org, '/submissions')}
                        className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                      >
                        View all submissions →
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-[11px] text-[var(--text-muted)] uppercase tracking-wider bg-[var(--surface-container)]/40">
                            <th className="py-2 px-4 font-semibold">Total Batches</th>
                            <th className="py-2 px-4 font-semibold">Approved</th>
                            <th className="py-2 px-4 font-semibold">Validated</th>
                            <th className="py-2 px-4 font-semibold">Pending Validation</th>
                            <th className="py-2 px-4 font-semibold">Correction Needed</th>
                            <th className="py-2 px-4 font-semibold">Drafts</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="font-mono font-bold text-sm">
                            <td className="py-3 px-4 text-[var(--text-main)]">{submissions.total}</td>
                            <td className="py-3 px-4 text-emerald-700">{submissions.approved}</td>
                            <td className="py-3 px-4 text-teal-700">{submissions.validated}</td>
                            <td className="py-3 px-4 text-blue-700">{submissions.pending}</td>
                            <td className="py-3 px-4 text-amber-700">
                              {submissions.requiresCorrection > 0 ? (
                                <span className="inline-flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  {submissions.requiresCorrection}
                                </span>
                              ) : (
                                0
                              )}
                            </td>
                            <td className="py-3 px-4 text-[var(--text-muted)]">{submissions.draft}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 3. Current Updates & Activity Log Table */}
                  <div className="border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-hidden">
                    <div className="px-4 py-2.5 bg-[var(--surface-container)] border-b border-[var(--border)] flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-main)] inline-flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-[var(--primary)]" />
                        Current Updates & Recent Activity
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenWorkspace(org, '/audit')}
                        className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                      >
                        Open full audit log →
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-[11px] text-[var(--text-muted)] uppercase tracking-wider bg-[var(--surface-container)]/40">
                            <th className="py-2 px-4 font-semibold w-[14%]">When</th>
                            <th className="py-2 px-4 font-semibold w-[16%]">Action</th>
                            <th className="py-2 px-4 font-semibold w-[48%]">Update Details</th>
                            <th className="py-2 px-4 font-semibold w-[22%]">Updated By</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)]">
                          {recentUpdates && recentUpdates.length > 0 ? (
                            recentUpdates.map((upd) => (
                              <tr key={upd.id} className="hover:bg-[var(--surface-container)]/50 transition-colors">
                                <td className="py-2.5 px-4 whitespace-nowrap text-[11px] text-[var(--text-muted)] font-mono">
                                  {formatRelativeTime(upd.timestamp)}
                                </td>
                                <td className="py-2.5 px-4 whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--surface-container)] border border-[var(--border)] text-[var(--text-main)]">
                                    {upd.action}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-[var(--text-main)] font-medium">
                                  {upd.message}
                                </td>
                                <td className="py-2.5 px-4 whitespace-nowrap text-[var(--text-muted)]">
                                  {upd.actorName}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="py-8 px-4 text-center text-xs text-[var(--text-muted)]">
                                No recent updates recorded for {org.name} yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </section>
      </div>
    </div>
  );
};

export default ConsultantPortfolio;
