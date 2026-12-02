'use strict';

const path = require('path');
const { validateSkillLinks } = require('../lib/skill-links');

const pluginRoot = path.resolve(__dirname, '..');
const result = validateSkillLinks({ root: pluginRoot, boundaryRoot: pluginRoot });
if (result.summary.errors) {
  console.error(result.findings.map((finding) => `${finding.file}:${finding.line} ${finding.ruleId} ${finding.message}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log(`THEM Verification links valid across ${result.summary.files} Markdown files.`);
}
