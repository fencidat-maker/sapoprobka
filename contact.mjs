const hull = [-.78, -.39, 0, .39, .78];
const diameter = .72;

export function boardContact(a, b) {
  let contact;
  for (const i of hull) {
    for (const j of hull) {
      const dx = b.x + Math.sin(b.heading) * j - a.x - Math.sin(a.heading) * i;
      const dz = b.z + Math.cos(b.heading) * j - a.z - Math.cos(a.heading) * i;
      const distance = Math.hypot(dx, dz);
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
