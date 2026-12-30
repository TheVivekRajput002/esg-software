import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  UploadCloud,
  CheckCircle,
  FileText,
  X,
  Check,
  Loader2,
  Sparkles,
  Info,
  ArrowRight,
  CheckCheck
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const BulkUpload = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { role } = useAuth();
  const { toast } = useToast();

  const canSubmit = role === 'platform_admin' || role === 'org_admin' || role === 'esg_manager' || role === 'consultant';

  // Destination after confirming bulk upload (defaults to /submissions/new)
  const returnTo = location.state?.returnTo || '/submissions/new';
  const preservedFormHeader = location.state?.preservedFormHeader || null;
  const preservedFormItems = location.state?.preservedFormItems || null;

  const [metrics, setMetrics] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [loadingInitial, setLoadingInitial] = useState(true);

  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkConfirming, setBulkConfirming] = useState(false);
  const [bulkPreview, setBulkPreview] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const [useLlm, setUseLlm] = useState(() => localStorage.getItem('esg_bulk_use_llm') === 'true');
  const [llmStatus, setLlmStatus] = useState({ configured: false, provider: null, model: null });

  // Floating non-clipping tooltip for Match `ⓘ` hover icon
  const [matchTooltip, setMatchTooltip] = useState(null);

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!canSubmit) {
      navigate('/submissions', { replace: true });
      return;
    }

    const loadMetadata = async () => {
      try {
        setLoadingInitial(true);
        const [metRes, perRes, llmRes] = await Promise.all([
          api.get('/esg/metrics'),
          api.get('/reporting-periods'),
          api.get('/evidence/llm-status').catch(() => ({ data: { success: false } }))
        ]);

        if (metRes.data.success) setMetrics(metRes.data.data);
        if (perRes.data.success) setPeriods(perRes.data.data);
        if (llmRes?.data?.success) setLlmStatus(llmRes.data.data);
      } catch {
        toast.error('Failed to load KPI metadata');
      } finally {
        setLoadingInitial(false);
      }
    };

    loadMetadata();
  }, [canSubmit, navigate]);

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
              rememberCorrection: false,
              decision: 'pending' // 'pending' | 'approved' | 'rejected'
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
                segmentLabel: f.usedOcr ? 'OCR Document' : 'Document',
                userModified: true,
                rememberCorrection: false,
                decision: 'pending'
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

  // Phase 1: Analyze uploaded files
  const handleFilesSelected = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const effectivePeriodId =
      preservedFormHeader?.reportingPeriodId ||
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
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      handleFilesSelected(e.dataTransfer.files);
    }
  };

  const setRowDecision = (tempFileId, rowKey, nextDecision) => {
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
              // Toggle back to pending if clicking the already-active decision
              const decision = m.decision === nextDecision ? 'pending' : nextDecision;
              return { ...m, decision };
            })
          };
        })
      };
    });
  };

  const approveAllReadyRows = () => {
    setBulkPreview(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        files: prev.files.map(f =>
          f.status === 'processing'
            ? f
            : {
                ...f,
                justCompleted: false,
                mappings: f.mappings.map(m =>
                  m.metricId && m.decision !== 'rejected' ? { ...m, decision: 'approved' } : m
                )
              }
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
                if (next.decision === 'rejected') next.decision = 'pending';
              }
              return next;
            })
          };
        })
      };
    });
  };

  // Phase 2: Confirm mappings -> Save to MongoDB GridFS + Learn rules -> Redirect to Create Submission page with mapped line items
  const handleConfirmAndRedirect = async () => {
    if (!bulkPreview) return;
    if (bulkPreview.allDone === false) {
      toast.warning('Please wait for background OCR files to finish processing.');
      return;
    }

    const confirmations = bulkPreview.files
      .map(f => ({
        tempFileId: f.tempFileId,
        mappings: f.mappings
          .filter(m => m.metricId && m.decision !== 'rejected')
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
      toast.warning('No approved or active mapped documents to continue. Approve or assign at least one KPI.');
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
        const confirmedRows = res.data.data?.confirmedRows || [];

        navigate(returnTo, {
          state: {
            confirmedRows,
            preservedFormHeader,
            preservedFormItems
          }
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to confirm bulk uploaded documents');
    } finally {
      setBulkConfirming(false);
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

  if (loadingInitial) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
        <span>Loading bulk upload workspace...</span>
      </div>
    );
  }

  const readyFiles = bulkPreview
    ? bulkPreview.files
        .filter(f => f.status !== 'processing')
        .sort((a, b) => (a.completedSeq ?? 0) - (b.completedSeq ?? 0))
    : [];
  const processingFiles = bulkPreview
    ? bulkPreview.files.filter(f => f.status === 'processing')
    : [];
  const allReadyMappings = readyFiles.flatMap(f => f.mappings || []);
  const approvedCount = allReadyMappings.filter(m => m.decision === 'approved').length;
  const rejectedCount = allReadyMappings.filter(m => m.decision === 'rejected').length;

  return (
    <div className="flex flex-col gap-6 pb-8">
      {/* Top Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() =>
              navigate(
                location.state?.returnTo || '/submissions',
                preservedFormHeader || preservedFormItems
                  ? { state: { preservedFormHeader, preservedFormItems } }
                  : undefined
              )
            }
            className="mt-0.5 p-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-container)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
            title="Go Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
              Bulk Upload & KPI Auto-Mapping
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Upload utility bills, spreadsheets, PDFs, or scanned receipts to auto-extract values and populate a submission batch.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* AI / LLM Mapping Toggle */}
          <button
            type="button"
            onClick={toggleLlmMode}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              useLlm
                ? 'border-purple-300 bg-purple-50 text-purple-800'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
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
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />

          <button
            type="button"
            disabled={bulkUploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            {bulkUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UploadCloud className="w-3.5 h-3.5" />
            )}
            <span>
              {bulkUploading
                ? 'Analyzing Documents...'
                : bulkPreview
                  ? 'Upload New Batch'
                  : 'Select Documents'}
            </span>
          </button>
        </div>
      </div>

      {/* Empty State: Drag & Drop Upload Zone */}
      {!bulkPreview ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !bulkUploading && fileInputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-12 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
            isDragging
              ? 'border-[var(--primary)] bg-[var(--primary)]/5'
              : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]/60 hover:bg-[var(--surface-container)]/40'
          }`}
        >
          <div className="w-12 h-12 rounded-2xl bg-[var(--primary)]/10 border border-[var(--primary)]/20 flex items-center justify-center text-[var(--primary)] mb-3">
            {bulkUploading ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : (
              <UploadCloud className="w-6 h-6" />
            )}
          </div>
          <h3 className="text-sm font-bold text-[var(--text-main)]">
            {bulkUploading
              ? 'Extracting text & matching adopted ESG KPIs...'
              : 'Drop corporate evidence files here, or click to browse'}
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md">
            Supports Digital PDFs, Scanned PDFs & Images (parallel OCR), Excel / CSV ledgers, and Word (.docx) disclosures.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4 text-[10px] font-semibold">
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
              Excel / CSV Row Parser
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200">
              Digital PDF / DOCX
            </span>
            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200">
              Scanned OCR Worker Pool
            </span>
          </div>
        </div>
      ) : (
        /* Review & Confirm Slim Enterprise Table */
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl shadow-xs overflow-hidden flex flex-col">
          {/* Table Header Info Bar */}
          <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-container)] flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-[var(--text-main)]">
                  Review Document Mappings ({bulkPreview.files.length} file{bulkPreview.files.length > 1 ? 's' : ''})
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
                Completed files appear on top and loading OCR files stay at the bottom. Once verified, click <strong>Confirm & Continue to Submission</strong> to open the submission form with these KPIs pre-mapped.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {readyFiles.length > 0 && (
                <button
                  type="button"
                  onClick={approveAllReadyRows}
                  className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 inline-flex items-center gap-1 transition-colors"
                  title="Approve all mapped non-rejected rows"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Approve All</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setBulkPreview(null)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-high)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          {/* Slim Business Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[var(--surface-container)] border-b border-[var(--border)] text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 font-semibold w-[25%]">Document</th>
                  <th className="py-2.5 px-3 font-semibold w-[27%]">Target KPI</th>
                  <th className="py-2.5 px-3 font-semibold w-[16%]">Value</th>
                  <th className="py-2.5 px-3 font-semibold w-[11%]">Match</th>
                  <th className="py-2.5 px-3 font-semibold text-right w-[21%]">Approve / Reject</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {/* 1. Completed / Ready Files Always on Top */}
                {readyFiles.map((fileObj) => {
                  const pipelinePill = renderPipelinePill(fileObj);
                  return fileObj.mappings.map((m, mIdx) => {
                    const isApproved = m.decision === 'approved';
                    const isRejected = m.decision === 'rejected';
                    return (
                    <tr
                      key={m.rowKey}
                      className={`transition-colors ${
                        isRejected
                          ? 'bg-red-50/40 opacity-65 hover:opacity-100'
                          : isApproved
                            ? 'bg-emerald-50/45 hover:bg-emerald-50/70'
                            : fileObj.justCompleted
                              ? 'bg-emerald-50/60 hover:bg-emerald-50'
                              : 'hover:bg-[var(--surface-container)]/60'
                      }`}
                    >
                      {/* Document Column */}
                      <td className="py-2 px-3 align-middle">
                        {mIdx === 0 ? (
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <FileText
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isRejected
                                    ? 'text-red-500'
                                    : isApproved
                                      ? 'text-emerald-600'
                                      : 'text-[var(--primary)]'
                                }`}
                              />
                              <span
                                className={`font-semibold truncate max-w-[200px] ${
                                  isRejected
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
                          <div className={`pl-5 text-[10px] text-[var(--text-muted)] flex items-center gap-1 ${isRejected ? 'line-through' : ''}`}>
                            <span>↳</span>
                            <span className="truncate max-w-[190px]" title={m.segmentLabel || fileObj.originalName}>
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

                      {/* Match Column: Compact Tag + Hover `ⓘ` Icon ONLY */}
                      <td className="py-2 px-3 align-middle whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border leading-none ${
                              m.mappingMethod === 'auto_llm' && !m.userModified
                                ? 'bg-purple-100 text-purple-800 border-purple-200'
                                : m.mappingMethod === 'auto_learned' && !m.userModified
                                  ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                                  : m.matchConfidence === 'high'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                    : m.matchConfidence === 'medium'
                                      ? 'bg-sky-100 text-sky-800 border-sky-200'
                                      : 'bg-amber-100 text-amber-800 border-amber-200'
                            }`}
                          >
                            {m.userModified
                              ? m.metricId
                                ? 'Manual'
                                : 'Unmapped'
                              : m.mappingMethod === 'auto_llm'
                                ? 'AI'
                                : m.mappingMethod === 'auto_learned'
                                  ? 'Learned'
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

                      {/* Actions: Remember + Approve / Reject */}
                      <td className="py-2 px-3 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {m.metricId && m.mappingMethod !== 'auto_learned' && !isRejected && (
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
                                  <span>Saved</span>
                                </>
                              ) : (
                                <span>Remember</span>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setRowDecision(fileObj.tempFileId, m.rowKey, 'approved')}
                            className={`px-2.5 py-1 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 transition-colors ${
                              isApproved
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                : 'bg-[var(--surface)] text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:border-emerald-400'
                            }`}
                            title={isApproved ? 'Approved (click to reset)' : 'Approve mapping'}
                          >
                            <Check className="w-3 h-3" />
                            <span>{isApproved ? 'Approved' : 'Approve'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setRowDecision(fileObj.tempFileId, m.rowKey, 'rejected')}
                            className={`px-2.5 py-1 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 transition-colors ${
                              isRejected
                                ? 'bg-red-600 text-white border-red-600 shadow-xs'
                                : 'bg-[var(--surface)] text-red-700 border-red-200 hover:bg-red-50 hover:border-red-400'
                            }`}
                            title={isRejected ? 'Rejected — will be excluded (click to undo)' : 'Reject mapping'}
                          >
                            <X className="w-3 h-3" />
                            <span>{isRejected ? 'Rejected' : 'Reject'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                  });
                })}

                {/* 2. Loading / Background OCR Section Always Grouped at Bottom */}
                {processingFiles.length > 0 && (
                  <>
                    <tr className="bg-sky-50/80 border-t-2 border-sky-200">
                      <td colSpan={5} className="py-1.5 px-3 text-[11px] font-semibold text-sky-900">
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
                        <td className="py-2 px-3 align-middle">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500 shrink-0" />
                            <FileText className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            <span className="font-medium text-[var(--text-main)] truncate max-w-[200px]" title={fileObj.originalName}>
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

          {/* Footer Action Bar */}
          <div className="p-4 border-t border-[var(--border)] bg-[var(--surface-container)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
              <span>
                <strong className="text-[var(--text-main)]">{readyFiles.length}</strong>/{bulkPreview.files.length} ready
              </span>
              <span>•</span>
              <span className="text-emerald-700 font-semibold">
                {approvedCount} approved
              </span>
              {rejectedCount > 0 && (
                <>
                  <span>•</span>
                  <span className="text-red-700 font-semibold">
                    {rejectedCount} rejected
                  </span>
                </>
              )}
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline">
                Rejected rows are excluded when continuing to submission.
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  navigate(
                    location.state?.returnTo || '/submissions',
                    preservedFormHeader || preservedFormItems
                      ? { state: { preservedFormHeader, preservedFormItems } }
                      : undefined
                  )
                }
                className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--surface-high)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkConfirming || bulkPreview.allDone === false}
                onClick={handleConfirmAndRedirect}
                className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {bulkConfirming || bulkPreview.allDone === false ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle className="w-3.5 h-3.5" />
                )}
                <span>
                  {bulkConfirming
                    ? 'Saving & Redirecting...'
                    : bulkPreview.allDone === false
                      ? `Finishing OCR (${processingFiles.length} left)...`
                      : 'Confirm & Continue to Submission'}
                </span>
                {!bulkConfirming && bulkPreview.allDone !== false && (
                  <ArrowRight className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Hover Tooltip for Match `ⓘ` Icon */}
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

export default BulkUpload;
