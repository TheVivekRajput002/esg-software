import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  UploadCloud,
  Plus,
  AlertTriangle,
  FileText,
  X,
  Trash2,
  Send,
  Paperclip,
  Loader2,
  Eye
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import FilePreviewModal from '../../components/common/FilePreviewModal';

let rowCounter = 1;
const nextRowId = () => `row_${Date.now()}_${rowCounter++}`;

const createEmptyItem = () => ({
  rowId: nextRowId(),
  metricId: '',
  categoryId: '',
  value: '',
  valueSuggested: false,
  unit: '',
  description: '',
  evidenceFiles: [],
  pendingFiles: []
});

const isBlankItem = (it) =>
  !it.metricId &&
  it.value === '' &&
  !it.description &&
  (!it.evidenceFiles || it.evidenceFiles.length === 0) &&
  (!it.pendingFiles || it.pendingFiles.length === 0);

// Merge confirmed bulk-upload rows into Measured ESG Metrics Line Items
const mergeConfirmedRows = (baseItems, confirmedRows, allMetrics) => {
  const updated = baseItems.length > 0 ? [...baseItems] : [createEmptyItem()];

  for (const row of confirmedRows) {
    const fullMetric = allMetrics.find(m => String(m._id) === String(row.metricId));
    const existingIdx = updated.findIndex(it => String(it.metricId) === String(row.metricId));

    if (existingIdx !== -1) {
      const currFiles = updated[existingIdx].evidenceFiles || [];
      const hasVal =
        row.suggestedValue !== null &&
        row.suggestedValue !== undefined &&
        row.suggestedValue !== '';
      updated[existingIdx] = {
        ...updated[existingIdx],
        value:
          updated[existingIdx].value === '' && hasVal
            ? String(row.suggestedValue)
            : updated[existingIdx].value,
        valueSuggested: updated[existingIdx].value === '' && hasVal,
        evidenceFiles: currFiles.includes(row.fileName)
          ? currFiles
          : [...currFiles, row.fileName]
      };
    } else {
      const emptyIdx = updated.findIndex(isBlankItem);
      const hasVal =
        row.suggestedValue !== null &&
        row.suggestedValue !== undefined &&
        row.suggestedValue !== '';
      const newRow = {
        rowId: nextRowId(),
        metricId: row.metricId,
        categoryId:
          row.categoryId ||
          fullMetric?.categoryId?._id ||
          fullMetric?.categoryId ||
          '',
        value: hasVal ? String(row.suggestedValue) : '',
        valueSuggested: hasVal,
        unit: row.unit || fullMetric?.unit || '',
        description: '',
        evidenceFiles: row.fileName ? [row.fileName] : [],
        pendingFiles: []
      };

      if (emptyIdx !== -1) updated[emptyIdx] = newRow;
      else updated.push(newRow);
    }
  }

  return updated;
};

const CreateSubmission = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: editingSubmissionId } = useParams();
  const { role } = useAuth();
  const { toast } = useToast();

  const canSubmit = role === 'platform_admin' || role === 'org_admin' || role === 'esg_manager' || role === 'consultant';

  const getTodayIso = () => new Date().toISOString().split('T')[0];

  const [metrics, setMetrics] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [correctionReason, setCorrectionReason] = useState('');

  const [formHeader, setFormHeader] = useState({
    submissionName: '',
    submissionDate: getTodayIso(),
    reportingPeriodId: '',
    source: 'Manual Entry',
    description: '',
    isDraft: false
  });

  const [formItems, setFormItems] = useState([createEmptyItem()]);
  const [formErrors, setFormErrors] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadedEvidences, setUploadedEvidences] = useState([]);
  const [previewTarget, setPreviewTarget] = useState(null);

  const rowFileInputRefs = useRef({});
  const consumedLocationStateRef = useRef(false);

  useEffect(() => {
    if (!canSubmit) {
      navigate('/submissions', { replace: true });
      return;
    }

    const incomingState = location.state;

    const loadData = async () => {
      try {
        setLoadingInitial(true);
        const [metRes, perRes] = await Promise.all([
          api.get('/esg/metrics'),
          api.get('/reporting-periods')
        ]);

        const loadedMetrics = metRes.data.success ? metRes.data.data : [];
        const loadedPeriods = perRes.data.success ? perRes.data.data : [];
        setMetrics(loadedMetrics);
        setPeriods(loadedPeriods);

        const defaultPeriodId =
          (loadedPeriods.find(p => p.isCurrent) || loadedPeriods[0])?._id || '';

        let initialHeader = {
          submissionName: '',
          submissionDate: getTodayIso(),
          reportingPeriodId: defaultPeriodId,
          source: 'Manual Entry',
          description: '',
          isDraft: false
        };
        let initialItems = [createEmptyItem()];

        let loadedEvidences = [];

        if (editingSubmissionId) {
          const subRes = await api.get(`/submissions/${editingSubmissionId}`);
          if (subRes.data.success) {
            const sub = subRes.data.data.submission;
            const items = subRes.data.data.items || [];
            loadedEvidences = subRes.data.data.evidences || [];
            setCorrectionReason(sub.rejectionReason || '');
            const existingDate = sub.submittedAt || sub.createdAt;
            initialHeader = {
              submissionName: sub.submissionName || '',
              submissionDate: existingDate
                ? new Date(existingDate).toISOString().split('T')[0]
                : getTodayIso(),
              reportingPeriodId:
                sub.reportingPeriodId?._id || sub.reportingPeriodId || defaultPeriodId,
              source: sub.source || 'Manual Entry',
              description: sub.description || '',
              isDraft: true
            };

            if (items.length > 0) {
              initialItems = items.map(it => ({
                rowId: nextRowId(),
                metricId: it.metricId?._id || it.metricId || '',
                categoryId:
                  it.categoryId?._id ||
                  it.categoryId ||
                  it.metricId?.categoryId?._id ||
                  it.metricId?.categoryId ||
                  '',
                value: it.value !== undefined && it.value !== null ? String(it.value) : '',
                valueSuggested: false,
                unit: it.unit || it.metricId?.unit || '',
                description: it.description || '',
                evidenceFiles: Array.isArray(it.evidenceFiles) ? it.evidenceFiles : [],
                pendingFiles: []
              }));
            }
          }
        }

        // Restore any preserved in-progress form state & apply confirmed bulk-uploaded rows!
        if (incomingState && !consumedLocationStateRef.current) {
          consumedLocationStateRef.current = true;

          if (incomingState.preservedFormHeader) {
            initialHeader = {
              ...initialHeader,
              ...incomingState.preservedFormHeader,
              reportingPeriodId:
                incomingState.preservedFormHeader.reportingPeriodId || initialHeader.reportingPeriodId
            };
          }

          if (Array.isArray(incomingState.preservedFormItems) && incomingState.preservedFormItems.length > 0) {
            initialItems = incomingState.preservedFormItems.map(it => ({
              ...createEmptyItem(),
              ...it,
              rowId: it.rowId || nextRowId()
            }));
          }

          if (Array.isArray(incomingState.confirmedRows) && incomingState.confirmedRows.length > 0) {
            initialItems = mergeConfirmedRows(initialItems, incomingState.confirmedRows, loadedMetrics);
          }

          // Clear router state so page refresh doesn't re-merge confirmed rows
          window.history.replaceState({}, '');
        }

        setFormHeader(initialHeader);
        setFormItems(initialItems);

        // Also load period evidences so bulk-uploaded / already-vaulted attachments can be previewed inline
        const periodToFetch = initialHeader.reportingPeriodId || defaultPeriodId;
        if (periodToFetch) {
          try {
            const evRes = await api.get('/evidence', { params: { periodId: periodToFetch } });
            if (evRes.data.success) {
              const fromKpis = (evRes.data.data.kpis || []).flatMap(k => k.evidences || []);
              const fromUnmapped = evRes.data.data.unmapped || [];
              const combined = [...loadedEvidences, ...fromKpis, ...fromUnmapped];
              const byId = new Map(combined.map(ev => [String(ev._id), ev]));
              setUploadedEvidences(Array.from(byId.values()));
            } else {
              setUploadedEvidences(loadedEvidences);
            }
          } catch {
            setUploadedEvidences(loadedEvidences);
          }
        } else {
          setUploadedEvidences(loadedEvidences);
        }
      } catch {
        toast.error('Failed to initialize submission form');
      } finally {
        setLoadingInitial(false);
      }
    };

    loadData();
  }, [editingSubmissionId, canSubmit, navigate]);

  const handleGoToBulkUpload = () => {
    navigate('/submissions/bulk-upload', {
      state: {
        returnTo: location.pathname,
        preservedFormHeader: formHeader,
        preservedFormItems: formItems
      }
    });
  };

  const handleMetricSelect = (rowId, metricId) => {
    const selected = metrics.find(m => m._id === metricId);
    setFormItems(prev =>
      prev.map(it => {
        if (it.rowId !== rowId) return it;
        return {
          ...it,
          metricId,
          unit: selected ? selected.unit : '',
          categoryId: selected ? (selected.categoryId?._id || selected.categoryId || '') : ''
        };
      })
    );
  };

  const handleItemChange = (rowId, field, value) => {
    setFormItems(prev =>
      prev.map(it => (it.rowId === rowId ? { ...it, [field]: value } : it))
    );
  };

  const addFormRow = () => {
    setFormItems(prev => [...prev, createEmptyItem()]);
  };

  const removeFormRow = (rowId) => {
    setFormItems(prev => {
      const filtered = prev.filter(it => it.rowId !== rowId);
      return filtered.length > 0 ? filtered : [createEmptyItem()];
    });
  };

  const handleRowFileSelect = (rowId, fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setFormItems(prev =>
      prev.map(it => {
        if (it.rowId !== rowId) return it;
        const existingPending = it.pendingFiles || [];
        const existingNames = it.evidenceFiles || [];
        return {
          ...it,
          pendingFiles: [...existingPending, ...files],
          evidenceFiles: [...new Set([...existingNames, ...files.map(f => f.name)])]
        };
      })
    );
    if (rowFileInputRefs.current[rowId]) {
      rowFileInputRefs.current[rowId].value = '';
    }
  };

  const handleRemoveRowFile = (rowId, fileName) => {
    setFormItems(prev =>
      prev.map(it => {
        if (it.rowId !== rowId) return it;
        return {
          ...it,
          evidenceFiles: (it.evidenceFiles || []).filter(n => n !== fileName),
          pendingFiles: (it.pendingFiles || []).filter(f => f.name !== fileName)
        };
      })
    );
  };

  const handlePreviewRowFile = async (item, fileName) => {
    // 1. Check locally selected pending File objects first
    const localFile = (item.pendingFiles || []).find(f => f.name === fileName);
    if (localFile) {
      setPreviewTarget({ fileName, localFile });
      return;
    }

    // 2. Match against already-uploaded Evidence Vault documents (e.g., from Bulk Upload or Draft)
    const metricIdStr = String(item.metricId || '');
    const findMatch = (list) =>
      list.find(ev => ev.originalName === fileName && String(ev.metricId || '') === metricIdStr) ||
      list.find(ev => ev.originalName === fileName);

    let matchedEv = findMatch(uploadedEvidences);

    // 3. On-demand refresh if not in local cache yet
    if (!matchedEv) {
      try {
        const periodId = formHeader.reportingPeriodId || periods.find(p => p.isCurrent)?._id || periods[0]?._id;
        const evRes = await api.get('/evidence', { params: periodId ? { periodId } : undefined });
        if (evRes.data.success) {
          const allEvs = [
            ...(evRes.data.data.kpis || []).flatMap(k => k.evidences || []),
            ...(evRes.data.data.unmapped || [])
          ];
          setUploadedEvidences(allEvs);
          matchedEv = findMatch(allEvs);
        }
      } catch {
        // Fall through to toast below
      }
    }

    if (matchedEv) {
      setPreviewTarget({ fileName, evidence: matchedEv });
    } else {
      toast.warning(`Unable to locate "${fileName}" for preview. Try re-attaching the file.`);
    }
  };

  const handleCreateSubmission = async (e, asDraft = false) => {
    if (e && e.preventDefault) e.preventDefault();
    setFormErrors('');

    const isSavingAsDraft = Boolean(asDraft);

    if (!formHeader.submissionName.trim()) {
      setFormErrors('Submission Batch Title is required.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const effectivePeriodId =
      formHeader.reportingPeriodId ||
      periods.find(p => p.isCurrent)?._id ||
      periods[0]?._id ||
      '';

    if (!effectivePeriodId) {
      setFormErrors('No active reporting cycle found. Please configure a reporting period in Settings.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const activeItems = formItems.filter(it => !isBlankItem(it));

    if (!isSavingAsDraft) {
      if (activeItems.length === 0) {
        setFormErrors('Please select at least one metric line item before submitting.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      for (let i = 0; i < formItems.length; i++) {
        const it = formItems[i];
        if (isBlankItem(it) && activeItems.length > 0) continue;
        if (!it.metricId) {
          setFormErrors(`Metric Line #${i + 1} is missing a selected Metric.`);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        if (it.value === '' || isNaN(Number(it.value))) {
          setFormErrors(`Metric Line #${i + 1} has an invalid or missing numeric Actual Value.`);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }
    }

    try {
      setSubmitting(true);

      // Upload any manually attached row documents to MongoDB GridFS Evidence Vault
      for (const it of activeItems) {
        if (it.metricId && it.pendingFiles && it.pendingFiles.length > 0) {
          const fd = new FormData();
          fd.append('periodId', effectivePeriodId);
          fd.append('metricId', it.metricId);
          it.pendingFiles.forEach(f => fd.append('files', f));
          await api.post('/evidence/upload', fd, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
        }
      }

      const payload = {
        submissionName: formHeader.submissionName,
        submissionDate: formHeader.submissionDate || getTodayIso(),
        reportingPeriodId: effectivePeriodId,
        source: 'Manual Entry',
        description: formHeader.description,
        isDraft: isSavingAsDraft,
        items: activeItems
          .filter(it => it.metricId)
          .map(it => {
            const fullMetric = metrics.find(m => String(m._id) === String(it.metricId));
            return {
              metricId: it.metricId,
              categoryId:
                it.categoryId ||
                fullMetric?.categoryId?._id ||
                fullMetric?.categoryId ||
                '',
              value: it.value !== '' ? Number(it.value) : 0,
              unit: it.unit || fullMetric?.unit || '',
              description: it.description || '',
              evidenceFiles: it.evidenceFiles || []
            };
          })
      };

      let res;
      if (editingSubmissionId) {
        res = await api.patch(`/submissions/${editingSubmissionId}`, payload);
      } else {
        res = await api.post('/submissions', payload);
      }

      if (res.data.success) {
        toast.success(
          isSavingAsDraft ? 'Draft saved successfully!' : 'Submission sent for validation!'
        );
        navigate('/submissions');
      }
    } catch (err) {
      setFormErrors(
        err.response?.data?.message ||
          (editingSubmissionId ? 'Failed to update draft submission' : 'Failed to create submission')
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInitial) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
        <span>Loading submission workspace...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      {/* Page Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate('/submissions')}
            className="mt-0.5 p-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-container)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
            title="Back to Submissions"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
              {editingSubmissionId ? 'Edit Draft ESG Submission' : 'Create New ESG Submission'}
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {editingSubmissionId
                ? 'Modify header and line items in this draft before submitting for validation.'
                : 'Enter batch details and add measured ESG metrics manually or via Bulk Upload.'}
            </p>
          </div>
        </div>
      </div>

      {/* Create Submission Card */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-container)] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-main)]">
              {editingSubmissionId ? 'Edit Draft ESG Submission' : 'New ESG Data Submission Batch'}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Enter header and metric line items with supporting evidence.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => handleCreateSubmission(e, false)} className="p-5 flex flex-col gap-4 text-xs">
          {correctionReason && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2.5 shadow-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <div className="font-bold text-xs">Validator Correction Note:</div>
                <div className="text-xs mt-0.5 text-amber-800 leading-relaxed">{correctionReason}</div>
              </div>
            </div>
          )}

          {formErrors && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formErrors}</span>
            </div>
          )}

          {/* Header Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[var(--text-main)] mb-1">
                Submission Batch Title *
              </label>
              <input
                type="text"
                value={formHeader.submissionName}
                onChange={(e) => setFormHeader({ ...formHeader, submissionName: e.target.value })}
                placeholder="e.g. FY26-Q3 Facility Energy & Climate Ledger"
                className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[var(--text-main)] mb-1">
                Submission Date *
              </label>
              <input
                type="date"
                value={formHeader.submissionDate}
                onChange={(e) => setFormHeader({ ...formHeader, submissionDate: e.target.value })}
                className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[var(--text-main)] mb-1">
                Description & Methodology Notes
              </label>
              <textarea
                rows={2}
                value={formHeader.description}
                onChange={(e) => setFormHeader({ ...formHeader, description: e.target.value })}
                placeholder="Provide context regarding metering assumptions, site coverage or calculation methods..."
                className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>
          </div>

          {/* Measured ESG Metrics Line Items Section */}
          <div className="mt-2 pt-4 border-t border-[var(--border)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h4 className="font-bold text-[var(--text-main)]">Measured ESG Metrics Line Items</h4>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGoToBulkUpload}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary)]/10 hover:bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  title="Open dedicated Bulk Upload page to auto-map multiple documents"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Bulk Upload</span>
                </button>

                <button
                  type="button"
                  onClick={addFormRow}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-container)] hover:border-[var(--primary)] text-[var(--primary)] text-xs font-semibold flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Metric Item</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {formItems.map((item, idx) => (
                <div
                  key={item.rowId}
                  className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-container)] flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                    <span>Metric Line #{idx + 1}</span>
                    {(formItems.length > 1 || !isBlankItem(item)) && (
                      <button
                        type="button"
                        onClick={() => removeFormRow(item.rowId)}
                        className="text-red-600 hover:text-red-700 p-0.5"
                        title="Remove line item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    {/* Metric Selector */}
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] text-[var(--text-muted)] font-medium mb-0.5">
                        Metric *
                      </label>
                      <select
                        value={item.metricId}
                        onChange={(e) => handleMetricSelect(item.rowId, e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-[var(--surface)] border border-[var(--border)] rounded-lg text-xs"
                      >
                        <option value="">Select Metric...</option>
                        {metrics.map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.standardCode
                              ? `[${m.standardCode}] `
                              : `[${m.categoryId?.name?.charAt(0) || 'E'}] `}
                            {m.name} ({m.unit})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Numeric Value */}
                    <div>
                      <label className="flex items-center justify-between gap-1 text-[10px] text-[var(--text-muted)] font-medium mb-0.5">
                        <span className="whitespace-nowrap">Actual Value *</span>
                        {item.valueSuggested && (
                          <span className="text-[9px] font-bold text-purple-800 bg-purple-100 px-1.5 py-0.5 rounded border border-purple-300 leading-none">
                            Auto
                          </span>
                        )}
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={item.value}
                        onChange={(e) => {
                          handleItemChange(item.rowId, 'value', e.target.value);
                          if (item.valueSuggested) handleItemChange(item.rowId, 'valueSuggested', false);
                        }}
                        placeholder="0.00"
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--text-main)] ${
                          item.valueSuggested
                            ? 'bg-purple-50/40 border border-purple-300 focus:border-purple-500'
                            : 'bg-[var(--surface)] border border-[var(--border)] focus:border-[var(--primary)]'
                        } focus:outline-none`}
                      />
                    </div>

                    {/* Unit */}
                    <div>
                      <label className="block text-[10px] text-[var(--text-muted)] font-medium mb-0.5">
                        Unit
                      </label>
                      <input
                        type="text"
                        value={item.unit}
                        readOnly
                        className="w-full px-2.5 py-1.5 bg-[var(--surface-high)] border border-[var(--border)] rounded-lg text-xs text-[var(--text-muted)] cursor-not-allowed"
                      />
                    </div>

                    {/* Line Item Notes */}
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] text-[var(--text-muted)] font-medium mb-0.5">
                        Line Item Notes
                      </label>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => handleItemChange(item.rowId, 'description', e.target.value)}
                        placeholder="Facility location, billing meter reference..."
                        className="w-full px-2.5 py-1.5 bg-[var(--surface)] border border-[var(--border)] rounded-lg text-xs"
                      />
                    </div>

                    {/* Attach Evidence */}
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] text-[var(--text-muted)] font-medium mb-0.5">
                        Attach Evidence (Documents)
                      </label>
                      <div className="flex flex-col gap-1.5">
                        <input
                          ref={(el) => {
                            rowFileInputRefs.current[item.rowId] = el;
                          }}
                          type="file"
                          multiple
                          accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={(e) => handleRowFileSelect(item.rowId, e.target.files)}
                        />
                        <button
                          type="button"
                          onClick={() => rowFileInputRefs.current[item.rowId]?.click()}
                          className="w-full px-2.5 py-1.5 bg-[var(--surface)] border border-dashed border-[var(--border)] hover:border-[var(--primary)] rounded-lg text-xs font-medium text-[var(--text-main)] flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-[var(--primary)]" />
                          <span>
                            {(item.evidenceFiles || []).length > 0
                              ? `Attach More (${item.evidenceFiles.length} attached)`
                              : 'Choose Document(s)...'}
                          </span>
                        </button>

                        {(item.evidenceFiles || []).length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {item.evidenceFiles.map((fname, fi) => (
                              <span
                                key={fi}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 hover:border-emerald-400 text-[10px] font-medium max-w-full transition-colors"
                              >
                                <button
                                  type="button"
                                  onClick={() => handlePreviewRowFile(item, fname)}
                                  className="inline-flex items-center gap-1 min-w-0 hover:underline text-left"
                                  title={`Preview ${fname}`}
                                >
                                  <FileText className="w-3 h-3 shrink-0" />
                                  <span className="truncate max-w-[165px]">{fname}</span>
                                  <Eye className="w-3 h-3 shrink-0 text-emerald-600" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRowFile(item.rowId, fname)}
                                  className="text-emerald-700 hover:text-red-600 pl-0.5 border-l border-emerald-200 ml-0.5"
                                  title="Remove file"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Form Footer */}
          <div className="mt-3 pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/submissions')}
              className="px-4 py-2 rounded-lg border border-[var(--border)] text-xs font-semibold hover:bg-[var(--surface-container)] text-[var(--text-muted)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={(e) => handleCreateSubmission(e, true)}
              className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-container)] text-[var(--text-main)] text-xs font-semibold hover:bg-[var(--surface-high)] hover:border-[var(--text-muted)] transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>{submitting ? 'Saving...' : editingSubmissionId ? 'Update Draft' : 'Save Draft'}</span>
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Submitting...' : 'Submit for Validation'}</span>
            </button>
          </div>
        </form>
      </div>
      {/* In-App File Preview Modal (View without downloading) */}
      <FilePreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
    </div>
  );
};

export default CreateSubmission;
