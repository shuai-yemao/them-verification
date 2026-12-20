'use strict';

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const root = fs.realpathSync(path.join(__dirname, '..'));
const pkg = require('../package.json');
const plugin = require('../.codex-plugin/plugin.json');
const market = require('../.agents/plugins/marketplace.json');
const ui = plugin.interface;
const ids = require('../skill-map.json').skills.map(item => item.id);
const text = file => fs.readFileSync(path.join(root, file), 'utf8');

test('one local marketplace with a complete Chinese Codex listing', () => {
  expect(market.name).toBe(pkg.name);
  expect(market.plugins).toHaveLength(1);
  expect(market.plugins[0]).toMatchObject({ name: pkg.name, source: { source: 'local', path: '.' } });
  expect(plugin).toMatchObject({ name: pkg.name, version: pkg.version, skills: './skills/', license: 'MIT', author: { name: 'TNSH' } });
  expect(ui.displayName).toBe('THEM ' + pkg.name.split('-').slice(1).map(s => s[0].toUpperCase() + s.slice(1)).join(' '));
  expect(market.interface.displayName).toBe(ui.displayName);
  expect(ui.websiteURL).toBe('https://github.com/shuai-yemao/' + pkg.name);
  expect(ui.developerName).toBe('TNSH');
  expect(ui.brandColor).toMatch(/^#[a-f0-9]{6}$/i);
  expect(ui.defaultPrompt).toHaveLength(3);
  expect(new Set(ui.defaultPrompt).size).toBe(3);
  for (const line of [ui.shortDescription, ui.longDescription, ...ui.defaultPrompt]) {
    expect(line).toMatch(/[\u4e00-\u9fff]/);
    expect(line).not.toMatch(/�|\?\?/);
  }
  for (const prompt of ui.defaultPrompt) expect(text('docs/getting-started.md')).toContain(prompt);
});

test('shipped PNG artwork is local and has the expected dimensions', () => {
  expect(ui.screenshots).toHaveLength(1);
  for (const [file, width, height] of [[ui.composerIcon,128,128],[ui.logo,512,512],[ui.screenshots[0],2160,572]]) {
    expect(file).toMatch(/^\.\/assets\/(previews\/)?[a-z-]+\.png$/);
    const target = fs.realpathSync(path.resolve(root, file));
    expect(target.startsWith(root + path.sep)).toBe(true);
    const buf = fs.readFileSync(target);
    expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect([buf.readUInt32BE(16), buf.readUInt32BE(20)]).toEqual([width,height]);
  }
  expect(text('README.md')).toContain(ui.screenshots[0].slice(2));
});

test('skill map, desktop entries and Chinese user guide agree', () => {
  const table = text('docs/skills.md');
  expect(new Set(ids).size).toBe(ids.length);
  const skillRoot = path.join(root,'skills');
  const entries = fs.readdirSync(skillRoot,{recursive:true}).filter(f => path.basename(f) === 'SKILL.md');
  expect(entries.sort()).toEqual(ids.map(id => path.join(id, 'SKILL.md')).sort());
  for (const id of ids) {
    expect(id).toMatch(/^[a-z0-9_-]+$/);
    const info = yaml.safeLoad(text('skills/' + id + '/agents/openai.yaml')).interface;
    for (const line of [info.display_name,info.short_description,info.default_prompt]) {
      expect(line).toMatch(/[\u4e00-\u9fff]/);
      expect(line).not.toMatch(/�|\?\?/);
    }
    expect(table).toContain('[' + info.display_name + '](../skills/' + id + '/SKILL.md)');
  }
  const readme = text('README.md');
  expect(readme).toContain('codex plugin marketplace add shuai-yemao/' + pkg.name + ' --ref main');
  for (const name of ['installation','getting-started','migration','skills','troubleshooting','development','release']) {
    expect(readme).toContain('docs/' + name + '.md');
    const body = text('docs/' + name + '.md');
    for (const [,link] of body.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(https?:|#)/.test(link)) continue;
      const resolved = fs.realpathSync(path.resolve(root, 'docs', link.split('#')[0]));
      expect(resolved.startsWith(root + path.sep)).toBe(true);
    }
  }
});
