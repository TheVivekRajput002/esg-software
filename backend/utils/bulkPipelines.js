const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const pdfParse = require('pdf-parse');
const XLSX = require('xlsx');
const mammoth = require('mammoth');
const Tesseract = require('tesseract.js');

const { analyzeDocumentForKpis } = require('./evidenceMapper');
const { getLlmStatus, classifyBatchWithLlm } = require('./llmEvidenceClassifier');

const execFileAsync = promisify(execFile);

const EXCEL_EXTS = ['.xlsx', '.xls', '.csv'];
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];
const SCANNED_PDF_MIN_CHARS = 40;
const MAX_SEGMENT_CHARS = 6000;
const MAX_TOTAL_CHARS = 18000;

const getExt = (name = '') => path.extname(name.toLowerCase());
const normalizeCompact = (str = '') => String(str).toLowerCase().replace(/[^a-z0-9]/g, '');

const isExcelFile = (file) => {
  const ext = getExt(file.originalname);
  const mime = (file.mimetype || '').toLowerCase();
  return EXCEL_EXTS.includes(ext) || mime.includes('spreadsheet') || mime.includes('excel') || mime === 'text/csv';
};

const isImageFile = (file) => {
  const ext = getExt(file.originalname);
  const mime = (file.mimetype || '').toLowerCase();
  return IMAGE_EXTS.includes(ext) || mime.startsWith('image/');
};

const isPdfFile = (file) => {
  const ext = getExt(file.originalname);
  const mime = (file.mimetype || '').toLowerCase();
  return ext === '.pdf' || mime.includes('pdf');
};

// ============================================================================
// OPTIMIZATION #1: PERSISTENT WARM TESSERACT WORKER POOL (2 REUSABLE WORKERS)
// ============================================================================
let warmSchedulerPromise = null;

const getWarmOcrScheduler = async () => {
  if (!warmSchedulerPromise) {
    warmSchedulerPromise = (async () => {
      const scheduler = Tesseract.createScheduler();
      const [w1, w2] = await Promise.all([
        Tesseract.createWorker('eng', 1, { logger: () => {} }),
        Tesseract.createWorker('eng', 1, { logger: () => {} })
      ]);
      scheduler.addWorker(w1);
      scheduler.addWorker(w2);
      return scheduler;
    })().catch((err) => {
      warmSchedulerPromise = null;
      throw err;
    });
  }
  return warmSchedulerPromise;
};

const normalizeOcrText = (text = '') =>
  text
    .replace(/\btC02e\b/gi, 'tCO2e')
    .replace(/\bMT\s*C02e\b/gi, 'MT CO2e')
    .replace(/\bkVVh\b/gi, 'kWh')
    .replace(/\bSECR-0[lI]\b/g, 'SECR-01')
    .replace(/\bERG-W0[lI]\b/g, 'ERG-W01')
    .replace(/\bGRI\s*305-[lI]\b/gi, 'GRI 305-1')
    .replace(/\bGRI\s*302-[lI]\b/gi, 'GRI 302-1')
    .replace(/\bm\^?3\b/gi, 'm3');

// ============================================================================
// OPTIMIZATION #3: PRE-INDEXED O(1) METRIC LOOKUP FOR FAST EXCEL ROW PARSING
// ============================================================================
const buildMetricFastIndex = (metrics = []) => {
  const byCompactCode = new Map();
  const byLowerName = new Map();
  const codeList = [];
  const nameList = [];

  for (const m of metrics) {
    if (m.standardCode) {
      const c = normalizeCompact(m.standardCode);
      if (c.length >= 4) {
        byCompactCode.set(c, m);
        codeList.push({ compact: c, metric: m });
      }
    }
    if (m.code) {
      const c = normalizeCompact(m.code);
      if (c.length >= 5 && !byCompactCode.has(c)) {
        byCompactCode.set(c, m);
      }
    }
    if (m.name) {
      const ln = m.name.toLowerCase().trim();
      if (ln.length >= 5) {
        byLowerName.set(ln, m);
        nameList.push({ lowerName: ln, metric: m });
      }
    }
  }

  return { byCompactCode, byLowerName, codeList, nameList };
};

const extractNumericFromRow = (rowCells, skipCodeCompact = '') => {
  const candidates = [];
  for (const raw of rowCells) {
    if (raw === null || raw === undefined || raw === '') continue;
    if (typeof raw === 'number' && !isNaN(raw)) {
      candidates.push(raw);
      continue;
    }
    const str = String(raw).trim();
    if (skipCodeCompact && normalizeCompact(str).includes(skipCodeCompact)) continue;
    const m = str.match(
      /^([+-]?[\d,]+(?:\.\d+)?)(?:\s*(?:kwh|mwh|tco2e|mt\s*co2e|m3|m³|tonnes?|kg|%|hours?|hrs))?$/i
    );
    if (m) {
      const val = parseFloat(m[1].replace(/,/g, ''));
      if (!isNaN(val)) candidates.push(val);
    }
  }
  if (candidates.length === 0) return null;
  const nonYear = candidates.filter((v) => !(Number.isInteger(v) && v >= 2000 && v <= 2035));
  return nonYear.length > 0 ? nonYear[nonYear.length - 1] : candidates[candidates.length - 1];
};

// ============================================================================
// PIPELINE 1: EXCEL / CSV — PRE-INDEXED O(1) ROW EXTRACTION (< 15ms)
// ============================================================================
const runExcelRowPipeline = async (files, { metrics, learnedRules, metricIndex }) => {
  const started = Date.now();
  const idx = metricIndex || buildMetricFastIndex(metrics);

  const results = await Promise.all(
    files.map(async (item) => {
      const fileStart = Date.now();
      const { file, tempFileId, originalIndex } = item;
      let fullText = '';
      const bestByMetricId = new Map();
      const sheetSegments = [];

      try {
        const workbook = XLSX.read(file.buffer, { type: 'buffer' });
        const sheetNames = (workbook.SheetNames || []).slice(0, 10);

        for (const sheetName of sheetNames) {
          const sheet = workbook.Sheets[sheetName];
          if (!sheet) continue;

          const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
          const nonEmptyRows = rows
            .map((r, rIdx) => ({ cells: r, rowNum: rIdx + 1 }))
            .filter((r) => r.cells.some((c) => String(c).trim() !== ''));

          const sheetText = [
            `Sheet: ${sheetName}`,
            ...nonEmptyRows
              .slice(0, 120)
              .map((r) => r.cells.map((c) => String(c).trim()).filter(Boolean).join(' | '))
          ].join('\n');

          sheetSegments.push({ label: `Sheet: ${sheetName}`, text: sheetText.slice(0, MAX_SEGMENT_CHARS) });

          let sheetMatches = 0;

          // Fast O(1) cell & row lookup (no regex/tokenization per row!)
          for (const row of nonEmptyRows.slice(0, 250)) {
            let matchedMetric = null;
            let matchReason = '';
            let skipCompact = '';

            // 1. Direct O(1) cell lookup against compact codes & exact metric names
            for (const cell of row.cells) {
              const s = String(cell || '').trim();
              if (s.length < 3) continue;
              const compactCell = normalizeCompact(s);
              if (idx.byCompactCode.has(compactCell)) {
                matchedMetric = idx.byCompactCode.get(compactCell);
                matchReason = `Excel row ${row.rowNum} (${sheetName}) matched code "${matchedMetric.standardCode || matchedMetric.code}"`;
                skipCompact = compactCell;
                break;
              }
              const lowerCell = s.toLowerCase();
              if (idx.byLowerName.has(lowerCell)) {
                matchedMetric = idx.byLowerName.get(lowerCell);
                matchReason = `Excel row ${row.rowNum} (${sheetName}) matched metric "${matchedMetric.name}"`;
                break;
              }
            }

            // 2. Substring fallback on joined row text (still pure string includes, zero regex!)
            if (!matchedMetric) {
              const rowJoined = row.cells.map((c) => String(c || '').trim()).filter(Boolean).join(' ');
              if (rowJoined.length >= 4) {
                const rowCompact = normalizeCompact(rowJoined);
                for (const entry of idx.codeList) {
                  if (rowCompact.includes(entry.compact)) {
                    matchedMetric = entry.metric;
                    matchReason = `Excel row ${row.rowNum} (${sheetName}) matched code "${entry.metric.standardCode}"`;
                    skipCompact = entry.compact;
                    break;
                  }
                }
                if (!matchedMetric) {
                  const rowLower = rowJoined.toLowerCase();
                  for (const entry of idx.nameList) {
                    if (rowLower.includes(entry.lowerName)) {
                      matchedMetric = entry.metric;
                      matchReason = `Excel row ${row.rowNum} (${sheetName}) matched "${entry.metric.name}"`;
                      break;
                    }
                  }
                }
              }
            }

            if (matchedMetric) {
              const mId = String(matchedMetric._id);
              const val = extractNumericFromRow(row.cells, skipCompact);
              const existing = bestByMetricId.get(mId);
              if (!existing || (existing.suggestedValue === null && val !== null)) {
                bestByMetricId.set(mId, {
                  metric: matchedMetric,
                  score: 30,
                  mappingMethod: 'auto_code',
                  matchConfidence: 'high',
                  matchReason,
                  suggestedValue: val,
                  segmentLabel: `Sheet: ${sheetName} · Row ${row.rowNum}`
                });
                sheetMatches++;
              }
            }
          }

          // Sheet-level fallback only if no row matched in this sheet
          if (sheetMatches === 0) {
            const segHits = analyzeDocumentForKpis({
              filename: file.originalname,
              segments: [{ label: `Sheet: ${sheetName}`, text: sheetText }],
              fullText: sheetText,
              metrics,
              learnedRules
            });
            if (segHits.length > 0) {
              const top = segHits[0];
              const mId = String(top.metric._id);
              if (!bestByMetricId.has(mId)) {
                bestByMetricId.set(mId, top);
              }
            }
          }
        }

        fullText = sheetSegments.map((s) => s.text).join('\n\n').slice(0, MAX_TOTAL_CHARS);
      } catch (err) {
        console.warn(`[ExcelPipeline] Failed parsing "${file.originalname}":`, err.message);
      }

      const mappings = Array.from(bestByMetricId.values()).sort((a, b) => b.score - a.score).slice(0, 15);

      return {
        originalIndex,
        tempFileId,
        file,
        fullText,
        pipeline: 'excel_rows',
        status: 'ready',
        usedOcr: false,
        llmUsed: false,
        processingMs: Date.now() - fileStart,
        mappings
      };
    })
  );

  return { results, durationMs: Date.now() - started };
};

// ============================================================================
// PIPELINE 2: DIGITAL PDF / WORD / TXT — DIRECT TEXT EXTRACTION
// ============================================================================
const runDigitalPdfPipeline = async (files, { metrics, learnedRules }) => {
  const started = Date.now();
  const reroutedToOcr = [];

  const processed = await Promise.all(
    files.map(async (item) => {
      const fileStart = Date.now();
      const { file, tempFileId, originalIndex } = item;
      const ext = getExt(file.originalname);
      let fullText = '';
      let segments = [];

      try {
        if (isPdfFile(file)) {
          const parsed = await pdfParse(file.buffer);
          const raw = (parsed.text || '').trim();

          if (raw.replace(/\s+/g, '').length < SCANNED_PDF_MIN_CHARS) {
            reroutedToOcr.push({ ...item, isScannedPdf: true });
            return null;
          }

          const rawPages = raw.includes('\f')
            ? raw.split('\f').map((p) => p.trim()).filter(Boolean)
            : [raw];

          segments = rawPages.slice(0, 10).map((pageText, idx) => ({
            label: rawPages.length > 1 ? `Page ${idx + 1}` : 'Digital PDF',
            text: pageText.slice(0, MAX_SEGMENT_CHARS)
          }));
          fullText = raw.slice(0, MAX_TOTAL_CHARS);
        } else if (ext === '.docx' || (file.mimetype || '').includes('wordprocessingml')) {
          const res = await mammoth.extractRawText({ buffer: file.buffer });
          const raw = (res.value || '').trim();
          fullText = raw.slice(0, MAX_TOTAL_CHARS);
          segments = raw ? [{ label: 'Word Doc', text: raw.slice(0, MAX_SEGMENT_CHARS) }] : [];
        } else {
          const raw = file.buffer.toString('utf8').trim();
          fullText = raw.slice(0, MAX_TOTAL_CHARS);
          segments = raw ? [{ label: 'Text Doc', text: raw.slice(0, MAX_SEGMENT_CHARS) }] : [];
        }
      } catch (err) {
        console.warn(`[DigitalPipeline] Failed on "${file.originalname}":`, err.message);
        if (isPdfFile(file)) {
          reroutedToOcr.push({ ...item, isScannedPdf: true });
          return null;
        }
      }

      const mappings = analyzeDocumentForKpis({
        filename: file.originalname,
        segments,
        fullText,
        metrics,
        learnedRules
      });

      return {
        originalIndex,
        tempFileId,
        file,
        fullText,
        pipeline: 'digital_pdf',
        status: 'ready',
        usedOcr: false,
        llmUsed: false,
        processingMs: Date.now() - fileStart,
        mappings
      };
    })
  );

  return {
    results: processed.filter(Boolean),
    reroutedToOcr,
    durationMs: Date.now() - started
  };
};

// ============================================================================
// PIPELINE 3: SCANNED PDFs & IMAGES — WARM WORKER POOL + EARLY STOP
// ============================================================================
const renderScannedPdfToPngBuffers = async (pdfBuffer) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'esg-ocr-'));
  const pdfPath = path.join(tmpDir, 'input.pdf');
  const outPrefix = path.join(tmpDir, 'page');

  try {
    fs.writeFileSync(pdfPath, pdfBuffer);
    await execFileAsync('pdftoppm', ['-png', '-r', '130', '-f', '1', '-l', '3', pdfPath, outPrefix], {
      timeout: 15000
    });

    const pngFiles = fs
      .readdirSync(tmpDir)
      .filter((f) => f.startsWith('page') && f.endsWith('.png'))
      .sort();

    return pngFiles.map((f) => fs.readFileSync(path.join(tmpDir, f)));
  } catch (err) {
    console.warn('[OcrPipeline] pdftoppm conversion failed:', err.message);
    return [];
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup
    }
  }
};

const runSingleOcrFile = async (item, { metrics, learnedRules }) => {
  const fileStart = Date.now();
  const { file, tempFileId, originalIndex, isScannedPdf } = item;
  const segments = [];
  let mappings = [];

  try {
    const scheduler = await getWarmOcrScheduler();

    if (isScannedPdf || isPdfFile(file)) {
      const pageBuffers = await renderScannedPdfToPngBuffers(file.buffer);
      // Early-stop optimization: OCR Page 1 first; if high-confidence KPI + value found, skip remaining pages
      if (pageBuffers.length > 0) {
        const { data: p1Data } = await scheduler.addJob('recognize', pageBuffers[0]);
        const p1Text = normalizeOcrText((p1Data?.text || '').trim()).slice(0, MAX_SEGMENT_CHARS);
        if (p1Text) {
          segments.push({ label: 'Scanned PDF · Page 1', text: p1Text });
          const p1Hits = analyzeDocumentForKpis({
            filename: file.originalname,
            segments,
            fullText: p1Text,
            metrics,
            learnedRules
          });
          const hasStrongHit = p1Hits.some((h) => h.matchConfidence === 'high' && h.suggestedValue !== null);
          if (hasStrongHit) {
            mappings = p1Hits;
          } else if (pageBuffers.length > 1) {
            const rest = await Promise.all(
              pageBuffers.slice(1).map((buf, idx) =>
                scheduler
                  .addJob('recognize', buf)
                  .then((r) => ({
                    label: `Scanned PDF · Page ${idx + 2}`,
                    text: normalizeOcrText((r?.data?.text || '').trim()).slice(0, MAX_SEGMENT_CHARS)
                  }))
                  .catch(() => ({ label: `Scanned PDF · Page ${idx + 2}`, text: '' }))
              )
            );
            rest.forEach((seg) => {
              if (seg.text) segments.push(seg);
            });
          }
        }
      }
    } else {
      const { data } = await scheduler.addJob('recognize', file.buffer);
      const txt = normalizeOcrText((data?.text || '').trim()).slice(0, MAX_SEGMENT_CHARS);
      if (txt) {
        segments.push({ label: 'OCR Image', text: txt });
      }
    }
  } catch (err) {
    console.warn(`[OcrPipeline] OCR failed on "${file.originalname}":`, err.message);
  }

  const fullText = segments.map((s) => s.text).join('\n\n').slice(0, MAX_TOTAL_CHARS);

  if (mappings.length === 0) {
    mappings = analyzeDocumentForKpis({
      filename: file.originalname,
      segments,
      fullText,
      metrics,
      learnedRules
    });
  }

  return {
    originalIndex,
    tempFileId,
    file,
    fullText,
    pipeline: 'scanned_ocr',
    status: 'ready',
    usedOcr: true,
    llmUsed: false,
    processingMs: Date.now() - fileStart,
    mappings
  };
};

// ============================================================================
// OPTIMIZATION #4: LOCAL-FIRST HYBRID + SINGLE BATCH GROQ LLM REFINEMENT
// ============================================================================
const applyBatchLlmRefinement = async (fileResults, { metrics, shouldCallLlm }) => {
  if (!shouldCallLlm || fileResults.length === 0) return false;

  // Only send files that are unmapped OR only have medium confidence (skip high-confidence exact hits!)
  const ambiguous = fileResults.filter(
    (r) =>
      !r.mappings ||
      r.mappings.length === 0 ||
      r.mappings.every((m) => m.matchConfidence !== 'high')
  );

  if (ambiguous.length === 0) return false;

  const llmMap = await classifyBatchWithLlm({
    docs: ambiguous.map((r) => ({
      tempFileId: r.tempFileId,
      filename: r.file.originalname,
      fullText: r.fullText
    })),
    metrics
  });

  let anyUsed = false;
  for (const r of ambiguous) {
    const llmHits = llmMap.get(r.tempFileId);
    if (Array.isArray(llmHits) && llmHits.length > 0) {
      r.mappings = llmHits;
      r.llmUsed = true;
      anyUsed = true;
    }
  }
  return anyUsed;
};

// ============================================================================
// ORCHESTRATOR: SYNCHRONOUS 3-STAGE (for tests / direct calls)
// ============================================================================
const runThreeStageBulkAnalysis = async ({ files, metrics, learnedRules = [], useLlm = false }) => {
  const totalStart = Date.now();
  const llmStatus = getLlmStatus();
  const shouldCallLlm = Boolean(useLlm) && llmStatus.configured;
  const metricIndex = buildMetricFastIndex(metrics);

  const excelQueue = [];
  const digitalQueue = [];
  const imageOcrQueue = [];

  files.forEach((file, idx) => {
    const item = {
      originalIndex: idx,
      tempFileId: `f_${idx}_${crypto.randomBytes(4).toString('hex')}`,
      file
    };
    if (isExcelFile(file)) excelQueue.push(item);
    else if (isImageFile(file)) imageOcrQueue.push({ ...item, isScannedPdf: false });
    else digitalQueue.push(item);
  });

  const ctx = { metrics, learnedRules, metricIndex };

  // Start ALL 3 tracks immediately in parallel (images don't wait for Excel/PDF!)
  const ocrStart = Date.now();
  const [excelOut, digitalOut, initialImageOcrResults] = await Promise.all([
    runExcelRowPipeline(excelQueue, ctx),
    runDigitalPdfPipeline(digitalQueue, ctx),
    Promise.all(imageOcrQueue.map((item) => runSingleOcrFile(item, ctx)))
  ]);

  // Process any scanned PDFs rerouted from Digital PDF track in parallel via warm pool
  const reroutedOcrResults = await Promise.all(
    digitalOut.reroutedToOcr.map((item) => runSingleOcrFile(item, ctx))
  );
  const ocrResults = [...initialImageOcrResults, ...reroutedOcrResults];
  const ocrDurationMs = ocrResults.length > 0 ? Date.now() - ocrStart : 0;

  const allResults = [...excelOut.results, ...digitalOut.results, ...ocrResults].sort(
    (a, b) => a.originalIndex - b.originalIndex
  );

  // Local-first single-batch Groq/LLM call for ambiguous/unmapped files only
  const anyLlmUsed = await applyBatchLlmRefinement(allResults, { metrics, shouldCallLlm });

  return {
    results: allResults,
    anyLlmUsed,
    llmStatus,
    pipelineSummary: {
      excelCount: excelOut.results.length,
      digitalPdfCount: digitalOut.results.length,
      scannedOcrCount: ocrResults.length,
      timingsMs: {
        excel: excelOut.durationMs,
        digitalPdf: digitalOut.durationMs,
        scannedOcr: ocrDurationMs,
        total: Date.now() - totalStart
      }
    }
  };
};

module.exports = {
  runThreeStageBulkAnalysis,
  runExcelRowPipeline,
  runDigitalPdfPipeline,
  runSingleOcrFile,
  applyBatchLlmRefinement,
  buildMetricFastIndex,
  isExcelFile,
  isImageFile,
  isPdfFile
};
