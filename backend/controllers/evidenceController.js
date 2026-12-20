const mongoose = require('mongoose');
const { Readable } = require('stream');
const Evidence = require('../models/Evidence');
const EsgMetric = require('../models/EsgMetric');
const EsgData = require('../models/EsgData');
const ReportingPeriod = require('../models/ReportingPeriod');
const Organization = require('../models/Organization');
const { autoMapFilenameToMetric } = require('../utils/evidenceMapper');
const { extractDocumentText } = require('../utils/documentTextExtractor');
const { logAuditAction } = require('../utils/auditLogger');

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

module.exports = {
  getEvidenceOverview,
  uploadKpiEvidence,
  bulkUploadEvidence,
  mapEvidenceToKpi,
  downloadEvidence,
  deleteEvidence
};
