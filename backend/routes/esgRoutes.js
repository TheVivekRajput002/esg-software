const express = require('express');
const router = express.Router();
const {
  listCategories,
  createCategory,
  listMetrics,
  getMetricById,
  createMetric,
  updateMetric,
  listStandards,
  applyStandards
} = require('../controllers/esgController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { enforceOrganization } = require('../middleware/organizationMiddleware');

router.use(protect);

router.get('/categories', listCategories);
router.post('/categories', authorize('platform_admin'), createCategory);

router.get('/metrics', listMetrics);
router.get('/metrics/:id', getMetricById);
router.post('/metrics', authorize('platform_admin', 'org_admin', 'consultant'), createMetric);
router.patch('/metrics/:id', authorize('platform_admin', 'org_admin', 'consultant'), updateMetric);

router.get('/standards', enforceOrganization, listStandards);
router.post('/standards/apply', enforceOrganization, authorize('platform_admin', 'org_admin', 'consultant'), applyStandards);

module.exports = router;
