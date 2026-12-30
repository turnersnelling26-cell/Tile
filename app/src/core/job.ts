// The job file: everything a person decided, and nothing that can be worked out from it. Tile pieces, takeoffs and
// drawings are computed from the job, so they can never disagree with it. See docs/ARCHITECTURE.md.
import { borderDesign, borderStones } from './borderDesign.ts';
import { inlayDesign, stoneCodes } from './inlayDesign.ts';
import { misfit, OTHERS, othersOf, tilesOf } from './mix.ts';
import { oneSize, SHAPE_WORDS, type Shape } from './tileShape.ts';
import { bool, FormatError, list, type Check, nullable, num, obj, oneOf, pair, record, str, triple, variant, type Infer } from './schema.ts';
import { woodColor } from './woods.ts';

export const SCHEMA_VERSION = 59;
export const JOB_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const id = str(/^[a-z0-9][a-z0-9-]{0,63}$/);
const color = str(/^#[0-9a-f]{6}$/);
/** A color, or the name of a wood (“white oak”), which is kept as the color it is drawn in. */
const colorOrWood: Check<string> = (v, path) => color(typeof v === 'string' && woodColor(v) || v, path);
const point = pair(num(-1e6, 1e6));
const ring = list(point, 3);
const positive = num(0.1, 1e6);

/** A hole in the tile work: nothing is laid inside it. */
const opening = obj({
  id, name: str(),
  /** `pipe` is a round hole for a pipe or valve, see round.ts. */
  type: oneOf('outlet', 'window', 'door', 'niche', 'fixture', 'drain', 'obstacle', 'pipe'),
  outline: ring,
}, {
  /** A niche that is bought ready-made (niches.ts): its product and item in the catalog, its inside width and height, and how far its flange goes past them at each side and above and below (mm). */
  ready: obj({ product: str(/\S/), item: str(/\S/), size: pair(positive), flange: pair(num(0, 1000)) }),
  /** Of a drain in the floor of a room that is no shower (floorDrain.ts): how the floor falls to it, in percent, from how far out (mm; null from the walls), whether the slab has that fall or a mortar bed makes it, and how thick the bed is at the drain (mm). */
  falls: obj({ percent: num(0.1, 20), reach: nullable(positive), made: oneOf('bed', 'slab', 'unknown'), low: num(0, 1000) }),
  /** Of an outlet or switch: the plate over it, for pictures only. Left out: white plastic. `metal`: brushed metal of that color, such as brass, not paint or plastic. */
  cover: obj({ color }, { metal: bool }),
  /** Of a window: it is drawn with its frame and two sashes, and this glass in them. `privacy` lets light in but shows no more than soft shapes. For pictures only. Left out: a bare pane. */
  glass: oneOf('clear', 'privacy'),
});

const ending: Check<number | 'miter'> = (v, path) => v === 'miter' ? v : num(0, 100)(v, path);
/** What lies on the other side of a doorway. `tile`: the same tile goes on; `other tile`: a tiled floor that is there already; `outside`: out of the house; `unknown`: nobody has said yet. */
export const NEXT_FLOORS = ['unknown', 'tile', 'wood', 'vinyl', 'carpet', 'concrete', 'other tile', 'other', 'outside'] as const;
/** A doorway in the wall along a side of a floor, where its tile meets the floor of the next room (doorways.ts). */
const doorway = obj({
  id, name: str(/\S/), /** From the first corner of the side to the opening, and the width of the opening (mm). */ from: num(0, 1e6), width: positive,
  next: oneOf(...NEXT_FLOORS), /** How far the top of that floor lies below the face of the tile (mm), below 0 when it is higher. Null while not known. */ lower: nullable(num(-500, 500)),
  /** The threshold or transition strip that is set there. */ profile: nullable(id), /** The user decided that none is needed. */ plain: bool,
}, { /** An opening without a door in it. Left out: by its width (`isOpen`, doorways.ts). */ open: bool });
/** What is done along one side of a surface or of an opening. Sides count from 0: side 0 runs from corner 1 to corner 2. */
const edge = obj({
  /** The opening whose side it is; null for the surface's own outline. */
  opening: nullable(id), side: num(0, 1e4),
  /** Sealant that fills the gap here, which makes it a movement joint. */
  sealant: nullable(id),
  /** Trim, or waterproofing band, bought by length. */
  strips: list(id),
  /** The user decided that no sealant is needed: nothing rigid meets the tile here, or a profile takes up the movement. */
  free: bool,
  /** In an inside corner, the tile here stops against the face of the tile on the next surface, which runs on behind it. */
  against: bool,
  /** In an outside corner, the tile here runs on over the edge of the tile on the next surface, until it is flush with its face. The number
   *  is how much of a trim shows at its end (mm), 0 for none. `miter`: the tiles of both surfaces run on until their faces meet, and are beveled
   *  behind them; then it is set on both sides. Null when it does not run on. */
  laps: nullable(ending),
}, { /** Doorways along this side of a floor. */ doors: list(doorway) });
/** A movement joint through the tile, right across the surface: no tile and no grout, only sealant. */
const movementJoint = obj({
  id,
  /** `across` runs left to right at this height; `up` runs bottom to top at this distance from the left. `at` is its middle (mm). */
  runs: oneOf('across', 'up'), at: num(-1e6, 1e6), width: num(0.5, 100), sealant: nullable(id),
}, {
  /** A profile set with the tile, in place of sealant. */ profile: id,
  /** The joint of the slab it stands for: where that lies (mm), and whether the slab moves there, as at an expansion joint, or only shrinks, as at a saw cut. */ slab: obj({ at: num(-1e6, 1e6), moves: bool }),
});

/** A flat area to be tiled. The outline is measured on the surface itself, y up, so out-of-square is just its real corners. */
const surface = obj({
  id, name: str(),
  type: oneOf('floor', 'wall', 'countertop', 'panel', 'other'),
  outline: ring,
  openings: list(opening),
  /** Where the surface's (0, 0) sits in the room (x, y on the floor, z up), which way it runs, and its tilt: 0 flat, 90 plumb. */
  place: obj({ x: num(-1e6, 1e6), y: num(-1e6, 1e6), z: num(-1e6, 1e6), turnDeg: num(-360, 360), tiltDeg: num(-180, 180) }),
  /** The paint, counter or bare material that shows wherever nothing is laid. */
  color,
  /** Gets wet in normal use, like a shower or steam room; open to the weather. Decides which suitability the materials need. */
  wet: bool, outdoors: bool,
  /** What the tile is set on, in the user's words. The app does not judge it. */
  substrate: str(),
  waterproofing: nullable(id),
  /** Only the sides something was decided for. */
  edges: list(edge),
  movementJoints: list(movementJoint),
}, {
  /** A face of a corner seat that is bought ready-made (seats.ts): its product, and its item number, or its name where the maker prints no number. */
  ready: obj({ product: str(/\S/), item: str(/\S/) }),
  /** In a steam room: hot vapor stands in front of it for as long as it is used, so what is behind the tile has to hold vapor back and not only water. Left out where it is not. */
  steam: bool,
});

const answer = oneOf('yes', 'no', 'unknown');
const material = obj({
  id, name: str(),
  /** Brand, product and color, as the user would order it. */
  maker: str(),
  /** `set` is tile sold together as one product, such as a sheet of octagons with their dots or a box of four sizes; what is in it are materials of
   *  their own. `strip` is anything bought by length: trim, profiles, waterproofing band. Its size is the length and width of one piece. */
  type: oneOf('tile', 'stone', 'glass', 'set', 'grout', 'mortar', 'sealant', 'waterproofing', 'strip'),
  shape: oneOf('rectangle', 'hexagon', 'picket', 'diamond', 'fish-scale', 'lantern', 'triangle', 'star', 'cross', 'round', 'pebble', 'none'),
  /** Real measured size, not the nominal one. For a hexagon both numbers are the size across the flats, for a fish
   *  scale both are its width. A picket is measured across and from point to point, a diamond or lantern from corner to corner both ways,
   *  a star and a cross from point to point, a round across and pebbles about that (both numbers). A triangle is measured along its base and up to its point; its other two sides are equal. */
  size: pair(num(0, 1e6)),
  /** Pickets only, and 0 for all others: how much of the length each pointed end takes up (mm). */
  point: num(0, 1e5), thickness: num(0, 1000),
  color, finish: oneOf('gloss', 'satin', 'matte', 'textured'),
  /** How much lighter or darker one tile can be than the next, in percent. For pictures only. */
  variation: num(0, 100),
  /** Stone markings, in percent of the way from `color` to the marking color: thin veins, and soft clouds between them.
   *  `spacing` (mm) is about how far apart the veins are. For pictures only. */
  veins: obj({ amount: num(0, 100), clouds: num(0, 100), spacing: num(2, 5000), color }),
  /** An uneven face: how far (mm) the high points stand above the low ones, and about how far apart they are. For pictures
   *  only, but for a face with a true depth (`isShaped`), which raised.ts judges. Cuts take every face as flat. */
  relief: obj({ height: num(0, 40), spacing: num(0.5, 2000) }),
  wetAreas: answer, floors: answer, exterior: answer,
  /** Wet slip resistance (DCOF) from the data sheet; null when not known. */
  dcof: nullable(num(0, 2)),
  /** How much the tiles of one delivery differ (mm); null when not known. `size`: the longest less the shortest of the same side. `bow`: how
   *  far the worst one is from flat. */
  spread: obj({ size: nullable(num(0, 50)), bow: nullable(num(0, 50)) }),
  /** Small tile that comes mounted on sheets: how many tiles across and up, the joint between them, and by how much of a tile each row
   *  moves (0 for hexagons, which have only one way to lie). It is then bought by the sheet. Null when the tiles are loose. */
  sheet: nullable(obj({ across: num(1, 500), up: num(1, 500), joint: num(0, 20), offset: num(0, 1) })),
  /** Tile the user makes and glazes in their own studio, so inlay pieces of it are formed from wet clay instead of cut from stone. How much
   *  the clay shrinks comes from a fired test: a line of `mark` mm drawn on the wet clay was `along` mm long after firing where it ran in
   *  the rolling direction, and `across` mm the other way. Null while not measured. Null as a whole for what is bought. */
  clay: nullable(obj({ mark: num(10, 1000), along: nullable(num(5, 1000)), across: nullable(num(5, 1000)) })),
  /** Which way its veins run in an inlay, as seen on the finished surface. They are taken to run along the long side of a tile or slab, or
   *  its width as entered when it is square. `drawn` is the length of each piece, a little to one side or the other (veins.ts). */
  grain: oneOf('any', 'level', 'upright', 'drawn'),
  /** False until a person has checked these values against the real product. */
  verified: bool, source: str(),
  /** What one pack holds, as printed on it; null where that is not known. `pieces` are sheets for tile that comes on sheets. `area` is mm². `litres` is the mixed grout one pack makes,
   *  or the sealant in it. For mortar and waterproofing `area` is what one pack covers as it will be used: that trowel, all coats. */
  pack: obj({ kind: oneOf('box', 'sheet', 'bag', 'pail', 'tube', 'roll', 'piece'), pieces: nullable(num(1, 1e6)), area: nullable(num(1, 1e10)), litres: nullable(num(0.001, 1e5)) }),
  /** What the user pays, in the job's currency. Null until they enter it: the app never supplies a price. */
  price: nullable(obj({ amount: num(0, 1e7), per: oneOf('piece', 'pack', 'sqft', 'm2', 'ft', 'm') })),
}, {
  // Left out when there is nothing to say: a stand-in has none of these.
  /** What the markings are when they are not veins, and what the relief is when it is not uneven like stone or glaze. For pictures only. Layers, wood grain, ribs and waves run
   *  along the long side of the tile. `spacing` is then the size of a chip, a thread or a board's rings, or how far apart the ribs are. */
  marks: oneOf('layers', 'chips', 'trowel', 'wood', 'cloth', 'cleft', 'streaks', 'broken'), bumps: oneOf('flutes', 'waves', 'bevel', 'cushion', 'pyramid', 'ledger', 'weave', 'dots', 'grain'),
  /** What its finish is made of (finishes.ts), where that is known: `finish` is then only the short answer. And how its sides are made. For pictures only. */
  surface: oneOf('polished', 'glazed', 'handmade', 'satin', 'honed', 'matte', 'structured', 'grip', 'metallic', 'glass', 'natural'), edge: oneOf('rectified', 'pressed'),
  /** The maker's own words for the finish, kept as they stand. */ finishWords: str(),
  /** The maker's item number for this size and color. */ sku: str(),
  /** The product of the catalog it was taken from (catalog.ts), for its other sizes and what goes with it. */ product: str(),
  /** Grout and sealant: the narrowest and widest joint the data sheet allows (mm). */ joints: pair(num(0, 200)),
  /** For tile that is made for one pattern which its shape does not tell: that pattern, and the second tile that comes on the same sheet, such as the dots between
   *  octagons. Laying it takes both along (sheeted.ts). */
  laidAs: obj({ pattern: oneOf('basketweave', 'basketweave-dot', 'octagon-dot', 'windmill', 'chevron', 'cubes', 'grid', 'running-bond', 'star-cross'), other: nullable(obj({ size: num(1, 1000), /** Null where its maker does not name it. */ color: nullable(color) })) }),
  /** A pattern on the face of every tile, drawn by us after the kind its name says (motifs.ts), never after its maker's picture. `colors` run from the ground up; `color` of the material is their average. */
  motif: obj({ kind: str(/^[a-z-]{1,40}$/), colors: list(color, 2) }),
  /** Whether its maker lists it for shower floors. */ showerFloor: oneOf('yes', 'no'),
  /** What the coverage of a pack counts for, such as the trowel. */ packFor: str(),
  /** Of a strip that is ceramic trim, such as a chair rail or bullnose: how high its face is (mm). Along a free edge it takes the place of that much tile (caps.ts). */ covers: num(1, 1000),
});
export const materialList = list(material);

const pattern = variant({
  grid: obj({ type: oneOf('grid') }),
  /** Each row moves by this fraction of a tile, for example 0.5 or 0.333. */
  'running-bond': obj({ type: oneOf('running-bond'), offset: num(0, 1) }),
  /** Each row moves by another part of a tile, one way or the other, but never by less than `least` or more than `most`. Another `seed` moves them otherwise. */
  'random-bond': obj({ type: oneOf('random-bond'), least: num(0, 0.5), most: num(0, 0.5), seed: num(0, 1e6) }),
  herringbone: obj({ type: oneOf('herringbone') }),
  /** The same with two tiles side by side in place of each one. */
  'double-herringbone': obj({ type: oneOf('double-herringbone') }),
  basketweave: obj({ type: oneOf('basketweave') }),
  hexagon: obj({ type: oneOf('hexagon') }),
  // Tile of other shapes, upright, in rows that move by half a tile: see tileShape.ts.
  picket: obj({ type: oneOf('picket') }),
  diamond: obj({ type: oneOf('diamond') }),
  'fish-scale': obj({ type: oneOf('fish-scale') }),
  lantern: obj({ type: oneOf('lantern') }),
  /** Rows of triangles that point up and down in turn. */
  triangle: obj({ type: oneOf('triangle') }),
  /** Penny rounds: circles, each in the hollow between two of the row below. */
  round: obj({ type: oneOf('round') }),
  /** River pebbles, none like the next: see pebble.ts. */
  pebble: obj({ type: oneOf('pebble') }),
  /** Stars of eight points in rows, and a cross between each four. */
  'star-cross': obj({ type: oneOf('star-cross'), others: list(id, 1) }),
  /** Long tile with both ends cut at `angleDeg` from square, in columns that lean to the right and to the left in turn. */
  chevron: obj({ type: oneOf('chevron'), angleDeg: num(15, 65) }),
  // Patterns of more than one tile. `others` are the ones besides the layer's own, in a fixed order: `roleWords` in mix.ts names them.
  /** Rows of different tile, one above the other. Each row moves by `offset` of its own tile. */
  courses: obj({ type: oneOf('courses'), others: list(id, 1), offset: num(0, 1) }),
  /** Squares with clipped corners, and a small square stood on its corner between each four. */
  'octagon-dot': obj({ type: oneOf('octagon-dot'), others: list(id, 1) }),
  /** A small square at the corner of each large one. */
  pinwheel: obj({ type: oneOf('pinwheel'), others: list(id, 1) }),
  /** Pairs of long tile, level and upright in turn, with a small square where four pairs meet. */
  'basketweave-dot': obj({ type: oneOf('basketweave-dot'), others: list(id, 1) }),
  /** Three diamonds, put together as the top, left and right side of a cube (tumbling blocks). */
  cubes: obj({ type: oneOf('cubes'), others: list(id, 1) }),
  /** Four long tiles round a small square. */
  windmill: obj({ type: oneOf('windmill'), others: list(id, 1) }),
  /** Tile of 3 by 2 modules, with squares of 2, halves of 2 by 1 and small squares of 1. */
  'four-sizes': obj({ type: oneOf('four-sizes'), others: list(id, 1) }),
});

/** Other tile of the same size laid in place of some of the layer's own. */
const mix = variant({
  /** Every other tile; in hexagons and pickets every third, in herringbone and chevron the ones that lean the other way. */
  alternate: obj({ type: oneOf('alternate'), material: id }),
  /** One in every `across` and `up`, from the tile that is `first` across and up from the start of the pattern. 1 across makes whole rows. */
  spaced: obj({ type: oneOf('spaced'), material: id, across: num(1, 1000), up: num(1, 1000), first: pair(num(-10000, 10000)) }),
  /** Hexagons only: a ring of six round one of `middle` (null for the layer's own tile), with the middles `apart` tiles from each other. */
  flowers: obj({ type: oneOf('flowers'), material: id, middle: nullable(id), apart: num(3, 1000) }),
  /** So many percent of the tiles, scattered. Another `seed` scatters them another way. */
  scatter: obj({ type: oneOf('scatter'), shares: list(obj({ material: id, percent: num(0, 100) }), 1), seed: num(0, 1e6) }),
});

/** The material each stone letter of a design is cut from. */
const stones = list(obj({ code: str(/^[A-Za-z0-9]{1,4}$/), material: id }));
/** The shop's limits: no part narrower than `minWidth`, and no piece longer than `maxPiece` without a seam. */
const minWidth = num(1, 200), maxPiece = num(20, 3000);

/** Thickness of the mortar behind the tile once it is set (mm). It only matters where tile on the next surface stops against this. */
const bed = num(0, 100);

/** Work laid on a surface. Later layers sit on top: earlier ones are cut around them. */
/** `where` is more than 0 for a tile that stays; between 0 and 1 it is its chance. `region`: the part of the surface the layer had before. */
const kept = obj({ surfaces: list(id, 1), where: str(/\S/), unit: num(0.001, 1e4), seed: num(), omit: list(str(/^[-:a-z0-9]{1,60}$/)), region: nullable(ring) }, { shapes: record(/^[A-Za-z]\w{0,60}$/, obj({}, { line: list(pair(num()), 2), area: list(pair(num()), 3) })) });
const layer = variant({
  field: obj({
    type: oneOf('field'), id, name: str(), surface: id,
    /** The part of the surface it covers; null is all of it. */
    region: nullable(ring),
    material: id, grout: id, mortar: nullable(id), bed, pattern,
    joint: num(0, 100),
    /** Gap left at the edge of the area and around openings, for the movement joint or trim. */
    edgeJoint: num(0, 100),
    /** Where its area ends in the middle of the surface, with nothing laid past it: the trim there, and how much of it shows (mm). Null for none. */
    trim: nullable(obj({ strip: id, shows: num(0, 100) })),
    /** How far the finished grout sits below the tile face. */
    groutRecess: num(0, 100),
    origin: point, rotationDeg: num(-360, 360),
    mix: nullable(mix),
    /** The product all its tiles come in together, if they are not bought one by one. */
    soldAs: nullable(id),
    /** Single tiles changed by hand: the name of the tile in its pattern, so the change moves along with the pattern. */
    swaps: list(obj({ tile: str(/^[-:a-z0-9]{1,60}$/), material: id })),
  }, {
    /** Large porcelain panels (panels.ts): how the veins of one go with the next, and the number of the panel at the start of the pattern in the run of panels round the room. */
    panels: obj({ veins: oneOf('any', 'same', 'book', 'flow'), first: num(-1000, 1000) }),
    /** Base along the foot of a wall (wallBase.ts): how high it is (mm). Its area follows the floor tile. */
    foot: positive,
    /** Tiles that are turned, for a tile with a pattern on its face: the name of the tile in its pattern, and by how much (degrees, counterclockwise as one looks at it). A tile that is not named lies as the
     *  pattern lays it. Only turns that bring the tile onto itself count: `turnsOf` in motifs.ts. */
    turns: list(obj({ tile: str(/^[-:a-z0-9]{1,60}$/), turn: num(0, 359) })),
    /** Only some of its tiles are laid, each one whole, so that the layer ends along the outlines of tiles (drift.ts): what was asked for, in the words of compose, and by name the tiles left out. */
    kept,
  }),
  /** A drawing cut from several stones by waterjet or by hand. The inlay engine makes the pieces, with its shop rules. */
  inlay: obj({
    type: oneOf('inlay'), id, name: str(), surface: id,
    /** Kept as it was drawn: inches, y down. `scale` 1 is the size it was drawn at. */
    design: inlayDesign, scale: num(0.02, 50),
    /** Where the middle of the drawing sits on the surface, and how it is turned. */
    center: point, rotationDeg: num(-360, 360),
    stones, grout: id, mortar: nullable(id), bed,
    /** Between its own pieces. Around the outside, the joint of the tile it sits in applies. */
    joint: num(0, 10),
    minWidth, maxPiece,
    /** Gap left at the edge of the surface and around openings. */
    edgeJoint: num(0, 100), groutRecess: num(0, 100),
  }),
  /** The same kind of drawing, filled with small square chips in rows that follow its lines. `core/mosaic.ts` lays them. */
  mosaic: obj({
    type: oneOf('mosaic'), id, name: str(), surface: id,
    design: inlayDesign, scale: num(0.02, 50), center: point, rotationDeg: num(-360, 360),
    stones,
    /** Stones laid in more than one shade. The drawn stone takes what the steps leave of 100 percent. `run` is how it passes into them, in their order. */
    shades: list(obj({ code: str(/^[A-Za-z0-9]{1,4}$/), run: oneOf('scatter', 'up', 'down', 'right', 'left', 'in', 'out'), seed: num(0, 1e6), steps: list(obj({ material: id, percent: num(0, 100) }), 1) })),
    grout: id, mortar: nullable(id), bed,
    /** The least joint between chips. It is wider wherever chips do not meet square. */
    joint: num(0, 20),
    /** Side of a whole chip. No chip is nipped narrower than `minChip`; what is left is grout. */
    chip: num(3, 100), minChip: num(1, 100),
    /** How many rows of the background follow the drawing and its rim before straight rows begin; null is all of them. */
    rows: nullable(num(0, 1000)),
    /** About how wide and high the numbered sections are that it is made in. */
    section: num(50, 5000),
    edgeJoint: num(0, 100), groutRecess: num(0, 100),
  }),
  /** A band that runs all the way round, inside an outline, and turns its corners; or a straight strip. */
  border: obj({
    type: oneOf('border'), id, name: str(), surface: id,
    /** The outline it follows; null is the edge of the surface. */
    region: nullable(ring),
    /** Not null: it runs straight instead, level or upright. `at` is where its lower or left edge is, and `span` where it starts and ends
     *  along its length; null is from edge to edge. All in the surface's own coordinates. `region`, `inset` and corners then do nothing. */
    strip: nullable(obj({ upright: bool, at: num(-1e6, 1e6), span: nullable(pair(num(-1e6, 1e6))) })),
    /** From that outline to the band, and across the band. */
    inset: num(0, 1e5), width: num(5, 1e4),
    fill: variant({
      /** Rows of tile along the band, set out from its inner edge. `across` stands the tiles across it. Each row moves by
       *  `offset` of a tile. A corner is a block cut from `corner`; null cuts the sides on the diagonal instead. */
      tile: obj({ type: oneOf('tile'), material: id, across: bool, offset: num(0, 1), corner: nullable(id) }),
      /** A drawing that repeats a whole number of times on each side. It is enlarged so its height is the width of the band. */
      inlay: obj({ type: oneOf('inlay'), design: borderDesign, stones, miter: bool, minWidth, maxPiece }),
    }),
    grout: id, mortar: nullable(id), bed, joint: num(0, 100), edgeJoint: num(0, 100), groutRecess: num(0, 100),
  }),
});

const place3 = obj({ x: num(-1e6, 1e6), y: num(-1e6, 1e6), z: num(-1e6, 1e6) });
const JPEG = 'data:image/jpeg;base64,';
const jpeg: Check<string> = (v, path) => {
  if (typeof v !== 'string' || !v.startsWith(JPEG) || /[^A-Za-z0-9+/=]/.test(v.slice(JPEG.length))) throw new FormatError(`${path}: must be a JPEG picture`);
  return v;
};
/** A saved camera, in room millimetres. `fovDeg` is the angle seen from the bottom to the top of the picture. */
const view = obj({ id, name: str(), from: place3, to: place3, fovDeg: num(5, 120) }, { /** How the room was, seen from there: a frame of the video it was scanned from (before.ts). */ before: jpeg });

const lighting = obj({
  /** Light from the sky and windows (lux on something facing it), and the direction it mostly comes from: 0 is along x, 90 along y. */
  daylight: num(0, 200000), daylightFromDeg: num(-360, 360),
  /** Makes the whole picture lighter or darker, like a camera's exposure. */
  brightness: num(0.05, 20),
  /** The color of light (kelvin) that a white tile looks neutral under. */
  whiteBalance: num(2000, 10000),
  /** Fixtures that shine straight down: a flat ceiling panel or a strip under a cabinet, or, with a beam, a round recessed light as wide as the first of `size`. */
  lamps: list(obj({ id, name: str(), at: place3, size: pair(num(1, 10000)), turnDeg: num(-360, 360), lumens: num(0, 1e6), kelvin: num(1700, 20000) }, {
    /** The angle (degrees) across which it is at least half as bright as in the middle, as makers of lamps state it. */ beam: num(10, 110) })),
}, { /** Daylight only comes in at the windows, as in a real room, instead of evenly from all round. Then `daylight` is what the walls get on average. */ throughWindow: bool });

/** The painted room drawn round the job in 3D and pictures, which is not part of the job. `ceiling` is its height (mm); null works it out from the walls. */
export const ROOM_FLOORS = ['oak', 'walnut', 'concrete', 'stone'] as const;
/** The front of the house drawn behind a patio or steps. Without a color it takes a usual one for its kind (`HOUSE_COLORS` in view/yard.ts). */
export const HOUSE_WALLS = ['siding', 'brick', 'stucco', 'stone'] as const;
/** The paint of a room for which none was chosen. */
export const USUAL_PAINT = '#ebe8e1';
const roomLook = obj({ paint: color, floor: oneOf(...ROOM_FLOORS), ceiling: nullable(num(1800, 12000)) }, { house: obj({ wall: oneOf(...HOUSE_WALLS) }, { color }), /** Every tile lies dead level with the next. Left out, each is tipped by a hair, as tile set by hand is (`tipOf` in view/scene.ts). */ flat: bool,
  /** Furniture, towels and plants are drawn in the room, worked out from it (view/stage.ts). They are in no list. */ furnished: bool,
  /** The side walls of the room stand where the tiled wall ends, as in a kitchen or powder room tiled from corner to corner. Left out, the wall runs on bare past the tile. */ snug: bool });

/** Something that stands in the room for the 3D view and pictures only: nothing is cut round it, bought or measured. `at` is the lower left corner of
 *  its back, seen from its front, in room millimetres; `size` is its width, depth and height; `turnDeg` is that of the wall it would stand against. */
const thing = obj({ id, name: str(), kind: oneOf('wall-cabinets', 'base-cabinets', 'hood', 'door', 'glass', 'box', 'range', 'sink', 'basin', 'faucet', 'tub', 'toilet', 'shower-head', 'shower-valve', 'diverter', 'tub-spout', 'towel-bar', 'mirror', 'hand-shower', 'glass-door', 'glass-slider', 'mantel', 'vanity', 'towel', 'plant', 'bench', 'mat', 'bottles', 'vase', 'bowl', 'shelf', 'corner-shelf', 'washer', 'dryer', 'mud-bench', 'patio-table', 'planter', 'bar-bottles', 'bar-stool', 'pendant'), at: place3, size: triple(num(1, 1e5)), turnDeg: num(-360, 360),
  color: colorOrWood, finish: oneOf('gloss', 'satin', 'matte', 'textured') }, {
  /** The part of the job it is a picture of: a real fixture, see fixtures.ts. It may be gone. */ part: id, /** The metal on glass: hinges, rail and pull. */ metal: color,
  /** Corner shelves: how wide the end is that stands out at the wall behind it (mm); 0 for a triangle. */ end: num(0, 1e4),
  /** Of a shower head: `wall` is a tilted head on a short bent arm, as over most tubs. Left out or `rain`: a wide flat one on a long arm. */ head: oneOf('rain', 'wall') });

/** A calendar day where the user is, such as 2026-12-23. */
const day = str(/^\d{4}-\d\d-\d\d$/);
/** Made by `fingerprint` in marks.ts. */
const mark = str(/^[0-9a-f]{16}$/);
/** A finished picture kept for the client. Unlike the rest of the file it is a result, because it takes minutes to make; `made` tells
 *  whether the design still looks the same. */
const picture = obj({ id, name: str(), from: place3, to: place3, fovDeg: num(5, 120), width: num(1, 20000), height: num(1, 20000), surroundings: bool, made: mark, jpeg });

/** What someone agreed to, as the user recorded it. It is a note, not a signature. */
const approval = obj({
  id, by: str(), role: oneOf('client', 'designer', 'installer', 'other'), on: day, note: str(),
  /** The surfaces it covers, each with a fingerprint of its pieces, materials and setting on that day. */
  surfaces: list(obj({ surface: id, name: str(), mark }), 1),
  /** The price that was agreed to, in the currency of that day; null when price was not part of it. */
  total: nullable(num(-1e9, 1e9)),
  /** The job as it was: the text of a job file, without its records. It is upgraded when it is read. */
  job: str(),
});

/** A change after the client agreed: what is different, what it costs, and whether they agreed to it. What it says is kept as it was written, so that the paper stays
 *  what it was; core/orders.ts works it out. */
const order = obj({
  id, number: num(1, 9999), title: str(), /** Why, or who asked for it. */ reason: str(), /** Words for the client under the price. */ note: str(), on: day,
  /** The approval it changes, and what it was compared with: that approval, or the last change order that was agreed before it. */ contract: id, base: id,
  state: oneOf('waiting', 'agreed', 'declined'), /** Who said yes or no, and when, as the user recorded it. */ settled: nullable(obj({ by: str(), on: day })),
  /** The rates and prices that were agreed count for the change too. */ hold: bool,
  changes: list(str()), /** Differences in the price, before tax. */ lines: list(obj({ text: str(), detail: str(), amount: num(-1e9, 1e9) })), /** Typed by the user, such as a fee for sending tile back. */ extras: list(obj({ id, text: str(), amount: num(-1e8, 1e8) })),
  tax: num(-1e9, 1e9), /** All of it, with tax. */ amount: num(-1e9, 1e9), /** Days later that the work is done; null when nobody has said. */ days: nullable(num(-1000, 1000)),
  /** As in an approval: the surfaces, and the job with this change in it. */ surfaces: list(obj({ surface: id, name: str(), mark })), job: str(),
});

/** A part of the agreed price that was asked for, and what was paid on it. Written once by core/bills.ts; amounts are with tax. */
const bill = obj({
  id, number: num(1, 9999), /** The number on the paper, which the user can change to go with their books. */ name: str(), on: day, due: nullable(day), text: str(), amount: num(-1e9, 1e9), /** How much of it is tax. */ tax: num(-1e9, 1e9),
  /** The change order it is for, if any. */ order: nullable(id), /** Where and how to pay. */ note: str(), /** What was agreed in all, and billed before, when it was written. */ agreed: nullable(num(-1e9, 1e9)), before: num(-1e9, 1e9),
  paid: list(obj({ id, on: day, amount: num(0, 1e9), how: str() })),
});

/** An order to a supplier, and what came of it. Written once by core/supply.ts; the words of each line stay as they were ordered. */
const supplyOrder = obj({
  id, number: num(1, 9999), to: str(), on: day, /** When a person sent it; the app never does. */ sent: nullable(day), /** When it has to be there. */ need: nullable(day), /** Where to, or that it is picked up. */ ship: str(), note: str(),
  lines: list(obj({ /** What of the buying list it is: material/<id>, material/<id>/stone or part/<id>. */ key: str(), name: str(), maker: str(), sku: str(), count: num(0, 1e6), unit: str(),
    came: list(obj({ on: day, count: num(0, 1e6), /** Shade, size or batch from the box. */ lot: str(), note: str() })) }), 1),
}, {
  /** What went back to the supplier, by the full pack, or single pieces that came broken or wrong in a box: those lines have `box`, how many pieces one box holds (null: not known). `here`: the day the new pieces for them came. `swap`: they send new ones, so there is no credit. `expect`: the credit they said it would be, after any fee; `credit`: what really came. Both with tax, as on their paper. */
  back: list(obj({ id, number: num(1, 9999), on: day, why: oneOf('over', 'wrong', 'broken'), note: str(), lines: list(obj({ key: str(), count: num(1, 1e6) }, { box: nullable(num(1, 1e6)) }), 1), swap: bool, expect: nullable(num(0, 1e7)), credit: nullable(obj({ on: day, amount: num(0, 1e7) })) }, { here: day })),
});

/** The layers of the work a photo can show, in the order they are covered. */
export const PHOTO_STAGES = ['before', 'framing', 'boards', 'waterproofing', 'test', 'floor', 'setting', 'finished'] as const;
const site = obj({
  /** `check` names a size of the surface (see `siteSizes` in install/setout.ts); `drawn` is what the drawing said when it was measured. */
  sizes: list(obj({ surface: id, check: str(), drawn: num(0, 1e7), measured: num(0, 1e7) })),
  /** What was done and when. A null surface means the whole job. */
  work: list(obj({ id, surface: nullable(id), on: day, what: str(), by: str(), note: str() })),
  /** What was really used: lot, shade or batch numbers from the packs. */
  lots: list(obj({ id, material: id, lot: str(), note: str() })),
  punch: list(obj({ id, surface: nullable(id), text: str(), by: str(), found: day, done: nullable(day) })),
  /** How flat and even it was found to be (mm). `flat`: the widest gap under a straightedge this long, laid on the bare surface. `step`: how far
   *  one tile edge stood above the next. `core/flat.ts` holds them against the user's limits. */
  level: list(variant({
    flat: obj({ type: oneOf('flat'), id, surface: id, on: day, length: num(100, 10000), gap: num(0, 1000) }),
    step: obj({ type: oneOf('step'), id, surface: id, on: day, step: num(0, 100) }),
    /** How far an upright level this long stood off the wall at one end: above 0 when the wall leans into the room. */
    plumb: obj({ type: oneOf('plumb'), id, surface: id, on: day, length: num(100, 10000), lean: num(-1000, 1000) }),
  })),
  /** Photos from the site, made smaller, without the place and camera a phone writes into them. */
  photos: list(obj({ id, surface: nullable(id), on: day, note: str(), width: num(1, 20000), height: num(1, 20000), jpeg }, { /** How far the work was when it was taken. */ stage: oneOf(...PHOTO_STAGES) })),
}, {
  /** Water tests of what gets wet: filled on this day, for so many hours, and whether the level held. A null surface means all of the shower. */
  tests: list(obj({ id, surface: nullable(id), on: day, hours: num(0.1, 1000), tight: bool, by: str(), note: str() })),
  /** Tile, grout and the like left with the client for repairs. `amount` is in their own words: 6 pieces, half a bag. */
  spare: list(obj({ id, material: id, amount: str(/\S/), note: str() })),
  /** The end of the job: the day the work was finished, and what the contractor promises, in their own words. */
  closing: obj({ finished: nullable(day), promise: str() }),
});

/** Work that is priced, and the units its rate can be for: counted in the drawing, or `typed` by the user. */
export const WORK_UNITS = { floors: ['sqft', 'm2'], 'wet-floors': ['sqft', 'm2'], walls: ['sqft', 'm2'], ceilings: ['sqft', 'm2'], tops: ['sqft', 'm2'], boards: ['sqft', 'm2'], waterproofing: ['sqft', 'm2'], mats: ['sqft', 'm2'], heat: ['sqft', 'm2'], leveling: ['sqft', 'm2'], 'old-walls': ['sqft', 'm2'], 'old-floors': ['sqft', 'm2'], 'old-things': ['piece'], debris: ['piece'], trim: ['ft', 'm'], niches: ['piece'], holes: ['piece'], typed: ['sqft', 'm2', 'ft', 'm', 'piece', 'hour', 'day', 'job'] } as const;
export type WorkOf = keyof typeof WORK_UNITS;
const labor = obj({ id, text: str(), of: oneOf(...Object.keys(WORK_UNITS) as WorkOf[]), /** Only used for `typed`. */ count: num(0, 1e6), per: oneOf(...WORK_UNITS.typed),
  /** The contractor's own, in the job's currency; null until it is entered. */ rate: nullable(num(0, 1e7)), /** Offered beside the price, not in it. */ optional: bool });

const offer = obj({
  /** Written at the start of the presentation. */
  intro: str(),
  showPrice: bool,
  /** The buying list's total as one line, with this much added. */
  materials: bool, markupPercent: num(-100, 1000),
  /** Delivery, discounts: whatever the user adds as an amount. */
  lines: list(obj({ id, text: str(), amount: num(-1e8, 1e8), optional: bool })),
  labor: list(labor),
  taxPercent: num(0, 100), taxOn: oneOf('materials', 'everything'),
  /** The client sees every line, or only the total. */ itemized: bool,
  /** Share of the total to pay when the work is agreed, and how many days the proposal holds; 0 for neither. */ depositPercent: num(0, 100), validDays: num(0, 1000),
  /** The contractor, as it stands at the head of the proposal; what the price does not include; and the conditions. */ from: str(), excludes: str(), terms: str(),
});

/** Stone that is there already, for cutting inlay: tiles, slabs or offcuts, each the largest clean rectangle in it (mm). */
const stock = obj({ id, material: id, /** Whatever is written on it, or where it lies. */ name: str(), size: pair(positive), count: num(1, 1000) });

/** Of anything else there already: so many tiles, sheets or pieces, or for what comes in bags, tubes or rolls so many of those. */
const onHand = obj({ material: id, count: num(0, 1e6) });

/** What a surface is for the work behind its tile, as amounts.ts tells them apart. */
export const GROUPS = ['pan', 'wet-walls', 'curb', 'niches', 'ready-niches', 'seats', 'ready-seats', 'floors', 'dry-walls', 'outdoors'] as const;
export const COUNTED_BY = ['area', 'seams', 'corner-lengths', 'joints', 'screws', 'bed', 'inside-corners', 'outside-corners', 'slanted-corners', 'pipes', 'valves', 'drains', 'ready-niches', 'ready-seats', 'boards', 'board-screws', 'board-seams', 'board-joints', 'band-seams', 'clips', 'wedges', 'spacers', 'leveler', 'leveler-primer', 'leveler-lath', 'stone-face', 'floor-bed'] as const;
/** Trowels that the data sheets of mortars give amounts for: square notches, and the 3/4 in U-notch. */
export const NOTCHES = ['1/4 x 1/4', '1/4 x 3/8', '1/2 x 1/2', '3/4'] as const;
export const SYSTEMS = ['schluter', 'laticrete', 'custom', 'mapei'] as const;

/** Something bought by the piece that the app does not count from the drawing: a drain, a corner, a pipe seal, a tray, spacers, a trowel. */
const part = obj({
  id, name: str(), maker: str(), sku: str(), /** Its product in the catalog; empty for one the user made up. */ product: str(),
  count: num(0, 1e6), /** What one is: a piece, a box, a bag. */ unit: oneOf('piece', 'box', 'bag', 'pail', 'tube', 'roll', 'sheet'),
  /** Where it goes, or why it is there, in words. */ note: str(),
  /** Per unit, in the job's currency. */ price: nullable(num(0, 1e7)), source: str(), verified: bool,
}, {
  /** What it does in the build-up behind the tile (assembly.ts), which put it here and may take it out again. */ role: str(/^[a-z][a-z-]{0,39}$/),
  /** Counted from the drawing instead of typed, see amounts.ts. `count` is then what it was when it was put in. */
  counts: obj({ by: oneOf(...COUNTED_BY), on: list(oneOf(...GROUPS), 1),
    /** How much of that one pack does: mm², mm, mm³ or pieces. */ per: num(0.001, 1e12),
    /** For seams the width and length of a board; for screws how far apart studs and screws are; for a sloped bed its least thickness (mm). */ step: pair(num(0, 1e5)),
    /** Pieces that come with something else. */ less: num(0, 1e4) }, {
    /** Backer board, laid out sheet by sheet (boards.ts): its product in the catalog, and the width and length of a sheet (mm). */ board: obj({ product: str(), sheet: pair(positive) }),
    /** Clips, wedges and spacers, counted from the tiles themselves on every surface (spacing.ts): the leveling system, the least length of tile that is leveled, the joint this item makes, and tile over and up to how thick it holds (mm). */
    tile: obj({ system: oneOf('none', 'lash', 'rls'), from: num(0, 1e5), joint: num(0, 50), thick: pair(num(0, 1000)) }),
    /** Ready-made niches and seats: which one, or whichever of that product when `item` is empty. */ niche: obj({ product: str(/\S/), item: str() }),
    /** Self-leveler, its primer and lath: the floor that is poured (prep.ts). */ floor: id }),
  /** Kinds of surface that it keeps dry by itself, such as a ready tray or curb. */ dry: list(oneOf(...GROUPS)),
  /** A plumbing fixture, glass or fitting: which place it fills (fixtures.ts), its finish in the maker's words, and what its sheet asks of the wall (mm), copied from the catalog. */
  fixture: obj({ slot: str(/^[a-z][a-z-]{0,39}$/), finish: str(), hole: nullable(pair(positive)), plate: nullable(positive), depth: nullable(pair(num(-500, 2000))), opening: nullable(pair(positive)),
    /** What else its sheet says about setting it, in its words. */ notes: str(),
    /** Products of the catalog of which one has to be bought too. */ needs: list(str()) }),
  /** The floor it warms: cable, thermostat or power module, see heat.ts. */ heat: id,
});

/** What was chosen for the build-up behind the tile, to open it again as it was left. The products are in `materials` and `parts`. */
const build = obj({
  system: oneOf(...SYSTEMS), /** What is there before the work begins, behind wet walls, behind dry walls and under floors. */ walls: oneOf('studs', 'drywall', 'cement-board', 'concrete'), dryWalls: oneOf('studs', 'drywall', 'cement-board', 'concrete'), floor: oneOf('wood', 'concrete'),
  pan: oneOf('tray', 'mortar'), /** Middle to middle (mm). */ studs: num(100, 1500), grout: oneOf('keep', 'custom', 'laticrete', 'mapei'),
  /** Another product in place of the one the app would take, by what it does. */ picks: list(obj({ role: str(), product: str(), item: str() })),
  /** What is left out. */ skip: list(str()),
}, {
  /** Cement board the user wants on studs or a wood floor in place of what the system uses there: a product of the catalog. */ wallBoard: str(), floorBoard: str(),
  /** Surfaces whose boards run another way than the app would lay them, or whose first stud is somewhere else than one spacing from the left (mm). */
  boards: list(obj({ surface: id }, { way: oneOf('across', 'up'), first: num(0, 1500) })),
  /** Surfaces whose strips of sheet membrane run another way than the app would lay them. */ membrane: list(obj({ surface: id, way: oneOf('across', 'up') })),
  /** A grout of the catalog, by its product, in place of the line `grout` stands for. */ groutLine: str(),
  /** The setter's own trowels in place of the app's: for tile up to 8 in, up to 15 in, and longer. */ trowels: triple(oneOf(...NOTCHES)),
});

/** A floor with warming under its tile (heat.ts). The runs of the cable are worked out from it; the cable itself is kept, because it cannot be cut when the drawing changes. */
const heat = obj({
  surface: id, /** Whose mat, cable and thermostat. */ system: oneOf('schluter', 'laticrete'), volts: oneOf(120, 240),
  /** Where the thermostat hangs: a side of the floor, and how far along it (mm). */ wall: obj({ side: num(0, 1e4), along: num(0, 1e6) }),
  /** One, or two side by side on a large floor, with what the maker's list says of each (mm, mm²). */ cables: list(obj({ sku: str(/\S/), length: positive, area: num(1, 1e10), watts: positive, amps: positive }, { /** Between which a good one measures, where the maker prints it. */ ohms: pair(positive) })),
  /** Item number of the thermostat. */ thermostat: str(),
  /** What the cable goes round besides all that is drawn: its lower left corner and size (mm). */ keep: list(obj({ id, name: str(), kind: oneOf('cabinet', 'toilet', 'drain', 'heat'), at: point, size: pair(positive) })),
}, { /** Which way the runs lie; without it whichever warms more. */ way: oneOf('across', 'up') });

/** What is known of a floor before it is tiled (prep.ts): what carries it, how flat it was found, and what is poured to make it flat. */
export const JOISTS = ['2x6', '2x8', '2x10', '2x12', 'other'] as const;
export const WOODS = ['df', 'spf', 'sp', 'hf', 'unknown'] as const;
const prep = obj({
  surface: id, base: oneOf('wood', 'slab'),
  joists: obj({ size: oneOf(...JOISTS), wood: oneOf(...WOODS), /** Middle to middle, and the free length between what they rest on (mm); null until measured. */ spacing: positive, span: nullable(positive),
    /** A second joist of the same size fixed along the whole length of each. */ doubled: bool }),
  /** What is on the joists now, and a layer of plywood that is put on it or lies there (mm, 0 for none). */ deck: oneOf('plywood', 'osb', 'boards', 'unknown'), deckThick: nullable(num(0, 200)), second: num(0, 200),
  /** Of a slab. */ cracks: oneOf('none', 'still', 'step', 'unknown'), moisture: oneOf('tested', 'not-tested'),
  /** What the floor and its framing weigh without the new tile, and people and furniture: pounds on a square foot. */ dead: num(0, 500), live: num(0, 1000),
  /** How far apart the readings are, and each of them: where, and how far down from one level line to the floor (mm). */ step: positive, readings: list(obj({ at: point, down: num(-1e4, 1e4) })),
  /** The self-leveler: products of the catalog with the item number or name of the pack, and the least thickness over the highest spot (mm). */
  pour: nullable(obj({ product: str(/\S/), item: str(), primer: str(), primerItem: str(), least: num(0, 200), lath: bool })),
});

/** What is taken out before the new work begins (tearout.ts). Areas follow the drawing as long as the surface is there. */
export const COVERS = ['tile', 'stone', 'panel', 'vinyl', 'none'] as const;
export const BEHINDS = ['drywall', 'cement-board', 'mortar', 'plaster', 'plywood', 'stays'] as const;
const tearout = obj({
  faces: list(obj({ id, name: str(), kind: oneOf('wall', 'floor'), /** The drawn surface whose area it has; null when the area was typed. */ surface: nullable(id), /** mm², as typed, or as drawn when it was put in. */ area: num(0, 1e12),
    /** What is seen, and what it is fixed to, each with its thickness (mm), mortar included. */ cover: oneOf(...COVERS), coverThick: num(0, 200), behind: oneOf(...BEHINDS), behindThick: num(0, 300) })),
  /** Tub, toilet, glass and the like. `keep`: set aside and put back. `weight`: kg each, null when nobody knows. */ things: list(obj({ id, name: str(), count: num(0, 1e4), keep: bool, weight: nullable(num(0, 1e4)) })),
  /** Built before 1978: lead paint and asbestos have to be thought of. */ before1978: oneOf('yes', 'no', 'unknown'),
  haul: oneOf('bags', 'dumpster', 'others'), /** What the contractor puts into one bag (kg). */ bag: num(1, 200),
  /** Thickness of the new board on the walls (mm), to say how large the room will be. */ board: num(0, 100),
});

/** A space whose sizes came from a video or room scan (scanned.ts): a box with its back left corner on the floor at `at`, in the room. */
const fromScan = obj({
  id, name: str(), file: str(), on: day, /** How far off its sizes may be, as a share. */ about: num(0, 1), at: place3,
  width: positive, depth: positive, height: positive, /** Which of them were checked by tape since. */ taped: list(oneOf('width', 'depth', 'height')),
  /** What was built from it. */ surfaces: list(id),
}, {
  /** Redrawn from the face of the old tile to that of the new board (install/tape.ts): how far each side went out (mm), the width and depth between the old tile, and which of them had been taped there. */
  board: obj({ left: num(-1e3, 1e3), right: num(-1e3, 1e3), back: num(-1e3, 1e3), front: num(-1e3, 1e3), width: positive, depth: positive, taped: list(oneOf('width', 'depth')) }),
});

/** What the customer said of a design when it was shown (said.ts). Only a person puts it in. */
const saidOf = obj({ answer: oneOf('love', 'maybe', 'no'), about: list(oneOf('color', 'pattern', 'tile', 'grout', 'niche', 'floor', 'metal')), note: str(), on: str() });
/** Another round the customer asked for: what should be different, in their words, and what they had said by then (said.ts). Only a person puts it in. */
const askedFor = obj({ on: str(), words: str(), heard: str() });
/** One of several designs of the same space, for the client to choose from. One of them is open: that is the job itself. The others are kept whole (choices.ts). */
const choice = obj({
  id, /** Empty: it is called after its main tile. */ name: str(), /** What speaks for it, in words for the client. */ note: str(),
  /** On the proposal. */ shown: bool,
  /** Amounts that only this one has, such as more labor for a pattern. */ lines: list(obj({ id, text: str(), amount: num(-1e8, 1e8) })),
  /** Its surfaces, tile, materials, parts and things in the room as the text of a job file, upgraded when it is read; empty for the one that is open. */ design: str(),
}, { said: saidOf,
  /** The design it began as a copy of, where whoever added it named one. */ from: id,
  /** After this design, the last one there was, the customer asked for another round. Designs that follow in the list are that round. */ asked: askedFor });

/** How tile the user makes is formed: with printed cutters pressed into a rolled slab, or cut by a machine from a slab that lies face down.
 *  All in mm of wet clay or printed plastic, except `least`, `longest` and `slender`, which are about the finished tile. */
const tooling = obj({
  way: oneOf('cutters', 'machine'),
  /** The space the printer can print on; how thick a cutter's walls are, and the plate that joins them. */
  bed: pair(num(50, 2000)), wall: num(0.4, 10), plate: num(0.8, 20),
  /** Holes in the plate that let air in: how wide, 0 for none. */ vent: num(0, 30),
  /** The rolled slab a machine cuts, the space between tiles on it, and the diameter of its bit. */
  slab: pair(num(50, 5000)), gap: num(1, 100), bit: num(0.2, 30),
  /** Extra tiles to make, in percent, for those lost in drying, firing or glazing. */ spares: num(0, 300),
  /** Tiles narrower or longer than this, or more than `slender` times as long as they are wide, are named: they break or warp more easily. */
  least: num(0, 100), longest: num(10, 2000), slender: num(1, 100),
});

/** The work of a job in the order of `days.ts`. */
export const TASKS = ['demo', 'prep', 'recess', 'level', 'boards', 'bed', 'wet', 'test', 'mat', 'walls', 'tops', 'wet-floors', 'floors', 'grout', 'seal', 'stone', 'finish'] as const;
export type Task = typeof TASKS[number];
/** When the work is done. Only what the contractor says: the days themselves are worked out from it (days.ts). */
const workPlan = obj({
  start: nullable(day), /** Saturday and Sunday are worked too. */ weekends: bool, /** Hours of work in a day. */ hours: num(1, 16),
  /** How long each task takes them: mm² in a day for work that is counted by area, and hours for the rest. A task that is not here was not entered. */ times: list(obj({ task: oneOf(...TASKS), value: num(0, 1e10) })),
}, { /** Days on which nobody works: holidays and days off, as the calendar over all jobs has them (calendar.ts). */ off: list(day) });

/** How a shower without a curb meets the floor of the room (curbless.ts): what the contractor decided, null as long as it is open. */
const entry = obj({ floor: nullable(oneOf('joists-lower', 'subfloor-between', 'room-raised', 'other')), note: str(), /** How far the membrane runs on into the room (mm), or over its whole floor. */ membrane: (v, path): number | 'whole' | null => v === null || v === 'whole' ? v : num(1, 1e5)(v, path) });

/** What the job really took, for the contractor alone (result.ts): never on a paper for the client, nor in a design that is kept or approved. */
const spent = obj({
  /** So many people worked so many hours each at one task that day. Task null: driving, buying, meetings. */ hours: list(obj({ id, on: day, task: nullable(oneOf(...TASKS)), people: num(1, 100), hours: num(0.01, 2000), note: str() })),
  /** What was paid, with its tax; below zero for what was taken back. */ receipts: list(obj({ id, on: day, kind: oneOf('materials', 'other'), from: str(), text: str(), amount: num(-1e8, 1e8) })),
  /** What was over at the end: tiles, sheets or pieces, or packs of the rest, also part of one. `bought` null: as the buying list said. The material may be gone from the drawing since, so its name is kept. */
  left: list(obj({ material: id, name: str(), count: num(0, 1e6), bought: nullable(num(0, 1e6)) })),
});

/** What the drawing does not show of steps (stairs.ts): the limits that count, how much higher the floor at the foot and on top becomes, and a mat or board under the tile of the treads (mm). */
const stairs = obj({ use: oneOf('home', 'public'), foot: num(-500, 500), top: num(-500, 500), under: num(0, 200) });

/** Glass that a shop makes to measure for one opening of a shower, or for the rim of a tub (glassOrder.ts): only what a person typed or measured, seen from outside the shower. What is left out is not known. */
const glassOrder = obj({ /** The top of the curb it stands on, or the shower floor where there is no curb, and then which side of it, counted from 1; 0 on a curb. For a tub the wall behind it, and 0. */ surface: id, side: num(0, 1e4) }, {
  use: oneOf('door', 'slider', 'fixed', 'none'), height: positive, /** Between the finished walls. */ widths: obj({}, { bottom: positive, middle: positive, top: positive }),
  /** How far the wall at each end is out of plumb over a level this long: above 0 when its top leans over the opening. */ lean: obj({}, { left: num(-1000, 1000), right: num(-1000, 1000) }), level: positive,
  hinge: oneOf('left', 'right'), /** How wide the door is, or the one pane, and how far from the left end it starts. */ pane: positive, from: num(0, 1e5), top: oneOf('open', 'transom', 'closed'),
  /** What a level found of the curb, rim or floor it stands on (mm): how much higher the right end is, and how much lower the edge towards the water, below zero when it falls towards the room. */ rise: num(-1000, 1000), fall: num(-1000, 1000),
  /** Of a tub: how wide its front rim is, and at which end the shower head is. */ rim: positive, head: oneOf('left', 'right', 'back'),
  /** What it has to go round, in words. */ around: str(), /** Finish of hinges and clamps, when it is not that of the fixtures. */ metal: str(),
});

const share = num(0, 1);
/** The cut work a printed picture stands for, whole, so that it can be cut again and painted anew at any size. */
const stoneSource = obj({ /** As it was, and which layer of the job it was, from 0. */ layer, index: num(0, 1e4), /** Its stones and grout as they were. */ stones: list(material, 1),
  /** The surface it lay on: a border follows its edge. */ outline: ring, /** Left, bottom, right and top of the picture on that surface (mm). */ box: ((v, path) => { const b = list(num(-1e6, 1e6), 4)(v, path); if (b.length !== 4 || b[2] <= b[0] || b[3] <= b[1]) throw new FormatError(`${path}: must be left, bottom, right and top`); return b as [number, number, number, number]; }) as Check<[number, number, number, number]>,
  /** Every piece with the veins of its stone, or in its one color. */ look: oneOf('stone', 'plain'), /** The lines between the pieces; null leaves them out. */ line: nullable(obj({ color, width: num(0.1, 20) })),
  /** The blank tile the app brought in for it. */ blank: nullable(id) });
export type StoneSource = Infer<typeof stoneSource>;
/** A picture that is painted, printed or fired onto tile: `data` is a JPEG, PNG or WebP picture as a data URL, or the text of an SVG drawing. It is kept in the job, so a copy of the job is whole. */
const artwork: Check<{ id: string; name: string; kind: 'picture' | 'svg'; data: string; size: [number, number]; source: string; spots: { name: string; box: [number, number, number, number] }[]; pattern?: { id: string; way: number; colors: Record<string, string> }; from?: StoneSource }> = (v, path) => {
  const a = artworkShape(v, path);
  if (a.data.length > ART_LIMIT) throw new FormatError(`${path}.data: the picture is larger than ${Math.round(ART_LIMIT * 0.75 / 1e6)} MB`);
  if (a.kind === 'picture' ? !/^data:image\/(jpeg|png|webp);base64,/.test(a.data) || /[^A-Za-z0-9+/=]/.test(a.data.slice(a.data.indexOf(',') + 1)) : !/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/.test(a.data)) throw new FormatError(`${path}.data: must be a JPEG, PNG or WebP picture, or an SVG drawing`);
  return a as ReturnType<typeof artwork>;
};
/** Characters of the largest picture a job takes: about 9 MB of file, enough for 60 x 36 in at 150 dots per inch. Our own choice, because every version of a job is kept. */
export const ART_LIMIT = 12e6;
const artworkShape = obj({ id, name: str(/\S/), kind: oneOf('picture', 'svg'), data: str(), /** Dots across and down; for an SVG drawing the width and height of its view. */ size: pair(positive),
  /** Who made it and who has the right to use it, in the user's words. */ source: str(),
  /** What must not be cut by a joint: a face, an eye, lettering. Left, top, width and height as shares of the picture. */ spots: list(obj({ name: str(/\S/), box: ((v, path) => { const b = list(share, 4)(v, path); if (b.length !== 4) throw new FormatError(`${path}: must be four numbers`); return b as [number, number, number, number]; }) as Check<[number, number, number, number]> })) }, {
  /** Drawn by the app itself (tilePatterns.ts): which pattern, which variation from 0, and the colors that differ from it. */ pattern: obj({ id, way: num(0, 1e4), colors: record(/^[a-z][a-zA-Z0-9-]{0,39}$/, color) }),
  /** Drawn from an inlay, mosaic or border that is printed in place of being cut (printed.ts). */ from: stoneSource });
const printWork = obj({
  by: oneOf('self', 'shop'), /** Blanks used up for tests, and spares on top in percent. */ tests: nullable(num(0, 1000)), spare: nullable(num(0, 300)),
  /** Hours for the drawing, tests and films, and minutes of painting or printing for one tile. */ artwork: nullable(num(0, 2000)), each: nullable(num(0, 1000)),
  /** Of the user's own work, by the hour; colors, glaze, decals and films together. */ rate: nullable(num(0, 1e5)), colors: nullable(num(0, 1e7)),
  /** What a shop asks for all of it, and how many days after the order the tiles are here. */ price: nullable(num(0, 1e8)), days: nullable(num(0, 1000)),
  /** Taken from the user's kiln, which is kept outside the job: loads of all tiles with spares, and the hours of one firing. */ kiln: nullable(obj({ loads: num(1, 1e5), hours: num(0, 400) })),
});
/** A picture or pattern that lies on the face of field tile that is there already (prints.ts). Nothing is cut for it, and the tile stays what it is. */
const print = obj({
  id, name: str(/\S/), art: id,
  /** The layers of field tile it lies on. The first is where it is placed; it runs on over the others, which meet it at a corner. One that is gone is passed over. */ layers: list(id, 1),
  /** `across`: one picture over many tiles. `each`: the whole of it on every tile. */ lies: oneOf('across', 'each'),
  /** Its lower left corner on the first surface, and its width and height as laid (mm). Of `each`, the size does nothing. */ at: point, size: pair(positive), /** About its middle, counterclockwise. */ turnDeg: num(-360, 360),
  /** The part of the picture that is used: left, top, width and height as shares of it. */ crop: ((v, path) => { const b = list(share, 4)(v, path); if (b.length !== 4 || b[2] <= 0 || b[3] <= 0 || b[0] + b[2] > 1.000001 || b[1] + b[3] > 1.000001) throw new FormatError(`${path}: must be left, top, width and height within the picture`); return b as [number, number, number, number]; }) as Check<[number, number, number, number]>,
  /** How it goes on past its own size: not at all, side by side, every other one mirrored, or each column moved up by half. */ repeat: oneOf('none', 'grid', 'mirror', 'half-drop'),
  /** `hide`: what falls on a joint is lost. `spread`: each tile takes the share of its joints too, so that nothing is lost and the picture is pulled in by a joint on every tile. */ joints: oneOf('hide', 'spread'),
  /** Only these tiles, by their name in the pattern; null for all it reaches. */ tiles: nullable(list(str(/^[-:a-z0-9]{1,60}$/))),
  /** Of `each`: quarter turns from tile to tile, row by row from the bottom, over and over: [[0, 1], [3, 2]] joins four quarter circles. */ turns: list(list(oneOf(0, 1, 2, 3), 1), 1),
  /** How it is made (decorMethods.ts); null while nobody has decided. */ method: nullable(str(/^[a-z][a-z-]{0,39}$/)),
}, {
  /** Fired by the user: every firing with the cone on the label of its color or glaze, null until it was read there. */ firings: list(obj({ what: str(/\S/), cone: nullable(str(/^(0?[1-9]|0[12]\d|1[0-4])$/)) })),
  /** What it takes to make its tiles (making.ts), as the user typed it; null for what they have not said. */ work: printWork,
});

const shapeName = /^[A-Za-z]\w{0,60}$/, sum = str();
/** What a composition was asked with (compose.ts), so that it can be worked out again after the job has changed. Surfaces and materials it names may be gone by then: that is said when it is asked for. */
const recipe = obj({ surfaces: list(id, 1), paint: list(obj({ tiles: list(str(/^[\w-]{1,64}$/), 1) }, { where: sum, tone: sum, spread: num(0, 100), seed: num() })), /** mm in one of the units its formulas and shapes count in. */ unit: num(0.001, 1e4) }, {
  along: list(id), shapes: record(shapeName, obj({}, { line: list(pair(num()), 2), area: list(pair(num()), 3) })), /** Short names for materials. */ tiles: record(shapeName, id), turn: list(obj({ /** The name of an arrangement, or a formula. */ turn: str(/\S/) }, { where: sum, seed: num() })),
});
/** A tile the customer named, as they said it, and what the catalog has of that name (picks.ts). `tiles`: of a sure one its sizes, of an open one those it could be. */
const pick = obj({ id, said: str(/\S/), state: oneOf('sure', 'open', 'missing'), tiles: list(obj({ product: str(/\S/), item: str(/\S/), name: str() })), note: str() });
const jobShape = obj({
  kind: oneOf('tile-job'), schemaVersion: oneOf(SCHEMA_VERSION),
  id: str(JOB_ID), name: str(), client: str(), notes: str(),
  units: oneOf('in', 'mm'),
  /** Written in front of prices. Nothing is converted. */
  currency: str(/^\S{1,4}$/),
  /** The user's own limits. `minPiece`: cut pieces narrower than this (mm) are flagged. `wastePercent`: extra tile to buy.
   *  `minFall`: wet floors that drop less than this, in percent, are flagged. `cutGap` and `cutMargin`: the least space between
   *  pieces of inlay on a slab, and from its edge (mm). `jointSpacing`: tile that runs further
   *  than this without a movement joint is flagged (mm), indoors and dry, and `jointSpacingExposed` where it is wet or outdoors.
   *  `minDcof`: wet floors with less slip resistance than this are flagged. `jointPerSpread`: a joint narrower than this many times the
   *  difference in size between tiles is flagged. `longTile` (mm) and `longOffset`: longer tile than this whose rows move by more than this
   *  share of a tile is flagged. `maxStep`: tile edges expected to stand further apart than this are flagged (mm).
   *  `flatGap`: the widest gap under a 10 ft straightedge on the bare surface, `flatGapLong` the same where long tile goes, and `flatNear`
   *  the widest within 12 in, or within 24 in for long tile (mm). */
  rules: obj({ minPiece: num(0, 1000), wastePercent: num(0, 200), minFall: num(0, 20), cutGap: num(0, 200), cutMargin: num(0, 200), jointSpacing: num(100, 1e6), jointSpacingExposed: num(100, 1e6), minDcof: num(0, 2),
    jointPerSpread: num(0, 20), longTile: num(10, 1e5), longOffset: num(0, 0.5), maxStep: num(0, 50), flatGap: num(0, 100), flatGapLong: num(0, 100), flatNear: num(0, 100) }),
  surfaces: list(surface), materials: list(material), layers: list(layer),
  stock: list(stock), onHand: list(onHand), parts: list(part),
  clay: tooling,
  views: list(view), lighting, things: list(thing),
  pictures: list(picture), offer, approvals: list(approval), site,
  /** One entry for each time the job was saved with changes, oldest first. `at` is UTC. */
  history: list(obj({ at: str(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/), changes: list(str()) })),
}, { /** The number of the purchase order the work is done under, as the client or designer gave it. On the first page and at the foot of the book. */ po: str(), build, heat: list(heat), prep: list(prep), stairs, entry, plan: workPlan, tearout, scans: list(fromScan), room: roomLook, glass: list(glassOrder), orders: list(order), bills: list(bill), supply: list(supplyOrder), spent, choices: list(choice, 2), /** Which of them the job itself is. */ openChoice: id,
  /** Designs that were taken away: their ids, so that no letter is given twice, and what the customer had said of them, with the kind and make-up it was said of. */ gone: list(obj({ id, name: str(), kind: str(), look: str() }, { said: saidOf })),
  /** With one design left there are no choices any more: what this one was called, and what was said of it. */ left: obj({ id, name: str(), note: str() }, { said: saidOf, asked: askedFor }),
  /** Pictures for tile, and where they lie (prints.ts). */ artworks: list(artwork), prints: list(print),
  /** Somebody asked for a bathroom that a wheelchair user or an older person can use: which kind of shower of the 2010 ADA Standards it is compared with (access.ts). */ access: oneOf('transfer', 'roll-in', 'alternate'),
  /** The recipes of what was composed tile by tile, oldest first (compose.ts). The tiles themselves are in the layers. */ composed: list(recipe),
  /** What the customer brought to the design: their own words, what they like, and tile they picked. For whoever designs, person or AI; on no paper, but for tile they named that is still open, which the paper for their approval asks about. `assumed`: what was filled in at the start because nobody said it. */
  wishes: obj({ words: str(), likes: list(str(/\S/)), picks: list(pick) }, { sizes: str(), assumed: list(str(/\S/)) }) });

export type Job = Infer<typeof jobShape>;
export type Surface = Infer<typeof surface>;
export type Edge = Infer<typeof edge>;
export type Doorway = Infer<typeof doorway>;
export type MovementJoint = Infer<typeof movementJoint>;
export type Opening = Infer<typeof opening>;
export type Material = Infer<typeof material>;
export type Stock = Infer<typeof stock>;
export type SupplyOrder = Infer<typeof supplyOrder>;
export type SupplyReturn = NonNullable<SupplyOrder['back']>[number];
export type OnHand = Infer<typeof onHand>;
export type Part = Infer<typeof part>;
export type Build = Infer<typeof build>;
export type WorkPlan = Infer<typeof workPlan>;
export type Entry = Infer<typeof entry>;
export type Tearout = Infer<typeof tearout>;
export type GlassOrder = Infer<typeof glassOrder>;
export type Spent = Infer<typeof spent>;
export type Prep = Infer<typeof prep>;
export type FromScan = Infer<typeof fromScan>;
export type Choice = Infer<typeof choice>;
export type Group = typeof GROUPS[number];
export type Counts = NonNullable<Part['counts']>;
export type Tooling = Infer<typeof tooling>;
export type Pattern = Infer<typeof pattern>;
export type Mix = Infer<typeof mix>;
export type Layer = Infer<typeof layer>;
export type Artwork = Infer<typeof artwork>;
export type Print = Infer<typeof print>;
export type FieldLayer = Extract<Layer, { type: 'field' }>;
export type Recipe = Infer<typeof recipe>;
export type Picked = Infer<typeof pick>;
export type InlayLayer = Extract<Layer, { type: 'inlay' }>;
export type MosaicLayer = Extract<Layer, { type: 'mosaic' }>;
export type BorderLayer = Extract<Layer, { type: 'border' }>;
/** The stones and shop limits of anything made by the inlay engine: an inlay, or a border drawn as one. */
export const inlayOf = (l: Layer) => l.type === 'inlay' ? l : l.type === 'border' && l.fill.type === 'inlay' ? l.fill : null;
/** Placed as one drawing, by its middle, instead of covering an area. */
export const isDrawing = (l: Layer): l is InlayLayer | MosaicLayer => l.type === 'inlay' || l.type === 'mosaic';
/** Has a drawing of its own, with a letter, that says which piece goes where. */
export const hasMap = (l: Layer): boolean => l.type === 'mosaic' || inlayOf(l) !== null;
/** Everything a layer is cut from, without the grout. */
export const cutFrom = (l: Layer): string[] => {
  const art = l.type === 'mosaic' ? l : inlayOf(l);
  return art ? [...new Set([...art.stones.map(s => s.material), ...l.type === 'mosaic' ? l.shades.flatMap(s => s.steps.map(x => x.material)) : []])] : l.type === 'field' ? tilesOf(l)
    : l.type === 'border' && l.fill.type === 'tile' ? [...new Set([l.fill.material, l.fill.corner ?? l.fill.material])] : [];
};
/** What a surface is covered with, as opposed to what holds, fills or trims it. */
export const isTile = (m: Material): boolean => m.type === 'tile' || m.type === 'stone' || m.type === 'glass';
/** Everything a job uses on a surface besides its tile and grout, by id. */
export const settingOf = (job: Job, s: Surface): string[] => [...new Set([s.waterproofing, ...job.layers.filter(l => l.surface === s.id).flatMap(l => [l.mortar, l.type === 'field' && l.trim ? l.trim.strip : null]), ...s.movementJoints.flatMap(j => [j.sealant, j.profile ?? null]), ...s.edges.flatMap(e => [e.sealant, ...e.strips, ...(e.doors ?? []).map(d => d.profile)])].filter(id => id !== null))];
export type View = Infer<typeof view>;
export type Thing = Infer<typeof thing>;
export type Picture = Infer<typeof picture>;
export type Approval = Infer<typeof approval>;
export type Order = Infer<typeof order>;
export type Bill = Infer<typeof bill>;
export type Site = Infer<typeof site>;
export type Offer = Infer<typeof offer>;
export type Labor = Offer['labor'][number];
export type History = Job['history'];
export type Lighting = Infer<typeof lighting>;
export type RoomLook = Infer<typeof roomLook>;
export type Lamp = Lighting['lamps'][number];

// What older files did not have yet. Used by new jobs too, so both start the same.
export const BARE = '#dfe3e2';
export const GROUT_RECESS = 1;
/** Percent, or about 1/4 in per foot. Several secondary sources quote this least fall from section P2709 of the International
 *  Residential Code; the official text has not been checked, and local codes differ. A starting value for the user to confirm. */
export const MIN_FALL = 2;
/** 1/4 in and 1/2 in: starting values of our own, for the user to replace with those of the shop that cuts. */
export const CUT_RULES = { cutGap: 6.35, cutMargin: 12.7 };
/** Starting values of our own, the same as the placeholders in `fabrication/config`. None has been tried on real clay. */
export const CLAY_TOOLING: Tooling = { way: 'cutters', bed: [256, 256], wall: 1.2, plate: 2, vent: 5, slab: [400, 300], gap: 8, bit: 3.175, spares: 20, least: 8, longest: 150, slender: 4 };
/** 24 ft and 12 ft (mm). Starting values for the user to confirm. Trade summaries of section EJ171 of the TCNA Handbook quote about 24 or
 *  25 ft for dry indoor work, 12 ft where it is in sun or gets wet, and 8 to 12 ft outdoors; the handbook itself has not been checked.
 *  0.42 is the least wet DCOF that secondary sources quote from ANSI A137.1 and A326.3 for level indoor floors walked on when wet. It
 *  does not settle ramps, outdoor floors or bare feet. The standards themselves have not been checked. */
export const SETTING_RULES = { jointSpacing: 7315.2, jointSpacingExposed: 3657.6, minDcof: 0.42 };
/** Starting values for the user to confirm; the standard itself has not been checked. Trade articles quote ANSI A108.02 as allowing rows of tile
 *  longer than 15 in (one says 18) to move by at most 33% unless the maker says otherwise, and 1/32 in between the edges of neighboring tiles,
 *  plus the bow of the tile, at joints from 1/16 to under 1/4 in (stoneworld.com/articles/95175, ceramictilefoundation.org/blog/how-acceptable-is-warped-tile).
 *  A joint of three times the difference in size is quoted from it in a trade presentation only, so that one is the least certain. */
export const LEVEL_RULES = { jointPerSpread: 3, longTile: 381, longOffset: 0.33, maxStep: 0.79375 };
/** 1/4 in, 1/8 in and 1/16 in: starting values for the user to confirm; the standard itself has not been checked. Trade articles quote ANSI A108.02
 *  as allowing the surface behind tile with all edges under 15 in to vary by 1/4 in in 10 ft and 1/16 in in 12 in
 *  (digitaledition.floortrendsmag.com/august-2024/tile-tip), and with an edge of 15 in or more by 1/8 in in 10 ft
 *  (stoneworld.com/articles/95181). 1/16 in in 24 in for large tile comes from constructioncanada.net/what-lurks-beneath/2. */
export const FLAT_RULES = { flatGap: 6.35, flatGapLong: 3.175, flatNear: 1.5875 };
/** 1/8 in (mm): a starting value of our own for the mortar behind a tile. */
export const BED = 3.175;
export const newLighting = (): Lighting => ({ daylight: 400, daylightFromDeg: -60, brightness: 1, whiteBalance: 5500, lamps: [] });

export const newOffer = (): Offer => ({ intro: '', showPrice: false, materials: true, markupPercent: 0, lines: [], labor: [], taxPercent: 0, taxOn: 'materials', itemized: true, depositPercent: 0, validDays: 30, from: '', excludes: '', terms: '' });
export const newSite = (): Site => ({ sizes: [], work: [], lots: [], punch: [], level: [], photos: [] });
/** Everything a job has besides its design. */
export const newRecords = (): Pick<Job, 'pictures' | 'offer' | 'approvals' | 'site' | 'history'> => ({ pictures: [], offer: newOffer(), approvals: [], site: newSite(), history: [] });

/** One flat color and a flat face. The other numbers are where the settings start when they are turned on. */
/** Faces with a true depth: thickness is then the highest point, and the lowest lies `relief.height` below it (view/shaped.ts). What that means on the job is in raised.ts. */
export const isShaped = (m: Pick<Material, 'bumps' | 'relief'>): boolean => m.relief.height > 0 && ['flutes', 'waves', 'bevel', 'cushion', 'pyramid', 'ledger'].includes(m.bumps ?? '');
export const plainLook = (): Pick<Material, 'veins' | 'relief'> => ({ veins: { amount: 0, clouds: 0, spacing: 60, color: '#8a8d90' }, relief: { height: 0, spacing: 40 } });

/** Loose tile, with nothing known yet of how much one differs from the next. */
export const plainMake = (): Pick<Material, 'point' | 'spread' | 'sheet'> => ({ point: 0, spread: { size: null, bow: null }, sheet: null });

/** Bought, not made, and with no direction of its own. */
export const plainStone = (): Pick<Material, 'clay' | 'grain'> => ({ clay: null, grain: 'any' });

export const newPack = (kind: Material['pack']['kind'] = 'box'): Material['pack'] => ({ kind, pieces: null, area: null, litres: null });

const add = (items: unknown, more: (item: any) => object) =>
  Array.isArray(items) ? items.map(x => typeof x === 'object' && x !== null ? { ...x, ...more(x) } : x) : items;
/** Materials alone, because a library file holds them too. */
export function upgradeMaterials(items: unknown, version: unknown): unknown {
  if (version === 1) items = add(items, () => ({ variation: 0 }));
  if (version === 1 || version === 2) items = add(items, m => ({ maker: '', pack: newPack(m.type === 'grout' ? 'bag' : 'box'), price: null }));
  if (version === 1 || version === 2 || version === 3) items = add(items, plainLook);
  if (typeof version === 'number' && version < 7) items = add(items, () => ({ dcof: null }));
  if (typeof version === 'number' && version < 11) items = add(items, plainMake);
  if (typeof version === 'number' && version < 13) items = add(items, plainStone);
  if (typeof version === 'number' && version < 18) items = add(items, () => ({ point: 0 }));
  return items;
}
/** Converts a file from an earlier version, one step at a time. Anything malformed is left for the check that follows to report. */
function upgrade(data: any): unknown {
  const from = data?.schemaVersion;
  if (!Number.isInteger(from) || from < 1 || from >= SCHEMA_VERSION) return data; // every version there was, so that none can be forgotten here
  const d = { ...from >= 8 ? data : upgradeTo8(data, from), schemaVersion: SCHEMA_VERSION, materials: upgradeMaterials(data.materials, from), stock: from >= 12 ? data.stock : [], clay: from >= 13 ? data.clay : structuredClone(CLAY_TOOLING), things: from >= 16 ? data.things : [], onHand: from >= 20 ? data.onHand : [], parts: from >= 23 ? data.parts : [] }; // version 20 added what is on hand, and shapes of tile
  if (from >= 8) d.offer = { ...newOffer(), ...data.offer, lines: add(data.offer?.lines, () => ({ optional: false })) };
  // Version 49 counts the mat under a dry floor by itself, not as waterproofing. The same rate goes on a line of its own, so the price of an older job stays what it was.
  const matted = (data.surfaces as any[] | undefined)?.some?.(s => s?.waterproofing && !s.wet && s.type === 'floor' && Math.abs(s.place?.tiltDeg) < 45), labor = d.offer?.labor;
  if (matted && Array.isArray(labor) && labor.some((l: any) => l?.of === 'waterproofing')) d.offer = { ...d.offer, labor: labor.flatMap((l: any) => l?.of === 'waterproofing' ? [l, { ...l, id: newId(`${l.id} mat`, labor.map((x: any) => x.id)), text: 'Lay mat under floor tile', of: 'mats' }] : [l]) };
  if (from === 58) return d; // version 59 added what the customer picked and wished
  if (from === 57) return d; // version 58 added a room that ends where its tiled wall ends
  if (from === 56) return d; // version 57 added the kind of accessible shower that is asked for
  if (from === 55) return d; // version 56 added cut work that is printed instead
  if (from === 54) return d; // version 55 added pictures that lie on the tile
  if (from === 53) return d; // version 54 added returns to suppliers, and what a glass shop asks of a tub
  if (from === 52) return d; // version 53 added orders to suppliers
  if (from === 51) return d; // version 52 added steam, and things for a laundry, a mudroom and a patio
  if (from === 50) return d; // version 51 added sealer, counted by the face of the stone
  if (from === 49) return d; // version 50 added veins that follow each piece of an inlay
  if (from === 48) return d;
  if (from === 47) return d; // version 48 added profiles in movement joints, and the joints of the slab they stand for
  if (from === 46) return d; // version 47 added a scanned space redrawn to the new board
  if (from === 45) return d; // version 46 added what is known of steps: who uses them, and the floors at both ends; and split layers to the markings of a material
  if (from === 44) return d; // version 45 added shelves to the kinds of things
  if (from === 43) return d; // version 44 added ready-made niches
  if (from === 42) return d; // version 43 added a furnished room, and more kinds of things to stand in it
  if (from === 41) return d; // version 42 added what the job really took: hours, receipts, what was left over
  if (from === 40) return d; // version 41 added the closing file: water tests, tile left with the client, and what a photo shows
  if (from === 39) return d; // version 40 added the mantel to the kinds of things
  if (from === 38) return d; // version 39 added the floor under the tile: joists, flatness and self-leveler
  if (from === 37) return d; // version 38 added round lamps with a beam, daylight through the window only, and tile set by hand
  if (from === 36) return d; // version 37 added change orders and invoices
  if (from === 35) return d; // version 36 added what a finish is made of, and how the sides of a tile are made
  if (from === 34) return d; // version 35 added taking out the old, and spaces whose sizes are from a video
  if (from === 33) return d; // version 34 added more kinds of markings and relief to a material
  if (from === 32) return d; // version 33 added the frame of the video to a view from a scan
  if (from === 31) return d; // version 32 added the look of the room round the job
  if (from === 30) return d; // version 31 added floor warming
  if (from === 29) return d; // version 30 added any grout of the catalog and the setter's own trowels to the build-up, and the work plan
  if (from === 28) return d; // version 29 added waterproofing laid strip by strip
  if (from === 27) return d; // version 28 added board laid sheet by sheet
  if (from === 26) return d; // version 27 added choices
  if (from === 25) return d; // version 26 added real fixtures, and what they need
  if (from === 24) return d; // version 25 added the build-up behind the tile
  if (from === 23) return d; // version 24 added labor, options, tax and terms to the offer
  if (from === 22) return d; // version 23 added parts bought by the piece, and item numbers
  if (from === 21) return d; // version 22 added a surer way to lay the ground of an inlay
  if (from === 20) return d; // version 21 added a way to place the seams of an inlay
  if (from === 19) return d;
  if (from >= 10) d.layers = add(d.layers, l => l.type === 'mosaic' ? { shades: [] } : {}); // version 19, with walls found out of plumb, and more kinds of things
  if (from === 18) return d;
  if (from === 17) return d; // version 18 added shapes of tile, in the materials
  if (from === 16) return d; // version 17 added round holes and more kinds of things
  if (from === 15) return d; // version 16 added the things in the room
  d.layers = add(d.layers, l => l.type === 'field' ? { mix: null, soldAs: null, swaps: [] } : {}); // version 15
  if (from === 14) return d;
  d.rules = { ...d.rules, ...FLAT_RULES }; d.site = { ...d.site, level: [], photos: [] };
  d.layers = add(d.layers, l => l.type === 'field' ? { trim: null } : {});
  if (from >= 11) return d; // version 12 added the stone on hand
  d.rules = { ...d.rules, ...LEVEL_RULES };
  if (from >= 9) return d; // version 10 added a kind of layer
  return { ...d, layers: add(d.layers, l => l.type === 'border' ? { strip: null } : {}) };
}
function upgradeTo8(data: any, from: number): any {
  if (from === 7) return { ...data, ...newRecords(), surfaces: add(data.surfaces, s => ({ edges: add(s.edges, () => ({ laps: null })) })) };
  let d = { ...data, ...newRecords(), rules: { ...data.rules, ...SETTING_RULES },
    surfaces: add(data.surfaces, () => ({ substrate: '', waterproofing: null, edges: [], movementJoints: [] })), layers: add(data.layers, () => ({ mortar: null, bed: BED })) };
  if (from === 6) return d;
  d.rules = { ...d.rules, ...CUT_RULES };
  if (from === 4 || from === 5) return d; // new kinds of layer
  if (from === 1) d = { ...d, surfaces: add(d.surfaces, () => ({ color: BARE })), layers: add(d.layers, () => ({ groutRecess: GROUT_RECESS })), views: [], lighting: newLighting() };
  if (from !== 3) d = { ...d, currency: '$', surfaces: add(d.surfaces, () => ({ wet: false, outdoors: false })) };
  return { ...d, rules: { ...d.rules, minFall: MIN_FALL } };
}

export function unique(items: { id: string }[], what: string) {
  const seen = new Set<string>();
  for (const { id } of items) {
    if (seen.has(id)) throw new FormatError(`${what}: "${id}" is used twice`);
    seen.add(id);
  }
  return seen;
}

export function checkSizes(materials: Material[]) {
  for (const m of materials) {
    if (m.shape !== 'none') m.size.forEach((n, i) => positive(n, `materials.${m.id}.size[${i}]`));
    if (m.sheet && !(Number.isInteger(m.sheet.across) && Number.isInteger(m.sheet.up) && m.sheet.across * m.sheet.up > 1)) throw new FormatError(`materials.${m.id}.sheet: must hold a whole number of tiles, more than one`);
    if (m.shape === 'picket' ? !(m.point > 0 && m.point < m.size[1] / 2) : m.point !== 0) throw new FormatError(`materials.${m.id}.point: ${m.shape === 'picket' ? 'the two points must be shorter than the tile together' : 'only a picket has points'}`);
    if (oneSize(m.shape) && m.size[0] !== m.size[1]) throw new FormatError(`materials.${m.id}.size: a ${SHAPE_WORDS[m.shape as Shape]} has one size`);
    if (m.sheet && !isTile(m)) throw new FormatError(`materials.${m.id}.sheet: only tile comes on sheets`);
    if (m.sheet && m.shape !== 'rectangle' && m.shape !== 'hexagon') throw new FormatError(`materials.${m.id}.sheet: a ${SHAPE_WORDS[m.shape as Shape]} on sheets is entered as a set`);
    if (m.clay && m.type !== 'tile') throw new FormatError(`materials.${m.id}.clay: only tile is made of clay`);
    for (const k of ['along', 'across'] as const) if (m.clay?.[k] && (m.clay[k] > m.clay.mark || m.clay[k] < m.clay.mark / 2)) throw new FormatError(`materials.${m.id}.clay.${k}: clay shrinks, but not to less than half`);
  }
}

/** Checks a job read from disk or about to be written. Throws a FormatError that names the field. */
export function checkJob(data: unknown): Job {
  const version = (data as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (typeof version === 'number' && version > SCHEMA_VERSION) throw new FormatError('This job was saved by a newer version of the app.');
  const job = jobShape(upgrade(data), '');
  const surfaces = unique(job.surfaces, 'surfaces');
  const materials = unique(job.materials, 'materials');
  unique(job.layers, 'layers');
  unique(job.views, 'views');
  unique(job.lighting.lamps, 'lamps');
  unique(job.things, 'things');
  const typed = (id: string | null, type: Material['type'], where: string) => {
    const m = job.materials.find(x => x.id === id);
    if (id !== null && !m) throw new FormatError(`${where}: there is no material "${id}"`);
    if (m && m.type !== type) throw new FormatError(`${where}: "${m.name}" is not a ${type}`);
  };
  for (const s of job.surfaces) {
    unique(s.openings, `openings of ${s.id}`); unique(s.movementJoints, `movement joints of ${s.id}`);
    typed(s.waterproofing, 'waterproofing', `surfaces.${s.id}`);
    for (const j of s.movementJoints) { typed(j.sealant, 'sealant', `surfaces.${s.id}.movementJoints.${j.id}`); if (j.profile) typed(j.profile, 'strip', `surfaces.${s.id}.movementJoints.${j.id}`); }
    unique(s.edges.map(e => ({ id: `${e.opening ?? ''}/${e.side}` })), `edges of ${s.id}`);
    unique(s.edges.flatMap(e => e.doors ?? []), `doors of ${s.id}`);
    for (const e of s.edges) {
      const where = `surfaces.${s.id}.edges`, ring = e.opening === null ? s.outline : s.openings.find(o => o.id === e.opening)?.outline;
      if (!ring || !Number.isInteger(e.side) || e.side >= ring.length) throw new FormatError(`${where}: there is no side ${e.side}${e.opening === null ? '' : ` of "${e.opening}"`}`);
      typed(e.sealant, 'sealant', where);
      for (const id of e.strips) typed(id, 'strip', where);
      if (e.doors?.length && (e.opening !== null || s.type !== 'floor')) throw new FormatError(`${where}: a doorway belongs to an outer side of a floor`);
      for (const d of e.doors ?? []) typed(d.profile, 'strip', `${where}.doors.${d.id}`);
      if (new Set(e.strips).size !== e.strips.length) throw new FormatError(`${where}: a strip is there twice`);
    }
  }
  for (const l of job.layers) {
    if (!surfaces.has(l.surface)) throw new FormatError(`layers.${l.id}: there is no surface "${l.surface}"`);
    for (const m of [...cutFrom(l), l.grout]) if (!materials.has(m)) throw new FormatError(`layers.${l.id}: there is no material "${m}"`);
    typed(l.mortar, 'mortar', `layers.${l.id}`);
    if (l.type === 'field' && l.trim) typed(l.trim.strip, 'strip', `layers.${l.id}.trim`);
    const find = (id: string) => job.materials.find(m => m.id === id)!, grout = find(l.grout);
    for (const m of cutFrom(l).map(find)) if (!isTile(m)) throw new FormatError(`layers.${l.id}: "${m.name}" is ${m.type === 'waterproofing' ? m.type : `a ${m.type}`}, not a tile`);
    if (grout.type !== 'grout') throw new FormatError(`layers.${l.id}: "${grout.name}" is not a grout`);
    if (l.type !== 'field') {
      for (const m of cutFrom(l).map(find)) if (m.shape !== 'rectangle') throw new FormatError(`layers.${l.id}: "${m.name}" is not a rectangular tile or slab, so ${l.type === 'inlay' ? 'inlay' : `a ${l.type}`} cannot be cut from it`);
      const art = l.type === 'mosaic' ? l : inlayOf(l), codes = isDrawing(l) ? stoneCodes(l.design) : l.type === 'border' && l.fill.type === 'inlay' ? [...borderStones(l.fill.design).keys()] : [];
      if (l.type === 'mosaic' && l.minChip > l.chip) throw new FormatError(`layers.${l.id}.minChip: must not be more than the chip`);
      if (l.type === 'mosaic') {
        unique(l.shades.map(s => ({ id: s.code })), `layers.${l.id}.shades`);
        for (const s of l.shades) {
          if (!l.stones.some(x => x.code === s.code)) throw new FormatError(`layers.${l.id}.shades: there is no stone "${s.code}" in the drawing`);
          if (s.steps.reduce((n, x) => n + x.percent, 0) > 100.001) throw new FormatError(`layers.${l.id}.shades: "${s.code}" has more than 100 percent together`);
        }
      }
      if (l.type === 'mosaic' && l.rows !== null && !Number.isInteger(l.rows)) throw new FormatError(`layers.${l.id}.rows: must be a whole number`);
      if (l.type === 'border' && l.strip?.span && l.strip.span[1] - l.strip.span[0] < 5) throw new FormatError(`layers.${l.id}.strip.span: must be at least 5 long`);
      if (l.type === 'border' && art && l.joint > 10) throw new FormatError(`layers.${l.id}.joint: must be at most 10 for inlay`);
      for (const c of codes) if (art!.stones.filter(s => s.code === c).length !== 1) throw new FormatError(`layers.${l.id}: stone "${c}" needs one material`);
      continue;
    }
    typed(l.soldAs, 'set', `layers.${l.id}.soldAs`);
    const others = othersOf(l.pattern), count = OTHERS[l.pattern.type] ?? [0, 0];
    if (others.length < count[0] || others.length > count[1]) throw new FormatError(`layers.${l.id}.pattern.others: this pattern does not take ${others.length} other tiles`);
    const wrong = misfit(l, find);
    if (wrong) throw new FormatError(`layers.${l.id}: ${wrong}`);
    unique(l.swaps.map(s => ({ id: s.tile })), `layers.${l.id}.swaps`);
    if (l.turns) unique(l.turns.map(s => ({ id: s.tile })), `layers.${l.id}.turns`);
    if (l.pattern.type === 'random-bond' && l.pattern.least > l.pattern.most) throw new FormatError(`layers.${l.id}.pattern.least: must not be more than the most`);
    if (l.mix?.type === 'spaced' && ![l.mix.across, l.mix.up, ...l.mix.first].every(Number.isInteger)) throw new FormatError(`layers.${l.id}.mix: must count in whole tiles`);
    if (l.mix?.type === 'flowers' && !Number.isInteger(l.mix.apart)) throw new FormatError(`layers.${l.id}.mix.apart: must count in whole tiles`);
    if (l.mix?.type === 'scatter' && l.mix.shares.reduce((t, s) => t + s.percent, 0) > 100.001) throw new FormatError(`layers.${l.id}.mix.shares: are more than 100 percent together`);
  }
  checkSizes(job.materials);
  for (const m of job.materials) if (m.joints && m.joints[0] > m.joints[1]) throw new FormatError(`materials.${m.id}.joints: must run from narrow to wide`);
  unique(job.stock, 'stock');
  for (const s of job.stock) {
    const m = job.materials.find(x => x.id === s.material);
    if (!m) throw new FormatError(`stock.${s.id}: there is no material "${s.material}"`);
    if (!isTile(m) || m.shape !== 'rectangle') throw new FormatError(`stock.${s.id}: "${m.name}" is not a rectangular tile or slab`);
    if (!Number.isInteger(s.count)) throw new FormatError(`stock.${s.id}.count: must be a whole number`);
  }
  unique(job.onHand.map(x => ({ id: x.material })), 'onHand');
  for (const x of job.onHand) if (!materials.has(x.material)) throw new FormatError(`onHand: there is no material "${x.material}"`);
  unique(job.parts, 'parts');
  unique(job.tearout?.faces ?? [], 'tearout.faces'); unique(job.tearout?.things ?? [], 'tearout.things'); unique(job.scans ?? [], 'scans');
  if (job.choices || job.openChoice) {
    unique(job.choices ?? [], 'choices');
    if (!job.choices?.some(c => c.id === job.openChoice)) throw new FormatError('openChoice: must be one of the choices');
    for (const c of job.choices) { unique(c.lines, `choices.${c.id}.lines`); if ((c.design === '') !== (c.id === job.openChoice)) throw new FormatError(`choices.${c.id}.design: must be there, except for the choice that is open`); }
  }
  unique(job.gone ?? [], 'gone');
  for (const o of job.orders ?? []) if (!job.approvals.some(a => a.id === o.contract)) throw new FormatError(`orders.${o.id}: there is no approval "${o.contract}"`);
  unique(job.wishes?.picks ?? [], 'wishes.picks'); unique(job.artworks ?? [], 'artworks'); unique(job.prints ?? [], 'prints');
  for (const p of job.prints ?? []) if (!job.artworks?.some(a => a.id === p.art)) throw new FormatError(`prints.${p.id}: there is no artwork "${p.art}"`);
  unique(job.pictures, 'pictures'); unique(job.approvals, 'approvals'); unique(job.orders ?? [], 'orders'); unique(job.bills ?? [], 'bills'); unique(job.supply ?? [], 'supply'); for (const o of job.supply ?? []) unique(o.back ?? [], `supply.${o.id}.back`); unique(job.spent?.hours ?? [], 'spent.hours'); unique(job.spent?.receipts ?? [], 'spent.receipts'); unique((job.spent?.left ?? []).map(x => ({ id: x.material })), 'spent.left'); unique(job.offer.lines, 'offer.lines'); unique(job.offer.labor, 'offer.labor');
  for (const l of job.offer.labor) if (!(WORK_UNITS[l.of] as readonly string[]).includes(l.per)) throw new FormatError(`offer.labor.${l.id}.per: ${l.of} is counted by ${WORK_UNITS[l.of].join(' or ')}, not by ${l.per}`);
  for (const k of ['work', 'lots', 'punch', 'level', 'photos'] as const) unique(job.site[k], `site.${k}`);
  unique(job.site.sizes.map(x => ({ id: `${x.surface}/${x.check}` })), 'site.sizes');
  unique(job.site.tests ?? [], 'site.tests'); unique(job.site.spare ?? [], 'site.spare');
  for (const x of [...job.site.sizes, ...job.site.work, ...job.site.punch, ...job.site.level, ...job.site.photos, ...job.site.tests ?? []]) if (x.surface !== null && !surfaces.has(x.surface)) throw new FormatError(`site: there is no surface "${x.surface}"`);
  for (const x of job.site.spare ?? []) if (!materials.has(x.material)) throw new FormatError(`site.spare: there is no material "${x.material}"`);
  for (const x of job.site.lots) if (!materials.has(x.material)) throw new FormatError(`site.lots: there is no material "${x.material}"`);
  return job;
}

/** The site record when these surfaces are gone. What was measured on them goes too; work, open points and photos are kept, for the whole job. */
export const siteWithout = (site: Site, gone: Surface[]): Site => {
  const was = (id: string | null) => gone.find(s => s.id === id), loose = <T extends { surface: string | null }>(items: T[], key: 'note' | 'text'): T[] => items.map(x => was(x.surface) ? { ...x, surface: null, [key]: [(x as any)[key], `(was: ${was(x.surface)!.name})`].filter(Boolean).join(' ') } : x);
  return { ...site, sizes: site.sizes.filter(x => !was(x.surface)), level: site.level.filter(x => !was(x.surface)), work: loose(site.work, 'note'), punch: loose(site.punch, 'text'), photos: loose(site.photos, 'note'), ...site.tests ? { tests: loose(site.tests, 'note') } : {} };
};
/** The recipes of compose without surfaces that are gone, or null where every one of them is still there. A recipe that has no wall left goes. */
export function recipesLeft(job: Pick<Job, 'surfaces' | 'composed'>): { composed: Recipe[]; gone: string[] } | null {
  const here = new Set(job.surfaces.map(s => s.id)), all = job.composed ?? [], gone = [...new Set(all.flatMap(r => [...r.surfaces, ...r.along ?? []]))].filter(id => !here.has(id)); if (!gone.length) return null;
  return { gone, composed: all.flatMap(({ along, ...r }): Recipe[] => { const surfaces = r.surfaces.filter(id => here.has(id)), rest = along?.filter(id => here.has(id)); return surfaces.length ? [{ ...r, surfaces, ...rest?.length ? { along: rest } : {} }] : []; }) };
}
/** The job with only what is left of its recipes. */
export const withRecipesLeft = (job: Job): Job => { const left = recipesLeft(job); if (!left) return job; const { composed: _, ...rest } = job; return left.composed.length ? { ...job, composed: left.composed } : rest; };
/** Takes a surface out with everything laid on it. */
export const withoutSurface = (job: Job, id: string): Partial<Job> => {
  const s = job.surfaces.find(x => x.id === id)!, surfaces = job.surfaces.filter(x => x !== s), left = recipesLeft({ surfaces, composed: job.composed });
  return { surfaces, layers: job.layers.filter(l => l.surface !== id), site: siteWithout(job.site, [s]), ...left ? { composed: left.composed.length ? left.composed : undefined } : {} };
};
/** Takes a material out that nothing is made of, with the lot numbers entered for it. */
export const withoutMaterial = (job: Job, id: string): Partial<Job> => ({ materials: job.materials.filter(m => m.id !== id), onHand: job.onHand.filter(x => x.material !== id), site: { ...job.site, lots: job.site.lots.filter(l => l.material !== id), ...job.site.spare ? { spare: job.site.spare.filter(l => l.material !== id) } : {} } });

/** The exact text written to disk. Field order comes from the shape above, so equal jobs give equal files. */
/** Every number on a line of its own. Versions of a job are named by this text (stamp.ts), so it must stay as it is. */
export const spelledOut = (job: Job): string => JSON.stringify(checkJob(job), null, 2) + '\n';
/** Points on one line each: a wall of stone has tens of thousands, and its file is then a quarter as long. A line break inside a text is written as \n, so only points are touched. */
export const writeJob = (job: Job): string => spelledOut(job).replace(/\[\n\s+(-?[\d.e+-]+),\n\s+(-?[\d.e+-]+)\n\s+\]/g, '[$1, $2]');
export const readJob = (text: string): Job => {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new FormatError('This file is not a job: it is not valid JSON.'); }
  return checkJob(data);
};

/** "Smith Kitchen" becomes smith-kitchen, with a number added when that is taken. */
export function newId(name: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'item';
  let result = base;
  for (let n = 2; used.has(result); n++) result = `${base}-${n}`;
  return result;
}
