'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const { pluginSkills } = require('../lib/skill-map');
const externalVerificationSkills = [
  'embedded-unit-test-generator',
  'static-analysis',
  'embedded-bug-hunter',
  'memory-analysis'
];

describe('Verification bundled Skills', () => {
  test.each(externalVerificationSkills)('%s is physically present in the plugin', (skillId) => {
    const entry = pluginSkills.find((skill) => skill.id === skillId);
    const file = path.join(root, entry.path, 'SKILL.md');
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.readFileSync(file, 'utf8')).toMatch(new RegExp(`^name: ${skillId}$`, 'm'));
  });

  test('maps exactly the seven Skills shipped by this package', () => {
    expect(pluginSkills).toHaveLength(7);
    expect(pluginSkills.every((skill) => fs.existsSync(path.join(root, skill.path, 'SKILL.md')))).toBe(true);
  });
});
