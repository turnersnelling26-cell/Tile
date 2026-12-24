// Turns the inlay engine (plain browser scripts in inlay/engine) into a module the app can import, without changing a
// line of it, so the shop rules stay in one place. Run after changing the engine: node tools/build-inlay-engine.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const target = new URL('../src/core/inlay-engine.js', import.meta.url);
export function engineModule(): string {
  const [materials, engine] = ['materials.js', 'engine.js'].map(f => readFileSync(new URL(`../../inlay/engine/${f}`, import.meta.url), 'utf8'));
  return `// Made from inlay/engine by tools/build-inlay-engine.ts. Do not edit: change the engine and run that again.
${materials}
export { MAT };

/** The engine for one joint width. CL is Clipper, SC its units per inch, and GI the joint between pieces in inches. */
export function makeEngine(CL, SC, GI) {
${engine}
/** The shapes of some parts as they are drawn, before any shop rule, the lowest first. */
const draw = parts => { ST = { minW: .02 - GI, thick: 0 }; return flatten(parts, I, []); };
return { compose, draw };
}
`;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(target, engineModule());
