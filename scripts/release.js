'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { prepare, check, sha, git, versionPattern, manifests, versionOf } = require('./release-plan');

function api(endpoint, ...args) {
  const result = execFileSync('gh', ['api', 'repos/' + process.env.GITHUB_REPOSITORY + '/' + endpoint, ...args],
    { encoding: 'utf8', windowsHide: true });
  return JSON.parse(result);
}
function output(fields) {
  for (const [key, value] of Object.entries(fields)) {
    check(!/[\r\n]/.test(String(value)), 'Invalid output');
    fs.appendFileSync(process.env.GITHUB_OUTPUT, key + '=' + value + '\n');
  }
}
function summary(message) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + '\n');
}
function repository(cwd) {
  return (...args) => git(cwd, args).trim();
}
function requireProtection(branch) {
  check(branch.protected, 'Protect main and require the validate check before publishing');
  const checks = branch.protection?.required_status_checks;
  check(checks?.contexts?.includes('validate') || checks?.checks?.some(c => c.context === 'validate'),
    'main must require validate');
}
function assertRelease(release, tag) {
  check(release.tag_name === tag && !release.draft && !release.prerelease, 'Missing stable release ' + tag);
}
function makePlan(env, cwd) {
  const run = repository(cwd);
  const base = run('rev-parse', 'refs/remotes/origin/main');
  const develop = run('rev-parse', 'refs/remotes/origin/develop');
  const source = env.SOURCE_SHA || develop;
  check(sha.test(source) && run('rev-parse', source + '^{commit}') === source, 'Expected full develop SHA');
  run('merge-base', '--is-ancestor', source, develop);
  if (env.MODE === 'auto') check(source === develop, 'Superseded develop push');
  check(env.GITHUB_SHA === base, 'main moved; start a new run');
  const result = prepare({ cwd, base, source, bump: env.BUMP, date: env.PLAN_DATE || new Date().toISOString().slice(0, 10),
    exportDir: env.EXPORT_DIR });
  check(!run('tag', '--list', 'v' + result.next), 'Target tag already exists');
  return result;
}
function initialInstall(cwd, base) {
  return !repository(cwd)('ls-tree', '--name-only', base, '--', '.github/workflows/release.yml');
}
function bootstrap(cwd, base, source, bump, date) {
  check(sha.test(base) && sha.test(source) && initialInstall(cwd, base), 'Bootstrap already installed or invalid SHA');
  const run = repository(cwd);
  check(run('ls-tree', '--name-only', source, '--', '.github/workflows/release.yml'), 'Missing release workflow');
  const plan = prepare({ cwd, base, source, bump, date });
  check(!run('tag', '--list', 'v' + plan.next), 'Target tag already exists');
  // A dangling commit only. No local branch, checkout, push or tag is changed.
  const candidate = run('commit-tree', plan.tree, '-p', base, '-p', source, '-m', 'Release v' + plan.next);
  return { ...plan, candidate };
}
function preview(plan) {
  output({ source: plan.source, tree: plan.tree, date: plan.date, version: plan.next });
  const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  summary('## ' + plan.current + ' → ' + plan.next + ' (' + plan.level + ')\n\n' +
    'main ' + plan.base + '\n\ndevelop ' + plan.source + '\n\nTree ' + plan.tree + '\n\n' +
    '### 变更与文件\n<pre>' + escape(plan.notes + '\n\n' + plan.files.join('\n')) + '</pre>\n\n' +
    '请核对兼容性、旧身份迁移、分支保护及发布权限。合入 main 后市场内容立即可见。');
}
function openCandidate(plan, env, cwd, request = api) {
  const run = repository(cwd);
  check(plan.tree === env.EXPECTED_TREE, 'Validated tree changed');
  const main = request('branches/main');
  requireProtection(main);
  check(main.commit.sha === plan.base, 'main changed after validation');
  assertRelease(request('releases/tags/v' + plan.current), 'v' + plan.current);
  check(/^\d+$/.test(env.GITHUB_RUN_ID) && ['manual', 'auto'].includes(env.MODE), 'Invalid run identity');
  const branch = 'codex/release/' + env.MODE + '/' + env.GITHUB_RUN_ID;
  const prs = request('pulls?state=open&base=main&per_page=100');
  check(prs.length < 100, 'Review open PRs before retrying');
  const active = prs.filter(p => p.head.repo?.full_name === env.GITHUB_REPOSITORY && p.head.ref.startsWith('codex/release/'));
  check(active.every(p => p.head.ref === branch), 'Another release PR is open');
  const title = 'Release v' + plan.next;
  const remote = run('ls-remote', 'origin', 'refs/heads/' + branch).split(/\s/)[0];
  let head = remote;
  if (remote) {
    check(run('show', '-s', '--format=%T %P', remote) === [plan.tree, plan.base, plan.source].join(' '),
      'Existing candidate differs; inspect before retrying');
  } else {
    head = run('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
      'commit-tree', plan.tree, '-p', plan.base, '-p', plan.source, '-m', title);
    run('push', 'origin', head + ':refs/heads/' + branch);
  }
  const pr = active[0] || request('pulls', '-f', 'base=main', '-f', 'head=' + branch, '-f', 'title=' + title,
    '-f', 'body=Validated tree ' + plan.tree + '\n\nSource ' + plan.source + '\n\nRun ' + env.GITHUB_RUN_ID +
    '\n\nUse a merge commit. Complete required checks and reviews before merging.');
  check(pr.head.sha === head && pr.head.repo.full_name === env.GITHUB_REPOSITORY, 'Unexpected PR head');
  summary('候选 PR ' + pr.html_url + '\n\n请完成所需审批，使用 Create a merge commit。合并后 CI 通过才可登记版本。');
  output({ number: pr.number, head });
}

function inspectMerge(cwd, commit, pr, repo, request = api, beforeMerge = false) {
  const run = repository(cwd);
  check(sha.test(commit), 'Invalid merge SHA');
  const parents = run('show', '-s', '--format=%P', commit).split(' ');
  const [base, candidate] = parents;
  const match = /^codex\/release\/(manual|auto|bootstrap)\/([0-9]+)$/.exec(pr.head.ref);
  check(match && pr.base.ref === 'main' && (beforeMerge ? pr.base.sha === base : pr.merged_at && pr.merge_commit_sha === commit) &&
    pr.head.repo?.full_name === repo && pr.head.sha === candidate && parents.length === 2, 'Not a release merge');
  if (match[1] === 'bootstrap') {
    check(match[2] === '0' && initialInstall(cwd, base), 'Bootstrap restricted to first install');
  } else if (!beforeMerge) {
    const owner = request('actions/runs/' + match[2]);
    check(owner.path === '.github/workflows/release.yml' && owner.head_sha === base &&
      owner.event === (match[1] === 'auto' ? 'workflow_run' : 'workflow_dispatch') &&
      owner.conclusion === 'success', 'Unverified release run');
    const jobs = request('actions/runs/' + match[2] + '/jobs').jobs;
    check(jobs.some(job => job.name === 'candidate' && job.conclusion === 'success'),
      'A simulation cannot authorize publication');
  }
  const tree = run('rev-parse', commit + '^{tree}');
  check(run('rev-parse', candidate + '^{tree}') === tree, 'Merge tree differs from candidate');
  const [prior, source, extra] = run('show', '-s', '--format=%P', candidate).split(' ');
  check(prior === base && source && !extra, 'Unexpected candidate parents');
  const version = JSON.parse(run('show', commit + ':package.json')).version;
  check(versionPattern.test(version), 'Invalid release version');
  for (const file of manifests) {
    check(versionOf(file, JSON.parse(run('show', commit + ':' + file))) === version, 'Version mismatch: ' + file);
  }
  const log = run('show', commit + ':CHANGELOG.md').split('\n');
  check(log[2]?.startsWith('## ' + version + ' · '), 'Missing changelog entry');
  const date = log[2].split(' · ')[1];
  const current = JSON.parse(run('show', base + ':package.json')).version;
  const diff = version.split('.').findIndex((v, i) => v !== current.split('.')[i]);
  const bump = match[1] === 'auto' ? 'auto' : ['major', 'minor', 'patch'][diff];
  const expected = prepare({ cwd, base, source, bump, date });
  check(expected.tree === tree && expected.next === version, 'Candidate reconstruction failed');
  return { tag: 'v' + version, commit, notes: expected.notes, mode: match[1] };
}

function register({ tag, commit, notes }, request = api) {
  check(sha.test(commit) && tag.startsWith('v') && versionPattern.test(tag.slice(1)), 'Invalid release identity');
  const target = () => request('git/matching-refs/tags/' + tag).find(r => r.ref === 'refs/tags/' + tag);
  const verify = ref => {
    check(ref, 'Tag missing');
    const obj = ref.object.type === 'tag' ? request('git/tags/' + ref.object.sha).object : ref.object;
    check(obj.type === 'commit' && obj.sha === commit, 'Tag points to a different commit');
  };
  const main = request('branches/main');
  requireProtection(main);
  check(main.commit.sha === commit, 'Refusing to publish stale main');
  const existing = target();
  if (existing) verify(existing);
  else {
    request('git/refs', '-f', 'ref=refs/tags/' + tag, '-f', 'sha=' + commit);
    verify(target());
  }
  // A 404 is the only acceptable reason to create a new release.
  let release;
  try {
    release = request('releases/tags/' + tag);
  } catch (error) {
    if (!/\(HTTP 404\)/.test(String(error.stderr))) throw error;
    request('releases', '-f', 'tag_name=' + tag, '-f', 'target_commitish=' + commit,
      '-f', 'name=THEM Verification ' + tag, '-f', 'body=' + notes);
    release = request('releases/tags/' + tag);
  }
  assertRelease(release, tag);
  verify(target());
  return release.html_url;
}

function publish(env, cwd, request = api) {
  const commit = env.TARGET_SHA;
  check(sha.test(commit) && repository(cwd)('rev-parse', 'HEAD') === commit, 'Invalid checkout');
  const prs = request('commits/' + commit + '/pulls');
  const pr = prs.find(p => p.merge_commit_sha === commit && p.head.ref.startsWith('codex/release/'));
  if (!pr && env.RECOVERY !== 'true') {
    summary('当前提交没有对应的发布 PR，跳过登记。');
    return;
  }
  check(pr, 'No matching release PR. Ordinary pushes never publish.');
  const release = inspectMerge(cwd, commit, pr, env.GITHUB_REPOSITORY, request);
  if (release.mode === 'bootstrap' && env.RECOVERY !== 'true') {
    summary('首次部署已合并。请用 recover 模拟核对后手动补登，未创建标签。');
    return;
  }
  check(env.RECOVERY === 'true' || release.mode === 'manual' || release.mode === env.MODE,
    'Mode changed. Use manual recovery.');
  const runs = request('actions/workflows/ci.yml/runs?branch=main&head_sha=' + commit);
  const ci = runs.workflow_runs.find(r => r.head_sha === commit && ['push', 'workflow_dispatch'].includes(r.event) && r.head_branch === 'main');
  check(ci?.conclusion === 'success', 'main CI must succeed first');
  if (env.DRY_RUN === 'true') {
    const main = request('branches/main');
    requireProtection(main);
    check(main.commit.sha === commit, 'Refusing to recover stale main');
    summary('模拟恢复 ' + release.tag + ' @ ' + commit + '，未写入。');
    return;
  }
  check(env.DRY_RUN === 'false', 'Missing write intent');
  summary('正式版本 ' + register(release, request));
}

if (require.main === module) {
  const action = process.argv[2];
  const env = process.env;
  const cwd = process.cwd();
  if (action === 'bootstrap') {
    const [, , , base, source, bump] = process.argv;
    console.log(JSON.stringify(bootstrap(cwd, base, source, bump, new Date().toISOString().slice(0, 10)), null, 2));
  } else if (action === 'check-pr') {
    inspectMerge(cwd, env.GITHUB_SHA, {
      head: { ref: env.GITHUB_HEAD_REF, sha: env.PR_HEAD, repo: { full_name: env.PR_REPO } },
      base: { ref: env.GITHUB_BASE_REF, sha: env.PR_BASE }
    }, env.GITHUB_REPOSITORY, api, true);
  } else if (action === 'preview') preview(makePlan(env, cwd));
  else if (action === 'open') openCandidate(makePlan(env, cwd), env, cwd);
  else if (action === 'publish') publish(env, cwd);
  else throw new Error('Expected preview, open or publish');
}
module.exports = { makePlan, openCandidate, inspectMerge, register, publish, requireProtection, bootstrap };
