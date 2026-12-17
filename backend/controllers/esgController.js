const EsgCategory = require('../models/EsgCategory');
const EsgMetric = require('../models/EsgMetric');
const EsgData = require('../models/EsgData');
const Organization = require('../models/Organization');
const { ESG_STANDARDS_CATALOG } = require('../config/esgStandardsCatalog');

// @route   GET /api/v1/esg/categories
const listCategories = async (req, res, next) => {
  try {
    const categories = await EsgCategory.find({ status: 'active' }).sort({ name: 1 });
    res.json({ success: true, data: categories });
  } catch (error) {
    next(error);
  }
};

// @route   POST /api/v1/esg/categories
const createCategory = async (req, res, next) => {
  try {
    const { name, code, description, color, icon } = req.body;
    const category = await EsgCategory.create({ name, code, description, color, icon });
    res.status(201).json({ success: true, data: category });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/esg/metrics
const listMetrics = async (req, res, next) => {
  try {
    const { categoryId, isKPI, status = 'active' } = req.query;
    const query = {};

    if (categoryId && categoryId !== 'all') {
      query.categoryId = categoryId;
    }

    if (isKPI !== undefined && isKPI !== '') {
      query.isKPI = isKPI === 'true';
    }

    if (status && status !== 'all') {
      query.status = status;
    }

    const metrics = await EsgMetric.find(query)
      .populate('categoryId', 'name code color icon')
      .sort({ name: 1 });

    res.json({ success: true, data: metrics });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/esg/metrics/:id
const getMetricById = async (req, res, next) => {
  try {
    const metric = await EsgMetric.findById(req.params.id).populate('categoryId');
    if (!metric) {
      return res.status(404).json({ success: false, message: 'Metric not found' });
    }
    res.json({ success: true, data: metric });
  } catch (error) {
    next(error);
  }
};

// @route   POST /api/v1/esg/metrics
const createMetric = async (req, res, next) => {
  try {
    const {
      categoryId,
      name,
      code,
      description,
      unit,
      isKPI,
      calculationMethod,
      preferredDirection,
      standardFramework,
      standardCode
    } = req.body;

    if (!categoryId || !name || !unit) {
      return res.status(400).json({
        success: false,
        message: 'Category, Metric Name, and Unit are mandatory'
      });
    }

    const metric = await EsgMetric.create({
      categoryId,
      name: name.trim(),
      code: code ? code.trim() : name.toLowerCase().replace(/[^a-z0-9]/g, '_'),
      description: description || '',
      unit: unit.trim(),
      isKPI: Boolean(isKPI),
      calculationMethod: calculationMethod || 'sum',
      preferredDirection: preferredDirection || 'lower',
      standardFramework: standardFramework ? standardFramework.trim() : '',
      standardCode: standardCode ? standardCode.trim() : ''
    });

    res.status(201).json({ success: true, data: metric });
  } catch (error) {
    next(error);
  }
};

// @route   PATCH /api/v1/esg/metrics/:id
const updateMetric = async (req, res, next) => {
  try {
    const metric = await EsgMetric.findById(req.params.id);
    if (!metric) {
      return res.status(404).json({ success: false, message: 'Metric not found' });
    }

    const allowed = [
      'name',
      'description',
      'unit',
      'isKPI',
      'calculationMethod',
      'preferredDirection',
      'standardFramework',
      'standardCode',
      'status'
    ];
    allowed.forEach(field => {
      if (req.body[field] !== undefined) {
        metric[field] = req.body[field];
      }
    });

    await metric.save();
    res.json({ success: true, data: metric });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/esg/standards
const listStandards = async (req, res, next) => {
  try {
    let adoptedStandards = [];
    if (req.organizationId) {
      const org = await Organization.findById(req.organizationId).select('adoptedStandards');
      if (org && Array.isArray(org.adoptedStandards)) {
        adoptedStandards = org.adoptedStandards;
      }
    }

    const existingMetrics = await EsgMetric.find({ status: 'active' }).select('name code standardId');
    const existingCodes = new Set(existingMetrics.map(m => (m.code || '').toLowerCase()));
    const existingNames = new Set(existingMetrics.map(m => (m.name || '').toLowerCase().trim()));

    const standards = ESG_STANDARDS_CATALOG.map(std => {
      const kpisWithStatus = std.kpis.map(kpi => {
        const isInstalled =
          existingCodes.has(kpi.code.toLowerCase()) ||
          existingNames.has(kpi.name.toLowerCase().trim());
        return { ...kpi, isInstalled };
      });
      const installedCount = kpisWithStatus.filter(k => k.isInstalled).length;

      return {
        ...std,
        kpis: kpisWithStatus,
        totalKpis: std.kpis.length,
        installedCount,
        isAdopted: adoptedStandards.includes(std.id)
      };
    });

    res.json({
      success: true,
      data: {
        adoptedStandards,
        standards
      }
    });
  } catch (error) {
    next(error);
  }
};

// @route   POST /api/v1/esg/standards/apply
const applyStandards = async (req, res, next) => {
  try {
    const { standardIds } = req.body;
    if (!Array.isArray(standardIds)) {
      return res.status(400).json({
        success: false,
        message: 'standardIds must be an array of standard identifiers'
      });
    }

    const validIds = new Set(ESG_STANDARDS_CATALOG.map(s => s.id));
    const selectedIds = [...new Set(standardIds.filter(id => validIds.has(id)))];

    // Persist organization's adopted standards
    if (req.organizationId) {
      await Organization.findByIdAndUpdate(
        req.organizationId,
        { adoptedStandards: selectedIds },
        { new: true }
      );
    }

    // Build category map (environmental, social, governance)
    const categories = await EsgCategory.find({ status: 'active' });
    const categoryMap = {};
    categories.forEach(c => {
      categoryMap[c.code.toLowerCase()] = c._id;
    });

    // Load existing metrics to avoid duplicates
    const existingMetrics = await EsgMetric.find({});
    const byCode = new Map();
    const byName = new Map();
    existingMetrics.forEach(m => {
      if (m.code) byCode.set(m.code.toLowerCase(), m);
      if (m.name) byName.set(m.name.toLowerCase().trim(), m);
    });

    const createdMetrics = [];
    let existingCount = 0;

    for (const stdId of selectedIds) {
      const standard = ESG_STANDARDS_CATALOG.find(s => s.id === stdId);
      if (!standard) continue;

      for (const kpi of standard.kpis) {
        const catId = categoryMap[kpi.categoryCode.toLowerCase()];
        if (!catId) continue;

        const existing =
          byCode.get(kpi.code.toLowerCase()) ||
          byName.get(kpi.name.toLowerCase().trim());

        if (existing) {
          // Enrich existing metric with standard metadata if missing
          let modified = false;
          if (!existing.standardFramework) {
            existing.standardFramework = standard.framework;
            modified = true;
          }
          if (!existing.standardCode) {
            existing.standardCode = kpi.standardCode;
            modified = true;
          }
          if (!existing.standardId) {
            existing.standardId = standard.id;
            modified = true;
          }
          if (existing.status !== 'active') {
            existing.status = 'active';
            modified = true;
          }
          if (modified) {
            await existing.save();
          }
          existingCount++;
        } else {
          const created = await EsgMetric.create({
            categoryId: catId,
            name: kpi.name,
            code: kpi.code,
            description: kpi.description,
            unit: kpi.unit,
            isKPI: Boolean(kpi.isKPI),
            calculationMethod: kpi.calculationMethod || 'sum',
            preferredDirection: kpi.preferredDirection || 'lower',
            standardFramework: standard.framework,
            standardCode: kpi.standardCode,
            standardId: standard.id,
            status: 'active'
          });
          createdMetrics.push(created);
          byCode.set(created.code.toLowerCase(), created);
          byName.set(created.name.toLowerCase().trim(), created);
        }
      }
    }

    const summaryMsg =
      selectedIds.length === 0
        ? 'Adopted standards cleared.'
        : createdMetrics.length > 0
          ? `Applied ${selectedIds.length} standard${selectedIds.length > 1 ? 's' : ''}: ${createdMetrics.length} new KPI${createdMetrics.length > 1 ? 's' : ''} pre-added (${existingCount} already existed).`
          : `Applied ${selectedIds.length} standard${selectedIds.length > 1 ? 's' : ''}: all ${existingCount} KPIs are already in your directory.`;

    res.json({
      success: true,
      message: summaryMsg,
      data: {
        adoptedStandards: selectedIds,
        createdCount: createdMetrics.length,
        existingCount,
        createdMetrics
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listCategories,
  createCategory,
  listMetrics,
  getMetricById,
  createMetric,
  updateMetric,
  listStandards,
  applyStandards
};
