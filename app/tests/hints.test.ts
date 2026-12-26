// A wrong field in a tool call is answered with the fields there are, and with the place it belongs in where that is known.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTools } from '../server/tools.ts';

const input = (name: string) => makeTools({} as never).find(t => t.name === name)!.input as unknown as { safeParse(v: unknown): { success: boolean; error?: { issues: { message: string }[] } } };
const says = (name: string, args: unknown) => { const r = input(name).safeParse(args); assert.ok(!r.success); return r.error!.issues.map(i => i.message).join(' '); };

test('“in” inside “space” is said to belong beside it, with the fields a tub has', () => {
  const said = says('add_space', { job: 'j', space: { kind: 'tub', in: { floor: 'f', wall: 'back' } } }); assert.match(said, /“in” is not known here\. “in” goes beside “space”, not inside it\. Known are: kind, width, depth, rim/);
});
test('a list of walls is answered with what is wanted in its place', () => {
  assert.match(says('add_space', { job: 'j', space: { kind: 'room', walls: ['back', 'left'] } }), /an object with any of: back, left, right, front\. It is not a list/);
});
test('an unknown field at the top names the fields of the tool, and right calls still pass', () => {
  assert.match(says('look', { job: 'j', colour: 1 }), /“colour” is not known here\. Known are: .*what/); assert.ok(input('add_space').safeParse({ job: 'j', space: { kind: 'room', walls: { back: true } } }).success);
});
