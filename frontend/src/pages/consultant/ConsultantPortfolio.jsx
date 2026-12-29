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
  Calendar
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
        setTotals(res.data.data.totals || {});
        setOrgSummaries(res.data.data.organizations || []);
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

  const activeOrgId = activeOrg?.id || activeOrg?._id || '';

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text-main)] flex flex-col">
      {/* Standalone Consultant Portal Top Bar */}
      <header className="sticky top-0 z-40 h-16 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--border)] px-4 sm:px-8 flex items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-700 shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-[var(--text-main)] truncate">
                ESG Advisory Portal
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 border border-teal-200 hidden sm:inline">
                {role === 'platform_admin' ? 'Platform Admin' : 'Consultant'}
              </span>
            </div>
            <div className="text-[10px] text-[var(--text-muted)] truncate hidden sm:block">
              Multi-Organization Client Portfolio & Oversight
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--surface-container)] border border-[var(--border)] text-xs font-semibold text-[var(--text-main)]">
            <Calendar className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>{activePeriod}</span>
          </div>

          <Link
            to="/cheat-login"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 text-xs font-bold hover:border-amber-500 transition-colors"
            title="Switch Demo Role"
          >
            <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            <span className="hidden sm:inline">Switch Role</span>
          </Link>

          <div className="hidden sm:flex flex-col text-right leading-tight px-2 border-l border-[var(--border)]">
            <span className="text-xs font-bold text-[var(--text-main)]">{user?.name || 'Consultant'}</span>
            <span className="text-[10px] text-[var(--text-muted)]">{user?.email || ''}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-semibold text-[var(--text-muted)] inline-flex items-center gap-1.5 transition-colors"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Standalone Portal Content */}
      <main className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-7 flex-1 flex flex-col gap-6 pb-12">
        {/* Top Page Title & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
              Client Organizations Overview
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Review ESG progress, submission pipelines, targets, and latest updates — select any organization to enter and manage its workspace.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search organization or industry..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[var(--surface)] border border-[var(--border)] rounded-lg text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => fetchPortfolio(true)}
              className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-container)] text-xs font-semibold text-[var(--text-main)] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              title="Refresh portfolio summary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

      {/* Portfolio KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-1">
            <span className="font-semibold">Client Organizations</span>
            <Building2 className="w-4 h-4 text-[var(--primary)]" />
          </div>
          <div className="text-2xl font-bold text-[var(--text-main)] font-mono">
            {totals.totalOrganizations || 0}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">
            Active workspaces under oversight
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-1">
            <span className="font-semibold">Avg. ESG Progress</span>
            <Target className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-[var(--text-main)] font-mono">
            {totals.avgProgressPct || 0}%
          </div>
          <div className="w-full h-1.5 rounded-full bg-[var(--surface-high)] overflow-hidden mt-2">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${Math.min(100, totals.avgProgressPct || 0)}%` }}
            />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-1">
            <span className="font-semibold">Awaiting Action</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[var(--text-main)] font-mono">
              {totals.pendingValidations || 0}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">pending validation</span>
          </div>
          <div className="text-[11px] text-amber-700 font-medium mt-1">
            {totals.correctionNeeded || 0} flagged for correction
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-1">
            <span className="font-semibold">Approved & Evidence</span>
            <CheckCircle2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[var(--text-main)] font-mono">
              {totals.approvedSubmissions || 0}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">approved batches</span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">
            {totals.totalEvidences || 0} evidence documents stored
          </div>
        </div>
      </div>

      {/* Organization Summary Cards */}
      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
          <span>Loading organization summaries...</span>
        </div>
      ) : filteredOrgs.length === 0 ? (
        <div className="p-10 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-center text-xs text-[var(--text-muted)]">
          No organizations matched your search.
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {filteredOrgs.map((item) => {
            const { organization: org, progress, submissions, targets, counts, recentUpdates, lastActivityAt } = item;
            const isActiveWorkspace = String(activeOrgId) === String(org.id || org._id);

            return (
              <div
                key={org.id}
                className={`rounded-2xl bg-[var(--surface)] border shadow-xs overflow-hidden transition-colors ${
                  isActiveWorkspace ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]/20' : 'border-[var(--border)]'
                }`}
              >
                {/* Card Top Header */}
                <div className="px-5 py-4 bg-[var(--surface-container)] border-b border-[var(--border)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[var(--primary-light)] border border-[var(--primary)]/20 flex items-center justify-center text-[var(--primary)] font-bold text-xs shrink-0">
                      {org.code || org.name.slice(0, 3).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-[var(--text-main)] truncate">
                          {org.name}
                        </h2>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                          {org.status || 'active'}
                        </span>
                        {isActiveWorkspace && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--primary)] text-white inline-flex items-center gap-1">
                            <Check className="w-3 h-3" /> Active Workspace
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {org.industry || 'General Enterprise'} · {org.country || 'Global'} · {org.adoptedStandardsCount} adopted standard{org.adoptedStandardsCount === 1 ? '' : 's'} · Last update {formatRelativeTime(lastActivityAt)}
                      </p>
                    </div>
                  </div>

                  {/* Action Buttons: Open Full Workspace + Quick Module Jumps */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenWorkspace(org, '/dashboard')}
                      className="px-3.5 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <span>Manage Organization</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Card Body: Left Progress & Metrics | Right Current Updates */}
                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left: Progress Bars & Key Counts */}
                  <div className="lg:col-span-7 flex flex-col gap-4">
                    {/* Overall + Submission + Target Progress Bars */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl bg-[var(--surface-container)] border border-[var(--border)]">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">
                          <span>Overall Progress</span>
                          <span className="font-mono text-[var(--text-main)] font-bold">{progress.overallPct}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[var(--surface-high)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--primary)] transition-all"
                            style={{ width: `${Math.min(100, progress.overallPct)}%` }}
                          />
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-[var(--surface-container)] border border-[var(--border)]">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">
                          <span>Submissions Ready</span>
                          <span className="font-mono text-emerald-700 font-bold">{progress.submissionPct}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[var(--surface-high)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all"
                            style={{ width: `${Math.min(100, progress.submissionPct)}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] mt-1">
                          {submissions.approved + submissions.validated}/{submissions.total} validated/approved
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-[var(--surface-container)] border border-[var(--border)]">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">
                          <span>Targets Progress</span>
                          <span className="font-mono text-blue-700 font-bold">{progress.targetPct}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[var(--surface-high)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-blue-500 transition-all"
                            style={{ width: `${Math.min(100, progress.targetPct)}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] mt-1">
                          {targets.achieved}/{targets.total} targets achieved
                        </div>
                      </div>
                    </div>

                    {/* Submission Status Pills + Resource Counts */}
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                        Approved: {submissions.approved}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 font-semibold">
                        Pending Validation: {submissions.pending}
                      </span>
                      {submissions.requiresCorrection > 0 && (
                        <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-semibold inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          Correction Needed: {submissions.requiresCorrection}
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-container)] text-[var(--text-muted)] border border-[var(--border)] font-medium">
                        Drafts: {submissions.draft}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-container)] text-[var(--text-muted)] border border-[var(--border)] font-medium">
                        KPIs: <strong className="text-[var(--text-main)]">{counts.kpis}</strong>
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-container)] text-[var(--text-muted)] border border-[var(--border)] font-medium">
                        Evidence: <strong className="text-[var(--text-main)]">{counts.evidences}</strong>
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-container)] text-[var(--text-muted)] border border-[var(--border)] font-medium">
                        Reports: <strong className="text-[var(--text-main)]">{counts.reports}</strong>
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-container)] text-[var(--text-muted)] border border-[var(--border)] font-medium">
                        Users: <strong className="text-[var(--text-main)]">{counts.users}</strong>
                      </span>
                    </div>

                    {/* Quick Jump Management Links */}
                    <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="text-[var(--text-muted)] font-semibold mr-1">Quick Manage:</span>
                      {[
                        { label: 'Submissions', path: '/submissions', icon: UploadCloud },
                        { label: 'Validation', path: '/validation', icon: CheckCircle2 },
                        { label: 'Targets', path: '/targets', icon: Target },
                        { label: 'ESG Standards', path: '/esg-management', icon: Sliders },
                        { label: 'Reports', path: '/reporting', icon: FileSpreadsheet },
                        { label: 'Users', path: '/users', icon: Users }
                      ].map((lnk) => {
                        const Icon = lnk.icon;
                        return (
                          <button
                            key={lnk.path}
                            type="button"
                            onClick={() => handleOpenWorkspace(org, lnk.path)}
                            className="px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] hover:text-[var(--primary)] text-[var(--text-main)] font-medium inline-flex items-center gap-1 transition-colors"
                          >
                            <Icon className="w-3 h-3" />
                            <span>{lnk.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Current Updates Feed */}
                  <div className="lg:col-span-5 rounded-xl bg-[var(--surface-container)] border border-[var(--border)] p-3.5 flex flex-col">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-bold text-[var(--text-main)] inline-flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-[var(--primary)]" />
                        Current Updates
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">Latest activity</span>
                    </div>

                    {recentUpdates && recentUpdates.length > 0 ? (
                      <div className="flex flex-col divide-y divide-[var(--border)]">
                        {recentUpdates.map((upd) => (
                          <div key={upd.id} className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-2 text-[11px]">
                            <div className="min-w-0">
                              <div className="font-medium text-[var(--text-main)] leading-snug line-clamp-2">
                                {upd.message}
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                                {upd.actorName} · <span className="font-mono">{upd.action}</span>
                              </div>
                            </div>
                            <span className="text-[10px] text-[var(--text-muted)] whitespace-nowrap shrink-0 mt-0.5">
                              {formatRelativeTime(upd.timestamp)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex-1 flex items-center justify-center py-6 text-[11px] text-[var(--text-muted)]">
                        No recent updates recorded yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </main>
    </div>
  );
};

export default ConsultantPortfolio;
