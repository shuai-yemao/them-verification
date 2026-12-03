'use strict';

const fs = require('fs');
const path = require('path');
const { validateDescriptor } = require('../lib/contracts');
const packageMetadata = require('../package.json');
const plugin = require('../plugin.json');
const descriptor = require('../descriptor.json');
const skillMap = require('../skill-map.json');
const { validateManifests } = require('./validate-manifests');

const root = path.resolve(__dirname, '..');
const errors = [...validateManifests().errors];
const checked = validateDescriptor(descriptor);
if (!checked.valid) errors.push(...checked.errors);
if (skillMap.plugin !== descriptor.id) errors.push('skill-map plugin ID differs from descriptor');
if (!Array.isArray(skillMap.skills) || skillMap.skills.length !== 7) errors.push('expected seven mapped Skills');
const ids = new Set();
for (const skill of skillMap.skills || []) {
  if (!skill || typeof skill.id !== 'string' || ids.has(skill.id)) {
    errors.push(`invalid or duplicate Skill entry: ${skill?.id}`);
    continue;
  }
  ids.add(skill.id);
  if (!skill.path || path.isAbsolute(skill.path) || skill.path.split(/[\\/]/).includes('..')) {
    errors.push(`unsafe package-local Skill path: ${skill.path}`);
    continue;
  }
  const directory = path.resolve(root, skill.path);
  const relative = path.relative(root, directory);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    errors.push(`Skill path escapes this repository: ${skill.path}`);
    continue;
  }
  const file = path.join(directory, 'SKILL.md');
  if (!fs.existsSync(file)) errors.push(`missing Skill: ${skill.id}`);
  else if (!new RegExp(`^name: ${skill.id}$`, 'm').test(fs.readFileSync(file, 'utf8'))) errors.push(`Skill frontmatter name mismatch: ${skill.id}`);
}
for (const [alias, target] of Object.entries(skillMap.aliases || {})) {
  if (!ids.has(target)) errors.push(`alias ${alias} points outside this plugin: ${target}`);
}
if (packageMetadata.private !== false) errors.push('package must be publishable');
if (packageMetadata.name !== descriptor.id || packageMetadata.version !== descriptor.version) errors.push('package metadata differs from descriptor');
if (plugin.id !== descriptor.id || plugin.version !== descriptor.version) errors.push('plugin metadata differs from descriptor');

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`THEM Verification validation passed: ${ids.size} Skills`);
}
