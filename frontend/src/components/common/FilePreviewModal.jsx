import React, { useState, useEffect } from 'react';
import {
  X,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  Loader2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  AlertCircle,
  Eye
} from 'lucide-react';
import api from '../../services/api';

const formatBytes = (bytes) => {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const parseCsvRows = (text, maxRows = 250) => {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
      if (rows.length >= maxRows) break;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      if (rows.length >= maxRows) break;
    } else {
      field += ch;
    }
  }

  if (rows.length < maxRows && (field.length > 0 || row.length > 0)) {
    row.push(field);
    rows.push(row);
  }

  return rows;
};

const detectKind = (fileName = '', mimeType = '') => {
  const lower = fileName.toLowerCase();
  const mime = (mimeType || '').toLowerCase();

  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp)$/.test(lower)) return 'image';
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.csv') || mime === 'text/csv') return 'csv';
  if (/\.(xlsx|xls)$/.test(lower) || mime.includes('spreadsheet') || mime.includes('excel')) return 'excel';
  if (/\.(docx|doc)$/.test(lower) || mime.includes('wordprocessingml') || mime === 'application/msword') return 'word';
  if (mime.startsWith('text/') || /\.(txt|json|xml|md|log)$/.test(lower)) return 'text';
  return 'other';
};

const FilePreviewModal = ({ target, onClose }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewData, setPreviewData] = useState(null); // { mode: 'image'|'pdf'|'spreadsheet'|'text'|'unsupported', ... }
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [zoom, setZoom] = useState(1);

  const fileName = target?.fileName || target?.localFile?.name || target?.evidence?.originalName || 'Document';
  const fileSize = target?.localFile?.size ?? target?.evidence?.fileSize ?? null;
  const mimeType = target?.localFile?.type || target?.evidence?.mimeType || '';
  const kind = detectKind(fileName, mimeType);

  useEffect(() => {
    if (!target) return;

    let objectUrl = null;
    let cancelled = false;

    const loadPreview = async () => {
      try {
        setLoading(true);
        setError('');
        setPreviewData(null);
        setActiveSheetIdx(0);
        setZoom(1);

        const localFile = target.localFile;
        const evidence = target.evidence;

        if (kind === 'image' || kind === 'pdf') {
          if (localFile) {
            objectUrl = URL.createObjectURL(localFile);
          } else if (evidence?._id) {
            const res = await api.get(`/evidence/${evidence._id}/download?inline=1`, {
              responseType: 'blob'
            });
            const blob = new Blob([res.data], {
              type: mimeType || res.headers['content-type'] || (kind === 'pdf' ? 'application/pdf' : 'image/png')
            });
            objectUrl = URL.createObjectURL(blob);
          } else {
            throw new Error('File source is unavailable for inline preview.');
          }

          if (!cancelled) {
            setPreviewData({ mode: kind, url: objectUrl });
          }
          return;
        }

        if (kind === 'csv') {
          let rawText = '';
          if (localFile) {
            rawText = await localFile.text();
          } else if (evidence?._id) {
            const res = await api.get(`/evidence/${evidence._id}/preview`);
            rawText = res.data?.data?.content || '';
          } else {
            throw new Error('File source is unavailable for inline preview.');
          }

          const rows = parseCsvRows(rawText, 250);
          if (!cancelled) {
            setPreviewData({
              mode: 'spreadsheet',
              sheets: [{ name: 'CSV Data', rows, totalRows: rows.length, truncated: rows.length >= 250 }]
            });
          }
          return;
        }

        if (kind === 'text') {
          let rawText = '';
          if (localFile) {
            rawText = await localFile.text();
          } else if (evidence?._id) {
            const res = await api.get(`/evidence/${evidence._id}/preview`);
            rawText = res.data?.data?.content || '';
          } else {
            throw new Error('File source is unavailable for inline preview.');
          }

          if (!cancelled) {
            setPreviewData({ mode: 'text', content: rawText });
          }
          return;
        }

        if (kind === 'excel' || kind === 'word') {
          let res;
          if (localFile) {
            const fd = new FormData();
            fd.append('file', localFile);
            res = await api.post('/evidence/preview-file', fd, {
              headers: { 'Content-Type': 'multipart/form-data' }
            });
          } else if (evidence?._id) {
            res = await api.get(`/evidence/${evidence._id}/preview`);
          } else {
            throw new Error('File source is unavailable for inline preview.');
          }

          const data = res.data?.data;
          if (!cancelled) {
            if (data?.type === 'spreadsheet') {
              setPreviewData({ mode: 'spreadsheet', sheets: data.sheets || [] });
            } else if (data?.type === 'text') {
              setPreviewData({ mode: 'text', content: data.content || '' });
            } else {
              setPreviewData({
                mode: 'unsupported',
                message: data?.message || 'Inline preview is not supported for this document format.'
              });
            }
          }
          return;
        }

        if (!cancelled) {
          setPreviewData({
            mode: 'unsupported',
            message: 'Inline preview is not available for this file type.'
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || err.message || 'Unable to load file preview');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadPreview();

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [target, kind, mimeType]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const HeaderIcon =
    kind === 'image' ? ImageIcon : kind === 'excel' || kind === 'csv' ? FileSpreadsheet : FileText;

  return (
    <div
      className="fixed inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 z-50"
      onClick={onClose}
    >
      <div
        className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-5xl h-[88vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-5 py-3.5 bg-[var(--surface-container)] border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--primary-light)] text-[var(--primary)] flex items-center justify-center shrink-0">
              <HeaderIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[var(--text-main)] truncate" title={fileName}>
                  {fileName}
                </h3>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1 shrink-0">
                  <Eye className="w-3 h-3" />
                  Preview
                </span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-2">
                <span>{target.localFile ? 'Pending local attachment' : 'Stored in Evidence Vault'}</span>
                {fileSize !== null && <span>· {formatBytes(fileSize)}</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {previewData?.mode === 'image' && (
              <div className="flex items-center gap-1 mr-2 bg-[var(--surface)] border border-[var(--border)] rounded-lg p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))}
                  className="p-1 rounded hover:bg-[var(--surface-container)] text-[var(--text-main)]"
                  title="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 font-mono text-[11px] font-semibold text-[var(--text-main)] min-w-[44px] text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
                  className="p-1 rounded hover:bg-[var(--surface-container)] text-[var(--text-main)]"
                  title="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="p-1 rounded hover:bg-[var(--surface-container)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
                  title="Reset zoom"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-high)] transition-colors"
              title="Close preview (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 min-h-0 bg-[var(--background)] overflow-hidden flex flex-col">
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--primary)]" />
              <span>Preparing inline preview...</span>
            </div>
          ) : error ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-xs text-[var(--text-muted)]">
              <AlertCircle className="w-8 h-8 text-red-500 mb-2" />
              <p className="font-semibold text-[var(--text-main)]">Could not preview this file</p>
              <p className="mt-1 max-w-md">{error}</p>
            </div>
          ) : previewData?.mode === 'pdf' ? (
            <iframe
              src={previewData.url}
              title={fileName}
              className="w-full h-full border-0 bg-white"
            />
          ) : previewData?.mode === 'image' ? (
            <div className="flex-1 overflow-auto flex items-center justify-center p-6 bg-slate-900/5">
              <img
                src={previewData.url}
                alt={fileName}
                style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                className="max-w-full max-h-full object-contain rounded-lg shadow-md transition-transform duration-150"
              />
            </div>
          ) : previewData?.mode === 'spreadsheet' ? (
            <div className="flex-1 flex flex-col min-h-0">
              {previewData.sheets.length > 1 && (
                <div className="px-4 py-2 bg-[var(--surface)] border-b border-[var(--border)] flex items-center gap-1.5 overflow-x-auto shrink-0">
                  {previewData.sheets.map((s, idx) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => setActiveSheetIdx(idx)}
                      className={`px-3 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        activeSheetIdx === idx
                          ? 'bg-[var(--primary)] text-white'
                          : 'bg-[var(--surface-container)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      {s.name} ({s.totalRows})
                    </button>
                  ))}
                </div>
              )}

              {(() => {
                const sheet = previewData.sheets[activeSheetIdx];
                const rows = sheet?.rows || [];
                if (rows.length === 0) {
                  return (
                    <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)]">
                      This sheet is empty.
                    </div>
                  );
                }

                const headerRow = rows[0] || [];
                const bodyRows = rows.slice(1);
                const colCount = Math.max(headerRow.length, ...bodyRows.map((r) => r.length));

                return (
                  <div className="flex-1 overflow-auto bg-[var(--surface)]">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 z-10 bg-[var(--surface-container)]">
                        <tr className="border-b border-[var(--border)]">
                          <th className="py-2 px-3 text-[10px] font-mono text-[var(--text-muted)] border-r border-[var(--border)] w-10 text-center">
                            #
                          </th>
                          {Array.from({ length: colCount }).map((_, ci) => (
                            <th
                              key={ci}
                              className="py-2 px-3 text-[11px] font-bold text-[var(--text-main)] border-r border-[var(--border)] whitespace-nowrap"
                            >
                              {headerRow[ci] || `Col ${ci + 1}`}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {bodyRows.map((r, ri) => (
                          <tr key={ri} className="hover:bg-[var(--surface-container)]/50">
                            <td className="py-1.5 px-3 text-[10px] font-mono text-[var(--text-muted)] border-r border-[var(--border)] text-center bg-[var(--surface-container)]/30">
                              {ri + 2}
                            </td>
                            {Array.from({ length: colCount }).map((_, ci) => (
                              <td
                                key={ci}
                                className="py-1.5 px-3 text-[11px] text-[var(--text-main)] border-r border-[var(--border)] whitespace-nowrap max-w-[320px] truncate"
                                title={r[ci] || ''}
                              >
                                {r[ci] ?? ''}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {sheet.truncated && (
                      <div className="px-4 py-2 text-[11px] text-[var(--text-muted)] bg-[var(--surface-container)] border-t border-[var(--border)]">
                        Showing first {rows.length} of {sheet.totalRows} rows.
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : previewData?.mode === 'text' ? (
            <div className="flex-1 overflow-auto p-6">
              <pre className="max-w-4xl mx-auto p-6 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] whitespace-pre-wrap break-words font-mono leading-relaxed shadow-xs">
                {previewData.content || '(Empty document)'}
              </pre>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-xs text-[var(--text-muted)]">
              <FileText className="w-10 h-10 opacity-40 mb-2" />
              <p className="font-semibold text-[var(--text-main)]">{fileName}</p>
              <p className="mt-1 max-w-md">
                {previewData?.message || 'Inline preview is not available for this file format.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FilePreviewModal;
