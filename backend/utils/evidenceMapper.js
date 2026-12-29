// Multi-KPI, unit-aware, learned-rule ESG evidence mapper
// Covers GRI (Universal, Sector, Topic), SASB, and all 39 UK DEFRA KPIs.

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'per', 'total', 'share', 'rate',
  'ratio', 'count', 'report', 'document', 'doc', 'evidence', 'file',
  'data', 'sheet', 'fy25', 'fy26', 'fy27', '2024', '2025', '2026', '2027',
  'q1', 'q2', 'q3', 'q4', 'jan', 'feb', 'mar', 'apr', 'may', 'jun',
  'jul', 'aug', 'sep', 'oct', 'nov', 'dec', 'pdf', 'xlsx', 'xls', 'csv',
  'docx', 'png', 'jpg', 'jpeg', 'copy', 'final', 'v1', 'v2', 'standard',
  'annual', 'monthly', 'quarterly', 'summary', 'statement', 'bill', 'invoice',
  'defra', 'gri', 'sasb', 'secr', 'esg', 'based', 'within', 'organization',
  'voluntary', 'mandatory', 'guidelines', '2019', '2006', '2016', '2018', '2020', '2021',
  // Generic file/form labels that should never cause cross-file learned-rule collisions
  'scanned', 'scan', 'image', 'photo', 'img', 'metric', 'metrics', 'kpi', 'kpis',
  'code', 'disclosure', 'reference', 'account', 'number', 'date', 'period',
  'value', 'weight', 'volume', 'amount', 'unit', 'page', 'note', 'notes',
  'memo', 'receipt', 'log', 'manifest', 'certificate', 'return', 'permit',
  'ledger', 'register', 'export', 'review', 'audit', 'company', 'ltd', 'inc'
]);

// Dedicated per-code keyword dictionary covering UK DEFRA (all 39 KPIs), GRI & SASB
const CODE_KEYWORDS = {
  // UK DEFRA SECR (2019)
  'secr-01': ['energy use', 'kwh', 'kilowatt', 'electricity', 'natural gas', 'transport fuel', 'global energy', 'uk gas', 'meter reading', 'utility bill'],
  'secr-02': ['scope 1', 'fuel combustion', 'stationary combustion', 'natural gas', 'diesel', 'boiler', 'company fleet', 'company vehicle', 'tco2e'],
  'secr-03': ['scope 2', 'purchased electricity', 'grid electricity', 'purchased heat', 'steam and cooling', 'location-based', 'market-based', 'tco2e'],
  'secr-04': ['business travel', 'rental car', 'employee-owned', 'grey fleet', 'mileage claim', 'reimbursed mileage', 'personal car', 'scope 3'],
  'secr-05': ['intensity ratio', 'emissions intensity', 'tco2e per', 'per £m', 'per fte', 'per m2', 'turnover intensity'],
  'secr-06': ['uk and offshore', 'offshore share', 'uk proportion', 'global energy and emissions'],
  'secr-07': ['prior-year', 'prior year', 'comparative value', 'previous year'],
  'secr-08': ['energy efficiency actions', 'led lighting', 'insulation', 'heat pump', 'solar install', 'efficiency measures'],
  'secr-09': ['methodology', 'conversion factor', 'defra factor', 'ghg protocol', 'emission factor set'],

  // UK DEFRA ERG (2019)
  'erg-w01': ['mains water', 'water supplied', 'potable water', 'water bill', 'water utility', 'm3'],
  'erg-w02': ['directly abstracted', 'water abstraction', 'borehole', 'river abstraction', 'groundwater taken'],
  'erg-w03': ['water returned', 'returned to source', 'effluent return', 'discharge volume'],
  'erg-s01': ['total waste', 'weee', 'hazardous waste', 'waste transfer note', 'tonnes waste', 'commercial waste'],
  'erg-s02': ['waste by destination', 'reuse', 'recycling', 'energy recovery', 'landfill', 'waste route'],
  'erg-m01': ['key materials', 'raw materials', 'materials consumed', 'timber', 'steel', 'plastics'],
  'erg-e01': ['emissions to air', 'pollutant', 'spills', 'permit performance', 'environmental permit'],
  'erg-b01': ['biodiversity', 'habitat', 'ecology', 'priority species', 'nature'],

  // UK DEFRA 2006 KPI 01–22
  'kpi-01': ['greenhouse gases', 'co2', 'ch4', 'n2o', 'hfcs', 'pfcs', 'sf6', 'tco2e'],
  'kpi-02': ['acid rain', 'eutrophication', 'smog', 'so2', 'nox', 'nh3', 'sulphur dioxide', 'nitrogen oxides'],
  'kpi-03': ['dust', 'particulate matter', 'pm10', 'pm2.5', 'particles'],
  'kpi-04': ['ozone depleting', 'ods', 'cfc', 'hcfc', 'halon', 'refrigerant leak'],
  'kpi-05': ['volatile organic', 'voc', 'vocs', 'solvents'],
  'kpi-06': ['metal emissions to air', 'lead air', 'mercury air', 'heavy metals air'],
  'kpi-07': ['nutrients', 'organic pollutants', 'bod', 'cod', 'toc', 'suspended solids', 'effluent'],
  'kpi-08': ['metal emissions to water', 'heavy metals water', 'effluent metals'],
  'kpi-09': ['pesticides', 'fertilisers', 'fertilizers', 'herbicide', 'kg applied'],
  'kpi-10': ['metal emissions to land', 'soil metals', 'land contamination'],
  'kpi-11': ['acids and organic pollutants', 'chemical spill', 'soil pollution'],
  'kpi-12': ['landfill', 'incinerated', 'recycled', 'reused', 'waste transfer'],
  'kpi-13': ['radioactive waste', 'high level waste', 'low level radioactive', 'nuclear waste'],
  'kpi-14': ['water use and abstraction', 'direct abstraction', 'borehole water'],
  'kpi-15': ['natural gas extraction', 'gas extracted', 'barrels of oil equivalent'],
  'kpi-16': ['oil extraction', 'crude oil extracted', 'barrels of oil'],
  'kpi-17': ['metals extraction', 'mined metal', 'ore extraction'],
  'kpi-18': ['coal extraction', 'open cast', 'deep mine', 'coal mined'],
  'kpi-19': ['minerals extraction', 'mineral extracted', 'quarry'],
  'kpi-20': ['aggregates extraction', 'primary aggregates', 'gravel', 'sand extraction'],
  'kpi-21': ['forestry', 'timber harvested', 'wood type', 'fsc', 'logging'],
  'kpi-22': ['agricultural produce', 'wet weight', 'crop harvest', 'livestock'],

  // GRI Key Disclosures
  'gri 302-1': ['electricity', 'kwh', 'mwh', 'renewable energy', 'utility bill', 'meter reading', 'power consumption'],
  'gri 303-3': ['water withdrawal', 'mains water', 'water bill', 'groundwater', 'm3'],
  'gri 305-1': ['scope 1', 'diesel', 'fleet fuel', 'natural gas', 'stationary combustion', 'mt co2e'],
  'gri 305-2': ['scope 2', 'purchased electricity', 'location-based', 'grid electricity', 'mt co2e'],
  'gri 305-3': ['scope 3', 'value chain', 'business travel', 'upstream emissions', 'downstream'],
  'gri 306-3': ['waste generated', 'waste transfer', 'landfill', 'metric tons'],
  'gri 306-4': ['waste diverted', 'recycled', 'composted', 'reused'],
  'gri 403-9': ['ltifr', 'lost time injury', 'osha 300', 'riddor', 'workplace injury', 'accident log', 'trir'],
  'gri 404-1': ['training hours', 'lms', 'learning management', 'course completion'],
  'gri 405-1': ['gender diversity', 'workday census', 'hr headcount', 'women in management', 'board diversity'],
  'gri 405-2': ['gender pay', 'pay gap', 'equal pay', 'remuneration ratio'],
  'gri 205-2': ['anti-corruption', 'anti-bribery', 'ethics training', 'code of conduct'],
  'gri 205-3': ['corruption incidents', 'bribery cases'],
  'gri 2-9': ['independent directors', 'board of directors', 'proxy statement', 'non-executive'],
  'gri 418-1': ['customer privacy', 'data breach', 'gdpr', 'pii', 'ico'],
  'gri 207-4': ['corporate tax', 'hmrc', 'effective tax rate', 'tax paid']
};

// Regex patterns for extracting numeric values paired with specific units
const UNIT_VALUE_REGEXES = [
  { unitMatch: 'kwh', regex: /(?:total|consumption|usage|used|energy)?[^\d\n]{0,25}([\d,]+(?:\.\d+)?)\s*kwh\b/gi },
  { unitMatch: 'mwh', regex: /(?:total|consumption|usage|used|energy)?[^\d\n]{0,25}([\d,]+(?:\.\d+)?)\s*mwh\b/gi },
  { unitMatch: 'tco2e', regex: /(?:total|emissions|scope\s*[123])?[^\d\n]{0,25}([\d,]+(?:\.\d+)?)\s*(?:t\s*co2e|mt\s*co2e|tonnes?\s*co2e)\b/gi },
  { unitMatch: 'co2e', regex: /(?:total|emissions|scope\s*[123])?[^\d\n]{0,25}([\d,]+(?:\.\d+)?)\s*(?:t\s*co2e|mt\s*co2e|kg\s*co2e)\b/gi },
  { unitMatch: 'm3', regex: /(?:total|volume|water|supplied|abstracted)?[^\d\n]{0,25}([\d,]+(?:\.\d+)?)\s*(?:m3|m³|cubic\s*met(?:er|re)s?)\b/gi },
  { unitMatch: 'm³', regex: /(?:total|volume|water|supplied|abstracted)?[^\d\n]{0,25}([\d,]+(?:\.\d+)?)\s*(?:m3|m³|cubic\s*met(?:er|re)s?)\b/gi },
  { unitMatch: 'tonnes', regex: /(?:total|weight|waste|emissions)?[^\d\n]{0,25}([\d,]+(?:\.\d+)?)\s*(?:metric\s*tons?|tonnes?)\b/gi },
  { unitMatch: 'metric tons', regex: /(?:total|weight|waste|emissions)?[^\d\n]{0,25}([\d,]+(?:\.\d+)?)\s*(?:metric\s*tons?|tonnes?)\b/gi },
  { unitMatch: 'kg', regex: /(?:total|weight|applied)?[^\d\n]{0,25}([\d,]+(?:\.\d+)?)\s*kg\b/gi },
  { unitMatch: '%', regex: /(?:share|rate|percentage|completion|diversity|ratio)?[^\d\n]{0,20}(\d{1,3}(?:\.\d+)?)\s*%/gi },
  { unitMatch: 'hours', regex: /(?:average|total|training)?[^\d\n]{0,20}([\d,]+(?:\.\d+)?)\s*(?:hours?|hrs)\b/gi }
];

const normalizeCompact = (str = '') =>
  str.toLowerCase().replace(/[^a-z0-9]/g, '');

const tokenize = (str = '') => {
  const withoutExt = str.replace(/\.[^/.]+$/, '');
  return withoutExt
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(t => t.length >= 3 && !STOP_WORDS.has(t));
};

/**
 * Extracts a likely numeric value for a given KPI from a text segment using its measurement unit.
 */
const extractSuggestedValue = (text, unit = '') => {
  if (!text || !unit) return null;
  const lowerUnit = unit.toLowerCase();
  if (lowerUnit === 'text' || lowerUnit.includes('same as') || lowerUnit.includes('organisation-defined')) {
    return null;
  }

  for (const { unitMatch, regex } of UNIT_VALUE_REGEXES) {
    if (!lowerUnit.includes(unitMatch)) continue;
    regex.lastIndex = 0;
    const matches = [];
    let m;
    while ((m = regex.exec(text)) !== null) {
      const cleaned = (m[1] || '').replace(/,/g, '');
      const val = parseFloat(cleaned);
      if (!isNaN(val) && val >= 0) {
        // Prioritize matches where "total" appears in the matched snippet
        const isTotal = /total/i.test(m[0]);
        matches.push({ val, isTotal });
      }
      if (matches.length >= 10) break;
    }
    if (matches.length > 0) {
      const totalHit = matches.find(x => x.isTotal);
      return totalHit ? totalHit.val : matches[matches.length - 1].val;
    }
  }
  return null;
};

/**
 * Scores a single text segment (+ filename) against a list of active KPIs.
 */
const scoreSegment = ({ filename, segmentText, metrics, learnedRules = [] }) => {
  const baseName = filename.replace(/\.[^/.]+$/, '');
  const lowerFile = baseName.toLowerCase();
  const compactFile = normalizeCompact(baseName);
  const lowerText = (segmentText || '').toLowerCase();
  const compactText = normalizeCompact(segmentText || '');
  const hasContent = lowerText.trim().length > 10;
  const fileTokens = tokenize(filename);
  const textTokensSet = new Set(hasContent ? tokenize(lowerText) : []);

  // 0. Check organization's learned rules first (Item 8 — strict precision to prevent cross-file leaks)
  if (Array.isArray(learnedRules) && learnedRules.length > 0) {
    let bestRuleMatch = null;
    let bestRuleScore = 0;

    for (const rule of learnedRules) {
      const metric = metrics.find(m => String(m._id) === String(rule.metricId));
      if (!metric) continue;

      const isExactFile =
        rule.sampleFilename &&
        rule.sampleFilename.toLowerCase().trim() === filename.toLowerCase().trim();

      // Filter out any legacy generic stop-words stored in older rules
      const ruleFnTokens = (rule.filenameTokens || []).filter(t => t && !STOP_WORDS.has(t));
      const ruleCtTokens = (rule.contentKeywords || []).filter(t => t && !STOP_WORDS.has(t));

      const fnMatches = ruleFnTokens.filter(t => fileTokens.includes(t)).length;
      const ctMatches = hasContent
        ? ruleCtTokens.filter(t => textTokensSet.has(t)).length
        : 0;

      const fnOverlapRatio = ruleFnTokens.length > 0 ? fnMatches / ruleFnTokens.length : 0;
      const qualifies =
        isExactFile ||
        (fnMatches >= 2 && fnOverlapRatio >= 0.5) ||
        (fnMatches >= 1 && ctMatches >= 3) ||
        ctMatches >= 4;

      if (!qualifies) continue;

      const rScore = (isExactFile ? 25 : 0) + fnMatches * 6 + ctMatches * 2.5;
      if (rScore > bestRuleScore) {
        bestRuleScore = rScore;
        bestRuleMatch = { metric, rule, fnMatches, ctMatches };
      }
    }

    if (bestRuleMatch && bestRuleScore >= 12) {
      return [
        {
          metric: bestRuleMatch.metric,
          score: 25 + bestRuleScore,
          mappingMethod: 'auto_learned',
          matchConfidence: 'high',
          matchReason: `Learned from previous correction (${bestRuleMatch.rule.sampleFilename || 'org rule'})`,
          suggestedValue: extractSuggestedValue(segmentText, bestRuleMatch.metric.unit)
        }
      ];
    }
  }

  // 1. Exact Standard / Metric Code Match (Filename or Segment Text)
  const codeHits = [];
  for (const m of metrics) {
    if (m.standardCode) {
      const compactStd = normalizeCompact(m.standardCode);
      if (compactStd.length >= 4) {
        if (compactFile.includes(compactStd)) {
          codeHits.push({
            metric: m,
            score: 30,
            mappingMethod: 'auto_code',
            matchConfidence: 'high',
            matchReason: `Matched standard code "${m.standardCode}" in filename`,
            suggestedValue: extractSuggestedValue(segmentText, m.unit)
          });
          continue;
        }
        if (hasContent && compactText.includes(compactStd)) {
          codeHits.push({
            metric: m,
            score: 26,
            mappingMethod: 'auto_code',
            matchConfidence: 'high',
            matchReason: `Matched standard code "${m.standardCode}" in document text`,
            suggestedValue: extractSuggestedValue(segmentText, m.unit)
          });
          continue;
        }
      }
    }
    if (m.code) {
      const compactCode = normalizeCompact(m.code);
      if (compactCode.length >= 5 && compactFile.includes(compactCode)) {
        codeHits.push({
          metric: m,
          score: 28,
          mappingMethod: 'auto_code',
          matchConfidence: 'high',
          matchReason: `Matched metric code "${m.code}" in filename`,
          suggestedValue: extractSuggestedValue(segmentText, m.unit)
        });
      }
    }
  }
  if (codeHits.length > 0) {
    return codeHits.slice(0, 4);
  }

  // 2. Per-KPI Weighted Keyword + Name + Description + Unit Scoring (Item 7)
  const scored = [];
  for (const m of metrics) {
    let score = 0;
    const signals = [];
    let usedContent = false;

    const lowerName = (m.name || '').toLowerCase();
    const metricTokens = tokenize(m.name);
    const stdKey = (m.standardCode || '').toLowerCase().trim();
    const kpiKeywords = CODE_KEYWORDS[stdKey] || [];

    // Exact KPI name phrase
    if (lowerName.length >= 5 && lowerFile.includes(lowerName)) {
      score += 12;
      signals.push(`filename: "${m.name}"`);
    }
    if (hasContent && lowerName.length >= 5 && lowerText.includes(lowerName)) {
      score += 10;
      usedContent = true;
      signals.push(`text: "${m.name}"`);
    }

    // KPI name tokens
    for (const mt of metricTokens) {
      if (fileTokens.some(ft => ft === mt || (ft.length >= 5 && mt.includes(ft)) || (mt.length >= 5 && ft.includes(mt)))) {
        score += 4;
        if (signals.length < 3) signals.push(`filename: "${mt}"`);
      }
      if (hasContent && textTokensSet.has(mt)) {
        score += 2.5;
        usedContent = true;
        if (signals.length < 3) signals.push(`text: "${mt}"`);
      }
    }

    // Dedicated per-KPI keywords (Item 7)
    let kwFileHits = 0;
    let kwTextHits = 0;
    for (const kw of kpiKeywords) {
      if (lowerFile.includes(kw)) {
        kwFileHits++;
        if (signals.length < 3) signals.push(`filename: "${kw}"`);
      }
      if (hasContent && lowerText.includes(kw)) {
        kwTextHits++;
        usedContent = true;
        if (signals.length < 3) signals.push(`doc: "${kw}"`);
      }
    }
    score += Math.min(kwFileHits, 2) * 6;
    score += Math.min(kwTextHits, 3) * 4.5;

    // Description token light boost (helps custom KPIs too)
    if (hasContent && m.description) {
      const descTokens = tokenize(m.description);
      let descHits = 0;
      for (const dt of descTokens) {
        if (textTokensSet.has(dt)) descHits++;
      }
      score += Math.min(descHits, 3) * 1.2;
    }

    // Unit corroboration + value extraction
    const suggestedValue = hasContent ? extractSuggestedValue(segmentText, m.unit) : null;
    if (suggestedValue !== null && score >= 4) {
      score += 3;
      usedContent = true;
      if (signals.length < 3) signals.push(`unit: ${m.unit}`);
    }

    if (score >= 5) {
      scored.push({
        metric: m,
        score,
        mappingMethod: usedContent ? 'auto_content' : 'auto_keyword',
        matchConfidence: score >= 10 ? 'high' : 'medium',
        matchReason: `${score >= 10 ? 'Matched' : 'Suggested'} via ${signals.slice(0, 3).join(', ')}`,
        suggestedValue
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3);
};

/**
 * Analyzes an entire document (potentially multi-sheet / multi-page) and returns
 * one or more KPI mappings (Item 2: Multi-KPI per file).
 */
const analyzeDocumentForKpis = ({ filename, segments = [], fullText = '', metrics = [], learnedRules = [] }) => {
  if (!filename || !Array.isArray(metrics) || metrics.length === 0) {
    return [];
  }

  const effectiveSegments =
    segments.length > 0
      ? segments
      : [{ label: 'Document', text: fullText || '' }];

  const bestByMetricId = new Map();

  for (const seg of effectiveSegments) {
    const segHits = scoreSegment({
      filename,
      segmentText: seg.text,
      metrics,
      learnedRules
    });

    // Keep top match per segment (and any strong secondary match >= 12)
    const topForSeg = segHits.filter((h, idx) => idx === 0 || h.score >= 12);
    for (const hit of topForSeg) {
      const mId = String(hit.metric._id);
      const existing = bestByMetricId.get(mId);
      if (!existing || hit.score > existing.score) {
        bestByMetricId.set(mId, {
          ...hit,
          segmentLabel: seg.label
        });
      }
    }
  }

  return Array.from(bestByMetricId.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
};

/**
 * Extracts filename tokens & top content keywords for saving a learned EvidenceMappingRule.
 */
const extractLearningSignals = (filename = '', fullText = '') => {
  const filenameTokens = [...new Set(tokenize(filename))].slice(0, 8);
  const textTokens = tokenize(fullText || '');
  const freq = new Map();
  for (const t of textTokens) {
    freq.set(t, (freq.get(t) || 0) + 1);
  }
  const contentKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([word]) => word);

  return { filenameTokens, contentKeywords };
};

// Backwards-compatible single-KPI wrapper
const autoMapFilenameToMetric = (filename, metrics, extractedText = '') => {
  const hits = analyzeDocumentForKpis({
    filename,
    fullText: extractedText,
    metrics
  });
  if (hits.length > 0) {
    const top = hits[0];
    return {
      metric: top.metric,
      mappingMethod: top.mappingMethod,
      matchConfidence: top.matchConfidence,
      matchReason: top.matchReason,
      suggestedValue: top.suggestedValue
    };
  }
  return {
    metric: null,
    mappingMethod: 'unmapped',
    matchConfidence: 'unmapped',
    matchReason: extractedText
      ? 'Could not confidently match document text to an active KPI'
      : 'No readable text or matching KPI keywords found',
    suggestedValue: null
  };
};

module.exports = {
  analyzeDocumentForKpis,
  autoMapFilenameToMetric,
  extractLearningSignals,
  extractSuggestedValue
};
