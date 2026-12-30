const express = require('express');
const router = express.Router();
const {
  listOrganizations,
  getConsultantPortfolioSummary,
  getOrganizationById,
  createOrganization,
  updateOrganization,
  archiveOrganization
} = require('../controllers/organizationController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

router.use(protect);

router.get('/', listOrganizations);
router.get('/consultant-summary', authorize('platform_admin', 'consultant'), getConsultantPortfolioSummary);
router.get('/:id', getOrganizationById);
router.post('/', authorize('platform_admin', 'consultant'), createOrganization);
router.patch('/:id', authorize('platform_admin', 'org_admin', 'consultant'), updateOrganization);
router.delete('/:id', authorize('platform_admin', 'consultant'), archiveOrganization);

module.exports = router;
