'use strict';

const { pluginSkills, resolveSkillId } = require('../lib/skill-map');

describe('Verification local Skill map', () => {
  test('registers only six Skills with package-local paths', () => {
    const ids = pluginSkills.map(({ id }) => id);
    expect(ids).toEqual([
      'embedded-unit-test-generator', 'static-analysis',
      'embedded-bug-hunter', 'memory-analysis', 'embedded-production-test-tool',
      'embedded-test-documentation'
    ]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(pluginSkills.every(({ path }) => path.startsWith('skills/'))).toBe(true);
    expect(pluginSkills.some(({ path }) => path.includes('plugins/'))).toBe(false);
  });

  test('resolves only local Skill IDs and declared local aliases', () => {
    expect(resolveSkillId('tools-verification')).toBeNull();
    expect(resolveSkillId('quality-code-review')).toBeNull();
    expect(resolveSkillId('static-analysis')).toBe('static-analysis');
    expect(resolveSkillId('academic-paper')).toBeNull();
    expect(resolveSkillId('sr-screener')).toBeNull();
  });
});
