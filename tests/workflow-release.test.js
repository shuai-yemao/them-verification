'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { classify, increment, update, manifests, prepare, git, versionOf } = require('../scripts/release-plan');
const { register, publish, inspectMerge, makePlan, requireProtection, openCandidate, bootstrap } = require('../scripts/release');
const root = path.resolve(__dirname, '..');
const yaml = require('js-yaml');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const run = yaml.safeLoad(read('.github/workflows/release.yml'));
const repo = 'fixture/workflow';

test.each([
  [['fix: 修复', 'docs: 更新'], 'patch', '2.1.7'],
  [['docs: guide', 'feat(ci): new'], 'minor', '2.2.0'],
  [['feat: first', 'fix!: remove'], 'major', '3.0.0'],
  [['chore: change\n\nBREAKING CHANGE: new API', 'feat: also'], 'major', '3.0.0']
])('classifies %j', (messages, bump, next) => {
  expect(classify(messages)).toBe(bump);
  expect(increment('2.1.6', bump)).toBe(next);
});
test('unreliable histories and invalid versions require intervention', () => {
  expect(() => classify([])).toThrow();
  expect(() => classify(['misc'])).toThrow();
  expect(() => increment('1.2.3-rc1', 'patch')).toThrow();
  expect(() => increment('1.2.3', 'other')).toThrow();
  expect(() => update('package.json', '{"version":"1.1.0"}', '1.0.0', '2.0.0')).toThrow();
  expect(() => update('package-lock.json', '{"version":"1.0.0","packages":{"":{"version":"2.0.0"}}}',
    '1.0.0', '2.0.0')).toThrow();
});
test('manual and dry-run defaults, read-only preview and serialized writes', () => {
  const inputs = run.on.workflow_dispatch.inputs;
  expect(inputs.dry_run.default).toBe(true);
  expect(inputs.operation.default).toBe('prepare');
  expect(run.permissions).toEqual({ contents: 'read' });
  expect(run.jobs.preview.permissions).toBeUndefined();
  expect(Object.values(run.jobs['recovery-preview'].permissions).every(p => p === 'read')).toBe(true);
  expect(run.jobs.publish.if).toContain('inputs.dry_run == false');
  expect(run.jobs.preview.if).toContain("vars.RELEASE_MODE == 'auto'");
  expect(run.jobs.candidate.if).toContain('inputs.dry_run == false');
  expect(run.jobs.candidate.needs).toBe('preview');
  expect(run.jobs.candidate.concurrency).toEqual(run.jobs.publish.concurrency);
  expect(run.jobs.publish.concurrency['cancel-in-progress']).toBe(false);
  expect(JSON.stringify(run.jobs.preview)).not.toMatch(/secrets\./);
  expect(run.on.workflow_run.branches).toEqual(['develop', 'main']);
});
test('CI uses immutable Action revisions and keeps all checks', () => {
  const ci = yaml.safeLoad(read('.github/workflows/ci.yml'));
  for (const flow of [ci, run]) {
    for (const job of Object.values(flow.jobs)) {
      for (const step of job.steps) if (step.uses) expect(step.uses).toMatch(/@[a-f0-9]{40}$/);
    }
  }
  expect(ci.jobs.validate.steps.map(s => s.run)).toEqual(expect.arrayContaining([
    'npm test', 'npm run validate', 'npm run validate:manifests', 'npm run validate:links'
  ]));
});

function branch(commit) {
  return { protected: true, protection: { required_status_checks: { contexts: ['validate'] } }, commit: { sha: commit } };
}
test('unprotected or incomplete main policy stops writes', () => {
  expect(() => requireProtection({ protected: false })).toThrow();
  expect(() => requireProtection({ protected: true })).toThrow();
});

function fakeGitHub(commit) {
  const state = { writes: [], main: commit };
  function request(endpoint, ...args) {
    if (endpoint === 'branches/main') return branch(state.main);
    if (endpoint.startsWith('git/matching-refs/')) return state.tag ? [state.tag] : [];
    if (endpoint === 'git/refs') {
      state.writes.push('tag');
      state.tag = { ref: args[1].slice(4), object: { type: 'commit', sha: args[3].slice(4) } };
      return state.tag;
    }
    if (endpoint.startsWith('releases/tags/')) {
      if (state.release) return state.release;
      throw Object.assign(new Error('Missing release'), { stderr: '(HTTP 404)' });
    }
    if (endpoint === 'releases') {
      state.writes.push('release');
      state.release = { tag_name: args[1].split('=')[1], html_url: 'test-url', draft: false, prerelease: false };
      return state.release;
    }
    throw new Error('Unexpected request ' + endpoint);
  }
  return { state, request };
}
const item = { tag: 'v2.1.7', commit: 'a'.repeat(40), notes: 'fix: change' };
test('same SHA retries are idempotent, conflicting SHA never overwrites a tag', () => {
  const { state, request } = fakeGitHub(item.commit);
  expect(register(item, request)).toBe('test-url');
  expect(register(item, request)).toBe('test-url');
  expect(state.writes).toEqual(['tag', 'release']);
  state.tag.object.sha = 'b'.repeat(40);
  expect(() => register(item, request)).toThrow(/different commit/);
  expect(state.writes).toHaveLength(2);
});
test('tag-only interruption, failed API and stale main', () => {
  const { state, request } = fakeGitHub(item.commit);
  state.main = 'b'.repeat(40);
  expect(() => register(item, request)).toThrow(/stale/);
  expect(state.writes).toEqual([]);
  state.main = item.commit;
  expect(() => register(item, (endpoint, ...args) => {
    if (endpoint.startsWith('releases/')) throw new Error('HTTP 403');
    return request(endpoint, ...args);
  })).toThrow('HTTP 403');
  expect(state.writes).toEqual(['tag']);
  register(item, request);
  expect(state.writes).toEqual(['tag', 'release']);
  state.release.draft = true;
  expect(() => register(item, request)).toThrow(/stable/);
});

describe('local Git rehearsal with simulated GitHub endpoints', () => {
  let cwd, base, source, candidate, merged, plan, pr, env;
  const g = (...args) => git(cwd, args).trim();
  const date = '2026-12-20';
  beforeAll(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-rel-'));
    g('init', '-q', '-b', 'main');
    for (const [key, value] of Object.entries({
      'user.name': 'Release Test', 'user.email': 'test@example.invalid',
      'core.autocrlf': 'false', 'commit.gpgsign': 'false', 'tag.gpgsign': 'false'
    })) g('config', key, value);
    for (const file of manifests) {
      const dest = path.join(cwd, file);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const current = JSON.parse(read('package.json')).version;
      fs.writeFileSync(dest, update(file, read(file), current, '2.1.6'));
    }
    fs.writeFileSync(path.join(cwd, 'README.md'), '**当前版本 2.1.6**\n');
    fs.writeFileSync(path.join(cwd, 'CHANGELOG.md'), '# 更新记录\r\n\r\n## 2.1.6\r\n');
    g('add', '.');
    g('commit', '-qm', 'chore: baseline');
    base = g('rev-parse', 'HEAD');
    g('tag', 'v2.1.6');
    g('update-ref', 'refs/remotes/origin/main', base);
    fs.writeFileSync(path.join(cwd, 'example.txt'), 'Example');
    fs.mkdirSync(path.join(cwd, '.github/workflows'), { recursive: true });
    fs.writeFileSync(path.join(cwd, '.github/workflows/release.yml'), 'name: test');
    g('add', '.');
    g('commit', '-qm', 'feat: example');
    source = g('rev-parse', 'HEAD');
    g('update-ref', 'refs/remotes/origin/develop', source);
    env = { GITHUB_SHA: base, MODE: 'manual', BUMP: 'patch', PLAN_DATE: date, GITHUB_RUN_ID: '42' };
    plan = makePlan(env, cwd);
    candidate = g('commit-tree', plan.tree, '-p', base, '-p', source, '-m', 'Release v2.1.7');
    merged = g('commit-tree', plan.tree, '-p', base, '-p', candidate, '-m', 'Merge PR');
    pr = { head: { ref: 'codex/release/manual/42', sha: candidate, repo: { full_name: repo } },
      base: { ref: 'main', sha: base }, merged_at: date, merge_commit_sha: merged };
  }, 60000);
  afterAll(() => fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 3 }));
  test('dry run preserves checkout, index and tags; writes only the isolated export', () => {
    const out = path.join(cwd, 'export');
    const before = g('write-tree');
    try {
      const first = prepare({ cwd, base, source, date, bump: 'patch', exportDir: out });
      expect(first.tree).toBe(plan.tree);
      expect(first.notes).toContain('feat: example');
      for (const name of manifests) {
        expect(versionOf(name, JSON.parse(fs.readFileSync(path.join(out, name), 'utf8')))).toBe('2.1.7');
      }
      expect(fs.readFileSync(path.join(out, 'README.md'), 'utf8')).toContain('2.1.7');
      expect(fs.readFileSync(path.join(out, 'CHANGELOG.md'), 'utf8')).toContain('## 2.1.7');
      expect(g('write-tree')).toBe(before);
      expect(g('tag')).toBe('v2.1.6');
    } finally { fs.rmSync(out, { recursive: true, force: true }); }
    expect(g('status', '--porcelain')).toBe('');
  }, 30000);
  test('auto selects minor, rejects outdated input and empty range', () => {
    expect(makePlan({ ...env, MODE: 'auto', BUMP: 'auto' }, cwd).next).toBe('2.2.0');
    expect(() => makePlan({ ...env, MODE: 'auto', SOURCE_SHA: base }, cwd)).toThrow(/Superseded/);
    expect(() => makePlan({ ...env, SOURCE_SHA: base }, cwd)).toThrow(/No new/);
    expect(() => makePlan({ ...env, GITHUB_SHA: source }, cwd)).toThrow(/moved/);
  }, 30000);
  test('competing PR or changed candidate stops before any push', () => {
    expect(() => openCandidate(plan, env, cwd)).toThrow(/tree changed/);
    expect(() => openCandidate(plan, { ...env, GITHUB_REPOSITORY: repo, EXPECTED_TREE: plan.tree }, cwd, key => {
      if (key === 'branches/main') return branch(base);
      if (key.startsWith('releases/tags')) return { tag_name: 'v2.1.6' };
      if (key.startsWith('pulls?')) return [{ head: { ref: 'codex/release/manual/41', repo: { full_name: repo } } }];
      throw new Error('unexpected write');
    })).toThrow(/Another release/);
  });
  test('bootstrap is reproducible and cannot run twice', () => {
    const first = bootstrap(cwd, base, source, 'patch', date);
    expect(first.tree).toBe(plan.tree);
    expect(g('rev-parse', 'HEAD')).toBe(source);
    expect(() => bootstrap(cwd, source, source, 'patch', date)).toThrow(/already installed/);
    const initial = { ...pr, head: { ...pr.head, ref: 'codex/release/bootstrap/0' } };
    expect(inspectMerge(cwd, merged, initial, repo, null, true).mode).toBe('bootstrap');
  }, 30000);
  test('merge candidate must be reproducible and from this repository', () => {
    expect(inspectMerge(cwd, merged, pr, repo, null, true).tag).toBe('v2.1.7');
    expect(() => inspectMerge(cwd, merged, pr, 'foreign/repo', null, true)).toThrow();
    const wrong = g('commit-tree', g('rev-parse', base + '^{tree}'), '-p', base, '-p', candidate, '-m', 'drift');
    expect(() => inspectMerge(cwd, wrong, pr, repo, null, true)).toThrow(/differs/);
  }, 30000);
  test('CI failure, dry recovery, successful registration and retry', () => {
    g('switch', '--detach', '-q', merged);
    const { state, request } = fakeGitHub(merged);
    const inputs = { MODE: 'manual', TARGET_SHA: merged, GITHUB_REPOSITORY: repo, DRY_RUN: 'false' };
    let result = 'failure';
    const api = (key, ...args) => {
      if (key.startsWith('commits/')) return [pr];
      if (key === 'actions/runs/42') return { path: '.github/workflows/release.yml', head_sha: base,
        event: 'workflow_dispatch', conclusion: 'success' };
      if (key === 'actions/runs/42/jobs') return { jobs: [{ name: 'candidate', conclusion: 'success' }] };
      if (key.startsWith('actions/workflows/ci.yml')) return { workflow_runs: [
        { event: 'push', head_sha: merged, head_branch: 'main', conclusion: result }
      ] };
      return request(key, ...args);
    };
    const previous = process.env.GITHUB_STEP_SUMMARY;
    process.env.GITHUB_STEP_SUMMARY = path.join(cwd, 'test-summary');
    try {
      expect(() => publish(inputs, cwd, key => key.endsWith('/jobs') ? { jobs: [] } : api(key))).toThrow(/simulation/);
      expect(() => publish(inputs, cwd, api)).toThrow(/CI must succeed/);
      result = 'success';
      publish({ ...inputs, DRY_RUN: 'true', RECOVERY: 'true' }, cwd, api);
      expect(state.writes).toEqual([]);
      publish(inputs, cwd, api);
      publish(inputs, cwd, api);
      expect(state.writes).toEqual(['tag', 'release']);
    } finally {
      if (previous === undefined) delete process.env.GITHUB_STEP_SUMMARY;
      else process.env.GITHUB_STEP_SUMMARY = previous;
      fs.rmSync(path.join(cwd, 'test-summary'), { force: true });
    }
  }, 60000);
});

test('robot merges only verified auto PRs and schedules main CI', () => {
  const flow = yaml.safeLoad(read('.github/workflows/merge.yml'));
  const job = flow.jobs.merge;
  expect(job.if).toContain("vars.RELEASE_AUTO_MERGE == 'enabled'");
  const script = job.steps.at(-1).run;
  expect(script).toContain('node scripts/release.js check-pr');
  expect(script).toContain('gh workflow run ci.yml --ref main');
  expect(script).toContain('sha="$head"');
  expect(script).not.toContain('--admin');
  expect(read('.github/workflows/ci.yml')).toContain('workflow_dispatch:');
});

test('only the exact same-repo bot PR may request its required CI run', () => {
  const script = yaml.safeLoad(read('.github/workflows/merge.yml')).jobs.merge.steps.at(-1).run;
  for (const guard of ['.user.login == "github-actions[bot]"', '.head.repo.full_name == $r',
    '.head.sha == $h', '.base.sha == $b', 'event=pull_request', '.actor.login == "github-actions[bot]"',
    'actions/runs/$id/approve', '[[ "$result" == success ]]']) expect(script).toContain(guard);
  expect(script.indexOf('actions/runs/$id/approve')).toBeLessThan(script.indexOf('pulls/$number/merge'));
  expect(script).not.toContain('gh workflow run ci.yml --ref "$branch"');
});
