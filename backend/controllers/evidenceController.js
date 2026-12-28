const mongoose = require('mongoose');
const crypto = require('crypto');
const { Readable } = require('stream');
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

// @route   POST /api/v1/evidence/bulk-analyze
// Phase 1: Extract text/OCR + analyze KPIs & values without saving to GridFS yet
const bulkAnalyzeEvidence = async (req, res, next) => {
  try {
    purgeExpiredStaging();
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

    const stagingId = crypto.randomBytes(12).toString('hex');
    const stagedFilesMap = new Map();
    const analyzedFiles = [];
    let anyLlmUsed = false;

    for (let idx = 0; idx < req.files.length; idx++) {
      const file = req.files[idx];
      const tempFileId = `f_${idx}_${crypto.randomBytes(4).toString('hex')}`;

      // Extract structured segments + OCR for images
      const { fullText, segments, usedOcr } = await extractDocumentSegments(file);

      let mappings = [];
      if (shouldCallLlm) {
        const llmHits = await classifyDocumentWithLlm({
          filename: file.originalname,
          fullText,
          metrics: candidateMetrics
        });
        if (Array.isArray(llmHits) && llmHits.length > 0) {
          mappings = llmHits;
          anyLlmUsed = true;
        }
      }

      // Fallback to local multi-KPI + learned rules + unit value extractor
      if (mappings.length === 0) {
        mappings = analyzeDocumentForKpis({
          filename: file.originalname,
          segments,
          fullText,
          metrics: candidateMetrics,
          learnedRules
        });
      }

      stagedFilesMap.set(tempFileId, {
        file,
        fullText,
        usedOcr
      });

      analyzedFiles.push({
        tempFileId,
        originalName: file.originalname,
        mimeType: file.mimetype || 'application/octet-stream',
        fileSize: file.size,
        usedOcr,
        extractedPreview: fullText.slice(0, 180),
        mappings: mappings.map(m => ({
          metricId: String(m.metric._id),
          metricName: m.metric.name,
          standardCode: m.metric.standardCode || '',
          unit: m.metric.unit || '',
          categoryId: m.metric.categoryId?._id ? String(m.metric.categoryId._id) : String(m.metric.categoryId || ''),
          suggestedValue: m.suggestedValue !== undefined ? m.suggestedValue : null,
          mappingMethod: m.mappingMethod,
          matchConfidence: m.matchConfidence,
          matchReason: usedOcr ? `[OCR] ${m.matchReason}` : m.matchReason,
          segmentLabel: m.segmentLabel || 'Document'
        }))
      });
    }

    stagingCache.set(stagingId, {
      createdAt: Date.now(),
      organizationId: String(orgId),
      userId: String(req.user._id),
      periodId: String(period._id),
      files: stagedFilesMap
    });

    res.json({
      success: true,
      data: {
        stagingId,
        periodId: period._id,
        llmRequested: useLlmRequested,
        llmConfigured: llmStatus.configured,
        llmUsed: anyLlmUsed,
        llmProvider: llmStatus.provider,
        llmModel: llmStatus.model,
        candidateKpisCount: candidateMetrics.length,
        files: analyzedFiles
      }
    });
  } catch (error) {
    next(error);
  }
};

// @route   POST /api/v1/evidence/bulk-confirm
// Phase 2: Save confirmed files to GridFS, create multi-KPI Evidence links, and learn from user corrections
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
    const savedEvidences = [];
    const confirmedRows = [];
    let learnedRulesCount = 0;

    for (const conf of confirmations) {
      const stagedItem = staged.files.get(conf.tempFileId);
      if (!stagedItem) continue;

      const validMappings = (conf.mappings || []).filter(m => m.metricId && mongoose.Types.ObjectId.isValid(m.metricId));
      if (validMappings.length === 0) continue;

      // Store binary ONCE in MongoDB GridFS even if mapped to multiple KPIs
      const gridFsFileId = await uploadBufferToGridFS(stagedItem.file, {
        organizationId: String(orgId),
        reportingPeriodId: String(period._id),
        metricIds: validMappings.map(m => String(m.metricId)),
        uploadedBy: String(req.user._id)
      });

      for (const m of validMappings) {
        const metric = await EsgMetric.findById(m.metricId).populate('categoryId', 'name code');
        if (!metric) continue;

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
        savedEvidences.push(ev);

        confirmedRows.push({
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

        // Item 8: Learn from user corrections / manual assignments
        if (m.userModified) {
          const { filenameTokens, contentKeywords } = extractLearningSignals(
            stagedItem.file.originalname,
            stagedItem.fullText
          );
          if (filenameTokens.length > 0 || contentKeywords.length > 0) {
            const existingRule = await EvidenceMappingRule.findOne({
              organizationId: orgId,
              metricId: metric._id,
              sampleFilename: stagedItem.file.originalname
            });
            if (existingRule) {
              existingRule.hitCount += 1;
              await existingRule.save();
            } else {
              await EvidenceMappingRule.create({
                organizationId: orgId,
                metricId: metric._id,
                filenameTokens,
                contentKeywords,
                sampleFilename: stagedItem.file.originalname,
                createdBy: req.user._id
              });
            }
            learnedRulesCount++;
          }
        }
      }
    }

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

module.exports = {
  getEvidenceOverview,
  uploadKpiEvidence,
  bulkUploadEvidence,
  bulkAnalyzeEvidence,
  bulkConfirmEvidence,
  getLlmConfigStatus,
  mapEvidenceToKpi,
  downloadEvidence,
  deleteEvidence
};
