const { GEMINI_API_KEY, GEMINI_MODEL, OLLAMA_URL, OLLAMA_MODEL } = require('../config/env');

const getLlmStatus = () => {
  if (GEMINI_API_KEY && GEMINI_API_KEY.trim()) {
    return {
      configured: true,
      provider: 'gemini',
      model: GEMINI_MODEL || 'gemini-2.0-flash'
    };
  }
  if (OLLAMA_URL && OLLAMA_URL.trim()) {
    return {
      configured: true,
      provider: 'ollama',
      model: OLLAMA_MODEL || 'llama3.2'
    };
  }
  return {
    configured: false,
    provider: null,
    model: null
  };
};

const buildPrompt = (filename, fullText, metrics) => {
  const kpiCatalogText = metrics
    .map(
      (m) =>
        `- id: "${m._id}", code: "${m.standardCode || m.code || ''}", name: "${m.name}", unit: "${m.unit}", pillar: "${m.categoryId?.name || ''}", desc: "${(m.description || '').slice(0, 120)}"`
    )
    .join('\n');

  const docSnippet = (fullText || '').slice(0, 8000);

  return `You are an ESG sustainability audit assistant.
Analyze the uploaded evidence document below and map it to one or more matching KPIs from the organization's active KPI list.
A single document (e.g. a utility bill pack or multi-sheet Excel) may match MULTIPLE KPIs.
Also extract the numeric reported value for each matched KPI if clearly present in the document (converted to a plain number without commas/units), otherwise null.

Filename: "${filename}"

Extracted Document Text:
"""
${docSnippet || '(No readable text extracted; rely on filename only)'}
"""

Organization Active KPIs:
${kpiCatalogText}

Return STRICT JSON matching this exact schema:
{
  "mappings": [
    {
      "metricId": "<exact id from the list above>",
      "suggestedValue": <number or null>,
      "confidence": "high" | "medium",
      "reason": "<short 1-sentence reason referencing evidence from filename or document text>",
      "segmentLabel": "<sheet/section name or Document>"
    }
  ]
}
If NO KPI matches confidently, return {"mappings": []}. Only use metricId values from the provided list.`;
};

const parseJsonSafe = (rawText) => {
  if (!rawText) return null;
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
};

const classifyDocumentWithLlm = async ({ filename, fullText, metrics }) => {
  const status = getLlmStatus();
  if (!status.configured || !Array.isArray(metrics) || metrics.length === 0) {
    return null;
  }

  const prompt = buildPrompt(filename, fullText, metrics);
  const validMetricMap = new Map(metrics.map((m) => [String(m._id), m]));

  try {
    let parsed = null;

    if (status.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        status.model
      )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY.trim())}`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json'
          }
        })
      });
      clearTimeout(timeout);

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        console.warn('[LLM Classifier] Gemini error:', response.status, errBody.slice(0, 200));
        return null;
      }

      const json = await response.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      parsed = parseJsonSafe(text);
    } else if (status.provider === 'ollama') {
      const base = OLLAMA_URL.replace(/\/+$/, '');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 25000);

      const response = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: status.model,
          format: 'json',
          stream: false,
          options: { temperature: 0.1 },
          messages: [{ role: 'user', content: prompt }]
        })
      });
      clearTimeout(timeout);

      if (!response.ok) {
        console.warn('[LLM Classifier] Ollama error:', response.status);
        return null;
      }

      const json = await response.json();
      parsed = parseJsonSafe(json?.message?.content || '');
    }

    if (!parsed || !Array.isArray(parsed.mappings)) {
      return null;
    }

    // Validate against active metrics and deduplicate
    const seen = new Set();
    const validated = [];
    for (const item of parsed.mappings) {
      const mId = String(item.metricId || '');
      const metric = validMetricMap.get(mId);
      if (!metric || seen.has(mId)) continue;
      seen.add(mId);

      const numVal =
        item.suggestedValue !== null &&
        item.suggestedValue !== undefined &&
        item.suggestedValue !== '' &&
        !isNaN(Number(item.suggestedValue))
          ? Number(item.suggestedValue)
          : null;

      validated.push({
        metric,
        suggestedValue: numVal,
        mappingMethod: 'auto_llm',
        matchConfidence: item.confidence === 'high' ? 'high' : 'medium',
        matchReason: `AI (${status.provider}): ${item.reason || 'Matched from document content'}`,
        segmentLabel: item.segmentLabel || 'Document'
      });
    }

    return validated;
  } catch (err) {
    console.warn('[LLM Classifier] Request failed, falling back to local parser:', err.message);
    return null;
  }
};

module.exports = { getLlmStatus, classifyDocumentWithLlm };
