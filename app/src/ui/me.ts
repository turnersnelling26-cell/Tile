// Who is signed in here (server/people.ts). While sign-in is off there is nobody, and everybody may do everything.
import { useSyncExternalStore } from 'react';
import type { Me, Person, Role } from '../../server/people.ts';
import { askAs } from './home.ts';

export type { Me, Person, Role };
let me: Me = { on: false, who: null };
const heard = new Set<() => void>();
const put = (now: Me) => { me = now; heard.forEach(h => h()); return now; };
export const useMe = (): Me => useSyncExternalStore(h => { heard.add(h); return () => heard.delete(h); }, () => me);
/** What only an owner may do is not offered to others. The server refuses it as well. */
export const ownerHere = (m: Me): boolean => !m.on || m.who?.role === 'owner';

const send = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });
export const lookAgain = () => askAs<Me>('me').then(put);
export const signIn = (name: string, password: string) => askAs<Me>('me/in', send('POST', { name, password })).then(put);
export const signOut = () => askAs('me/out', send('POST', {})).then(() => { location.href = '/'; });
export const ownPassword = (now: string, next: string) => askAs<Me>('me/password', send('PUT', { now, next })).then(put);
export const turnOn = (name: string, password: string) => askAs<Me>('people/start', send('POST', { name, password })).then(put);
export const turnOff = () => askAs('people/on', { method: 'PUT', body: 'false' }).then(lookAgain);
export const listPeople = () => askAs<Person[]>('people');
export const addPerson = (name: string, role: Role, password: string) => askAs<Person>('people', send('POST', { name, role, password }));
export const alterPerson = (id: string, what: { role?: Role; password?: string }) => askAs<Person>(`people/${id}`, send('PUT', what));
export const removePerson = (id: string) => askAs(`people/${id}`, { method: 'DELETE' });
