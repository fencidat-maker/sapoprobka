const hull = [-.78, -.39, 0, .39, .78];
const diameter = .72;

export function boardContact(a, b) {
  if (Math.abs(b.x-a.x)>2.28 || Math.abs(b.z-a.z)>2.28) return;
  const sa=Math.sin(a.heading), ca=Math.cos(a.heading);
  const sb=Math.sin(b.heading), cb=Math.cos(b.heading);
  let contact;
  for (const i of hull) {
    for (const j of hull) {
      const dx = b.x + sb * j - a.x - sa * i;
      const dz = b.z + cb * j - a.z - ca * i;
      const squared = dx*dx + dz*dz;
      if (squared >= diameter*diameter) continue;
      const distance = Math.sqrt(squared);
      if (distance >= diameter || (contact && contact.depth >= diameter - distance)) continue;
      contact = distance > .0001
        ? { x: dx / distance, z: dz / distance, depth: diameter - distance }
        : { x: 1, z: 0, depth: diameter };
    }
  }
  return contact;
}

export function separateBoards(a, b, contact, av, bv) {
  const { x, z, depth } = contact;
  const correction = depth * .51;
  a.x -= x * correction;
  a.z -= z * correction;
  b.x += x * correction;
  b.z += z * correction;
  const closing = (av.x - bv.x) * x + (av.z - bv.z) * z;
  if (closing <= 0) return 0;
  const impulse = closing * .68;
  av.x -= impulse * x;
  av.z -= impulse * z;
  bv.x += impulse * x;
  bv.z += impulse * z;
  return closing;
}
