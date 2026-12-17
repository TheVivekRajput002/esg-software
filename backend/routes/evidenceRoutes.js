const express = require('express');
const multer = require('multer');
const router = express.Router();
const {
  getEvidenceOverview,
  uploadKpiEvidence,
  bulkUploadEvidence,
  mapEvidenceToKpi,
  downloadEvidence,
  deleteEvidence
} = require('../controllers/evidenceController');
const { protect } = require('../middleware/authMiddleware');
const { enforceOrganization } = require('../middleware/organizationMiddleware');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 } // 25 MB per file
});

router.use(protect);
router.use(enforceOrganization);

router.get('/', getEvidenceOverview);
router.post('/upload', upload.array('files', 10), uploadKpiEvidence);
router.post('/bulk-upload', upload.array('files', 25), bulkUploadEvidence);
router.patch('/:id/map', mapEvidenceToKpi);
router.get('/:id/download', downloadEvidence);
router.delete('/:id', deleteEvidence);

module.exports = router;
