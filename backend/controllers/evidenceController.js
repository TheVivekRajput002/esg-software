const mongoose = require('mongoose');
const crypto = require('crypto');
const { Readable } = require('stream');
const XLSX = require('xlsx');
const mammoth = require('mammoth');
const Evidence = require('../models/Evidence');
const EvidenceMappingRule = require('../models/EvidenceMappingRule');
const EsgMetric = require('../models/EsgMetric');
const EsgData = require('../models/EsgData');
const ReportingPeriod = require('../models/ReportingPeriod');
const Organization = require('../models/Organization');
const {
  autoMapFilenameToMetric,
  analyzeDocumentForKpis,
  extractLearningSignals
} = require('../utils/evidenceMapper');
const { extractDocumentSegments, extractDocumentText } = require('../utils/documentTextExtractor');
const { getLlmStatus, classifyDocumentWithLlm } = require('../utils/llmEvidenceClassifier');
const {
  runThreeStageBulkAnalysis,
  runExcelRowPipeline,
  runDigitalPdfPipeline,
  runSingleOcrFile,
  applyBatchLlmRefinement,
  buildMetricFastIndex,
  isExcelFile,
  isImageFile
} = require('../utils/bulkPipelines');
const { logAuditAction } = require('../utils/auditLogger');

// In-memory 15-minute staging cache for two-phase Bulk Analyze -> Review -> Confirm
const STAGING_TTL_MS = 15 * 60 * 1000;
const stagingCache = new Map();

const purgeExpiredStaging = () => {
  const now = Date.now();
  for (const [id, entry] of stagingCache.entries()) {
    if (now - entry.createdAt > STAGING_TTL_MS) {
      stagingCache.delete(id);
    }
  }
};

// Scope candidate KPIs to organization's adopted standards (+ custom org metrics)
const getScopedCandidateMetrics = async (orgId) => {
  const allActive = await EsgMetric.find({ status: 'active' }).populate('categoryId', 'name code');
  if (!orgId) return allActive;

  const org = await Organization.findById(orgId).select('adoptedStandards');
  const adopted = Array.isArray(org?.adoptedStandards) ? org.adoptedStandards : [];
  if (adopted.length === 0) return allActive;

  const adoptedSet = new Set(adopted);
  const scoped = allActive.filter(m => !m.standardId || adoptedSet.has(m.standardId));
  return scoped.length > 0 ? scoped : allActive;
};

const getBucket = () => {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: 'evidence_files'
  });
};

const uploadBufferToGridFS = (file, metadata) => {
  return new Promise((resolve, reject) => {
    const bucket = getBucket();
    const uploadStream = bucket.openUploadStream(file.originalname, {
      contentType: file.mimetype,
      metadata
    });
    const readable = Readable.from(file.buffer);
    readable.pipe(uploadStream);
    uploadStream.on('error', reject);
    uploadStream.on('finish', () => resolve(uploadStream.id));
  });
};

const resolveOrgId = async (req) => {
  if (req.organizationId) return req.organizationId;
  if (req.body?.organizationId) return req.body.organizationId;
  if (req.query?.organizationId && req.query.organizationId !== 'all') return req.query.organizationId;
  const fallbackOrg = await Organization.findOne({ status: 'active' }).select('_id');
  return fallbackOrg ? fallbackOrg._id : null;
};

const resolvePeriod = async (periodId) => {
  if (periodId && mongoose.Types.ObjectId.isValid(periodId)) {
    const p = await ReportingPeriod.findById(periodId);
    if (p) return p;
  }
  return (
    (await ReportingPeriod.findOne({ isCurrent: true })) ||
    (await ReportingPeriod.findOne().sort({ startDate: -1 }))
  );
};

// Sync filename into EsgData.evidenceFiles for matching org/period/metric
const syncEvidenceToEsgData = async (orgId, periodId, metricId, filename, action = 'add') => {
  if (!orgId || !periodId || !metricId || !filename) return;
  if (action === 'add') {
    await EsgData.updateMany(
      { organizationId: orgId, reportingPeriodId: periodId, metricId },
      { $addToSet: { evidenceFiles: filename } }
    );
  } else if (action === 'remove') {
    await EsgData.updateMany(
      { organizationId: orgId, reportingPeriodId: periodId, metricId },
      { $pull: { evidenceFiles: filename } }
    );
  }
};

// @route   GET /api/v1/evidence
const getEvidenceOverview = async (req, res, next) => {
  try {
    const orgId = await resolveOrgId(req);
    const period = await resolvePeriod(req.query.periodId);

    if (!orgId || !period) {
      return res.status(404).json({
        success: false,
        message: 'Organization or Reporting Period not found'
      });
    }

    const [metrics, evidences] = await Promise.all([
      EsgMetric.find({ status: 'active' })
        .populate('categoryId', 'name code color')
        .sort({ isKPI: -1, name: 1 })
        .lean(),
      Evidence.find({
        organizationId: orgId,
        reportingPeriodId: period._id
      })
        .populate('uploadedBy', 'name email')
        .sort({ createdAt: -1 })
        .lean()
    ]);

    const evidenceByMetric = new Map();
    const unmapped = [];

    for (const ev of evidences) {
      if (ev.metricId) {
        const key = String(ev.metricId);
        if (!evidenceByMetric.has(key)) evidenceByMetric.set(key, []);
        evidenceByMetric.get(key).push(ev);
      } else {
        unmapped.push(ev);
      }
    }

    const kpis = metrics.map(m => {
      const docs = evidenceByMetric.get(String(m._id)) || [];
      return {
        ...m,
        evidences: docs,
        evidenceCount: docs.length,
        hasEvidence: docs.length > 0
      };
    });

    const totalKpis = kpis.length;
    const coveredKpis = kpis.filter(k => k.hasEvidence).length;
    const missingKpis = totalKpis - coveredKpis;
    const readinessPercentage = totalKpis > 0 ? Math.round((coveredKpis / totalKpis) * 100) : 0;

    res.json({
      success: true,
      data: {
        period,
        kpis,
        unmapped,
        stats: {
          totalKpis,
          coveredKpis,
          missingKpis,
          totalDocuments: evidences.length,
          unmappedCount: unmapped.length,
          readinessPercentage
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @route   POST /api/v1/evidence/upload
const uploadKpiEvidence = async (req, res, next) => {
  try {
    const orgId = await resolveOrgId(req);
    const { metricId, periodId, notes = '' } = req.body;
    const period = await resolvePeriod(periodId);

    if (!orgId || !period) {
      return res.status(400).json({ success: false, message: 'Organization and Reporting Period are required' });
    }
    if (!metricId || !mongoose.Types.ObjectId.isValid(metricId)) {
      return res.status(400).json({ success: false, message: 'Valid KPI / Metric ID is required' });
    }
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'Please attach at least one evidence document' });
    }

    const metric = await EsgMetric.findById(metricId);
    if (!metric) {
      return res.status(404).json({ success: false, message: 'Target KPI/Metric not found' });
    }

    const createdDocs = [];
    for (const file of req.files) {
      const gridFsFileId = await uploadBufferToGridFS(file, {
        organizationId: String(orgId),
        reportingPeriodId: String(period._id),
        metricId: String(metric._id),
        uploadedBy: String(req.user._id)
      });

      const ev = await Evidence.create({
        organizationId: orgId,
        reportingPeriodId: period._id,
        metricId: metric._id,
        uploadedBy: req.user._id,
        originalName: file.originalname,
        mimeType: file.mimetype || 'application/octet-stream',
        fileSize: file.size,
        gridFsFileId,
        mappingMethod: 'manual',
        matchConfidence: 'high',
        notes
      });

      await syncEvidenceToEsgData(orgId, period._id, metric._id, file.originalname, 'add');
      createdDocs.push(ev);
    }

    await logAuditAction({
      organizationId: orgId,
      actorId: req.user._id,
      resourceType: 'Evidence',
      resourceId: createdDocs[0]._id,
      action: 'UPLOAD_EVIDENCE',
      newValue: {
        metric: metric.name,
        files: createdDocs.map(d => d.originalName)
      },
      reason: `Uploaded ${createdDocs.length} evidence document(s) for ${metric.name}`
    });

    res.status(201).json({
      success: true,
      message: `Uploaded ${createdDocs.length} evidence document(s) to ${metric.name}`,
      data: createdDocs
    });
  } catch (error) {
    next(error);
  }
};

// @route   POST /api/v1/evidence/bulk-upload
const bulkUploadEvidence = async (req, res, next) => {
  try {
    const orgId = await resolveOrgId(req);
    const period = await resolvePeriod(req.body.periodId);

    if (!orgId || !period) {
      return res.status(400).json({ success: false, message: 'Organization and Reporting Period are required' });
    }
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'Please attach one or more documents for bulk upload' });
    }

    const activeMetrics = await EsgMetric.find({ status: 'active' }).populate('categoryId', 'name code');

    const results = [];
    let mappedCount = 0;
    let unmappedCount = 0;

    for (const file of req.files) {
      const extractedText = await extractDocumentText(file);
      const { metric, mappingMethod, matchConfidence, matchReason } = autoMapFilenameToMetric(
        file.originalname,
        activeMetrics,
        extractedText
      );

      const gridFsFileId = await uploadBufferToGridFS(file, {
        organizationId: String(orgId),
        reportingPeriodId: String(period._id),
        metricId: metric ? String(metric._id) : null,
        uploadedBy: String(req.user._id)
      });

      const ev = await Evidence.create({
        organizationId: orgId,
        reportingPeriodId: period._id,
        metricId: metric ? metric._id : null,
        uploadedBy: req.user._id,
        originalName: file.originalname,
        mimeType: file.mimetype || 'application/octet-stream',
        fileSize: file.size,
        gridFsFileId,
        mappingMethod,
        matchConfidence,
        matchReason
      });

      if (metric) {
        mappedCount++;
        await syncEvidenceToEsgData(orgId, period._id, metric._id, file.originalname, 'add');
      } else {
        unmappedCount++;
      }

      results.push({
        evidence: ev,
        mappedMetric: metric ? { _id: metric._id, name: metric.name, standardCode: metric.standardCode } : null,
        mappingMethod,
        matchConfidence,
        matchReason
      });
    }

    await logAuditAction({
      organizationId: orgId,
      actorId: req.user._id,
      resourceType: 'Evidence',
      resourceId: results[0].evidence._id,
      action: 'BULK_UPLOAD_EVIDENCE',
      newValue: {
        totalFiles: req.files.length,
        mappedCount,
        unmappedCount
      },
      reason: `Bulk uploaded ${req.files.length} document(s) (${mappedCount} auto-mapped, ${unmappedCount} unmapped)`
    });

    res.status(201).json({
      success: true,
      message: `Processed ${req.files.length} file(s): ${mappedCount} auto-mapped to KPIs${unmappedCount > 0 ? `, ${unmappedCount} need manual mapping` : ''}.`,
      data: {
        totalFiles: req.files.length,
        mappedCount,
        unmappedCount,
        results
      }
    });
  } catch (error) {
    next(error);
  }
};

// @route   PATCH /api/v1/evidence/:id/map
const mapEvidenceToKpi = async (req, res, next) => {
  try {
    const { metricId } = req.body;
    const ev = await Evidence.findById(req.params.id);
    if (!ev) {
      return res.status(404).json({ success: false, message: 'Evidence document not found' });
    }

    if (req.organizationId && String(ev.organizationId) !== String(req.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const oldMetricId = ev.metricId;
    if (oldMetricId) {
      await syncEvidenceToEsgData(ev.organizationId, ev.reportingPeriodId, oldMetricId, ev.originalName, 'remove');
    }

    if (metricId) {
      const metric = await EsgMetric.findById(metricId);
      if (!metric) {
        return res.status(404).json({ success: false, message: 'Selected KPI not found' });
      }
      ev.metricId = metric._id;
      ev.mappingMethod = 'manual';
      ev.matchConfidence = 'high';
      await ev.save();
      await syncEvidenceToEsgData(ev.organizationId, ev.reportingPeriodId, metric._id, ev.originalName, 'add');
    } else {
      ev.metricId = null;
      ev.mappingMethod = 'unmapped';
      ev.matchConfidence = 'unmapped';
      await ev.save();
    }

    res.json({
      success: true,
      message: metricId ? 'Evidence mapped to KPI successfully' : 'Evidence unmapped',
      data: ev
    });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/evidence/:id/download
const downloadEvidence = async (req, res, next) => {
  try {
    const ev = await Evidence.findById(req.params.id);
    if (!ev) {
      return res.status(404).json({ success: false, message: 'Evidence document not found' });
    }

    if (req.organizationId && String(ev.organizationId) !== String(req.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const bucket = getBucket();
    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', ev.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${encodeURIComponent(ev.originalName)}"`
    );

    const downloadStream = bucket.openDownloadStream(ev.gridFsFileId);
    downloadStream.on('error', (err) => {
      if (!res.headersSent) {
        res.status(404).json({ success: false, message: 'Stored file not found in GridFS' });
      }
    });
    downloadStream.pipe(res);
  } catch (error) {
    next(error);
  }
};

// @route   DELETE /api/v1/evidence/:id
const deleteEvidence = async (req, res, next) => {
  try {
    const ev = await Evidence.findById(req.params.id);
    if (!ev) {
      return res.status(404).json({ success: false, message: 'Evidence document not found' });
    }

    if (req.organizationId && String(ev.organizationId) !== String(req.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    if (ev.metricId) {
      await syncEvidenceToEsgData(ev.organizationId, ev.reportingPeriodId, ev.metricId, ev.originalName, 'remove');
    }

    try {
      const bucket = getBucket();
      await bucket.delete(ev.gridFsFileId);
    } catch (e) {
      // Ignore if GridFS chunk already missing
    }

    await ev.deleteOne();

    res.json({
      success: true,
      message: `Deleted evidence document "${ev.originalName}"`
    });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/evidence/llm-status
const getLlmConfigStatus = async (req, res) => {
  res.json({
    success: true,
    data: getLlmStatus()
  });
};

const formatAnalyzedFile = (item) => ({
  tempFileId: item.tempFileId,
  originalName: item.file.originalname,
  mimeType: item.file.mimetype || 'application/octet-stream',
  fileSize: item.file.size,
  pipeline: item.pipeline,
  status: item.status || 'ready',
  usedOcr: Boolean(item.usedOcr),
  processingMs: item.processingMs || 0,
  extractedPreview: (item.fullText || '').slice(0, 180),
  mappings: (item.mappings || []).map(m => ({
    metricId: String(m.metric._id),
    metricName: m.metric.name,
    standardCode: m.metric.standardCode || '',
    unit: m.metric.unit || '',
    categoryId: m.metric.categoryId?._id ? String(m.metric.categoryId._id) : String(m.metric.categoryId || ''),
    suggestedValue: m.suggestedValue !== undefined ? m.suggestedValue : null,
    mappingMethod: m.mappingMethod,
    matchConfidence: m.matchConfidence,
    matchReason: item.usedOcr ? `[OCR] ${m.matchReason}` : m.matchReason,
    segmentLabel: m.segmentLabel || 'Document'
  }))
});

// @route   POST /api/v1/evidence/bulk-analyze
// Progressive Fast-First Analysis: returns Excel & Digital PDFs immediately (~50ms),
// while Scanned PDF/Image OCR runs in background via persistent warm worker pool.
const bulkAnalyzeEvidence = async (req, res, next) => {
  try {
    purgeExpiredStaging();
    const totalStart = Date.now();
    const orgId = await resolveOrgId(req);
    const period = await resolvePeriod(req.body.periodId);

    if (!orgId || !period) {
      return res.status(400).json({ success: false, message: 'Organization and Reporting Period are required' });
    }
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'Please select one or more documents to analyze' });
    }

    const useLlmRequested = req.body.useLlm === 'true' || req.body.useLlm === true;
    const llmStatus = getLlmStatus();
    const shouldCallLlm = useLlmRequested && llmStatus.configured;

    const [candidateMetrics, learnedRules] = await Promise.all([
      getScopedCandidateMetrics(orgId),
      EvidenceMappingRule.find({ organizationId: orgId }).sort({ hitCount: -1 }).lean()
    ]);

    const metricIndex = buildMetricFastIndex(candidateMetrics);
    const excelQueue = [];
    const digitalQueue = [];
    const imageOcrQueue = [];

    req.files.forEach((file, idx) => {
      const item = {
        originalIndex: idx,
        tempFileId: `f_${idx}_${crypto.randomBytes(4).toString('hex')}`,
        file
      };
      if (isExcelFile(file)) excelQueue.push(item);
      else if (isImageFile(file)) imageOcrQueue.push({ ...item, isScannedPdf: false });
      else digitalQueue.push(item);
    });

    const ctx = { metrics: candidateMetrics, learnedRules, metricIndex };

    // Run fast Excel + Digital PDF pipelines immediately in parallel
    const [excelOut, digitalOut] = await Promise.all([
      runExcelRowPipeline(excelQueue, ctx),
      runDigitalPdfPipeline(digitalQueue, ctx)
    ]);

    const fastResults = [...excelOut.results, ...digitalOut.results];
    const anyFastLlmUsed = await applyBatchLlmRefinement(fastResults, {
      metrics: candidateMetrics,
      shouldCallLlm
    });

    const pendingOcrQueue = [...imageOcrQueue, ...digitalOut.reroutedToOcr];

    const stagingId = crypto.randomBytes(12).toString('hex');
    const stagedFilesMap = new Map();
    const liveAnalyzedMap = new Map();

    // Populate fast results immediately
    for (const item of fastResults) {
      stagedFilesMap.set(item.tempFileId, {
        file: item.file,
        fullText: item.fullText,
        usedOcr: false
      });
      liveAnalyzedMap.set(item.tempFileId, {
        originalIndex: item.originalIndex,
        formatted: formatAnalyzedFile(item)
      });
    }

    // Populate OCR files as 'processing' placeholders so Review Modal opens instantly!
    for (const item of pendingOcrQueue) {
      stagedFilesMap.set(item.tempFileId, {
        file: item.file,
        fullText: '',
        usedOcr: true
      });
      liveAnalyzedMap.set(item.tempFileId, {
        originalIndex: item.originalIndex,
        formatted: {
          tempFileId: item.tempFileId,
          originalName: item.file.originalname,
          mimeType: item.file.mimetype || 'application/octet-stream',
          fileSize: item.file.size,
          pipeline: 'scanned_ocr',
          status: 'processing',
          usedOcr: true,
          processingMs: 0,
          extractedPreview: '',
          mappings: []
        }
      });
    }

    const stagingEntry = {
      createdAt: Date.now(),
      organizationId: String(orgId),
      userId: String(req.user._id),
      periodId: String(period._id),
      files: stagedFilesMap,
      liveAnalyzedMap,
      allDone: pendingOcrQueue.length === 0,
      llmUsed: anyFastLlmUsed,
      pipelineSummary: {
        excelCount: excelOut.results.length,
        digitalPdfCount: digitalOut.results.length,
        scannedOcrCount: pendingOcrQueue.length,
        timingsMs: {
          excel: excelOut.durationMs,
          digitalPdf: digitalOut.durationMs,
          scannedOcr: 0,
          total: Date.now() - totalStart
        }
      }
    };

    stagingCache.set(stagingId, stagingEntry);

    // Kick off OCR + optional single-batch Groq refinement in background (non-blocking!)
    if (pendingOcrQueue.length > 0) {
      const ocrStart = Date.now();
      (async () => {
        try {
          const ocrResults = await Promise.all(
            pendingOcrQueue.map(async (item) => {
              const ocrRes = await runSingleOcrFile(item, ctx);
              // Update this file immediately as soon as its OCR finishes!
              stagedFilesMap.set(ocrRes.tempFileId, {
                file: ocrRes.file,
                fullText: ocrRes.fullText,
                usedOcr: true
              });
              liveAnalyzedMap.set(ocrRes.tempFileId, {
                originalIndex: ocrRes.originalIndex,
                formatted: formatAnalyzedFile(ocrRes)
              });
              return ocrRes;
            })
          );

          // Single-batch Groq refinement for any ambiguous OCR files
          const ocrLlmUsed = await applyBatchLlmRefinement(ocrResults, {
            metrics: candidateMetrics,
            shouldCallLlm
          });
          if (ocrLlmUsed) {
            stagingEntry.llmUsed = true;
            for (const r of ocrResults) {
              liveAnalyzedMap.set(r.tempFileId, {
                originalIndex: r.originalIndex,
                formatted: formatAnalyzedFile(r)
              });
            }
          }

          stagingEntry.pipelineSummary.timingsMs.scannedOcr = Date.now() - ocrStart;
          stagingEntry.pipelineSummary.timingsMs.total = Date.now() - totalStart;
          stagingEntry.allDone = true;
        } catch (err) {
          console.error('[BackgroundOcr] Failed:', err.message);
          stagingEntry.allDone = true;
        }
      })();
    }

    const orderedFiles = Array.from(liveAnalyzedMap.values())
      .sort((a, b) => a.originalIndex - b.originalIndex)
      .map(x => x.formatted);

    res.json({
      success: true,
      data: {
        stagingId,
        periodId: period._id,
        allDone: stagingEntry.allDone,
        llmRequested: useLlmRequested,
        llmConfigured: llmStatus.configured,
        llmUsed: stagingEntry.llmUsed,
        llmProvider: llmStatus.provider,
        llmModel: llmStatus.model,
        candidateKpisCount: candidateMetrics.length,
        pipelineSummary: stagingEntry.pipelineSummary,
        files: orderedFiles
      }
    });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/evidence/bulk-status/:stagingId
// Live polling endpoint for progressive OCR results
const getBulkAnalyzeStatus = async (req, res) => {
  purgeExpiredStaging();
  const staged = stagingCache.get(req.params.stagingId);
  if (!staged) {
    return res.status(404).json({ success: false, message: 'Staging batch not found or expired' });
  }

  const orderedFiles = Array.from(staged.liveAnalyzedMap.values())
    .sort((a, b) => a.originalIndex - b.originalIndex)
    .map(x => x.formatted);

  res.json({
    success: true,
    data: {
      stagingId: req.params.stagingId,
      allDone: staged.allDone,
      llmUsed: staged.llmUsed,
      pipelineSummary: staged.pipelineSummary,
      files: orderedFiles
    }
  });
};

// @route   POST /api/v1/evidence/bulk-confirm
// Phase 2 (Optimization #5): Parallel MongoDB GridFS uploads, Evidence links & learned rules
const bulkConfirmEvidence = async (req, res, next) => {
  try {
    purgeExpiredStaging();
    const { stagingId, periodId, confirmations = [] } = req.body;
    const orgId = await resolveOrgId(req);

    const staged = stagingCache.get(stagingId);
    if (!staged) {
      return res.status(410).json({
        success: false,
        message: 'Upload preview session expired. Please re-select your files.'
      });
    }

    if (String(staged.organizationId) !== String(orgId)) {
      return res.status(403).json({ success: false, message: 'Access denied for this staging batch' });
    }

    const period = await resolvePeriod(periodId || staged.periodId);

    // Pre-fetch all referenced metrics in 1 query instead of N queries
    const allMetricIds = [
      ...new Set(
        confirmations
          .flatMap(c => c.mappings || [])
          .map(m => m.metricId)
          .filter(id => id && mongoose.Types.ObjectId.isValid(id))
      )
    ];
    const metricDocs = await EsgMetric.find({ _id: { $in: allMetricIds } }).populate('categoryId', 'name code');
    const metricMap = new Map(metricDocs.map(m => [String(m._id), m]));

    // Run all GridFS uploads + Evidence writes in parallel!
    const fileOutcomes = await Promise.all(
      confirmations.map(async (conf) => {
        const stagedItem = staged.files.get(conf.tempFileId);
        if (!stagedItem) return { evidences: [], rows: [], learned: 0 };

        const validMappings = (conf.mappings || []).filter(m => metricMap.has(String(m.metricId)));
        if (validMappings.length === 0) return { evidences: [], rows: [], learned: 0 };

        const gridFsFileId = await uploadBufferToGridFS(stagedItem.file, {
          organizationId: String(orgId),
          reportingPeriodId: String(period._id),
          metricIds: validMappings.map(m => String(m.metricId)),
          uploadedBy: String(req.user._id)
        });

        const evidences = [];
        const rows = [];
        let learned = 0;

        await Promise.all(
          validMappings.map(async (m) => {
            const metric = metricMap.get(String(m.metricId));
            const ev = await Evidence.create({
              organizationId: orgId,
              reportingPeriodId: period._id,
              metricId: metric._id,
              uploadedBy: req.user._id,
              originalName: stagedItem.file.originalname,
              mimeType: stagedItem.file.mimetype || 'application/octet-stream',
              fileSize: stagedItem.file.size,
              gridFsFileId,
              mappingMethod: m.userModified ? 'manual' : (m.mappingMethod || 'auto_content'),
              matchConfidence: m.userModified ? 'high' : (m.matchConfidence || 'high'),
              matchReason: m.userModified ? 'Confirmed/corrected by user' : (m.matchReason || '')
            });

            await syncEvidenceToEsgData(orgId, period._id, metric._id, stagedItem.file.originalname, 'add');
            evidences.push(ev);

            rows.push({
              metricId: String(metric._id),
              metricName: metric.name,
              categoryId: metric.categoryId?._id ? String(metric.categoryId._id) : String(metric.categoryId || ''),
              unit: metric.unit,
              fileName: stagedItem.file.originalname,
              suggestedValue:
                m.suggestedValue !== null && m.suggestedValue !== undefined && m.suggestedValue !== ''
                  ? String(m.suggestedValue)
                  : ''
            });

            const shouldRemember =
              m.rememberCorrection !== undefined ? Boolean(m.rememberCorrection) : Boolean(m.userModified);

            if (shouldRemember) {
              const { filenameTokens, contentKeywords } = extractLearningSignals(
                stagedItem.file.originalname,
                stagedItem.fullText
              );
              if (filenameTokens.length > 0 || contentKeywords.length > 0 || stagedItem.file.originalname) {
                await EvidenceMappingRule.findOneAndUpdate(
                  {
                    organizationId: orgId,
                    metricId: metric._id,
                    sampleFilename: stagedItem.file.originalname
                  },
                  {
                    $set: {
                      filenameTokens,
                      contentKeywords
                    },
                    $setOnInsert: {
                      createdBy: req.user._id
                    },
                    $inc: { hitCount: 1 }
                  },
                  { upsert: true, new: true }
                );
                learned++;
              }
            }
          })
        );

        return { evidences, rows, learned };
      })
    );

    const savedEvidences = fileOutcomes.flatMap(o => o.evidences);
    const confirmedRows = fileOutcomes.flatMap(o => o.rows);
    const learnedRulesCount = fileOutcomes.reduce((acc, o) => acc + o.learned, 0);

    stagingCache.delete(stagingId);

    if (savedEvidences.length > 0) {
      await logAuditAction({
        organizationId: orgId,
        actorId: req.user._id,
        resourceType: 'Evidence',
        resourceId: savedEvidences[0]._id,
        action: 'BULK_UPLOAD_CONFIRMED',
        newValue: {
          mappingsSaved: savedEvidences.length,
          learnedRulesCount
        },
        reason: `Confirmed ${savedEvidences.length} evidence-to-KPI mapping(s)`
      });
    }

    res.status(201).json({
      success: true,
      message: `Saved ${savedEvidences.length} KPI evidence mapping(s)${learnedRulesCount > 0 ? ` and learned ${learnedRulesCount} rule(s) for future uploads` : ''}.`,
      data: {
        savedCount: savedEvidences.length,
        learnedRulesCount,
        confirmedRows
      }
    });
  } catch (error) {
    next(error);
  }
};

const readGridFsToBuffer = (gridFsFileId) => {
  return new Promise((resolve, reject) => {
    const bucket = getBucket();
    const chunks = [];
    const stream = bucket.openDownloadStream(gridFsFileId);
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(Buffer.concat(chunks)));
  });
};

const buildDocumentPreviewPayload = async (buffer, originalName = '', mimeType = '') => {
  const lower = String(originalName).toLowerCase();

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || mimeType.includes('spreadsheet') || mimeType.includes('excel')) {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheets = workbook.SheetNames.slice(0, 12).map((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const allRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      const maxRows = 250;
      const rows = allRows.slice(0, maxRows).map((r) =>
        Array.isArray(r) ? r.slice(0, 40).map((cell) => (cell === null || cell === undefined ? '' : String(cell))) : []
      );
      return {
        name: sheetName,
        totalRows: allRows.length,
        truncated: allRows.length > maxRows,
        rows
      };
    });
    return { type: 'spreadsheet', sheets };
  }

  if (lower.endsWith('.docx') || mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const result = await mammoth.extractRawText({ buffer });
    return { type: 'text', content: result.value || '(Document contains no extractable text)' };
  }

  if (lower.endsWith('.csv') || lower.endsWith('.txt') || lower.endsWith('.json') || lower.endsWith('.xml') || lower.endsWith('.md') || mimeType.startsWith('text/')) {
    return { type: 'text', content: buffer.toString('utf8') };
  }

  return {
    type: 'unsupported',
    message: 'Inline preview is not supported for this file format.'
  };
};

// @route   GET /api/v1/evidence/:id/preview
const previewEvidence = async (req, res, next) => {
  try {
    const ev = await Evidence.findById(req.params.id);
    if (!ev) {
      return res.status(404).json({ success: false, message: 'Evidence document not found' });
    }

    if (req.organizationId && String(ev.organizationId) !== String(req.organizationId)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const buffer = await readGridFsToBuffer(ev.gridFsFileId);
    const preview = await buildDocumentPreviewPayload(buffer, ev.originalName, ev.mimeType);

    res.json({
      success: true,
      data: {
        fileName: ev.originalName,
        mimeType: ev.mimeType,
        fileSize: ev.fileSize,
        ...preview
      }
    });
  } catch (error) {
    next(error);
  }
};

// @route   POST /api/v1/evidence/preview-file
// Stateless inline preview for locally attached (not-yet-uploaded) office documents (.xlsx, .xls, .docx)
const previewUploadedFile = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file provided for preview' });
    }

    const preview = await buildDocumentPreviewPayload(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    res.json({
      success: true,
      data: {
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        ...preview
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getEvidenceOverview,
  uploadKpiEvidence,
  bulkUploadEvidence,
  bulkAnalyzeEvidence,
  getBulkAnalyzeStatus,
  bulkConfirmEvidence,
  getLlmConfigStatus,
  mapEvidenceToKpi,
  downloadEvidence,
  previewEvidence,
  previewUploadedFile,
  deleteEvidence
};
