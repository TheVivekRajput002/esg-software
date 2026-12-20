import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Plus,
  Leaf,
  Users,
  ShieldCheck,
  CheckCircle,
  CheckCircle2,
  X,
  Search,
  Tag,
  BookOpen,
  Sparkles,
  Check,
  Loader2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const EsgManagement = () => {
  const { role } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('metrics'); // 'metrics' | 'standards'
  const [metrics, setMetrics] = useState([]);
  const [categories, setCategories] = useState([]);
  const [standards, setStandards] = useState([]);
  const [adoptedStandards, setAdoptedStandards] = useState([]);
  const [selectedStandardIds, setSelectedStandardIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [applyingStandards, setApplyingStandards] = useState(false);

  // Filters - Metrics Tab
  const [selectedCat, setSelectedCat] = useState('all');
  const [frameworkFilter, setFrameworkFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Filters - Standards Tab
  const [stdFrameworkFilter, setStdFrameworkFilter] = useState('all'); // 'all' | 'GRI' | 'SASB'
  const [stdSeriesFilter, setStdSeriesFilter] = useState('all'); // 'all' | 'Universal' | 'Sector' | 'Topic'
  const [stdSearch, setStdSearch] = useState('');
  const [expandedStandardIds, setExpandedStandardIds] = useState({});

  // Modal - Configure Metric
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    categoryId: '',
    unit: '',
    description: '',
    isKPI: false,
    calculationMethod: 'sum',
    preferredDirection: 'lower',
    standardFramework: '',
    standardCode: ''
  });

  const canConfigure = role === 'platform_admin' || role === 'org_admin';

  const fetchData = async () => {
    try {
      setLoading(true);
      const [mRes, cRes, sRes] = await Promise.all([
        api.get('/esg/metrics'),
        api.get('/esg/categories'),
        api.get('/esg/standards')
      ]);

      if (mRes.data.success) setMetrics(mRes.data.data);
      if (cRes.data.success) {
        setCategories(cRes.data.data);
        if (cRes.data.data.length > 0 && !formData.categoryId) {
          setFormData(prev => ({ ...prev, categoryId: cRes.data.data[0]._id }));
        }
      }
      if (sRes.data.success) {
        const { standards: stdList = [], adoptedStandards: adopted = [] } = sRes.data.data || {};
        setStandards(stdList);
        setAdoptedStandards(adopted);
        setSelectedStandardIds(adopted);
      }
    } catch (err) {
      console.error('Failed to load ESG metadata', err);
      toast.error('Failed to load ESG metrics and standards');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateMetric = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.categoryId || !formData.unit) {
      toast.warning('Metric Name, Category, and Unit are required');
      return;
    }

    try {
      const res = await api.post('/esg/metrics', formData);
      if (res.data.success) {
        toast.success(`Metric "${formData.name}" registered successfully!`);
        setIsModalOpen(false);
        setFormData({
          name: '',
          categoryId: categories[0]?._id || '',
          unit: '',
          description: '',
          isKPI: false,
          calculationMethod: 'sum',
          preferredDirection: 'lower',
          standardFramework: '',
          standardCode: ''
        });
        fetchData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create metric');
    }
  };

  const toggleStandardSelection = (stdId) => {
    if (!canConfigure) return;
    setSelectedStandardIds(prev =>
      prev.includes(stdId) ? prev.filter(id => id !== stdId) : [...prev, stdId]
    );
  };

  const toggleExpandStandard = (e, stdId) => {
    e.stopPropagation();
    setExpandedStandardIds(prev => ({ ...prev, [stdId]: !prev[stdId] }));
  };

  const handleSelectFrameworkBulk = (framework) => {
    if (!canConfigure) return;
    const idsForFramework = standards.filter(s => s.framework === framework).map(s => s.id);
    setSelectedStandardIds(prev => [...new Set([...prev, ...idsForFramework])]);
  };

  const handleClearStandards = () => {
    if (!canConfigure) return;
    setSelectedStandardIds([]);
  };

  const handleApplyStandards = async () => {
    if (!canConfigure) return;
    try {
      setApplyingStandards(true);
      const res = await api.post('/esg/standards/apply', {
        standardIds: selectedStandardIds
      });
      if (res.data.success) {
        toast.success(res.data.message || 'ESG standards applied and KPIs pre-added!');
        await fetchData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to apply ESG standards');
    } finally {
      setApplyingStandards(false);
    }
  };

  const filteredMetrics = metrics.filter(m => {
    const matchesCat =
      selectedCat === 'all' || m.categoryId?._id === selectedCat || m.categoryId === selectedCat;
    const matchesFramework =
      frameworkFilter === 'all' ||
      (frameworkFilter === 'Custom'
        ? !m.standardFramework || m.standardFramework === 'Custom'
        : m.standardFramework === frameworkFilter);
    const q = search.toLowerCase();
    const matchesSearch =
      m.name.toLowerCase().includes(q) ||
      (m.description || '').toLowerCase().includes(q) ||
      (m.standardCode || '').toLowerCase().includes(q);
    return matchesCat && matchesFramework && matchesSearch;
  });

  const filteredStandards = standards.filter(s => {
    const matchesFramework = stdFrameworkFilter === 'all' || s.framework === stdFrameworkFilter;
    const matchesSeries = stdSeriesFilter === 'all' || s.series === stdSeriesFilter;
    const q = stdSearch.toLowerCase();
    const matchesSearch =
      s.name.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q) ||
      (s.series || '').toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.kpis.some(k => k.name.toLowerCase().includes(q) || k.standardCode.toLowerCase().includes(q));
    return matchesFramework && matchesSeries && matchesSearch;
  });

  const selectedKpiCount = standards
    .filter(s => selectedStandardIds.includes(s.id))
    .reduce((acc, s) => acc + s.kpis.length, 0);

  const newKpisToAddCount = standards
    .filter(s => selectedStandardIds.includes(s.id))
    .reduce((acc, s) => acc + s.kpis.filter(k => !k.isInstalled).length, 0);

  const renderFrameworkBadge = (framework, code) => {
    if (!framework || framework === 'Custom') {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--surface-container)] text-[var(--text-muted)] border border-[var(--border)]">
          Custom
        </span>
      );
    }
    const isGri = framework === 'GRI';
    const isSasb = framework === 'SASB';
    const colorClass = isGri
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : isSasb
        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
        : 'bg-sky-50 text-sky-700 border-sky-200';
    return (
      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border font-mono ${colorClass}`}>
        {code || framework}
      </span>
    );
  };

  const renderPillarPill = (pillar) => {
    const p = pillar.toLowerCase();
    if (p.includes('env')) {
      return (
        <span key={pillar} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <Leaf className="w-2.5 h-2.5" />
          Environmental
        </span>
      );
    }
    if (p.includes('soc')) {
      return (
        <span key={pillar} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
          <Users className="w-2.5 h-2.5" />
          Social
        </span>
      );
    }
    return (
      <span key={pillar} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
        <ShieldCheck className="w-2.5 h-2.5" />
        Governance
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
            ESG Categories, Standards & Metrics
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Adopt GRI or SASB reporting standards to automatically pre-add KPIs, or configure custom disclosure metrics.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('standards')}
            className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'standards'
                ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-main)] hover:border-[var(--primary)]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>GRI / SASB Standards</span>
          </button>

          {canConfigure && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Configure Metric</span>
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--border)]">
        <button
          onClick={() => setActiveTab('metrics')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === 'metrics'
              ? 'border-[var(--primary)] text-[var(--primary)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Metrics & KPIs Directory</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--surface-container)] text-[var(--text-muted)] border border-[var(--border)]">
            {metrics.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('standards')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === 'standards'
              ? 'border-[var(--primary)] text-[var(--primary)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>ESG Standards (GRI & SASB)</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            {adoptedStandards.length} Active
          </span>
        </button>
      </div>

      {/* ================================================= */}
      {/* TAB 1: METRICS & KPIs DIRECTORY                   */}
      {/* ================================================= */}
      {activeTab === 'metrics' && (
        <>
          {/* Filter Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                onClick={() => setSelectedCat('all')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  selectedCat === 'all'
                    ? 'bg-[var(--primary)] text-white shadow-xs'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-container)]'
                }`}
              >
                All Pillars
              </button>
              {categories.map((c) => (
                <button
                  key={c._id}
                  onClick={() => setSelectedCat(c._id)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                    selectedCat === c._id
                      ? 'bg-[var(--primary)] text-white shadow-xs'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-container)]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <select
                value={frameworkFilter}
                onChange={(e) => setFrameworkFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
              >
                <option value="all">All Frameworks</option>
                <option value="GRI">GRI Standards</option>
                <option value="SASB">SASB Standards</option>
                <option value="TCFD">TCFD</option>
                <option value="Custom">Custom Metrics</option>
              </select>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search metric or code..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            </div>
          </div>

          {/* Metrics Table */}
          <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[var(--surface-container)] border-b border-[var(--border)] text-[var(--text-muted)]">
                    <th className="py-3 px-4 font-semibold">Metric Name</th>
                    <th className="py-3 px-4 font-semibold">Standard</th>
                    <th className="py-3 px-4 font-semibold">Pillar</th>
                    <th className="py-3 px-4 font-semibold">Unit</th>
                    <th className="py-3 px-4 font-semibold">Aggregation</th>
                    <th className="py-3 px-4 font-semibold">Direction</th>
                    <th className="py-3 px-4 font-semibold">KPI Status</th>
                    <th className="py-3 px-4 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-xs text-[var(--text-muted)]">
                        Loading metrics...
                      </td>
                    </tr>
                  ) : filteredMetrics.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-xs text-[var(--text-muted)]">
                        No metrics match your filters. Try adopting a GRI or SASB standard to pre-add KPIs.
                      </td>
                    </tr>
                  ) : (
                    filteredMetrics.map((m) => (
                      <tr key={m._id} className="hover:bg-[var(--surface-container)]">
                        <td className="py-3 px-4 font-semibold text-[var(--text-main)]">
                          <div>{m.name}</div>
                          <div className="text-[11px] text-[var(--text-muted)] font-normal truncate max-w-xs">
                            {m.description}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {renderFrameworkBadge(m.standardFramework, m.standardCode)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-xs text-[var(--text-muted)]">
                            {m.categoryId?.name || 'General'}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono font-medium text-[var(--text-main)]">
                          {m.unit}
                        </td>
                        <td className="py-3 px-4 uppercase text-[11px] font-mono text-[var(--text-muted)]">
                          {m.calculationMethod}
                        </td>
                        <td className="py-3 px-4 text-[var(--text-muted)] capitalize">
                          {m.preferredDirection} is better
                        </td>
                        <td className="py-3 px-4">
                          {m.isKPI ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              Corporate KPI
                            </span>
                          ) : (
                            <span className="text-[11px] text-[var(--text-muted)]">Standard</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Active
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ================================================= */}
      {/* TAB 2: ESG STANDARDS (GRI & SASB)                 */}
      {/* ================================================= */}
      {activeTab === 'standards' && (
        <div className="flex flex-col gap-5">
          {/* Action / Summary Banner */}
          <div className="p-4 sm:p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20 shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--text-main)]">
                  Auto-Configure KPIs from GRI & SASB Standards
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 max-w-2xl">
                  Select the reporting standards your organization follows. Applying your selection automatically pre-adds all required KPIs, units, and calculation rules to your Metrics Directory without creating duplicates.
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] font-medium text-[var(--text-muted)]">
                  <span>
                    <strong className="text-[var(--text-main)]">{selectedStandardIds.length}</strong> standards selected
                  </span>
                  <span>·</span>
                  <span>
                    <strong className="text-[var(--text-main)]">{selectedKpiCount}</strong> total KPIs covered
                  </span>
                  {newKpisToAddCount > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-emerald-700 font-semibold">
                        +{newKpisToAddCount} new KPI{newKpisToAddCount > 1 ? 's' : ''} ready to pre-add
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {canConfigure && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSelectFrameworkBulk('GRI')}
                  className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-container)] hover:border-emerald-500 text-xs font-semibold text-[var(--text-main)] transition-colors"
                >
                  Select All GRI
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectFrameworkBulk('SASB')}
                  className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-container)] hover:border-indigo-500 text-xs font-semibold text-[var(--text-main)] transition-colors"
                >
                  Select All SASB
                </button>
                {selectedStandardIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearStandards}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--text-muted)] hover:text-red-600 transition-colors"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleApplyStandards}
                  disabled={applyingStandards}
                  className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  {applyingStandards ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle className="w-4 h-4" />
                  )}
                  <span>{applyingStandards ? 'Applying & Adding KPIs...' : 'Apply Standards & Pre-add KPIs'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Framework Filter & Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {[
                { id: 'all', label: `All (${standards.length})` },
                { id: 'GRI', label: `GRI Standards (${standards.filter(s => s.framework === 'GRI').length})` },
                { id: 'SASB', label: `SASB (${standards.filter(s => s.framework === 'SASB').length})` }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setStdFrameworkFilter(tab.id);
                    if (tab.id === 'SASB') setStdSeriesFilter('all');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                    stdFrameworkFilter === tab.id
                      ? 'bg-[var(--primary)] text-white shadow-xs'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-container)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              {stdFrameworkFilter !== 'SASB' && (
                <select
                  value={stdSeriesFilter}
                  onChange={(e) => setStdSeriesFilter(e.target.value)}
                  className="ml-1 px-2.5 py-1.5 text-xs bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)]"
                >
                  <option value="all">All GRI Series</option>
                  <option value="Universal">Universal Standards (GRI 1–3)</option>
                  <option value="Sector">Sector Standards (GRI 11–14)</option>
                  <option value="Topic">Topic Standards (GRI 101–418)</option>
                </select>
              )}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={stdSearch}
                onChange={(e) => setStdSearch(e.target.value)}
                placeholder="Search GRI, SASB, or KPI..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>
          </div>

          {/* Standards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredStandards.map(std => {
              const isSelected = selectedStandardIds.includes(std.id);
              const isAdopted = adoptedStandards.includes(std.id);
              const isExpanded = !!expandedStandardIds[std.id];
              const visibleKpis = isExpanded ? std.kpis : std.kpis.slice(0, 3);
              const isGri = std.framework === 'GRI';

              return (
                <div
                  key={std.id}
                  onClick={() => toggleStandardSelection(std.id)}
                  className={`rounded-xl border p-5 bg-[var(--surface)] transition-all flex flex-col justify-between gap-4 ${
                    canConfigure ? 'cursor-pointer' : ''
                  } ${
                    isSelected
                      ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]/30 shadow-sm'
                      : 'border-[var(--border)] hover:border-[var(--primary)]/50 shadow-xs'
                  }`}
                >
                  <div>
                    {/* Top Row: Framework Badge, Code, Status & Selection Check */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase border ${
                            isGri
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              : 'bg-indigo-100 text-indigo-800 border-indigo-200'
                          }`}
                        >
                          {std.framework}
                        </span>
                        <span className="font-mono text-xs font-bold text-[var(--text-main)]">
                          {std.code}
                        </span>
                        {std.series && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--surface-container)] text-[var(--text-muted)] border border-[var(--border)]">
                            {std.series}
                          </span>
                        )}
                        {std.pubDate && (
                          <span className="text-[10px] text-[var(--text-muted)] font-mono">
                            {std.pubDate}
                          </span>
                        )}
                        {isAdopted && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Adopted
                          </span>
                        )}
                      </div>

                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[var(--primary)] border-[var(--primary)] text-white'
                            : 'border-[var(--border)] bg-[var(--surface-container)]'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>

                    {/* Title & Description */}
                    <h3 className="text-sm font-bold text-[var(--text-main)] mt-2.5">
                      {std.name}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                      {std.description}
                    </p>

                    {/* Pillar Tags */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-3">
                      {std.pillars.map(p => renderPillarPill(p))}
                      <span className="text-[11px] text-[var(--text-muted)] ml-auto font-mono">
                        {std.installedCount}/{std.totalKpis} KPIs active
                      </span>
                    </div>
                  </div>

                  {/* Included KPIs Preview */}
                  <div className="pt-3 border-t border-[var(--border)]">
                    <div className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider mb-2">
                      Pre-configured KPIs ({std.kpis.length})
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {visibleKpis.map(kpi => (
                        <div
                          key={kpi.code}
                          className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-[var(--surface-container)] border border-[var(--border)]/60"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {kpi.isInstalled ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" title="Already in Metrics Directory" />
                            ) : (
                              <Plus className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" title="Will be pre-added" />
                            )}
                            <span className="font-medium text-[var(--text-main)] truncate">
                              {kpi.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                            <span className="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)]">
                              {kpi.standardCode}
                            </span>
                            <span>{kpi.unit}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {std.kpis.length > 3 && (
                      <button
                        type="button"
                        onClick={(e) => toggleExpandStandard(e, std.id)}
                        className="mt-2 text-[11px] font-semibold text-[var(--primary)] hover:underline flex items-center gap-1"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Show fewer KPIs</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>Show all {std.kpis.length} KPIs</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: Create Metric */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-lg p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)] mb-4">
              <h3 className="text-sm font-bold text-[var(--text-main)]">Configure New ESG Metric</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-[var(--text-muted)]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateMetric} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Metric Title *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Hazardous Waste Recycled"
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Pillar Category *</label>
                  <select
                    value={formData.categoryId}
                    onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                    required
                  >
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Measurement Unit *</label>
                  <input
                    type="text"
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    placeholder="e.g. Metric Tons, MWh, %"
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Standard Framework</label>
                  <select
                    value={formData.standardFramework}
                    onChange={(e) => setFormData({ ...formData, standardFramework: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  >
                    <option value="">Custom / Internal</option>
                    <option value="GRI">GRI Standard</option>
                    <option value="SASB">SASB Standard</option>
                    <option value="TCFD">TCFD</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Disclosure Code (Optional)</label>
                  <input
                    type="text"
                    value={formData.standardCode}
                    onChange={(e) => setFormData({ ...formData, standardCode: e.target.value })}
                    placeholder="e.g. GRI 305-1, RT-IG-130a.1"
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Aggregation Method</label>
                  <select
                    value={formData.calculationMethod}
                    onChange={(e) => setFormData({ ...formData, calculationMethod: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  >
                    <option value="sum">Sum (Total accumulation)</option>
                    <option value="average">Average (Mean value)</option>
                    <option value="percentage">Percentage</option>
                    <option value="count">Count (Incidents/Events)</option>
                    <option value="latest">Latest Recorded Value</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Preferred Target Direction</label>
                  <select
                    value={formData.preferredDirection}
                    onChange={(e) => setFormData({ ...formData, preferredDirection: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                  >
                    <option value="lower">Lower is Better (e.g. emissions, waste)</option>
                    <option value="higher">Higher is Better (e.g. diversity, safety hours)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 cursor-pointer mt-1">
                  <input
                    type="checkbox"
                    checked={formData.isKPI}
                    onChange={(e) => setFormData({ ...formData, isKPI: e.target.checked })}
                    className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                  />
                  <span className="font-semibold text-[var(--text-main)]">Mark as Core Corporate KPI</span>
                </label>
              </div>

              <div>
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Measurement boundary and statutory reporting guidelines..."
                  className="w-full px-3 py-2 bg-[var(--surface-container)] border border-[var(--border)] rounded-lg text-xs"
                />
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg border text-xs font-semibold hover:bg-[var(--surface-container)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-95"
                >
                  Save Metric
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default EsgManagement;
