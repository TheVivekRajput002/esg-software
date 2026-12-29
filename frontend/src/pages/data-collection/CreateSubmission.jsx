import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  UploadCloud,
  Plus,
  CheckCircle,
  AlertTriangle,
  FileText,
  X,
  Trash2,
  Check,
  Send,
  Paperclip,
  Loader2,
  Sparkles,
  Info,
  ArrowUpRight
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const CreateSubmission = () => {
  const navigate = useNavigate();
  const { id: editingSubmissionId } = useParams();
  const { role } = useAuth();
  const { toast } = useToast();

  const canSubmit = role === 'platform_admin' || role === 'org_admin' || role === 'esg_manager';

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

  const [formItems, setFormItems] = useState([
    { metricId: '', categoryId: '', value: '', unit: '', description: '', evidenceFiles: [], pendingFiles: [] }
  ]);

  const [formErrors, setFormErrors] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkConfirming, setBulkConfirming] = useState(false);
  const [bulkPreview, setBulkPreview] = useState(null);
  const [useLlm, setUseLlm] = useState(() => localStorage.getItem('esg_bulk_use_llm') === 'true');
  const [llmStatus, setLlmStatus] = useState({ configured: false, provider: null, model: null });

  // Floating tooltip state for Match & Source info icon (prevents table overflow clipping)
  const [matchTooltip, setMatchTooltip] = useState(null);

  const bulkUploadInputRef = useRef(null);
  const bulkSectionRef = useRef(null);
  const rowFileInputRefs = useRef({});

  useEffect(() => {
    if (!canSubmit) {
      navigate('/submissions', { replace: true });
      return;
    }

    const loadData = async () => {
      try {
        setLoadingInitial(true);
        const [metRes, perRes, llmRes] = await Promise.all([
          api.get('/esg/metrics'),
          api.get('/reporting-periods'),
          api.get('/evidence/llm-status').catch(() => ({ data: { success: false } }))
        ]);

        const loadedMetrics = metRes.data.success ? metRes.data.data : [];
        const loadedPeriods = perRes.data.success ? perRes.data.data : [];
        setMetrics(loadedMetrics);
        setPeriods(loadedPeriods);
        if (llmRes?.data?.success) setLlmStatus(llmRes.data.data);

        const defaultPeriodId =
          (loadedPeriods.find(p => p.isCurrent) || loadedPeriods[0])?._id || '';

        if (editingSubmissionId) {
          const subRes = await api.get(`/submissions/${editingSubmissionId}`);
          if (subRes.data.success) {
            const sub = subRes.data.data.submission;
            const items = subRes.data.data.items || [];
            setCorrectionReason(sub.rejectionReason || '');
            const existingDate = sub.submittedAt || sub.createdAt;
            setFormHeader({
              submissionName: sub.submissionName || '',
              submissionDate: existingDate
                ? new Date(existingDate).toISOString().split('T')[0]
                : getTodayIso(),
              reportingPeriodId:
                sub.reportingPeriodId?._id || sub.reportingPeriodId || defaultPeriodId,
              source: sub.source || 'Manual Entry',
              description: sub.description || '',
              isDraft: true
            });

            if (items.length > 0) {
              setFormItems(
                items.map(it => ({
                  metricId: it.metricId?._id || it.metricId || '',
                  categoryId:
                    it.categoryId?._id ||
                    it.categoryId ||
                    it.metricId?.categoryId?._id ||
                    it.metricId?.categoryId ||
                    '',
                  value: it.value !== undefined && it.value !== null ? String(it.value) : '',
                  unit: it.unit || it.metricId?.unit || '',
                  description: it.description || '',
                  evidenceFiles: Array.isArray(it.evidenceFiles) ? it.evidenceFiles : [],
                  pendingFiles: []
                }))
              );
            }
          }
        } else if (defaultPeriodId) {
          setFormHeader(prev => ({ ...prev, reportingPeriodId: defaultPeriodId }));
        }
      } catch (err) {
        toast.error('Failed to initialize submission form');
      } finally {
        setLoadingInitial(false);
      }
    };

    loadData();
  }, [editingSubmissionId, canSubmit, navigate]);

  const handleMetricSelect = (index, metricId) => {
    const selected = metrics.find(m => m._id === metricId);
    const updated = [...formItems];
    updated[index].metricId = metricId;
    if (selected) {
      updated[index].unit = selected.unit;
      updated[index].categoryId = selected.categoryId?._id || selected.categoryId;
    }
    setFormItems(updated);
  };

  const handleItemChange = (index, field, value) => {
    const updated = [...formItems];
    updated[index][field] = value;
    setFormItems(updated);
  };

  const addFormRow = () => {
    setFormItems([
      ...formItems,
      { metricId: '', categoryId: '', value: '', unit: '', description: '', evidenceFiles: [], pendingFiles: [] }
    ]);
  };

  const removeFormRow = (index) => {
    if (formItems.length > 1) {
      setFormItems(formItems.filter((_, i) => i !== index));
    } else {
      setFormItems([
        { metricId: '', categoryId: '', value: '', unit: '', description: '', evidenceFiles: [], pendingFiles: [] }
      ]);
    }
  };

  const handleRowFileSelect = (index, fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setFormItems(prev => {
      const updated = [...prev];
      const existingPending = updated[index].pendingFiles || [];
      const existingNames = updated[index].evidenceFiles || [];
      updated[index] = {
        ...updated[index],
        pendingFiles: [...existingPending, ...files],
        evidenceFiles: [...new Set([...existingNames, ...files.map(f => f.name)])]
      };
      return updated;
    });
    if (rowFileInputRefs.current[index]) {
      rowFileInputRefs.current[index].value = '';
    }
  };

  const handleRemoveRowFile = (rowIndex, fileName) => {
    setFormItems(prev => {
      const updated = [...prev];
      updated[rowIndex] = {
        ...updated[rowIndex],
        evidenceFiles: (updated[rowIndex].evidenceFiles || []).filter(n => n !== fileName),
        pendingFiles: (updated[rowIndex].pendingFiles || []).filter(f => f.name !== fileName)
      };
      return updated;
    });
  };

  const toggleLlmMode = () => {
    setUseLlm(prev => {
      const next = !prev;
      localStorage.setItem('esg_bulk_use_llm', String(next));
      if (next && !llmStatus.configured) {
        toast.info('AI Mapping enabled (configure GROQ_API_KEY, GEMINI_API_KEY, or OLLAMA_URL in backend .env; using local parser until configured).');
      } else {
        toast.info(next ? `AI / LLM Mapping ON (${llmStatus.provider})` : 'AI / LLM Mapping OFF (Local Parser)');
      }
      return next;
    });
  };

  const normalizePreviewFile = (f, opts = {}) => ({
    ...f,
    completedSeq: f.status === 'processing' ? null : (opts.completedSeq ?? Date.now()),
    justCompleted: Boolean(opts.justCompleted),
    reviewed: false,
    mappings:
      f.status === 'processing'
        ? []
        : f.mappings && f.mappings.length > 0
          ? f.mappings.map((m, mi) => ({
              ...m,
              rowKey: `${f.tempFileId}_${mi}`,
              suggestedValue:
                m.suggestedValue !== null && m.suggestedValue !== undefined ? String(m.suggestedValue) : '',
              userModified: false,
              rememberCorrection: false
            }))
          : [
              {
                rowKey: `${f.tempFileId}_0`,
                metricId: '',
                metricName: '',
                standardCode: '',
                unit: '',
                suggestedValue: '',
                mappingMethod: 'unmapped',
                matchConfidence: 'unmapped',
                matchReason: 'Unmapped — select a KPI from the dropdown',
                segmentLabel: f.usedOcr ? 'OCR Image' : 'Document',
                userModified: true,
                rememberCorrection: false
              }
            ]
  });

  // Progressive polling for background Scanned PDF / Image OCR results
  useEffect(() => {
    if (!bulkPreview || bulkPreview.allDone || !bulkPreview.stagingId) return;

    const timer = setInterval(async () => {
      try {
        const res = await api.get(`/evidence/bulk-status/${bulkPreview.stagingId}`);
        if (res.data.success) {
          const live = res.data.data;
          setBulkPreview(prev => {
            if (!prev || prev.stagingId !== live.stagingId) return prev;
            const liveById = new Map((live.files || []).map(f => [f.tempFileId, f]));
            let nextSeq = prev.files.reduce(
              (max, f) => (typeof f.completedSeq === 'number' && f.completedSeq > max ? f.completedSeq : max),
              0
            );
            const mergedFiles = prev.files.map(existingFile => {
              const updated = liveById.get(existingFile.tempFileId);
              if (!updated) return existingFile;
              if (existingFile.status === 'processing' && updated.status !== 'processing') {
                nextSeq += 1;
                return normalizePreviewFile(updated, { completedSeq: nextSeq, justCompleted: true });
              }
              return existingFile;
            });

            return {
              ...prev,
              allDone: live.allDone,
              llmUsed: live.llmUsed || prev.llmUsed,
              pipelineSummary: live.pipelineSummary || prev.pipelineSummary,
              files: mergedFiles
            };
          });
        }
      } catch {
        // ignore transient poll errors
      }
    }, 600);

    return () => clearInterval(timer);
  }, [bulkPreview?.stagingId, bulkPreview?.allDone]);

  // Phase 1: Analyze bulk files -> Render inline in the below section of this page
  const handleBulkEvidenceUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const effectivePeriodId =
      formHeader.reportingPeriodId ||
      periods.find(p => p.isCurrent)?._id ||
      periods[0]?._id ||
      '';

    try {
      setBulkUploading(true);
      const fd = new FormData();
      if (effectivePeriodId) fd.append('periodId', effectivePeriodId);
      fd.append('useLlm', String(useLlm));
      files.forEach(f => fd.append('files', f));

      const res = await api.post('/evidence/bulk-analyze', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data.success) {
        const data = res.data.data;
        let readySeq = 0;
        setBulkPreview({
          ...data,
          allDone: data.allDone !== false,
          files: (data.files || []).map(f =>
            normalizePreviewFile(f, {
              completedSeq: f.status === 'processing' ? null : ++readySeq,
              justCompleted: false
            })
          )
        });
        setTimeout(() => {
          bulkSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk document analysis failed');
    } finally {
      setBulkUploading(false);
      if (bulkUploadInputRef.current) bulkUploadInputRef.current.value = '';
    }
  };

  const togglePreviewFileReviewed = (tempFileId) => {
    setBulkPreview(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        files: prev.files.map(f =>
          f.tempFileId === tempFileId
            ? { ...f, reviewed: !f.reviewed, justCompleted: false }
            : f
        )
      };
    });
  };

  const updatePreviewMapping = (tempFileId, rowKey, updates) => {
    setBulkPreview(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        files: prev.files.map(f => {
          if (f.tempFileId !== tempFileId) return f;
          return {
            ...f,
            justCompleted: false,
            mappings: f.mappings.map(m => {
              if (m.rowKey !== rowKey) return m;
              const next = { ...m, ...updates };
              if (updates.metricId !== undefined) {
                const full = metrics.find(x => x._id === updates.metricId);
                next.metricName = full?.name || '';
                next.standardCode = full?.standardCode || '';
                next.unit = full?.unit || '';
                next.userModified = true;
                next.matchConfidence = updates.metricId ? 'high' : 'unmapped';
              }
              return next;
            })
          };
        })
      };
    });
  };

  const removePreviewMappingRow = (tempFileId, rowKey) => {
    setBulkPreview(prev => {
      if (!prev) return prev;
      const remainingFiles = prev.files
        .map(f =>
          f.tempFileId === tempFileId
            ? { ...f, mappings: f.mappings.filter(m => m.rowKey !== rowKey) }
            : f
        )
        .filter(f => f.status === 'processing' || f.mappings.length > 0);

      if (remainingFiles.length === 0) return null;
      return { ...prev, files: remainingFiles };
    });
  };

  // Helper to merge confirmed bulk rows into formItems list cleanly
  const mergeConfirmedBulkRowsIntoItems = (currentItems, confirmedRows) => {
    const updated = [...currentItems];
    for (const row of confirmedRows) {
      const existingIdx = updated.findIndex(it => it.metricId === row.metricId);
      if (existingIdx !== -1) {
        const currFiles = updated[existingIdx].evidenceFiles || [];
        updated[existingIdx] = {
          ...updated[existingIdx],
          value:
            updated[existingIdx].value === '' && row.suggestedValue !== '' && row.suggestedValue !== null && row.suggestedValue !== undefined
              ? String(row.suggestedValue)
              : updated[existingIdx].value,
          valueSuggested:
            updated[existingIdx].value === '' && Boolean(row.suggestedValue),
          evidenceFiles: currFiles.includes(row.fileName)
            ? currFiles
            : [...currFiles, row.fileName]
        };
      } else {
        const emptyIdx = updated.findIndex(it => !it.metricId && !it.value);
        const newRow = {
          metricId: row.metricId,
          categoryId: row.categoryId || '',
          value:
            row.suggestedValue !== null && row.suggestedValue !== undefined
              ? String(row.suggestedValue)
              : '',
          valueSuggested: Boolean(row.suggestedValue),
          unit: row.unit || '',
          description: '',
          evidenceFiles: [row.fileName],
          pendingFiles: []
        };
        if (emptyIdx !== -1) updated[emptyIdx] = newRow;
        else updated.push(newRow);
      }
    }
    return updated;
  };

  // Optional standalone action: Apply bulk upload table rows into the form items card above
  const handleApplyBulkToForm = async () => {
    if (!bulkPreview) return;
    if (bulkPreview.allDone === false) {
      toast.warning('Please wait for background OCR files to finish processing.');
      return;
    }

    const confirmations = bulkPreview.files
      .map(f => ({
        tempFileId: f.tempFileId,
        mappings: f.mappings
          .filter(m => m.metricId)
          .map(m => ({
            metricId: m.metricId,
            suggestedValue: m.suggestedValue,
            mappingMethod: m.mappingMethod,
            matchConfidence: m.matchConfidence,
            matchReason: m.matchReason,
            userModified: Boolean(m.userModified),
            rememberCorrection: Boolean(m.rememberCorrection)
          }))
      }))
      .filter(c => c.mappings.length > 0);

    if (confirmations.length === 0) {
      toast.warning('Please assign at least one file to a KPI before applying.');
      return;
    }

    try {
      setBulkConfirming(true);
      const res = await api.post('/evidence/bulk-confirm', {
        stagingId: bulkPreview.stagingId,
        periodId: bulkPreview.periodId,
        confirmations
      });

      if (res.data.success) {
        toast.success(res.data.message);
        const rows = res.data.data?.confirmedRows || [];
        setFormItems(prev => mergeConfirmedBulkRowsIntoItems(prev, rows));
        setBulkPreview(null);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save confirmed bulk evidence');
    } finally {
      setBulkConfirming(false);
    }
  };

  // Unified Submit / Save Draft handler: automatically confirms any pending bulk upload rows + submits batch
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

    if (bulkPreview && bulkPreview.allDone === false) {
      setFormErrors('Background OCR is still finishing on uploaded documents. Please wait a moment.');
      return;
    }

    // Gather any pending mapped bulk rows
    const pendingBulkConfirmations = bulkPreview
      ? bulkPreview.files
          .map(f => ({
            originalName: f.originalName,
            tempFileId: f.tempFileId,
            mappings: f.mappings
              .filter(m => m.metricId)
              .map(m => ({
                metricId: m.metricId,
                metricName: m.metricName,
                suggestedValue: m.suggestedValue,
                mappingMethod: m.mappingMethod,
                matchConfidence: m.matchConfidence,
                matchReason: m.matchReason,
                userModified: Boolean(m.userModified),
                rememberCorrection: Boolean(m.rememberCorrection)
              }))
          }))
          .filter(c => c.mappings.length > 0)
      : [];

    const hasPendingBulk = pendingBulkConfirmations.length > 0;

    // Non-empty manual rows (ignore untouched blank default row if bulk items exist)
    const activeManualItems = formItems.filter(
      it => it.metricId || it.value !== '' || (it.evidenceFiles && it.evidenceFiles.length > 0)
    );

    if (!isSavingAsDraft) {
      if (activeManualItems.length === 0 && !hasPendingBulk) {
        setFormErrors('Please add at least one metric line item or map a bulk-uploaded document before submitting.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      for (let i = 0; i < activeManualItems.length; i++) {
        const it = activeManualItems[i];
        if (!it.metricId) {
          setFormErrors(`Manual metric row #${i + 1} is missing a selected metric.`);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        if (it.value === '' || isNaN(Number(it.value))) {
          setFormErrors(`Manual metric row #${i + 1} has an invalid or missing numeric value.`);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }

      // Pre-validate bulk mapped rows BEFORE consuming stagingId so user can fix missing values seamlessly
      for (const fileConf of pendingBulkConfirmations) {
        for (const m of fileConf.mappings) {
          // Check if manual form already supplies a numeric value for this same metricId
          const manualHasValue = activeManualItems.some(
            it => it.metricId === m.metricId && it.value !== '' && !isNaN(Number(it.value))
          );
          if (!manualHasValue && (m.suggestedValue === '' || isNaN(Number(m.suggestedValue)))) {
            setFormErrors(
              `Uploaded document "${fileConf.originalName}" is missing a numeric value for ${m.metricName || 'its mapped KPI'}. Please enter a value in the table below.`
            );
            return;
          }
        }
      }
    }

    try {
      setSubmitting(true);

      let finalItems = [...formItems];

      // 1. If bulk-uploaded documents are sitting in the below section, confirm & persist them to MongoDB GridFS first
      if (bulkPreview && hasPendingBulk) {
        const confirmRes = await api.post('/evidence/bulk-confirm', {
          stagingId: bulkPreview.stagingId,
          periodId: bulkPreview.periodId || effectivePeriodId,
          confirmations: pendingBulkConfirmations.map(({ originalName, ...rest }) => rest)
        });

        if (confirmRes.data.success) {
          const confirmedRows = confirmRes.data.data?.confirmedRows || [];
          finalItems = mergeConfirmedBulkRowsIntoItems(finalItems, confirmedRows);
          setFormItems(finalItems);
          setBulkPreview(null);
        }
      }

      // 2. Upload any manual row-attached documents to MongoDB GridFS
      for (const it of finalItems) {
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

      // 3. Submit ESG Data Batch
      const payload = {
        submissionName: formHeader.submissionName,
        submissionDate: formHeader.submissionDate || getTodayIso(),
        reportingPeriodId: effectivePeriodId,
        source: 'Manual Entry',
        description: formHeader.description,
        isDraft: isSavingAsDraft,
        items: finalItems
          .filter(it => it.metricId)
          .map(({ pendingFiles, ...it }) => ({
            ...it,
            value: it.value !== '' ? Number(it.value) : 0
          }))
      };

      let res;
      if (editingSubmissionId) {
        res = await api.patch(`/submissions/${editingSubmissionId}`, payload);
      } else {
        res = await api.post('/submissions', payload);
      }

      if (res.data.success) {
        toast.success(
          isSavingAsDraft ? 'Draft saved successfully!' : 'Submission uploaded and sent for validation!'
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

  const showMatchInfoTooltip = (e, mapping) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMatchTooltip({
      reason: mapping.matchReason || 'Matched automatically',
      segment: mapping.segmentLabel || '',
      x: rect.left + rect.width / 2,
      y: rect.top
    });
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
                ? 'Modify header, line items, or bulk-upload additional documents before submitting for validation.'
                : 'Enter batch details, add measured ESG metrics, or bulk-upload evidence documents below.'}
            </p>
          </div>
        </div>
      </div>

      {/* Upper Section: Create Submission Card (Same UI as Create Submission Popup) */}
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

          {/* Line Items Section */}
          <div className="mt-2 pt-4 border-t border-[var(--border)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h4 className="font-bold text-[var(--text-main)]">Measured ESG Metrics Line Items</h4>
              <div className="flex flex-wrap items-center gap-2">
                {/* AI / LLM Mapping Toggle */}
                <button
                  type="button"
                  onClick={toggleLlmMode}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    useLlm
                      ? 'border-purple-300 bg-purple-50 text-purple-800'
                      : 'border-[var(--border)] bg-[var(--surface-container)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                  title={
                    llmStatus.configured
                      ? `Toggle AI Mapping (${llmStatus.provider}: ${llmStatus.model})`
                      : 'Toggle AI Mapping (configure GROQ_API_KEY, GEMINI_API_KEY, or OLLAMA_URL in backend .env; falls back to local parser)'
                  }
                >
                  <Sparkles className={`w-3.5 h-3.5 ${useLlm ? 'text-purple-600' : ''}`} />
                  <span>AI Mapping: {useLlm ? 'ON' : 'OFF'}</span>
                </button>

                <input
                  ref={bulkUploadInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => handleBulkEvidenceUpload(e.target.files)}
                />
                <button
                  type="button"
                  disabled={bulkUploading}
                  onClick={() => bulkUploadInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary)]/10 hover:bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  title="Upload multiple documents (PDF, Excel, Word, Images/OCR) to auto-map to KPIs in the section below"
                >
                  {bulkUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="w-3.5 h-3.5" />
                  )}
                  <span>{bulkUploading ? 'Analyzing...' : 'Bulk Upload'}</span>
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
                  key={idx}
                  className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-container)] flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                    <span>Metric Line #{idx + 1}</span>
                    {(formItems.length > 1 || item.metricId || item.value) && (
                      <button
                        type="button"
                        onClick={() => removeFormRow(idx)}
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
                        onChange={(e) => handleMetricSelect(idx, e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-[var(--surface)] border border-[var(--border)] rounded-lg text-xs"
                      >
                        <option value="">Select Metric...</option>
                        {metrics.map((m) => (
                          <option key={m._id} value={m._id}>
                            [{m.categoryId?.name?.charAt(0) || 'E'}] {m.name} ({m.unit})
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
                          handleItemChange(idx, 'value', e.target.value);
                          if (item.valueSuggested) handleItemChange(idx, 'valueSuggested', false);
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

                    {/* Description */}
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] text-[var(--text-muted)] font-medium mb-0.5">
                        Line Item Notes
                      </label>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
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
                            rowFileInputRefs.current[idx] = el;
                          }}
                          type="file"
                          multiple
                          accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={(e) => handleRowFileSelect(idx, e.target.files)}
                        />
                        <button
                          type="button"
                          onClick={() => rowFileInputRefs.current[idx]?.click()}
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
                          <div className="flex flex-wrap gap-1">
                            {item.evidenceFiles.map((fname, fi) => (
                              <span
                                key={fi}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-medium max-w-full"
                              >
                                <FileText className="w-3 h-3 shrink-0" />
                                <span className="truncate max-w-[140px]">{fname}</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRowFile(idx, fname)}
                                  className="text-emerald-700 hover:text-red-600"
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

          {/* Form Action Footer */}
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
              disabled={submitting || bulkPreview?.allDone === false}
              onClick={(e) => handleCreateSubmission(e, true)}
              className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-container)] text-[var(--text-main)] text-xs font-semibold hover:bg-[var(--surface-high)] hover:border-[var(--text-muted)] transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>{submitting ? 'Saving...' : editingSubmissionId ? 'Update Draft' : 'Save Draft'}</span>
            </button>
            <button
              type="submit"
              disabled={submitting || bulkPreview?.allDone === false}
              className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              {submitting || bulkPreview?.allDone === false ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>
                {submitting
                  ? 'Uploading & Submitting...'
                  : bulkPreview?.allDone === false
                    ? 'Finishing OCR...'
                    : 'Submit for Validation'}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* Below Section: Inline Bulk Uploaded Documents & KPI Mapping Table */}
      {bulkPreview && (() => {
        const readyFiles = bulkPreview.files
          .filter(f => f.status !== 'processing')
          .sort((a, b) => (a.completedSeq ?? 0) - (b.completedSeq ?? 0));
        const processingFiles = bulkPreview.files.filter(f => f.status === 'processing');
        const reviewedCount = readyFiles.filter(f => f.reviewed).length;

        const renderPipelinePill = (fileObj) =>
          fileObj.pipeline === 'excel_rows' ? (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              Excel
            </span>
          ) : fileObj.pipeline === 'scanned_ocr' || fileObj.usedOcr ? (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
              OCR
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
              PDF/Text
            </span>
          );

        return (
          <div
            ref={bulkSectionRef}
            className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl shadow-xs overflow-hidden flex flex-col"
          >
            {/* Bulk Section Header */}
            <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-container)] flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-[var(--text-main)]">
                    Uploaded Documents & KPI Mapping ({bulkPreview.files.length} file{bulkPreview.files.length > 1 ? 's' : ''})
                  </h3>
                  {bulkPreview.llmUsed ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200 inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> AI ({bulkPreview.llmProvider})
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Local Parser ({bulkPreview.candidateKpisCount} Adopted KPIs)
                    </span>
                  )}
                  {bulkPreview.pipelineSummary?.timingsMs?.total !== undefined && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border)]">
                      {bulkPreview.pipelineSummary.timingsMs.total >= 1000
                        ? `${(bulkPreview.pipelineSummary.timingsMs.total / 1000).toFixed(2)}s`
                        : `${bulkPreview.pipelineSummary.timingsMs.total}ms`}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Completed files appear on top and loading OCR files stay at the bottom. Review or adjust mappings below, then click <strong>Submit for Validation</strong> (or move them into the line items card above).
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={bulkConfirming || bulkPreview.allDone === false}
                  onClick={handleApplyBulkToForm}
                  className="px-3 py-1.5 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary)]/10 hover:bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                  title="Move mapped documents into the Measured ESG Metrics Line Items list above"
                >
                  {bulkConfirming ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  )}
                  <span>Apply to Line Items</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBulkPreview(null)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-high)]"
                  title="Clear bulk upload preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Slim Enterprise Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[var(--surface-container)] border-b border-[var(--border)] text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 pl-3 pr-1 font-semibold w-[36px] text-center" title="Mark file as checked">
                      ✓
                    </th>
                    <th className="py-2.5 px-3 font-semibold w-[26%]">Document</th>
                    <th className="py-2.5 px-3 font-semibold w-[30%]">Target KPI</th>
                    <th className="py-2.5 px-3 font-semibold w-[17%]">Value</th>
                    <th className="py-2.5 px-3 font-semibold w-[12%]">Match</th>
                    <th className="py-2.5 px-3 font-semibold text-right w-[15%]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {/* 1. Completed / Ready Files Always on Top */}
                  {readyFiles.map((fileObj) => {
                    const pipelinePill = renderPipelinePill(fileObj);
                    return fileObj.mappings.map((m, mIdx) => (
                      <tr
                        key={m.rowKey}
                        className={`transition-colors ${
                          fileObj.reviewed
                            ? 'bg-[var(--surface-container)]/40 opacity-75 hover:opacity-100'
                            : fileObj.justCompleted
                              ? 'bg-emerald-50/60 hover:bg-emerald-50'
                              : 'hover:bg-[var(--surface-container)]/60'
                        }`}
                      >
                        {/* Checked / Reviewed Column */}
                        <td className="py-2 pl-3 pr-1 align-middle text-center">
                          {mIdx === 0 && (
                            <input
                              type="checkbox"
                              checked={Boolean(fileObj.reviewed)}
                              onChange={() => togglePreviewFileReviewed(fileObj.tempFileId)}
                              title={fileObj.reviewed ? 'Marked as checked' : 'Mark file as checked'}
                              className="w-3.5 h-3.5 rounded border-[var(--border)] text-[var(--primary)] focus:ring-[var(--primary)] cursor-pointer"
                            />
                          )}
                        </td>

                        {/* Document Column (Map Another KPI removed per request) */}
                        <td className="py-2 px-3 align-middle">
                          {mIdx === 0 ? (
                            <div className="flex flex-col gap-0.5 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <FileText className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                                <span
                                  className={`font-semibold truncate max-w-[190px] ${
                                    fileObj.reviewed
                                      ? 'text-[var(--text-muted)] line-through'
                                      : 'text-[var(--text-main)]'
                                  }`}
                                  title={fileObj.originalName}
                                >
                                  {fileObj.originalName}
                                </span>
                                {fileObj.justCompleted && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-600 text-white uppercase leading-none shrink-0">
                                    New
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 pl-5">
                                {pipelinePill}
                                <span className="text-[10px] text-[var(--text-muted)] font-mono">
                                  {Math.max(1, Math.round((fileObj.fileSize || 0) / 1024))} KB
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="pl-5 text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                              <span>↳</span>
                              <span className="truncate max-w-[180px]" title={m.segmentLabel || fileObj.originalName}>
                                {m.segmentLabel || 'Extracted row'}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Target KPI Dropdown */}
                        <td className="py-2 px-3 align-middle">
                          <select
                            value={m.metricId}
                            onChange={(e) =>
                              updatePreviewMapping(fileObj.tempFileId, m.rowKey, { metricId: e.target.value })
                            }
                            className={`w-full px-2 py-1.5 rounded-md border text-xs ${
                              m.metricId
                                ? 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-main)]'
                                : 'bg-amber-50 border-amber-300 text-amber-900 font-semibold'
                            }`}
                          >
                            <option value="">Select KPI...</option>
                            {metrics.map(met => (
                              <option key={met._id} value={met._id}>
                                {met.standardCode ? `[${met.standardCode}] ` : ''}{met.name} ({met.unit})
                              </option>
                            ))}
                          </select>
                        </td>

                        {/* Suggested Value + Unit */}
                        <td className="py-2 px-3 align-middle">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="any"
                              value={m.suggestedValue}
                              onChange={(e) =>
                                updatePreviewMapping(fileObj.tempFileId, m.rowKey, { suggestedValue: e.target.value })
                              }
                              placeholder="—"
                              className="w-full min-w-[76px] px-2 py-1.5 bg-[var(--surface)] border border-[var(--border)] rounded-md text-xs font-mono font-semibold text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
                            />
                            {m.unit && (
                              <span
                                className="text-[10px] font-mono text-[var(--text-muted)] whitespace-nowrap max-w-[60px] truncate"
                                title={m.unit}
                              >
                                {m.unit}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Clean Match Column: Tag + Hover Info Icon ONLY */}
                        <td className="py-2 px-3 align-middle whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border leading-none ${
                                m.mappingMethod === 'auto_llm'
                                  ? 'bg-purple-100 text-purple-800 border-purple-200'
                                  : m.mappingMethod === 'auto_learned'
                                    ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                                    : m.matchConfidence === 'high'
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                      : m.matchConfidence === 'medium'
                                        ? 'bg-sky-100 text-sky-800 border-sky-200'
                                        : 'bg-amber-100 text-amber-800 border-amber-200'
                              }`}
                            >
                              {m.mappingMethod === 'auto_llm'
                                ? 'AI'
                                : m.mappingMethod === 'auto_learned'
                                  ? 'Learned'
                                  : m.userModified
                                    ? 'Manual'
                                    : m.matchConfidence}
                            </span>

                            {(m.matchReason || m.segmentLabel) && (
                              <button
                                type="button"
                                onMouseEnter={(e) => showMatchInfoTooltip(e, m)}
                                onMouseLeave={() => setMatchTooltip(null)}
                                onFocus={(e) => showMatchInfoTooltip(e, m)}
                                onBlur={() => setMatchTooltip(null)}
                                className="text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors p-0.5 rounded cursor-help"
                                aria-label="View mapping reason"
                              >
                                <Info className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Actions: Remember Toggle + Remove */}
                        <td className="py-2 px-3 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            {m.metricId && m.mappingMethod !== 'auto_learned' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updatePreviewMapping(fileObj.tempFileId, m.rowKey, {
                                    rememberCorrection: !m.rememberCorrection
                                  })
                                }
                                className={`px-2 py-1 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 transition-colors ${
                                  m.rememberCorrection
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-[var(--surface)] text-[var(--text-main)] border-[var(--border)] hover:border-indigo-400 hover:text-indigo-700'
                                }`}
                                title="Remember this correction for future uploads"
                              >
                                {m.rememberCorrection ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>Remembered</span>
                                  </>
                                ) : (
                                  <span>Remember</span>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removePreviewMappingRow(fileObj.tempFileId, m.rowKey)}
                              className="p-1 rounded-md text-[var(--text-muted)] hover:text-red-600 hover:bg-red-50 transition-colors"
                              title="Remove row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ));
                  })}

                  {/* 2. Loading / Background OCR Section Always Grouped at Bottom */}
                  {processingFiles.length > 0 && (
                    <>
                      <tr className="bg-sky-50/80 border-t-2 border-sky-200">
                        <td colSpan={6} className="py-1.5 px-3 text-[11px] font-semibold text-sky-900">
                          <div className="flex items-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" />
                            <span>
                              Processing OCR in background ({processingFiles.length} remaining) — completed files move up automatically
                            </span>
                          </div>
                        </td>
                      </tr>
                      {processingFiles.map((fileObj) => (
                        <tr key={fileObj.tempFileId} className="bg-sky-50/25">
                          <td className="py-2 pl-3 pr-1 align-middle text-center">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500 mx-auto" />
                          </td>
                          <td className="py-2 px-3 align-middle">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <FileText className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                              <span className="font-medium text-[var(--text-main)] truncate max-w-[190px]" title={fileObj.originalName}>
                                {fileObj.originalName}
                              </span>
                              {renderPipelinePill(fileObj)}
                            </div>
                          </td>
                          <td colSpan={4} className="py-2 px-3 align-middle text-[11px] text-sky-700">
                            Extracting text via OCR & matching KPI...
                          </td>
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>

            {/* Bulk Section Bottom Action Bar */}
            <div className="p-4 border-t border-[var(--border)] bg-[var(--surface-container)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                <span>
                  <strong className="text-[var(--text-main)]">{readyFiles.length}</strong>/{bulkPreview.files.length} ready
                </span>
                <span>•</span>
                <span>
                  <strong className="text-[var(--text-main)]">{reviewedCount}</strong>/{readyFiles.length} checked
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submitting || bulkPreview.allDone === false}
                  onClick={(e) => handleCreateSubmission(e, true)}
                  className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-main)] text-xs font-semibold hover:bg-[var(--surface-high)] transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <span>{submitting ? 'Saving...' : editingSubmissionId ? 'Update Draft' : 'Save Draft'}</span>
                </button>
                <button
                  type="button"
                  disabled={submitting || bulkPreview.allDone === false}
                  onClick={(e) => handleCreateSubmission(e, false)}
                  className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  {submitting || bulkPreview.allDone === false ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {submitting
                      ? 'Uploading & Submitting...'
                      : bulkPreview.allDone === false
                        ? `Finishing OCR (${processingFiles.length} left)...`
                        : 'Submit for Validation'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Fixed Hover Tooltip for Match Reason (never clipped by table overflow) */}
      {matchTooltip && (
        <div
          style={{
            left: `${Math.min(Math.max(matchTooltip.x, 160), window.innerWidth - 160)}px`,
            top: `${Math.max(matchTooltip.y - 8, 12)}px`
          }}
          className="fixed z-[100] -translate-x-1/2 -translate-y-full pointer-events-none max-w-xs px-3 py-2 rounded-lg bg-slate-900 text-white text-[11px] leading-snug shadow-xl border border-slate-700"
        >
          {matchTooltip.segment && (
            <div className="font-semibold text-sky-300 mb-0.5">{matchTooltip.segment}</div>
          )}
          <div>{matchTooltip.reason}</div>
        </div>
      )}
    </div>
  );
};

export default CreateSubmission;
