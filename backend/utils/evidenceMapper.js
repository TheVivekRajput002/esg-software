// Auto-maps uploaded evidence documents to active ESG KPIs/Metrics
// Uses BOTH filename and extracted document text (PDF, Excel, CSV, Word DOCX, TXT).

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'per', 'total', 'share', 'rate',
  'ratio', 'count', 'report', 'document', 'doc', 'evidence', 'file',
  'data', 'sheet', 'fy25', 'fy26', 'fy27', '2024', '2025', '2026', '2027',
  'q1', 'q2', 'q3', 'q4', 'jan', 'feb', 'mar', 'apr', 'may', 'jun',
  'jul', 'aug', 'sep', 'oct', 'nov', 'dec', 'pdf', 'xlsx', 'xls', 'csv',
  'docx', 'png', 'jpg', 'jpeg', 'copy', 'final', 'v1', 'v2', 'standard',
  'annual', 'monthly', 'quarterly', 'summary', 'statement', 'bill', 'invoice',
  'defra', 'gri', 'sasb', 'secr', 'esg', 'based', 'within', 'organization'
]);

// Curated ESG domain keyword clusters -> target metric name substrings
const DOMAIN_RULES = [
  {
    keywords: ['natural gas', 'gas consumption', 'therms', 'gas meter', 'boiler gas'],
    targets: ['natural gas', 'stationary fuel', 'scope 1']
  },
  {
    keywords: ['electricity', 'kilowatt', 'kwh', 'mwh', 'grid electricity', 'power supply', 'electric utility', 'meter reading', 'electricity bill'],
    targets: ['uk grid electricity', 'electricity consumption', 'grid electricity', 'scope 2']
  },
  {
    keywords: ['location-based', 'location based', 'grid average'],
    targets: ['scope 2 location', 'location-based']
  },
  {
    keywords: ['market-based', 'market based', 'rego', 'green tariff', 'renewable certificate'],
    targets: ['scope 2 market', 'market-based', 'renewable energy']
  },
  {
    keywords: ['solar', 'renewable energy', 'wind power', 'photovoltaic', 'ppa', 'rec certificate'],
    targets: ['renewable energy']
  },
  {
    keywords: ['scope 1', 'scope1', 'stationary combustion', 'diesel', 'fuel oil', 'lpg', 'boiler', 'direct ghg'],
    targets: ['scope 1', 'stationary fuel']
  },
  {
    keywords: ['company fleet', 'company vehicle', 'company car', 'fleet fuel', 'hgv', 'van mileage'],
    targets: ['company-owned fleet', 'fleet', 'scope 1']
  },
  {
    keywords: ['refrigerant', 'fugitive', 'hfc', 'pfc', 'f-gas', 'air conditioning top-up'],
    targets: ['fugitive refrigerant', 'refrigerant']
  },
  {
    keywords: ['business travel', 'flight', 'air travel', 'rail travel', 'grey fleet', 'hotel stay', 'expense mileage'],
    targets: ['business travel']
  },
  {
    keywords: ['commuting', 'homeworking', 'remote working', 'telecommuting'],
    targets: ['commuting', 'homeworking']
  },
  {
    keywords: ['well-to-tank', 'wtt', 'transmission and distribution', 't&d losses'],
    targets: ['well-to-tank', 'wtt']
  },
  {
    keywords: ['freight', 'tonne-km', 'logistics', 'shipping emissions', 'distribution'],
    targets: ['freight', 'logistics']
  },
  {
    keywords: ['scope 3', 'scope3', 'value chain'],
    targets: ['scope 3']
  },
  {
    keywords: ['intensity ratio', 'co2e/£m', 'co2e/$m', 'emissions intensity', 'carbon intensity'],
    targets: ['intensity']
  },
  {
    keywords: ['wastewater', 'water supply', 'sewerage', 'water treatment'],
    targets: ['water supply', 'water discharge', 'water withdrawal']
  },
  {
    keywords: ['water withdrawal', 'water bill', 'water meter', 'municipal water', 'groundwater', 'cubic meters', 'm3'],
    targets: ['water withdrawal', 'water']
  },
  {
    keywords: ['water recycled', 'water reuse', 'reclaimed water'],
    targets: ['water recycled']
  },
  {
    keywords: ['hazardous waste', 'clinical waste', 'chemical waste', 'consignment note'],
    targets: ['hazardous waste']
  },
  {
    keywords: ['closed-loop', 'open-loop', 'waste diverted', 'recycling rate', 'recycled waste'],
    targets: ['recycled waste', 'waste diverted']
  },
  {
    keywords: ['landfill', 'incineration', 'waste transfer note', 'waste disposal', 'waste generated'],
    targets: ['landfill', 'total waste generated', 'waste']
  },
  {
    keywords: ['ltifr', 'lost time injury', 'riddor', 'osha 300', 'workplace injury', 'accident log', 'trir', 'recordable injury'],
    targets: ['ltifr', 'trir', 'recordable', 'injury']
  },
  {
    keywords: ['training hours', 'lms', 'learning management', 'course completion', 'employee training'],
    targets: ['training hours', 'training']
  },
  {
    keywords: ['gender pay', 'pay gap', 'equal pay', 'remuneration ratio'],
    targets: ['gender pay', 'pay ratio']
  },
  {
    keywords: ['gender diversity', 'workforce diversity', 'workday census', 'hr headcount', 'women in management'],
    targets: ['workforce gender diversity', 'women in management', 'diversity', 'total employees']
  },
  {
    keywords: ['turnover', 'attrition', 'new hires', 'parental leave'],
    targets: ['turnover', 'new employee hires', 'parental leave']
  },
  {
    keywords: ['board of directors', 'proxy statement', 'independent directors', 'board diversity', 'non-executive'],
    targets: ['independent board', 'board gender diversity']
  },
  {
    keywords: ['anti-corruption', 'anti-bribery', 'code of conduct', 'ethics training', 'whistleblower'],
    targets: ['ethics', 'anti-corruption', 'corruption', 'whistleblower']
  },
  {
    keywords: ['data breach', 'gdpr', 'customer privacy', 'pii', 'cybersecurity incident', 'ico notification'],
    targets: ['privacy', 'data breach', 'data leaks']
  },
  {
    keywords: ['supplier audit', 'supplier assessment', 'vendor screening', 'supply chain audit'],
    targets: ['supplier', 'suppliers audited']
  },
  {
    keywords: ['corporate tax', 'hmrc', 'tax paid', 'effective tax rate'],
    targets: ['tax']
  },
  {
    keywords: ['biodiversity', 'protected area', 'habitat restored', 'hectares'],
    targets: ['biodiversity', 'habitat', 'protected']
  }
];

const UNIT_PATTERNS = [
  { unitMatch: 'kwh', regex: /\bkwh\b/i },
  { unitMatch: 'mwh', regex: /\bmwh\b/i },
  { unitMatch: 'co2e', regex: /\b(t?co2e|mt\s*co2e|kg\s*co2e|carbon\s*dioxide\s*equivalent)\b/i },
  { unitMatch: 'm³', regex: /\b(m3|m³|cubic\s*met(er|re)s?)\b/i },
  { unitMatch: 'metric tons', regex: /\b(metric\s*tons?|tonnes?)\b/i },
  { unitMatch: 'hours', regex: /\b(training\s*hours?|hrs\b)/i },
  { unitMatch: 'hectares', regex: /\bhectares?\b/i },
  { unitMatch: '£m', regex: /(£m|gbp\s*million)/i }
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

const autoMapFilenameToMetric = (filename, metrics, extractedText = '') => {
  if (!filename || !Array.isArray(metrics) || metrics.length === 0) {
    return {
      metric: null,
      mappingMethod: 'unmapped',
      matchConfidence: 'unmapped',
      matchReason: 'No active KPIs configured'
    };
  }

  const baseName = filename.replace(/\.[^/.]+$/, '');
  const lowerFile = baseName.toLowerCase();
  const compactFile = normalizeCompact(baseName);
  const lowerText = (extractedText || '').toLowerCase();
  const compactText = normalizeCompact(extractedText || '');
  const hasContent = lowerText.trim().length > 15;

  // =========================================================================
  // Tier 1: Exact Standard Code or Metric Code Match (Filename or Content)
  // =========================================================================
  for (const m of metrics) {
    if (m.standardCode) {
      const compactStd = normalizeCompact(m.standardCode);
      if (compactStd.length >= 4) {
        if (compactFile.includes(compactStd)) {
          return {
            metric: m,
            mappingMethod: 'auto_code',
            matchConfidence: 'high',
            matchReason: `Matched standard code "${m.standardCode}" in filename`
          };
        }
        if (hasContent && compactText.includes(compactStd)) {
          return {
            metric: m,
            mappingMethod: 'auto_code',
            matchConfidence: 'high',
            matchReason: `Matched standard code "${m.standardCode}" inside document text`
          };
        }
      }
    }
    if (m.code) {
      const compactCode = normalizeCompact(m.code);
      if (compactCode.length >= 5) {
        if (compactFile.includes(compactCode)) {
          return {
            metric: m,
            mappingMethod: 'auto_code',
            matchConfidence: 'high',
            matchReason: `Matched metric code "${m.code}" in filename`
          };
        }
      }
    }
  }

  // =========================================================================
  // Tier 2: Weighted Scoring across Filename, Document Text, Units & Domain Rules
  // =========================================================================
  const fileTokens = tokenize(filename);
  const textTokensSet = new Set(hasContent ? tokenize(lowerText) : []);

  let bestMetric = null;
  let bestScore = 0;
  let bestSignals = [];
  let bestUsedContent = false;

  for (const m of metrics) {
    let score = 0;
    const signals = [];
    let usedContent = false;
    const lowerName = (m.name || '').toLowerCase();
    const metricTokens = tokenize(m.name);

    // 2a. Exact metric name phrase match
    if (lowerName.length >= 6 && lowerFile.includes(lowerName)) {
      score += 12;
      signals.push(`filename contains "${m.name}"`);
    }
    if (hasContent && lowerName.length >= 6 && lowerText.includes(lowerName)) {
      score += 10;
      usedContent = true;
      signals.push(`document mentions "${m.name}"`);
    }

    // 2b. Token overlap with metric name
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

    // 2c. Domain keyword cluster matching (filename & extracted text)
    for (const rule of DOMAIN_RULES) {
      const targetsMatch = rule.targets.some(t => lowerName.includes(t));
      if (!targetsMatch) continue;

      let fileHits = 0;
      let textHits = 0;
      for (const kw of rule.keywords) {
        if (lowerFile.includes(kw)) {
          fileHits++;
          if (signals.length < 3) signals.push(`filename: "${kw}"`);
        }
        if (hasContent && lowerText.includes(kw)) {
          textHits++;
          usedContent = true;
          if (signals.length < 3) signals.push(`doc text: "${kw}"`);
        }
      }
      score += Math.min(fileHits, 2) * 6;
      score += Math.min(textHits, 3) * 4.5;
    }

    // 2d. Measurement unit corroboration in document text
    if (hasContent && m.unit && score > 0) {
      const lowerUnit = m.unit.toLowerCase();
      for (const up of UNIT_PATTERNS) {
        if (lowerUnit.includes(up.unitMatch) && up.regex.test(extractedText)) {
          score += 3;
          usedContent = true;
          if (signals.length < 3) signals.push(`unit: "${m.unit}"`);
          break;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMetric = m;
      bestSignals = signals;
      bestUsedContent = usedContent;
    }
  }

  if (bestMetric && bestScore >= 9) {
    return {
      metric: bestMetric,
      mappingMethod: bestUsedContent ? 'auto_content' : 'auto_keyword',
      matchConfidence: 'high',
      matchReason: `Matched via ${bestSignals.slice(0, 3).join(', ')}`
    };
  }

  if (bestMetric && bestScore >= 4.5) {
    return {
      metric: bestMetric,
      mappingMethod: bestUsedContent ? 'auto_content' : 'auto_keyword',
      matchConfidence: 'medium',
      matchReason: `Suggested via ${bestSignals.slice(0, 3).join(', ')}`
    };
  }

  return {
    metric: null,
    mappingMethod: 'unmapped',
    matchConfidence: 'unmapped',
    matchReason: hasContent
      ? 'Could not confidently match document text to an active KPI'
      : 'No readable text or matching KPI keywords found'
  };
};

module.exports = { autoMapFilenameToMetric };
