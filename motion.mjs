const fields = ['x', 'z', 'heading', 'time'];
export function snapshot(run) {
  return { ...run, people: run.people.map(npc => ({ ...npc,
    swimmer: npc.swimmer ? { ...npc.swimmer } : undefined })) };
}
function blend(before, after, alpha) {
  const result = { ...after };
  for (const key of fields) if (Number.isFinite(before[key]) && Number.isFinite(after[key]))
    result[key] = before[key] + (after[key] - before[key]) * alpha;
  return result;
}
export function interpolate(before, run, alpha) {
  if (!before) return run;
  const result = blend(before, run, alpha);
  result.people = run.people.map((npc, i) => {
    const old = before.people[i];
    if (!old || old.id !== npc.id) return npc;
    const actor = blend(old, npc, alpha);
    if (old.swimmer && npc.swimmer) actor.swimmer = blend(old.swimmer, npc.swimmer, alpha);
    return actor;
  });
  return result;
}
