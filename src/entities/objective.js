/** Атакуемые объекты режима живут отдельно от бойцов: они не должны попадать
 * в подсчёт состава, возрождение или ИИ как ещё один герой. */
export function objectiveTargets(game, owner = null) {
  const list = game.mode.objectives || [];
  return list.filter((o) => o.alive && (!owner || owner.team == null || o.team !== owner.team));
}

/** Урон объекту делегируется режиму: только он знает про пороги, щиты и победу. */
export function damageObjective(target, dmg, game, src) {
  if (!target?.alive || dmg <= 0 || target.invulT > 0) return 0;
  if (src && src.team != null && src.team === target.team) return 0;
  return game.mode.damageObjective ? game.mode.damageObjective(target, dmg, src) : 0;
}
