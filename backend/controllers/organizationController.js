const Organization = require('../models/Organization');
const EsgSubmission = require('../models/EsgSubmission');
const EsgData = require('../models/EsgData');
const EsgTarget = require('../models/EsgTarget');
const TargetProgress = require('../models/TargetProgress');
const EsgMetric = require('../models/EsgMetric');
const EsgReport = require('../models/EsgReport');
const Evidence = require('../models/Evidence');
const User = require('../models/User');
const Role = require('../models/Role');
const Audit = require('../models/Audit');
const AuditFinding = require('../models/AuditFinding');
const Verification = require('../models/Verification');
const ValidationResult = require('../models/ValidationResult');
const Notification = require('../models/Notification');
const Setting = require('../models/Setting');
const AuditLog = require('../models/AuditLog');
const { logAuditAction } = require('../utils/auditLogger');

const isCrossTenantRole = (role) => role === 'platform_admin' || role === 'consultant';

// @route   GET /api/v1/organizations
const listOrganizations = async (req, res, next) => {
  try {
    const query = {};
    if (!isCrossTenantRole(req.role)) {
      query._id = req.organizationId;
    }

    const organizations = await Organization.find(query).sort({ name: 1 });
    res.json({ success: true, data: organizations });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/organizations/consultant-summary
// @desc    Cross-organization portfolio summary (progress, metrics & current updates per org)
const getConsultantPortfolioSummary = async (req, res, next) => {
  try {
    const includeArchived = req.query.includeArchived === 'true';
    const filter = includeArchived ? {} : { status: { $ne: 'archived' } };
    const organizations = await Organization.find(filter).sort({ name: 1 });
    const orgIds = organizations.map(o => o._id);

    const [
      submissions,
      targets,
      evidences,
      reports,
      users,
      recentLogs,
      activeMetrics
    ] = await Promise.all([
      EsgSubmission.find({ organizationId: { $in: orgIds } })
        .select('organizationId submissionName status validationStatus submittedAt updatedAt createdAt')
        .sort({ updatedAt: -1 }),
      EsgTarget.find({ organizationId: { $in: orgIds } })
        .select('organizationId title baselineValue currentValue targetValue status targetYear updatedAt'),
      Evidence.find({ organizationId: { $in: orgIds } })
        .select('organizationId metricId originalName createdAt'),
      EsgReport.find({ organizationId: { $in: orgIds } })
        .select('organizationId title status createdAt'),
      User.find({ organizationId: { $in: orgIds }, status: 'active' })
        .select('organizationId name email'),
      AuditLog.find({ organizationId: { $in: orgIds } })
        .populate('actorId', 'name')
        .select('organizationId actorId action resourceType reason createdAt')
        .sort({ createdAt: -1 })
        .limit(100),
      EsgMetric.find({ status: 'active' }).select('_id standardId')
    ]);

    const summaries = organizations.map(org => {
      const orgIdStr = String(org._id);
      const orgSubs = submissions.filter(s => String(s.organizationId) === orgIdStr);
      const orgTargets = targets.filter(t => String(t.organizationId) === orgIdStr);
      const orgEvidence = evidences.filter(e => String(e.organizationId) === orgIdStr);
      const orgReports = reports.filter(r => String(r.organizationId) === orgIdStr);
      const orgUsers = users.filter(u => String(u.organizationId) === orgIdStr);
      const orgLogs = recentLogs.filter(l => String(l.organizationId) === orgIdStr);

      // Submission breakdown
      const subCounts = {
        total: orgSubs.length,
        approved: orgSubs.filter(s => s.status === 'approved').length,
        validated: orgSubs.filter(s => s.status === 'validated').length,
        pending: orgSubs.filter(s => ['submitted', 'in_validation'].includes(s.status)).length,
        requiresCorrection: orgSubs.filter(s => s.status === 'requires_correction').length,
        draft: orgSubs.filter(s => s.status === 'draft').length
      };

      const submissionProgressPct =
        subCounts.total > 0
          ? Math.round(((subCounts.approved + subCounts.validated) / subCounts.total) * 100)
          : 0;

      // Target progress calculation
      let targetProgressSum = 0;
      let achievedTargets = 0;
      orgTargets.forEach(t => {
        const base = Number(t.baselineValue ?? 0);
        const curr = Number(t.currentValue ?? 0);
        const goal = Number(t.targetValue ?? 0);
        let pct = 0;
        if (t.status === 'achieved') {
          pct = 100;
        } else if (goal !== base) {
          pct = Math.max(0, Math.min(100, Math.round(((curr - base) / (goal - base)) * 100)));
        } else if (goal > 0) {
          pct = Math.max(0, Math.min(100, Math.round((curr / goal) * 100)));
        }
        if (pct >= 100 || t.status === 'achieved') achievedTargets += 1;
        targetProgressSum += pct;
      });

      const avgTargetProgressPct =
        orgTargets.length > 0 ? Math.round(targetProgressSum / orgTargets.length) : 0;

      // Overall organization progress score (blends submission completion & target progress)
      const overallProgressPct =
        orgTargets.length > 0 && subCounts.total > 0
          ? Math.round((submissionProgressPct + avgTargetProgressPct) / 2)
          : subCounts.total > 0
            ? submissionProgressPct
            : avgTargetProgressPct;

      // Adopted standards & scoped KPI count
      const adoptedStandards = Array.isArray(org.adoptedStandards) ? org.adoptedStandards : [];
      const adoptedSet = new Set(adoptedStandards);
      const trackedKpisCount =
        adoptedStandards.length > 0
          ? activeMetrics.filter(m => !m.standardId || adoptedSet.has(m.standardId)).length
          : activeMetrics.length;

      // Build current updates feed (latest 4 meaningful events for this org)
      const updates = orgLogs.slice(0, 4).map(l => ({
        id: String(l._id),
        action: l.action,
        resourceType: l.resourceType,
        message: l.reason || `${l.action} on ${l.resourceType}`,
        actorName: l.actorId?.name || 'System',
        timestamp: l.createdAt
      }));

      // Fallback to latest submission updates if audit logs are sparse
      if (updates.length === 0 && orgSubs.length > 0) {
        orgSubs.slice(0, 3).forEach(s => {
          updates.push({
            id: String(s._id),
            action: s.status.toUpperCase(),
            resourceType: 'EsgSubmission',
            message: `${s.submissionName} (${s.status.replace('_', ' ')})`,
            actorName: 'Team',
            timestamp: s.updatedAt || s.createdAt
          });
        });
      }

      const lastActivityAt =
        updates[0]?.timestamp || orgSubs[0]?.updatedAt || org.updatedAt || org.createdAt;

      return {
        organization: {
          _id: org._id,
          id: String(org._id),
          name: org.name,
          code: org.code,
          industry: org.industry,
          country: org.country,
          email: org.email || '',
          contactNumber: org.contactNumber || '',
          address: org.address || '',
          status: org.status,
          adoptedStandardsCount: adoptedStandards.length
        },
        progress: {
          overallPct: overallProgressPct,
          submissionPct: submissionProgressPct,
          targetPct: avgTargetProgressPct
        },
        submissions: subCounts,
        targets: {
          total: orgTargets.length,
          achieved: achievedTargets,
          avgProgressPct: avgTargetProgressPct
        },
        counts: {
          kpis: trackedKpisCount,
          evidences: orgEvidence.length,
          reports: orgReports.length,
          users: orgUsers.length
        },
        latestSubmission: orgSubs[0]
          ? {
              name: orgSubs[0].submissionName,
              status: orgSubs[0].status,
              updatedAt: orgSubs[0].updatedAt || orgSubs[0].createdAt
            }
          : null,
        lastActivityAt,
        recentUpdates: updates
      };
    });

    const portfolioTotals = {
      totalOrganizations: summaries.length,
      avgProgressPct:
        summaries.length > 0
          ? Math.round(summaries.reduce((acc, s) => acc + s.progress.overallPct, 0) / summaries.length)
          : 0,
      pendingValidations: summaries.reduce((acc, s) => acc + s.submissions.pending, 0),
      correctionNeeded: summaries.reduce((acc, s) => acc + s.submissions.requiresCorrection, 0),
      approvedSubmissions: summaries.reduce((acc, s) => acc + s.submissions.approved, 0),
      totalTargets: summaries.reduce((acc, s) => acc + s.targets.total, 0),
      totalEvidences: summaries.reduce((acc, s) => acc + s.counts.evidences, 0)
    };

    res.json({
      success: true,
      data: {
        totals: portfolioTotals,
        organizations: summaries
      }
    });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/organizations/:id/overview
const getOrganizationOverview = async (req, res, next) => {
  try {
    if (!isCrossTenantRole(req.role) && req.organizationId?.toString() !== req.params.id) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const org = await Organization.findById(req.params.id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const [
      users,
      submissionsCount,
      targetsCount,
      evidencesCount,
      reportsCount,
      auditsCount,
      recentActivity
    ] = await Promise.all([
      User.find({ organizationId: org._id }).select('status'),
      EsgSubmission.countDocuments({ organizationId: org._id }),
      EsgTarget.countDocuments({ organizationId: org._id }),
      Evidence.countDocuments({ organizationId: org._id }),
      EsgReport.countDocuments({ organizationId: org._id }),
      Audit.countDocuments({ organizationId: org._id }),
      AuditLog.find({ organizationId: org._id })
        .populate('actorId', 'name email')
        .sort({ createdAt: -1 })
        .limit(25)
    ]);

    const userStats = {
      total: users.length,
      active: users.filter(u => u.status === 'active').length,
      suspended: users.filter(u => u.status === 'suspended').length,
      inactive: users.filter(u => u.status === 'inactive').length
    };

    res.json({
      success: true,
      data: {
        organization: org,
        stats: {
          users: userStats,
          submissions: submissionsCount,
          targets: targetsCount,
          evidences: evidencesCount,
          reports: reportsCount,
          audits: auditsCount
        },
        recentActivity: recentActivity.map(l => ({
          id: String(l._id),
          action: l.action,
          resourceType: l.resourceType,
          reason: l.reason || `${l.action} on ${l.resourceType}`,
          actorName: l.actorId?.name || 'System',
          actorEmail: l.actorId?.email || '',
          createdAt: l.createdAt
        }))
      }
    });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/organizations/:id
const getOrganizationById = async (req, res, next) => {
  try {
    if (!isCrossTenantRole(req.role) && req.organizationId.toString() !== req.params.id) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const org = await Organization.findById(req.params.id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    res.json({ success: true, data: org });
  } catch (error) {
    next(error);
  }
};

// @route   POST /api/v1/organizations
const createOrganization = async (req, res, next) => {
  try {
    const { name, industry, country, email, contactNumber, address, code } = req.body;

    if (!name) {
      return res.status(400).json({ success: false, message: 'Organization name is required' });
    }

    const org = await Organization.create({
      name: name.trim(),
      industry: industry || 'Manufacturing & Services',
      country: country || 'United States',
      email: email ? email.trim() : undefined,
      contactNumber,
      address,
      code: code ? code.trim().toUpperCase() : name.substring(0, 4).toUpperCase()
    });

    await logAuditAction({
      organizationId: org._id,
      actorId: req.user._id,
      resourceType: 'Organization',
      resourceId: org._id,
      action: 'CREATE',
      newValue: org.toObject(),
      reason: `Organization ${org.name} created`
    });

    res.status(201).json({ success: true, data: org });
  } catch (error) {
    next(error);
  }
};

// @route   PATCH /api/v1/organizations/:id
const updateOrganization = async (req, res, next) => {
  try {
    if (!isCrossTenantRole(req.role) && req.organizationId.toString() !== req.params.id) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const org = await Organization.findById(req.params.id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const previousValue = org.toObject();
    const allowed = ['name', 'industry', 'country', 'email', 'contactNumber', 'address', 'status', 'code'];
    allowed.forEach(f => {
      if (req.body[f] === undefined) return;
      if (f === 'name') {
        const trimmed = String(req.body[f]).trim();
        if (!trimmed) {
          throw Object.assign(new Error('Organization name cannot be empty'), { statusCode: 400 });
        }
        org[f] = trimmed;
      } else if (f === 'code') {
        org[f] = String(req.body[f]).trim().toUpperCase();
      } else if (f === 'email') {
        org[f] = String(req.body[f]).trim() || undefined;
      } else {
        org[f] = req.body[f];
      }
    });

    await org.save();

    await logAuditAction({
      organizationId: org._id,
      actorId: req.user._id,
      resourceType: 'Organization',
      resourceId: org._id,
      action: previousValue.status !== org.status ? 'STATUS_CHANGE' : 'UPDATE',
      previousValue,
      newValue: org.toObject(),
      reason: previousValue.status !== org.status
        ? `Organization status changed from ${previousValue.status} to ${org.status}`
        : `Organization ${org.name} details updated`
    });

    res.json({ success: true, data: org });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next(error);
  }
};

// @route   DELETE /api/v1/organizations/:id (Controlled Soft Deletion / Archival)
const archiveOrganization = async (req, res, next) => {
  try {
    const org = await Organization.findById(req.params.id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    org.status = 'archived';
    await org.save();

    await logAuditAction({
      organizationId: org._id,
      actorId: req.user._id,
      resourceType: 'Organization',
      resourceId: org._id,
      action: 'STATUS_CHANGE',
      newValue: { status: 'archived' },
      reason: 'Organization archived'
    });

    res.json({ success: true, message: 'Organization safely archived' });
  } catch (error) {
    next(error);
  }
};

// @route   DELETE /api/v1/organizations/:id/permanent
const deleteOrganizationPermanently = async (req, res, next) => {
  try {
    const org = await Organization.findById(req.params.id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const orgId = org._id;

    await Promise.all([
      User.deleteMany({ organizationId: orgId, _id: { $ne: req.user._id } }),
      Role.deleteMany({ organizationId: orgId, isSystemRole: { $ne: true } }),
      EsgSubmission.deleteMany({ organizationId: orgId }),
      EsgData.deleteMany({ organizationId: orgId }),
      EsgTarget.deleteMany({ organizationId: orgId }),
      TargetProgress.deleteMany({ organizationId: orgId }),
      Evidence.deleteMany({ organizationId: orgId }),
      EsgReport.deleteMany({ organizationId: orgId }),
      Audit.deleteMany({ organizationId: orgId }),
      AuditFinding.deleteMany({ organizationId: orgId }),
      Verification.deleteMany({ organizationId: orgId }),
      ValidationResult.deleteMany({ organizationId: orgId }),
      Notification.deleteMany({ organizationId: orgId }),
      Setting.deleteMany({ organizationId: orgId }),
      AuditLog.deleteMany({ organizationId: orgId })
    ]);

    await Organization.findByIdAndDelete(orgId);

    res.json({
      success: true,
      message: `Organization "${org.name}" and its workspace data have been permanently deleted`
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listOrganizations,
  getConsultantPortfolioSummary,
  getOrganizationById,
  getOrganizationOverview,
  createOrganization,
  updateOrganization,
  archiveOrganization,
  deleteOrganizationPermanently
};
