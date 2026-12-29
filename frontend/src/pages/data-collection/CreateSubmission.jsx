import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  UploadCloud,
  Plus,
  AlertTriangle,
  FileText,
  X,
  Trash2,
  Check,
  Send,
  Paperclip,
  Loader2,
  Sparkles,
  Info
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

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
  pendingFiles: [],
  bulkMeta: null,
  reviewed: false
});

const isBlankManualItem = (it) =>
  !it.bulkMeta &&
  !it.metricId &&
  it.value === '' &&
  !it.description &&
  (!it.evidenceFiles || it.evidenceFiles.length === 0) &&
  (!it.pendingFiles || it.pendingFiles.length === 0);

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

  // Unified KPI items list (holds BOTH manual entries & bulk-uploaded mapped documents)
  const [formItems, setFormItems] = useState([createEmptyItem()]);

  // Active background OCR batches: [{ stagingId, periodId, files: [processingFileObj, ...] }]
  const [processingBatches, setProcessingBatches] = useState([]);

  // Latest bulk upload summary pill metadata (optional header info)
  const [lastBulkSummary, setLastBulkSummary] = useState(null);

  const [formErrors, setFormErrors] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [useLlm, setUseLlm] = useState(() => localStorage.getItem('esg_bulk_use_llm') === 'true');
  const [llmStatus, setLlmStatus] = useState({ configured: false, provider: null, model: null });

  // Floating non-clipping tooltip state for Match `ⓘ` hover icon
  const [matchTooltip, setMatchTooltip] = useState(null);

  const bulkUploadInputRef = useRef(null);
  const rowFileInputRefs = useRef({});
  const metricsRef = useRef([]);

  useEffect(() => {
    metricsRef.current = metrics;
  }, [metrics]);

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
        metricsRef.current = loadedMetrics;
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
                  pendingFiles: [],
                  bulkMeta: null,
                  reviewed: false
                }))
              );
            }
          }
        } else if (defaultPeriodId) {
          setFormHeader(prev => ({ ...prev, reportingPeriodId: defaultPeriodId }));
        }
      } catch {
        toast.error('Failed to initialize submission form');
      } finally {
        setLoadingInitial(false);
      }
    };

    loadData();
  }, [editingSubmissionId, canSubmit, navigate]);

  // Convert a ready bulk-analyzed file into 1 or more unified Metric Line Item objects
  const convertBulkFileToFormItems = (fileObj, stagingId, periodId, { justCompleted = false } = {}) => {
    const currentMetrics = metricsRef.current;
    const rawMappings =
      fileObj.mappings && fileObj.mappings.length > 0
        ? fileObj.mappings
        : [
            {
              metricId: '',
              metricName: '',
              standardCode: '',
              unit: '',
              suggestedValue: '',
              mappingMethod: 'unmapped',
              matchConfidence: 'unmapped',
              matchReason: 'Unmapped — select the target KPI from the Metric dropdown',
              segmentLabel: fileObj.usedOcr ? 'OCR Document' : 'Document'
            }
          ];

    return rawMappings.map((m) => {
      const fullMetric = currentMetrics.find(x => String(x._id) === String(m.metricId));
      const hasVal = m.suggestedValue !== null && m.suggestedValue !== undefined && m.suggestedValue !== '';
      return {
        rowId: nextRowId(),
        metricId: m.metricId || '',
        categoryId:
          m.categoryId ||
          fullMetric?.categoryId?._id ||
          fullMetric?.categoryId ||
          '',
        value: hasVal ? String(m.suggestedValue) : '',
        valueSuggested: hasVal,
        unit: m.unit || fullMetric?.unit || '',
        description: '',
        evidenceFiles: [fileObj.originalName],
        pendingFiles: [],
        reviewed: false,
        bulkMeta: {
          stagingId,
          periodId,
          tempFileId: fileObj.tempFileId,
          originalName: fileObj.originalName,
          fileSize: fileObj.fileSize,
          pipeline: fileObj.pipeline,
          usedOcr: Boolean(fileObj.usedOcr),
          mappingMethod: m.mappingMethod || 'auto_content',
          matchConfidence: m.matchConfidence || (m.metricId ? 'high' : 'unmapped'),
          matchReason: m.matchReason || 'Matched automatically from document content',
          segmentLabel: m.segmentLabel || '',
          userModified: !m.metricId,
          rememberCorrection: false,
          justCompleted
        }
      };
    });
  };

  // Poll background OCR status for any processing batches; append newly completed OCR cards at bottom of completed items
  useEffect(() => {
    if (processingBatches.length === 0) return;

    const timer = setInterval(async () => {
      for (const batch of processingBatches) {
        try {
          const res = await api.get(`/evidence/bulk-status/${batch.stagingId}`);
          if (!res.data.success) continue;

          const live = res.data.data;
          const liveMap = new Map((live.files || []).map(f => [f.tempFileId, f]));

          const newlyReadyFiles = [];
          const stillProcessing = [];

          for (const pf of batch.files) {
            const updated = liveMap.get(pf.tempFileId);
            if (!updated || updated.status === 'processing') {
              stillProcessing.push(pf);
            } else {
              newlyReadyFiles.push(updated);
            }
          }

          if (newlyReadyFiles.length > 0 || live.allDone) {
            if (newlyReadyFiles.length > 0) {
              const newFormCards = newlyReadyFiles.flatMap(f =>
                convertBulkFileToFormItems(f, batch.stagingId, batch.periodId, { justCompleted: true })
              );
              setFormItems(prev => {
                // Replace single untouched blank item if it's the only card, otherwise append cleanly at bottom of completed cards
                if (prev.length === 1 && isBlankManualItem(prev[0])) {
                  return newFormCards;
                }
                return [...prev, ...newFormCards];
              });
            }

            if (live.pipelineSummary || live.llmUsed) {
              setLastBulkSummary(prev =>
                prev && prev.stagingId === batch.stagingId
                  ? {
                      ...prev,
                      llmUsed: live.llmUsed || prev.llmUsed,
                      pipelineSummary: live.pipelineSummary || prev.pipelineSummary
                    }
                  : prev
              );
            }

            setProcessingBatches(prev =>
              prev
                .map(b =>
                  b.stagingId === batch.stagingId
                    ? { ...b, files: live.allDone ? [] : stillProcessing }
                    : b
                )
                .filter(b => b.files.length > 0)
            );
          }
        } catch {
          // ignore transient poll error
        }
      }
    }, 600);

    return () => clearInterval(timer);
  }, [processingBatches]);

  // Bulk Upload Handler -> Directly populates unified Measured ESG Metrics Line Items cards!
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
        const readyFiles = (data.files || []).filter(f => f.status !== 'processing');
        const pendingOcrFiles = (data.files || []).filter(f => f.status === 'processing');

        setLastBulkSummary({
          stagingId: data.stagingId,
          totalFiles: (data.files || []).length,
          llmUsed: data.llmUsed,
          llmProvider: data.llmProvider,
          candidateKpisCount: data.candidateKpisCount,
          pipelineSummary: data.pipelineSummary
        });

        if (readyFiles.length > 0) {
          const newCards = readyFiles.flatMap(f =>
            convertBulkFileToFormItems(f, data.stagingId, data.periodId || effectivePeriodId, {
              justCompleted: false
            })
          );

          setFormItems(prev => {
            if (prev.length === 1 && isBlankManualItem(prev[0])) {
              return newCards;
            }
            return [...prev, ...newCards];
          });
        }

        if (pendingOcrFiles.length > 0) {
          setProcessingBatches(prev => [
            ...prev,
            {
              stagingId: data.stagingId,
              periodId: data.periodId || effectivePeriodId,
              files: pendingOcrFiles
            }
          ]);
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk document analysis failed');
    } finally {
      setBulkUploading(false);
      if (bulkUploadInputRef.current) bulkUploadInputRef.current.value = '';
    }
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

  const handleMetricSelect = (rowId, metricId) => {
    const selected = metrics.find(m => m._id === metricId);
    setFormItems(prev =>
      prev.map(it => {
        if (it.rowId !== rowId) return it;
        return {
          ...it,
          metricId,
          unit: selected ? selected.unit : '',
          categoryId: selected ? (selected.categoryId?._id || selected.categoryId || '') : '',
          bulkMeta: it.bulkMeta
            ? {
                ...it.bulkMeta,
                userModified: true,
                justCompleted: false,
                matchConfidence: metricId ? 'high' : 'unmapped'
              }
            : null
        };
      })
    );
  };

  const handleItemChange = (rowId, field, value) => {
    setFormItems(prev =>
      prev.map(it => {
        if (it.rowId !== rowId) return it;
        const next = { ...it, [field]: value };
        if (it.bulkMeta && it.bulkMeta.justCompleted) {
          next.bulkMeta = { ...it.bulkMeta, justCompleted: false };
        }
        return next;
      })
    );
  };

  const toggleItemReviewed = (rowId) => {
    setFormItems(prev =>
      prev.map(it =>
        it.rowId === rowId
          ? {
              ...it,
              reviewed: !it.reviewed,
              bulkMeta: it.bulkMeta ? { ...it.bulkMeta, justCompleted: false } : null
            }
          : it
      )
    );
  };

  const toggleRememberCorrection = (rowId) => {
    setFormItems(prev =>
      prev.map(it =>
        it.rowId === rowId && it.bulkMeta
          ? {
              ...it,
              bulkMeta: {
                ...it.bulkMeta,
                rememberCorrection: !it.bulkMeta.rememberCorrection,
                justCompleted: false
              }
            }
          : it
      )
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
        const isBulkOriginal = it.bulkMeta && it.bulkMeta.originalName === fileName;
        return {
          ...it,
          evidenceFiles: (it.evidenceFiles || []).filter(n => n !== fileName),
          pendingFiles: (it.pendingFiles || []).filter(f => f.name !== fileName),
          bulkMeta: isBulkOriginal ? null : it.bulkMeta
        };
      })
    );
  };

  const totalProcessingOcrCount = processingBatches.reduce((sum, b) => sum + b.files.length, 0);

  // Unified Submit / Save Draft handler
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

    if (totalProcessingOcrCount > 0) {
      setFormErrors(`Background OCR is still finishing on ${totalProcessingOcrCount} file(s). Please wait a moment.`);
      return;
    }

    // Filter out untouched blank manual cards if there are other cards
    const activeItems = formItems.filter(it => !isBlankManualItem(it));

    if (!isSavingAsDraft) {
      if (activeItems.length === 0) {
        setFormErrors('Please add at least one metric line item or bulk-upload evidence documents before submitting.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      for (let i = 0; i < formItems.length; i++) {
        const it = formItems[i];
        if (isBlankManualItem(it) && activeItems.length > 0) continue;
        if (!it.metricId) {
          setFormErrors(
            `Metric Line #${i + 1}${it.bulkMeta ? ` (${it.bulkMeta.originalName})` : ''} is missing a selected Metric.`
          );
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        if (it.value === '' || isNaN(Number(it.value))) {
          setFormErrors(
            `Metric Line #${i + 1}${it.bulkMeta ? ` (${it.bulkMeta.originalName})` : ''} has an invalid or missing numeric Actual Value.`
          );
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }
    }

    try {
      setSubmitting(true);

      // 1. Confirm & upload any staged bulk-uploaded files to MongoDB GridFS (grouped by stagingId -> tempFileId)
      const byStaging = new Map();
      for (const it of activeItems) {
        if (it.bulkMeta && it.metricId && it.bulkMeta.stagingId) {
          const { stagingId, periodId, tempFileId } = it.bulkMeta;
          if (!byStaging.has(stagingId)) {
            byStaging.set(stagingId, { periodId: periodId || effectivePeriodId, byFile: new Map() });
          }
          const stGroup = byStaging.get(stagingId);
          if (!stGroup.byFile.has(tempFileId)) {
            stGroup.byFile.set(tempFileId, []);
          }
          stGroup.byFile.get(tempFileId).push({
            metricId: it.metricId,
            suggestedValue: it.value,
            mappingMethod: it.bulkMeta.mappingMethod,
            matchConfidence: it.bulkMeta.matchConfidence,
            matchReason: it.bulkMeta.matchReason,
            userModified: Boolean(it.bulkMeta.userModified),
            rememberCorrection: Boolean(it.bulkMeta.rememberCorrection)
          });
        }
      }

      if (byStaging.size > 0) {
        await Promise.all(
          Array.from(byStaging.entries()).map(([stagingId, group]) => {
            const confirmations = Array.from(group.byFile.entries()).map(([tempFileId, mappings]) => ({
              tempFileId,
              mappings
            }));
            return api.post('/evidence/bulk-confirm', {
              stagingId,
              periodId: group.periodId,
              confirmations
            });
          })
        );
      }

      // 2. Upload any manually attached row documents to MongoDB GridFS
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

      // 3. Submit ESG Data Batch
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

  const showMatchInfoTooltip = (e, bulkMeta) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMatchTooltip({
      reason: bulkMeta.matchReason || 'Matched automatically',
      segment: bulkMeta.segmentLabel || '',
      fileName: bulkMeta.originalName || '',
      x: rect.left + rect.width / 2,
      y: rect.top
    });
  };

  const renderPipelinePill = (pipeline, usedOcr) =>
    pipeline === 'excel_rows' ? (
      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 leading-none">
        Excel
      </span>
    ) : pipeline === 'scanned_ocr' || usedOcr ? (
      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-sky-100 text-sky-800 border border-sky-200 leading-none">
        OCR
      </span>
    ) : (
      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-800 border border-blue-200 leading-none">
        PDF/Text
      </span>
    );

  if (loadingInitial) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
        <span>Loading submission workspace...</span>
      </div>
    );
  }

  const nonBlankItemsCount = formItems.filter(it => !isBlankManualItem(it)).length;
  const checkedItemsCount = formItems.filter(it => !isBlankManualItem(it) && it.reviewed).length;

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
                ? 'Modify batch details, bulk-upload evidence documents, or add manual metric items below.'
                : 'Bulk-upload evidence documents to auto-populate metric cards or click Add Metric Item to enter KPIs manually.'}
            </p>
          </div>
        </div>
      </div>

      {/* Single Unified Create Submission Card */}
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

          {/* Unified Measured ESG Metrics Line Items Section (Manual + Bulk Upload Combined) */}
          <div className="mt-2 pt-4 border-t border-[var(--border)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-bold text-[var(--text-main)]">Measured ESG Metrics Line Items</h4>
                {lastBulkSummary && (
                  <>
                    {lastBulkSummary.llmUsed ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200 inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> AI ({lastBulkSummary.llmProvider})
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Local Parser ({lastBulkSummary.candidateKpisCount} KPIs)
                      </span>
                    )}
                    {lastBulkSummary.pipelineSummary?.timingsMs?.total !== undefined && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[var(--surface-container)] text-[var(--text-muted)] border border-[var(--border)]">
                        {lastBulkSummary.pipelineSummary.timingsMs.total >= 1000
                          ? `${(lastBulkSummary.pipelineSummary.timingsMs.total / 1000).toFixed(2)}s`
                          : `${lastBulkSummary.pipelineSummary.timingsMs.total}ms`}
                      </span>
                    )}
                  </>
                )}
              </div>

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
                  title="Upload multiple documents (PDF, Excel, Word, Images/OCR) to auto-populate metric cards below"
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

            {/* 1. Completed / Ready Metric Cards Always on Top (Both Bulk-Mapped & Manual Cards) */}
            <div className="flex flex-col gap-3">
              {formItems.map((item, idx) => {
                const bm = item.bulkMeta;
                const isBlank = isBlankManualItem(item);

                return (
                  <div
                    key={item.rowId}
                    className={`p-3 rounded-xl border flex flex-col gap-2 transition-colors ${
                      item.reviewed
                        ? 'border-[var(--border)] bg-[var(--surface-container)]/50 opacity-80 hover:opacity-100'
                        : bm?.justCompleted
                          ? 'border-emerald-300 bg-emerald-50/40'
                          : 'border-[var(--border)] bg-[var(--surface-container)]'
                    }`}
                  >
                    {/* Card Top Bar: Checkbox + Line # + Source/Match Tag + Hover `ⓘ` + Remember + Delete */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {!isBlank && (
                          <input
                            type="checkbox"
                            checked={Boolean(item.reviewed)}
                            onChange={() => toggleItemReviewed(item.rowId)}
                            title={item.reviewed ? 'Marked as checked' : 'Mark item as checked'}
                            className="w-3.5 h-3.5 rounded border-[var(--border)] text-[var(--primary)] focus:ring-[var(--primary)] cursor-pointer"
                          />
                        )}
                        <span
                          className={`font-semibold ${
                            item.reviewed ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          Metric Line #{idx + 1}
                        </span>

                        {bm ? (
                          <>
                            {renderPipelinePill(bm.pipeline, bm.usedOcr)}

                            {bm.justCompleted && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-600 text-white uppercase leading-none">
                                New
                              </span>
                            )}

                            {/* Clean Match Tag + Hover Info Icon ONLY */}
                            <div className="inline-flex items-center gap-1">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border leading-none ${
                                  bm.mappingMethod === 'auto_llm' && !bm.userModified
                                    ? 'bg-purple-100 text-purple-800 border-purple-200'
                                    : bm.mappingMethod === 'auto_learned' && !bm.userModified
                                      ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                                      : bm.matchConfidence === 'high'
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                        : bm.matchConfidence === 'medium'
                                          ? 'bg-sky-100 text-sky-800 border-sky-200'
                                          : 'bg-amber-100 text-amber-800 border-amber-200'
                                }`}
                              >
                                {bm.userModified
                                  ? item.metricId
                                    ? 'Manual'
                                    : 'Unmapped'
                                  : bm.mappingMethod === 'auto_llm'
                                    ? 'AI'
                                    : bm.mappingMethod === 'auto_learned'
                                      ? 'Learned'
                                      : bm.matchConfidence}
                              </span>

                              {(bm.matchReason || bm.segmentLabel) && (
                                <button
                                  type="button"
                                  onMouseEnter={(e) => showMatchInfoTooltip(e, bm)}
                                  onMouseLeave={() => setMatchTooltip(null)}
                                  onFocus={(e) => showMatchInfoTooltip(e, bm)}
                                  onBlur={() => setMatchTooltip(null)}
                                  className="text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors p-0.5 rounded cursor-help"
                                  aria-label="View mapping reason"
                                >
                                  <Info className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </>
                        ) : (
                          !isBlank && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border)] leading-none">
                              Manual Entry
                            </span>
                          )
                        )}
                      </div>

                      {/* Right Actions: Remember Correction Toggle + Remove Line Item */}
                      <div className="flex items-center gap-1.5">
                        {bm && item.metricId && bm.mappingMethod !== 'auto_learned' && (
                          <button
                            type="button"
                            onClick={() => toggleRememberCorrection(item.rowId)}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 transition-colors ${
                              bm.rememberCorrection
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-[var(--surface)] text-[var(--text-main)] border-[var(--border)] hover:border-indigo-400 hover:text-indigo-700'
                            }`}
                            title="Remember this KPI mapping for future uploads"
                          >
                            {bm.rememberCorrection ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Remembered</span>
                              </>
                            ) : (
                              <span>Remember</span>
                            )}
                          </button>
                        )}

                        {(formItems.length > 1 || !isBlank) && (
                          <button
                            type="button"
                            onClick={() => removeFormRow(item.rowId)}
                            className="text-red-600 hover:text-red-700 p-0.5 rounded hover:bg-red-50 transition-colors"
                            title="Remove metric line item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Card Fields Grid (Identical consistent layout for manual & bulk-uploaded items) */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      {/* Metric Selector */}
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-[var(--text-muted)] font-medium mb-0.5">
                          Metric *
                        </label>
                        <select
                          value={item.metricId}
                          onChange={(e) => handleMetricSelect(item.rowId, e.target.value)}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-xs border ${
                            bm && !item.metricId
                              ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold'
                              : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-main)]'
                          }`}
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

                      {/* Attach Evidence (Shows bulk-uploaded file pill + lets user attach more) */}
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
                            <div className="flex flex-wrap gap-1">
                              {item.evidenceFiles.map((fname, fi) => (
                                <span
                                  key={fi}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-medium max-w-full"
                                  title={fname}
                                >
                                  <FileText className="w-3 h-3 shrink-0" />
                                  <span className="truncate max-w-[180px]">{fname}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveRowFile(item.rowId, fname)}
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
                );
              })}

              {/* 2. Background Loading OCR Cards Always Grouped at Bottom */}
              {totalProcessingOcrCount > 0 && (
                <div className="mt-1 rounded-xl border border-sky-200 bg-sky-50/40 overflow-hidden">
                  <div className="px-3 py-2 bg-sky-100/70 border-b border-sky-200 flex items-center gap-2 text-[11px] font-semibold text-sky-900">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" />
                    <span>
                      Processing OCR in background ({totalProcessingOcrCount} remaining) — completed cards move above automatically
                    </span>
                  </div>
                  <div className="divide-y divide-sky-200/70">
                    {processingBatches.flatMap(batch =>
                      batch.files.map(pf => (
                        <div
                          key={`${batch.stagingId}_${pf.tempFileId}`}
                          className="px-3 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" />
                            <FileText className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                            <span className="font-semibold text-[var(--text-main)] truncate" title={pf.originalName}>
                              {pf.originalName}
                            </span>
                            {renderPipelinePill(pf.pipeline, pf.usedOcr)}
                          </div>
                          <span className="text-[11px] text-sky-700 whitespace-nowrap">
                            Extracting text & matching KPI...
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Unified Form Footer */}
          <div className="mt-3 pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span>
                <strong className="text-[var(--text-main)]">{nonBlankItemsCount}</strong> metric item{nonBlankItemsCount === 1 ? '' : 's'}
              </span>
              {nonBlankItemsCount > 0 && (
                <>
                  <span>•</span>
                  <span>
                    <strong className="text-[var(--text-main)]">{checkedItemsCount}</strong>/{nonBlankItemsCount} checked
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/submissions')}
                className="px-4 py-2 rounded-lg border border-[var(--border)] text-xs font-semibold hover:bg-[var(--surface-container)] text-[var(--text-muted)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || totalProcessingOcrCount > 0}
                onClick={(e) => handleCreateSubmission(e, true)}
                className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-container)] text-[var(--text-main)] text-xs font-semibold hover:bg-[var(--surface-high)] hover:border-[var(--text-muted)] transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>{submitting ? 'Saving...' : editingSubmissionId ? 'Update Draft' : 'Save Draft'}</span>
              </button>
              <button
                type="submit"
                disabled={submitting || totalProcessingOcrCount > 0}
                className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {submitting || totalProcessingOcrCount > 0 ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>
                  {submitting
                    ? 'Uploading & Submitting...'
                    : totalProcessingOcrCount > 0
                      ? `Finishing OCR (${totalProcessingOcrCount} left)...`
                      : 'Submit for Validation'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Fixed Hover Tooltip for Match `ⓘ` Icon (never clipped by overflow) */}
      {matchTooltip && (
        <div
          style={{
            left: `${Math.min(Math.max(matchTooltip.x, 160), window.innerWidth - 160)}px`,
            top: `${Math.max(matchTooltip.y - 8, 12)}px`
          }}
          className="fixed z-[100] -translate-x-1/2 -translate-y-full pointer-events-none max-w-xs px-3 py-2 rounded-lg bg-slate-900 text-white text-[11px] leading-snug shadow-xl border border-slate-700"
        >
          {matchTooltip.fileName && (
            <div className="font-semibold text-emerald-300 truncate mb-0.5">
              {matchTooltip.fileName}
              {matchTooltip.segment ? ` · ${matchTooltip.segment}` : ''}
            </div>
          )}
          <div>{matchTooltip.reason}</div>
        </div>
      )}
    </div>
  );
};

export default CreateSubmission;
