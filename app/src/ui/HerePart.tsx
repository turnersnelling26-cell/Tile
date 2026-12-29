// Who else has the job open, beside its name: two people then know of each other before they change the same thing.
import { useEffect, useState } from 'react';
import { hear, openHere, whoHere, type Here } from './home.ts';
import { Icon } from './icons.tsx';

export function HerePart({ id }: { id: string }) {
  const [here, setHere] = useState<Here[]>([]);
  useEffect(() => {
    let on = true;
    const look = () => void whoHere(id).then(h => { if (on) setHere(h); }, () => {}), say = () => void openHere(id).then(look, () => {});
    // After a new connection the server has forgotten what is open here.
    const deaf = hear(t => { if (t.type === 'back' || t.type === 'newer') say(); else if (t.type === 'here' && t.id === id) look(); });
    say(); return () => { on = false; deaf(); void openHere('').catch(() => {}); };
  }, [id]);
  const names = [...new Set(here.filter(h => !h.own && h.who).map(h => h.who))], words = names.length ? `${names.join(' and ')} ${names.length > 1 ? 'have' : 'has'} this job open too` : here.length ? 'Open in another window too' : '';
  return words ? <span className="here" role="note" title={`${words}. Changes of both go together as they are made.`}><Icon name="person" /><span>{names.length ? names.join(', ') : 'Another window'}</span></span> : null;
}
