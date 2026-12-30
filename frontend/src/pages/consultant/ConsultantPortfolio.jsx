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
  FileText,
  Plus,
  Settings2,
  Archive,
  RotateCcw,
  X,
  Mail,
  Phone,
  MapPin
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

const EMPTY_ORG_FORM = {
  name: '',
  industry: 'Manufacturing & Services',
  country: 'United States',
  code: '',
  email: '',
  contactNumber: '',
  address: '',
  status: 'active'
};

const getStatusBadgeClasses = (status) => {
  if (status === 'inactive') {
    return 'bg-amber-100 text-amber-800 border-amber-200';
  }
  if (status === 'archived') {
    return 'bg-slate-200 text-slate-700 border-slate-300';
  }
  return 'bg-emerald-100 text-emerald-800 border-emerald-200';
};

const ConsultantPortfolio = () => {
  const navigate = useNavigate();
  const { user, role, activePeriod, organization: activeOrg, switchOrganization, logout } = useAuth();
  const { toast, confirm } = useToast();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [savingOrg, setSavingOrg] = useState(false);
  const [orgForm, setOrgForm] = useState(EMPTY_ORG_FORM);
  const [managedOrg, setManagedOrg] = useState(null);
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

  const fetchPortfolio = async (isRefresh = false, nextSelectedId = null, includeArchivedFlag = showArchived) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const res = await api.get('/organizations/consultant-summary', {
        params: includeArchivedFlag ? { includeArchived: 'true' } : undefined
      });
      if (res.data.success) {
        const list = res.data.data.organizations || [];
        setTotals(res.data.data.totals || {});
        setOrgSummaries(list);

        if (nextSelectedId && list.some((item) => String(item.organization.id) === String(nextSelectedId))) {
          setSelectedOrgId(String(nextSelectedId));
        } else if (list.length > 0) {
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
        } else {
          setSelectedOrgId('');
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
    fetchPortfolio(false, null, showArchived);
  }, [showArchived]);

  const openCreateModal = () => {
    setOrgForm({ ...EMPTY_ORG_FORM });
    setIsCreateOpen(true);
  };

  const openManageModal = (org) => {
    setManagedOrg(org);
    setOrgForm({
      name: org.name || '',
      industry: org.industry || '',
      country: org.country || '',
      code: org.code || '',
      email: org.email || '',
      contactNumber: org.contactNumber || '',
      address: org.address || '',
      status: org.status || 'active'
    });
    setIsManageOpen(true);
  };

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    if (!orgForm.name.trim()) {
      toast.warning('Organization name is required');
      return;
    }

    try {
      setSavingOrg(true);
      const res = await api.post('/organizations', {
        name: orgForm.name.trim(),
        industry: orgForm.industry.trim(),
        country: orgForm.country.trim(),
        code: orgForm.code.trim().toUpperCase() || undefined,
        email: orgForm.email.trim() || undefined,
        contactNumber: orgForm.contactNumber.trim() || undefined,
        address: orgForm.address.trim() || undefined
      });
      if (res.data.success) {
        const created = res.data.data;
        toast.success(`Organization "${created.name}" created successfully`);
        setIsCreateOpen(false);
        setOrgForm({ ...EMPTY_ORG_FORM });
        await fetchPortfolio(true, created._id, showArchived);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create organization');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleUpdateOrg = async (e) => {
    e.preventDefault();
    if (!managedOrg) return;
    if (!orgForm.name.trim()) {
      toast.warning('Organization name is required');
      return;
    }

    try {
      setSavingOrg(true);
      const orgId = managedOrg.id || managedOrg._id;
      const res = await api.patch(`/organizations/${orgId}`, {
        name: orgForm.name.trim(),
        industry: orgForm.industry.trim(),
        country: orgForm.country.trim(),
        code: orgForm.code.trim().toUpperCase(),
        email: orgForm.email.trim(),
        contactNumber: orgForm.contactNumber.trim(),
        address: orgForm.address.trim(),
        status: orgForm.status
      });
      if (res.data.success) {
        const updated = res.data.data;
        toast.success(`Updated "${updated.name}"`);
        if (String(activeOrg?.id || activeOrg?._id) === String(updated._id)) {
          switchOrganization({
            id: updated._id,
            _id: updated._id,
            name: updated.name,
            code: updated.code,
            industry: updated.industry
          });
        }
        setIsManageOpen(false);
        setManagedOrg(null);
        await fetchPortfolio(true, updated._id, showArchived);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update organization');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleArchiveOrg = async (org) => {
    const proceed = await confirm({
      title: `Archive "${org.name}"?`,
      message: 'This organization will be hidden from the active portfolio. Historical submissions, reports, and audit logs will be safely preserved.',
      confirmText: 'Archive Organization',
      cancelText: 'Cancel',
      type: 'warning'
    });
    if (!proceed) return;

    try {
      setSavingOrg(true);
      const orgId = org.id || org._id;
      const res = await api.delete(`/organizations/${orgId}`);
      if (res.data.success) {
        toast.info(`"${org.name}" has been archived`);
        setIsManageOpen(false);
        setManagedOrg(null);
        await fetchPortfolio(true, showArchived ? orgId : null, showArchived);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to archive organization');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleRestoreOrg = async (org) => {
    try {
      setSavingOrg(true);
      const orgId = org.id || org._id;
      const res = await api.patch(`/organizations/${orgId}`, { status: 'active' });
      if (res.data.success) {
        toast.success(`"${org.name}" restored to active`);
        setIsManageOpen(false);
        setManagedOrg(null);
        await fetchPortfolio(true, orgId, showArchived);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to restore organization');
    } finally {
      setSavingOrg(false);
    }
  };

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
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] truncate">
                Client Organizations ({filteredOrgs.length})
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="px-2 py-1 rounded-md bg-[var(--primary)] text-white text-[11px] font-semibold hover:opacity-95 transition-opacity inline-flex items-center gap-1 shadow-xs"
                  title="Create new client organization"
                >
                  <Plus className="w-3 h-3" />
                  <span>New Org</span>
                </button>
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
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] cursor-pointer select-none w-fit">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-[var(--border)] accent-[var(--primary)]"
              />
              <span>Show archived organizations</span>
            </label>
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
                        {org.status === 'archived' && (
                          <span className="px-1 py-0.2 rounded text-[9px] font-bold uppercase bg-slate-200 text-slate-600 shrink-0">
                            Archived
                          </span>
                        )}
                        {org.status === 'inactive' && (
                          <span className="px-1 py-0.2 rounded text-[9px] font-bold uppercase bg-amber-100 text-amber-700 shrink-0">
                            Inactive
                          </span>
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
              <p className="mt-1 mb-4">Choose a client organization from the left column or create a new one.</p>
              <button
                type="button"
                onClick={openCreateModal}
                className="px-3.5 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Organization</span>
              </button>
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
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getStatusBadgeClasses(org.status)}`}>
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
                    {(org.email || org.contactNumber || org.address) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)] mt-1">
                        {org.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3 h-3" /> {org.email}
                          </span>
                        )}
                        {org.contactNumber && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {org.contactNumber}
                          </span>
                        )}
                        {org.address && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {org.address}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openManageModal(org)}
                      className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-container)] hover:border-[var(--primary)]/50 text-[var(--text-main)] text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>Manage</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenWorkspace(org, '/dashboard')}
                      className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <span>Open Organization Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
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

      {/* Modal: Create Organization */}
      {isCreateOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-lg p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)] mb-4">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[var(--primary-light)] text-[var(--primary)] flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-main)]">Create Client Organization</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">Provision a new isolated ESG tenant workspace.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-main)] p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrg} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1 text-[var(--text-main)]">Organization Legal Name *</label>
                <input
                  type="text"
                  value={orgForm.name}
                  onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
                  placeholder="e.g. Apex CleanEnergy Corp."
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1 text-[var(--text-main)]">Industry Sector</label>
                  <input
                    type="text"
                    value={orgForm.industry}
                    onChange={(e) => setOrgForm({ ...orgForm, industry: e.target.value })}
                    placeholder="e.g. Renewable Energy"
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[var(--text-main)]">Tenant Code</label>
                  <input
                    type="text"
                    value={orgForm.code}
                    onChange={(e) => setOrgForm({ ...orgForm, code: e.target.value.toUpperCase() })}
                    placeholder="Auto-generated if blank"
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs font-mono uppercase text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1 text-[var(--text-main)]">Country</label>
                  <input
                    type="text"
                    value={orgForm.country}
                    onChange={(e) => setOrgForm({ ...orgForm, country: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[var(--text-main)]">Contact Number</label>
                  <input
                    type="text"
                    value={orgForm.contactNumber}
                    onChange={(e) => setOrgForm({ ...orgForm, contactNumber: e.target.value })}
                    placeholder="+1 (555) 000-0000"
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[var(--text-main)]">Compliance Email</label>
                <input
                  type="email"
                  value={orgForm.email}
                  onChange={(e) => setOrgForm({ ...orgForm, email: e.target.value })}
                  placeholder="sustainability@company.com"
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[var(--text-main)]">Address</label>
                <input
                  type="text"
                  value={orgForm.address}
                  onChange={(e) => setOrgForm({ ...orgForm, address: e.target.value })}
                  placeholder="Street, city, postal code"
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  disabled={savingOrg}
                  className="px-3.5 py-1.5 rounded-lg border border-[var(--border)] text-xs font-semibold hover:bg-[var(--surface-container)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOrg}
                  className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {savingOrg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Organization</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Manage Organization */}
      {isManageOpen && managedOrg && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-lg p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)] mb-4">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[var(--primary-light)] text-[var(--primary)] flex items-center justify-center">
                  <Settings2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-main)]">Manage Organization</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">Update profile details, tenant status, or archive {managedOrg.name}.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsManageOpen(false);
                  setManagedOrg(null);
                }}
                className="text-[var(--text-muted)] hover:text-[var(--text-main)] p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateOrg} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1 text-[var(--text-main)]">Organization Legal Name *</label>
                <input
                  type="text"
                  value={orgForm.name}
                  onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1 text-[var(--text-main)]">Industry Sector</label>
                  <input
                    type="text"
                    value={orgForm.industry}
                    onChange={(e) => setOrgForm({ ...orgForm, industry: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[var(--text-main)]">Tenant Code</label>
                  <input
                    type="text"
                    value={orgForm.code}
                    onChange={(e) => setOrgForm({ ...orgForm, code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs font-mono uppercase text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1 text-[var(--text-main)]">Country</label>
                  <input
                    type="text"
                    value={orgForm.country}
                    onChange={(e) => setOrgForm({ ...orgForm, country: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[var(--text-main)]">Contact Number</label>
                  <input
                    type="text"
                    value={orgForm.contactNumber}
                    onChange={(e) => setOrgForm({ ...orgForm, contactNumber: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[var(--text-main)]">Status</label>
                  <select
                    value={orgForm.status}
                    onChange={(e) => setOrgForm({ ...orgForm, status: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    {managedOrg.status === 'archived' && <option value="archived">Archived</option>}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[var(--text-main)]">Compliance Email</label>
                <input
                  type="email"
                  value={orgForm.email}
                  onChange={(e) => setOrgForm({ ...orgForm, email: e.target.value })}
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[var(--text-main)]">Address</label>
                <input
                  type="text"
                  value={orgForm.address}
                  onChange={(e) => setOrgForm({ ...orgForm, address: e.target.value })}
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              {/* Lifecycle Controls */}
              <div className="mt-2 pt-3 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  {managedOrg.status === 'archived' ? (
                    <button
                      type="button"
                      disabled={savingOrg}
                      onClick={() => handleRestoreOrg(managedOrg)}
                      className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore Organization</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={savingOrg}
                      onClick={() => handleArchiveOrg(managedOrg)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive Organization</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={savingOrg}
                    onClick={() => {
                      setIsManageOpen(false);
                      setManagedOrg(null);
                    }}
                    className="px-3.5 py-1.5 rounded-lg border border-[var(--border)] text-xs font-semibold hover:bg-[var(--surface-container)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingOrg}
                    className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1.5"
                  >
                    {savingOrg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save Changes</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ConsultantPortfolio;
