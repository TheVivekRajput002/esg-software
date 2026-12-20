// Clean reset script: removes all reports, targets, KPIs, submissions, data, evidence, and audit logs
// Preserves: Users, Roles, Organizations (with adoptedStandards reset), EsgCategories, ReportingPeriods, and Settings.

require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');

const EsgReport = require('./models/EsgReport');
const EsgTarget = require('./models/EsgTarget');
const TargetProgress = require('./models/TargetProgress');
const EsgSubmission = require('./models/EsgSubmission');
const EsgData = require('./models/EsgData');
const EsgMetric = require('./models/EsgMetric');
const Evidence = require('./models/Evidence');
const Audit = require('./models/Audit');
const AuditFinding = require('./models/AuditFinding');
const AuditLog = require('./models/AuditLog');
const ValidationResult = require('./models/ValidationResult');
const ValidationRule = require('./models/ValidationRule');
const Verification = require('./models/Verification');
const Notification = require('./models/Notification');
const Organization = require('./models/Organization');
const User = require('./models/User');
const EsgCategory = require('./models/EsgCategory');
const ReportingPeriod = require('./models/ReportingPeriod');

const reset = async () => {
  try {
    await connectDB();

    console.log('[Reset]: Clearing reports, targets, KPIs, submissions, data, evidence, and audit logs...');

    const results = await Promise.all([
      EsgReport.deleteMany({}),
      EsgTarget.deleteMany({}),
      TargetProgress.deleteMany({}),
      EsgSubmission.deleteMany({}),
      EsgData.deleteMany({}),
      EsgMetric.deleteMany({}),
      Evidence.deleteMany({}),
      Audit.deleteMany({}),
      AuditFinding.deleteMany({}),
      AuditLog.deleteMany({}),
      ValidationResult.deleteMany({}),
      ValidationRule.deleteMany({}),
      Verification.deleteMany({}),
      Notification.deleteMany({})
    ]);

    // Clear GridFS evidence_files bucket if it exists
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    for (const colName of ['evidence_files.files', 'evidence_files.chunks']) {
      if (collections.some(c => c.name === colName)) {
        await db.collection(colName).deleteMany({});
      }
    }

    // Reset adoptedStandards on organizations
    await Organization.updateMany({}, { $set: { adoptedStandards: [] } });

    const [usersCount, orgsCount, catsCount, periodsCount] = await Promise.all([
      User.countDocuments({}),
      Organization.countDocuments({}),
      EsgCategory.countDocuments({}),
      ReportingPeriod.countDocuments({})
    ]);

    console.log('[Reset Complete]');
    console.log(`  Cleared collections: ${results.reduce((acc, r) => acc + (r.deletedCount || 0), 0)} total documents removed`);
    console.log(`  Preserved: ${usersCount} users, ${orgsCount} organizations, ${catsCount} ESG pillars, ${periodsCount} reporting periods`);
    process.exit(0);
  } catch (err) {
    console.error('[Reset Error]:', err);
    process.exit(1);
  }
};

reset();
