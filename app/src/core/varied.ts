// The order things stand in when nothing was asked for: as on a showroom wall, where no two neighbors are alike.

/** Puts as many as `first` in front so that each differs from those before it, in every trait that `traits` names (the weightiest first). The rest keep their order. */
export function varied<T>(items: T[], traits: (item: T) => (string | null)[], first = 80): T[] {
  const left = items.map(item => ({ item, of: traits(item) })), seen = new Map<string, number>(), out: T[] = [];
  const cost = (of: (string | null)[]) => of.reduce((t, v, i) => t + (seen.get(`${i}/${v}`) ?? 0) * (of.length - i), 0);
  while (left.length && out.length < first) {
    let best = 0, least = Infinity;
    for (let i = 0; i < left.length && least > 0; i++) { const c = cost(left[i].of); if (c < least) { least = c; best = i; } }
    const [{ item, of }] = left.splice(best, 1); of.forEach((v, i) => seen.set(`${i}/${v}`, (seen.get(`${i}/${v}`) ?? 0) + 1)); out.push(item);
  }
  return [...out, ...left.map(l => l.item)];
}
