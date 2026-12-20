'use strict';

// Build a candidate with a private Git index. Never change the checkout or its real index.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const manifests = [
  'package.json', 'package-lock.json', 'descriptor.json', 'plugin.json',
  '.codex-plugin/plugin.json', '.cursor-plugin/plugin.json', '.cursor-plugin/marketplace.json'
];
const sha = /^[a-f0-9]{40}$/;
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function increment(version, bump) {
  check(versionPattern.test(version), 'Invalid stable version');
  const parts = version.split('.').map(Number);
  const i = ['major', 'minor', 'patch'].indexOf(bump);
  check(i >= 0, 'Invalid bump');
  parts[i]++;
  check(parts.every(Number.isSafeInteger), 'Version overflow');
  return parts.fill(0, i + 1).join('.');
}
function classify(messages) {
  check(messages.length, 'No new commits');
  let result = 'patch';
  for (const msg of messages) {
    const prefix = /^([a-z][a-z0-9-]*)(?:\([^)]+\))?(!)?:\s+\S/i.exec(msg);
    check(prefix, 'Unclassified commit: choose a manual bump');
    if (prefix[2] || /^BREAKING[ -]CHANGE:\s*\S/m.test(msg)) result = 'major';
    if (prefix[1].toLowerCase() === 'feat' && result !== 'major') result = 'minor';
  }
  return result;
}
function versionOf(file, data) {
  if (file === '.cursor-plugin/marketplace.json') return data.plugins[0].version;
  if (file === 'package-lock.json') check(data.packages[''].version === data.version, 'Lock root mismatch');
  return data.version;
}
function update(file, body, current, next) {
  check(versionOf(file, JSON.parse(body)) === current, file + ' version mismatch');
  const re = /("version"\s*:\s*")([^"]+)"/;
  const replace = text => text.replace(re, (_, prefix, v) => {
    check(v === current, 'Unexpected version field in ' + file);
    return prefix + next + '"';
  });
  let result = replace(body);
  if (file === 'package-lock.json') {
    const i = result.search(/"packages"\s*:\s*\{\s*""\s*:/);
    check(i >= 0, 'Missing lock root');
    result = result.slice(0, i) + replace(result.slice(i));
  }
  check(versionOf(file, JSON.parse(result)) === next, 'Failed to update ' + file);
  return result;
}
function git(cwd, args, options = {}) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true,
    maxBuffer: 16 * 1024 * 1024, ...options });
}
function prepare({ cwd, base, source, bump, date, exportDir }) {
  check(sha.test(base) && sha.test(source), 'Expected full commit IDs');
  check(/^\d{4}-\d\d-\d\d$/.test(date), 'Invalid release date');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'them-plan-'));
  const env = { ...process.env, GIT_INDEX_FILE: path.join(tmp, 'index') };
  const run = (...args) => git(cwd, args, { env }).trimEnd();
  try {
    const current = JSON.parse(run('show', base + ':package.json')).version;
    check(versionPattern.test(current), 'Invalid base version');
    const previous = 'v' + current;
    const first = base === '3568adb5609d48fa5879cbbb609d64c4328e2ed4' && !run('ls-tree', '--name-only', base, '--', '.github/workflows/release.yml') && !run('tag', '--list', previous);
    if (!first) check(run('rev-parse', 'refs/tags/' + previous + '^{commit}') === base,
      'main is not the last tagged release. Recover its release before continuing.');
    const range = base + '..' + source;
    const commits = run('log', '--no-merges', '--format=%H%x00%B%x00', range)
      .split('\0').map(s => s.trim());
    const messages = [];
    for (let i = 0; i + 1 < commits.length; i += 2) {
      check(sha.test(commits[i]) && commits[i + 1], 'Unexpected commit history');
      messages.push({ id: commits[i], text: commits[i + 1] });
    }
    check(messages.length, 'No new changes since the last release');
    const level = bump === 'auto' ? classify(messages.map(m => m.text)) : bump;
    const next = increment(current, level);
    const merged = run('merge-tree', '--write-tree', base, source);
    check(sha.test(merged) && merged !== run('rev-parse', base + '^{tree}'), 'Empty candidate');
    run('read-tree', merged);
    function write(file, body) {
      const entry = run('ls-tree', merged, '--', file);
      check(entry.startsWith('100644 blob '), 'Expected regular file: ' + file);
      const hash = git(cwd, ['hash-object', '-w', '--stdin'], { input: body, env }).trim();
      run('update-index', '--cacheinfo', '100644,' + hash + ',' + file);
    }
    const read = file => git(cwd, ['show', merged + ':' + file], { env });
    for (const file of manifests) write(file, update(file, read(file), current, next));
    const notes = messages.map(({ id, text }) => '- ' + id.slice(0, 8) + ' ' +
      text.split('\n')[0].replace(/[<>@]/g, c => ({ '<': '&lt;', '>': '&gt;', '@': '＠' })[c])).join('\n');
    const log = read('CHANGELOG.md').replace(/\r\n/g, '\n');
    check(log.startsWith('# 更新记录\n') && !log.includes('## ' + next + ' '), 'Invalid CHANGELOG');
    write('CHANGELOG.md', '# 更新记录\n\n## ' + next + ' · ' + date + '\n\n' + notes + '\n' +
      log.slice('# 更新记录\n'.length));
    const readme = read('README.md');
    const title = '**当前版本 ' + current + '**';
    check(readme.includes(title), 'README version mismatch');
    write('README.md', readme.replace(title, '**当前版本 ' + next + '**'));
    const tree = run('write-tree');
    const files = run('diff', '--name-status', base, tree).split('\n');
    if (exportDir) {
      check(!fs.existsSync(exportDir), 'Candidate output already exists');
      fs.mkdirSync(exportDir);
      run('checkout-index', '--all', '--prefix=' + path.resolve(exportDir).replace(/\\/g, '/') + '/');
    }
    return { base, source, current, next, level, tree, date, files, notes };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
module.exports = { prepare, classify, increment, update, versionOf, manifests, git, check, sha, versionPattern };
