// What only a phone needs: one side of a page at a time, less in a row of buttons, and papers that fit its width.
import { useSyncExternalStore, type ReactNode } from 'react';

const phone = matchMedia('(max-width: 600px)'), listen = (f: () => void) => { phone.addEventListener('change', f); return () => phone.removeEventListener('change', f); };
export const usePhone = () => useSyncExternalStore(listen, () => phone.matches);

/** What is entered, or the paper that comes of it. In a wider window both are seen and this is not there (style.css). */
export type Side = 'own' | 'paper';
export const Sides = ({ side, own, paper, onSide }: { side: Side; own: string; paper: string; onSide: (s: Side) => void }) => <div className="sides-of" role="group" aria-label="What to show">
  {([['own', own], ['paper', paper]] as const).map(([s, words]) => <button key={s} aria-pressed={side === s} onClick={() => onSide(s)}>{words}</button>)}</div>;

/** Buttons that are needed now and then: in the row, or on a phone behind one word. */
export const Rest = ({ children }: { children: ReactNode }) => usePhone() ? <details className="rest"><summary>More</summary><div>{children}</div></details> : <>{children}</>;

/** A paper as it is looked at in the app. In a narrow window it is one column and nothing is wider than it; what is printed or made into a PDF does not come by here. */
export const onScreen = (html: string) => html.replace('</body>', () => `<style>@media screen and (max-width: 700px) {
  body { padding: 4mm 4mm 10mm !important } .columns, .photos { grid-template-columns: minmax(0, 1fr) !important } .cuts { grid-template-columns: repeat(auto-fill, minmax(36mm, 1fr)) !important }
  svg, img { max-width: 100% !important; height: auto } .cut svg { height: revert } .faces > *, .faces svg.surface { min-width: 0 !important; width: 100% !important; max-width: 100% !important }
  th, table[data-frame-list] .n { white-space: normal !important } td, th, p, li { overflow-wrap: anywhere } td.wide { min-width: 0 !important } .n { overflow-wrap: normal } table { font-size: 9pt }
}</style></body>`);
