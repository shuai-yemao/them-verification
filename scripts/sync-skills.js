'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PLUGIN_ROOT = path.resolve(__dirname, '..');
const SOURCE_ID = 'https://github.com/shuai-yemao/them-verification';
const SKILL_MAPPINGS = [
  { id: 'embedded-unit-test-generator', projection: 'embedded-unit-test-generator' },
  { id: 'static-analysis', projection: 'static-analysis' },
  { id: 'embedded-bug-hunter', projection: 'embedded-bug-hunter' },
  { id: 'memory-analysis', projection: 'memory-analysis' }
];
const RETIRED_SKILL_MAPPINGS = [
  { id: 'tools-quality', projection: 'tools/tools-quality' }
];

function collectFiles(root) {
  const files = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const current = path.join(root, entry.name);
    if (entry.isDirectory()) files.push(...collectFiles(current));
    else if (entry.isFile()) files.push(current);
  }
  return files.sort();
}

function hashFile(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function sameHashMap(left, right) {
  const leftKeys = Object.keys(left || {}).sort();
  const rightKeys = Object.keys(right || {}).sort();
  return leftKeys.length === rightKeys.length
    && leftKeys.every((key, index) => key === rightKeys[index] && left[key] === right[key]);
}

function isWithin(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith(`..${path.sep}`)
    && relative !== '..' && !path.isAbsolute(relative));
}

function rewriteMarkdownLinks(content, sourceFile, projectedFile, sourceRoot, projectRoot, mappings) {
  const lines = content.split(/(?<=\n)/);
  let fenced = false;
  return lines.map((line) => {
    const body = line.replace(/\r?\n$/, '');
    if (/^\s*(?:```|~~~)/.test(body)) {
      fenced = !fenced;
      return line;
    }
    if (fenced) return line;
    const masked = body.replace(/(`+)(.*?)\1/g, (match) => ' '.repeat(match.length));
    const pattern = /!?\[[^\]]*\]\((?<target><[^>]+>|[^)\s]+)(?<tail>[^)]*)\)/g;
    const replacements = [];
    for (const match of masked.matchAll(pattern)) {
      const raw = match.groups.target;
      const value = raw.startsWith('<') ? raw.slice(1, -1) : raw;
      if (/^(?:#|[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) continue;
      const anchorAt = value.indexOf('#');
      const suffix = anchorAt < 0 ? '' : value.slice(anchorAt);
      const local = anchorAt < 0 ? value : value.slice(0, anchorAt);
      let resolved = path.resolve(path.dirname(sourceFile), decodeURIComponent(local.replace(/\\/g, '/')));
      if (isWithin(sourceRoot, resolved)) {
        const relative = path.relative(sourceRoot, resolved).split(path.sep);
        const mapping = mappings.find((item) => item.id === relative[0]);
        if (mapping) resolved = path.join(projectRoot, 'skills', mapping.projection, ...relative.slice(1));
      }
      let rewritten = path.relative(path.dirname(projectedFile), resolved).replace(/\\/g, '/');
      if (!rewritten.startsWith('.')) rewritten = `./${rewritten}`;
      rewritten += suffix;
      if (rewritten === value) continue;
      const start = match.index + match[0].indexOf(raw);
      replacements.push({ start, end: start + raw.length, value: raw.startsWith('<') ? `<${rewritten}>` : rewritten });
    }
    let rewritten = body;
    for (const replacement of replacements.reverse()) {
      rewritten = rewritten.slice(0, replacement.start) + replacement.value + rewritten.slice(replacement.end);
    }
    return rewritten + line.slice(body.length);
  }).join('');
}

function currentProjectionHashes(projectRoot, mappings) {
  const hashes = {};
  for (const mapping of mappings) {
    const directory = path.join(projectRoot, 'skills', mapping.projection);
    if (!fs.existsSync(directory)) continue;
    for (const filePath of collectFiles(directory)) {
      hashes[path.relative(path.join(projectRoot, 'skills'), filePath).replace(/\\/g, '/')] = hashFile(filePath);
    }
  }
  return hashes;
}

function syncSkills(options = {}) {
  const pluginRoot = path.resolve(options.pluginRoot || PLUGIN_ROOT);
  if (!path.isAbsolute(options.projectRoot || '')) {
    throw new Error('An explicit absolute projectRoot is required; this utility never guesses a global workspace.');
  }
  const projectRoot = path.resolve(options.projectRoot);
  const sourceRoot = path.join(pluginRoot, 'skills');
  const mappings = options.skillMappings || SKILL_MAPPINGS;
  const projectionRoot = path.join(projectRoot, 'skills');
  const markerPath = path.join(projectionRoot, '.them-verification-projections.json');
  const source = SOURCE_ID;
  const baselineHashes = options.baselineHashes || {};
  let previousGeneratedFiles;
  let previousSkillIds = [];
  const retiredBackups = [];
  if (!isWithin(projectRoot, projectionRoot) || !isWithin(projectRoot, markerPath)) {
    throw new Error('Projection path escaped project root.');
  }
  for (const mapping of mappings) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(mapping.id)
      || path.isAbsolute(mapping.projection)
      || mapping.projection.split(/[\\/]/).includes('..')) throw new Error(`Unsafe Skill projection: ${mapping.id}`);
    if (!fs.existsSync(path.join(sourceRoot, mapping.id, 'SKILL.md'))) {
      throw new Error(`Missing canonical Skill source: ${mapping.id}`);
    }
  }

  const markerExists = fs.existsSync(markerPath);
  if (markerExists) {
    const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
    const mappingIds = new Set(mappings.map(({ id }) => id));
    const knownIds = new Set([...mappingIds, ...RETIRED_SKILL_MAPPINGS.map(({ id }) => id)]);
    if (marker.source !== source || !Array.isArray(marker.skills) || marker.skills.some((id) => !knownIds.has(id))) {
      throw new Error('Projection marker does not match THEM Verification.');
    }
    previousSkillIds = marker.skills;
    const previousMappings = [...mappings, ...RETIRED_SKILL_MAPPINGS].filter(({ id }) => previousSkillIds.includes(id));
    if (!sameHashMap(currentProjectionHashes(projectRoot, previousMappings), marker.generatedFiles)) {
      throw new Error('Refusing to overwrite a modified projection.');
    }
    previousGeneratedFiles = marker.generatedFiles;
  } else {
    const occupied = mappings.find(({ projection }) => fs.existsSync(path.join(projectionRoot, projection)));
    if (occupied) throw new Error(`Refusing to replace unmarked projection: ${occupied.projection}`);
  }

  const token = `${process.pid}-${Date.now()}`;
  const stageRoot = path.join(projectRoot, `.them-verification-stage-${token}`);
  const backupRoot = path.join(projectRoot, `.them-verification-backup-${token}`);
  fs.mkdirSync(stageRoot, { recursive: true });
  fs.mkdirSync(backupRoot, { recursive: true });
  const generatedFiles = {};
  for (const mapping of mappings) {
    const sourceDirectory = path.join(sourceRoot, mapping.id);
    const targetDirectory = path.join(projectRoot, 'skills', mapping.projection);
    const stagedDirectory = path.join(stageRoot, mapping.projection);
    for (const sourceFile of collectFiles(sourceDirectory)) {
      const relative = path.relative(sourceDirectory, sourceFile);
      const stagedFile = path.join(stagedDirectory, relative);
      const projectedFile = path.join(targetDirectory, relative);
      fs.mkdirSync(path.dirname(stagedFile), { recursive: true });
      if (path.extname(sourceFile).toLowerCase() === '.md') {
        const markdown = fs.readFileSync(sourceFile, 'utf8');
        fs.writeFileSync(stagedFile, rewriteMarkdownLinks(markdown, sourceFile, projectedFile, sourceRoot, projectRoot, mappings), 'utf8');
      } else fs.copyFileSync(sourceFile, stagedFile);
      generatedFiles[path.relative(projectionRoot, projectedFile).replace(/\\/g, '/')] = hashFile(stagedFile);
    }
  }

  if (markerExists) for (const mapping of mappings.filter(({ id }) => !previousSkillIds.includes(id))) {
    const targetDirectory = path.join(projectRoot, 'skills', mapping.projection);
    if (!fs.existsSync(targetDirectory)) continue;
    const sourceDirectory = path.join(sourceRoot, mapping.id);
    const sourceFiles = collectFiles(sourceDirectory);
    const expectedTargets = new Set(sourceFiles.map((file) => path.join(targetDirectory, path.relative(sourceDirectory, file))));
    const existingTargets = collectFiles(targetDirectory);
    if (existingTargets.length !== sourceFiles.length || existingTargets.some((file) => !expectedTargets.has(file))) {
      throw new Error(`Refusing adoption with unrecognized files: ${mapping.projection}`);
    }
    for (const sourceFile of sourceFiles) {
      const targetFile = path.join(targetDirectory, path.relative(sourceDirectory, sourceFile));
      const relative = path.relative(projectRoot, targetFile).replace(/\\/g, '/');
      if (hashFile(targetFile) !== baselineHashes[relative]) {
        throw new Error(`Refusing unmarked projection that differs from frozen baseline: ${relative}`);
      }
    }
  }

  if (markerExists && sameHashMap(generatedFiles, previousGeneratedFiles)) {
    fs.rmSync(stageRoot, { recursive: true, force: true });
    fs.rmSync(backupRoot, { recursive: true, force: true });
    return { status: 'unchanged', markerPath };
  }

  const backedUp = [];
  const installed = [];
  try {
    for (const mapping of mappings) {
      const target = path.join(projectRoot, 'skills', mapping.projection);
      const staged = path.join(stageRoot, mapping.projection);
      const backup = path.join(backupRoot, mapping.projection);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      if (fs.existsSync(target)) {
        fs.renameSync(target, backup);
        backedUp.push(mapping.id);
      }
      fs.renameSync(staged, target);
      installed.push(mapping.id);
    }
    for (const mapping of RETIRED_SKILL_MAPPINGS.filter(({ id }) => previousSkillIds.includes(id))) {
      const target = path.join(projectRoot, 'skills', mapping.projection);
      const backup = path.join(backupRoot, mapping.projection);
      if (fs.existsSync(target)) {
        fs.mkdirSync(path.dirname(backup), { recursive: true });
        fs.renameSync(target, backup);
        retiredBackups.push({ target, backup });
      }
    }
    fs.mkdirSync(path.dirname(markerPath), { recursive: true });
    fs.writeFileSync(markerPath, `${JSON.stringify({ plugin: 'them-verification', projectRoot, source, skills: mappings.map(({ id }) => id), generatedFiles }, null, 2)}\n`, 'utf8');
  } catch (error) {
    for (const id of installed.reverse()) {
      const mapping = mappings.find((item) => item.id === id);
      fs.rmSync(path.join(projectRoot, 'skills', mapping.projection), { recursive: true, force: true });
    }
    for (const id of backedUp.reverse()) {
      const mapping = mappings.find((item) => item.id === id);
      fs.renameSync(path.join(backupRoot, mapping.projection), path.join(projectRoot, 'skills', mapping.projection));
    }
    for (const { target, backup } of retiredBackups.reverse()) {
      if (fs.existsSync(backup)) fs.renameSync(backup, target);
    }
    throw error;
  } finally {
    fs.rmSync(stageRoot, { recursive: true, force: true });
    fs.rmSync(backupRoot, { recursive: true, force: true });
  }
  return { status: markerExists ? 'updated' : 'created', markerPath };
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 2 || args[0] !== '--project-root' || !path.isAbsolute(args[1])) {
      throw new Error('Usage: node scripts/sync-skills.js --project-root <absolute-project-path>');
    }
    const result = syncSkills({ projectRoot: args[1] });
    console.log(`THEM Verification Skill projections ${result.status}: ${result.markerPath}`);
  } catch (error) {
    console.error(`THEM Verification Skill projection failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { SKILL_MAPPINGS, RETIRED_SKILL_MAPPINGS, syncSkills };
