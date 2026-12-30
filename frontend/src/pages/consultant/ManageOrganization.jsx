import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Settings2,
  Users,
  Activity,
  ShieldAlert,
  RefreshCw,
  Loader2,
  Save,
  Plus,
  Search,
  Ban,
  CheckCircle2,
  UserX,
  UserCheck,
  Pencil,
  Trash2,
  Archive,
  RotateCcw,
  AlertTriangle,
  X,
  LogOut,
  Zap,
  Calendar,
  FileText,
  Target,
  FileSpreadsheet,
  UploadCloud,
  Sliders,
  PauseCircle,
  PlayCircle
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const formatRelativeTime = (isoDate) => {
  if (!isoDate) return '—';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (diffMs < 0) {
    return new Date(isoDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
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

const getOrgStatusClasses = (status) => {
  if (status === 'inactive') return 'bg-amber-100 text-amber-800 border-amber-200';
  if (status === 'archived') return 'bg-slate-200 text-slate-700 border-slate-300';
  return 'bg-emerald-100 text-emerald-800 border-emerald-200';
};

const getUserStatusBadge = (status) => {
  if (status === 'suspended') {
    return { label: 'BLOCKED', classes: 'bg-red-100 text-red-800 border-red-200' };
  }
  if (status === 'inactive') {
    return { label: 'INACTIVE', classes: 'bg-amber-100 text-amber-800 border-amber-200' };
  }
  return { label: 'ACTIVE', classes: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
};

const ManageOrganization = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: currentUser, role, activePeriod, organization: activeOrg, switchOrganization, logout } = useAuth();
  const { toast, confirm } = useToast();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'users' | 'activity' | 'danger'

  // Organization state
  const [org, setOrg] = useState(null);
  const [stats, setStats] = useState({
    users: { total: 0, active: 0, suspended: 0, inactive: 0 },
    submissions: 0,
    targets: 0,
    evidences: 0,
    reports: 0,
    audits: 0
  });
  const [recentActivity, setRecentActivity] = useState([]);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    name: '',
    code: '',
    industry: '',
    country: '',
    email: '',
    contactNumber: '',
    address: '',
    status: 'active'
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Users state
  const [orgUsers, setOrgUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all'); // 'all' | 'active' | 'suspended' | 'inactive'
  const [busyUserId, setBusyUserId] = useState('');

  // Add / Edit User modals
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [addUserForm, setAddUserForm] = useState({
    name: '',
    email: '',
    password: 'password123',
    roleId: '',
    roleCode: 'esg_manager',
    title: '',
    department: ''
  });

  const [editingUser, setEditingUser] = useState(null);
  const [editUserForm, setEditUserForm] = useState({
    name: '',
    title: '',
    department: '',
    roleId: '',
    password: ''
  });

  // Danger zone state
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const fetchAll = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const [overviewRes, usersRes, rolesRes] = await Promise.all([
        api.get(`/organizations/${id}/overview`),
        api.get('/users', { params: { organizationId: id } }),
        api.get('/roles')
      ]);

      if (overviewRes.data.success) {
        const data = overviewRes.data.data;
        const o = data.organization;
        setOrg(o);
        setStats(data.stats);
        setRecentActivity(data.recentActivity || []);
        setProfileForm({
          name: o.name || '',
          code: o.code || '',
          industry: o.industry || '',
          country: o.country || '',
          email: o.email || '',
          contactNumber: o.contactNumber || '',
          address: o.address || '',
          status: o.status || 'active'
        });
      }

      if (usersRes.data.success) {
        setOrgUsers(usersRes.data.data || []);
      }

      if (rolesRes.data.success) {
        const rList = rolesRes.data.data || [];
        setRoles(rList);
        if (rList.length > 0 && !addUserForm.roleId) {
          const defaultRole = rList.find((r) => r.code === 'esg_manager') || rList[0];
          setAddUserForm((prev) => ({
            ...prev,
            roleId: defaultRole._id,
            roleCode: defaultRole.code
          }));
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load organization details');
      if (err.response?.status === 404) {
        navigate('/consultant');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [id]);

  const handleOpenWorkspace = (targetRoute = '/dashboard') => {
    if (!org) return;
    switchOrganization({
      id: org._id,
      _id: org._id,
      name: org.name,
      code: org.code,
      industry: org.industry
    });
    toast.info(`Switched active workspace to ${org.name}`);
    navigate(targetRoute);
  };

  // Profile Save
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profileForm.name.trim()) {
      toast.warning('Organization name is required');
      return;
    }

    try {
      setSavingProfile(true);
      const res = await api.patch(`/organizations/${id}`, {
        name: profileForm.name.trim(),
        code: profileForm.code.trim().toUpperCase(),
        industry: profileForm.industry.trim(),
        country: profileForm.country.trim(),
        email: profileForm.email.trim(),
        contactNumber: profileForm.contactNumber.trim(),
        address: profileForm.address.trim(),
        status: profileForm.status
      });
      if (res.data.success) {
        const updated = res.data.data;
        toast.success(`Organization "${updated.name}" updated successfully`);
        if (String(activeOrg?.id || activeOrg?._id) === String(updated._id)) {
          switchOrganization({
            id: updated._id,
            _id: updated._id,
            name: updated.name,
            code: updated.code,
            industry: updated.industry
          });
        }
        await fetchAll(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update organization');
    } finally {
      setSavingProfile(false);
    }
  };

  // User Actions
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!addUserForm.name.trim() || !addUserForm.email.trim() || !addUserForm.password) {
      toast.warning('Name, email, and password are required');
      return;
    }

    try {
      setSavingUser(true);
      const res = await api.post('/users', {
        ...addUserForm,
        organizationId: id
      });
      if (res.data.success) {
        toast.success(`User "${addUserForm.name}" added to ${org?.name}`);
        setIsAddUserOpen(false);
        setAddUserForm((prev) => ({
          ...prev,
          name: '',
          email: '',
          password: 'password123',
          title: '',
          department: ''
        }));
        await fetchAll(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create user');
    } finally {
      setSavingUser(false);
    }
  };

  const openEditUserModal = (u) => {
    setEditingUser(u);
    setEditUserForm({
      name: u.name || '',
      title: u.title || '',
      department: u.department || '',
      roleId: u.roleId?._id || '',
      password: ''
    });
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editUserForm.name.trim()) {
      toast.warning('User name is required');
      return;
    }

    try {
      setSavingUser(true);
      const payload = {
        name: editUserForm.name.trim(),
        title: editUserForm.title.trim(),
        department: editUserForm.department.trim(),
        roleId: editUserForm.roleId || undefined
      };
      if (editUserForm.password.trim()) {
        payload.password = editUserForm.password.trim();
      }

      const res = await api.patch(`/users/${editingUser._id}`, payload);
      if (res.data.success) {
        toast.success(`Updated user "${editUserForm.name}"`);
        setEditingUser(null);
        await fetchAll(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update user');
    } finally {
      setSavingUser(false);
    }
  };

  const handleChangeUserStatus = async (u, nextStatus) => {
    if (nextStatus === 'suspended') {
      const proceed = await confirm({
        title: `Block "${u.name}"?`,
        message: `${u.name} (${u.email}) will be immediately blocked from signing in and accessing the platform until unblocked.`,
        confirmText: 'Block User',
        cancelText: 'Cancel',
        type: 'warning'
      });
      if (!proceed) return;
    }

    try {
      setBusyUserId(u._id);
      const res = await api.patch(`/users/${u._id}/status`, { status: nextStatus });
      if (res.data.success) {
        const msg =
          nextStatus === 'suspended'
            ? `"${u.name}" has been blocked`
            : nextStatus === 'active'
              ? `"${u.name}" is now active`
              : `"${u.name}" has been deactivated`;
        toast.info(msg);
        await fetchAll(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update user status');
    } finally {
      setBusyUserId('');
    }
  };

  const handleDeleteUser = async (u) => {
    const proceed = await confirm({
      title: `Remove "${u.name}"?`,
      message: `Permanently delete ${u.name} (${u.email}) from ${org?.name}? This action cannot be undone.`,
      confirmText: 'Delete User',
      cancelText: 'Cancel',
      type: 'danger'
    });
    if (!proceed) return;

    try {
      setBusyUserId(u._id);
      const res = await api.delete(`/users/${u._id}`);
      if (res.data.success) {
        toast.success(`User "${u.name}" removed`);
        await fetchAll(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove user');
    } finally {
      setBusyUserId('');
    }
  };

  // Lifecycle & Danger Zone Actions
  const handleToggleOrgActive = async () => {
    if (!org) return;
    const nextStatus = org.status === 'active' ? 'inactive' : 'active';
    const proceed = await confirm({
      title: nextStatus === 'inactive' ? `Pause "${org.name}"?` : `Activate "${org.name}"?`,
      message:
        nextStatus === 'inactive'
          ? 'Marking this organization as inactive pauses its operational status while keeping it visible in the portfolio.'
          : 'Restore this organization to active operational status.',
      confirmText: nextStatus === 'inactive' ? 'Set Inactive' : 'Set Active',
      cancelText: 'Cancel',
      type: 'warning'
    });
    if (!proceed) return;

    try {
      setLifecycleBusy(true);
      const res = await api.patch(`/organizations/${id}`, { status: nextStatus });
      if (res.data.success) {
        toast.success(`Organization status set to ${nextStatus}`);
        await fetchAll(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleArchiveOrg = async () => {
    if (!org) return;
    const proceed = await confirm({
      title: `Archive "${org.name}"?`,
      message:
        'Archiving hides this organization from the active consultant portfolio. All historical submissions, evidence, targets, and audit logs will be safely preserved and can be restored anytime.',
      confirmText: 'Archive Organization',
      cancelText: 'Cancel',
      type: 'warning'
    });
    if (!proceed) return;

    try {
      setLifecycleBusy(true);
      const res = await api.delete(`/organizations/${id}`);
      if (res.data.success) {
        toast.info(`"${org.name}" has been archived`);
        await fetchAll(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to archive organization');
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleRestoreOrg = async () => {
    if (!org) return;
    try {
      setLifecycleBusy(true);
      const res = await api.patch(`/organizations/${id}`, { status: 'active' });
      if (res.data.success) {
        toast.success(`"${org.name}" restored to active`);
        await fetchAll(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to restore organization');
    } finally {
      setLifecycleBusy(false);
    }
  };

  const canPermanentDelete =
    org &&
    deleteConfirmText.trim() !== '' &&
    (deleteConfirmText.trim().toLowerCase() === (org.name || '').trim().toLowerCase() ||
      (org.code && deleteConfirmText.trim().toUpperCase() === org.code.trim().toUpperCase()));

  const handlePermanentDeleteOrg = async () => {
    if (!org || !canPermanentDelete) return;
    const proceed = await confirm({
      title: `Permanently Delete "${org.name}"?`,
      message:
        'This will irreversibly erase the organization, its users, ESG submissions, targets, evidence files, reports, and audit logs. This cannot be undone.',
      confirmText: 'Permanently Delete',
      cancelText: 'Cancel',
      type: 'danger'
    });
    if (!proceed) return;

    try {
      setLifecycleBusy(true);
      const res = await api.delete(`/organizations/${id}/permanent`);
      if (res.data.success) {
        toast.success(`"${org.name}" permanently deleted`);
        navigate('/consultant');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to permanently delete organization');
      setLifecycleBusy(false);
    }
  };

  const filteredUsers = orgUsers.filter((u) => {
    if (userStatusFilter !== 'all' && u.status !== userStatusFilter) return false;
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.roleId?.name || '').toLowerCase().includes(q) ||
      (u.department || '').toLowerCase().includes(q) ||
      (u.title || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text-main)] flex flex-col">
      {/* Slim Standalone Enterprise Top Bar */}
      <header className="h-14 bg-[var(--surface)] border-b border-[var(--border)] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/consultant')}
            className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-container)] hover:border-[var(--primary)] hover:text-[var(--primary)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Portfolio</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-700 shrink-0">
              <Settings2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-[var(--text-main)] truncate">
                  {org ? org.name : 'Manage Organization'}
                </span>
                {org?.code && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--surface-container)] border border-[var(--border)] font-mono text-[10px] font-bold text-[var(--text-muted)] hidden sm:inline">
                    {org.code}
                  </span>
                )}
                {org?.status && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border hidden md:inline ${getOrgStatusClasses(
                      org.status
                    )}`}
                  >
                    {org.status}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => fetchAll(true)}
            className="p-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-container)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors disabled:opacity-50"
            title="Refresh organization data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          {org && (
            <button
              type="button"
              onClick={() => handleOpenWorkspace('/dashboard')}
              className="px-3 py-1.5 rounded-md bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity inline-flex items-center gap-1.5 shadow-xs"
            >
              <span className="hidden sm:inline">Open Workspace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--surface-container)] border border-[var(--border)] text-[11px] font-semibold text-[var(--text-main)]">
            <Calendar className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>{activePeriod}</span>
          </div>

          <Link
            to="/cheat-login"
            className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-800 text-[11px] font-bold hover:border-amber-500 transition-colors"
            title="Switch Demo Role"
          >
            <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            <span className="hidden md:inline">Switch Role</span>
          </Link>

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

      {/* Body */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)] py-20">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--primary)]" />
          <span>Loading organization management console...</span>
        </div>
      ) : !org ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-xs text-[var(--text-muted)]">
          <Building2 className="w-8 h-8 mb-2 opacity-40" />
          <p className="font-semibold text-[var(--text-main)]">Organization not found</p>
          <button
            type="button"
            onClick={() => navigate('/consultant')}
            className="mt-4 px-3.5 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold"
          >
            Return to Consultant Portfolio
          </button>
        </div>
      ) : (
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
          {/* Status Banner if Inactive or Archived */}
          {org.status !== 'active' && (
            <div
              className={`px-4 py-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                org.status === 'archived'
                  ? 'bg-slate-100 border-slate-300 text-slate-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  This organization is currently <strong>{org.status.toUpperCase()}</strong>.
                  {org.status === 'archived'
                    ? ' It is hidden from the default active portfolio.'
                    : ' Operational activity is paused.'}
                </span>
              </div>
              <button
                type="button"
                disabled={lifecycleBusy}
                onClick={handleRestoreOrg}
                className="px-3 py-1.5 rounded-md bg-emerald-600 text-white font-semibold hover:bg-emerald-700 inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore to Active</span>
              </button>
            </div>
          )}

          {/* Compact Inventory KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
              <div className="text-[11px] font-semibold text-[var(--text-muted)] flex items-center justify-between">
                <span>Users</span>
                <Users className="w-3.5 h-3.5 text-[var(--primary)]" />
              </div>
              <div className="text-xl font-bold font-mono text-[var(--text-main)] mt-1">{stats.users.total}</div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1 flex items-center gap-2">
                <span className="text-emerald-700 font-semibold">{stats.users.active} active</span>
                {stats.users.suspended > 0 && (
                  <span className="text-red-700 font-semibold">{stats.users.suspended} blocked</span>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
              <div className="text-[11px] font-semibold text-[var(--text-muted)] flex items-center justify-between">
                <span>Submissions</span>
                <UploadCloud className="w-3.5 h-3.5 text-[var(--primary)]" />
              </div>
              <div className="text-xl font-bold font-mono text-[var(--text-main)] mt-1">{stats.submissions}</div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1">Disclosure batches</div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
              <div className="text-[11px] font-semibold text-[var(--text-muted)] flex items-center justify-between">
                <span>ESG Targets</span>
                <Target className="w-3.5 h-3.5 text-[var(--primary)]" />
              </div>
              <div className="text-xl font-bold font-mono text-[var(--text-main)] mt-1">{stats.targets}</div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1">Configured trajectories</div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
              <div className="text-[11px] font-semibold text-[var(--text-muted)] flex items-center justify-between">
                <span>Evidence Files</span>
                <FileText className="w-3.5 h-3.5 text-[var(--primary)]" />
              </div>
              <div className="text-xl font-bold font-mono text-[var(--text-main)] mt-1">{stats.evidences}</div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1">Supporting documents</div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] col-span-2 sm:col-span-1">
              <div className="text-[11px] font-semibold text-[var(--text-muted)] flex items-center justify-between">
                <span>Reports & Audits</span>
                <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--primary)]" />
              </div>
              <div className="text-xl font-bold font-mono text-[var(--text-main)] mt-1">
                {stats.reports} <span className="text-xs font-normal text-[var(--text-muted)]">/ {stats.audits}</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1">Compiled / Audited</div>
            </div>
          </div>

          {/* Horizontal Tab Navigation */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border)] pb-2 text-xs font-semibold">
            {[
              { id: 'profile', label: 'General & Profile', icon: Building2 },
              { id: 'users', label: `Users & Access (${orgUsers.length})`, icon: Users },
              { id: 'activity', label: `Activity Log (${recentActivity.length})`, icon: Activity },
              { id: 'danger', label: 'Lifecycle & Danger Zone', icon: ShieldAlert }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                    isActive
                      ? tab.id === 'danger'
                        ? 'bg-red-600 text-white shadow-xs'
                        : 'bg-[var(--primary)] text-white shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: GENERAL & PROFILE */}
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleSaveProfile}
                className="lg:col-span-2 p-6 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-4 text-xs"
              >
                <div className="pb-3 border-b border-[var(--border)]">
                  <h2 className="text-sm font-bold text-[var(--text-main)]">Organization Profile Details</h2>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Update tenant identity, industry classification, contact details, and operational status.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1 text-[var(--text-main)]">Organization Legal Name *</label>
                    <input
                      type="text"
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-[var(--text-main)]">Tenant Code</label>
                    <input
                      type="text"
                      value={profileForm.code}
                      onChange={(e) => setProfileForm({ ...profileForm, code: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs font-mono uppercase text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold mb-1 text-[var(--text-main)]">Industry Sector</label>
                    <input
                      type="text"
                      value={profileForm.industry}
                      onChange={(e) => setProfileForm({ ...profileForm, industry: e.target.value })}
                      className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-[var(--text-main)]">Country / Region</label>
                    <input
                      type="text"
                      value={profileForm.country}
                      onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })}
                      className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold mb-1 text-[var(--text-main)]">Compliance Email</label>
                    <input
                      type="email"
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      placeholder="sustainability@company.com"
                      className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-[var(--text-main)]">Contact Number</label>
                    <input
                      type="text"
                      value={profileForm.contactNumber}
                      onChange={(e) => setProfileForm({ ...profileForm, contactNumber: e.target.value })}
                      placeholder="+1 (555) 000-0000"
                      className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1 text-[var(--text-main)]">Headquarters Address</label>
                    <input
                      type="text"
                      value={profileForm.address}
                      onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                      placeholder="Street, city, postal code"
                      className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-[var(--text-main)]">Tenant Status</label>
                    <select
                      value={profileForm.status}
                      onChange={(e) => setProfileForm({ ...profileForm, status: e.target.value })}
                      className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--border)] flex items-center justify-end gap-2">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1.5 shadow-sm"
                  >
                    {savingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Save Organization Changes</span>
                  </button>
                </div>
              </form>

              {/* Side Metadata & Quick Workspace Links */}
              <div className="flex flex-col gap-4 text-xs">
                <div className="p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Tenant Metadata
                  </h3>
                  <div className="space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Tenant ID</span>
                      <span className="font-mono text-[11px] text-[var(--text-main)] truncate">{org._id}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Adopted Standards</span>
                      <span className="font-mono font-bold text-[var(--text-main)]">
                        {Array.isArray(org.adoptedStandards) ? org.adoptedStandards.length : 0}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Created</span>
                      <span className="text-[var(--text-main)]">
                        {org.createdAt ? new Date(org.createdAt).toLocaleDateString() : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Last Updated</span>
                      <span className="text-[var(--text-main)]">{formatRelativeTime(org.updatedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Jump to Workspace Module
                  </h3>
                  {[
                    { label: 'Executive Dashboard', path: '/dashboard', icon: Building2 },
                    { label: 'ESG Standards & KPIs', path: '/esg-management', icon: Sliders },
                    { label: 'Submissions & Evidence', path: '/submissions', icon: UploadCloud },
                    { label: 'Role & Permission Matrix', path: '/users', icon: Users },
                    { label: 'Full Audit Trail', path: '/audit', icon: ShieldAlert }
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => handleOpenWorkspace(item.path)}
                        className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-container)] hover:border-[var(--primary)] hover:text-[var(--primary)] text-left font-medium flex items-center justify-between transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Icon className="w-3.5 h-3.5" />
                          <span>{item.label}</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 opacity-60" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: USERS & ACCESS */}
          {activeTab === 'users' && (
            <div className="flex flex-col gap-4">
              {/* Users Toolbar */}
              <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
                  <div className="relative w-full sm:max-w-xs">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search by name, email, role, dept..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>

                  <div className="flex items-center gap-1 text-[11px] font-semibold">
                    {[
                      { key: 'all', label: `All (${stats.users.total})` },
                      { key: 'active', label: `Active (${stats.users.active})` },
                      { key: 'suspended', label: `Blocked (${stats.users.suspended})` },
                      { key: 'inactive', label: `Inactive (${stats.users.inactive})` }
                    ].map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setUserStatusFilter(f.key)}
                        className={`px-2.5 py-1 rounded-md border transition-colors ${
                          userStatusFilter === f.key
                            ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                            : 'bg-[var(--surface-container)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsAddUserOpen(true)}
                  className="px-3.5 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-1.5 shadow-xs shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add User</span>
                </button>
              </div>

              {/* Users Table */}
              <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[var(--surface-container)] border-b border-[var(--border)] text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                        <th className="py-3 px-4 font-semibold">User</th>
                        <th className="py-3 px-4 font-semibold">Email</th>
                        <th className="py-3 px-4 font-semibold">Role</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold">Last Login</th>
                        <th className="py-3 px-4 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-xs text-[var(--text-muted)]">
                            No users found in {org.name} matching your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map((u) => {
                          const badge = getUserStatusBadge(u.status);
                          const isSelf = String(currentUser?.id || currentUser?._id) === String(u._id);
                          const isBusy = busyUserId === u._id;

                          return (
                            <tr key={u._id} className="hover:bg-[var(--surface-container)]/50 transition-colors">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-8 h-8 rounded-full bg-[var(--primary-light)] text-[var(--primary)] border border-[var(--primary)]/20 flex items-center justify-center font-bold text-xs shrink-0">
                                    {(u.name || '?').charAt(0).toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-semibold text-[var(--text-main)] flex items-center gap-1.5">
                                      <span className="truncate">{u.name}</span>
                                      {isSelf && (
                                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-[var(--primary)]/10 text-[var(--primary)]">
                                          You
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                                      {u.title || 'Team Member'}
                                      {u.department ? ` · ${u.department}` : ''}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)]">{u.email}</td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold border bg-[var(--surface-container)] border-[var(--border)] text-[var(--text-main)]">
                                  {u.roleId?.name || 'User'}
                                </span>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.classes}`}>
                                  {badge.label}
                                </span>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-[11px] text-[var(--text-muted)] font-mono">
                                {u.lastLoginAt ? formatRelativeTime(u.lastLoginAt) : 'Never'}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openEditUserModal(u)}
                                    className="px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] hover:text-[var(--primary)] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                                    title="Edit user details or reset password"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>

                                  {!isSelf && (
                                    <>
                                      {u.status === 'suspended' ? (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleChangeUserStatus(u, 'active')}
                                          className="px-2 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                                          title="Unblock user"
                                        >
                                          <CheckCircle2 className="w-3 h-3" />
                                          <span>Unblock</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleChangeUserStatus(u, 'suspended')}
                                          className="px-2 py-1 rounded-md border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                                          title="Block user from signing in"
                                        >
                                          <Ban className="w-3 h-3" />
                                          <span>Block</span>
                                        </button>
                                      )}

                                      {u.status === 'inactive' ? (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleChangeUserStatus(u, 'active')}
                                          className="p-1.5 rounded-md border border-[var(--border)] hover:bg-emerald-50 hover:text-emerald-700 text-[var(--text-muted)] transition-colors disabled:opacity-50"
                                          title="Activate user"
                                        >
                                          <UserCheck className="w-3.5 h-3.5" />
                                        </button>
                                      ) : u.status === 'active' ? (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleChangeUserStatus(u, 'inactive')}
                                          className="p-1.5 rounded-md border border-[var(--border)] hover:bg-amber-50 hover:text-amber-700 text-[var(--text-muted)] transition-colors disabled:opacity-50"
                                          title="Deactivate user"
                                        >
                                          <UserX className="w-3.5 h-3.5" />
                                        </button>
                                      ) : null}

                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDeleteUser(u)}
                                        className="p-1.5 rounded-md border border-[var(--border)] hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-[var(--text-muted)] transition-colors disabled:opacity-50"
                                        title="Delete user permanently"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: ACTIVITY & AUDIT LOG */}
          {activeTab === 'activity' && (
            <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
              <div className="px-4 py-3 bg-[var(--surface-container)] border-b border-[var(--border)] flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-main)] inline-flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[var(--primary)]" />
                  Recent Organization Audit Trail
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenWorkspace('/audit')}
                  className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                >
                  Open full audit log in workspace →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[11px] text-[var(--text-muted)] uppercase tracking-wider bg-[var(--surface-container)]/40">
                      <th className="py-2.5 px-4 font-semibold">When</th>
                      <th className="py-2.5 px-4 font-semibold">Action</th>
                      <th className="py-2.5 px-4 font-semibold">Resource</th>
                      <th className="py-2.5 px-4 font-semibold">Details</th>
                      <th className="py-2.5 px-4 font-semibold">Actor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {recentActivity.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-xs text-[var(--text-muted)]">
                          No audit activity recorded for {org.name} yet.
                        </td>
                      </tr>
                    ) : (
                      recentActivity.map((log) => (
                        <tr key={log.id} className="hover:bg-[var(--surface-container)]/50 transition-colors">
                          <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[11px] text-[var(--text-muted)]">
                            {formatRelativeTime(log.createdAt)}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--surface-container)] border border-[var(--border)]">
                              {log.action}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-[var(--text-muted)]">{log.resourceType}</td>
                          <td className="py-2.5 px-4 text-[var(--text-main)] font-medium">{log.reason}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-[var(--text-muted)]">{log.actorName}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: LIFECYCLE & DANGER ZONE */}
          {activeTab === 'danger' && (
            <div className="flex flex-col gap-6 text-xs">
              {/* Lifecycle State Overview Bar */}
              <div className="p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                      org.status === 'active'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : org.status === 'inactive'
                          ? 'bg-amber-50 border-amber-200 text-amber-700'
                          : 'bg-slate-100 border-slate-300 text-slate-700'
                    }`}
                  >
                    {org.status === 'active' ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : org.status === 'inactive' ? (
                      <PauseCircle className="w-5 h-5" />
                    ) : (
                      <Archive className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-[var(--text-main)]">Tenant Lifecycle State</h2>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getOrgStatusClasses(
                          org.status
                        )}`}
                      >
                        {org.status || 'active'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Control visibility, operational status, archival retention, or permanent removal for{' '}
                      <strong className="text-[var(--text-main)]">{org.name}</strong>.
                    </p>
                  </div>
                </div>

                {/* 3-Step Visual State Indicator */}
                <div className="flex items-center gap-1.5 bg-[var(--surface-container)] p-1.5 rounded-lg border border-[var(--border)] self-start lg:self-auto">
                  {[
                    { key: 'active', label: 'Active', dot: 'bg-emerald-500', activeBg: 'bg-emerald-600 text-white' },
                    { key: 'inactive', label: 'Inactive', dot: 'bg-amber-500', activeBg: 'bg-amber-500 text-white' },
                    { key: 'archived', label: 'Archived', dot: 'bg-slate-500', activeBg: 'bg-slate-700 text-white' }
                  ].map((step, idx) => {
                    const isCurrent = (org.status || 'active') === step.key;
                    return (
                      <React.Fragment key={step.key}>
                        <div
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                            isCurrent ? `${step.activeBg} shadow-xs` : 'text-[var(--text-muted)]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${isCurrent ? 'bg-white' : step.dot}`}
                          />
                          <span>{step.label}</span>
                        </div>
                        {idx < 2 && <span className="text-[var(--text-muted)]/40 text-[10px]">→</span>}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* 2-Column Structured Controls Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* LEFT (7 cols): Reversible Lifecycle Controls */}
                <div className="lg:col-span-7 rounded-xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden flex flex-col">
                  <div className="px-5 py-3.5 bg-[var(--surface-container)] border-b border-[var(--border)] flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-main)]">
                        Operational & Retention Controls
                      </h3>
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        Reversible actions — all ESG records, users, and audit trails are preserved.
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      Reversible
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--border)]">
                    {/* Action 1: Pause / Activate */}
                    <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--surface-container)]/30 transition-colors">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                          {org.status === 'active' ? (
                            <PauseCircle className="w-4 h-4" />
                          ) : (
                            <PlayCircle className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-[var(--text-main)]">
                            {org.status === 'active' ? 'Pause Organization' : 'Resume Active Status'}
                          </h4>
                          <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed">
                            {org.status === 'active'
                              ? 'Marks the organization as inactive while keeping it visible in your portfolio. Useful for seasonal or paused engagements.'
                              : 'Transitions this organization back to active operational status immediately.'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={lifecycleBusy}
                        onClick={handleToggleOrgActive}
                        className={`px-3.5 py-2 rounded-lg border font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-60 ${
                          org.status === 'active'
                            ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                            : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {org.status === 'active' ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Set Inactive</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>Set Active</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Action 2: Archive / Restore */}
                    <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--surface-container)]/30 transition-colors">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-300 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                          {org.status === 'archived' ? (
                            <RotateCcw className="w-4 h-4 text-emerald-700" />
                          ) : (
                            <Archive className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-[var(--text-main)]">
                            {org.status === 'archived' ? 'Restore Archived Organization' : 'Archive Organization'}
                          </h4>
                          <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed">
                            {org.status === 'archived'
                              ? 'Restores the tenant to your active consultant portfolio with all historical submissions, evidence, and reports intact.'
                              : 'Soft-archives the tenant and hides it from the default portfolio list. Recommended over permanent deletion for compliance retention.'}
                          </p>
                        </div>
                      </div>

                      {org.status === 'archived' ? (
                        <button
                          type="button"
                          disabled={lifecycleBusy}
                          onClick={handleRestoreOrg}
                          className="px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-60"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore Tenant</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={lifecycleBusy}
                          onClick={handleArchiveOrg}
                          className="px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-60"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Archive Tenant</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3 bg-[var(--surface-container)]/60 border-t border-[var(--border)] flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <ShieldAlert className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                    <span>All lifecycle status transitions are automatically logged to the organization audit trail.</span>
                  </div>
                </div>

                {/* RIGHT (5 cols): Irreversible Danger Zone */}
                <div className="lg:col-span-5 rounded-xl bg-[var(--surface)] border-2 border-red-200 overflow-hidden shadow-xs flex flex-col">
                  {/* Danger Header Strip */}
                  <div className="px-5 py-3.5 bg-red-600 text-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <h3 className="text-xs font-bold uppercase tracking-wider">Danger Zone</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-red-800/70 border border-red-400/40 text-[10px] font-bold uppercase tracking-wider">
                      Irreversible
                    </span>
                  </div>

                  <div className="p-5 flex flex-col gap-4">
                    <div>
                      <h4 className="text-sm font-bold text-[var(--text-main)]">Permanently Delete Organization</h4>
                      <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed">
                        This permanently purges <strong className="text-[var(--text-main)]">{org.name}</strong> and all
                        associated tenant records from the database. Deleted data cannot be recovered.
                      </p>
                    </div>

                    {/* Deletion Impact Summary Grid */}
                    <div className="p-3 rounded-lg bg-red-50/70 border border-red-200/80">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-red-800 mb-2">
                        Data That Will Be Permanently Erased
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { label: 'Users', value: stats.users.total },
                          { label: 'Submissions', value: stats.submissions },
                          { label: 'Targets', value: stats.targets },
                          { label: 'Evidence', value: stats.evidences },
                          { label: 'Reports', value: stats.reports },
                          { label: 'Audits', value: stats.audits }
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="px-2.5 py-1.5 rounded-md bg-white border border-red-200/70 flex flex-col"
                          >
                            <span className="font-mono font-bold text-sm text-red-700 leading-tight">{item.value}</span>
                            <span className="text-[10px] text-[var(--text-muted)]">{item.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Typed Confirmation Input */}
                    <div className="flex flex-col gap-2 pt-1">
                      <label className="text-[11px] font-semibold text-[var(--text-main)] leading-relaxed">
                        Type{' '}
                        <span className="font-mono text-[11px] bg-red-50 text-red-800 border border-red-200 px-1.5 py-0.5 rounded select-all">
                          {org.name}
                        </span>
                        {org.code ? (
                          <>
                            {' '}
                            or{' '}
                            <span className="font-mono text-[11px] bg-red-50 text-red-800 border border-red-200 px-1.5 py-0.5 rounded select-all">
                              {org.code}
                            </span>
                          </>
                        ) : null}{' '}
                        to unlock deletion:
                      </label>

                      <div className="relative">
                        <input
                          type="text"
                          value={deleteConfirmText}
                          onChange={(e) => setDeleteConfirmText(e.target.value)}
                          placeholder={`Enter "${org.name}" to confirm`}
                          className={`w-full px-3 py-2 pr-8 rounded-lg text-xs bg-[var(--surface-container)] border transition-colors focus:outline-none ${
                            canPermanentDelete
                              ? 'border-emerald-500 focus:border-emerald-600'
                              : 'border-red-300 focus:border-red-500'
                          }`}
                        />
                        {canPermanentDelete && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-2.5 top-1/2 -translate-y-1/2" />
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!canPermanentDelete || lifecycleBusy}
                        onClick={handlePermanentDeleteOrg}
                        className="mt-1 w-full py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {lifecycleBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                        <span>Permanently Delete {org.name}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      )}

      {/* Modal: Add User to Organization */}
      {isAddUserOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)] mb-4">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-main)]">Add User to {org?.name}</h3>
                <p className="text-[11px] text-[var(--text-muted)]">Create a new tenant user account with role access.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddUserOpen(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-main)] p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Full Name *</label>
                <input
                  type="text"
                  value={addUserForm.name}
                  onChange={(e) => setAddUserForm({ ...addUserForm, name: e.target.value })}
                  placeholder="e.g. Priya Sharma"
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Work Email *</label>
                <input
                  type="email"
                  value={addUserForm.email}
                  onChange={(e) => setAddUserForm({ ...addUserForm, email: e.target.value })}
                  placeholder="priya@company.com"
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Role *</label>
                  <select
                    value={addUserForm.roleId}
                    onChange={(e) => {
                      const chosen = roles.find((r) => r._id === e.target.value);
                      setAddUserForm({
                        ...addUserForm,
                        roleId: e.target.value,
                        roleCode: chosen?.code || ''
                      });
                    }}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                    required
                  >
                    {roles.map((r) => (
                      <option key={r._id} value={r._id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Initial Password *</label>
                  <input
                    type="text"
                    value={addUserForm.password}
                    onChange={(e) => setAddUserForm({ ...addUserForm, password: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Job Title</label>
                  <input
                    type="text"
                    value={addUserForm.title}
                    onChange={(e) => setAddUserForm({ ...addUserForm, title: e.target.value })}
                    placeholder="ESG Lead"
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Department</label>
                  <input
                    type="text"
                    value={addUserForm.department}
                    onChange={(e) => setAddUserForm({ ...addUserForm, department: e.target.value })}
                    placeholder="Sustainability"
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-[var(--border)] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddUserOpen(false)}
                  disabled={savingUser}
                  className="px-3.5 py-1.5 rounded-lg border border-[var(--border)] text-xs font-semibold hover:bg-[var(--surface-container)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {savingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Add User</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit User */}
      {editingUser && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)] mb-4">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-main)]">Edit User</h3>
                <p className="text-[11px] text-[var(--text-muted)]">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-[var(--text-muted)] hover:text-[var(--text-main)] p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Full Name *</label>
                <input
                  type="text"
                  value={editUserForm.name}
                  onChange={(e) => setEditUserForm({ ...editUserForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Assigned Role</label>
                <select
                  value={editUserForm.roleId}
                  onChange={(e) => setEditUserForm({ ...editUserForm, roleId: e.target.value })}
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                >
                  {roles.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Job Title</label>
                  <input
                    type="text"
                    value={editUserForm.title}
                    onChange={(e) => setEditUserForm({ ...editUserForm, title: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Department</label>
                  <input
                    type="text"
                    value={editUserForm.department}
                    onChange={(e) => setEditUserForm({ ...editUserForm, department: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Reset Password (Optional)</label>
                <input
                  type="password"
                  value={editUserForm.password}
                  onChange={(e) => setEditUserForm({ ...editUserForm, password: e.target.value })}
                  placeholder="Leave blank to keep current password"
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                />
              </div>

              <div className="mt-3 pt-3 border-t border-[var(--border)] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  disabled={savingUser}
                  className="px-3.5 py-1.5 rounded-lg border border-[var(--border)] text-xs font-semibold hover:bg-[var(--surface-container)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {savingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageOrganization;
