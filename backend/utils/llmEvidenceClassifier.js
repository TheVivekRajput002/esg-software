const {
  GROQ_API_KEY,
  GROQ_MODEL,
  GEMINI_API_KEY,
  GEMINI_MODEL,
  OLLAMA_URL,
  OLLAMA_MODEL
} = require('../config/env');

const getLlmStatus = () => {
  if (GROQ_API_KEY && GROQ_API_KEY.trim()) {
    return {
      configured: true,
      provider: 'groq',
      model: GROQ_MODEL || 'openai/gpt-oss-20b'
    };
  }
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

const callLlmJson = async (prompt, timeoutMs = 18000) => {
  const status = getLlmStatus();
  if (!status.configured) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (status.provider === 'groq') {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${GROQ_API_KEY.trim()}`
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: status.model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: 'You are a precise ESG sustainability audit classifier. Always respond with valid JSON only.'
            },
            { role: 'user', content: prompt }
          ]
        })
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        console.warn('[LLM Classifier] Groq error:', response.status, errBody.slice(0, 200));
        return null;
      }

      const json = await response.json();
      const text = json?.choices?.[0]?.message?.content || '';
      return parseJsonSafe(text);
    }

    if (status.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        status.model
      )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY.trim())}`;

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

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        console.warn('[LLM Classifier] Gemini error:', response.status, errBody.slice(0, 200));
        return null;
      }

      const json = await response.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return parseJsonSafe(text);
    }

    if (status.provider === 'ollama') {
      const base = OLLAMA_URL.replace(/\/+$/, '');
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

      if (!response.ok) return null;
      const json = await response.json();
      return parseJsonSafe(json?.message?.content || '');
    }

    return null;
  } catch (err) {
    console.warn('[LLM Classifier] Request failed, falling back to local parser:', err.message);
    return null;
  } finally {
    clearTimeout(timeout);
  }
};

const formatKpiCatalog = (metrics) =>
  metrics
    .map(
      (m) =>
        `- id: "${m._id}", code: "${m.standardCode || m.code || ''}", name: "${m.name}", unit: "${m.unit}", pillar: "${m.categoryId?.name || ''}"`
    )
    .join('\n');

const validateMappings = (rawMappings, validMetricMap, provider) => {
  if (!Array.isArray(rawMappings)) return [];
  const seen = new Set();
  const validated = [];

  for (const item of rawMappings) {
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
      matchReason: `AI (${provider}): ${item.reason || 'Matched from document content'}`,
      segmentLabel: item.segmentLabel || 'Document'
    });
  }
  return validated;
};

/**
 * Classifies a SINGLE document via LLM (Groq / Gemini / Ollama).
 */
const classifyDocumentWithLlm = async ({ filename, fullText, metrics }) => {
  const status = getLlmStatus();
  if (!status.configured || !Array.isArray(metrics) || metrics.length === 0) return null;

  const prompt = `Map the ESG evidence document below to one or more matching KPIs from the active KPI list.
Extract the numeric reported value for each matched KPI if present (plain number without commas/units), else null.

Filename: "${filename}"
Extracted Text:
"""
${(fullText || '').slice(0, 6000) || '(No readable text extracted; rely on filename)'}
"""

Active KPIs:
${formatKpiCatalog(metrics)}

Return STRICT JSON:
{
  "mappings": [
    {
      "metricId": "<exact id>",
      "suggestedValue": <number or null>,
      "confidence": "high" | "medium",
      "reason": "<brief 1-sentence reason>",
      "segmentLabel": "<section or Document>"
    }
  ]
}
If no KPI matches, return {"mappings": []}.`;

  const parsed = await callLlmJson(prompt);
  if (!parsed || !Array.isArray(parsed.mappings)) return null;

  const validMetricMap = new Map(metrics.map((m) => [String(m._id), m]));
  return validateMappings(parsed.mappings, validMetricMap, status.provider);
};

/**
 * Optimization #4: Classifies MULTIPLE ambiguous documents in ONE single Groq/LLM call!
 * Input: docs = [{ tempFileId, filename, fullText }]
 * Output: Map<tempFileId, Array<ValidatedMapping>>
 */
const classifyBatchWithLlm = async ({ docs = [], metrics = [] }) => {
  const resultMap = new Map();
  const status = getLlmStatus();
  if (!status.configured || docs.length === 0 || metrics.length === 0) {
    return resultMap;
  }

  const validMetricMap = new Map(metrics.map((m) => [String(m._id), m]));

  // Process in chunks of up to 5 files per single LLM request
  const CHUNK_SIZE = 5;
  for (let i = 0; i < docs.length; i += CHUNK_SIZE) {
    const chunk = docs.slice(i, i + CHUNK_SIZE);
    const docsText = chunk
      .map(
        (d) => `--- FILE_ID: "${d.tempFileId}" | FILENAME: "${d.filename}" ---
${(d.fullText || '').slice(0, 2200) || '(No readable text)'}`
      )
      .join('\n\n');

    const prompt = `Map EACH of the following ESG evidence documents to one or more matching KPIs from the active KPI list.
Extract the numeric reported value for each matched KPI if clearly present (plain number without commas/units), else null.
If a document is unrelated to ESG (e.g., office lunch memo), return an empty mappings array [] for that fileId.

Documents:
${docsText}

Active KPIs:
${formatKpiCatalog(metrics)}

Return STRICT JSON:
{
  "files": [
    {
      "fileId": "<exact FILE_ID>",
      "mappings": [
        {
          "metricId": "<exact id from Active KPIs>",
          "suggestedValue": <number or null>,
          "confidence": "high" | "medium",
          "reason": "<brief reason>",
          "segmentLabel": "<section or Document>"
        }
      ]
    }
  ]
}`;

    const parsed = await callLlmJson(prompt, 20000);
    if (parsed && Array.isArray(parsed.files)) {
      for (const f of parsed.files) {
        const fid = String(f.fileId || '');
        if (!fid) continue;
        const validated = validateMappings(f.mappings, validMetricMap, status.provider);
        resultMap.set(fid, validated);
      }
    }
  }

  return resultMap;
};

module.exports = { getLlmStatus, classifyDocumentWithLlm, classifyBatchWithLlm };
