import React, { useState, useEffect, useRef } from 'react';
import {
  UploadCloud,
  Plus,
  Search,
  Filter,
  CheckCircle,
  AlertTriangle,
  Clock,
  FileText,
  X,
  Trash2,
  Check,
  Send,
  Eye,
  RefreshCw,
  FileCheck,
  ShieldCheck,
  Pencil,
  Paperclip,
  Loader2,
  Sparkles
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const DataCollection = () => {
  const { user, role, activePeriod } = useAuth();
  const { toast, confirm } = useToast();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [categories, setCategories] = useState([]);
  const [metrics, setMetrics] = useState([]);
  const [periods, setPeriods] = useState([]);

  // Modals state
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [editingSubmissionId, setEditingSubmissionId] = useState(null);
  const [correctionReason, setCorrectionReason] = useState('');
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [submissionDetails, setSubmissionDetails] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [actionReason, setActionReason] = useState('');
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);

  // New Submission Form State (Controlled with useState)
  const getTodayIso = () => new Date().toISOString().split('T')[0];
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
  const [bulkPreview, setBulkPreview] = useState(null); // Two-phase Review modal state
  const [useLlm, setUseLlm] = useState(() => localStorage.getItem('esg_bulk_use_llm') === 'true');
  const [llmStatus, setLlmStatus] = useState({ configured: false, provider: null, model: null });
  const [bulkMappingResults, setBulkMappingResults] = useState([]);
  const bulkUploadInputRef = useRef(null);
  const rowFileInputRefs = useRef({});

  const canApprove = role === 'platform_admin' || role === 'org_admin';
  const canSubmit = role === 'platform_admin' || role === 'org_admin' || role === 'esg_manager';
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

  // Load categories, metrics, periods & LLM status
  const fetchMetadata = async () => {
    try {
      const [catRes, metRes, perRes, llmRes] = await Promise.all([
        api.get('/esg/categories'),
        api.get('/esg/metrics'),
        api.get('/reporting-periods'),
        api.get('/evidence/llm-status').catch(() => ({ data: { success: false } }))
      ]);
      if (catRes.data.success) setCategories(catRes.data.data);
      if (metRes.data.success) setMetrics(metRes.data.data);
      if (llmRes?.data?.success) setLlmStatus(llmRes.data.data);
      if (perRes.data.success) {
        setPeriods(perRes.data.data);
        if (perRes.data.data.length > 0 && !formHeader.reportingPeriodId) {
          const current = perRes.data.data.find(p => p.isCurrent) || perRes.data.data[0];
          setFormHeader(prev => ({ ...prev, reportingPeriodId: current._id }));
        }
      }
    } catch (err) {
      console.error('Failed to load metadata', err);
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [statusFilter, search]);

  useEffect(() => {
    fetchMetadata();
  }, []);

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
    setFormItems([...formItems, { metricId: '', categoryId: '', value: '', unit: '', description: '', evidenceFiles: [], pendingFiles: [] }]);
  };

  const removeFormRow = (index) => {
    if (formItems.length > 1) {
      setFormItems(formItems.filter((_, i) => i !== index));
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
        toast.info('AI Mapping enabled (add GEMINI_API_KEY or OLLAMA_URL in backend .env; using local parser until configured).');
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
                matchReason: 'Unmapped — select a KPI below',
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
              // Only replace when transitioning from processing -> ready (preserve user edits on ready files)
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

  // Phase 1: Analyze bulk files (Fast Excel/PDF return immediately; OCR streams in live)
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

  const addPreviewMappingRow = (tempFileId) => {
    setBulkPreview(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        files: prev.files.map(f => {
          if (f.tempFileId !== tempFileId) return f;
          return {
            ...f,
            mappings: [
              ...f.mappings,
              {
                rowKey: `${tempFileId}_${Date.now()}_${f.mappings.length}`,
                metricId: '',
                metricName: '',
                standardCode: '',
                unit: '',
                suggestedValue: '',
                mappingMethod: 'manual',
                matchConfidence: 'unmapped',
                matchReason: 'Additional KPI mapping for this file',
                segmentLabel: 'Manual',
                userModified: true
              }
            ]
          };
        })
      };
    });
  };

  const removePreviewMappingRow = (tempFileId, rowKey) => {
    setBulkPreview(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        files: prev.files
          .map(f =>
            f.tempFileId === tempFileId
              ? { ...f, mappings: f.mappings.filter(m => m.rowKey !== rowKey) }
              : f
          )
          .filter(f => f.mappings.length > 0)
      };
    });
  };

  // Phase 2: Confirm reviewed mappings -> Save to MongoDB GridFS + Learn corrections + Populate Submission rows
  const handleConfirmBulkReview = async () => {
    if (!bulkPreview) return;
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
      toast.warning('Please assign at least one file to a KPI before confirming.');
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

        setFormItems(prev => {
          const updated = [...prev];
          for (const row of rows) {
            const existingIdx = updated.findIndex(it => it.metricId === row.metricId);
            if (existingIdx !== -1) {
              const currFiles = updated[existingIdx].evidenceFiles || [];
              updated[existingIdx] = {
                ...updated[existingIdx],
                value: updated[existingIdx].value === '' && row.suggestedValue ? row.suggestedValue : updated[existingIdx].value,
                valueSuggested: updated[existingIdx].value === '' && Boolean(row.suggestedValue),
                evidenceFiles: currFiles.includes(row.fileName) ? currFiles : [...currFiles, row.fileName]
              };
            } else {
              const emptyIdx = updated.findIndex(it => !it.metricId && !it.value);
              const newRow = {
                metricId: row.metricId,
                categoryId: row.categoryId || '',
                value: row.suggestedValue || '',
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
        });

        setBulkPreview(null);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save confirmed bulk evidence');
    } finally {
      setBulkConfirming(false);
    }
  };

  const handleManualAssignBulkFile = async (evidenceId, fileName, metricId) => {
    if (!metricId) return;
    try {
      const res = await api.patch(`/evidence/${evidenceId}/map`, { metricId });
      if (res.data.success) {
        const fullMetric = metrics.find(m => m._id === metricId);
        toast.success(`Mapped "${fileName}" to ${fullMetric?.name || 'KPI'}`);

        setBulkMappingResults(prev =>
          prev.map(r =>
            r.evidence._id === evidenceId
              ? {
                  ...r,
                  mappedMetric: fullMetric
                    ? { _id: fullMetric._id, name: fullMetric.name, standardCode: fullMetric.standardCode }
                    : { _id: metricId, name: 'Selected KPI' },
                  matchConfidence: 'high',
                  matchReason: 'Manually assigned'
                }
              : r
          )
        );

        setFormItems(prev => {
          const updated = [...prev];
          const existingIdx = updated.findIndex(it => it.metricId === metricId);
          if (existingIdx !== -1) {
            const currFiles = updated[existingIdx].evidenceFiles || [];
            if (!currFiles.includes(fileName)) {
              updated[existingIdx] = { ...updated[existingIdx], evidenceFiles: [...currFiles, fileName] };
            }
          } else {
            const emptyIdx = updated.findIndex(it => !it.metricId && !it.value);
            const newRow = {
              metricId,
              categoryId: fullMetric?.categoryId?._id || fullMetric?.categoryId || '',
              value: '',
              unit: fullMetric?.unit || '',
              description: '',
              evidenceFiles: [fileName],
              pendingFiles: []
            };
            if (emptyIdx !== -1) updated[emptyIdx] = newRow;
            else updated.push(newRow);
          }
          return updated;
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to map document');
    }
  };

  const handleOpenNewModal = () => {
    setEditingSubmissionId(null);
    setCorrectionReason('');
    setBulkMappingResults([]);
    setFormHeader({
      submissionName: '',
      submissionDate: getTodayIso(),
      reportingPeriodId: periods.find(p => p.isCurrent)?._id || (periods[0]?._id || ''),
      source: 'Manual Entry',
      description: '',
      isDraft: false
    });
    setFormItems([{ metricId: '', categoryId: '', value: '', unit: '', description: '', evidenceFiles: [], pendingFiles: [] }]);
    setFormErrors('');
    setIsNewModalOpen(true);
  };

  const handleOpenEditDraft = async (subId) => {
    try {
      const res = await api.get(`/submissions/${subId}`);
      if (res.data.success) {
        const sub = res.data.data.submission;
        const items = res.data.data.items || [];
        setEditingSubmissionId(sub._id);
        setCorrectionReason(sub.rejectionReason || '');
        const existingDate = sub.submittedAt || sub.createdAt;
        setFormHeader({
          submissionName: sub.submissionName || '',
          submissionDate: existingDate ? new Date(existingDate).toISOString().split('T')[0] : getTodayIso(),
          reportingPeriodId: sub.reportingPeriodId?._id || sub.reportingPeriodId || '',
          source: sub.source || 'Manual Entry',
          description: sub.description || '',
          isDraft: true
        });
        if (items.length > 0) {
          setFormItems(
            items.map((it) => ({
              metricId: it.metricId?._id || it.metricId || '',
              categoryId: it.categoryId?._id || it.categoryId || it.metricId?.categoryId?._id || it.metricId?.categoryId || '',
              value: it.value !== undefined && it.value !== null ? String(it.value) : '',
              unit: it.unit || it.metricId?.unit || '',
              description: it.description || '',
              evidenceFiles: Array.isArray(it.evidenceFiles) ? it.evidenceFiles : [],
              pendingFiles: []
            }))
          );
        } else {
          setFormItems([{ metricId: '', categoryId: '', value: '', unit: '', description: '', evidenceFiles: [], pendingFiles: [] }]);
        }
        setFormErrors('');
        setIsDetailsOpen(false);
        setIsNewModalOpen(true);
      }
    } catch (err) {
      toast.error('Failed to load draft submission for editing');
    }
  };

  // Plain JS validation before submit
  const handleCreateSubmission = async (e, asDraft = false) => {
    if (e && e.preventDefault) e.preventDefault();
    setFormErrors('');

    const isSavingAsDraft = Boolean(asDraft);

    if (!formHeader.submissionName.trim()) {
      setFormErrors('Submission name is required.');
      return;
    }

    const effectivePeriodId =
      formHeader.reportingPeriodId ||
      periods.find(p => p.isCurrent)?._id ||
      periods[0]?._id ||
      '';

    if (!effectivePeriodId) {
      setFormErrors('No active reporting cycle found. Please configure a reporting period in Settings.');
      return;
    }

    // When submitting for validation (not saving as draft), validate all metric items
    if (!isSavingAsDraft) {
      if (formItems.length === 0 || !formItems.some(it => it.metricId)) {
        setFormErrors('Please select at least one metric line item before submitting.');
        return;
      }
      for (let i = 0; i < formItems.length; i++) {
        const it = formItems[i];
        if (!it.metricId) {
          setFormErrors(`Item #${i + 1} is missing a selected metric.`);
          return;
        }
        if (it.value === '' || isNaN(Number(it.value))) {
          setFormErrors(`Item #${i + 1} has an invalid or missing numeric value.`);
          return;
        }
      }
    }

    try {
      setSubmitting(true);

      // Upload any attached row documents to MongoDB GridFS Evidence Vault
      for (const it of formItems) {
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
        items: formItems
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
        toast.success(isSavingAsDraft ? 'Draft saved successfully!' : 'Submission sent for validation!');
        setIsNewModalOpen(false);
        setEditingSubmissionId(null);
        // Reset form
        setFormHeader({
          submissionName: '',
          reportingPeriodId: periods.find(p => p.isCurrent)?._id || (periods[0]?._id || ''),
          source: 'Manual Entry',
          description: '',
          isDraft: false
        });
        setFormItems([{ metricId: '', categoryId: '', value: '', unit: '', description: '', evidenceFiles: [], pendingFiles: [] }]);
        fetchSubmissions();
      }
    } catch (err) {
      setFormErrors(err.response?.data?.message || (editingSubmissionId ? 'Failed to update draft submission' : 'Failed to create submission'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveDraft = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    handleCreateSubmission(e, true);
  };

  const handleSubmitFinal = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    handleCreateSubmission(e, false);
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
          <button
            onClick={handleOpenNewModal}
            className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Submission</span>
          </button>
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

      {/* Submissions Table (Semantic HTML with plain React state) */}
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
                            onClick={() => handleOpenEditDraft(sub._id)}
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

      {/* Modal: Create New Submission */}
      {isNewModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden my-auto">
            {/* Modal Header */}
            <div className="p-5 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-container)]">
              <div>
                <h3 className="text-base font-bold text-[var(--text-main)]">
                  {editingSubmissionId ? 'Edit Draft ESG Submission' : 'New ESG Data Submission Batch'}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {editingSubmissionId
                    ? 'Modify header and line items in this draft before submitting for validation.'
                    : 'Enter header and metric line items with supporting evidence.'}
                </p>
              </div>
              <button
                onClick={() => {
                  setIsNewModalOpen(false);
                  setEditingSubmissionId(null);
                  setCorrectionReason('');
                }}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-high)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmitFinal} className="p-5 overflow-y-auto flex-1 flex flex-col gap-4 text-xs">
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
                    required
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
                    required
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
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                        useLlm
                          ? 'border-purple-300 bg-purple-50 text-purple-800'
                          : 'border-[var(--border)] bg-[var(--surface-container)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                      title={
                        llmStatus.configured
                          ? `Toggle AI Mapping (${llmStatus.provider}: ${llmStatus.model})`
                          : 'Toggle AI Mapping (set GEMINI_API_KEY or OLLAMA_URL in backend .env; falls back to local parser)'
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
                      className="px-2.5 py-1 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary)]/10 hover:bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-semibold flex items-center gap-1 transition-colors disabled:opacity-50"
                      title="Upload multiple documents (PDF, Excel, Word, Images/OCR) to review & auto-map to KPIs"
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
                      className="px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface-container)] hover:border-[var(--primary)] text-[var(--primary)] text-xs font-semibold flex items-center gap-1 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Metric Item</span>
                    </button>
                  </div>
                </div>

                {/* Bulk Upload Text-Parsing & Auto-Mapping Summary */}
                {bulkMappingResults.length > 0 && (
                  <div className="mb-3 p-3 rounded-xl bg-[var(--surface-container)] border border-[var(--border)] flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[var(--text-main)]">
                        Document Text Analysis & Auto-Mapping ({bulkMappingResults.length} file{bulkMappingResults.length > 1 ? 's' : ''})
                      </span>
                      <button
                        type="button"
                        onClick={() => setBulkMappingResults([])}
                        className="text-[var(--text-muted)] hover:text-[var(--text-main)]"
                      >
                        Dismiss
                      </button>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {bulkMappingResults.map((r) => (
                        <div
                          key={r.evidence._id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--text-main)] truncate">
                              {r.evidence.originalName}
                            </div>
                            {r.matchReason && (
                              <div className="text-[10px] text-[var(--text-muted)] truncate">
                                {r.matchReason}
                              </div>
                            )}
                          </div>
                          {r.mappedMetric ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                              → {r.mappedMetric.name} ({r.matchConfidence})
                            </span>
                          ) : (
                            <select
                              defaultValue=""
                              onChange={(e) =>
                                handleManualAssignBulkFile(r.evidence._id, r.evidence.originalName, e.target.value)
                              }
                              className="px-2 py-1 rounded border border-amber-300 bg-amber-50 text-amber-900 text-[10px] font-semibold shrink-0"
                            >
                              <option value="" disabled>Unmapped — Assign KPI...</option>
                              {metrics.map(m => (
                                <option key={m._id} value={m._id}>
                                  {m.name} ({m.unit})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-3">
                  {formItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-container)] flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                        <span>Metric Line #{idx + 1}</span>
                        {formItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeFormRow(idx)}
                            className="text-red-600 hover:text-red-700 p-0.5"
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
                            required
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
                            required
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

                        {/* Description / Attach Evidence */}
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

              {/* Modal Footer */}
              <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewModalOpen(false);
                    setEditingSubmissionId(null);
                    setCorrectionReason('');
                  }}
                  className="px-4 py-2 rounded-lg border border-[var(--border)] text-xs font-semibold hover:bg-[var(--surface-container)] text-[var(--text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSaveDraft}
                  className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-container)] text-[var(--text-main)] text-xs font-semibold hover:bg-[var(--surface-high)] hover:border-[var(--text-muted)] transition-colors flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <span>{submitting ? 'Saving...' : editingSubmissionId ? 'Update Draft' : 'Save Draft'}</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Submitting...' : 'Submit for Validation'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Bulk Upload Review & Confirm (Phase 1 -> Phase 2) */}
      {bulkPreview && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 z-[60]">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-[var(--border)] bg-[var(--surface-container)] flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-[var(--text-main)]">
                    Review Bulk Upload Mappings ({bulkPreview.files.length} file{bulkPreview.files.length > 1 ? 's' : ''})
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
                  Verify or adjust the mapped KPIs and extracted values below before saving. Any manual correction is learned automatically for future uploads.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkPreview(null)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-high)] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Compact Enterprise Table Body */}
            {(() => {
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
                <>
                  <div className="overflow-auto flex-1">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 z-10 bg-[var(--surface-container)] border-b border-[var(--border)] text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 pl-3 pr-1 font-semibold w-[36px] text-center" title="Mark file as checked">
                            ✓
                          </th>
                          <th className="py-2.5 px-3 font-semibold w-[23%]">Document</th>
                          <th className="py-2.5 px-3 font-semibold w-[26%]">Target KPI</th>
                          <th className="py-2.5 px-3 font-semibold w-[16%]">Value</th>
                          <th className="py-2.5 px-3 font-semibold w-[19%]">Match & Source</th>
                          <th className="py-2.5 px-3 font-semibold text-right w-[13%]">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {/* 1. Completed / Ready Files Always on Top (stable completion order) */}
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

                              {/* Document Column */}
                              <td className="py-2 px-3 align-middle">
                                {mIdx === 0 ? (
                                  <div className="flex flex-col gap-0.5 min-w-0">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <FileText className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                                      <span
                                        className={`font-semibold truncate max-w-[165px] ${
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
                                      <button
                                        type="button"
                                        onClick={() => addPreviewMappingRow(fileObj.tempFileId)}
                                        className="text-[10px] font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-0.5 ml-1"
                                        title="Map another KPI from this file"
                                      >
                                        <Plus className="w-2.5 h-2.5" />
                                        <span>KPI</span>
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="pl-5 text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                                    <span>↳</span>
                                    <span className="truncate max-w-[160px]" title={fileObj.originalName}>
                                      {m.segmentLabel || 'Additional KPI'}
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
                                    className="w-full min-w-[72px] px-2 py-1.5 bg-[var(--surface)] border border-[var(--border)] rounded-md text-xs font-mono font-semibold text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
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

                              {/* Confidence Badge + Reason */}
                              <td className="py-2 px-3 align-middle">
                                <div className="flex flex-col gap-0.5 min-w-0">
                                  <div className="flex items-center gap-1">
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
                                    {m.segmentLabel && mIdx === 0 && (
                                      <span className="text-[10px] text-[var(--text-muted)] truncate max-w-[100px]" title={m.segmentLabel}>
                                        {m.segmentLabel}
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className="text-[10px] text-[var(--text-muted)] truncate max-w-[200px]"
                                    title={m.matchReason}
                                  >
                                    {m.matchReason}
                                  </span>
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
                                    <span className="font-medium text-[var(--text-main)] truncate max-w-[170px]" title={fileObj.originalName}>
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

                  {/* Footer */}
                  <div className="p-4 border-t border-[var(--border)] bg-[var(--surface-container)] flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                      <span>
                        <strong className="text-[var(--text-main)]">{readyFiles.length}</strong>/{bulkPreview.files.length} ready
                      </span>
                      <span>•</span>
                      <span>
                        <strong className="text-[var(--text-main)]">{reviewedCount}</strong>/{readyFiles.length} checked
                      </span>
                      <span className="hidden sm:inline">•</span>
                      <span className="hidden sm:inline">
                        Nothing is saved to MongoDB until you click <strong>Confirm & Apply</strong>.
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBulkPreview(null)}
                        className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--surface-high)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={bulkConfirming || bulkPreview.allDone === false}
                        onClick={handleConfirmBulkReview}
                        className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                      >
                        {bulkConfirming || bulkPreview.allDone === false ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {bulkConfirming
                            ? 'Saving to MongoDB...'
                            : bulkPreview.allDone === false
                              ? `Finishing OCR (${processingFiles.length} left)...`
                              : 'Confirm & Apply to Submission'}
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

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
                              <span className="inline-flex items-center gap-1 text-[var(--primary)] font-medium">
                                <FileText className="w-3.5 h-3.5" />
                                {it.evidenceFiles[0]}
                              </span>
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
                {/* Edit Draft button (if draft or correction) */}
                {['draft', 'requires_correction'].includes(submissionDetails.submission.status) && canSubmit && (
                  <button
                    onClick={() => handleOpenEditDraft(submissionDetails.submission._id)}
                    className="px-3.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Draft</span>
                  </button>
                )}

                {/* Submit for review button (if draft or correction) */}
                {['draft', 'requires_correction'].includes(submissionDetails.submission.status) && canSubmit && (
                  <button
                    onClick={() => handleSubmitForReview(submissionDetails.submission._id)}
                    className="px-3.5 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 flex items-center gap-1.5 shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit for Validation</span>
                  </button>
                )}

                {/* Reject / Return for Correction button (Org Admin & Auditor) */}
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
