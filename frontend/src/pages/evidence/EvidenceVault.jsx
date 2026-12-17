import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderCheck,
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Search,
  Trash2,
  Download,
  Sparkles,
  ArrowRight,
  Loader2,
  Link2,
  Plus,
  FileSpreadsheet
} from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';

const EvidenceVault = () => {
  const navigate = useNavigate();
  const { toast, confirm } = useToast();

  const [periods, setPeriods] = useState([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState('');
  const [kpis, setKpis] = useState([]);
  const [unmapped, setUnmapped] = useState([]);
  const [stats, setStats] = useState({
    totalKpis: 0,
    coveredKpis: 0,
    missingKpis: 0,
    totalDocuments: 0,
    unmappedCount: 0,
    readinessPercentage: 0
  });
  const [loading, setLoading] = useState(true);

  // Upload states
  const [isDragging, setIsDragging] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [uploadingMetricId, setUploadingMetricId] = useState(null);
  const [recentBulkResults, setRecentBulkResults] = useState([]);

  // Filters
  const [pillarFilter, setPillarFilter] = useState('all');
  const [coverageFilter, setCoverageFilter] = useState('all'); // 'all' | 'missing' | 'covered'
  const [search, setSearch] = useState('');

  const bulkInputRef = useRef(null);
  const singleInputRefs = useRef({});

  const fetchPeriods = async () => {
    try {
      const res = await api.get('/reporting-periods');
      if (res.data.success && res.data.data.length > 0) {
        setPeriods(res.data.data);
        const current = res.data.data.find(p => p.isCurrent) || res.data.data[0];
        setSelectedPeriodId(current._id);
      } else {
        setLoading(false);
      }
    } catch (err) {
      toast.error('Failed to load reporting periods');
      setLoading(false);
    }
  };

  const fetchEvidence = async (periodId) => {
    if (!periodId) return;
    try {
      setLoading(true);
      const res = await api.get(`/evidence?periodId=${periodId}`);
      if (res.data.success) {
        setKpis(res.data.data.kpis || []);
        setUnmapped(res.data.data.unmapped || []);
        setStats(res.data.data.stats || {});
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load evidence vault');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPeriods();
  }, []);

  useEffect(() => {
    if (selectedPeriodId) {
      fetchEvidence(selectedPeriodId);
    }
  }, [selectedPeriodId]);

  const handleBulkFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0 || !selectedPeriodId) return;

    try {
      setBulkUploading(true);
      const fd = new FormData();
      fd.append('periodId', selectedPeriodId);
      files.forEach(f => fd.append('files', f));

      const res = await api.post('/evidence/bulk-upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data.success) {
        toast.success(res.data.message);
        setRecentBulkResults(res.data.data?.results || []);
        await fetchEvidence(selectedPeriodId);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk evidence upload failed');
    } finally {
      setBulkUploading(false);
      if (bulkInputRef.current) bulkInputRef.current.value = '';
    }
  };

  const handleSingleKpiUpload = async (metricId, fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0 || !selectedPeriodId) return;

    try {
      setUploadingMetricId(metricId);
      const fd = new FormData();
      fd.append('periodId', selectedPeriodId);
      fd.append('metricId', metricId);
      files.forEach(f => fd.append('files', f));

      const res = await api.post('/evidence/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data.success) {
        toast.success(res.data.message);
        await fetchEvidence(selectedPeriodId);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload evidence');
    } finally {
      setUploadingMetricId(null);
      if (singleInputRefs.current[metricId]) {
        singleInputRefs.current[metricId].value = '';
      }
    }
  };

  const handleMapEvidence = async (evidenceId, metricId) => {
    if (!metricId) return;
    try {
      const res = await api.patch(`/evidence/${evidenceId}/map`, { metricId });
      if (res.data.success) {
        toast.success('Document mapped to KPI!');
        await fetchEvidence(selectedPeriodId);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to map document');
    }
  };

  const handleDownload = async (ev) => {
    try {
      const res = await api.get(`/evidence/${ev._id}/download`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', ev.originalName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Failed to download document');
    }
  };

  const handleDelete = async (ev) => {
    const ok = await confirm({
      title: 'Delete Evidence Document?',
      message: `Remove "${ev.originalName}" from the Evidence Vault? This will also unlink it from the reporting cycle.`,
      confirmText: 'Delete',
      type: 'danger'
    });
    if (!ok) return;

    try {
      const res = await api.delete(`/evidence/${ev._id}`);
      if (res.data.success) {
        toast.success(res.data.message);
        await fetchEvidence(selectedPeriodId);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete document');
    }
  };

  const filteredKpis = kpis.filter(k => {
    const catName = k.categoryId?.name || '';
    const matchesPillar = pillarFilter === 'all' || catName === pillarFilter;
    const matchesCoverage =
      coverageFilter === 'all' ||
      (coverageFilter === 'covered' && k.hasEvidence) ||
      (coverageFilter === 'missing' && !k.hasEvidence);
    const q = search.toLowerCase();
    const matchesSearch =
      k.name.toLowerCase().includes(q) ||
      (k.standardCode || '').toLowerCase().includes(q) ||
      k.evidences.some(e => e.originalName.toLowerCase().includes(q));
    return matchesPillar && matchesCoverage && matchesSearch;
  });

  const formatBytes = (bytes) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
              KPI Evidence & Document Vault
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              MongoDB GridFS Storage
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Upload supporting audit documents per KPI or bulk-upload files for automatic KPI mapping before generating official reports.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={selectedPeriodId}
            onChange={(e) => setSelectedPeriodId(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] rounded-lg text-[var(--text-main)]"
          >
            {periods.map(p => (
              <option key={p._id} value={p._id}>
                {p.periodName} {p.isCurrent ? '★ (Active)' : ''}
              </option>
            ))}
          </select>

          <button
            onClick={() => navigate('/reporting')}
            className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Proceed to Report</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Readiness KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Evidence Readiness</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[var(--text-main)]">{stats.readinessPercentage}%</span>
            <span className="text-xs text-[var(--text-muted)]">
              ({stats.coveredKpis}/{stats.totalKpis} KPIs)
            </span>
          </div>
          <div className="w-full h-1.5 bg-[var(--surface-container)] rounded-full mt-2 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all"
              style={{ width: `${stats.readinessPercentage}%` }}
            />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Documents Stored</div>
          <div className="text-2xl font-bold text-[var(--text-main)] mt-1">{stats.totalDocuments}</div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">Persisted in MongoDB GridFS</div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">KPIs Missing Evidence</div>
          <div className={`text-2xl font-bold mt-1 ${stats.missingKpis > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
            {stats.missingKpis}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">
            {stats.missingKpis === 0 ? 'All KPIs documented' : 'Recommended before report'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Needs Manual Mapping</div>
          <div className={`text-2xl font-bold mt-1 ${stats.unmappedCount > 0 ? 'text-amber-600' : 'text-[var(--text-main)]'}`}>
            {stats.unmappedCount}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">Unassigned bulk uploads</div>
        </div>
      </div>

      {/* Bulk Upload & Auto-Mapping Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleBulkFiles(e.dataTransfer.files);
        }}
        className={`rounded-2xl border-2 border-dashed p-6 transition-all bg-[var(--surface)] ${
          isDragging
            ? 'border-[var(--primary)] bg-[var(--primary)]/5'
            : 'border-[var(--border)] hover:border-[var(--primary)]/60'
        }`}
      >
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20 shrink-0">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-main)]">
                Bulk Upload & Automatic KPI Mapping
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1 max-w-2xl">
                Drag and drop multiple documents (PDF, Excel, CSV, Word, Images). Filenames containing GRI/SASB codes or KPI keywords (e.g., <code className="font-mono bg-[var(--surface-container)] px-1 rounded">GRI_305-1_fuel.pdf</code>, <code className="font-mono bg-[var(--surface-container)] px-1 rounded">utility_electricity_q3.xlsx</code>, <code className="font-mono bg-[var(--surface-container)] px-1 rounded">osha_injury_log.pdf</code>) are automatically matched to their KPI.
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <input
              ref={bulkInputRef}
              type="file"
              multiple
              accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.png,.jpg,.jpeg"
              className="hidden"
              onChange={(e) => handleBulkFiles(e.target.files)}
            />
            <button
              type="button"
              disabled={bulkUploading}
              onClick={() => bulkInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 flex items-center gap-2 shadow-sm disabled:opacity-50"
            >
              {bulkUploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UploadCloud className="w-4 h-4" />
              )}
              <span>{bulkUploading ? 'Uploading & Mapping...' : 'Select Bulk Files'}</span>
            </button>
          </div>
        </div>

        {/* Recent Bulk Auto-Mapping Results */}
        {recentBulkResults.length > 0 && (
          <div className="mt-4 pt-4 border-t border-[var(--border)]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Latest Bulk Auto-Mapping Summary
              </span>
              <button
                onClick={() => setRecentBulkResults([])}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-main)]"
              >
                Dismiss
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {recentBulkResults.map((r) => (
                <div
                  key={r.evidence._id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--surface-container)] border border-[var(--border)] text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                    <span className="font-medium truncate">{r.evidence.originalName}</span>
                  </div>
                  {r.mappedMetric ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                      → {r.mappedMetric.name} ({r.matchConfidence})
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                      Needs Manual Mapping
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Unmapped Queue */}
      {unmapped.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/40 p-4 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h3 className="text-xs font-bold text-amber-900">
              Unmapped Evidence Documents ({unmapped.length}) — Assign to a KPI
            </h3>
          </div>
          <div className="flex flex-col gap-2">
            {unmapped.map(ev => (
              <div
                key={ev._id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-main)] truncate">{ev.originalName}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{formatBytes(ev.fileSize)}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <select
                    defaultValue=""
                    onChange={(e) => handleMapEvidence(ev._id, e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-container)] text-xs"
                  >
                    <option value="" disabled>Select KPI to map...</option>
                    {kpis.map(k => (
                      <option key={k._id} value={k._id}>
                        {k.name} {k.standardCode ? `(${k.standardCode})` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => handleDownload(ev)}
                    className="p-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--primary)]"
                    title="Download"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(ev)}
                    className="p-1.5 rounded-lg border border-[var(--border)] hover:border-red-500 text-red-600"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar for Per-KPI Table */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {['all', 'Environmental', 'Social', 'Governance'].map(p => (
            <button
              key={p}
              onClick={() => setPillarFilter(p)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                pillarFilter === p
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-container)]'
              }`}
            >
              {p === 'all' ? 'All Pillars' : p}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <select
            value={coverageFilter}
            onChange={(e) => setCoverageFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)]"
          >
            <option value="all">All KPIs ({kpis.length})</option>
            <option value="covered">With Evidence ({stats.coveredKpis})</option>
            <option value="missing">Missing Evidence ({stats.missingKpis})</option>
          </select>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search KPI or filename..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)]"
            />
          </div>
        </div>
      </div>

      {/* Per-KPI Evidence Table */}
      <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--surface-container)] border-b border-[var(--border)] text-[var(--text-muted)]">
                <th className="py-3 px-4 font-semibold">KPI / Metric</th>
                <th className="py-3 px-4 font-semibold">Pillar</th>
                <th className="py-3 px-4 font-semibold">Supporting Documents</th>
                <th className="py-3 px-4 text-right font-semibold">Upload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-[var(--text-muted)]">
                    Loading KPI evidence vault...
                  </td>
                </tr>
              ) : filteredKpis.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-[var(--text-muted)]">
                    No KPIs match your current filters.
                  </td>
                </tr>
              ) : (
                filteredKpis.map(k => (
                  <tr key={k._id} className="hover:bg-[var(--surface-container)]/40 align-top">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        {k.hasEvidence ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                        )}
                        <span className="font-bold text-[var(--text-main)]">{k.name}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1 ml-6">
                        {k.standardCode && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[var(--surface-container)] border border-[var(--border)] text-[var(--text-muted)]">
                            {k.standardCode}
                          </span>
                        )}
                        <span className="text-[11px] text-[var(--text-muted)] font-mono">{k.unit}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-[var(--text-muted)] font-semibold whitespace-nowrap">
                      {k.categoryId?.name || 'ESG'}
                    </td>

                    <td className="py-3.5 px-4">
                      {k.evidences.length === 0 ? (
                        <span className="text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                          No evidence uploaded for this cycle
                        </span>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          {k.evidences.map(ev => (
                            <div
                              key={ev._id}
                              className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg bg-[var(--surface-container)] border border-[var(--border)]"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <FileText className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                                <span className="font-medium text-[var(--text-main)] truncate max-w-xs">
                                  {ev.originalName}
                                </span>
                                <span className="text-[10px] text-[var(--text-muted)] font-mono shrink-0">
                                  {formatBytes(ev.fileSize)}
                                </span>
                                {ev.mappingMethod !== 'manual' && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                                    Auto-mapped
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => handleDownload(ev)}
                                  className="p-1 rounded hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--primary)]"
                                  title="Download document"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDelete(ev)}
                                  className="p-1 rounded hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-red-600"
                                  title="Delete document"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <input
                        ref={(el) => {
                          singleInputRefs.current[k._id] = el;
                        }}
                        type="file"
                        multiple
                        accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.png,.jpg,.jpeg"
                        className="hidden"
                        onChange={(e) => handleSingleKpiUpload(k._id, e.target.files)}
                      />
                      <button
                        type="button"
                        disabled={uploadingMetricId === k._id}
                        onClick={() => singleInputRefs.current[k._id]?.click()}
                        className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        {uploadingMetricId === k._id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>{uploadingMetricId === k._id ? 'Uploading...' : 'Add File'}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default EvidenceVault;
