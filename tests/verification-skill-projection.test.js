'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { validateSkillLinks } = require('../lib/skill-links');

const root = path.resolve(__dirname, '..');
const syncScript = path.join(root, 'scripts', 'sync-skills.js');

describe('Verification Skill projection CLI', () => {
  test('refuses to infer a target project path', () => {
    const result = spawnSync(process.execPath, [syncScript], { cwd: root, encoding: 'utf8' });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/--project-root/);
  });

  test('writes only under an explicitly supplied project root', () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'them-verification-project-'));
    try {
      const result = spawnSync(process.execPath, [syncScript, '--project-root', projectRoot], { cwd: root, encoding: 'utf8' });
      expect(result.status).toBe(0);
      const skillPath = path.join(projectRoot, 'skills', 'tools', 'tools-quality', 'SKILL.md');
      const markerPath = path.join(projectRoot, 'skills', '.them-verification-projections.json');
      expect(fs.existsSync(skillPath)).toBe(true);
      expect(fs.existsSync(markerPath)).toBe(true);
      const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
      expect(marker.plugin).toBe('mcu-workbench-verification');
      expect(marker.projectRoot).toBe(projectRoot);
      expect(validateSkillLinks({ root: path.join(projectRoot, 'skills'), boundaryRoot: path.join(projectRoot, 'skills') }).summary.errors).toBe(0);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });
});
