type Paths = { X: number; Y: number }[][];
export type EnginePiece = { id: string; ps: Paths; s: string; area: number; fragile: boolean };
export type Fixes = { /** Ribbons widened to the least width. */ thick: number; /** Pieces whose thin tips were rounded. */ tips: number; /** Specks left out. */ dropped: number; /** Slivers joined to a neighbour. */ merged: number; /** Big pieces split. */ seams: number; /** Places wider than a joint that no piece could take without a thin tongue. They are filled with grout. */ spots: number };
export function makeEngine(CL: unknown, SC: number, GI: number): {
  compose(design: object, minWidth: number, maxPiece: number): { pieces: EnginePiece[]; fixes: Fixes };
  draw(parts: object[]): { ps: Paths; s: string }[];
};
/** The engine's stones: name, color and vein color. */
export const MAT: Record<string, { n: string; c: string; v: string; /** How strong its veins are and how cloudy it is (percent), and how far apart the veins lie (mm). */ look?: [number, number, number]; /** Other markings than veins, as in a material. */ marks?: 'streaks' | 'broken'; /** Which way its veins run where it is laid. */ run?: 'level' }>;
