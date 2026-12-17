// Auto-maps uploaded evidence filenames to active ESG KPIs/Metrics

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'per', 'total', 'share', 'rate',
  'ratio', 'count', 'report', 'document', 'doc', 'evidence', 'file',
  'data', 'sheet', 'fy25', 'fy26', 'fy27', '2024', '2025', '2026', '2027',
  'q1', 'q2', 'q3', 'q4', 'jan', 'feb', 'mar', 'apr', 'may', 'jun',
  'jul', 'aug', 'sep', 'oct', 'nov', 'dec', 'pdf', 'xlsx', 'xls', 'csv',
  'docx', 'png', 'jpg', 'jpeg', 'copy', 'final', 'v1', 'v2'
]);

// Curated ESG domain synonym groups -> metric name substrings
const KEYWORD_SYNONYMS = [
  { keywords: ['electricity', 'elec', 'utility', 'power', 'kwh', 'mwh', 'grid'], targets: ['electricity consumption', 'grid electricity'] },
  { keywords: ['scope1', 'scope_1', 'fuel', 'diesel', 'gasoline', 'boiler', 'fleet', 'stationary'], targets: ['scope 1'] },
  { keywords: ['scope2', 'scope_2', 'purchased_electricity', 'location_based'], targets: ['scope 2'] },
  { keywords: ['scope3', 'scope_3', 'value_chain', 'supply_chain_ghg'], targets: ['scope 3'] },
  { keywords: ['solar', 'renewable', 'wind', 'rec', 'ppa', 'green_power'], targets: ['renewable energy'] },
  { keywords: ['water', 'effluent', 'aquifer', 'municipal_water', 'groundwater'], targets: ['water withdrawal', 'water'] },
  { keywords: ['hazardous', 'haz_waste'], targets: ['hazardous waste'] },
  { keywords: ['waste', 'landfill', 'recycl', 'compost'], targets: ['waste'] },
  { keywords: ['osha', 'ltifr', 'injury', 'injuries', 'trir', 'incident', 'safety'], targets: ['injury', 'ltifr', 'trir', 'safety'] },
  { keywords: ['training', 'lms', 'education', 'course'], targets: ['training'] },
  { keywords: ['diversity', 'gender', 'workday', 'census', 'women', 'headcount'], targets: ['gender diversity', 'women', 'diversity'] },
  { keywords: ['board', 'proxy', 'director', 'directors'], targets: ['board', 'independent'] },
  { keywords: ['ethics', 'anticorruption', 'anti_corruption', 'bribery', 'whistleblower', 'conduct'], targets: ['ethics', 'corruption', 'whistleblower'] },
  { keywords: ['privacy', 'breach', 'security', 'cyber', 'gdpr'], targets: ['privacy', 'breach', 'security'] },
  { keywords: ['packaging', 'recyclable'], targets: ['packaging'] },
  { keywords: ['supplier', 'vendor'], targets: ['supplier'] }
];

const normalizeCompact = (str = '') =>
  str.toLowerCase().replace(/[^a-z0-9]/g, '');

const tokenize = (str = '') => {
  const withoutExt = str.replace(/\.[^/.]+$/, '');
  return withoutExt
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(t => t.length >= 2 && !STOP_WORDS.has(t));
};

const autoMapFilenameToMetric = (filename, metrics) => {
  if (!filename || !Array.isArray(metrics) || metrics.length === 0) {
    return { metric: null, mappingMethod: 'unmapped', matchConfidence: 'unmapped' };
  }

  const baseName = filename.replace(/\.[^/.]+$/, '');
  const compactFile = normalizeCompact(baseName);
  const fileTokens = tokenize(filename);

  // Tier 1: Exact Standard Code or Metric Code match (High confidence)
  for (const m of metrics) {
    if (m.standardCode) {
      const compactStd = normalizeCompact(m.standardCode);
      if (compactStd.length >= 4 && compactFile.includes(compactStd)) {
        return { metric: m, mappingMethod: 'auto_code', matchConfidence: 'high' };
      }
    }
    if (m.code) {
      const compactCode = normalizeCompact(m.code);
      if (compactCode.length >= 4 && compactFile.includes(compactCode)) {
        return { metric: m, mappingMethod: 'auto_code', matchConfidence: 'high' };
      }
    }
  }

  // Tier 2: Direct Metric Name token overlap
  let bestMetric = null;
  let bestScore = 0;

  for (const m of metrics) {
    const metricTokens = tokenize(m.name);
    if (metricTokens.length === 0) continue;

    let overlap = 0;
    for (const ft of fileTokens) {
      if (metricTokens.some(mt => mt === ft || (ft.length >= 4 && mt.includes(ft)) || (mt.length >= 4 && ft.includes(mt)))) {
        overlap++;
      }
    }

    if (overlap > bestScore) {
      bestScore = overlap;
      bestMetric = m;
    }
  }

  if (bestMetric && bestScore >= 2) {
    return { metric: bestMetric, mappingMethod: 'auto_keyword', matchConfidence: 'high' };
  }

  // Tier 3: ESG Domain Keyword Synonym matching
  const lowerBase = baseName.toLowerCase();
  for (const rule of KEYWORD_SYNONYMS) {
    const keywordHit = rule.keywords.some(kw => lowerBase.includes(kw));
    if (!keywordHit) continue;

    for (const targetSub of rule.targets) {
      const matched = metrics.find(m => m.name.toLowerCase().includes(targetSub));
      if (matched) {
        return {
          metric: matched,
          mappingMethod: 'auto_keyword',
          matchConfidence: bestScore >= 1 ? 'high' : 'medium'
        };
      }
    }
  }

  if (bestMetric && bestScore === 1) {
    return { metric: bestMetric, mappingMethod: 'auto_keyword', matchConfidence: 'medium' };
  }

  return { metric: null, mappingMethod: 'unmapped', matchConfidence: 'unmapped' };
};

module.exports = { autoMapFilenameToMetric };
