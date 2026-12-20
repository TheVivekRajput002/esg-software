const pdfParse = require('pdf-parse');
const XLSX = require('xlsx');
const mammoth = require('mammoth');

const MAX_EXTRACTED_CHARS = 15000;

/**
 * Extracts plain text from an uploaded file buffer (PDF, Excel, CSV, Word DOCX, TXT).
 * Never throws — returns empty string if file type is binary/unsupported or corrupted.
 */
const extractDocumentText = async (file) => {
  if (!file || !file.buffer) return '';

  const name = (file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  try {
    // 1. PDF Documents
    if (name.endsWith('.pdf') || mime.includes('pdf')) {
      const parsed = await pdfParse(file.buffer);
      return (parsed.text || '').slice(0, MAX_EXTRACTED_CHARS);
    }

    // 2. Excel / Spreadsheets (.xlsx, .xls)
    if (
      name.endsWith('.xlsx') ||
      name.endsWith('.xls') ||
      mime.includes('spreadsheet') ||
      mime.includes('excel')
    ) {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' });
      const chunks = [];
      const sheetNames = (workbook.SheetNames || []).slice(0, 5);
      for (const sheetName of sheetNames) {
        chunks.push(`Sheet: ${sheetName}`);
        const sheet = workbook.Sheets[sheetName];
        if (sheet) {
          const csv = XLSX.utils.sheet_to_csv(sheet);
          const lines = csv.split('\n').slice(0, 120).join('\n');
          chunks.push(lines);
        }
      }
      return chunks.join('\n').slice(0, MAX_EXTRACTED_CHARS);
    }

    // 3. Word Documents (.docx)
    if (
      name.endsWith('.docx') ||
      mime.includes('wordprocessingml')
    ) {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      return (result.value || '').slice(0, MAX_EXTRACTED_CHARS);
    }

    // 4. Plain Text / CSV / JSON / Markdown
    if (
      name.endsWith('.csv') ||
      name.endsWith('.txt') ||
      name.endsWith('.md') ||
      name.endsWith('.json') ||
      mime.startsWith('text/')
    ) {
      return file.buffer.toString('utf8').slice(0, MAX_EXTRACTED_CHARS);
    }

    return '';
  } catch (err) {
    console.warn(`[DocumentTextExtractor] Failed to extract text from "${file.originalname}":`, err.message);
    return '';
  }
};

module.exports = { extractDocumentText };
