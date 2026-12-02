'use strict';

const { validateDescriptor } = require('../lib/contracts');
const descriptor = require('../descriptor.json');
const packageMetadata = require('../package.json');
const plugin = require('../plugin.json');
const codex = require('../.codex-plugin/plugin.json');
const cursor = require('../.cursor-plugin/plugin.json');
const codexMarketplace = require('../.agents/plugins/marketplace.json');
const cursorMarketplace = require('../.cursor-plugin/marketplace.json');

function validateManifests() {
  const errors = [];
  const checked = validateDescriptor(descriptor);
  if (!checked.valid) errors.push(...checked.errors);
  for (const [name, manifest] of Object.entries({ plugin, codex, cursor })) {
    if (manifest.id && manifest.id !== descriptor.id) errors.push(`${name} ID differs`);
    if (manifest.name && manifest.name !== descriptor.id) errors.push(`${name} name differs`);
    if (manifest.version !== descriptor.version) errors.push(`${name} version differs`);
  }
  if (codexMarketplace.name !== 'them-verification') errors.push('Codex single-plugin source name mismatch');
  if (codexMarketplace.interface?.displayName !== 'THEM Verification') errors.push('Codex marketplace display name mismatch');
  if (!Array.isArray(codexMarketplace.plugins) || codexMarketplace.plugins.length !== 1
    || codexMarketplace.plugins[0]?.name !== descriptor.id) errors.push('Codex marketplace must register only this plugin');
  if (!Array.isArray(cursorMarketplace.plugins) || cursorMarketplace.plugins.length !== 1
    || cursorMarketplace.plugins[0]?.name !== descriptor.id) errors.push('Cursor marketplace must register only this plugin');
  else if (cursorMarketplace.plugins[0].source !== '.'
    || !cursorMarketplace.plugins[0].description?.startsWith('THEM Verification')) errors.push('Cursor marketplace metadata mismatch');
  if (packageMetadata.name !== descriptor.id || packageMetadata.version !== descriptor.version) {
    errors.push('package metadata identity differs');
  }
  if (JSON.stringify(plugin.hosts) !== JSON.stringify(['codex', 'cursor'])) errors.push('host list differs from package scope');
  for (const [name, manifest] of Object.entries({ plugin, codex, cursor })) {
    if (!manifest.skills) errors.push(`${name} has no skills root`);
  }
  return { valid: errors.length === 0, errors };
}

if (require.main === module) {
  const result = validateManifests();
  if (!result.valid) {
    console.error(result.errors.join('\n'));
    process.exitCode = 1;
  } else console.log('THEM Verification manifests validated: package, plugin, Codex, Cursor');
}

module.exports = { validateManifests };
