const express = require('express');
const multer = require('multer');
const router = express.Router();
const {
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
router.get('/llm-status', getLlmConfigStatus);
router.post('/upload', upload.array('files', 10), uploadKpiEvidence);
router.post('/bulk-upload', upload.array('files', 25), bulkUploadEvidence);
router.post('/bulk-analyze', upload.array('files', 25), bulkAnalyzeEvidence);
router.get('/bulk-status/:stagingId', getBulkAnalyzeStatus);
router.post('/bulk-confirm', bulkConfirmEvidence);
router.post('/preview-file', upload.single('file'), previewUploadedFile);
router.patch('/:id/map', mapEvidenceToKpi);
router.get('/:id/preview', previewEvidence);
router.get('/:id/download', downloadEvidence);
router.delete('/:id', deleteEvidence);

module.exports = router;
