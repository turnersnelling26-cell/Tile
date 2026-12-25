// The app's own line icons, drawn on a 20 x 20 field with one weight of line, so they sit together. They never stand alone without a label or a title.
const PATHS = {
  drawing: 'M3 5h14v11H3zM3 9h14M8 5v4M12.5 9v7M8 16v-3.5H3',
  room: 'M10 2.5 17 6.3v7.4l-7 3.8-7-3.8V6.3zM3 6.3l7 3.8 7-3.8M10 10.1v7.4',
  materials: 'M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM14 11l3 3-3 3-3-3z',
  setting: 'M10 3l7.5 3.7L10 10.4 2.5 6.7zM2.5 10l7.5 3.7 7.5-3.7M2.5 13.3 10 17l7.5-3.7',
  buying: 'M4 2.8h12v14.4l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4zM7 7h6M7 10.5h6',
  estimate: 'M4 2.8h12v14.4H4zM7 5.8h6v2.4H7zM7 11h.1M10 11h.1M13 11h.1M7 14h.1M10 14h.1M13 14h.1',
  cutting: 'M10 3a7 7 0 1 0 7 7M10 7.5a2.5 2.5 0 1 0 2.5 2.5M17 3v4h-4M17 3l-4.8 4.8',
  install: 'M2.5 7h15v6h-15zM8 7v6M12 7v6M5 4v3M15 13v3',
  site: 'M3 14.5 14.5 3 17 5.5 5.5 17zM6.5 11l1.6 1.6M9 8.5l1 1M11.5 6l1.6 1.6',
  client: 'M2.5 3.5h15v10h-15zM10 13.5v3M6.5 17h7M6 10.5l2.5-3 2 2 3.5-3.5',
  choices: 'M2.5 4h6.5v12H2.5zM11 4h6.5v12H11zM2.5 12H9M11 12h6.5M4.5 14h2.5M13 14h2.5',
  undo: 'M7.5 4 3.5 8l4 4M3.5 8h8a4.5 4.5 0 0 1 0 9H8',
  redo: 'M12.5 4l4 4-4 4M16.5 8h-8a4.5 4.5 0 0 0 0 9H12',
  history: 'M3.5 10a6.5 6.5 0 1 0 2-4.7M5.5 2.8v2.7h2.7M10 6.5V10l2.6 1.6',
  back: 'M12 4.5 6.5 10l5.5 5.5',
  panels: 'M3 4h14v12H3zM7 4v12M13 4v12',
  light: 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M15.7 4.3l-1.1 1.1M5.4 14.6l-1.1 1.1',
  dark: 'M16.5 11.7A7 7 0 0 1 8.3 3.5a7 7 0 1 0 8.2 8.2z',
  file: 'M3 5.5h5l1.7 2H17v8H3z',
  phone: 'M6 2.5h8v15H6zM9 15h2',
  scan: 'M3 6.5V3h3.5M13.5 3H17v3.5M17 13.5V17h-3.5M6.5 17H3v-3.5M10 6l3.8 2v4.2L10 14.4l-3.8-2.2V8zM6.2 8l3.8 2.2L13.8 8M10 10.2v4.2',
  plan: 'M3 3h14v14H3zM9 3v5M9 11v6M3 11h3M9 11h2.5M14 11h3',
  trace: 'M4 16 5.5 5l8-1.5L16 13zM4 16h.1M5.5 5h.1M13.5 3.5h.1M16 13h.1',
  ruler: 'M2.5 7h15v6h-15zM5.5 7v2.5M8.5 7v3.5M11.5 7v2.5M14.5 7v3.5',
  door: 'M3 17h3M14 17h3M6 17V4.5A12 12 0 0 1 14 17',
  leave: 'M3 3h14v14H3zM7 7h6v6H7z',
  good: 'M4 10.5 8.2 14.5 16 6',
  warn: 'M10 3.2 17.8 16.5H2.2zM10 8.2v4M10 14.2v.3',
  hand: 'M6.5 10V5a1.2 1.2 0 0 1 2.4 0v4M8.9 9V3.7a1.2 1.2 0 0 1 2.4 0V9M11.3 9V4.8a1.2 1.2 0 0 1 2.4 0v5M13.7 9.5V7a1.2 1.2 0 0 1 2.4 0v5c0 3-1.9 5-4.8 5-2.6 0-3.8-1.2-5-3.3L4.2 10.5a1.2 1.2 0 0 1 2.1-1.2',
  move: 'M6 6h8v8H6zM10 1.5v3M8.7 2.8 10 1.5l1.3 1.3M10 15.5v3M8.7 17.2 10 18.5l1.3-1.3M1.5 10h3M2.8 8.7 1.5 10l1.3 1.3M15.5 10h3M17.2 8.7 18.5 10l-1.3 1.3',
  walk: 'M10.5 2.2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM10.3 7 8.8 11.8l3 2.4 1 3.6M8.8 11.8 7 17.8M10.3 7 6.8 8.6v2.8M10.3 7l2 2.6 2.4.8',
  ahead: 'M10 16V4.5M5.5 9 10 4.5 14.5 9',
  first: 'M3 3v14M5 7h6v6H5zM13 7h4M13 13h4M13 7v6',
  tile: 'M10 2.5v2.5M10 15v2.5M7 7h6v6H7zM2 7h3v6H2M18 7h-3v6h3',
  joint: 'M10 2.5v15M8.5 7h-6v6h6zM11.5 7h6v6h-6z',
  last: 'M17 3v14M15 7H9v6h6zM7 7H3M7 13H3M7 7v6',
  round: 'M10 3v14M10 3 3.5 5v11.5L10 17l6.5-.5V5zM3.5 10.5 10 10l6.5.5',
  plus: 'M10 4.5v11M4.5 10h11',
  minus: 'M4.5 10h11',
  fit: 'M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4',
  up: 'M5 12.5l5-5 5 5',
  down: 'M5 7.5l5 5 5-5',
} as const;
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 20 20" aria-hidden="true"><path d={PATHS[name]} /></svg>;

/** The mark of the app: one small opus sectile tile. */
export const Mark = () => <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
  <rect width="24" height="24" rx="3" /><path d="M12 2.5 21.5 12 12 21.5 2.5 12z" /><path d="M12 2.5V12H2.5zM12 21.5V12h9.5z" />
</svg>;
