const mongoose = require('mongoose');

const evidenceMappingRuleSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true
    },
    metricId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EsgMetric',
      required: true
    },
    filenameTokens: [{ type: String, trim: true, lowercase: true }],
    contentKeywords: [{ type: String, trim: true, lowercase: true }],
    sampleFilename: { type: String, default: '' },
    hitCount: { type: Number, default: 1 },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  { timestamps: true }
);

evidenceMappingRuleSchema.index({ organizationId: 1, metricId: 1 });

module.exports = mongoose.model('EvidenceMappingRule', evidenceMappingRuleSchema);
