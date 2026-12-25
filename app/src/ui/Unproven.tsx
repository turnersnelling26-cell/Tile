// Says once, over a list, how many of its materials nobody has compared with the real product, and shows which. A line itself keeps only a small mark.
import type { Material } from '../core/job.ts';
import { plural } from '../core/words.ts';
import { countOpen, OPEN_WORDS, openOf } from './open.ts';

export const UnprovenMark = ({ of: m }: { of?: Material }) => { const words = OPEN_WORDS[(m && openOf(m)) ?? 'own']; return <span className="unproven-mark" role="img" aria-label={words} title={words}>?</span>; };

export function UnprovenLine({ of: list, open, onOpen, how }: { of: Material[]; open: boolean; onOpen: (open: boolean) => void; /** What to do about them, shown with them. */ how: string }) {
  const n = countOpen(list);
  if (!n.all) return n.of ? <p className="unproven done">All {n.of} checked against the real product.</p> : null;
  const from = [n.catalog && `${n.catalog} from the catalog`, n.own && `${n.own} entered by hand`, n['stand-in'] && plural(n['stand-in'], 'stand-in')].filter(Boolean).join(', ');
  return <div className="unproven" role="group" aria-label="Not checked yet"><p><b>{n.all === n.of ? n.of === 1 ? 'Not checked yet' : `None of the ${n.of} checked yet` : `${n.all} of ${n.of} not checked yet`}</b> against the real product: {from}.{open && <> {how}</>}</p>
    <button aria-pressed={open} onClick={() => onOpen(!open)}>{open ? 'Done' : 'Check them off'}</button></div>;
}
