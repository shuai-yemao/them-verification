'use strict';

const { pluginSkills, resolveSkillId } = require('../lib/skill-map');

describe('Verification local Skill map', () => {
  test('registers only seven Skills with package-local paths', () => {
    const ids = pluginSkills.map(({ id }) => id);
    expect(ids).toEqual([
      'tools-verification', 'tools-quality', 'embedded-unit-test-generator', 'static-analysis',
      'embedded-bug-hunter', 'memory-analysis', 'embedded-production-test-tool'
    ]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(pluginSkills.every(({ path }) => path.startsWith('skills/'))).toBe(true);
    expect(pluginSkills.some(({ path }) => path.includes('plugins/'))).toBe(false);
  });

  test('resolves only local Skill IDs and declared local aliases', () => {
    expect(resolveSkillId('tools-verification')).toBe('tools-verification');
    expect(resolveSkillId('quality-code-review')).toBe('tools-quality');
    expect(resolveSkillId('static-analysis')).toBe('static-analysis');
    expect(resolveSkillId('academic-paper')).toBeNull();
    expect(resolveSkillId('sr-screener')).toBeNull();
  });
});
