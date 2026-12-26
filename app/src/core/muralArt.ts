// Murals of our own for painted and printed tile. Each is drawn anew for the size it gets, so nothing is stretched, in a few flat colors that can be painted by hand.
// Drawn for this app, after no other work. What they need of the hand is in muralArtBrush.ts.
import { flowerJar, kitchenGarden } from './muralArtTable.ts';
import { hillCountry } from './muralArtLand.ts';
import { koiPond } from './muralArtWater.ts';
import { wisteria } from './muralArtVine.ts';
import type { Grid, Hand, Spot } from './muralArtBrush.ts';
import { MM_PER_IN } from './units.ts';

type Colors = Record<string, string>;
export type Mural = { id: string; name: string; words: string; /** Where it does best, in words. */ place: string; /** The size it looks best at, in mm. */ best: [number, number]; ways: { id: string; name: string; colors: Colors }[]; draw: (w: number, h: number, c: never, grid: Grid | null) => Hand };
const size = (w: number, h: number): [number, number] => [w * MM_PER_IN, h * MM_PER_IN];

export const MURALS: Mural[] = [
  { id: 'hill-country', name: 'Hill country creek', words: 'A live oak over a limestone creek, blue ridges behind, bluebonnets and a few red paintbrushes in front.', place: 'Behind a range, in an entry, over a tub', best: size(60, 36), draw: hillCountry, ways: [
    { id: 'spring', name: 'Spring', colors: { paper: '#f6efdc', haze: '#c3d0d6', far: '#8ba6b5', sage: '#a7b475', green: '#6d8748', dark: '#2f4a35', bark: '#7d5b40', blue: '#3b52a4', red: '#cf6236', sun: '#cf6236' } },
    { id: 'blue', name: 'Blue and white', colors: { paper: '#f8f7f0', haze: '#cddbea', far: '#9fb8d6', sage: '#b3c7df', green: '#6f93c2', dark: '#1d3a6b', bark: '#3d68a8', blue: '#2c5190', red: '#3d68a8', sun: '#9fb8d6' } }] },
  { id: 'koi-pond', name: 'Koi pond', words: 'Three koi from above, circling between lily pads and two open lilies.', place: 'A shower wall, a tub, a fountain', best: size(36, 60), draw: koiPond, ways: [
    { id: 'jade', name: 'Jade water', colors: { water: '#6fa3a0', deep: '#558b8b', ripple: '#a9cbc4', leaf: '#4c7a4a', moss: '#93ad62', white: '#f8f3e6', red: '#d2572f', gold: '#e8a93c', ink: '#1f3b3f' } },
    { id: 'blue', name: 'Blue and white', colors: { water: '#9db9d8', deep: '#7d9fc7', ripple: '#cbdaea', leaf: '#3d68a8', moss: '#6f93c2', white: '#f8f7f0', red: '#2c5190', gold: '#6f93c2', ink: '#1d3a6b' } }] },
  { id: 'wisteria', name: 'Wisteria and two birds', words: 'An old vine climbs one side and hangs full of lilac bunches; two birds sit below.', place: 'A shower wall, an entry, behind a range', best: size(36, 60), draw: wisteria, ways: [
    { id: 'lilac', name: 'Lilac', colors: { paper: '#f8f4e8', haze: '#dcd9e6', lilac: '#a99bcd', violet: '#6c5ca6', leaf: '#58763f', moss: '#a0b168', bark: '#8b6a4d', ink: '#33304f', rust: '#cc7b45' } },
    { id: 'blue', name: 'Blue and white', colors: { paper: '#f8f7f0', haze: '#d9e3ee', lilac: '#a3bcd9', violet: '#4a74b0', leaf: '#2c5190', moss: '#8fadd0', bark: '#6f93c2', ink: '#1d3a6b', rust: '#a3bcd9' } }] },
  { id: 'flower-jar', name: 'Jar of flowers', words: 'A painted jar overflowing with peonies, tulips and daisies, in a double frame.', place: 'Framed behind a range, in an entry, on a chimney breast', best: size(36, 48), draw: flowerJar, ways: [
    { id: 'blue', name: 'Blue and white', colors: { paper: '#faf8f0', pale: '#cfdcea', mid: '#92afd2', blue: '#4371b0', ink: '#1d3a6b', leaf: '#3a639f', moss: '#8aa9cf', gold: '#cfdcea', rust: '#4371b0', shade: '#cfdcea' } },
    { id: 'garden', name: 'Garden colors', colors: { paper: '#fbf6e8', pale: '#eec6b6', mid: '#d98f7c', blue: '#4a6ea6', ink: '#27375c', leaf: '#4b6f45', moss: '#9bb06a', gold: '#ecb443', rust: '#c65d38', shade: '#c9d3de' } }] },
  { id: 'kitchen-garden', name: 'Kitchen garden', words: 'Artichokes, cut figs, lemons and olive twigs in a loose row, or in rows where the panel is high.', place: 'Behind a range or along a counter', best: size(60, 24), draw: kitchenGarden, ways: [
    { id: 'ripe', name: 'Ripe', colors: { paper: '#faf4e4', haze: '#e6e6cf', silver: '#a9b98a', leaf: '#68864f', dark: '#2e4636', plum: '#6a4468', rose: '#c65a5a', gold: '#ecbd42', bark: '#b9803a' } },
    { id: 'blue', name: 'Blue and white', colors: { paper: '#f8f7f0', haze: '#dfe8f1', silver: '#a9c2de', leaf: '#6f93c2', dark: '#1d3a6b', plum: '#2c5190', rose: '#6f93c2', gold: '#a9c2de', bark: '#6f93c2' } }] },
];
export const muralOf = (id: string): Mural | undefined => MURALS.find(m => m.id === id);
/** The whole picture has about this area in its own units, whatever its shape, so that a leaf stays a leaf. */
const SIDE = 1000;
const GROUND: Record<string, string> = { 'koi-pond': 'water' };
/** Draws one for a panel of this size (mm). `tiles` is the grid of tile under it, from its upper left corner: heads are then kept off the joints. */
export function drawMural(id: string, width: number, height: number, way?: string, tiles?: { step: [number, number]; from: [number, number] } | null): { svg: string; size: [number, number]; spots: Spot[] } {
  const m = muralOf(id); if (!m) throw new Error(`There is no mural “${id}”. There are: ${MURALS.map(m => m.id).join(', ')}.`);
  const colors = way === undefined ? m.ways[0] : m.ways.find(w => w.id === way); if (!colors) throw new Error(`${m.name} has these color ways: ${m.ways.map(w => w.id).join(', ')}.`);
  if (!(width > 0 && height > 0)) throw new Error('A mural needs a width and a height.');
  const k = SIDE / Math.sqrt(width * height), [w, h] = [Math.round(width * k * 10) / 10, Math.round(height * k * 10) / 10], hand = m.draw(w, h, colors.colors as never, tiles ? { step: [tiles.step[0] * k, tiles.step[1] * k], from: [tiles.from[0] * k, tiles.from[1] * k] } : null);
  return { svg: hand.svg(colors.colors[GROUND[id] ?? 'paper']), size: [w, h], spots: hand.spots };
}
