'use strict';

const skillMap = require('../skill-map.json');
const byId = new Map(skillMap.skills.map((skill) => [skill.id, skill]));

function resolveSkillId(id) {
  if (byId.has(id)) return id;
  const target = skillMap.aliases?.[id];
  return target && byId.has(target) ? target : null;
}

module.exports = {
  pluginSkills: skillMap.skills,
  resolveSkillId
};
