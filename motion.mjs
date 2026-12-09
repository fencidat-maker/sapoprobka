const fields = ['x', 'z', 'heading', 'time'];
function copyPose(source, target) {
  for (const key of fields) target[key] = source[key];
  target.id = source.id;
  return target;
}
export function snapshot(run, reuse = { people: [] }) {
  copyPose(run, reuse);
  reuse.people.length = run.people.length;
  for (let i=0; i<run.people.length; i++) {
    const npc = run.people[i];
    const pose = reuse.people[i] ||= {};
    copyPose(npc, pose);
    if (npc.swimmer) copyPose(npc.swimmer, pose.swimmer ||= {});
    else pose.swimmer = undefined;
  }
  return reuse;
}
function blend(before, after, alpha, result) {
  Object.assign(result, after);
  for (const key of fields) if (Number.isFinite(before[key]) && Number.isFinite(after[key]))
    result[key] = before[key] + (after[key] - before[key]) * alpha;
  return result;
}
export function interpolate(before, run, alpha, reuse = { people: [] }) {
  if (!before) return run;
  const people = reuse.people;
  blend(before, run, alpha, reuse);
  reuse.people = people;
  people.length = run.people.length;
  for (let i=0; i<run.people.length; i++) {
    const npc = run.people[i], old = before.people[i];
    const actor = people[i] ||= {};
    const swimmer = actor.swimmer;
    if (!old || old.id !== npc.id) Object.assign(actor, npc);
    else {
      blend(old, npc, alpha, actor);
      if (old.swimmer && npc.swimmer)
        actor.swimmer = blend(old.swimmer, npc.swimmer, alpha, swimmer === npc.swimmer ? {} : swimmer || {});
    }
  }
  return reuse;
}
