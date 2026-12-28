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

const { analyzeDocumentForKpis, extractSuggestedValue } = require('./evidenceMapper');
const { getLlmStatus, classifyDocumentWithLlm } = require('./llmEvidenceClassifier');

const execFileAsync = promisify(execFile);

const EXCEL_EXTS = ['.xlsx', '.xls', '.csv'];
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];
const SCANNED_PDF_MIN_CHARS = 40;
const MAX_SEGMENT_CHARS = 6000;
const MAX_TOTAL_CHARS = 18000;

const getExt = (name = '') => path.extname(name.toLowerCase());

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

/**
 * Extracts a numeric cell value from a spreadsheet row (ignoring year-like numbers 2000..2035 if other numbers exist).
 */
const extractNumericFromRow = (rowCells) => {
  const candidates = [];
  for (const raw of rowCells) {
    if (raw === null || raw === undefined || raw === '') continue;
    if (typeof raw === 'number' && !isNaN(raw)) {
      candidates.push(raw);
      continue;
    }
    const str = String(raw).trim();
    // Match plain numbers or numbers with commas / trailing unit e.g. "45,200" or "45,200 kWh"
    const m = str.match(/^([+-]?[\d,]+(?:\.\d+)?)(?:\s*(?:kwh|mwh|tco2e|mt\s*co2e|m3|m³|tonnes?|kg|%|hours?|hrs))?$/i);
    if (m) {
      const val = parseFloat(m[1].replace(/,/g, ''));
      if (!isNaN(val)) candidates.push(val);
    }
  }
  if (candidates.length === 0) return null;
  // Prefer non-year numbers if multiple exist
  const nonYear = candidates.filter(v => !(Number.isInteger(v) && v >= 2000 && v <= 2035));
  return nonYear.length > 0 ? nonYear[nonYear.length - 1] : candidates[candidates.length - 1];
};

// ============================================================================
// PIPELINE 1: EXCEL / CSV — FAST ROW-LEVEL EXTRACTION
// ============================================================================
const runExcelRowPipeline = async (files, { metrics, learnedRules, shouldCallLlm }) => {
  const started = Date.now();
  const results = [];

  for (const item of files) {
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
          .filter(r => r.cells.some(c => String(c).trim() !== ''));

        const sheetText = [
          `Sheet: ${sheetName}`,
          ...nonEmptyRows.slice(0, 150).map(r => r.cells.map(c => String(c).trim()).filter(Boolean).join(' | '))
        ].join('\n');

        sheetSegments.push({ label: `Sheet: ${sheetName}`, text: sheetText.slice(0, MAX_SEGMENT_CHARS) });

        // Row-by-row fast KPI matching (first 200 non-empty rows per sheet)
        for (const row of nonEmptyRows.slice(0, 200)) {
          const rowText = row.cells.map(c => String(c).trim()).filter(Boolean).join(' ');
          if (rowText.length < 4) continue;

          const rowHits = analyzeDocumentForKpis({
            filename: `${file.originalname} ${sheetName}`,
            segments: [{ label: `Sheet: ${sheetName} · Row ${row.rowNum}`, text: rowText }],
            fullText: rowText,
            metrics,
            learnedRules
          });

          if (rowHits.length > 0) {
            const top = rowHits[0];
            const mId = String(top.metric._id);
            const rowNumVal = extractNumericFromRow(row.cells);
            const finalVal = rowNumVal !== null ? rowNumVal : top.suggestedValue;

            const existing = bestByMetricId.get(mId);
            if (!existing || top.score > existing.score || (existing.suggestedValue === null && finalVal !== null)) {
              bestByMetricId.set(mId, {
                ...top,
                suggestedValue: finalVal,
                segmentLabel: `Sheet: ${sheetName} · Row ${row.rowNum}`
              });
            }
          }
        }
      }

      fullText = sheetSegments.map(s => s.text).join('\n\n').slice(0, MAX_TOTAL_CHARS);
    } catch (err) {
      console.warn(`[ExcelPipeline] Failed parsing "${file.originalname}":`, err.message);
    }

    let mappings = Array.from(bestByMetricId.values()).sort((a, b) => b.score - a.score).slice(0, 15);
    let llmUsed = false;

    // Optional LLM refinement when toggled ON and row extraction found nothing (or unstructured sheet)
    if (shouldCallLlm && mappings.length === 0 && fullText) {
      const llmHits = await classifyDocumentWithLlm({ filename: file.originalname, fullText, metrics });
      if (Array.isArray(llmHits) && llmHits.length > 0) {
        mappings = llmHits;
        llmUsed = true;
      }
    }

    // Sheet-level fallback if row-level found nothing
    if (mappings.length === 0 && sheetSegments.length > 0) {
      mappings = analyzeDocumentForKpis({
        filename: file.originalname,
        segments: sheetSegments,
        fullText,
        metrics,
        learnedRules
      });
    }

    results.push({
      originalIndex,
      tempFileId,
      file,
      fullText,
      pipeline: 'excel_rows',
      usedOcr: false,
      llmUsed,
      mappings
    });
  }

  return { results, durationMs: Date.now() - started };
};

// ============================================================================
// PIPELINE 2: DIGITAL PDF / WORD / TXT — DIRECT TEXT EXTRACTION
// ============================================================================
const runDigitalPdfPipeline = async (files, { metrics, learnedRules, shouldCallLlm }) => {
  const started = Date.now();
  const reroutedToOcr = [];

  const processed = await Promise.all(
    files.map(async (item) => {
      const { file, tempFileId, originalIndex } = item;
      const ext = getExt(file.originalname);
      let fullText = '';
      let segments = [];

      try {
        if (isPdfFile(file)) {
          const parsed = await pdfParse(file.buffer);
          const raw = (parsed.text || '').trim();

          // Detect scanned PDF (too little selectable text) -> reroute to Pipeline 3 (OCR)
          if (raw.replace(/\s+/g, '').length < SCANNED_PDF_MIN_CHARS) {
            reroutedToOcr.push({ ...item, isScannedPdf: true });
            return null;
          }

          const rawPages = raw.includes('\f')
            ? raw.split('\f').map(p => p.trim()).filter(Boolean)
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

      let mappings = [];
      let llmUsed = false;

      if (shouldCallLlm) {
        const llmHits = await classifyDocumentWithLlm({ filename: file.originalname, fullText, metrics });
        if (Array.isArray(llmHits) && llmHits.length > 0) {
          mappings = llmHits;
          llmUsed = true;
        }
      }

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
        pipeline: 'digital_pdf',
        usedOcr: false,
        llmUsed,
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
// PIPELINE 3: SCANNED PDFs & IMAGES — REUSABLE TESSERACT OCR PIPELINE
// ============================================================================
const renderScannedPdfToPngBuffers = async (pdfBuffer) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'esg-ocr-'));
  const pdfPath = path.join(tmpDir, 'input.pdf');
  const outPrefix = path.join(tmpDir, 'page');

  try {
    fs.writeFileSync(pdfPath, pdfBuffer);
    // Render up to first 3 pages at 150 DPI for fast, legible OCR
    await execFileAsync('pdftoppm', ['-png', '-r', '150', '-f', '1', '-l', '3', pdfPath, outPrefix], {
      timeout: 15000
    });

    const pngFiles = fs
      .readdirSync(tmpDir)
      .filter(f => f.startsWith('page') && f.endsWith('.png'))
      .sort();

    return pngFiles.map(f => fs.readFileSync(path.join(tmpDir, f)));
  } catch (err) {
    console.warn('[OcrPipeline] pdftoppm conversion failed:', err.message);
    return [];
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }
};

const runOcrPipeline = async (files, { metrics, learnedRules, shouldCallLlm }) => {
  const started = Date.now();
  if (!files || files.length === 0) {
    return { results: [], durationMs: 0 };
  }

  // Reuse a SINGLE Tesseract worker across the entire OCR batch (3-5x faster than per-file workers)
  let worker = null;
  const results = [];

  try {
    worker = await Tesseract.createWorker('eng');

    for (const item of files) {
      const { file, tempFileId, originalIndex, isScannedPdf } = item;
      const segments = [];

      try {
        if (isScannedPdf || isPdfFile(file)) {
          const pageBuffers = await renderScannedPdfToPngBuffers(file.buffer);
          for (let pIdx = 0; pIdx < pageBuffers.length; pIdx++) {
            const { data } = await worker.recognize(pageBuffers[pIdx]);
            const txt = (data?.text || '').trim();
            if (txt) {
              segments.push({
                label: `Scanned PDF · Page ${pIdx + 1}`,
                text: txt.slice(0, MAX_SEGMENT_CHARS)
              });
            }
          }
        } else {
          const { data } = await worker.recognize(file.buffer);
          const txt = (data?.text || '').trim();
          if (txt) {
            segments.push({
              label: 'OCR Image',
              text: txt.slice(0, MAX_SEGMENT_CHARS)
            });
          }
        }
      } catch (err) {
        console.warn(`[OcrPipeline] OCR failed on "${file.originalname}":`, err.message);
      }

      const fullText = segments.map(s => s.text).join('\n\n').slice(0, MAX_TOTAL_CHARS);
      let mappings = [];
      let llmUsed = false;

      if (shouldCallLlm && fullText) {
        const llmHits = await classifyDocumentWithLlm({ filename: file.originalname, fullText, metrics });
        if (Array.isArray(llmHits) && llmHits.length > 0) {
          mappings = llmHits;
          llmUsed = true;
        }
      }

      if (mappings.length === 0) {
        mappings = analyzeDocumentForKpis({
          filename: file.originalname,
          segments,
          fullText,
          metrics,
          learnedRules
        });
      }

      results.push({
        originalIndex,
        tempFileId,
        file,
        fullText,
        pipeline: 'scanned_ocr',
        usedOcr: true,
        llmUsed,
        mappings
      });
    }
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }

  return { results, durationMs: Date.now() - started };
};

// ============================================================================
// ORCHESTRATOR: PARTITION INTO 3 SPECIALIZED PIPELINES & RUN IN PARALLEL
// ============================================================================
const runThreeStageBulkAnalysis = async ({ files, metrics, learnedRules = [], useLlm = false }) => {
  const totalStart = Date.now();
  const llmStatus = getLlmStatus();
  const shouldCallLlm = Boolean(useLlm) && llmStatus.configured;

  const excelQueue = [];
  const digitalQueue = [];
  const ocrQueue = [];

  files.forEach((file, idx) => {
    const item = {
      originalIndex: idx,
      tempFileId: `f_${idx}_${crypto.randomBytes(4).toString('hex')}`,
      file
    };
    if (isExcelFile(file)) {
      excelQueue.push(item);
    } else if (isImageFile(file)) {
      ocrQueue.push({ ...item, isScannedPdf: false });
    } else {
      digitalQueue.push(item);
    }
  });

  const ctx = { metrics, learnedRules, shouldCallLlm };

  // Run fast Excel Row Pipeline and Digital PDF Pipeline concurrently
  const [excelOut, digitalOut] = await Promise.all([
    runExcelRowPipeline(excelQueue, ctx),
    runDigitalPdfPipeline(digitalQueue, ctx)
  ]);

  // Combine images + any scanned PDFs detected during Digital PDF inspection -> OCR Pipeline
  const combinedOcrQueue = [...ocrQueue, ...digitalOut.reroutedToOcr];
  const ocrOut = await runOcrPipeline(combinedOcrQueue, ctx);

  // Merge all 3 pipelines back in original upload order
  const allResults = [...excelOut.results, ...digitalOut.results, ...ocrOut.results].sort(
    (a, b) => a.originalIndex - b.originalIndex
  );

  return {
    results: allResults,
    anyLlmUsed: allResults.some(r => r.llmUsed),
    llmStatus,
    pipelineSummary: {
      excelCount: excelOut.results.length,
      digitalPdfCount: digitalOut.results.length,
      scannedOcrCount: ocrOut.results.length,
      timingsMs: {
        excel: excelOut.durationMs,
        digitalPdf: digitalOut.durationMs,
        scannedOcr: ocrOut.durationMs,
        total: Date.now() - totalStart
      }
    }
  };
};

module.exports = { runThreeStageBulkAnalysis };
