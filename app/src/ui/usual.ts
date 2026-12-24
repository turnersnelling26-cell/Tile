// What the contractor keeps for all jobs besides the material library: rates and conditions, and the ways they usually build (shared.ts says where).
import { useEffect, useState } from 'react';
import { noUsual, readUsual, writeUsual, type Usual } from '../core/price.ts';
import { keepWay, readWays, writeWays, type Way } from '../core/ways.ts';
import { shared } from './shared.ts';

/** Rates and conditions. */
export const usual = shared<Usual>('usual', 'tile-usual', noUsual, readUsual, writeUsual, here => here);
/** Ways of building, by name. */
const ways = shared<Way[]>('ways', 'tile-ways', () => [], readWays, writeWays, (here, brought) => brought.reduce((all, w) => all.some(x => x.name === w.name) ? all : keepWay(all, w), here));

const here = new Set<(w: Way[]) => void>();
/** Changes the kept ways, and tells the rest of this window: other windows hear of it by themselves. */
export const changeWays = (how: (now: Way[]) => Way[]): Promise<Way[]> => ways.change(how).then(next => { here.forEach(f => f(next)); return next; });

/** The kept ways, also when another window or the assistant changes them; null while they are read. */
export function useWays(): { list: Way[] | null; problem: string } {
  const [list, setList] = useState<Way[] | null>(null), [problem, setProblem] = useState('');
  useEffect(() => { let on = true; const read = () => void ways.read().then(w => { if (on) { setList(w); setProblem(''); } }, e => { if (on) setProblem((e as Error).message); }); read(); here.add(setList); const stop = ways.hear(read); return () => { on = false; here.delete(setList); stop(); }; }, []);
  return { list, problem };
}
