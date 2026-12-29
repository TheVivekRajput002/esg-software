import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  Plus,
  Search,
  CheckCircle,
  AlertTriangle,
  Clock,
  FileText,
  X,
  Check,
  Send,
  Eye,
  ShieldCheck,
  Pencil
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const DataCollection = () => {
  const navigate = useNavigate();
  const { role } = useAuth();
  const { toast, confirm } = useToast();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Details & Review Modals state
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [submissionDetails, setSubmissionDetails] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [actionReason, setActionReason] = useState('');
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);

  const canApprove = role === 'platform_admin' || role === 'org_admin' || role === 'consultant';
  const canSubmit = role === 'platform_admin' || role === 'org_admin' || role === 'esg_manager' || role === 'consultant';
  const canAudit = role === 'platform_admin' || role === 'auditor';

  // Load submissions list
  const fetchSubmissions = async () => {
    try {
      setLoading(true);
      const res = await api.get('/submissions', {
        params: { status: statusFilter, search }
      });
      if (res.data.success) {
        setSubmissions(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load submissions', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [statusFilter, search]);

  const openDetails = async (subId) => {
    try {
      const res = await api.get(`/submissions/${subId}`);
      if (res.data.success) {
        setSubmissionDetails(res.data.data);
        setIsDetailsOpen(true);
      }
    } catch (err) {
      toast.error('Failed to load submission details');
    }
  };

  const handleOpenEvidenceFile = async (evRecord, fallbackName) => {
    if (!evRecord?._id) return;
    try {
      const res = await api.get(`/evidence/${evRecord._id}/download?inline=1`, {
        responseType: 'blob'
      });
      const blob = new Blob([res.data], { type: evRecord.mimeType || res.headers['content-type'] || 'application/octet-stream' });
      const url = window.URL.createObjectURL(blob);
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      if (!win) {
        const a = document.createElement('a');
        a.href = url;
        a.download = evRecord.originalName || fallbackName || 'evidence';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch {
      toast.error('Failed to open evidence document');
    }
  };

  // Actions
  const handleApprove = async (subOrId) => {
    const subId = typeof subOrId === 'object' && subOrId !== null ? subOrId._id : subOrId;
    const currentSub = (typeof subOrId === 'object' && subOrId !== null)
      ? subOrId
      : (submissionDetails?.submission?._id === subId ? submissionDetails.submission : null);

    const isNotValidated = currentSub && (currentSub.status !== 'validated' && currentSub.validationStatus !== 'passed');

    if (isNotValidated) {
      const confirmUnvalidated = await confirm({
        title: 'Approve Unvalidated Submission?',
        message: 'This submission has NOT been validated yet! Approving unvalidated data will directly roll up into official corporate ESG analytics, reports, and target tracking.\n\nDo you want to proceed and approve this unvalidated submission?',
        confirmText: 'Approve Unvalidated',
        cancelText: 'Cancel',
        type: 'warning'
      });
      if (!confirmUnvalidated) return;
    } else {
      const proceed = await confirm({
        title: 'Approve Submission',
        message: 'Are you sure you want to approve this submission? Approved data will become eligible for analytics and official reporting.',
        confirmText: 'Approve',
        cancelText: 'Cancel',
        type: 'info'
      });
      if (!proceed) return;
    }

    try {
      const res = await api.post(`/submissions/${subId}/approve`, { reason: 'Admin approval' });
      if (res.data.success) {
        toast.success(isNotValidated ? 'Notice: Unvalidated submission approved successfully!' : 'Submission approved successfully!');
        setIsDetailsOpen(false);
        fetchSubmissions();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Approval failed');
    }
  };

  const handleReject = async () => {
    if (!actionReason.trim()) {
      toast.warning('Please state a reason for returning this submission for correction.');
      return;
    }
    try {
      const res = await api.post(`/submissions/${selectedSubmission._id}/reject`, { reason: actionReason });
      if (res.data.success) {
        toast.info('Submission returned for correction.');
        setIsRejectModalOpen(false);
        setIsDetailsOpen(false);
        setActionReason('');
        fetchSubmissions();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Rejection failed');
    }
  };

  const handleSubmitForReview = async (subId) => {
    try {
      const res = await api.post(`/submissions/${subId}/submit`);
      if (res.data.success) {
        toast.success('Submission submitted and validated!');
        setIsDetailsOpen(false);
        fetchSubmissions();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Submission failed');
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'approved':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1"><Check className="w-3 h-3" /> Approved</span>;
      case 'validated':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1"><CheckCircle className="w-3 h-3" /> Validated</span>;
      case 'submitted':
      case 'in_validation':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1"><Clock className="w-3 h-3" /> Submitted</span>;
      case 'requires_correction':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Correction Needed</span>;
      case 'in_audit':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200 flex items-center gap-1"><ShieldCheck className="w-3 h-3" /> In Audit</span>;
      case 'draft':
      default:
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200 flex items-center gap-1"><FileText className="w-3 h-3" /> Draft</span>;
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
            ESG Submissions
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Submit, track, validate, and audit periodic environmental, social, and governance disclosures.
          </p>
        </div>

        {canSubmit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => navigate('/submissions/bulk-upload')}
              className="px-4 py-2 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary)]/10 hover:bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-semibold transition-colors flex items-center gap-2"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Bulk Upload</span>
            </button>
            <button
              onClick={() => navigate('/submissions/new')}
              className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-2 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Submission</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0 text-xs">
          {['all', 'draft', 'submitted', 'validated', 'requires_correction', 'in_audit', 'approved'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg font-medium capitalize whitespace-nowrap transition-colors ${
                statusFilter === st
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-container)] hover:text-[var(--text-main)]'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search submission batch..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
          />
        </div>
      </div>

      {/* Submissions Table */}
      <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--surface-container)] border-b border-[var(--border)] text-[var(--text-muted)]">
                <th className="py-3 px-4 font-semibold">Submission Name</th>
                <th className="py-3 px-4 font-semibold">Submission Date</th>
                <th className="py-3 px-4 font-semibold">Records</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Submitted By</th>
                <th className="py-3 px-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[var(--text-muted)]">
                    Loading submissions records...
                  </td>
                </tr>
              ) : submissions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[var(--text-muted)]">
                    No submissions found matching criteria.
                  </td>
                </tr>
              ) : (
                submissions.map((sub) => (
                  <tr key={sub._id} className="hover:bg-[var(--surface-container)] transition-colors">
                    <td className="py-3 px-4 font-medium text-[var(--text-main)]">
                      <div className="font-semibold">{sub.submissionName}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate max-w-xs">{sub.description}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-[var(--text-muted)]">
                      {sub.submittedAt || sub.createdAt
                        ? new Date(sub.submittedAt || sub.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric'
                          })
                        : '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono">
                      <span className="px-2 py-0.5 rounded bg-[var(--surface-high)] text-[var(--text-main)] text-[11px]">
                        {sub.recordCount || 0} metrics
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {getStatusBadge(sub.status)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-[var(--text-muted)]">
                      {sub.submittedBy?.name || 'Staff'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {['draft', 'requires_correction'].includes(sub.status) && canSubmit && (
                          <button
                            onClick={() => navigate(`/submissions/edit/${sub._id}`)}
                            title="Edit Draft"
                            className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-all inline-flex items-center gap-1.5"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit Draft</span>
                          </button>
                        )}
                        <button
                          onClick={() => openDetails(sub._id)}
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--primary-light)] hover:text-[var(--primary)] hover:border-[var(--primary)] text-xs font-semibold transition-all inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Submission Details, Validation Results, and Approval Controls */}
      {isDetailsOpen && submissionDetails && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden my-auto">
            {/* Header */}
            <div className="p-5 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-container)]">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[var(--text-main)]">
                    {submissionDetails.submission.submissionName}
                  </h3>
                  {getStatusBadge(submissionDetails.submission.status)}
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Cycle: {submissionDetails.submission.reportingPeriodId?.periodName} · Source: {submissionDetails.submission.source} · Submitted by: {submissionDetails.submission.submittedBy?.name}
                </p>
              </div>
              <button
                onClick={() => setIsDetailsOpen(false)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-high)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto flex-1 flex flex-col gap-5 text-xs">
              {/* Validation Status Banner */}
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  submissionDetails.submission.validationStatus === 'passed'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : submissionDetails.submission.validationStatus === 'failed'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : 'bg-blue-50 border-blue-200 text-blue-900'
                }`}
              >
                {submissionDetails.submission.validationStatus === 'passed' ? (
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <h4 className="font-bold">
                    Validation Status: {submissionDetails.submission.validationStatus?.toUpperCase() || 'PENDING'}
                  </h4>
                  <p className="text-[11px] mt-0.5 opacity-90">
                    {submissionDetails.submission.validationStatus === 'passed'
                      ? 'All blocking input and business validation rules passed successfully.'
                      : 'One or more line items violated business validation rules. Corrections must be made before approval.'}
                  </p>
                  {submissionDetails.submission.rejectionReason && (
                    <div className="mt-2 p-2 rounded bg-white/70 border border-red-300 font-semibold text-red-800">
                      Reason noted: {submissionDetails.submission.rejectionReason}
                    </div>
                  )}
                </div>
              </div>

              {/* Data Items Table */}
              <div>
                <h4 className="font-bold text-[var(--text-main)] mb-2">Submitted ESG Data Line Items</h4>
                <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[var(--surface-container)] border-b border-[var(--border)] text-[var(--text-muted)]">
                        <th className="py-2.5 px-3 font-semibold">Metric</th>
                        <th className="py-2.5 px-3 font-semibold">Pillar</th>
                        <th className="py-2.5 px-3 font-semibold">Value</th>
                        <th className="py-2.5 px-3 font-semibold">Unit</th>
                        <th className="py-2.5 px-3 font-semibold">Evidence</th>
                        <th className="py-2.5 px-3 font-semibold">Line Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {submissionDetails.items.map((it) => (
                        <tr key={it._id} className="hover:bg-[var(--surface-container)]">
                          <td className="py-2.5 px-3 font-medium text-[var(--text-main)]">
                            {it.metricId?.name || 'Metric'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="capitalize text-[11px] font-semibold text-[var(--text-muted)]">
                              {it.categoryId?.name || 'General'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-bold font-mono text-[var(--text-main)]">
                            {it.value}
                          </td>
                          <td className="py-2.5 px-3 text-[var(--text-muted)]">{it.unit}</td>
                          <td className="py-2.5 px-3 text-[var(--text-muted)]">
                            {it.evidenceFiles && it.evidenceFiles.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {it.evidenceFiles.map((fname, fIdx) => {
                                  const metricIdStr = String(it.metricId?._id || it.metricId || '');
                                  const matchedEv =
                                    (submissionDetails.evidences || []).find(
                                      ev => ev.originalName === fname && String(ev.metricId) === metricIdStr
                                    ) ||
                                    (submissionDetails.evidences || []).find(ev => ev.originalName === fname);

                                  return matchedEv ? (
                                    <button
                                      key={fIdx}
                                      type="button"
                                      onClick={() => handleOpenEvidenceFile(matchedEv, fname)}
                                      title={`Click to view/download ${fname}`}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-medium text-[11px] transition-colors cursor-pointer"
                                    >
                                      <FileText className="w-3 h-3 shrink-0 text-emerald-700" />
                                      <span className="truncate max-w-[200px]">{fname}</span>
                                    </button>
                                  ) : (
                                    <span
                                      key={fIdx}
                                      title={fname}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-container)] text-[var(--primary)] border border-[var(--border)] font-medium text-[11px]"
                                    >
                                      <FileText className="w-3 h-3 shrink-0" />
                                      <span className="truncate max-w-[200px]">{fname}</span>
                                    </span>
                                  );
                                })}
                              </div>
                            ) : (
                              'None'
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                it.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                  : it.status === 'requires_correction'
                                  ? 'bg-red-100 text-red-800 border-red-200'
                                  : 'bg-blue-100 text-blue-800 border-blue-200'
                              }`}
                            >
                              {it.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Validation Results Log */}
              {submissionDetails.validationResults?.length > 0 && (
                <div>
                  <h4 className="font-bold text-[var(--text-main)] mb-2">Automated Rule Engine Execution Log</h4>
                  <div className="flex flex-col gap-2">
                    {submissionDetails.validationResults.map((vr) => (
                      <div
                        key={vr._id}
                        className={`p-3 rounded-lg border text-xs flex flex-col gap-1 ${
                          vr.validationStatus === 'passed'
                            ? 'bg-emerald-50/50 border-emerald-200'
                            : 'bg-red-50/50 border-red-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[var(--text-main)]">
                            Status: {vr.validationStatus.toUpperCase()}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)]">
                            Executed {new Date(vr.validatedAt).toLocaleString()}
                          </span>
                        </div>
                        {vr.errors?.map((err, i) => (
                          <span key={i} className="text-red-700 font-medium">• {err}</span>
                        ))}
                        {vr.warnings?.map((wrn, i) => (
                          <span key={i} className="text-amber-700 font-medium">• {wrn}</span>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Notice when approving an unvalidated submission */}
            {canApprove &&
              submissionDetails.submission.status !== 'approved' &&
              submissionDetails.submission.status !== 'validated' &&
              submissionDetails.submission.validationStatus !== 'passed' && (
                <div className="mx-5 mb-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      <strong>Validation Pending:</strong> This submission has not undergone validation yet.
                    </span>
                  </div>
                  <span className="text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 border border-amber-500/30 whitespace-nowrap">
                    Not Validated
                  </span>
                </div>
            )}

            {/* Footer with Workflow Action Buttons */}
            <div className="p-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-container)]">
              <span className="text-[11px] text-[var(--text-muted)]">
                Workflow stage: <strong className="text-[var(--text-main)] capitalize">{submissionDetails.submission.status.replace('_', ' ')}</strong>
              </span>

              <div className="flex items-center gap-2">
                {/* Edit Draft button */}
                {['draft', 'requires_correction'].includes(submissionDetails.submission.status) && canSubmit && (
                  <button
                    onClick={() => {
                      setIsDetailsOpen(false);
                      navigate(`/submissions/edit/${submissionDetails.submission._id}`);
                    }}
                    className="px-3.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Draft</span>
                  </button>
                )}

                {/* Submit for review button */}
                {['draft', 'requires_correction'].includes(submissionDetails.submission.status) && canSubmit && (
                  <button
                    onClick={() => handleSubmitForReview(submissionDetails.submission._id)}
                    className="px-3.5 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 flex items-center gap-1.5 shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit for Validation</span>
                  </button>
                )}

                {/* Reject / Return for Correction button */}
                {(canApprove || canAudit) && submissionDetails.submission.status !== 'approved' && (
                  <button
                    onClick={() => {
                      setSelectedSubmission(submissionDetails.submission);
                      setIsDetailsOpen(false);
                      setIsRejectModalOpen(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Return for Correction</span>
                  </button>
                )}

                {/* Final Org Admin Approval button */}
                {canApprove && submissionDetails.submission.status !== 'approved' && (
                  <button
                    onClick={() => handleApprove(submissionDetails.submission)}
                    disabled={submissionDetails.submission.validationStatus === 'failed'}
                    className={`px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 ${
                      submissionDetails.submission.status !== 'validated' && submissionDetails.submission.validationStatus !== 'passed'
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    {submissionDetails.submission.status !== 'validated' && submissionDetails.submission.validationStatus !== 'passed' ? (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Approve (Unvalidated)</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve Submission</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Return For Correction Reason */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-60">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl w-full max-w-md p-5 shadow-2xl">
            <h3 className="text-sm font-bold text-[var(--text-main)] mb-1">Return for Correction</h3>
            <p className="text-xs text-[var(--text-muted)] mb-3">
              State the specific reason or telemetry discrepancy for returning this submission to the submitter.
            </p>
            <textarea
              rows={3}
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="e.g. Scope 1 fuel logs require odometer confirmation and reconciliation."
              className="w-full px-3 py-2 text-xs bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] mb-3"
              required
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsRejectModalOpen(false);
                  setIsDetailsOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold hover:bg-[var(--surface-container)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReject}
                className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
              >
                Confirm Return
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DataCollection;
