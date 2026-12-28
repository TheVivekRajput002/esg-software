const mongoose = require('mongoose');

const evidenceSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true
    },
    reportingPeriodId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ReportingPeriod',
      required: true
    },
    metricId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EsgMetric',
      default: null
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    gridFsFileId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    mappingMethod: {
      type: String,
      enum: ['manual', 'auto_code', 'auto_content', 'auto_keyword', 'auto_learned', 'auto_llm', 'unmapped'],
      default: 'manual'
    },
    matchConfidence: {
      type: String,
      enum: ['high', 'medium', 'unmapped'],
      default: 'high'
    },
    matchReason: { type: String, default: '' },
    notes: { type: String, default: '' }
  },
  { timestamps: true }
);

evidenceSchema.index({ organizationId: 1, reportingPeriodId: 1, metricId: 1 });
evidenceSchema.index({ gridFsFileId: 1 });

module.exports = mongoose.model('Evidence', evidenceSchema);
