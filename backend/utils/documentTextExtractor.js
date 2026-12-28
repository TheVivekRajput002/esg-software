const pdfParse = require('pdf-parse');
const XLSX = require('xlsx');
const mammoth = require('mammoth');
const Tesseract = require('tesseract.js');

const MAX_SEGMENT_CHARS = 6000;
const MAX_TOTAL_CHARS = 18000;

/**
 * Extracts structured text segments from an uploaded file buffer:
 *  - PDF: page/section segments via pdf-parse
 *  - Excel (.xlsx, .xls): one segment per worksheet
 *  - Word (.docx): full document text via mammoth
 *  - CSV / TXT / JSON / MD: plain text
 *  - Images (.png, .jpg, .jpeg, .webp): local OCR via tesseract.js
 *
 * Returns: { fullText: string, segments: Array<{ label: string, text: string }>, usedOcr: boolean }
 */
const extractDocumentSegments = async (file) => {
  if (!file || !file.buffer) {
    return { fullText: '', segments: [], usedOcr: false };
  }

  const name = (file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  try {
    // 1. PDF Documents
    if (name.endsWith('.pdf') || mime.includes('pdf')) {
      const parsed = await pdfParse(file.buffer);
      const raw = (parsed.text || '').trim();
      if (!raw) {
        return { fullText: '', segments: [], usedOcr: false };
      }

      // Split by form feed (\f) or double newlines into logical page/section segments
      const rawPages = raw.includes('\f')
        ? raw.split('\f').map(p => p.trim()).filter(Boolean)
        : [raw];

      const segments = rawPages.slice(0, 8).map((pageText, idx) => ({
        label: rawPages.length > 1 ? `Page ${idx + 1}` : 'Document',
        text: pageText.slice(0, MAX_SEGMENT_CHARS)
      }));

      return {
        fullText: raw.slice(0, MAX_TOTAL_CHARS),
        segments,
        usedOcr: false
      };
    }

    // 2. Excel / Spreadsheets (.xlsx, .xls) — one segment per sheet for multi-KPI detection
    if (
      name.endsWith('.xlsx') ||
      name.endsWith('.xls') ||
      mime.includes('spreadsheet') ||
      mime.includes('excel')
    ) {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' });
      const sheetNames = (workbook.SheetNames || []).slice(0, 8);
      const segments = [];

      for (const sheetName of sheetNames) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) continue;
        const csv = XLSX.utils.sheet_to_csv(sheet);
        const trimmed = csv.split('\n').slice(0, 140).join('\n').trim();
        if (trimmed) {
          segments.push({
            label: `Sheet: ${sheetName}`,
            text: `Sheet: ${sheetName}\n${trimmed}`.slice(0, MAX_SEGMENT_CHARS)
          });
        }
      }

      return {
        fullText: segments.map(s => s.text).join('\n\n').slice(0, MAX_TOTAL_CHARS),
        segments,
        usedOcr: false
      };
    }

    // 3. Word Documents (.docx)
    if (name.endsWith('.docx') || mime.includes('wordprocessingml')) {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      const raw = (result.value || '').trim();
      return {
        fullText: raw.slice(0, MAX_TOTAL_CHARS),
        segments: raw ? [{ label: 'Document', text: raw.slice(0, MAX_SEGMENT_CHARS) }] : [],
        usedOcr: false
      };
    }

    // 4. Plain Text / CSV / JSON / Markdown
    if (
      name.endsWith('.csv') ||
      name.endsWith('.txt') ||
      name.endsWith('.md') ||
      name.endsWith('.json') ||
      mime.startsWith('text/')
    ) {
      const raw = file.buffer.toString('utf8').trim();
      return {
        fullText: raw.slice(0, MAX_TOTAL_CHARS),
        segments: raw ? [{ label: 'Document', text: raw.slice(0, MAX_SEGMENT_CHARS) }] : [],
        usedOcr: false
      };
    }

    // 5. Images (.png, .jpg, .jpeg, .webp) — Local OCR via tesseract.js
    if (
      name.endsWith('.png') ||
      name.endsWith('.jpg') ||
      name.endsWith('.jpeg') ||
      name.endsWith('.webp') ||
      mime.startsWith('image/')
    ) {
      const ocrResult = await Tesseract.recognize(file.buffer, 'eng', {
        logger: () => {} // suppress verbose progress logs
      });
      const raw = (ocrResult?.data?.text || '').trim();
      return {
        fullText: raw.slice(0, MAX_TOTAL_CHARS),
        segments: raw ? [{ label: 'OCR Image', text: raw.slice(0, MAX_SEGMENT_CHARS) }] : [],
        usedOcr: true
      };
    }

    return { fullText: '', segments: [], usedOcr: false };
  } catch (err) {
    console.warn(`[DocumentTextExtractor] Failed on "${file.originalname}":`, err.message);
    return { fullText: '', segments: [], usedOcr: false };
  }
};

// Backwards-compatible helper returning flat text string
const extractDocumentText = async (file) => {
  const { fullText } = await extractDocumentSegments(file);
  return fullText;
};

module.exports = { extractDocumentSegments, extractDocumentText };
