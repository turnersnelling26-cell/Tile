// What an LLM can do with the app, one tool each. mcp.ts offers them through MCP; this file knows nothing of that, so tests can call them directly.
//
// Every change goes the same way: read the job as it is now, change it, check it, write it back. The open app shows it at once, and either side can undo it.
import { bothWays } from '../src/core/bothWays.ts';
import { canPrint, cutAgain, printAgain, printedOn, printInstead, printNew, type PrintAsk as StoneAsk } from '../src/core/printed.ts';
import { photo } from '../src/view/camera.ts';
import { moodLight, moodsFor, unlit, type Mood } from '../src/view/moods.ts';
import { lookOf } from '../src/view/shell.ts';
import { standAtWall } from '../src/view/stage.ts';
import { roomsOf, STANDARD, standardJob, standardLook } from '../src/view/standard.ts';
import { existsSync, openAsBlob, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { takeSynonyms } from './hints.ts';
import { ALL_LEARNING, mayTell, OWNER_TASTE, readLearning, tastesOf, tasteWords, type Taste } from '../src/core/taste.ts';
import { askFirst } from '../src/core/said.ts';
import { addChoice, changeChoice, designs, letters, openChoice, openName, removeChoice, settleOn, takeSizes } from '../src/core/choices.ts';
import { recordSave } from '../src/core/approve.ts';
import { describeChanges } from '../src/core/changes.ts';
import { misfit } from '../src/core/mix.ts';
import { startsFor } from '../src/core/outlets.ts';
import { tryAt, wallTileUnderfoot, type Start } from '../src/core/checks.ts';
import { cover } from '../src/core/lay.ts';
import { SHAPE_WORDS, shapeFor } from '../src/core/tileShape.ts';
import { withPattern } from '../src/core/companions.ts';
import { heightOn, isWall, lineUp, parted, rowsWith } from '../src/core/courses.ts';
import { benchCount, benchOf, benchWords } from '../src/install/bench.ts';
import { behindDoor, intoDoorways, joinRooms, nowhere, runThrough, settle } from '../src/core/through.ts';
import { area, signedArea, bounds, intersect, poly, rect, type Point, type Ring } from '../src/core/geometry.ts';
import { cutFrom, isShaped, isTile, newId, readJob, withoutSurface, recipesLeft, withRecipesLeft, writeJob, BEHINDS, NEXT_FLOORS, COVERS, JOISTS, WOODS, NOTCHES, SYSTEMS, WORK_UNITS, type Build, type Doorway, type Edge, type Opening, type Entry, type FieldLayer, type Job, type Labor, type Layer, type Offer, type WorkOf, type Material, type Pattern, type Surface, type Thing } from '../src/core/job.ts';
import { conflict, editMaterial, hasSource, merge, put as putIn, readMaterials, same, writeMaterials } from '../src/core/library.ts';
import { readAllRatings } from '../src/core/ratings.ts';
import { layerAreas } from '../src/core/layout.ts';
import { insideOf, moveOpening, toJoint, wayOf } from '../src/core/openings.ts';
import { blocksOf } from '../src/core/rows.ts';
import { cutsLine, edgeCuts, repeatOf, roomBox, runOn, startBeside, startFor, startForCut, toMeet, type Balance, type End } from '../src/core/place.ts';
import { closedUp, MOVEMENT_SOURCE, MOVEMENT_WORDS } from '../src/core/movement.ts';
import { besideFloors, onOneSpot } from '../src/core/inWay.ts';
import { jointed, jointLine, jointProfiles, overSlab, putJoints, type SlabJoint } from '../src/core/joints.ts';
import { bestStarts, bestWords, middleSaid, middleStarts } from '../src/core/starts.ts';
import { aroundWords, wholeAround, type Around } from '../src/core/around.ts';
import { movedAround, togetherWords } from '../src/core/aroundTile.ts';
import { repaint, stillPainted } from '../src/core/repaint.ts';
import { whyLoose } from '../src/core/sheets.ts';
import { sceneMark } from '../src/core/marks.ts';
import { clearNiche } from '../src/core/clearNiche.ts';
import { asBefore, backOnGrid, byHand, cleanInside, distances, facesOf, fillIn, fitIn, FITS, framing, narrowOn, hollowOut, moveTo, NEARBY, readInside, resize, setReady, takeReady, tileAt, toWhole, usualSize, wholeSizes, type Fit } from '../src/core/fitted.ts';
import { addBench, addReadySeat, addSeat, benchAt, benchesIn, READY_SEATS, readSeat, resizeBench, seatChoices, setSeat, resizeSeat, SEAT_KINDS, takeBench, usualBench, seatsIn, takeSeat, usualSeat, type SeatKind } from '../src/core/seats.ts';
import { addShelf, designOf, shelfChoices, shelfName, shelvesIn, takeShelf, usualUp } from '../src/core/shelves.ts';
import { holeRing } from '../src/core/round.ts';
import { CEILING_FALL } from '../src/core/ceiling.ts';
import { angledMiddle, angledStart, buildShower, newShower, type Shower, type Side as Wall } from '../src/core/shower.ts';
import { doorsOf, keepDoors, lowerBy as lowerThan, newDoorway, putDoor, setTransition, setTransitions } from '../src/core/doorways.ts';
import { buildSpace, freePlace, newShape, type Backsplash, type Shape, type Steps } from '../src/core/spaces.ts';
import { mended, mends, MENDS } from '../src/core/mend.ts';
import { curbTurned, canStand, floorsToStandOn, leadUp, placeIn, standIn, STANDS, standsOut, type MadeRoom, type Stand, type Standable } from '../src/core/stand.ts';
import { SURFACE_IDS, SURFACES } from '../src/core/finishes.ts';
import { tileBack } from '../src/core/tileBack.ts';
import { figureWords } from '../src/core/inFigure.ts';
import { PATTERN_KINDS, patterned } from '../src/core/patterned.ts';
import { averageOf, bearsMotif, MOTIFS, motifWords, type MotifKind } from '../src/core/motifs.ts';
import { faceOf, LIKENESS, lookWords, recolored, TILE_KINDS, tileLookOf, USUAL_RELIEF, type TileKind } from '../src/core/looks.ts';
import { firstLight, LOOKS, newBorder, newField, newJob, startedJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { sealAll, sealCounter } from '../src/core/edges.ts';
import { evenOut, flightLine, flightProblems, flightsOf, nosingOf, nosings, putNosing, risesOf, STAIR_SOURCE, startStairs, wholeAtNosing, type Dressed } from '../src/core/stairs.ts';
import { largestCuts } from '../src/core/largest.ts';
import { tileable, toRoom } from '../src/core/surface.ts';
import { decideCorners, edgeAt, meetings, metBy, sameSide, SIDE_NAMES, sideIs, sidesOf, sideWhere, withEdge, type Meeting, type Side, type SideName } from '../src/core/sides.ts';
import { holeFor, newThing, PRESETS, withThings, type Preset } from '../src/core/things.ts';
import { pipesToTile, pipeWords } from '../src/core/pipes.ts';
import { SQFT_MM2, formatArea, formatCut, formatLength, formatRun, formatSpan, inches, parseArea, parseLength, tidy, type Units } from '../src/core/units.ts';
import { money, patternWords, plural } from '../src/core/words.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { heightFor, refitTrim, trimAgainst } from '../src/core/trimFits.ts';
import { gridOf, LEVELERS, pourOn, prepable, prepsOf, startPrep, withoutPour, withoutPrep, withPrep, withReading, withLowSpot } from '../src/core/prep.ts';
import { coldFloor, thermostatsOf, wallAt, warmable, warmFloor } from '../src/core/heat.ts';
import { boardsOf, offered, pagesIn, papersOf, proposalHtml, wetOf } from './papers.ts';
import { versionOf } from '../src/share/stamp.ts';
import { muralList, printList, firingSaid, printReport, putPrint, patternList, putPattern, sheetsOf, UNPROVEN_PRINT, type LayAsk, type PrintAsk } from './prints.ts';
import { shopOf } from './printShop.ts';
import { METHOD_IDS } from '../src/core/decorMethods.ts';
import { kilnMissing } from '../src/core/kiln.ts';
import { estimateFirings, jobFirings, kilnLine, kilnPrints, newMyKiln, readMyKiln, withKiln, writeMyKiln, type MyKiln } from '../src/core/myKiln.ts';
import { estimateMaking, withWork, type Work } from '../src/core/making.ts';
import { stamped } from '../src/share/stamp.ts';
import { kilnHtml } from '../src/install/kilnPage.ts';
import { firedJob, firedWords } from '../src/core/fired.ts';
import { accessAbout, accessChanges, accessSaid, accessShape, accessTitle, withAccess } from './accessTools.ts';
import { beginSession, begunText, isPicked, picksIn, SESSION_SAYS, sessionShape, sessionText, withWishes } from './sessionTool.ts';
import { wishLine } from '../src/core/picks.ts';
import { SPOTS } from '../src/core/saidSizes.ts';
import { readParts } from '../src/core/saidParts.ts';
import { setKitchen } from '../src/core/saidSpace.ts';
import { MATCH_SAYS, MatchError, matchShape, matchText } from './matchTool.ts';
import { CARRY_SAYS, carryShape, showCarried, takeCarried, together } from './carryTool.ts';
import { levelPattern, repeatsOf } from '../src/core/repeats.ts';
import { othersAnswer, takeAny } from './otherTool.ts';
import { roundAnswer, ROUND_SAYS, roundShape } from './roundTool.ts';
import { reachWords, seatReach } from '../src/core/seatReach.ts';
import { byColor, howNear, wantedColor } from '../src/core/nearColor.ts';
import { asWritten, fold, tonesText } from './tones.ts';
import { CarryError } from '../src/core/roomIdea.ts';
import { calendar, CALENDAR_SAYS, calendarShape } from './calendarTool.ts';
import { PICTURE_STONE_LENGTHS, PICTURE_STONE_SAYS, pictureStoneReport, pictureStoneShape, pixelsOf, putPicture, type PictureStoneAsk } from './pictureStoneTool.ts';
import { roughPrice, ROUGH_SAYS, roughShape } from './roughTool.ts';
import { keepTest, kilnTestShape, testList, testsSaid } from './kilnTools.ts';
import { type FileIn } from './store.ts';
import { hide, readHidden, ROOMS, sampleKey, tileWords, writeHidden } from '../src/core/gallery.ts';
import { readFavorites, starred as star, writeFavorites } from '../src/core/favorites.ts';
import { artList, artReport, designNames, library as artLibrary, putArt, STONES, type ArtAsk } from './art.ts';
import { standWords } from '../src/core/answers.ts';
import { panelPlans, PANEL_RULES, PANEL_SOURCES, SEAM_WAYS, VEIN_WAYS, isPanel, panelsAgain, withPanels, type SeamWay, type VeinWay } from '../src/core/panels.ts';
import { onePanelHigh } from '../src/view/panelTop.ts';
import { panelSaid } from '../src/core/panelWords.ts';
import { sameWord } from './issues.ts';
import { pictured } from './shown.ts';
import { approvalNow, bookNeeds, COPIES, papersSaid } from '../src/core/issue.ts';
import { papersOf as papersAt } from './issues.ts';
import { buildWalk, doubt, neededOf, planWalk, refuse, WALKS, type Answers, type Step, type Walk } from '../src/install/walk.ts';
import { hasBefore, withFrames } from '../src/core/before.ts';
import { scanRecord, SIZES, tapeFirst } from '../src/core/taped.ts';
import { barAtSeat, barProblems, grabBars, noteBlocking } from '../src/core/blocking.ts';
import { changeFace, faceFrom, leaveFace, namedCloser, startTearout, STOOD, tearoutAsks, withStood } from '../src/core/tearout.ts';
import { boardPlans, tape, toBoard } from '../src/install/tape.ts';
import { resizeSpace, spaceAt, spacesIn, type SpaceSize } from '../src/install/resize.ts';
import { bases, stepOver } from '../src/core/base.ts';
import { isCap } from '../src/core/caps.ts';
import { tryLayout } from '../src/core/findings.ts';
import { drainNotes, floorBeds, floorDrains } from '../src/core/floorDrain.ts';
import { levelProblems } from '../src/core/level.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { floorDrainFacts } from '../src/install/floorDrainSheet.ts';
import { baseCorners, baseMaterial, BASE_CORNER, baseRuns, cornerFor, isBaseItem, isFoot, layBase, settleBases, topCut, withCorner, withoutBase } from '../src/core/wallBase.ts';
import { curblessWords } from '../src/core/curbless.ts';
import { curbFit, curbWords, drawCurb } from '../src/install/curb.ts';
import { overRim, toRim } from '../src/install/torim.ts';
import { boxSize, buildScan, MARKS, onWall, readScan, SCAN_KINDS, scaleOf, scanHints, scanNote, roundScan, startScanPlan, wallWidth, type BoxSize, type Mark, type MarkType, type ScanKind, type ScanPlan, type ScanWall } from '../src/core/scanned.ts';
import { Refused, type Client } from './client.ts';
import { compared as sideBySide, type Try } from './compare.ts';
import type { Eyes } from './eyes.ts';
import { isCurrent } from '../src/share/presentation.ts';
import { FILMS, MESHES } from './scans.ts';
import { catalog, withoutLists } from './catalog.ts';
import { LISTS as LIST_TYPES, Unreadable } from './readers/table.ts';
import { planPicture, PLANS, readPlan } from './readers/plan.ts';
import { DOOR_HEIGHT, newPlanRoom, offPrinted, ontoLines, planSurfaces, printedScales, PRINTED_WITHIN, roomArea, roomLabels, roomOnSheet, roomSize, scaleBetween, snapPlan, tidyOutline, type PlanRoom } from '../src/core/plan.ts';
import { BODIES, FIELD_NAMES, FIELDS, freeId, guessLayout, guessUsual, keep, oldList, PER_NAMES, PERS, putList, readBrands, readList, writeBrands, type Field, type Row as ListRow, type Table } from '../src/core/brand.ts';
import { newsOf } from '../src/core/news.ts';
import { BESIDE_TILE, besideTile, findGrouts, isGray, refusesGray, truest, saysColor, tintedLike, groutMake, isGroutLine, groutLineFor, matchingSealants, manyGrouts, sealantsOff, sealantToMatch } from '../src/core/grouts.ts';
import { cutWords, FEELS, fewWords, ideaLines, nearTo, PLACES, placesOf, suggest, MADE_OF, nearPicture, takeIdea, tileCost, TONES, withTile, type Feel, type Idea, type Like, type MadeOf, type Place, type Tone } from '../src/core/suggest.ts';
import { comesAlong, isStandIn, layingOf, mateOf, whyNotLaid } from '../src/core/sheeted.ts';
import { steamLine, withSteam } from '../src/core/steam.ts';
import { compose, ComposeError, driftedFrom, middle, middleWords, numbersKept, recipeFor, recompose, stepsWords, WAYS, type Again, type Composition } from '../src/core/compose.ts';
import { drift, driftFor, type Drift } from '../src/core/drift.ts';
import { narrowLine, tidied, tidyWords } from '../src/core/driftTidy.ts';
import { coverageChoices, enoughFor, findProducts, itemName, KIND_NAMES, listPrices, materialType, nearest, SHELVES, sourcesOf, takePrices, useProduct, type Found, type Priced } from '../src/core/products.ts';
import { lengthMm } from '../src/core/catalog.ts';
import type { Item, Kind, Product } from '../src/core/catalog.ts';
import { LIGHT_FIELDS, readLighting } from '../src/core/lightingFields.ts';
import { sameSpot, sameSpotWords } from '../src/core/sameSpot.ts';
import { bareUnder } from '../src/core/underHood.ts';
import { floorWays } from '../src/core/wayIn.ts';
import { layersNamedNow, staleName } from '../src/core/staleName.ts';
import { alikeLayers, colorGap, groutFor, groutLook, GROUT_LOOKS, joining, namedNow, wear, type GroutLook, type Worn, shortName, usualPattern } from '../src/core/wear.ts';
import { asReady, flangeSize, READY_NICHES, readyChoices, readyIn, type ReadyChoice } from '../src/core/niches.ts';
import { lateNow } from '../src/install/late.ts';
import { page as onePage, sheets as laidOut } from '../src/install/package.ts';
import { handWords, howCounted, inOrder, mapHtml, rowHeights, rowName, rowText, tileMaps } from '../src/install/tileMap.ts';
import { glassOpenings, madeGlass, madePanes, withGlass } from '../src/core/glassOrder.ts';
import { assemble, behindWords, BOARDS, fitDrain, groutLines, startBuild } from '../src/core/assembly.ts';
import { chooseFixtures, FAMILIES, keyOf, offFinish, wholeSets, type Wish, SLOT_IDS, SLOTS, startWish, type Family, type SlotId } from '../src/core/fixtures.ts';
import { putSpacing, spacingLines, spacingOf, startSpacing, whyNone, withoutSpacing } from '../src/core/spacing.ts';
import { addHours, addReceipt, keepRate, keepSpeed, leftable, loggable, resultOf, setLeft, wasteToAllow, withSpent } from '../src/core/result.ts';
import { recipeShown, xMoved, xRuns, approvalSaid, resulted, billed, closed, warrantied, ordered, renovated, spacedOut, boarded, builtUp, buying, checked, compared, fitted, glassed, laidLine, laidLines, makingSaid, raisedLaid, jointsLaid, stepsLaid, materialLine, partLine, planned, priced, summary, waterproofed, footed, warmed } from './say.ts';
import { ALL_PARTS, applyWay, keepWay, learnWay, readWays, WAY_KINDS, wayFor, wayLines, writeWays, type Way, type WayKind, type WayPart } from '../src/core/ways.ts';
import { newPlan, paceOf, speedFrom, TASK_WORDS, TASKS, tasksOf, WET_BAND, withTime } from '../src/core/days.ts';
import { agreedOf, withoutOrder, withOrder, writeOrder } from '../src/core/orders.ts';
import { billsCsv } from '../src/core/billsList.ts';
import { allReceipts, allMoney, allResults } from './results.ts';
import { checkIn, missingOf, needsOf, once, piecesWorth, SHELVES as SUPPLY_SHELVES, stateOf, withCredit, withNewPieces, withoutBack, withoutSupply, withSupply, writeBack, writeSupply, type Shelf } from '../src/core/supply.ts';
import { supplied } from './supplied.ts';
import { BILL_KINDS, withBill, withoutBill, writeBill, type BillKind } from '../src/core/bills.ts';
import { dayOf } from '../src/ui/today.ts';
import { careLines, closingOf, withLot } from '../src/core/closing.ts';
import { usedIn, warranties } from '../src/core/warranty.ts';
import { learn, noUsual, PER_WORDS, readUsual, startOffer, usualUnit, WORK_WORDS, writeUsual, type Usual } from '../src/core/price.ts';

export type Reply = { text: string; jpeg?: Buffer };
/** Something the caller can put right, said so that it knows how. */
export class ToolError extends Error {}
export type Tool = { name: string; title: string; about: string; input: z.ZodObject; reads?: boolean; run: (args: any) => Promise<Reply> };

/** The guide for the AI that designs, as it stands in docs. */
const GUIDE = fileURLToPath(new URL('../../docs/DESIGNING.md', import.meta.url));
const SAMPLES = fileURLToPath(new URL('../samples/', import.meta.url)), sampleNames = () => readdirSync(SAMPLES).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));

// ---- Lengths ----
const length = z.union([z.string(), z.number()]).describe('Such as "60 in", "5\' 3 1/2\\"" or "1524 mm"');
function mm(v: string | number, units: Units, what: string): number {
  const n = typeof v === 'number' ? tidy(units === 'in' ? inches(v) : v) : parseLength(v, units);
  if (n === null || !Number.isFinite(n)) throw new ToolError(`${what}: “${v}” is not a length. Write it like 5' 3 1/2", 60 in or 1524 mm.`);
  return n;
}
/** Turns every length in a set of sizes into millimetres. What is no length keeps its value. */
const NOT_LENGTHS = new Set(['next', 'fall', 'towards', 'inches_per_foot', 'count', 'turnDeg', 'kind', 'type', 'wall', 'corner', 'along', 'product', 'item']);
function sized(v: unknown, units: Units, path: string): unknown {
  const key = path.slice(path.lastIndexOf('.') + 1);
  if (NOT_LENGTHS.has(key)) return v;
  return typeof v === 'number' || typeof v === 'string' ? mm(v, units, path) : Array.isArray(v) ? v.map((x, i) => sized(x, units, `${path}[${i}]`))
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, sized(x, units, path ? `${path}.${k}` : k)])) : v;
}

// ---- Spaces ----
const wall = z.enum(['back', 'left', 'right']), anyWall = z.enum(['back', 'left', 'right', 'front']), recess = { across: length.describe('From the left end of that wall, seen from in front of it'), up: length, width: length, height: length, depth: length };
const LIKED = z.strictObject({ color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Give the color as six hex digits, such as "#8f9f8a"').describe('Such as "#8f9f8a"'), made: z.enum(Object.keys(MADE_OF) as [MadeOf, ...MadeOf[]]).optional().describe('What it looks to be made of. stone: limestone, travertine, slate and the like. Left out: any look') });
const newNiche = z.strictObject({ wall, ...recess, width: length.optional(), height: length.optional(), depth: length.optional().describe('3 1/2 in when left out'), ready: z.strictObject({ product: z.string(), item: z.string() }).optional().describe('A ready-made niche from the catalog in place of one built on site, as put_in_wall takes it; it brings its own width, height and depth, so leave those away. Not for one that is there already') });
const nextFloor = z.enum(NEXT_FLOORS).describe('The floor past the door. tile: the same tile runs on. other tile: a tiled room that is already there; give “lower” as for wood. outside: out of the house; no strip for indoors is picked, and the sill or threshold of that door is reported as open until it is settled (then transition “none”, or “strip” for a threshold of the job). Ask; “unknown” when the user does not know yet, and it is then reported as open'), lowerBy = length.describe('How far the finished top of that floor lies below the face of the new tile; a minus sign when it is higher. Not for outside'), openWay = z.boolean().describe('true: an opening without a door in it, drawn open in 3D; false: it has a door. Left out: an opening wider than 42 in has none');
const hole = z.strictObject({ type: z.enum(['window', 'door', 'outlet']), wall: anyWall.default('back'), across: recess.across, up: length.default(0).describe('From the floor, or from the counter for a backsplash'), next: nextFloor.optional(), lower: lowerBy.optional(), open: openWay.optional(), width: length, height: length.optional().describe('A door gets 80 in when left out. Of an outlet: the box in the wall (2 1/4 x 3 3/4 in for one device), not its cover plate'), depth: length.default(0).describe('How far tile goes on into it; 0 for not at all') });
const place = z.strictObject({ x: length.default(0), y: length.default(0), z: length.default(0), turnDeg: z.number().default(0).describe('Degrees, counterclockwise seen from above') }).optional().describe('Where its back left corner stands in the room or house: x right, y away, z up; z is that of the lowest edge of a floor that falls. The floor of a room so reaches from there towards you, to y minus its depth. Left out: clear of what is there. For a room behind a doorway of a floor that is there, “behind” is easier.');
const sides4 = z.strictObject({ back: z.boolean(), left: z.boolean(), right: z.boolean(), front: z.boolean() }).partial().optional();
const overheadTile = z.strictObject({ towards: anyWall.nullable().default(null).describe('The side it falls to; null for a level one'), inches_per_foot: z.number().positive().max(12).optional().describe('How much it falls, in inches in each foot; 2 when left out') }).nullable().optional().describe('Tiles the ceiling too. “height” is then that of its low side, and the walls are cut to it. {} is a level one. For a steam shower Schluter asks for at least 2 in per foot, so that drops do not fall on people: ask which side it may fall to. Say how its joists run with cut_boards');
const SPACES = [
  z.strictObject({ kind: z.literal('shower'), width: length.describe('Inside, along the back wall'), depth: length.describe('Inside, from the entrance to the back wall'), height: length.optional().describe('Top of the wall tile above the entrance edge of the pan'),
    walls: z.strictObject({ back: z.boolean(), left: z.boolean(), right: z.boolean() }).partial().optional().describe('All three when left out'),
    neo_angle: z.strictObject({ corner: z.enum(['left', 'right']).default('left').describe('The corner of the room it stands in, seen from the entrance: back wall and left wall, or back wall and right wall'), side: length.optional().describe('Length of the floor along the open side, from the back wall to where the slant starts'), front: length.optional().describe('Length of the floor along the front, from the side wall to where the slant starts') }).optional().describe('A neo-angle shower: five sides, in a corner, with the entrance slanted across. width and depth are then those of its two walls, inside the curb (36 to 42 in each are usual). side and front are 5/12 of them when left out. Its curb has three runs and its glass is made to measure (shower_glass). Leave “walls” and “bench” away; a corner seat comes with seat_or_shelf'),
    fall: z.number().min(0.1).max(20).optional().describe('Slope of the pan in percent; 2 when left out'),
    drain: z.discriminatedUnion('type', [z.strictObject({ type: z.literal('linear'), along: anyWall.default('back'), length: length.optional(), width: length.optional() }), z.strictObject({ type: z.literal('point'), fromLeft: length.optional(), fromBack: length.optional(), size: length.optional() })]).optional().describe('A linear drain gives one slope (the usual start here, but a point drain in a neo-angle shower); a point drain (in the middle when left out) gives four, and five in a neo-angle shower, where it lies as far from the entrance as from the walls when left out'),
    curb: z.strictObject({ height: length, width: length, round: z.boolean().optional().describe('Runs along a side without a wall too, as in a corner shower with glass on two sides, also with a bench unless it stands along that side. Done by itself where there is room; false for the entrance alone') }).nullable().optional().describe('null for a curbless entrance'), ceiling: overheadTile, bench: z.strictObject({ along: wall, depth: length, height: length }).nullable().optional().describe('Along a whole wall: how far it stands out, and its front edge over the floor; none when left out'), niches: z.array(newNiche).optional() }),
  z.strictObject({ kind: z.literal('tub'), width: length.optional(), depth: length.optional(), rim: length.optional().describe('Height of the tub'), height: length.optional().describe('Top of the tile, from the floor'), walls: z.strictObject({ back: z.boolean(), left: z.boolean(), right: z.boolean() }).partial().optional(), past: length.optional().describe('How far the side walls are tiled past the tub, down to the floor'), apron: z.boolean().optional().describe('true: the front of the tub is tiled too'), ceiling: overheadTile, niches: z.array(newNiche).optional() }),
  z.strictObject({ kind: z.literal('backsplash'), width: length.optional().describe('Along the counter, from end to end; 96 in when left out'), height: length.optional().describe('Of the tile, from the counter up and not from the floor; 18 in when left out'), counter: length.optional().describe('Height of the counter over the floor, where the tile starts; 36 in when left out. Not its depth'), left: length.optional().describe('Length of tile on the wall at the left end; 0 for none'), right: length.optional().describe('The same at the right end'),
    range: z.strictObject({ across: length.describe('Its left side, from the left end of the back wall'), width: length.describe('Of the higher tile, as wide as the range or hood'), top: length.describe('Where the tile ends there, from the counter up: usually at the hood, 30 in'), below: length.default(0).describe('How far the tile goes down behind the range, from the counter; 0 when left out') }).nullable().optional().describe('A part of the back wall that goes higher, behind the range. "kitchen": true draws range and hood there too'),
    kitchen: z.union([z.boolean(), z.strictObject({ hood: z.boolean().optional().describe('Over the range; drawn when left out'), wall_cabinets: z.boolean().optional().describe('On top of the tile, up to 24 in of it; drawn when left out'), base_cabinets: z.boolean().optional().describe('With the counter on them') })]).optional().describe('What is drawn round the tile, for the pictures only. true: range and hood where “range” is, base cabinets, counter and wall cabinets beside them. {"wall_cabinets": false}: all but those. Left out: nothing; but with “in” and a “range” all of it. Another color or size: edit_job, things/<id>'),
    top: length.nullable().optional().describe('Only when the counter itself is tiled: its depth from front to back, about 25 in. Leave it out for a stone or laminate counter; it is not the top of the wall tile, which is “height”'), holes: z.array(hole).optional().describe('Outlets and windows, “up” from the counter') }),
  z.strictObject({ kind: z.literal('room'), width: length.optional(), depth: length.optional(), walls: sides4.describe('Walls to tile; none when left out'), height: length.optional().describe('Of the wall tile'), notch: z.strictObject({ corner: z.enum(['back-left', 'back-right', 'front-left', 'front-right']), width: length, depth: length }).nullable().optional().describe('A corner that is not part of the room'), outdoors: z.boolean().optional().describe('A patio, porch or walk. The house is drawn at its back side'), fall: z.number().min(0).max(20).optional().describe('Percent the floor drops from the back, where the house is, to the front, so that water runs off. 2 is about 1/4 in per foot, a usual start for a patio. Only for a floor without tiled walls'), holes: z.array(hole).optional().describe('Windows and outlets only in walls that are tiled. Give every door of the room, also in walls without tile: with “next” and “lower” it brings the right threshold or transition strip onto the buying list') }),
  z.strictObject({ kind: z.literal('fireplace'), width: length.optional(), height: length.optional(), projection: length.optional(), opening: z.strictObject({ ...recess, up: length.describe('From the top of the hearth, or from the floor without one') }).partial().optional(), hearth: z.strictObject({ width: length, depth: length, height: length.default(0) }).nullable().optional(), mantel: z.strictObject({ width: length.describe('May be more than that of the tile'), height: length, up: length.describe('Its underside, from the floor; at the top of the tile or higher it sits on top of it'), depth: length.optional().describe('How far it stands out; 8 in when left out') }).nullable().optional() }),
  z.strictObject({ kind: z.literal('steps'), width: length.optional(), count: z.number().int().min(1).max(100).optional(), rise: length.optional().describe('Height of each step'), tread: length.optional().describe('Depth of each tread, front to back'), landing: length.optional().describe('Depth of the landing on top; 0 for none'), fall: z.number().min(0).max(20).optional().describe('Percent the treads fall to the front, so that water runs off'), outdoors: z.boolean().optional(),
    rises: z.array(length).min(1).max(40).optional().describe('Each rise as measured on site, from the lowest up, in place of count and rise. Old stairs are seldom even, and one that is off is a tripping hazard: ask for them'), sides: z.strictObject({ left: z.boolean(), right: z.boolean() }).partial().optional().describe('Open ends of the steps that are tiled too, seen from the foot') }),
  z.strictObject({ kind: z.literal('block'), width: length.optional(), depth: length.optional(), height: length.optional(), up: length.optional(), faces: z.strictObject({ back: z.boolean(), left: z.boolean(), right: z.boolean(), front: z.boolean(), top: z.boolean() }).partial().optional() }).describe('A mural panel, column, island or low wall. For a plastered seat wall with a cap, tile only its top: {"front": false, "top": true}'),
] as const;

const NAMES: Record<string, string> = { shower: 'Shower', tub: 'Tub surround', backsplash: 'Backsplash', room: 'Room', fireplace: 'Fireplace', steps: 'Steps', block: 'Panel' };
function addSpace(job: Job, name: string, given: Record<string, any>, stand: Stand | null = null): { surfaces: Surface[]; things?: Thing[]; notes: string[]; taken: string[]; full: Standable } {
  const { kind, place: where, kitchen: _, ...sizes } = given, u = job.units, taken = job.surfaces.map(s => s.id), spot = where ? sized(where, u, 'place') as Shower['place'] : freePlace(job), own = sized(sizes, u, '') as Record<string, any>;
  const start: Record<string, any> = kind === 'shower' ? newShower(u, job.rules.minFall) : newShape(kind as Shape['kind'], u), full: Record<string, any> = { ...start };
  if (own.niches) own.niches = (own.niches as (Shower['niches'][number] & { depth?: number })[]).map((n, i) => {
    const r = (sizes.niches as { ready?: { product: string; item: string } }[])[i].ready;
    if (!r) { if (n.width === undefined || n.height === undefined) throw new ToolError(`niches[${i}]: give width and height, or “ready” for a ready-made one.`); return { ...n, depth: n.depth ?? usualSize('niche', u).depth }; }
    if (n.width !== undefined || n.height !== undefined || n.depth !== undefined) throw new ToolError(`niches[${i}]: a ready-made niche has its own size: leave width, height and depth away.`);
    const x = readyChoice(r, u); return asReady({ ...n, width: x.ready.size[0], height: 0, depth: 0 }, x); // “across” is its left side here, so nothing moves
  });
  for (const h of (own.holes ?? []) as Record<string, any>[]) { if (h.height === undefined) { if (h.type !== 'door') throw new ToolError(`A ${h.type} needs a height.`); h.height = DOOR_HEIGHT(u); } if (h.type !== 'door' && (h.next !== undefined || h.lower !== undefined || h.open !== undefined)) throw new ToolError('“next”, “lower” and “open” belong to a door.'); if (h.next === 'outside' && h.lower !== undefined) throw new ToolError(NO_LOWER); }
  for (const [k, v] of Object.entries(own)) full[k] = v && typeof v === 'object' && !Array.isArray(v) && start[k] && !['drain'].includes(k) ? { ...start[k], ...v } : v;
  const middled = kind === 'fireplace' && (own.opening as { across?: number } | undefined)?.across === undefined; if (middled) full.opening = { ...full.opening, across: tidy((full.width - full.opening.width) / 2) };
  if (own.ceiling) full.ceiling = { towards: own.ceiling.towards ?? null, perFoot: own.ceiling.inches_per_foot ?? CEILING_FALL };
  if (kind === 'shower') {
    const neo = own.neo_angle as { corner: 'left' | 'right'; side?: number; front?: number } | undefined; delete full.neo_angle;
    if (neo) { if (own.walls) throw new ToolError('Leave “walls” away with neo_angle: its two walls are the back wall and the one at its “corner”.'); full.walls = { back: true, left: neo.corner === 'left', right: neo.corner === 'right' }; full.angled = { side: neo.side ?? angledStart(full.depth as number, u), front: neo.front ?? angledStart(full.width as number, u) }; }
    const s = full as Shower, d = (own.drain ?? (neo ? { type: 'point' } : { type: 'linear', along: 'back' })) as { type: 'linear' | 'point'; along?: Wall; length?: number; width?: number; fromLeft?: number; fromBack?: number; size?: number }, n = (inch: number, m: number) => u === 'in' ? inches(inch) : m;
    // The drain fits the pan, which is what the bench leaves of the floor.
    const [w, h] = [s.width - (s.bench && s.bench.along !== 'back' ? s.bench.depth : 0), s.depth - (s.bench?.along === 'back' ? s.bench.depth : 0)], x0 = s.bench?.along === 'left' ? s.bench.depth : 0;
    const middle = s.angled ? angledMiddle({ ...s, angled: s.angled }) : null;
    s.drain = d.type === 'point' ? { type: 'point', fromLeft: d.fromLeft ?? (middle === null ? tidy(x0 + w / 2) : s.walls.left ? middle : tidy(s.width - middle)), fromBack: d.fromBack ?? middle ?? tidy(s.depth - h / 2), size: d.size ?? n(4, 100) }
      : { type: 'linear', along: d.along ?? 'back', length: d.length ?? (d.along === 'left' || d.along === 'right' ? h : w), width: d.width ?? n(2.5, 65) };
    if (s.curb) full.curb = s.curb = own.curb?.round === false ? { height: s.curb.height, width: s.curb.width } : curbTurned(job, stand, { ...s, curb: { height: s.curb.height, width: s.curb.width } });
    const { surfaces, problems, notes } = buildShower({ ...s, name, place: spot }, taken);
    if (problems.length) throw new ToolError(problems.join(' '));
    return { surfaces, notes, taken: assumed(kind === 'room' && !Object.values(full.walls).some(Boolean) ? { ...start, height: null } : start, own, u), full: { ...full, kind } as Standable };
  }
  const { surfaces: built, problems, notes, things } = buildSpace({ name, place: spot, shape: full as Shape }, taken), surfaces = standsOut(job, built);
  if (surfaces !== built) notes.push('It stands on a floor outdoors, so its surfaces are marked as outdoors: tile, mortar and checks go by that.');
  if (problems.length) throw new ToolError(problems.join(' '));
  if (middled) notes.push(`The firebox stands in the middle, ${formatLength(full.opening.across, u)} from the left${own.opening ? '' : `, ${formatLength(full.opening.width, u)} x ${formatLength(full.opening.height, u)}`}. “opening”: {“across”: …} puts it elsewhere.`);
  return { surfaces, things, notes, taken: assumed(kind === 'room' && !Object.values(full.walls).some(Boolean) ? { ...start, height: null } : start, own, u), full: { ...full, kind } as Standable };
}
/** Range, hood, cabinets and counter round a backsplash that was just built, drawn by the same rules as in a design session (saidSpace.ts), but where the call has its range. */
function kitchenRound(shape: Extract<Standable, { kind: 'backsplash' }>, back: Surface, job: Job, want: unknown): { things: Thing[]; notes: string[] } {
  const w = typeof want === 'object' && want ? want as { hood?: boolean; wall_cabinets?: boolean; base_cabinets?: boolean } : {}, { units } = job, r = shape.range, f = (n: number) => formatLength(n, units);
  if (!want) return { things: [], notes: want === undefined && r ? ['Only the tile is drawn, no kitchen round it. For range, hood, cabinets and counter at their places in one step: undo, then this call again with "kitchen": true in “space”.'] : [] };
  if (shape.counter <= inches(20)) return { things: [], notes: ['No kitchen is drawn round it, because its counter is lower than 20 in. Add single things with edit_job, “things”.'] };
  // A range comes in these widths; it stands in the middle of the higher tile.
  const cook = r ? [48, 36, 30, 24].map(n => inches(n)).find(n => n <= r.width + 1) ?? null : null, x0 = r && cook ? r.across + (r.width - cook) / 2 : 0, x1 = x0 + (cook ?? 0), ceiling = job.room?.ceiling ?? inches(96), notes: string[] = [];
  const said = { ...readParts('backsplash', '', '', units), windows: [], sink: null }, none = { range: null, hood: false as const, cabinets: null, uppers: w.wall_cabinets === false ? false as const : null, counter: null, metal: null };
  const drawn = (x: number, part: Partial<Backsplash>, kitchen: NonNullable<typeof said.kitchen>, only: boolean) => setKitchen({ ...said, kitchen }, { ...shape, range: null, holes: [], ...part }, units, null, only).things.map(t => ({ ...t, at: { ...t.at, x: t.at.x + x } }));
  // A chimney hood hangs on the tile where that goes on up to the ceiling.
  const top = r && shape.counter + r.top > ceiling - inches(12) ? inches(30) : r?.top ?? 0, cooking = cook ? drawn(x0, { width: cook, height: top }, { ...none, range: { at: null, width: cook }, hood: w.hood === false ? false : null }, true).map(t => t.kind === 'hood' ? { ...t, size: [t.size[0], t.size[1], tidy(Math.max(ceiling - t.at.z, inches(12)))] as Thing['size'] } : t) : [];
  const shut = [...r ? [[r.across, r.across + r.width]] : [], ...shape.holes.filter(h => h.wall === 'back' && h.type === 'window').map(h => [h.across - inches(3), h.across + h.width + inches(3)])];
  const rest = (cook ? [[0, x0], [x1, shape.width]] : [[0, shape.width]]).filter(([a, b]) => b - a > inches(3)).flatMap(([a, b]) => drawn(a, { width: b - a }, none, false)).flatMap((t): Thing[] => t.kind !== 'wall-cabinets' ? w.base_cabinets === false || t.kind === 'box' && shape.top !== null ? [] : [t]
    : shut.reduce((all, [a, b]) => all.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]]), [[t.at.x, t.at.x + t.size[0]]]).filter(([p, q]) => q - p >= inches(9)).map(([p, q]) => ({ ...t, at: { ...t.at, x: p }, size: [q - p, t.size[1], t.size[2]] })));
  if (r && !cook) notes.push(`No range or hood is drawn: the higher tile is only ${f(r.width)} wide, less than any range.`); if (w.wall_cabinets !== false && shape.height > inches(24)) notes.push(`No wall cabinets are drawn, because the tile goes ${f(shape.height)} up from the counter, more than 24 in.`);
  const turn = back.place.turnDeg * Math.PI / 180, all = [...cooking, ...rest], z0 = back.place.z - shape.counter, things = withThings(job.things, all.map(t => ({ ...t, turnDeg: back.place.turnDeg, size: t.size.map(n => tidy(n)) as Thing['size'], at: { x: tidy(back.place.x + t.at.x * Math.cos(turn) - t.at.y * Math.sin(turn)), y: tidy(back.place.y + t.at.x * Math.sin(turn) + t.at.y * Math.cos(turn)), z: tidy(z0 + t.at.z) } }))).slice(job.things.length);
  const hood = cooking.find(t => t.kind === 'hood'), hung = rest.some(t => t.kind === 'wall-cabinets');
  if (all.length) notes.push(`Drawn for the pictures, not on any list: ${[cook ? `range ${f(cook)} wide, ${f(x0)} from the left end` : '', hood ? `hood ${f(hood.at.z - shape.counter)} over the counter` : '', rest.some(t => t.kind === 'base-cabinets') ? 'base cabinets with counter' : '', hung ? 'wall cabinets over the tile' : ''].filter(Boolean).join(', ')}. Take away what is not there: edit_job with {"at": "things/<id>", "remove": true}, ids ${things.map(t => t.id).join(', ')}.`);
  return { things, notes };
}
/** A space for the job: by itself, or standing in a room that is there, which then makes way for it. */
function spaceIn(was: Job, a: Record<string, any>): { made: ReturnType<typeof addSpace>; room: MadeRoom | null } {
  const name = a.name ?? NAMES[a.space.kind as keyof typeof NAMES];
  if (a.space.kind === 'backsplash') {
    // “top” is read as the top of the tile by whoever has not seen a counter of tile.
    const size = (v: string | number | null | undefined, usual: number, key: string) => v === null || v === undefined ? usual : mm(v, was.units, key), counter = size(a.space.counter, inches(36), 'counter'), top = size(a.space.top, 0, 'top'), f = (n: number) => formatLength(n, was.units);
    if (top > Math.max(counter, inches(30)) + 1) throw new ToolError(`“top” is the depth of a counter that is tiled itself, about 25 in, and ${f(top)} is no depth of a counter. Leave it out unless the counter is tiled. How high the wall is tiled is “height”, from the counter up${top > counter + inches(4) && a.space.height === undefined ? `: for tile that ends ${f(top)} over the floor, “height” is ${f(top - counter)}` : ''}.`);
  }
  const withKitchen = (made: ReturnType<typeof addSpace>, usual?: boolean) => { const { kind } = made.full; if (kind !== 'backsplash') return made; const k = kitchenRound(made.full, made.surfaces[0], was, a.space.kitchen ?? usual); return { ...made, things: [...made.things ?? [], ...k.things], notes: [...made.notes, ...k.notes] }; };
  if (!a.in) return { made: withKitchen(addSpace(was, name, { ...a.space, place: a.place })), room: null };
  if (a.place) throw new ToolError('Give “in” or “place”, not both.');
  if (a.space.kind === 'steps') {
    const { full } = addSpace(was, name, a.space), up = leadUp(was, { floor: a.in.floor, wall: a.in.wall, across: a.in.across === undefined ? null : mm(a.in.across, was.units, 'across') }, full as unknown as Steps); if (up.place === null) throw new ToolError(up.problem);
    const made = addSpace(was, name, { ...a.space, place: { ...up.place, ...Object.fromEntries((['x', 'y', 'z'] as const).map(k => [k, `${up.place[k]} mm`])) } }); made.notes.unshift(...up.notes); return { made, room: null };
  }
  if (!canStand(a.space)) throw new ToolError(`“in” is for steps, ${STANDS.map(k => k === 'block' ? 'panel or island (block)' : k).join(', ')}.`);
  const floors = floorsToStandOn(was); if (!floors.length) throw new ToolError('The job has no level, dry floor to stand it on. Add the room first: {"kind": "room", "width": …, "depth": …}.');
  if (!floors.some(x => x.id === a.in.floor)) throw new ToolError(`There is no level, dry floor “${a.in.floor}”. ${listed(floors)}`);
  // Built once by itself for its sizes, with those that were not given, and once where it goes.
  const stand: Stand = { floor: a.in.floor, wall: a.in.wall, across: a.in.across === undefined ? null : mm(a.in.across, was.units, 'across'), ...a.in.wall_thickness === undefined ? {} : { thick: mm(a.in.wall_thickness, was.units, 'wall_thickness') } }, { full } = addSpace(was, name, a.space, stand);
  const spot = placeIn(was, stand, full); if (spot.place === null) throw new ToolError(spot.problem);
  const own = a.space.kind === 'backsplash' && (!!a.space.range || (a.space as { kitchen?: unknown }).kitchen !== undefined), plain = addSpace(was, name, { ...a.space, place: { ...spot.place, ...Object.fromEntries((['x', 'y', 'z'] as const).map(k => [k, `${spot.place[k]} mm`])) } }, stand), made = own && a.in.draw ? withKitchen(plain, true) : plain, room = standIn(was, stand, full, spot.place, made.surfaces, a.in.draw && !own, made.things);
  if (room.problems.length) throw new ToolError(room.problems.join(' '));
  return { made, room };
}
/** Sizes nobody gave, with what was taken for them. */
const assumed = (start: Record<string, any>, own: Record<string, any>, u: Units) => Object.entries(start).filter(([k, v]) => typeof v === 'number' && own[k] === undefined).map(([k, v]) => `${k} ${NOT_LENGTHS.has(k) ? v : formatLength(v, u)}`);

// ---- Sizes measured on site ----
/** The sizes as given, by the steps they answer. Answers can bring new steps, so it goes on until none is left over. */
function measured(kind: Walk['kind'], name: string, sizes: Record<string, string | number | null>, units: Units): { walk: Walk; steps: Step[]; odd: string[] } {
  const answers: Answers = {}, left = new Set(Object.keys(sizes)), odd: string[] = [];
  for (let more = true; more;) {
    more = false;
    for (const s of planWalk({ kind, name, answers }, units).steps) {
      if (!left.has(s.key)) continue;
      const v = sizes[s.key];
      if (s.type === 'choice') { if (!s.options.some(([o]) => o === v)) throw new ToolError(`${s.key}: “${v}” is none of ${s.options.map(([o]) => o).join(', ')}.`); answers[s.key] = v; }
      else if (v === null) { if (s.skip === null) throw new ToolError(`${s.key} (${s.ask}) cannot be left out: ask for it.`); answers[s.key] = null; }
      else { const n = mm(v, units, s.key), no = refuse(s, n), far = doubt(s, n, units); if (no) throw new ToolError(`${s.key}: ${no}`); if (far) odd.push(`${s.key}: ${far}`); answers[s.key] = n; }
      left.delete(s.key); more = true;
      break;
    }
  }
  const walk = { kind, name, answers }, { steps } = planWalk(walk, units);
  if (left.size) throw new ToolError(`Not asked for here: ${[...left].join(', ')}. The sizes of this space are ${steps.map(s => s.key).join(', ')}. Something in a wall is named first, such as "back.1": "niche", then "back.1.width".`);
  return { walk, steps, odd };
}

// ---- Direct edits ----
type Change = { at: string; set?: Record<string, unknown>; add?: Record<string, unknown>; remove?: boolean };
/** Text fields and names of other things: a length is never read out of these. */
const WORDS = /^(id|name|maker|client|notes?|text|source|intro|substrate|by|what|lot|color|surface|material|grout|mortar|sealant|waterproofing|strips|strip|sku|product|packFor|unit|others|corner|middle|soldAs|tile|type|kind|code|made|jpeg|currency)$/;
const A_LENGTH = /^-?\s*(\d|\.\d).*('|"|\b(in|inch|inches|ft|foot|feet|mm|cm|m))\s*$/i;
function worded(v: unknown, units: Units, key = ''): unknown {
  if (WORDS.test(key)) return v;
  if (typeof v === 'string' && A_LENGTH.test(v)) return parseLength(v, units) ?? v;
  return Array.isArray(v) ? v.map(x => worded(x, units, key)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, worded(x, units, k)])) : v;
}
/** Fields inside a group are put in one by one; a group of another type, and every list, is replaced whole. */
function put(old: unknown, now: unknown): unknown {
  const group = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!group(old) || !group(now) || 'type' in now && now.type !== old.type) return now;
  return { ...old, ...Object.fromEntries(Object.entries(now).map(([k, v]) => [k, put(old[k], v)])) };
}
/** Approvals are not here: only a person can say that somebody agreed. */
const LISTS = ['surfaces', 'materials', 'layers', 'parts', 'things', 'views', 'stock', 'pictures'];
function fresh(job: Job, list: string, own: Record<string, any>, units: Units): Record<string, unknown> {
  const need = (key: string) => { if (own[key] === undefined) throw new ToolError(`Adding to ${list}: “${key}” is missing.`); return own[key]; }, id = (name: string, taken: { id: string }[]) => own.id ?? newId(name, taken.map(x => x.id));
  const len = (v: unknown) => typeof v === 'number' ? v : mm(String(v), units, list);
  if (list === 'surfaces') { const { width, height, ...rest } = own, name = String(need('name')); if (!rest.outline && (!width || !height)) throw new ToolError('Adding a surface: give width and height, or outline as a list of [x, y] corners.'); return put(newSurface(id(name, job.surfaces), name, rest.type ?? 'wall', len(width ?? 1), len(height ?? 1)), rest) as Record<string, unknown>; }
  if (list === 'pictures') throw new ToolError('To add a picture, use the tool “look” with what: “picture” and keep: true.');
  if (list === 'materials') throw new ToolError('To add a material, use the tool set_material.');
  if (list === 'layers' && own.type === 'field') return put(newField(id(own.name ?? 'field', job.layers), own.name ?? 'Field tile', need('surface'), need('material'), need('grout')), own) as Record<string, unknown>;
  if (list === 'layers' && own.type === 'border') {
    const { material, ...rest } = own, tile = job.materials.find(m => m.id === material), under = job.layers.filter(l => l.surface === own.surface), grout = own.grout ?? (under.find(l => l.type === 'field' && !l.region) ?? under[0])?.grout ?? job.materials.find(m => m.type === 'grout')?.id;
    if (tile && grout) return put(newBorder(id(own.name ?? 'border', job.layers), own.name ?? 'Border', need('surface'), tile, job.materials, grout).layer, rest) as Record<string, unknown>;
  }
  if (list === 'parts') { const { verified: _, ...rest } = own; return { id: id(String(need('name')), job.parts), maker: '', sku: '', product: '', count: 1, unit: 'piece', note: '', price: null, source: '', ...rest, verified: false }; }
  if (list === 'views') return { id: id(String(need('name')), job.views), fovDeg: 45, ...own, from: need('from'), to: need('to') };
  if (list === 'things') {
    const { preset, surface, ...rest } = own;
    if (!preset || !Object.hasOwn(PRESETS, preset)) throw new ToolError(`Adding to things: “preset” must be one of ${Object.keys(PRESETS).join(', ')}. “surface” is the wall or floor it goes on.`);
    const on = job.surfaces.find(s => s.id === surface);
    if (surface !== undefined && !on) throw new ToolError(`There is no surface “${surface}”. ${listed(job.surfaces)}`);
    const size = Array.isArray(rest.size) && rest.size.length === 3 && rest.size.every(n => typeof n === 'number' && n > 0) ? rest.size as Thing['size'] : undefined;
    return put(newThing(job, preset as Preset, on, size), rest) as Record<string, unknown>;
  }
  return { id: newId(String(own.name ?? list), ((job as unknown as Record<string, { id: string }[]>)[list] ?? []).map(x => x.id)), ...own };
}
function opening(s: Surface, own: Record<string, any>, units: Units): unknown {
  const { left, up, width, height, across, diameter, square, ...rest } = own, name = String(rest.name ?? rest.type ?? 'Opening'), id = rest.id ?? newId(name, s.openings.map(o => o.id)), len = (v: unknown, what: string) => { if (v === undefined) throw new ToolError(`An opening needs “${what}”. Give type, name and left, up, width, height; for a round hole type "pipe" with across, up (its middle) and diameter, and square: true for a valve with a square guard.`); return typeof v === 'number' ? v : mm(String(v), units, what); };
  if (rest.outline) return { id, name, ...rest };
  if (rest.type === 'pipe') return { id, name, type: 'pipe', outline: holeRing({ at: [len(across, 'across'), len(up, 'up')], d: len(diameter, 'diameter'), ...square ? { square: true } : {} }) };
  return { ...newOpening(id, name, rest.type ?? 'fixture', len(left, 'left'), len(up, 'up'), len(width, 'width'), len(height, 'height')), ...rest.cover ? { cover: rest.cover } : {} };
}
const listed = (items: { id: string; name?: string }[]) => items.length ? `There ${items.length === 1 ? 'is' : 'are'}: ${items.map(x => x.id).join(', ')}.` : 'There are none yet.';

/** Lighting as it was typed, or all that is wrong with it at once. */
const lit = (job: Job, values: Record<string, unknown>, where: string): Record<string, unknown> => { const made = readLighting(values, job.lighting); if (made.wrong.length) throw new ToolError(`${where}: nothing was changed. ${made.wrong.join('; ')}. ${LIGHT_FIELDS}`); return made.values; };
/** Openings whose inside no longer meets them after a change: what is behind the wall there was left where it was. */
function leftBehind(was: Job, now: Job): string[] {
  return now.surfaces.flatMap(s => { const old = was.surfaces.find(x => x.id === s.id); return !old || old === s ? [] : s.openings.flatMap(o => {
    const before = old.openings.find(x => x.id === o.id); if (!before || JSON.stringify(before.outline) === JSON.stringify(o.outline)) return [];
    const size = (x: typeof o) => { const b = bounds([x.outline]); return [b.x1 - b.x0, b.y1 - b.y0]; }, other = size(o).some((v, i) => Math.abs(v - size(before)[i]) > 0.05), is = other ? readInside(now, s, o) : null, fits = is !== null && is !== 'other';
    const kept = facesOf(was, s.id, o.id).filter(id => now.surfaces.some(x => x.id === id)), on = facesOf(now, s.id, o.id), off = fits ? [] : other ? kept : kept.filter(id => !on.includes(id));
    return off.length ? [`PROBLEM: ${off.join(', ')} ${off.length > 1 ? 'were' : 'was'} the inside of ${o.name} (${o.id}) and no longer ${off.length > 1 ? 'fit' : 'fits'} it, so there are gaps. Change them to the new size too, or undo and use put_in_wall.`] : []; }); });
}
export function applyChanges(start: Job, changes: Change[]): Job {
  let job = start;
  changes.forEach((c, i) => {
    const where = `Change ${i + 1} (${c.at || 'the job'})`, does = [c.set, c.add, c.remove].filter(x => x !== undefined && x !== false).length, [list, id, sub, subId, ...more] = c.at.split('/').filter(Boolean), values = worded(c.set ?? c.add ?? {}, job.units) as Record<string, unknown>;
    if (does !== 1) throw new ToolError(`${where}: give one of set, add or remove.`);
    if (more.length || sub && sub !== 'openings') throw new ToolError(`${where}: “at” goes to a list or to one item, such as surfaces/back-wall or surfaces/back-wall/openings/outlet. Deeper fields go in “set”, for example {"at": "layers/field", "set": {"pattern": {"type": "grid"}}}.`);
    if (!list) {
      if (!c.set) throw new ToolError(`${where}: the job itself can only be “set”. To add or remove, name a list: ${LISTS.join(', ')}.`);
      if ('choices' in values || 'openChoice' in values) throw new ToolError(`${where}: designs to choose from are added, opened and changed with the tool “choices”.`);
      const lists = Object.keys(values).filter(k => LISTS.includes(k) || ['id', 'kind', 'schemaVersion', 'history', 'approvals', 'orders', 'bills', 'supply', 'spent'].includes(k));
      if (lists.length) throw new ToolError(`${where}: ${lists.join(', ')} cannot be set as a whole. Change single items, such as ${LISTS.includes(lists[0]) ? lists[0] : 'surfaces'}/<id>.`);
      if (typeof values.lighting === 'object' && values.lighting && !('mood' in values.lighting)) values.lighting = lit(job, values.lighting as Record<string, unknown>, where);
      job = put('room' in values ? { ...job, room: lookOf(job) } : job, values) as Job; return;
    }
    // One field of the job itself, named as if it were a list: it is clear what is meant.
    if (list === 'lighting' && !id && 'mood' in values) {
      const { mood, ...rest } = values, may = moodsFor(job); if (!may.includes(mood as Mood)) throw new ToolError(`${where}: “mood” is one of ${may.join(', ')}.`);
      job = put({ ...job, lighting: moodLight(job, mood as Mood) }, { lighting: lit(job, rest, where) }) as Job; return;
    }
    if (list === 'lighting' && !(c.set && !id)) throw new ToolError(`${where}: the light is set as a whole, with {"at": "lighting", "set": …}; “lamps” is then the full list of lamps. ${LIGHT_FIELDS}`);
    if (['rules', 'lighting', 'offer', 'room'].includes(list) && !id && c.set) { job = put(list === 'room' ? { ...job, room: lookOf(job) } : job, { [list]: list === 'lighting' ? lit(job, values, where) : values }) as Job; return; }
    if (!LISTS.includes(list)) throw new ToolError(`${where}: there is no list “${list}”. There are: ${LISTS.join(', ')}. For name, client, notes, rules, lighting or offer leave “at” empty.`);
    const all = (job as unknown as Record<string, { id: string; name?: string }[]>)[list], swap = (next: unknown[]) => { job = { ...job, [list]: next } as Job; }, item = id ? all.find(x => x.id === id) : undefined;
    if (id && !item) throw new ToolError(`${where}: there is no “${id}” in ${list}. ${listed(all)}`);
    if (sub) {
      const s = item as Surface, of = (openings: unknown[]) => swap(all.map(x => x === item ? { ...s, openings } : x)), o = s.openings.find(x => x.id === subId);
      if (c.add) { of([...s.openings, opening(s, values, job.units)]); return; }
      if (!o) throw new ToolError(`${where}: there is no opening “${subId ?? ''}”. ${listed(s.openings)}`);
      if (c.remove) { of(s.openings.filter(x => x !== o)); return; }
      const box = bounds([o.outline]), { left, up, width, height, ...rest } = values as Record<string, any>, n = (v: unknown, was: number) => v === undefined ? was : typeof v === 'number' ? v : mm(String(v), job.units, 'opening');
      const moved = [left, up, width, height].some(v => v !== undefined) ? { outline: rect(n(left, box.x0), n(up, box.y0), n(width, box.x1 - box.x0), n(height, box.y1 - box.y0)) } : {};
      // What is built into the wall, such as the inside of a niche with its tile, goes along, as with put_in_wall.
      if (moved.outline && facesOf(job, s.id, o.id).length) {
        const to = bounds([moved.outline]), as = Math.abs(to.x1 - to.x0 - box.x1 + box.x0) < 0.05 && Math.abs(to.y1 - to.y0 - box.y1 + box.y0) < 0.05;
        if (as && readInside(job, s, o) === 'other') job = { ...job, ...moveOpening(job, s.id, o.id, [to.x0 - box.x0, to.y0 - box.y0]) };
        else try { job = resize(job, s.id, o.id, to).job; } catch (e) { throw new ToolError(`${where}: ${(e as Error).message}`); }
        job = { ...job, surfaces: job.surfaces.map(x => x.id === s.id ? { ...x, openings: x.openings.map(q => q.id === o.id ? put(q, rest) as typeof q : q) } : x) }; return;
      }
      of(s.openings.map(x => x === o ? put({ ...o, ...moved }, rest) : x)); return;
    }
    // A price says what it is for: read as something else, a bare number would make the whole estimate wrong.
    if (list === 'materials' && c.set && values.price !== undefined && values.price !== null) {
      const price = put((item as Material | undefined)?.price ?? null, values.price) as { amount?: unknown; per?: unknown } | number, per = ['piece', 'pack', 'sqft', 'm2', 'ft', 'm'];
      if (typeof price !== 'object' || typeof price.amount !== 'number' || !per.includes(price.per as string)) throw new ToolError(`${where}: say what the price is for: "price": {"amount": 2.1, "per": "sqft"}. “per” is one of ${per.join(', ')}; pack is the box, bag, pail or roll it is sold in.`);
    }
    if (c.add) { if (id) throw new ToolError(`${where}: to add, name only the list, such as “${list}”.`); swap([...all, fresh(job, list, values, job.units)] as unknown[]); return; }
    if (!item) throw new ToolError(`${where}: say which one, such as ${list}/<id>. ${listed(all)}`);
    if (c.remove) { if (list === 'surfaces') job = { ...job, ...withoutSurface(job, id) }; else swap(all.filter(x => x !== item)); return; }
    if ('id' in values && values.id !== id) throw new ToolError(`${where}: an id cannot be changed.`);
    if (list === 'materials') {
      if (values.verified === true) throw new ToolError(`${where}: only a person can mark a material as checked, in the app under Materials.`);
      const { verified: _, ...facts } = put(item, values) as Material, next = editMaterial(item as Material, facts), why = conflict(job, next);
      if (why) throw new ToolError(`${where}: ${why}`);
      swap(all.map(x => x === item ? next : x)); return;
    }
    if (list === 'parts' && values.verified === true) throw new ToolError(`${where}: only a person can mark a part as checked.`);
    swap(all.map(x => x === item ? put(x, values) : x));
  });
  return job;
}

// ---- Tile ----
const PATTERNS = ['grid', 'running-bond', 'random-bond', 'herringbone', 'double-herringbone', 'basketweave', 'basketweave-dot', 'chevron', 'hexagon', 'picket', 'diamond', 'fish-scale', 'lantern', 'triangle', 'round', 'pebble', 'star-cross', 'octagon-dot', 'pinwheel', 'windmill', 'four-sizes', 'cubes', 'courses'] as const satisfies readonly Pattern['type'][];
type LayMix = { type: 'flowers'; material: string; middle?: string; apart?: number } | { type: 'alternate'; material: string } | { type: 'spaced'; material: string; across: number; up: number; first?: [number, number] } | { type: 'scatter'; shares: { material: string; percent: number }[]; seed?: number };
/** The mix as the job keeps it, with what was left out filled in: flowers four apart have one row of the field's own tile between them. */
const mixOf = (m: LayMix): NonNullable<FieldLayer['mix']> => m.type === 'flowers' ? { ...m, middle: m.middle ?? null, apart: m.apart ?? 4 } : m.type === 'spaced' ? { ...m, first: m.first ?? [0, 0] } : m.type === 'scatter' ? { ...m, seed: m.seed ?? 1 } : m;
type Lay = { surfaces: string[] | 'all' | 'walls' | 'floors' | 'bare'; tile: string; pattern?: Pattern['type']; offset?: number; joint?: string | number; grout?: string; mortar?: string; turned?: number; start?: 'best' | 'corner'; area?: { left: string | number; up: string | number; width: string | number; height: string | number }; over?: boolean; mix?: LayMix; /** A thin row after every so many rows. */ lines?: { tile: string; every: number } };
/** The grate of the drain comes with the build-up, in steel: where fittings of another color are chosen, the same grate in that color, if its maker has one of this length. */
export function grateToo(job: Job, finish: string | undefined): string[] {
  const color = ({ black: /black/i, brass: /brass|gold/i, bronze: /bronze/i, white: /white/i } as Record<string, RegExp>)[finish ?? '']; if (!color) return [];
  return job.parts.flatMap(x => {
    const p = x.role === 'grate' ? catalog().products.find(p => p.id === x.product) : undefined, now = p?.items.find(i => i.sku === x.sku); if (!p || !now || color.test(now.name)) return [];
    const same = p.items.find(i => i.sku && color.test(i.name) && String(i.size) === String(now.size));
    return [`The drain grate on the list is another finish: ${now.name}. ${same ? `The same in ${finish}: build_up with {"swap": [{"role": "grate", "product": "${p.id}", "item": "${same.sku}"}]}` : `This maker has none in ${finish} in this length on its list`}.`];
  });
}
/** Rows of tile with a thin one, a pencil or liner, after every so many: one layer whose rows follow each other in turn, so that joints, cuts, drawings and the buying list are those of any tile. */
function withLines(job: Job, id: string, { tile, every }: NonNullable<Lay['lines']>, start: Lay['start']): Job {
  const l = job.layers.find((l): l is FieldLayer => l.id === id && l.type === 'field')!, { type } = l.pattern, main = job.materials.find(m => m.id === l.material)!; if (type !== 'grid' && type !== 'running-bond') throw new ToolError(`“lines” go between level rows: lay the tile as grid or running-bond, not ${type}.`);
  const next: FieldLayer = { ...l, pattern: { type: 'courses', others: [...Array<string>(every - 1).fill(l.material), tile], offset: l.pattern.type === 'running-bond' ? l.pattern.offset : 0 }, soldAs: null }, wrong = misfit(next, x => job.materials.find(m => m.id === x)!); if (wrong) throw new ToolError(`lines: ${wrong}.`);
  if (l.rotationDeg % 90 && main) throw new ToolError('“lines” go between straight rows: leave “turned” out for level lines, or give 90 for upright lines between columns of upright tile.');
  const put = (x: FieldLayer): Job => ({ ...job, layers: job.layers.map(y => y.id === id ? x : y) }), begun = put(next); if (start === 'corner') return begun; return put({ ...next, origin: startsFor(begun, next)[0].origin });
}
/** The piece that makes a line: tile as it is, or a pencil, liner or rail of the catalog, which is trim along an edge otherwise, as tile that fills a row of its own. */
function lineTile(start: Job, of: string | { product: string; item?: string }): { job: Job; id: string } {
  let job = start, id: string; if (typeof of === 'string') id = of; else { const { p, i } = chosen(of.product, of.item), made = useProduct(job, catalog(), p, i); if (made.part) throw new ToolError(`${p.name} is no tile and no trim that makes a line.`); job = made.job; id = made.id; }
  const m = job.materials.find(m => m.id === id); if (!m) throw new ToolError(`“${id}” is not in this job. Name a product, or a tile of the job.`); if (isTile(m)) { if (m.shape !== 'rectangle') throw new ToolError(`${m.name} is ${m.shape}: a line needs rectangles.`); return { job, id }; }
  const p = catalog().products.find(p => p.id === m.product); if (m.type !== 'strip' || p && p.kind !== 'tile-trim' || !(m.size[0] > 0 && m.size[1] > 0) || /\b(corner|end)\b/i.test(m.name)) throw new ToolError(`${m.name} is not a piece that makes a line between rows. Pencils, liners and rails are bullnose or trim tile: find_products with “pencil” or “liner”.`);
  const had = job.materials.find(x => isTile(x) && x.product === m.product && x.sku === m.sku && x.name === m.name); if (had) return { job: start, id: had.id };
  const { covers: _, ...bare } = m, face = catalog().products.find(x => x.id === m.product)?.body, as: Material = { ...bare, id: newId(`${m.name.slice(0, 40)} line`, job.materials.map(x => x.id)), type: face === 'stone' ? 'stone' : face === 'glass' ? 'glass' : 'tile', shape: 'rectangle', size: [Math.max(...m.size), Math.min(...m.size)], thickness: m.thickness || inches(5 / 16), pack: { ...m.pack, kind: m.pack.pieces ? 'box' : 'piece', pieces: m.pack.pieces ?? 1 } };
  return { job: { ...start, materials: [...start.materials, as] }, id: as.id };
}
export function layTile(start: Job, a: Lay): { job: Job; layers: string[]; added: Material[]; /** Floors this tile is not for. */ skipped: Surface[] } {
  const tile = start.materials.find(m => m.id === a.tile), grout = a.grout ?? start.layers.findLast(l => l.type === 'field' && l.material === a.tile)?.grout /* the same tile keeps its grout */ ?? start.layers.at(-1)?.grout ?? groutFor(tile?.color ?? '#ffffff', 'blend', start.materials.filter(m => m.type === 'grout'))?.id;
  if (!tile || !isTile(tile)) throw new ToolError(`“${a.tile}” is not a tile of this job. ${listed(start.materials.filter(isTile))} Add another with set_material.`);
  if (!grout || start.materials.find(m => m.id === grout)?.type !== 'grout') throw new ToolError(`“${grout ?? ''}” is not a grout of this job. ${listed(start.materials.filter(m => m.type === 'grout'))} Add another with set_material.`);
  // The inside of a niche belongs to the wall round it, whatever was laid last.
  const round = new Map<string, string>(); if (a.grout === undefined && start.surfaces.some(s => s.openings.some(o => o.type === 'niche'))) { const all = meetings(start); for (const s of start.surfaces) for (const o of s.openings) if (o.type === 'niche') for (const id of insideOf(s, o, all)) round.set(id, s.id); }
  if (a.mortar && start.materials.find(m => m.id === a.mortar)?.type !== 'mortar') throw new ToolError(`“${a.mortar}” is not a mortar of this job. ${listed(start.materials.filter(m => m.type === 'mortar'))}`);
  let on = typeof a.surfaces === 'string' ? start.surfaces.filter(s => area(tileable(s)) > 1 /* not a drain that is a surface of its own */).filter(s => a.surfaces === 'all' || (a.surfaces === 'bare' ? !start.layers.some(l => l.surface === s.id) : a.surfaces === 'floors' ? s.type === 'floor' : isWall(s))) : a.surfaces.map(id => { const s = start.surfaces.find(x => x.id === id); if (!s) throw new ToolError(`There is no surface “${id}”. ${listed(start.surfaces)}`); return s; });
  // Named in a word and not one by one, a floor is left out when the source of the tile says it is not for floors.
  const unfit = typeof a.surfaces === 'string' && tile.floors === 'no' ? on.filter(s => s.type === 'floor') : [];
  if (unfit.length) on = on.filter(s => !unfit.includes(s));
  if (!on.length) throw new ToolError(unfit.length ? `${tile.name} is not for floors, by its source, and there is nothing else to lay it on. Choose another tile for ${unfit.map(s => s.id).join(', ')}.` : `No surface to lay this on. ${listed(start.surfaces)}`);
  let job = start;
  const layers: string[] = [], extra: Material[] = [];
  for (const s of on) {
    if (a.mix) {
      const none = (a.mix.type === 'scatter' ? a.mix.shares.map(x => x.material) : [a.mix.material, ...a.mix.type === 'flowers' && a.mix.middle ? [a.mix.middle] : []]).find(id => !job.materials.some(m => m.id === id && isTile(m)));
      if (none) throw new ToolError(`mix: “${none}” is not a tile of this job. ${listed(start.materials.filter(isTile))}`);
    }
    const strewn = a.mix?.type === 'scatter' && a.mix.seed === undefined ? { ...a.mix, seed: 1 + job.surfaces.indexOf(s) } : a.mix; // each surface its own scatter, or two walls side by side show the same picture
    const len = (v: string | number, what: string) => mm(v, job.units, what), region = a.area && rect(len(a.area.left, 'left'), len(a.area.up, 'up'), len(a.area.width, 'width'), len(a.area.height, 'height'));
    let made: ReturnType<typeof cover>;
    const wall = round.get(s.id), beside = wall && !on.some(x => x.id === wall) ? job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === wall && !l.region)?.grout : undefined;
    try { made = cover(job, s, tile, { grout: beside ?? grout, mortar: a.mortar, pattern: a.pattern, offset: a.offset, joint: a.joint === undefined ? undefined : len(a.joint, 'joint'), turned: a.turned, region, over: a.over, mix: strewn && mixOf(strewn), start: a.start }); } catch (e) { throw new ToolError((e as Error).message); }
    job = made.job; layers.push(made.id); extra.push(...made.added);
    if (a.lines) job = withLines(job, made.id, a.lines, a.start);
  }
  if (!a.area && a.start !== 'corner') job = joining(job, layers);
  // Lines run round the corners at one height, that of the wall named first.
  if (a.lines) { const of = (l: FieldLayer) => job.surfaces.find(s => s.id === l.surface)!, all = job.layers.filter((l): l is FieldLayer => layers.includes(l.id) && l.type === 'field' && isWall(of(l))).sort((x, y) => layers.indexOf(x.id) - layers.indexOf(y.id)), lead = all[0]; if (lead) job = { ...job, layers: job.layers.map(l => l !== lead && (all as Layer[]).includes(l) ? { ...l, origin: [(l as FieldLayer).origin[0], heightOn(of(lead), of(l as FieldLayer), lead.origin[1])] } as FieldLayer : l) }; }
  if (job.layers.some(isFoot)) job = settleBases(job, layers); // wall tile begins with a whole tile on the base
  return { job, layers, added: extra, skipped: unfit };
}

/** Refuses, with what does fit, where another tile than the one named would lie there: hexagons asked for with a rectangle, or a product that comes in another arrangement. Other sizes that go beside a tile without a product are still made up. */
function sameTile(start: Job, laid: FieldLayer[], tile: string): void {
  const asked = start.materials.find(m => m.id === tile), lost = asked && laid.find(l => !cutFrom(l).includes(asked.id)); if (!lost) return;
  const { type } = lost.pattern, shape = shapeFor(type), other = shape !== asked.shape; if (!asked.product && !other) return;
  const fits = PATTERNS.filter(p => { const x = withPattern(start, newField('x', '', lost.surface, asked.id, lost.grout), p); return x && !x.added.length && cutFrom(x.layer).includes(asked.id); }), own = other ? start.materials.filter(m => isTile(m) && m.shape === shape && !comesAlong(m)) : [];
  throw new ToolError(`${asked.name} cannot be laid as ${type}, and nothing was laid.${other ? ` Its shape is ${SHAPE_WORDS[asked.shape as keyof typeof SHAPE_WORDS] ?? asked.shape}, and ${type} takes the shape ${SHAPE_WORDS[shape as keyof typeof SHAPE_WORDS] ?? shape}.` : ''} ${fits.length ? `It can be laid as ${fits.join(', ')}; ${fits.includes(usualPattern(asked)) ? `without “pattern” it is ${usualPattern(asked)}` : 'name one of these'}.` : 'Leave “pattern” out for its own.'} For ${type} choose a tile made for it with find_products${own.length ? `, or one of this job: ${own.slice(0, 6).map(m => m.id).join(', ')}` : ''}.`);
}
/** The same, known before anything is laid, which takes seconds. */
function fitsPattern(start: Job, tile: string, pattern?: Pattern['type']): void { const made = pattern && isTile(start.materials.find(m => m.id === tile) ?? start.materials[0]) ? withPattern(start, newField('x', '', start.surfaces[0]?.id ?? '', tile, ''), pattern) : null; if (made) sameTile(start, [made.layer], tile); }
/** One choice of tile on a surface that is bare, for a comparison: laid as lay_tile would, with the same tile on the other bare walls beside it. */
function tryOn(start: Job, surface: string, c: Partial<Look>): { job: Job; layers: string[]; said: string[] } {
  let job = start, tile = c.tile!;
  if (typeof tile === 'object') { const { p, i } = chosen(tile.product, tile.item); if (!materialType(p, i)) throw new ToolError(undrawn(p)); const made = useProduct(job, catalog(), p, i); if (made.part || !isTile(made.job.materials.find(m => m.id === made.id)!)) throw new ToolError(`${p.name} is not a tile.`); job = made.job; tile = made.id; }
  const s = job.surfaces.find(x => x.id === surface); if (!s) throw new ToolError(`There is no surface “${surface}”. ${listed(job.surfaces)}`);
  const on = isWall(s) ? job.surfaces.filter(x => x === s || isWall(x) && x.type === 'wall' && x.wet === s.wet && !job.layers.some(l => l.surface === x.id)).map(x => x.id) : [surface];
  const grout = job.materials.some(m => m.type === 'grout') ? {} : (() => { const p = groutLineFor(job, catalog(), inches(1 / 8)) ?? catalog().products.find(isGroutLine)!, used = useProduct(job, catalog(), p, groutFor(job.materials.find(m => m.id === tile)!.color, 'blend', p.items)!); job = used.job; return { grout: used.id }; })();
  fitsPattern(job, tile, c.pattern); const laid = layTile(job, { surfaces: on, tile, ...c.pattern ? { pattern: c.pattern } : {}, ...grout } as Lay);
  return c.grout === undefined ? { job: laid.job, layers: laid.layers, said: [] } : changeLook(laid.job, { surface, grout: c.grout, everywhere: true });
}

// ---- Another look for what is laid ----
const PRODUCT = z.strictObject({ product: z.string(), item: z.string().optional().describe('Item number, or words that fit only one of its items') });
const GROUT_ASKED = z.union([z.string(), PRODUCT, z.strictObject({ look: z.union([z.enum(['blend', 'soft', 'strong']), z.string()]).optional().describe('blend: joints all but vanish; soft: they show a little; strong: they draw the pattern'), words: z.string().optional().describe('What it should be, looked for in the lines of every maker: "warm gray, epoxy", "MAPEI dark", "light, ready-mixed", "sage". Epoxy or warm alone takes a color that goes with the tile'), line: z.string().optional().describe('Id of the grout product to take the color from; without words, the line the job uses when left out') })]);
type Named = string | { product: string; item?: string };
type GroutAsk = Named | { look?: string; line?: string; words?: string; /** Words no grout has beside the others, left out of the search. */ unsaid?: string };
/** As many of these words as some grout has, and which were left out. Null when they do as they are, or when nothing does. */
function groutWords(text: string): { words: string; unsaid?: string } | null {
  const has = (t: string) => findGrouts(catalog(), { text: t }).length > 0, words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 7); if (words.length < 2 || /\d/.test(text) || has(text)) return null;
  if (has(words.join(' '))) return /\s/.test(text.trim()) ? { words: words.join(' ') } : null; // “grout-gray” is an id with a slip in it, and is said to be
  for (let n = words.length - 1; n; n--) { const hit = Array.from({ length: 2 ** words.length }, (_, k) => words.filter((_, i) => k >> (words.length - 1 - i) & 1)).filter(w => w.length === n && w.some(x => saysColor(catalog(), x))).find(w => has(w.join(' '))); if (hit) return { words: hit.join(' '), unsaid: words.filter(w => !hit.includes(w)).join(', ') }; }
  return null;
}
/** A grout as it was asked for: words in place of an id, or in place of a look, are looked for in the lines of every maker. */
function groutAsked(job: Job, asked: GroutAsk): Named | { look: GroutLook; line?: string; words?: string; unsaid?: string } {
  // “warm light grey-green”: no grout has all these words, so as few as possible are left out. A single word is an id that is wrong, and is said to be.
  const isOwn = (id: string) => job.materials.some(m => m.id === id && m.type === 'grout'), isLine = (id: string) => catalog().products.some(p => p.id === id && isGroutLine(p)), one = typeof asked === 'string' ? asked : 'product' in asked ? asked.product : null;
  // Its id in the job given as a product, and a line of the catalog without a color: both say well enough what is meant.
  if (one !== null && isOwn(one)) return one; if (one !== null && isLine(one) && (typeof asked === 'string' || 'product' in asked && asked.item === undefined)) asked = { line: one };
  let g = asked, unsaid = typeof asked === 'object' && 'unsaid' in asked ? asked.unsaid : undefined;
  if (typeof g === 'string' ? !job.materials.some(m => m.id === g) && BESIDE_TILE.test(g) : !('product' in g) && BESIDE_TILE.test(`${g.look ?? ''} ${g.words ?? ''}`)) { const o = (typeof g === 'string' ? { words: g } : g) as { look?: string; line?: string; words?: string }, look = GROUT_LOOKS.some(([k]) => k === o.look); return { look: 'soft', ...o.line ? { line: o.line } : {}, words: `${look ? '' : o.look ?? ''} ${o.words ?? ''}`.trim() }; } // told by the tile it lies beside, which only the place where it is laid knows
  if (typeof g === 'string' && !job.materials.some(m => m.id === g) && /[\s-]/.test(g.trim())) { const some = groutWords(g.replace(LOOK_WORDS, ' ')); if (some) { g = `${g.match(LOOK_WORDS)?.join(' ') ?? ''} ${some.words}`.trim(); unsaid = some.unsaid; } }
  else if (typeof g === 'object' && !('product' in g) && g.words && unsaid === undefined) { const some = groutWords(g.words.replace(LOOK_WORDS, ' ')); if (some) { g = { ...g, words: `${g.words.match(LOOK_WORDS)?.join(' ') ?? ''} ${some.words}`.trim() }; unsaid = some.unsaid; } }
  if (typeof g === 'string' ? job.materials.some(m => m.id === g) || !findGrouts(catalog(), { text: g.replace(LOOK_WORDS, ' ') }).length : 'product' in g) return g as Named;
  const { look, words, line } = typeof g === 'string' ? { look: undefined, line: undefined, words: g } : g as { look?: string; line?: string; words?: string }, looks = GROUT_LOOKS.map(([k]) => k as string), text = [look && !looks.includes(look) ? look : '', words ?? ''].join(' ').trim(), told = look && looks.includes(look) ? look : text.search(LOOK_WORDS) >= 0 ? /strong|contrast|bold/i.test(text) ? 'strong' : /soft/i.test(text) ? 'soft' : 'blend' : null, rest = told === look ? text : text.replace(LOOK_WORDS, ' ').trim();
  return { look: (told ?? (rest && !saysColor(catalog(), rest) ? 'blend' : 'soft')) as GroutLook, ...line ? { line } : {}, ...rest ? { words: rest } : {}, ...unsaid ? { unsaid } : {} };
}
const LOOK_WORDS = /\b((?:close to|the same as|same as|like) the tiles?|tone[- ]on[- ]tone|blend(ing|s)?( in)?|match(ing|es)?|soft|strong|contrast(ing)?|bold)\b/ig;
/** What tile of several colors looks like from afar: all of them together. Null for tile of one color. */
function wholeColor(job: Job, l: FieldLayer): string | null {
  if (!l.swaps.length && !l.mix) return null; const all = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.pieces ?? []; if (!all.length) return null;
  return `#${[1, 3, 5].map(k => Math.round(all.reduce((n, p) => n + parseInt(p.material.color.slice(k, k + 2), 16), 0) / all.length).toString(16).padStart(2, '0')).join('')}`;
}
const TAKES_ALONG = 'The same call with “round_corners”: true takes them along.';
/** After a search for the best start of one wall: the same search over all walls may choose to keep what is there, so the call that takes the others along is the plain one. With what it costs. */
function alongWords(job: Job, id: string): string {
  try { const next = moveTile(job, { layer: id, round_corners: true } as Move).job, on = job.surfaces.map(s => s.id), [was, now] = [narrowOn(job, on), narrowOn(next, on)]; return `move_tile on “${id}” with only “round_corners”: true takes them along${now > was ? `, and leaves ${plural(now, 'narrow piece')} in this job in place of ${was}; undo goes back to where all of them met` : ''}.`; } catch { return TAKES_ALONG; }
}
/** The id of a surface given where a layer was meant: its one field layer. */
const fieldOn = (job: Job, id: string): string => { if (job.layers.some(l => l.id === id)) return id; const all = job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === id), whole = all.filter(l => !l.region); return whole.length === 1 ? whole[0].id : all.length === 1 ? all[0].id : id; };
type Look = { surface: string; layer?: string; tile?: Named; pattern?: Pattern['type']; grout?: GroutAsk; everywhere: boolean };
/** Another joint for a look that is tried. The rows begin where they did. */
const withJoint = <T extends { job: Job; layers: string[] }>(made: T, joint: number): T => ({ ...made, job: { ...made.job, layers: made.job.layers.map(l => l.type === 'field' && made.layers.includes(l.id) ? { ...l, joint } : l) } });
/** A star or cross asked for without saying which layer, where stars lie already: they are meant, and not the wall round them. Null when the job has none. */
function starsFor(job: Job, a: { surface: string; tile?: Named; pattern?: string }, fields: FieldLayer[]): FieldLayer | null {
  if (a.tile === undefined || a.pattern && a.pattern !== 'star-cross') return null;
  const n = a.tile, shape = typeof n === 'string' ? job.materials.find(m => m.id === n)?.shape : (() => { const { p, i } = chosen(n.product, n.item), k = materialType(p, i); return k ? useProduct(job, catalog(), p, i) : null; })(), is = typeof shape === 'object' && shape ? shape.job.materials.find(m => m.id === shape.id)?.shape : shape;
  if (is !== 'star' && is !== 'cross') return null;
  const starry = (l: Job['layers'][number]): l is FieldLayer => l.type === 'field' && l.pattern.type === 'star-cross', here = fields.filter(starry), all = job.layers.filter(starry); if (!all.length) return null;
  const call = (l: FieldLayer) => `"surface": "${l.surface}", "layer": "${l.id}"`;
  if (here.length === 1 || here.some(l => !l.region)) return here.find(l => !l.region) ?? here[0];
  if (here.length) throw new ToolError(`Several parts of ${a.surface} have stars and crosses, so nothing was changed. Say which: ${here.map(call).join('; or ')}.`);
  throw new ToolError(`The stars and crosses of this job lie elsewhere, and this would turn all the tile on ${a.surface} into them, so nothing was changed. To recolor them: ${all.slice(0, 4).map(call).join('; or ')}. To lay them on ${a.surface} too: lay_tile${fields.length ? `, or name its layer here: "layer": "${(fields.find(x => !x.region) ?? fields[0]).id}"` : ''}.`);
}
export function changeLook(start: Job, { grout: wish, ...rest }: Look): { job: Job; layers: string[]; said: string[] } {
  const a = { ...rest, grout: wish === undefined ? undefined : groutAsked(start, wish) };
  if (a.tile === undefined && a.pattern === undefined && a.grout === undefined) throw new ToolError('Say what to change: tile, pattern or grout.');
  if (!start.surfaces.some(s => s.id === a.surface)) throw new ToolError(`There is no surface “${a.surface}”. ${listed(start.surfaces)}`);
  const fields = start.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === a.surface), l = a.layer === undefined ? starsFor(start, a, fields) ?? fields.find(x => !x.region) ?? fields[0] : fields.find(x => x.id === a.layer);
  if (!l) throw new ToolError(fields.length ? `“${a.layer}” is not field tile on ${a.surface}. ${listed(fields)}` : `There is no field tile on ${a.surface} yet. Lay some with lay_tile.`);
  let job = start;
  const said: string[] = [], isGrout = (m: Material) => m.type === 'grout';
  const take = (n: Named, what: string, fits: (m: Material) => boolean): Material => {
    if (typeof n === 'string') { const m = job.materials.find(m => m.id === n); if (!m || !fits(m)) throw new ToolError(`“${n}” is not a ${what} of this job. ${listed(job.materials.filter(fits))} Or name a product from find_products.`); return m; }
    const { p, i } = chosen(n.product, n.item), kind = materialType(p, i);
    if (!kind) throw new ToolError(p.kind === 'tile' || p.kind === 'mosaic' ? undrawn(p) : `${p.name} is not a ${what}.`);
    const made = useProduct(job, catalog(), p, i), m = made.job.materials.find(m => m.id === made.id)!;
    if (!fits(m)) throw new ToolError(`${p.name} is not a ${what}.`);
    job = made.job; return m;
  };
  const tile = a.tile === undefined ? undefined : take(a.tile, 'tile', isTile), face = tile ?? job.materials.find(m => m.id === l.material)!;
  let grout: Material | undefined;
  if (typeof a.grout === 'object' && 'look' in a.grout) {
    const { look, line, words: asSaid } = a.grout, inJob = job.materials.find(m => m.id === l.grout)?.product, all = catalog().products.filter(isGroutLine);
    // Beside tile of several colors, the grout goes by what they are together.
    const skin = tile ? face.color : wholeColor(job, l) ?? face.color;
    const words = asSaid && BESIDE_TILE.test(asSaid) ? besideTile(asSaid, skin).replace(/\b(grout|joints?|a|the)\b/gi, ' ') : asSaid;
    // Asked for in words, every line whose maker allows this joint is looked through; otherwise the line of the job, or the first that allows it.
    const noGray = refusesGray(job) && !/gr[ae]y|charcoal|silver|pewter/i.test(words ?? ''), ungray = <T,>(from: T[], of: (x: T) => Item): T[] => { const kept = noGray ? from.filter(x => !isGray(of(x))) : from; return kept.length ? kept : from; };
    const some = words ? findGrouts(catalog(), { text: words, line, joint: line ? undefined : l.joint }) : [], seen = some.filter(x => !/translucent/i.test(x.i.name) || /translucent/i.test(words ?? '')) /* it takes the color of the tile round it, and has none of its own to choose by */, able = ungray((seen.length ? seen : some).map(x => ({ ...x, color: x.i.color })), x => x.i), best = !words ? null : able[0]?.near ? able[0] : saysColor(catalog(), words) ? groutFor(skin, look, truest(words, able)) : groutFor(skin, look, look === 'blend' ? able : tintedLike(skin, able));
    if (words && !best) throw new ToolError(`No grout for a joint of ${formatLength(l.joint, job.units)} fits “${words}”. Try fewer words: a color (warm gray, cream, charcoal, sage), light or dark, cement, ready-mixed or epoxy, a maker (${[...new Set(all.map(p => p.maker))].join(', ')}).`);
    const p = best ? best.p : line ? all.find(p => p.id === line) : groutLineFor(job, catalog(), l.joint, inJob) ?? all[0];
    if (!p) throw new ToolError(`There is no grout with colors called “${line}”. There are: ${all.map(p => p.id).join(', ')}.`);
    // Joints that are to vanish need the right color more than the usual line: where that has none near enough, the other lines of its kind are looked through.
    const usual = best ? null : groutFor(skin, look, ungray(p.items, x => x))!, wide = usual && look === 'blend' && !line && groutLook(skin, usual.color!) !== 'blend' ? findGrouts(catalog(), { joint: l.joint, make: groutMake(p) }).filter(x => !/translucent/i.test(x.i.name) && !(noGray && isGray(x.i))).map(x => ({ ...x, color: x.i.color })) : [], nearer = wide.length ? groutFor(skin, look, wide) : null, better = nearer && usual && colorGap(skin, nearer.color) < colorGap(skin, usual.color!) - 3 ? nearer : null;
    if (better) said.push(`${p.maker} ${p.name} has no color that vanishes beside this tile, so the grout comes from another line. Name “line” to stay with one.`);
    const { id, job: next } = useProduct(job, catalog(), better?.p ?? p, best?.i ?? better?.i ?? usual!); job = next; grout = job.materials.find(m => m.id === id)!;
    if (a.grout.unsaid) said.push(`No grout has all of these words, so it was looked for as “${words}”, without: ${a.grout.unsaid}.`);
    if (best?.near) said.push(`No grout is ${best.near} by name; this one comes nearest to it.`);
    if (noGray && isGray(best?.i ?? better?.i ?? usual!)) said.push('The customer wants no gray, and this grout is a gray: no other fits these words and this joint. Say so, or ask for another color.');
    said.push(`Grout: ${grout.maker} ${grout.name} (${grout.id}). ${GROUT_LOOKS.find(([k]) => k === groutLook(skin, grout!.color))![1]} beside ${skin === face.color ? face.name : 'the colors that lie there, taken together'}${look === 'blend' && groutLook(skin, grout.color) !== 'blend' ? ', the nearest there is for this joint and these words' : ''}, going by the colors on screen: compare real samples.`);
  } else if (a.grout !== undefined) grout = take(a.grout as Named, 'grout', isGrout);
  if (grout?.joints && (l.joint < grout.joints[0] - 0.1 || l.joint > grout.joints[1] + 0.1)) said.push(`${grout.name} is made for joints of ${grout.joints.map(n => formatLength(n, job.units)).join(' to ')}, and this one is ${formatLength(l.joint, job.units)}.`);
  // Only the grout is changed: wherever that grout is. Otherwise wherever the tile is.
  const ids = a.everywhere ? alikeLayers(start, l, tile || a.pattern ? 'material' : 'grout').map(x => x.id) : [l.id];
  let worn: Worn;
  // A cross does not take the place of the star, but of the cross beside it.
  const asked = typeof a.tile === 'object' ? chosen(a.tile.product, a.tile.item) : null, cross = asked ? job.materials.findLast(m => m.shape === 'cross' && m.product === asked.p.id && m.name === itemName(asked.p, asked.i)) : tile?.shape === 'cross' ? tile : undefined;
  const star = !cross ? tile : [job.materials.find(m => m.id === l.material)!, ...job.materials.toReversed()].find(m => m.shape === 'star' && Math.abs(m.size[0] - cross.size[0]) <= 1.5), put = (w: Worn): Worn => !cross ? w : { ...w, job: { ...w.job, layers: w.job.layers.map(x => w.layers.includes(x.id) && x.type === 'field' && x.pattern.type === 'star-cross' ? { ...x, pattern: { type: 'star-cross', others: [cross.id] }, soldAs: null } : x) } };
  // Between lines every row of the old tile becomes the new one, not only the first of them.
  const rowsToo = (w: Worn): Worn => !tile || a.pattern ? w : { ...w, job: { ...w.job, layers: w.job.layers.map(x => { const was = start.layers.find(y => y.id === x.id); return w.layers.includes(x.id) && x.type === 'field' && was?.type === 'field' && x.pattern.type === 'courses' ? { ...x, pattern: { ...x.pattern, others: x.pattern.others.map(o => o === was.material ? x.material : o) } } : x; }) } };
  if (cross && !star) throw new ToolError(`${cross.name} is a cross and lies only between stars of its size. Take the star of its series as the tile.`);
  try { worn = rowsToo(put(wear(job, ids, { tile: star, pattern: a.pattern, grout }))); } catch (e) { throw new ToolError((e as Error).message); }
  if (grout) {
    const match = sealantToMatch(worn.job, catalog(), worn.layers);
    if (match.sealant) { worn = { ...worn, job: match.job }; said.push(`Corners and movement joints on these surfaces now get the sealant in the same color: ${match.sealant.maker} ${match.sealant.name} (${match.sealant.id}).`); }
  }
  if (grout) { const many = manyGrouts(worn.job); said.push(...sealantsOff(worn.job, worn.layers), ...many ? [many] : []); }
  if (worn.pattern) said.push(`${face.name} does not fit the pattern there was, so it is laid in ${worn.pattern}.`);
  if (worn.added.some(isStandIn)) said.push(`Made as stand-ins, to replace with real products: ${worn.added.filter(isStandIn).map(m => `${m.name} (${m.id})`).join(', ')}.`);
  // On a composed wall most tiles have a color of their own, and those stay: said first, or the change is believed to be seen.
  if (tile) for (const id of ids) {
    const x = worn.job.layers.find(y => y.id === id); if (x?.type !== 'field' || !x.swaps.length) continue;
    const pieces = layoutSurface(worn.job, x.surface).layers.find(y => y.layer.id === id)?.pieces ?? [], stay = pieces.filter(p => p.material.id !== x.material).length;
    if (stay) said.unshift(`${stay === pieces.length ? 'NOTHING OF IT IS SEEN' : `SEEN ONLY IN PART`}: ${stay} of the ${pieces.length} tiles on ${x.surface} keep the color they were given one by one (compose, or changed by hand). To give the whole wall one tile use lay_tile; to change the picture, compose with “again”.`);
  }
  if (a.everywhere && ids.length > 1) said.push(`Everywhere the same ${tile || a.pattern ? 'tile' : 'grout'} was: ${[...new Set(ids.map(id => start.layers.find(x => x.id === id)!.surface))].join(', ')}. For one surface only, use “everywhere”: false.`);
  return { job: worn.job, layers: ids, said };
}

// ---- Behind and round the tile ----
type Setting = { mortar?: string; waterproofing?: string; sealant?: string; band?: string; substrate?: string; corners?: boolean; trim?: { strip: string; shows: string | number; at: 'outside-corners' | { surface: string; opening?: string; sides: (number | SideName)[] }[]; add?: boolean } };
/** The sides of a surface and of its openings, as trim takes them. */
function sidesText(job: Job, id: string): string {
  const s = job.surfaces.find(x => x.id === id); if (!s) throw new ToolError(`There is no surface “${id}”. ${listed(job.surfaces)}`);
  const all = meetings(job), name = (m: string) => job.materials.find(x => x.id === m)?.name ?? m, own = sidesOf(s), groups = [undefined, ...s.openings];
  return groups.flatMap(o => [o ? `Opening ${o.id} (${o.name}):` : `${s.name} (${s.id}):`, ...own.filter(x => x.opening === (o ?? null) || x.opening?.id === o?.id).map(x => {
    const e = edgeAt(x), met = metBy(x, all), wears = [...e.strips.map(name), ...e.sealant ? [name(e.sealant)] : []];
    const at = x.side + 1, faces = x.opening ? '' : curbSide(job, s, 'front') === at ? ' (front, the entrance)' : curbSide(job, s, 'back') === at ? ' (back, the shower)' : ''; return `- ${at}: ${sideWhere(x) ?? 'slanted'}${faces}, ${formatLength(x.length, job.units)}, ${met.length ? met.map(m => `${m.corner} corner with ${m.other.surface.id}`).join(', ') : 'meets nothing drawn: it can take trim where it shows'}${wears.length ? `; has ${wears.join(', ')}` : ''}`; })]).join('\n');
}
/** By its number, or by where it is: every side that faces so. */
const isSide = (x: Side, n: number | SideName) => typeof n === 'number' ? x.side === n - 1 : sideIs(x, n);
/** On top of a curb “front” is the side of the entrance and “back” that of the shower, however the surface is drawn. Gives the number of that side; null on any other surface, or where the curb has no such side drawn. */
function curbSide(job: Job, s: Surface, n: number | SideName): number | null {
  if (n !== 'front' && n !== 'back' || !/curb-top/.test(s.id)) return null; const all = meetings(job), face = n === 'front' ? /curb-outside/ : /curb-inside/, x = sidesOf(s).find(x => !x.opening && metBy(x, all).some(m => face.test(m.other.surface.id))); return x ? x.side + 1 : null;
}
export function setBehind(start: Job, a: Setting): Job {
  let job = start;
  const need = (id: string | undefined, type: Material['type']) => { if (id !== undefined && start.materials.find(m => m.id === id)?.type !== type) throw new ToolError(`“${id}” is not a ${type} of this job. ${listed(start.materials.filter(m => m.type === type))} Add one with set_material.`); return id; };
  const mortar = need(a.mortar, 'mortar'), waterproofing = need(a.waterproofing, 'waterproofing'), sealant = need(a.sealant, 'sealant'), band = need(a.band, 'strip'), strip = need(a.trim?.strip, 'strip');
  if (mortar) job = { ...job, layers: job.layers.map(l => ({ ...l, mortar })) };
  if (waterproofing) { if (!job.surfaces.some(s => s.wet)) throw new ToolError('No surface is marked as wet. Set "wet": true on those that are, with edit_job.'); job = { ...job, surfaces: job.surfaces.map(s => s.wet ? { ...s, waterproofing } : s) }; }
  if (a.substrate !== undefined) job = { ...job, surfaces: job.surfaces.map(s => ({ ...s, substrate: a.substrate! })) };
  if (a.corners !== false) job = { ...job, surfaces: decideCorners(job) };
  /** Adds a strip along some sides of the surfaces, once. */
  const along = (strip: string | ((x: Side) => string), wanted: (x: Side, all: Meeting[]) => boolean, more: (x: Side, all: Meeting[]) => Partial<Edge> = () => ({}), /** What it takes the place of. */ gone: (strip: string) => boolean = () => false) => {
    const all = meetings(job);
    job = { ...job, surfaces: job.surfaces.map(was => sidesOf(was).filter(x => wanted(x, all)).reduce((s, x) => { const now = { ...x, surface: s }, { strips } = edgeAt(now), id = typeof strip === 'string' ? strip : strip(x); return { ...s, edges: withEdge(now, { strips: strips.includes(id) ? strips : [...strips.filter(x => !gone(x)), id], ...more(now, all) }) }; }, was)) };
  };
  if (a.trim && strip) {
    const { shows } = a.trim, at = a.trim.at === 'outside-corners' ? a.trim.at : a.trim.at.map(t => { const s = t.opening ? undefined : job.surfaces.find(x => x.id === t.surface); return s ? { ...t, sides: t.sides.map(n => curbSide(job, s, n) ?? n) } : t; }), wide = mm(shows, job.units, 'trim');
    if (at !== 'outside-corners') for (const t of at) {
      const s = job.surfaces.find(x => x.id === t.surface), has = s ? sidesOf(s).filter(x => (x.opening?.id ?? undefined) === t.opening) : [];
      if (!s || !has.length) throw new ToolError(`Trim: there is no ${t.opening ? `opening “${t.opening}” on ` : ''}surface “${t.surface}”. ${listed(s ? s.openings : job.surfaces)}`);
      const none = t.sides.filter(n => !has.some(x => isSide(x, n)));
      if (!t.opening && isWall(s) && isCap(job.materials.find(m => m.id === strip)) && t.sides.some(n => has.some(x => isSide(x, n) && sideWhere(x) === 'bottom'))) throw new ToolError(`Trim: ${t.surface} has it along its foot, where it would be counted and the wall tile behind it too. Base round a room is laid with wall_base, which takes the wall tile up by its height and counts it by the piece.`);
      if (none.length) throw new ToolError(`Trim: ${t.opening ?? t.surface} has no side ${none.join(', ')}. Its sides are ${has.map(x => `${x.side + 1} (${sideWhere(x) ?? 'slanted'}, ${formatLength(x.length, job.units)})`).join(', ')}.`);
    }
    // Where tile laps over an outside corner the trim takes part of it, so the tile stops that much shorter.
    const lap = (x: Side) => typeof edgeAt(x).laps === 'number' ? { laps: wide } : {}, asked = (x: Side) => at !== 'outside-corners' && at.some(t => t.surface === x.surface.id && t.opening === (x.opening?.id ?? undefined) && t.sides.some(n => isSide(x, n)));
    // Several surfaces in one call can have tile of several thicknesses, as a wall and its curb: where the profile goes with some of them, the others get the same one in their own height.
    const wants = (x: Side) => at === 'outside-corners' ? typeof edgeAt(x).laps === 'number' : asked(x), mine = job.materials.find(m => m.id === strip)!, p = catalog().products.find(p => p.id === mine.product), i = p?.items.find(i => (i.sku ?? '') === (mine.sku ?? '') && itemName(p, i) === mine.name) ?? p?.items.find(i => i.sku && i.sku === mine.sku);
    const on = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id && l.type === 'field') && sidesOf(s).some(wants)), other = new Map(p && i ? on.flatMap(s => { const own = heightFor(job, p, i, s); return own ? [[s.id, own] as const] : []; }) : []), ids = new Map<string, string>();
    if (other.size < on.length) for (const [s, own] of other) { const used = useProduct(job, catalog(), p!, own); job = used.job; ids.set(s, used.id); }
    along(x => ids.get(x.surface.id) ?? strip, wants, (x, all) => ({ ...lap(x), ...metBy(x, all).length ? {} : { free: true } }),
      // One profile to an edge: a new one takes the place of the last, and never that of a band that seals.
      a.trim.add ? undefined : other => !WET_BAND.test(job.materials.find(m => m.id === other)?.name ?? ''));
  }
  if (band) along(band, (x, all) => x.surface.wet && !x.opening && all.some(m => m.corner === 'inside' && sameSide(m.one, x) && m.other.surface.wet && job.surfaces.indexOf(m.one.surface) < job.surfaces.indexOf(m.other.surface)));
  if (sealant) job = sealCounter({ ...job, surfaces: sealAll(job, sealant) }, sealant).job;
  return job;
}

/** Trim beside tile that got another thickness, taken in the height that goes with it, and what to say of that. What cannot be mended comes first in an answer. */
function trimFollows(was: Job, now: Job): { job: Job; first: string[]; said: string[] } {
  const { job, now: went, lost } = refitTrim(was, now, catalog()), on = (list: Surface[]) => list.map(s => s.name).join(', '), high = (m: Material) => formatLength(m.thickness, job.units);
  return { job, first: lost.map(x => `TRIM NO LONGER FITS: ${x.trim.name}, ${high(x.trim)} high, on ${on(x.on)}. The tile there has another thickness now, and this profile is not made in that height and finish. Choose another with find_products (kind edge-profile) and put it on with set_behind_and_edges.`),
    said: went.map(x => `The tile has another thickness now, so its trim was changed with it, to the same profile in the height that fits: ${x.to.name} (${x.to.sku || x.to.id}) in place of ${x.from.sku || x.from.id}, on ${on(x.on)}.`) };
}
/** Where trim went on in another height than the one named, because the tile there is thinner or thicker. */
function otherHeights(job: Job, a: Setting): string[] {
  const mine = job.materials.find(m => m.id === a.trim?.strip); if (!mine?.product) return [];
  return job.materials.filter(m => m !== mine && m.type === 'strip' && m.product === mine.product).flatMap(m => { const on = job.surfaces.filter(s => s.edges.some(e => e.strips.includes(m.id))); return on.length ? [`${on.map(s => s.name).join(', ')}: the tile there has another thickness, so its trim is the same profile in its own height, ${m.name} (${m.sku || m.id}).`] : []; });
}

// ---- Doorways ----
const NO_LOWER = 'Doorways: “lower” is not for a door to the outside. What the tile meets there is the sill or threshold of that door: settle that with the user.';
type Door = { surface: string; door?: string; side?: number | 'front' | 'right' | 'back' | 'left'; across?: string | number; width?: string | number; name?: string; next?: Doorway['next']; lower?: string | number; over_slab?: string | number; open?: boolean; transition?: 'best' | 'none' | { product: string; finish?: string } | { strip: string }; remove?: boolean };
const filledWords = (f: ReturnType<typeof intoDoorways>['filled'][number], units: Units) => `${f.floor} goes on ${formatLength(f.deep, units)} into the doorway to ${f.next}, under the wall between them, so the tile there is drawn and counted (${formatArea(f.area, units)}).`;
/** Adds, changes and takes out doorways of floors. */
export function setDoors(start: Job, list: Door[]): { job: Job; said: string[] } {
  let job = start; const said: string[] = [], floors = start.surfaces.filter(s => s.type === 'floor');
  for (const a of list) {
    const s = job.surfaces.find(x => x.id === a.surface); if (!s || s.type !== 'floor') throw new ToolError(`Doorways: there is no floor “${a.surface}”. ${listed(floors)}`);
    const was = a.door === undefined ? null : doorsOf(s).find(x => x.door.id === a.door), sides = sidesOf(s).filter(x => !x.opening); if (was === undefined) throw new ToolError(`Doorways: there is no doorway “${a.door}” in ${s.name}. ${listed(doorsOf(s).map(x => x.door))}`);
    const put = (now: Parameters<typeof putDoor>[2]) => { job = { ...job, surfaces: job.surfaces.map(x => x === s ? putDoor(s, was, now) : x) }; };
    if (a.remove) { if (!was) throw new ToolError('Doorways: “remove” needs “door”.'); put(null); said.push(`${s.name}, ${was.door.name}: taken out.`); continue; }
    const facing = { front: [0, 1], back: [0, -1], left: [1, 0], right: [-1, 0] } as const, side = typeof a.side === 'number' ? sides[a.side - 1] : a.side ? sides.length === 4 ? sides.find(x => x.inward[0] * facing[a.side as 'front'][0] + x.inward[1] * facing[a.side as 'front'][1] > 0.7) : undefined : was?.side;
    if (!side) throw new ToolError(`Doorways: say which side of ${s.name} it is in, 1 to ${sides.length}: ${sides.map(x => `${x.side + 1} is ${formatLength(x.length, job.units)} long`).join(', ')}.`);
    const old = was?.door, width = a.width === undefined ? old?.width ?? newDoorway(s, side, job.units).width : mm(a.width, job.units, 'width');
    // Seen from inside the room, a side of an outline that runs anticlockwise goes from right to left.
    const from = a.across === undefined ? old && side.side === was!.side.side ? old.from : (side.length - width) / 2 : signedArea(s.outline) < 0 ? mm(a.across, job.units, 'across') : side.length - mm(a.across, job.units, 'across') - width;
    if (from < -0.05 || from + width > side.length + 0.05) throw new ToolError(`Doorways: ${a.name ?? old?.name ?? 'the door'} runs past the end of side ${side.side + 1}, which is ${formatLength(side.length, job.units)} long.`);
    if ((a.next ?? old?.next) === 'outside' && a.lower !== undefined) throw new ToolError(NO_LOWER);
    if (a.over_slab !== undefined && (a.lower !== undefined || (a.next ?? old?.next) === 'outside')) throw new ToolError(a.lower !== undefined ? 'Doorways: give “lower” or “over_slab”, not both.' : NO_LOWER.replace('“lower” is', '“over_slab” is'));
    const known = a.over_slab === undefined ? null : lowerThan(job, s, { side, door: { ...newDoorway(s, side, job.units), name: a.name ?? old?.name ?? 'the door', from: Math.max(0, from), width } }, mm(a.over_slab, job.units, 'over_slab')); if (a.over_slab !== undefined && !known) throw new ToolError(`Doorways: “over_slab” is worked out against the new tile, and ${s.name} has none yet. Lay the tile first.`); if (known) said.push(known.said);
    const next = a.next ?? old?.next ?? 'unknown', lower = known ? known.lower : a.lower === undefined ? a.next && a.next !== old?.next ? null : old?.lower ?? null : mm(a.lower, job.units, 'lower'), strip = typeof a.transition === 'object' && 'strip' in a.transition ? a.transition.strip : null;
    if (strip !== null && job.materials.find(m => m.id === strip)?.type !== 'strip') throw new ToolError(`Doorways: “${strip}” is not a strip of this job. ${listed(job.materials.filter(m => m.type === 'strip'))}`);
    // Another floor past the door asks for another profile.
    const same = old && next === old.next && lower === old.lower, door: Doorway = { ...old ?? newDoorway(s, side, job.units, a.name ? { name: a.name } : {}), ...a.name ? { name: a.name } : {}, from: tidy(Math.max(0, from)), width, next, lower, ...a.open === undefined ? {} : { open: a.open }, plain: a.transition === undefined ? !!same && old.plain : a.transition === 'none', profile: strip ?? (a.transition === undefined && same ? old.profile : null) };
    put({ side: side.side, door });
    if (next === 'tile') { const joined = joinRooms(job, s.id, door.id); job = joined.job; said.push(...joined.filled.map(f => filledWords(f, job.units))); }
    if (typeof a.transition === 'object' && 'product' in a.transition) { const r = setTransition(job, catalog(), s.id, door.id, a.transition); if (r.open) throw new ToolError(`Doorways: ${r.open}`); job = r.job; if (r.said) said.push(r.said); }
  }
  return { job, said };
}

// ---- Where the tile starts ----
const WITHIN = length.optional().describe('The most the middle of a niche may go, for “fit_niches” and “largest”. Left out: 4 in sideways, 6 1/4 in up or down');
const BALANCE = { 'tile-centered': 'tile', 'joint-centered': 'joint', 'full-first': 'first', 'full-last': 'last' } as const satisfies Record<string, Balance>;
/** A band or panel laid with “area” has a joint along each of its sides, so a band of 3 in cuts 3 in tile. Says so, with the sizes that take whole tile. */
function bandWords(job: Job, layer: string): string[] {
  const l = job.layers.find((x): x is FieldLayer => x.id === layer && x.type === 'field'), s = l && job.surfaces.find(s => s.id === l.surface), r = l && repeatOf(job, l); if (!l?.region || !s || !r) return [];
  const b = bounds([l.region]), w = bounds([s.outline]), said = (axis: 0 | 1, size: number, all: number, what: string) => {
    if (!r.even[axis] || size > all - 1) return []; const n = (size - l.joint) / r.step[axis]; if (Math.abs(n - Math.round(n)) * r.step[axis] < 1 && n > 0.5) return [];
    const fits = [...new Set([Math.floor(n), Math.ceil(n)].map(k => Math.max(1, k)))]; return [`${what} ${formatLength(size, job.units)}, this part cuts its tile. A joint runs along each side of it, so whole tile takes ${fits.map(k => `${formatLength(k * r.step[axis] + l.joint, job.units)} (${plural(k, axis ? 'row' : 'column')})`).join(' or ')}.`]; };
  return [...said(1, b.y1 - b.y0, w.y1 - w.y0, 'At a height of'), ...said(0, b.x1 - b.x0, w.x1 - w.x0, 'At a width of')];
}
/** Bands and panels that were there before and still lie on a surface that was just laid: easy to miss, and seldom meant to stay. */
function olderBands(was: Job, job: Job, layers: string[]): string[] {
  const laid = job.layers.filter((l): l is FieldLayer => layers.includes(l.id) && l.type === 'field'), before = new Set(was.layers.map(l => l.id));
  const old = job.layers.filter((l): l is FieldLayer => l.type === 'field' && !!l.region && !layers.includes(l.id) && before.has(l.id) && laid.some(x => x.surface === l.surface));
  if (!old.length) return [];
  const rows = old.map(l => { const b = bounds([l.region!]); return `${l.id} on ${l.surface} (${job.materials.find(m => m.id === l.material)?.name ?? l.material}, ${formatLength(b.y0, job.units)} to ${formatLength(b.y1, job.units)} up)`; });
  return [`Laid before and still there: ${rows.slice(0, 6).join('; ')}${rows.length > 6 ? `; and ${rows.length - 6} more` : ''}. If the new tile was to take ${old.length === 1 ? 'its' : 'their'} place, take ${old.length === 1 ? 'it' : 'them'} out with edit_job: {"changes": [${old.slice(0, 6).map(l => `{"at": "layers/${l.id}", "remove": true}`).join(', ')}]}.`];
}
/** Mosaic that cannot stay on its sheets as it is laid. */
const looseLaid = (job: Job, layers: string[]): string[] => [...new Set(job.layers.flatMap(l => l.type === 'field' && !l.soldAs && layers.includes(l.id) ? [...new Set(cutFrom(l))].flatMap(id => { const m = job.materials.find(m => m.id === id), why = m && whyLoose(l, m); return why ? [`OFF ITS SHEETS: ${why}`] : []; }) : []))];
const bandKey = (l: FieldLayer) => JSON.stringify([l.id, l.region, l.material, l.origin, l.rotationDeg]);
/** As setters say it: a tile or a joint on the middle, whichever leaves the larger cut at both ends. */
const balancedOf = (room: number, tile: number, step: number): keyof typeof BALANCE => { const cut = (free: number) => { const left = free - Math.floor(free / step + 1e-6) * step, c = left - (step - tile); return c < 0.5 ? tile : c; }; return cut((room - tile) / 2) >= cut((room - (step - tile)) / 2 + step - tile) ? 'tile-centered' : 'joint-centered'; };
/** Insides of niches, a curb or a bench that still have a tile which the composed walls beside them had and lost. In a picture that is easy to miss. */
function leftInOld(was: Job, job: Job): string[] {
  const on = new Set(job.composed?.flatMap(r => [...r.surfaces, ...r.along ?? []])), used = (j: Job, of: (id: string) => boolean) => { const out = new Map<string, Set<string>>(); for (const s of j.surfaces) if (of(s.id)) try { for (const x of layoutSurface(j, s.id).layers) if (x.layer.type === 'field') for (const p of x.pieces) out.set(p.material.id, (out.get(p.material.id) ?? new Set()).add(s.id)); } catch { /* said by laying, not here */ } return out; };
  const before = used(was, id => on.has(id)), now = used(job, id => on.has(id)), gone = new Set([...before.keys()].filter(m => !now.has(m))), rest = [...used(job, id => !on.has(id))].filter(([m]) => gone.has(m)); if (!rest.length) return [];
  return [`LEFT IN THE OLD TILE: ${rest.map(([m, at]) => `${[...at].map(id => `${job.surfaces.find(x => x.id === id)?.name ?? id} (${id})`).join(', ')} still ${at.size > 1 ? 'have' : 'has'} ${job.materials.find(x => x.id === m)?.name ?? m}`).join('; ')}, which the composed walls no longer have. Name them in “with” to give them the colors of the picture, or lay other tile there with lay_tile.`];
}
/** Where a start is found that leaves clearly larger cuts than the one just laid. Only looked for where a cut is a strip, for it takes a moment. */
function betterStart(job: Job, layers: string[]): string[] {
  const f = (n: number) => n < inches(1 / 16) ? `under ${formatLength(inches(1 / 16), job.units)}` : formatLength(n, job.units), found = layers.flatMap(id => {
    const l = job.layers.find((x): x is FieldLayer => x.id === id && x.type === 'field' && !x.region), own = l && layoutSurface(job, l.surface).layers.find(x => x.layer.id === id); if (!l || !own || own.pieces.length > 1500 || !own.pieces.some(p => { if (!p.cut) return false; const b = bounds([p.shape.outer]); return Math.min(b.x1 - b.x0, b.y1 - b.y0) < inches(3 / 4); })) return [];
    const best = largestCuts(job, [id]); return best && best.moved.length && best.now >= best.was + inches(3 / 8) && narrowOn(best.job, [l.surface]) <= narrowOn(job, [l.surface]) ? [`${id} (smallest cut ${f(best.was)} now, ${f(best.now)} then)`] : [];
  });
  return found.length ? [`A BETTER START is there for ${found.join(', ')}: move_tile with “largest”: "here" for each. Do it last, for laying again starts anew.`] : [];
}
/** The walls that do not start near the floor line, for an answer that gives heights on them. */
function heightWords(job: Job): string[] {
  const inner = new Set(job.surfaces.flatMap(s => s.openings.flatMap(o => o.type === 'niche' || o.type === 'window' ? facesOf(job, s.id, o.id) : []))), at = Map.groupBy(job.surfaces.filter(s => s.type === 'wall' && Math.abs(s.place.tiltDeg - 90) < 10 && !inner.has(s.id)), s => { const b = bounds([s.outline]), foot = toRoom(s, [b.x0, b.y0])[2]; return Math.abs(b.y0) > 1 ? 'old' : Math.abs(foot) < 30 ? '' : `${formatLength(Math.abs(foot), job.units)} ${foot > 0 ? 'above' : 'below'} it`; }), old = at.get('old') ?? [];
  const off = [...at].filter(([k]) => k && k !== 'old').map(([k, of]) => `${of.map(s => s.id).join(', ')} (${k})`);
  return [...off.length ? ['', `Heights on a wall count from its foot, here and in put_in_wall. These do not start at the floor line: ${off.join('; ')}.`] : [], ...old.flatMap(s => footWords(job, s.id))];
}
/** Heights in a wall count from its foot, those of fixtures from the floor line. In a shower the two are not the same. */
function footWords(job: Job, surface: string): string[] {
  const s = job.surfaces.find(x => x.id === surface); if (!s || s.type !== 'wall') return []; const b = bounds([s.outline]), foot = toRoom(s, [b.x0, b.y0])[2];
  // A wall whose foot was moved in an older version is still measured from where it was.
  if (Math.abs(b.y0) > 1) return [`Heights here (“up”) and those in read_job count from where ${s.name} was first drawn: its foot is now at ${formatLength(b.y0, job.units)}. The sizes “to the edges of the wall” count from its foot.`];
  return Math.abs(foot) < 3 ? [] : [`Heights here count from the foot of ${s.name}, which is ${formatLength(Math.abs(foot), job.units)} ${foot > 0 ? 'above' : 'below'} the floor line that the heights of fixtures count from.`];
}
type Move = { layer: string; niche_within?: string | number; center_on?: 'middle' | 'best' | [string | number, string | number]; across?: keyof typeof BALANCE | 'balanced'; up?: keyof typeof BALANCE | 'balanced'; cut?: Partial<Record<End, string | number>>; beside?: { opening: string; side: End }[]; fewest?: boolean; largest?: 'here' | 'everywhere'; pipes?: boolean; round_corners?: boolean; opening_to_joint?: { opening: string; way: 'up-down' | 'side-to-side' | 'both' }; /** Only from `leastNarrow`: a start already chosen, and whether the walls round the corner keep theirs side to side. */ at?: Point; heights?: boolean };
/** Niches that end at no joint after that, as always in hexagons, whose joints run in zigzags: what the tile is cut to round them, since nothing else says so. */
function unmet(job: Job, walls: string[]): string[] {
  return walls.flatMap(w => { const wall = job.surfaces.find(s => s.id === w); if (!wall?.openings.some(o => o.type === 'niche')) return []; const laid = layoutSurface(job, w).layers; return wall.openings.filter(o => o.type === 'niche').flatMap(o => {
    const b = bounds([o.outline]), at = (p: { from: readonly number[]; to: readonly number[] }) => [p.from, p.to].every(([x, y]) => x > b.x0 - 20 && x < b.x1 + 20 && y > b.y0 - 20 && y < b.y1 + 20);
    return laid.flatMap(({ layer: l, room, pieces }) => {
      if (l.type !== 'field' || l.region) return []; const cuts = edgeCuts(job, l, room, pieces).filter(c => c.opening && at(c)); if (!cuts.length || cuts.some(c => c.full)) return [];
      const thin = Math.min(...cuts.flatMap(c => c.sizes)), m = job.materials.find(m => m.id === l.material)!;
      return [`${o.name} in ${w} ends at no joint of this ${m.shape === 'rectangle' ? 'pattern' : m.shape}${repeatOf(job, l)?.even.some(Boolean) ? ', and none is near enough to size or move it to' : ', whatever its size, so “fit_niches” cannot help there'}: tile is cut all round it (${cutsLine(job, cuts).replace(/^[; ]*round openings: /, '')}). The narrowest is ${formatCut(thin, job.units)}${thin < Math.min(...m.size) / 3 ? ': move_tile with “fewest”, or “beside” with a side of the niche, looks for wider ones; or frame it with trim' : ''}.`];
    });
  }); });
}
/** Surfaces that differ between two states of a job, by themselves or by their tile. */
const changedOn = (was: Job, now: Job): string[] => now.surfaces.filter(s => was.surfaces.find(x => x.id === s.id) !== s || now.layers.some(l => l.surface === s.id && !was.layers.includes(l)) || was.layers.some(l => l.surface === s.id && !now.layers.includes(l))).map(s => s.id);
type NicheFit = { job: Job; niches: Around[]; tile: NonNullable<ReturnType<typeof movedAround>>['tile'] };
const boxOf = (job: Job, wall: string, id: string) => bounds([job.surfaces.find(s => s.id === wall)!.openings.find(o => o.id === id)!.outline]);
/** How far the middle of an opening went (mm). */
const wentBy = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) => Math.max(Math.abs(b.x0 + b.x1 - a.x0 - a.x1), Math.abs(b.y0 + b.y1 - a.y0 - a.y1)) / 2;
/** What a fit is worth keeping of: the strips it leaves inside a niche are cleared by a new start there, and a niche that goes too far or ends with more narrow pieces than it had stays as it was. Null when nothing is left of it. */
function settledFit(was: Job, fit: NicheFit | null, within: number, why: Set<string>): NicheFit | null {
  if (!fit) return null; let job = fit.job; const niches: Around[] = [];
  for (const n of fit.niches) {
    const far = wentBy(n.from, n.to), stay = (text: string) => { why.add(`${n.name} in ${n.wall} stays as it was: ${text}`); job = asBefore(job, was, n.wall, n.id); };
    if (far > within + 0.5) { stay(`the nearest joints that suit it take its middle ${formatCut(far, was.units)} away, and “niche_within” allows ${formatLength(within, was.units)}.`); continue; }
    job = cleanInside(job, n.wall, n.id); const [then, now] = [was, job].map(j => narrowOn(j, facesOf(j, n.wall, n.id)));
    if (now > then) stay(`at the joints ${plural(now, 'narrow piece')} would be left inside it, now ${then || 'none'}.`); else niches.push(n);
  }
  if (fit.tile.length ? niches.length < fit.niches.length : !niches.length) return null; // tile that was moved for a niche that stays has no reason to move
  const on = changedOn(was, job), [then, now] = [was, job].map(j => narrowOn(j, on)); if (now <= then) return { ...fit, job, niches };
  why.add(`Fitting ${niches.map(n => n.name).join(' and ') || 'the niche'} would leave ${now} narrow pieces of tile in place of ${then}, so nothing was moved for it.`); return null;
}
/** The next whole size on the other side of what a niche has now, for whoever would rather have that one. */
function otherSize(job: Job, wall: string, id: string): string {
  const s = job.surfaces.find(s => s.id === wall)!, b = boxOf(job, wall, id), l = tileAt(job, s, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]), { across, up } = (l && !l.region && !s.openings.some(o => o.id === id && o.ready) && wholeSizes(job, l, id, NEARBY)?.other) || {}, f = (n: number) => formatCut(n, job.units);
  const say = (o: { size: number; off: number } | undefined, way: string) => o ? [`${f(o.size)} ${way}${o.off < 0.5 ? ', its middle where it is' : `, its middle ${f(o.off)} away`}`] : [];
  return across || up ? ` (the next size: ${[...say(across, 'wide'), ...say(up, 'high')].join(' or ')}; put_in_wall takes it)` : '';
}
/** The niches in the walls of these layers taken to the joints when that is asked, with the tile too where that is asked, or a line that says it can be. */
function nichesFit(job: Job, layers: string[], asked: boolean | 'with_tile' = false, within = Infinity): { job: Job; said: string[] } {
  const why = new Set<string>(), walls = [...new Set(layers.map(id => job.layers.find(l => l.id === id)?.surface ?? ''))], plain = wholeAround(job, walls), fit = settledFit(job, plain && { ...plain, tile: [] }, within, why), also = asked === true ? null : settledFit(job, movedAround(job, walls), within, why), say = (list: Around[], other = false) => list.map(n => `${aroundWords(n, job.units)}${other ? otherSize(job, n.wall, n.id) : ''}`).join('; ');
  const both = also && [...also.tile.map(t => togetherWords(t, job.units)), say(also.niches)].filter(Boolean).join('; ');
  if (asked === 'with_tile' && also) return { job: also.job, said: [`${both}. The framing must allow it.`, ...unmet(also.job, walls)] };
  // Star and cross, scales and the like have no joints to end at: there a place without slivers is looked for.
  if (!fit && !also) {
    const kept = job, f = (n: number) => formatCut(n, job.units), told: string[] = [];
    for (const w of walls) for (const o of job.surfaces.find(s => s.id === w)?.openings.filter(o => o.type === 'niche' && !o.ready) ?? []) try {
      const many = layoutSurface(job, w).layers.reduce((n, x) => n + x.pieces.length, 0), to = clearNiche(job, w, o.id, { share: NEARBY.share, shift: [Math.min(within, NEARBY.shift[0]), Math.min(within, NEARBY.shift[1])] }, Math.min(400, Math.floor((asked ? 40000 : 12000) / Math.max(1, many)))); if (!to) continue;
      const b = boxOf(job, w, o.id), next = cleanInside(resize(job, w, o.id, to.box).job, w, o.id); if (narrowOn(next, facesOf(next, w, o.id)) > narrowOn(job, facesOf(job, w, o.id))) continue;
      const by = wentBy(b, to.box); told.push(`${o.name} ${f(to.box.x1 - to.box.x0)} wide and ${f(to.box.y1 - to.box.y0)} high${by < 0.5 ? '' : `, its middle ${f(by)} away, on the middle of a tile`}: ${to.now ? plural(to.now, 'narrow piece') : 'no narrow piece'} on the wall in place of ${to.was}`); job = next;
    } catch { /* an inside drawn by hand stays as it is */ }
    if (told.length) return asked ? { job, said: [`${told.join('; ')}. The framing must allow it.`] } : { job: kept, said: [`Slivers are left round a niche. With “fit_niches”: true: ${told.join('; ')}. Only for niches that are not built yet; “niche_within” limits how far they go.`] };
  }
  if (asked) return fit ? { job: fit.job, said: [`${say(fit.niches, true)}. The framing must allow it.`, ...why, ...unmet(fit.job, walls)] } : { job, said: [...why, ...asked === 'with_tile' ? ['No niche gets more sides at a joint by moving the tile.'] : [], ...why.size ? [] : unmet(job, walls)] };
  return { job, said: fit || also ? [`Tile is cut at the edges of a niche. ${[fit && `With “fit_niches”: true: ${say(fit.niches, true)}.`, both && `With “fit_niches”: "with_tile", which moves the tile as well: ${both}.`].filter(Boolean).join(' ')} Only for niches that are not built yet; “niche_within” limits how far they go.`] : [] };
}
const againWords = (names: string[]) => names.length ? [`${names.join(' and ')}: sized again, a little, so that the sides still end at the joints now that the corners are decided.`] : [];
/** Openings that ended at joints on all sides that can, before the tile was moved, sized again for the joints as they lie now. A ready-made niche keeps its size. */
function wholeAgain(was: Job, job: Job, within = Infinity): { job: Job; names: string[]; far: string[] } {
  const names: string[] = [], far: string[] = [], fit = (j: Job, s: Surface, id: string) => { const l = j.layers.findLast((x): x is FieldLayer => x.type === 'field' && x.surface === s.id && !x.region), to = l && toWhole(j, l, id, NEARBY), b = bounds([s.openings.find(o => o.id === id)!.outline]); return to && { to, there: (['x0', 'y0', 'x1', 'y1'] as const).every(k => Math.abs(to.box[k] - b[k]) < 0.5) }; };
  for (const s of was.surfaces) for (const o of s.openings) {
    if (o.type !== 'niche' || o.ready) continue;
    try { const before = fit(was, s, o.id), now = before?.there && fit(job, job.surfaces.find(x => x.id === s.id)!, o.id); if (now && !now.there) { const by = wentBy(boxOf(job, s.id, o.id), now.to.box); if (by > within + 0.5) continue; job = resize(job, s.id, o.id, now.to.box).job; names.push(o.name); far.push(`${o.name}, its middle ${by < 0.5 ? 'where it was' : `up to ${formatCut(by, job.units)} away`}`); } } catch { /* an inside drawn by hand stays as it is */ }
  }
  return { job, names, far };
}
const WALLS_STAY = 'Only the inside of the niche was moved, and the walls round it stay. To move all together, move the tile of the wall with “round_corners”: true.';
/** How many starts are tried in full, with all that moves along. */
const TRIES = 6;
/** “best” and “fewest”: the start that leaves the fewest narrow pieces on everything that moves with it, the walls round the corner and the inside of a niche too, counted as check_job counts them. Nothing is moved for a worse one. */
function leastNarrow(start: Job, was: FieldLayer, a: Move, inNiche: boolean): { job: Job; layers: string[]; said: string[] } {
  const { fewest, center_on, ...rest } = a, bad = (s: Start) => s.narrow + 2 * s.slivers, best = center_on === 'best';
  // The back of a niche whose rows go on at its sides keeps its height, or they would part there.
  const middles = best ? middleStarts(start, was, inNiche && rowsWith(start, was).some(x => x.layer.id !== was.id && Math.abs(x.up) < 0.01)) : [];
  if (best && !middles.length) throw new ToolError(`No tile of ${was.name} lies on ${start.surfaces.find(s => s.id === was.surface)!.name}.`);
  const now = best ? null : tryAt(start, was)({ name: 'where it is now', origin: was.origin }), free = best ? null : bestStarts(start, [was.id])?.job.layers.find((x): x is FieldLayer => x.id === was.id && x.type === 'field');
  const whole = narrowOn(start, [was.surface]), starts = best ? middles.slice(0, TRIES).map(m => m.origin) : [was.origin, ...startsFor(start, was).slice(0, TRIES - 2).map(s => s.origin), ...free && free.origin !== was.origin ? [free.origin] : [], ...whole ? middleStarts(start, was).slice(0, 2).map(m => m.origin) : []];
  type Tried = { made: ReturnType<typeof moveTile>; origin: Point; on: string[]; then: number; now: number };
  const go = (heights: boolean): Tried[] => starts.map(origin => { const made = moveTile(start, { ...rest, at: origin, heights }), on = changedOn(start, made.job), [then, now] = [start, made.job].map(j => narrowOn(j, on)); return { made, origin, on, then, now }; });
  const lead = (all: Tried[]) => all.toSorted((p, q) => p.now - p.then - q.now + q.then)[0]; // of two that are alike, the first
  let top = lead(go(false)), level = false;
  // To run on round a corner the next wall takes what is left of a tile, and can end in slivers for it. Its rows then only go up or down.
  if (a.round_corners && top.now > top.then) { const next = lead(go(true)); if (next.now - next.then < top.now - top.then) { top = next; level = true; } }
  const names = (ids: string[]) => ids.map(id => start.surfaces.find(s => s.id === id)?.name ?? id).join('; ');
  const same = top.on.length === 0, worse = top.now > top.then || now && top.now === top.then && !a.round_corners && !a.across && !a.up && !a.cut && !a.beside && bad(tryAt(start, was)({ name: '', origin: top.origin })) >= bad(now);
  if (same || worse) return { job: start, layers: [was.id], said: [same ? `Kept as it was: it lies in the ${best ? 'best place that keeps both sides alike' : 'place with the fewest narrow pieces'} already, with ${whole ? plural(whole, 'narrow piece') : 'nothing narrow'}.`
    : top.now > top.then ? `Kept as it was. The best start ${best ? 'that keeps both sides alike ' : ''}would leave ${plural(top.now, 'narrow piece')} in place of ${top.then} on ${names(top.on)}.${best ? `${whole ? ' “fewest” looks for others;' : ' To have it on the middle all the same:'} “center_on”: "middle"${whole ? ' puts it on the middle all the same' : ''}.` : ''}`
    : whole ? `Kept as it was: no other start leaves fewer than the ${plural(whole, 'narrow piece')} there now.` : 'Kept as it was: nothing narrow is there.'] };
  const first = middles.find(m => m.origin === top.origin);
  return { ...top.made, said: [...first ? [middleSaid([first, ...middles.filter(m => m !== first)], start.units)] : [], ...top.then || top.now ? [`Narrow pieces on all that moved (${names(top.on)}): ${top.then} before, ${top.now || 'none'} now.`] : [], ...level ? ['Round the corners only the heights were matched: going on there with the rest of the cut tile would leave narrow pieces.'] : [], ...top.made.said] };
}
/** Moves the tile of a layer, and what follows it round the corners. Gives the ids of all layers that moved, with the one asked for first. */
export function moveTile(start: Job, a: Move): { job: Job; layers: string[]; said: string[] } {
  const was = start.layers.find(l => l.id === a.layer), ends = Object.entries(a.cut ?? {}).filter(([, v]) => v !== undefined) as [End, string | number][];
  if (!was) throw new ToolError(`There is no layer “${a.layer}”. ${listed(start.layers)}`);
  if (was.type !== 'field') throw new ToolError(`${was.id} is a ${was.type}, and only field tile has a start to move. ${was.type === 'border' ? 'Change its place' : 'Change its “center”'} with edit_job.`);
  // The inside of a niche is moved by itself: the walls round it are not dragged along by what is seen through a hole in them.
  const inside = new Set(start.surfaces.flatMap(s => s.openings.flatMap(o => { const all = o.type === 'niche' ? facesOf(start, s.id, o.id) : []; return all.includes(was.surface) ? all : []; }))), stays = (l: Layer) => inside.size > 0 && !inside.has(l.surface);
  const beside = a.beside ?? [], level = (e: End) => e === 'left' || e === 'right';
  if (!ends.length && !beside.length && !a.across && !a.up && !a.center_on && !a.fewest && !a.largest && !a.pipes && !a.round_corners && !a.opening_to_joint && !a.at) throw new ToolError('Say where the tile goes: across, up, center_on, cut, beside, fewest, largest, pipes, round_corners or opening_to_joint.');
  if (a.pipes) {
    if (ends.length || beside.length || a.across || a.up || a.fewest || a.largest || a.round_corners || a.opening_to_joint) throw new ToolError('Give “pipes” alone, after the tile lies where you want it.');
    const wall = new Set(start.things.filter(t => holeFor(start, t)?.surface.id === was.surface).map(t => t.id)), done = pipesToTile(start, wall);
    if (!done) return { job: start, layers: [was.id], said: ['No hole for a pipe on this wall leaves a narrow piece that another place within 3 in would avoid, so nothing was moved.'] };
    return { job: done.job, layers: [was.id], said: [`Moved: ${pipeWords(done.job, done.moved)}. Narrow pieces beside these holes: ${done.was} before, ${done.now} now. The tile stays. Tell the plumber the new places; if the pipes are in the wall already, take this back with undo.`] };
  }
  if (a.center_on && (ends.length || beside.length || a.across || a.up || a.fewest || a.largest || a.pipes)) throw new ToolError('Give “center_on” without across, up, cut, beside, fewest, largest and pipes: it settles both directions.');
  const both = (one: string, more: number, names: End[]) => { if (ends.filter(([e]) => names.includes(e)).length + more > 1) throw new ToolError(`Give only one of ${one}: the tile can meet only one of them, and the other follows from the size of the wall.`); };
  both('across, cut.left, cut.right and beside', Number(!!a.across) + beside.filter(b => level(b.side)).length, ['left', 'right']); both('up, cut.bottom, cut.top and beside', Number(!!a.up) + beside.filter(b => !level(b.side)).length, ['bottom', 'top']);
  if (a.largest) {
    if (ends.length || beside.length || a.across || a.up || a.fewest || a.round_corners || a.opening_to_joint) throw new ToolError('Give “largest” alone: it decides every start by itself. Move one layer afterwards if you want something else there.');
    const alone = a.largest === 'here' && inside.size > 0, best = bestStarts(alone ? { ...start, layers: start.layers.filter(l => !stays(l)) } : start, a.largest === 'here' ? [was.id] : start.layers.filter(x => x.type === 'field').map(x => x.id), a.largest === 'everywhere'); if (alone && best) best.job = { ...start, layers: start.layers.map(l => best.job.layers.find(x => x.id === l.id) ?? l) };
    if (!best) throw new ToolError(`${was.name}: this pattern never repeats, so no start is better than another.`);
    // The largest smallest cut can come at the price of many others: one sliver less, and a whole row of narrow ones instead. Nothing is moved for that.
    const within = a.niche_within === undefined ? Infinity : mm(a.niche_within, start.units, 'niche_within'), worse = (from: Job, to: Job): [number, number] | null => { const on = changedOn(from, to), [then, now] = [from, to].map(j => narrowOn(j, on)); return now > then ? [then, now] : null; };
    // Niches that had whole tile all round get it again: the rows went elsewhere.
    const resized = (to: Job) => { const x = wholeAgain(start, to, within); for (const w of start.surfaces) for (const o of w.openings) if (o.type === 'niche' && x.names.includes(o.name)) x.job = cleanInside(x.job, w.id, o.id); return x; };
    let sized = resized(best.job); const lost = worse(start, sized.job); let instead: string[] = [];
    if (lost) {
      const why = `The start with the largest smallest cut would leave ${plural(lost[1], 'narrow piece')} in place of ${lost[0]}`; let job = start;
      if (a.largest === 'everywhere') for (const x of start.layers) if (x.type === 'field') { const one = bestStarts(job, [x.id], false); if (one?.moved.length && !worse(job, one.job)) job = one.job; }
      const again = resized(job); if (job === start || worse(start, again.job)) return { job: start, layers: [was.id], said: [`Kept as it was. ${why}. “center_on”: "best" or “fewest” may find a better one for this surface.`] };
      sized = again; best.moved = job.layers.filter((x, i) => x !== start.layers[i]).map(x => x.id); instead = [`${why}, so only the surfaces were moved that gain by it: ${best.moved.join(', ')}.`];
    }
    best.job = sized.job;
    const pipes = pipesToTile(best.job), at = pipes && best.job.layers.find(l => l.type === 'field' && l.surface === holeFor(pipes.job, pipes.job.things.find(t => t.id === pipes.moved[0].thing)!)?.surface.id);
    return { job: best.job, layers: best.moved.length ? best.moved : [was.id], said: [...instead.length ? instead : [`${bestWords(best, start.units)}${best.moved.length ? inside.size && a.largest === 'here' ? ` ${WALLS_STAY}` : ' Rows still meet round the corners.' : ''}`], ...sized.names.length ? [`Sized again for whole tile, as before, at the nearest joints: ${sized.far.join('; ')}.`] : [], ...pipes && at ? [`Holes for pipes leave ${pipes.was} narrow ${pipes.was === 1 ? 'piece' : 'pieces'}; with the pipes up to 3 in from where they are it can be ${pipes.now}: move_tile on “${at.id}” with “pipes”: true, unless they are in the wall already.`] : []] };
  }
  let l: FieldLayer = was;
  if (a.at) l = { ...l, origin: [tidy(a.at[0]), tidy(a.at[1])] };
  if (a.fewest || a.center_on === 'best') return leastNarrow(start, was, a, inside.size > 0);
  const said: string[] = [];
  if (a.center_on) {
    // The tile whose middle is nearest goes there, whatever the pattern: a medallion, a star or a spire needs one tile to grow from.
    const s = start.surfaces.find(s => s.id === was.surface)!, b = bounds([s.outline]), to: Point = a.center_on === 'middle' ? [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] : [mm(a.center_on[0], start.units, 'center_on across'), mm(a.center_on[1], start.units, 'center_on up')];
    const own = layoutSurface(start, was.surface).layers.find(x => x.layer.id === was.id)!.pieces.filter(p => p.material.id === was.material), all = (own.length ? own : layoutSurface(start, was.surface).layers.find(x => x.layer.id === was.id)!.pieces).map(p => middle(p.whole)), near = all.sort((p, q) => Math.hypot(p[0] - to[0], p[1] - to[1]) - Math.hypot(q[0] - to[0], q[1] - to[1]))[0];
    if (!near) throw new ToolError(`No tile of ${was.name} lies on ${s.name}.`);
    l = { ...l, origin: [tidy(l.origin[0] + to[0] - near[0]), tidy(l.origin[1] + to[1] - near[1])] };
  }
  const { room } = layerAreas(start, l.surface).get(was)!, all = roomBox(room), box = all && closedUp(start, was, all), need = (axis: 0 | 1) => {
    const r = repeatOf(start, l) ?? blocksOf(start, l);
    if (!r || !box || !r.even[axis]) throw new ToolError(`${l.name}: this pattern has no even cuts ${axis ? 'up and down' : 'side to side'} to choose. Use “fewest”, or set its “origin” with edit_job.`);
    return { r, box };
  };
  for (const [axis, how] of [[0, a.across], [1, a.up]] as const) if (how) { const { r, box } = need(axis); l = { ...l, origin: startFor(l, r, box, axis, BALANCE[how === 'balanced' ? balancedOf(axis ? box.y1 - box.y0 : box.x1 - box.x0, r.tile[axis], r.step[axis]) : how]) }; }
  for (const [end, v] of ends) {
    const axis = end === 'left' || end === 'right' ? 0 : 1, { r, box } = need(axis), size = mm(v, start.units, `cut.${end}`);
    if (size <= 0 || size > r.tile[axis] + 0.1) throw new ToolError(`cut.${end}: a tile is ${formatLength(r.tile[axis], start.units)} in that direction, so its cut must be more than 0 and at most that.`);
    l = { ...l, origin: startForCut(l, r, box, end, size) };
  }
  for (const { opening, side } of beside) {
    const all = toMeet(start.surfaces.find(s => s.id === was.surface)!, l, room, true), o = all.find(x => x.opening.id === opening), { r } = need(level(side) ? 0 : 1);
    if (!o) throw new ToolError(`beside: there is no niche, window, door, outlet or fixture “${opening}” on ${was.surface}. ${listed(all.map(x => x.opening))}`);
    l = { ...l, origin: startBeside(l, r, o, side) };
  }
  let job: Job = { ...start, layers: start.layers.map(x => x === was ? l : x) };
  const named = (ls: Layer[]) => ls.map(x => job.surfaces.find(s => s.id === x.surface)!.name).join('; ');
  if (a.round_corners) {
    // The walls first, then what else has its rows, such as the sides of a niche and the curb.
    const only = (next: Layer[]) => next.map((x, i) => stays(x) ? job.layers[i] : x); if (!a.heights) job = { ...job, layers: only(runOn(job, l)) };
    const ran = job.layers.some((x, i) => x !== l && x !== start.layers[i]), next = only(repeatOf(job, l) ? lineUp(job, l) : levelPattern(job, l)), along = next.filter((x, i) => x !== job.layers[i]); job = { ...job, layers: next };
    // Asked for and not done is said, or the next answer about a corner that does not meet comes as a surprise.
    if (!ran && !along.length && !a.heights) said.push(`“round_corners” changed nothing: ${(repeatOf(job, l)?.even[0] ?? !!repeatsOf(job, l)) ? 'no wall round the corner has the same tile, laid the same way' : 'this pattern never repeats, so there is no place where it would run on'}.`);
    if (along.length) said.push(`Moved up or down with it, so that the rows still meet: ${named(along)}. Look at the cuts there.`);
    if (inside.size) said.push(WALLS_STAY);
  } else { const left = parted(start, job, l.id); if (left.length) said.push(`Its rows no longer meet those on: ${named(left)}. They did before. ${left.some(stays) ? WALLS_STAY : 'The same call with “round_corners”: true takes them along.'}`);
    // Stars, scales and herringbone have no rows, so they are compared as whole patterns.
    const apart = (j: Job, of: FieldLayer) => new Set(levelPattern(j, of).filter((x, i) => x !== j.layers[i]).map(x => x.id)), before = isWall(job.surfaces.find(s => s.id === l.surface)!) && !repeatOf(job, l) ? apart(start, was) : null, now = before && [...apart(job, l)].filter(id => !before.has(id)).map(id => job.layers.find(x => x.id === id)!);
    if (now?.length) said.push(`Its pattern no longer meets that on: ${named(now)}. It did before. The same call with “round_corners”: true takes them along.`); }
  // The same tile in the next rooms runs on through the doorways, so it goes along.
  { const next = runThrough(job, l.id), along = next.layers.filter((x, i) => x !== job.layers[i]); job = next; if (along.length) said.push(`Moved with it, because the tile runs on through the doorways: ${named(along)}. Look at the cuts there; “largest” finds the start that is best for all of these rooms.`); }
  if (a.opening_to_joint) {
    const { opening, way } = a.opening_to_joint, own = toMeet(start.surfaces.find(s => s.id === l.surface)!, l, room), o = own.find(x => x.opening.id === opening)?.opening;
    if (!o) throw new ToolError(`opening_to_joint: there is no niche, window, door or fixture “${opening}” on ${was.surface}. ${listed(own.map(x => x.opening))}`);
    for (const axis of way === 'both' ? [1, 0] as const : [way === 'up-down' ? 1 : 0] as const) {
      need(axis);
      const by = toJoint(job, job.layers.find((x): x is FieldLayer => x.id === l.id && x.type === 'field')!, opening, axis);
      if (by === null) throw new ToolError(`opening_to_joint: there is no free place beside a joint for ${o.name} ${axis ? 'up or down' : 'side to side'}.`);
      if (by) job = { ...job, ...moveOpening(job, l.surface, opening, axis ? [0, by] : [by, 0]) };
      said.push(by ? `${o.name} moved ${formatLength(Math.abs(by), start.units)} ${wayOf(axis, by)}, with its inside. The framing and pipes behind the wall must allow it.` : `${o.name} is at a joint already, ${axis ? 'up and down' : 'side to side'}.`);
    }
  }
  return { job, said, layers: [l.id, ...job.layers.filter((x, i) => x !== start.layers[i] && x.id !== l.id).map(x => x.id)] };
}

// ---- What is put into a wall ----
type InWall = { surface: string; add?: Fit; opening?: string; remove?: boolean; name?: string; left?: string | number; up?: string | number; centered?: boolean; width?: string | number; height?: string | number; depth?: string | number; whole_tile?: boolean; to_wall?: string; ready?: false | { product: string; item?: string } };
/** What was drawn after the build-up and is not counted yet, as lines for the end of an answer. */
function notCounted(job: Job): string[] {
  const b = lateNow(job, catalog()); if (!b) return []; // the job says elsewhere what cannot be laid out
  const over = b.extra.length ? `STILL COUNTED, though it is no longer in the drawing: ${b.extra.map(x => `${x.name} (${plural(x.count, x.unit)})`).join(', ')}. ` : '';
  return b.lines.length ? [`${over}NOT COUNTED YET, because it was drawn after the build-up: ${behindWords(b)}. Run build_up without choices to bring it up to date, or with leave_out: ${JSON.stringify([...job.build!.skip, ...new Set(b.lines.filter(l => l.part).map(l => l.role))])} when it is not wanted.`] : [`${over}Run build_up without choices to bring it up to date.`];
}
const readyList = (units: Units) => readyChoices(catalog()).map(x => `${x.p.id} ${x.i.sku} (${x.ready.size.map(n => formatLength(n, units)).join(' x ')})`).join(', ');
function readyChoice(r: { product: string; item?: string }, units: Units): ReadyChoice {
  const { p, i } = chosen(r.product, r.item), x = readyChoices(catalog()).find(x => x.p.id === p.id && x.i.sku === i.sku); if (!x) throw new ToolError(`${itemName(p, i)} is not a ready-made niche with one plain opening of known size. There are: ${readyList(units)}.`); return x;
}
/** Puts a niche, valve, outlet, window or door into a wall, changes one, or takes it out. */
export function inWall(start: Job, a: InWall): { job: Job; said: string[]; opening: string | null } {
  const made = intoWall(start, a), wall = a.to_wall ?? a.surface, { job, said } = repaint(start, made.job, [...new Set([a.surface, wall])], made.opening === null ? null : { wall, id: made.opening });
  return { ...made, job, said: [...made.said, ...said] };
}
/** mm: an opening nearer than this to the middle of its wall is on it. */
const OFF_MIDDLE = 0.6;
/** How a niche can have both: the middle of the wall, and tile that ends at its sides. */
function middleFirst(job: Job, l: FieldLayer, id: string): string {
  const leave = 'Or leave whole_tile out, which keeps it on the middle and cuts tile at its sides.', w = boxOf(job, l.surface, id);
  if (!repeatOf(job, l)?.even[0]) return `To have both, first move_tile on “${l.id}” with "center_on": "middle" and “round_corners”: true, then the same call again. ${leave}`;
  const ways = (['tile-centered', 'joint-centered'] as const).flatMap(across => { try {
    const moved = moveTile(job, { layer: l.id, across }).job, s = bounds([moved.surfaces.find(s => s.id === l.surface)!.outline]), mid = (s.x0 + s.x1) / 2, half = (w.x1 - w.x0) / 2, there = resize(moved, l.surface, id, { ...w, x0: mid - half, x1: mid + half }).job;
    const on = toWhole(there, there.layers.find((x): x is FieldLayer => x.id === l.id && x.type === 'field')!, id, { share: NEARBY.share, shift: [OFF_MIDDLE, NEARBY.shift[1]] }); return on?.across ? [{ across, wide: on.box.x1 - on.box.x0 }] : []; } catch { return []; } }).sort((p, q) => Math.abs(p.wide - w.x1 + w.x0) - Math.abs(q.wide - w.x1 + w.x0));
  return `${ways.length ? `To have both, first move_tile on “${l.id}” with "across": "${ways[0].across}" and “round_corners”: true, then the same call again: it is then ${formatCut(ways[0].wide, job.units)} wide. ` : ''}${leave}`;
}
function intoWall(start: Job, a: InWall): { job: Job; said: string[]; opening: string | null } {
  if (a.to_wall !== undefined) {
    const { to_wall, left, up, centered, ...rest } = a, wall = start.surfaces.find(s => s.id === a.surface), next = start.surfaces.find(s => s.id === to_wall), o = wall?.openings.find(o => o.id === a.opening), size = (v: string | number | undefined, k: string) => v === undefined ? undefined : mm(v, start.units, k);
    if (!wall || !next || !o) throw new ToolError(!wall ? `There is no surface “${a.surface}”. ${listed(start.surfaces)}` : !next ? `There is no surface “${to_wall}”. ${listed(start.surfaces.filter(isWall))}` : `Say which “opening” of ${wall.id} goes to ${to_wall}. ${listed(wall.openings)}`);
    if (a.add || a.remove || next === wall) throw new ToolError(next === wall ? 'It is in that wall already: leave “to_wall” out and give “left” and “up”.' : '“to_wall” moves an opening that is there: leave “add” and “remove” out.');
    if (start.things.some(t => o.id === `for-${t.id}`.slice(0, 64))) throw new ToolError(`${o.name} is the hole of a fixture. Its fixture goes to another wall with choose_fixtures, “wall”, and the hole goes along.`);
    if (left === undefined && !centered) throw new ToolError(`Say where on ${next.id}: “left” (or “centered”: true). Without “up” it stays as high in the room as it is.`);
    const b = bounds([o.outline]), nb = bounds([next.outline]), w = size(a.width, 'width') ?? b.x1 - b.x0, x = centered ? (nb.x0 + nb.x1 - w) / 2 : size(left, 'left')!;
    let made: ReturnType<typeof moveTo>; try { made = moveTo(start, wall.id, o.id, next.id, { x, y: size(up, 'up') }); } catch (e) { throw new ToolError(`${(e as Error).message} ${next.name} runs from ${formatLength(nb.x0, start.units)} to ${formatLength(nb.x1, start.units)} across and ${formatLength(nb.y0, start.units)} to ${formatLength(nb.y1, start.units)} up; “left” and “up” are the lower left corner of the opening.`); }
    const then = intoWall(made.job, { ...rest, ...centered ? { centered } : {}, surface: next.id, opening: made.opening });
    return { ...then, said: [`${o.name} went from ${wall.name} to ${next.name}, with its inside, tile, trim and sealant. The tile of ${wall.name} is whole again there.`, ...then.said] };
  }
  const wall = start.surfaces.find(s => s.id === a.surface), { units } = start, f = (n: number) => formatLength(n, units), given = (k: 'left' | 'up' | 'width' | 'height' | 'depth') => a[k] === undefined ? undefined : mm(a[k], units, k), said: string[] = [];
  if (!wall) throw new ToolError(`There is no surface “${a.surface}”. ${listed(start.surfaces)}`);
  if (!!a.add === !!a.opening) throw new ToolError('Give “add” for something new, or “opening” for one that is there; not both.');
  const had = a.opening ? wall.openings.find(o => o.id === a.opening) : undefined, b = bounds([wall.outline]);
  if (a.opening && !had) throw new ToolError(`${wall.id} has no opening “${a.opening}”. ${listed(wall.openings)}`);
  if (a.remove) { if (!had) throw new ToolError('Say which “opening” to remove.'); const job = fillIn(start, wall.id, had.id); return { job, opening: null, said: [`${had.name} is taken out${job.surfaces.length < start.surfaces.length ? ', with its inside' : ''}.`] }; }
  const try_ = <T>(what: () => T): T => { try { return what(); } catch (e) { throw new ToolError(`${(e as Error).message} ${wall.name} runs from ${f(b.x0)} to ${f(b.x1)} across and ${f(b.y0)} to ${f(b.y1)} up; “left” and “up” are the lower left corner of the opening.`); } };
  let job = start, id = a.opening ?? '';
  const place = (w: number, x: number | undefined, y: number | undefined): [number, number] => [a.centered ? (b.x0 + b.x1 - w) / 2 : x ?? NaN, y ?? NaN];
  if (a.add) {
    const kind = a.add, usual = usualSize(kind, units), w = given('width') ?? usual.width, h = kind === 'valve' ? w : given('height') ?? usual.height, [x, y] = place(w, given('left'), given('up') ?? (kind === 'door' ? b.y0 : undefined));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new ToolError('Say where: “left” (or “centered”: true) and “up”, to the lower left corner of the opening.');
    if (given('depth') && kind !== 'niche' && kind !== 'window') throw new ToolError(`depth: only a niche or window has one, not a ${kind}.`);
    const made = try_(() => fitIn(start, wall.id, kind, [x + w / 2, y + h / 2], { width: w, height: h, depth: given('depth') ?? usual.depth }, a.name)); ({ job } = made); id = made.opening;
    said.push(`Added ${id} to ${wall.id}${made.inside.length ? `, with its inside: ${made.inside.join(', ')}${job.layers.length > start.layers.length ? ', tiled like the wall (another tile there: lay_tile with these ids)' : ', still bare'}` : ''}.`, ...made.notes.filter(n => !/studs|deeper/.test(n)));
    if (['width', 'height', 'depth'].some(k => a[k as 'width'] === undefined)) said.push(`Sizes that were not given are our usual ones: ${f(w)} x ${f(h)}${usual.depth || given('depth') ? ` x ${f(given('depth') ?? usual.depth)} deep` : ''}. Tell the user.`);
  } else {
    const o = bounds([had!.outline]), round = had!.type === 'pipe', w = given('width') ?? o.x1 - o.x0, h = round ? w : given('height') ?? o.y1 - o.y0, [x, y] = place(w, given('left') ?? o.x0, given('up') ?? o.y0), depth = given('depth');
    if (a.name) job = { ...job, surfaces: job.surfaces.map(s => s === wall ? { ...s, openings: s.openings.map(q => q === had ? { ...q, name: a.name! } : q) } : s) };
    const now = job.surfaces.find(s => s.id === wall.id)!, is = readInside(job, now, now.openings.find(q => q.id === id)!), moved = Math.abs(w - o.x1 + o.x0) < 0.05 && Math.abs(h - o.y1 + o.y0) < 0.05;
    if (is === 'other' && moved && depth === undefined) job = { ...job, ...moveOpening(job, wall.id, id, [x - o.x0, y - o.y0]) };
    else {
      const next = try_(() => resize(job, wall.id, id, { x0: x, y0: y, x1: x + w, y1: y + h }, is && is !== 'other' ? depth : undefined)); job = next.job;
      if (next.unready) said.push('It is no longer a ready-made niche, which comes in its own size only.');
      if (next.loose) said.push('Its inside was drawn or measured by hand and keeps its size: change those surfaces with edit_job.');
      if (depth !== undefined && is === null) { if (had!.type !== 'niche' && had!.type !== 'window') throw new ToolError(`depth: only a niche or window has one, not a ${had!.type}.`); const deep = try_(() => hollowOut(job, wall.id, id, depth)); job = deep.job; said.push(`Built its inside: ${deep.inside.join(', ')}.`); }
    }
  }
  if (a.ready) {
    const x = readyChoice(a.ready, units), { p, i } = x;
    if (['width', 'height', 'depth', 'whole_tile'].some(k => a[k as 'width'] !== undefined)) throw new ToolError('A ready-made niche has its own size: leave width, height, depth and whole_tile away.');
    job = try_(() => setReady(job, catalog(), wall.id, id, x)); const r = READY_NICHES[p.id];
    said.push(`It is ready-made now: ${p.maker} ${itemName(p, i)}, item ${i.sku}, on the buying list. Its inside takes no board and no membrane; the hole in the board is ${flangeSize(x.ready).map(f).join(' x ')}. ${r.fix} ${r.note}${x.shelf ? ' Its shelf is not drawn.' : ''} (${r.source})`);
  } else if (a.ready === false) { job = byHand(job, wall.id, id); said.push('It is built on site.'); }
  if (a.whole_tile && job.surfaces.some(s => s.id === wall.id && s.openings.some(q => q.id === id && q.ready))) throw new ToolError('It is a ready-made niche, which has its own size. Move it to a joint with move_tile, opening_to_joint, or give ready: false.');
  if (a.whole_tile) {
    const l = job.layers.findLast((x): x is FieldLayer => x.type === 'field' && x.surface === wall.id && !x.region), middle = l && a.centered ? toWhole(job, l, id, { ...NEARBY, shift: [OFF_MIDDLE, NEARBY.shift[1]] }) : null, to = middle?.across ? middle : l && toWhole(job, l, id, NEARBY), other = to ? otherSize(job, wall.id, id) : '';
    const clear = !to && l ? clearNiche(job, wall.id, id) : null;
    if (clear) { job = cleanInside(resize(job, wall.id, id, clear.box).job, wall.id, id); said.push(`This tile has no joints a niche could end at. Put on the middle of a tile, in the nearest size that suits it: ${clear.now ? plural(clear.now, 'narrow piece') : 'no narrow piece'} on the wall in place of ${clear.was}.`); }
    else if (!to && l && !narrowOn(job, [wall.id])) said.push('whole_tile: this tile has no joints a niche could end at here, and nothing narrow is left round it, so the size is as given.');
    else if (!to) said.push(`whole_tile: ${l ? 'this tile has no straight rows, or no size that ends at joints fits here' : 'there is no field tile on this wall yet'}, so the size is as given.`);
    else { job = cleanInside(resize(job, wall.id, id, to.box).job, wall.id, id); said.push(`Sized for whole tile ${to.across && to.up ? to.turns ? 'on all sides, where rows are offset taking turns with cuts' : 'on all four sides' : to.across ? 'at its left and right only; no level joints fit' : 'above and below only; at its sides a joint would make it too wide for the studs or too narrow'}${other}.`); }
    const now = boxOf(job, wall.id, id), off = (now.x0 + now.x1 - b.x0 - b.x1) / 2;
    if (a.centered && Math.abs(off) > OFF_MIDDLE) said.unshift(`NOT CENTERED: whole_tile put its middle ${formatCut(Math.abs(off), units)} to the ${off > 0 ? 'right' : 'left'} of the middle of the wall, because ${to?.across ? 'the joints there are not alike on both sides of the middle' : 'that place leaves fewer narrow pieces'}. ${l ? middleFirst(job, l, id) : ''}`);
  }
  { const next = backOnGrid(job, wall.id, id); if (next.layers.some((l, i) => l !== job.layers[i])) { said.push('Its back goes on with the grid of the wall, so that the composition runs through it. For a start of its own there, use move_tile afterwards.'); job = next; } }
  { const at = facesOf(job, wall.id, id).filter(f => narrowOn(job, [f])); if (at.length) said.push(`Inside it narrow pieces are left on ${at.join(', ')}: another size, move_tile with “fewest” there, or stone in one piece.`); }
  const s = job.surfaces.find(x => x.id === wall.id)!, o = s.openings.find(x => x.id === id)!, box = bounds([o.outline]), is = readInside(job, s, o), depth = is && is !== 'other' ? is.depth : 0;
  said.push(`${o.name} (${id}) is ${f(box.x1 - box.x0)} wide and ${f(box.y1 - box.y0)} high${depth ? `, ${f(depth)} deep` : ''}. To the edges of the wall: ${distances(s, box).map(d => `${d.end} ${formatCut(d.length, units)}`).join(', ')}.`, ...framing(job, { width: box.x1 - box.x0, depth }));
  return { job, said, opening: id };
}

// ---- Seats and shelves ----
/** A bench or seat takes the tile of its wall. Where the maker keeps that off floors, its top gets the tile of the shower floor, or else a tile of the job that is made for it; without one the first line says so. */
function satOn(was: Job, made: { job: Job; said: string[] }): { job: Job; said: string[] } {
  const old = new Set(wallTileUnderfoot(was).flatMap(x => x.on.map(s => s.id))), bad = wallTileUnderfoot(made.job).flatMap(x => x.on.filter(s => s.type !== 'floor' && !/curb/i.test(s.id) && !old.has(s.id)).map(on => ({ tile: x.tile, on }))); if (!bad.length) return made;
  let { job } = made; const names = bad.map(x => x.on.id), wet = bad.some(x => x.on.wet), fields = (floor: boolean) => job.layers.filter((l): l is FieldLayer => l.type === 'field' && !l.region && (job.surfaces.find(s => s.id === l.surface)?.type === 'floor') === floor);
  const under = [...fields(true).filter(l => job.surfaces.find(s => s.id === l.surface)!.wet), ...fields(true), ...fields(false)].map(l => ({ l, m: job.materials.find(m => m.id === l.material)! })).find(({ m }) => m.floors === 'yes' && (!wet || m.wetAreas !== 'no'));
  const why = `${bad[0].tile.name} is for walls only`;
  if (!under) return { job, said: [`NOT YET TILE TO SIT ON: ${why}, and it lies on ${names.join(', ')}. No tile laid in this job is named by its maker for floors: find_products with "suits": ${wet ? '["wet", "floors"]' : '["floors"]'}, then lay_tile with {"surfaces": ${JSON.stringify(names)}, "tile": {"product": …, "item": …}}; or one piece of stone.`, ...made.said] };
  try { for (const { on } of bad) { const l = under.l; job = cover(job, job.surfaces.find(s => s.id === on.id)!, under.m, { grout: l.grout, joint: l.joint, ...l.mortar ? { mortar: l.mortar } : {}, pattern: l.pattern.type }).job; } } catch (e) { return { job: made.job, said: [`NOT YET TILE TO SIT ON: ${why}, and it lies on ${names.join(', ')}. ${under.m.name} could not be laid there: ${(e as Error).message}`, ...made.said] }; }
  return { job, said: [`${why}, so ${names.join(', ')} got ${under.m.name}, which its maker allows on floors. Another: lay_tile there.`, ...made.said.map(t => t.replace(/^Tiled like the wall/, 'Its other faces are tiled like the wall'))] };
}
/** Glass that is drawn though the glass door was left out, with the calls that take it away. */
function stillGlass(job: Job): string[] {
  const own = job.things.filter(t => ['glass', 'glass-door', 'glass-slider'].includes(t.kind)), made = madePanes(job).length ? madeGlass(job).filter(o => o.typed) : [];
  return [...own.length ? [`STILL DRAWN: ${own.map(t => `${t.name} (${t.id})`).join(', ')}, which this tool did not draw. If no glass goes there: edit_job with {"changes": [${own.map(t => `{"at": "things/${t.id}", "remove": true}`).join(', ')}]}. For one picture without it: look with leave_out: ["glass"].`] : [],
    ...made.length ? [`STILL DRAWN: glass made to measure at ${made.map(o => o.id).join(', ')}. If no glass goes there: shower_glass with {"openings": [${made.map(o => `{"opening": "${o.id}", "stands": "none"}`).join(', ')}]}.`] : []];
}
/** A grab bar that hung there before the seat and is far from it now, with the call that hangs it beside the seat. Nothing is moved by itself: where the wood is in the wall only a person knows. */
function barsAway(job: Job): string[] {
  const reach = seatReach(job), walls = job.surfaces.filter(s => s.wet && s.type === 'wall'), f = (n: number) => formatLength(n, job.units);
  return grabBars(job).flatMap(({ thing: t }) => {
    const now = reach.find(r => r.name === t.name)?.aside, best = barAtSeat(job, t.id, walls), to = best?.job.things.find(x => x.id === t.id); if (now === undefined || !best || !to || now - best.aside < inches(6)) return [];
    return [`GRAB BAR NOT MOVED: ${t.name} (${t.id}) hangs ${f(now)} from ${best.seat.name}. If it is to help whoever sits there, hang it on ${best.wall.name}, ${f(best.aside)} beside the seat: edit_job with {"changes": [{"at": "things/${t.id}", "set": {"at": {"x": "${to.at.x} mm", "y": "${to.at.y} mm", "z": "${to.at.z} mm"}, "turnDeg": ${to.turnDeg}}}]}. The solid wood behind it has to be there too: ask.`];
  });
}
/** What somebody on the new seat cannot reach, with the calls that bring it there. */
function seatedReach(job: Job): string[] { const said = reachWords(job); return said.length ? [`${said[0]} A valve, hand shower or bar moves with edit_job (at things/<id>: ${job.things.filter(t => t.kind === 'shower-valve' || t.kind === 'hand-shower' || t.part && job.parts.some(p => p.id === t.part && p.fixture?.slot === 'grab-bar')).map(t => t.id).join(', ') || 'none is drawn'}), then choose_fixtures again moves its hole along.`] : []; }
type InCorner = { surface?: string; add?: SeatKind | 'shelf' | 'bench'; depth?: string | number; corner?: 'left' | 'right'; niche?: string; change?: string; remove?: string; side?: string | number; up?: string | number; on_floor?: boolean; thickness?: string | number; product?: string; item?: string };
/** Puts a corner seat, footrest or metal shelf in, changes a seat, or takes one out. */
export function inCorner(start: Job, a: InCorner): { job: Job; said: string[] } {
  const { units } = start, f = (n: number) => formatLength(n, units), size = (k: 'side' | 'up' | 'thickness' | 'depth') => a[k] === undefined ? undefined : mm(a[k], units, k), try_ = <T>(what: () => T): T => { try { return what(); } catch (e) { throw new ToolError((e as Error).message); } };
  const there = () => { const all = [...benchesIn(start).map(b => `${b.ids[0]} (${b.name})`), ...seatsIn(start).map(s => `${s.ids[0]} (${s.name})`), ...shelvesIn(start).map(t => `${t.id} (${t.name})`)]; return all.length ? `There are: ${all.join(', ')}.` : 'There are none yet.'; };
  if ([a.add, a.change, a.remove].filter(Boolean).length !== 1) throw new ToolError(`Give one of “add”, “change” or “remove”. ${there()}`);
  const bench = benchAt(start, a.remove ?? a.change ?? '');
  if (a.add === 'bench' || bench) {
    if (a.remove) { const made = try_(() => takeBench(start, a.remove!)); return { job: made.job, said: [`${bench!.name} is taken out. Walls and floor go on to the corner again, with their tile.`, ...made.notes] }; }
    if (a.side !== undefined || a.corner || a.niche || a.thickness !== undefined || a.product || a.item) throw new ToolError('A bench along a wall takes “surface”, “depth” (out from the wall) and “up” (its front edge over the floor), and stands on the floor. “side”, “corner”, “thickness”, “product” and “item” belong to a corner seat or shelf.');
    if (a.add && !start.surfaces.some(s => s.id === a.surface)) throw new ToolError(`Say which wall the bench goes along, as “surface”. ${listed(start.surfaces.filter(s => s.type === 'wall'))}`);
    const given = { ...size('depth') === undefined ? {} : { depth: size('depth')! }, ...size('up') === undefined ? {} : { up: size('up')! } }, made = try_(() => a.add ? addBench(start, a.surface!, given) : resizeBench(start, a.change!, given)), is = benchAt(made.job, made.made[0])!, own = usualBench(units);
    return { job: made.job, said: [`${a.add ? 'Added' : 'Changed'} ${is.name} along ${is.wall.name}: ${made.made.join(', ')}. ${f(is.to - is.from)} long, ${f(is.depth)} deep, front edge ${f(is.up)} above the floor.`, made.job.layers.some(l => made.made.includes(l.surface)) ? `${a.add ? 'Tiled like the wall' : 'Its tile was started anew for its size'} (another tile there: lay_tile with these ids).` : 'Still bare: there is no tile on this wall yet.', ...made.notes, ...a.add && (a.depth === undefined || a.up === undefined) ? [`Sizes that were not given are our usual ones (${f(own.depth)} deep, ${f(own.up)} up). Tell the user.`] : [], ...(start.choices?.length ?? 0) > 1 ? ['Only the open design has changed. For the others open each one with choices and do the same there.'] : []] };
  }
  if (a.depth !== undefined) throw new ToolError('“depth” is for a bench along a wall. A corner seat has “side”.');
  if (a.remove) {
    const seat = start.surfaces.some(s => s.id === a.remove) && readSeat(start, a.remove); if (seat) return { job: try_(() => takeSeat(start, a.remove!)), said: [`${seat.name} is taken out. The walls${seat.size.thick ? '' : ' and the floor'} are whole again, with their tile.`] };
    if (shelvesIn(start).some(t => t.id === a.remove)) return { job: takeShelf(start, a.remove), said: ['The shelf is taken out, and off the buying list.'] };
    throw new ToolError(`remove: “${a.remove}” is no bench, corner seat, footrest or shelf. ${there()}`);
  }
  const given = { ...size('side') === undefined ? {} : { leg: size('side')! }, ...size('up') === undefined ? {} : { up: size('up')! }, ...a.on_floor ? { thick: 0 } : size('thickness') === undefined ? {} : { thick: size('thickness')! } };
  if (a.on_floor && a.thickness !== undefined) throw new ToolError('Give “thickness” for one that hangs, or “on_floor”: true; not both.');
  if (a.add === 'shelf') {
    const wall = start.surfaces.find(s => s.id === a.surface); if (!wall) throw new ToolError(`There is no surface “${a.surface ?? ''}”. ${listed(start.surfaces)}`);
    if (!!a.corner === !!a.niche) throw new ToolError('Say where the shelf goes: “corner” left or right, or “niche” with the id of an opening.');
    if (a.side !== undefined || a.thickness !== undefined || a.on_floor) throw new ToolError('A shelf has its own size: leave side, thickness and on_floor away.');
    const all = shelfChoices(catalog(), a.niche ? 'niche' : 'corner'), tight = (s: string) => s.replace(/\s+/g, '').toLowerCase(), one = all.find(x => (!a.product || x.p.id === a.product) && (!a.item || tight(x.i.sku ?? '') === tight(a.item)));
    if (!one) throw new ToolError(`No such shelf for ${a.niche ? 'a niche' : 'a corner'}. Products: ${[...new Set(all.map(x => x.p.id))].join(', ')}. Items, for the last part of the number: ${[...new Set(all.map(x => `${designOf(x.i).design} ${x.i.sku!.split(' ')[1]}`))].join(', ')}, then the finish ${[...new Set(all.map(x => `${designOf(x.i).finish} ${x.i.sku!.split(' ')[2]}`))].join(', ')}; such as ${all[0].i.sku}.`);
    const made = try_(() => addShelf(start, catalog(), { surface: wall.id, at: a.niche ? { opening: a.niche } : a.corner!, up: size('up') }, one));
    return { job: made.job, said: [`Added ${made.thing}: ${shelfName(one)}, item ${one.i.sku}, on the buying list. ${made.job.parts.find(p => p.sku === one.i.sku)!.note}.`, ...made.notes, ...a.item ? [] : ['No “item” was given, so this is only the first one: choose the design and finish that go with the fixtures.'], ...a.up === undefined && !a.niche ? [`The height, ${f(usualUp(start))} above the foot of the wall, is ours to start from: ask how tall the users are.`] : []] };
  }
  const wanted = a.product ?? a.item, tightly = (s: string) => s.replace(/\s+/g, '').toLowerCase(), offered = wanted && a.product !== 'built' ? seatChoices(catalog()) : [], ready = offered.find(x => (!a.product || x.p.id === a.product) && (!a.item || tightly(x.ready.item) === tightly(a.item)));
  if (a.product === 'built' && !a.change) throw new ToolError('“built” turns a ready-made seat that is there into one built on site: give its surface as “change”.');
  if (wanted && a.product !== 'built') {
    if (a.add === 'footrest') throw new ToolError('No ready-made footrest is in the catalog: leave product and item away and it is built.');
    if (!ready) throw new ToolError(`No such ready-made corner seat. There are: ${offered.map(x => `${x.p.id} “${x.ready.item}” (${f(x.leg)} along each wall, ${x.up === null ? 'hangs' : `${f(x.up)} high`})`).join(', ')}.`);
    if (a.side !== undefined || a.thickness !== undefined || a.on_floor || a.up !== undefined && ready.up !== null) throw new ToolError(`A ready-made seat has its own size: leave side, thickness and on_floor away${ready.up === null ? '' : ', and up too, because this one stands on the floor'}.`);
  }
  const made = a.change && a.product === 'built' ? try_(() => { const built = setSeat(start, catalog(), a.change!, null); return Object.keys(given).length ? resizeSeat(built.job, built.made[0], given) : built; }) : a.change && ready ? try_(() => { const set = setSeat(start, catalog(), a.change!, ready); return given.up === undefined ? set : { ...set, job: resizeSeat(set.job, set.made[0], given).job }; }) : a.change ? try_(() => resizeSeat(start, a.change!, given)) : (() => {
    const wall = start.surfaces.find(s => s.id === a.surface); if (!wall) throw new ToolError(`There is no surface “${a.surface ?? ''}”. ${listed(start.surfaces)}`);
    if (!a.corner) throw new ToolError('Say which “corner” of the wall, seen from inside: left or right.');
    return try_(() => ready ? addReadySeat(start, catalog(), wall.id, a.corner!, ready, given.up) : addSeat(start, wall.id, a.corner!, a.add as SeatKind, given));
  })(), is = readSeat(made.job, made.made[0])!, usual = usualSeat(is.kind, units);
  return { job: made.job, said: [`${a.change ? 'Changed' : 'Added'} ${is.name}: ${made.made.join(', ')}. ${f(is.size.leg)} along each wall, front edge ${f(is.size.up)} above the floor, ${is.size.thick ? `hanging, ${f(is.size.thick)} thick` : 'standing on the floor'}.`, made.job.layers.some(l => made.made.includes(l.surface)) ? `${a.change && made.made.some((id, i) => made.job.layers.some(l => l.type === 'field' && l.surface === id && start.layers.some(o => o.type === 'field' && o.surface === (readSeat(start, a.change!)?.ids[i] ?? '') && o.material === l.material))) ? 'It keeps the tile it had, started anew for its size' : 'Tiled like the wall'} (another tile there: lay_tile with these ids).` : 'Still bare: there is no tile on this wall yet.', ...made.notes,
    ...is.ready ? [`Ready-made, on the buying list: ${is.ready.product}, ${is.ready.item}. (${READY_SEATS[is.ready.product].source})`] : a.change && readSeat(start, a.change)?.ready ? ['It is built on site now, and the ready-made one is off the buying list.'] : [],
    ...ready && !a.item ? [`No “item” was given, so this is the smallest. ${ready.p.maker} has: ${offered.filter(x => x.p === ready.p).map(x => `“${x.ready.item}” (${f(x.leg)} along each wall)`).join(', ')}.`] : [],
    ...a.add && !ready && (a.side === undefined || a.up === undefined) ? [`Sizes that were not given are our usual ones (${f(usual.leg)} along each wall, ${f(usual.up)} up). Tell the user.`] : []] };
}

// ---- The price ----
type PriceArgs = Partial<Pick<Offer, 'markupPercent' | 'taxPercent' | 'taxOn' | 'depositPercent' | 'validDays' | 'itemized' | 'from' | 'excludes' | 'terms'>> & { materials?: boolean; labor?: { text?: string; of?: WorkOf; count?: number; per?: Labor['per']; rate?: number | null; optional?: boolean; remove?: boolean }[]; amounts?: { text: string; amount?: number; optional?: boolean; remove?: boolean }[] };
/** Changes the offer. A line is found by its words, or else by what it counts when there is only one such line. */
export function setPrice(offer: Offer, { labor = [], amounts = [], ...rest }: PriceArgs, units: Units): Offer {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  let work = [...offer.labor], lines = [...offer.lines];
  for (const { remove, ...x } of labor) {
    if (!x.text && (!x.of || x.of === 'typed')) throw new ToolError('labor: give “text”, or “of” for work that is counted in the drawing.');
    const named = x.text ? work.find(l => same(l.text, x.text!)) : undefined, counted = work.filter(l => x.of && x.of !== 'typed' && l.of === x.of), old = named ?? (counted.length === 1 ? counted[0] : undefined);
    if (remove) { if (!old) throw new ToolError(`labor: there is no line “${x.text ?? x.of}”. There are: ${work.map(l => l.text).join(', ') || 'none'}.`); work = work.filter(l => l !== old); continue; }
    const given = Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)), of = x.of ?? old?.of ?? 'typed', changed = old && of !== old.of, next: Labor = { id: old?.id ?? newId(x.text ?? WORK_WORDS[of], work.map(l => l.id)), text: old?.text ?? x.text ?? WORK_WORDS[of], count: old?.count ?? 1, per: old && !changed ? old.per : usualUnit(of, units), rate: old?.rate ?? null, optional: old?.optional ?? false, ...given, of };
    if (!(WORK_UNITS[of] as readonly string[]).includes(next.per)) throw new ToolError(`labor, ${next.text}: ${of} is counted by ${WORK_UNITS[of].map(u => `${u} (${PER_WORDS[u]})`).join(' or ')}, not by ${next.per}. For another unit use of: “typed” with a count.`);
    work = old ? work.map(l => l === old ? next : l) : [...work, next];
  }
  for (const { remove, ...x } of amounts) {
    const old = lines.find(l => same(l.text, x.text));
    if (remove) { if (!old) throw new ToolError(`amounts: there is no line “${x.text}”. There are: ${lines.map(l => l.text).join(', ') || 'none'}.`); lines = lines.filter(l => l !== old); continue; }
    if (!old && x.amount === undefined) throw new ToolError(`amounts, ${x.text}: “amount” is missing.`);
    const next = { id: old?.id ?? newId(x.text, lines.map(l => l.id)), text: x.text, amount: x.amount ?? old!.amount, optional: x.optional ?? old?.optional ?? false };
    lines = old ? lines.map(l => l === old ? next : l) : [...lines, next];
  }
  return { ...offer, ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)), labor: work, lines, showPrice: true };
}

// ---- The catalog ----
const itemLine = (i: Item, tile = false) => `${i.sku ? `item ${i.sku}` : 'no item number found'}: ${i.name}${i.size ? `, ${i.size.filter(Boolean).join(' x ')}` : ''}${i.thickness ? `, ${i.thickness} ${'high or thick'}` : ''}${i.color ? `, ${i.color}` : i.size && tile ? ', name says no color' : ''}${i.pack.area || (i.pack.pieces ?? 1) > 1 || i.pack.kg || i.pack.litres ? `, per ${i.pack.kind}: ${[i.pack.pieces && `${i.pack.pieces} pieces`, i.pack.area, i.pack.kg && `${i.pack.kg} kg`, i.pack.litres && `${i.pack.litres} litres`].filter(Boolean).join(', ')}` : ''}`;
/** Why a tile cannot be laid in the drawing. */
/** What was decided about an entrance without a curb, in the fields of the job. */
function withEntrance(job: Job, e?: { floor?: Exclude<Entry['floor'], null> | 'open'; agreed?: string; membrane?: string | number }): Job {
  if (!e) return job;
  if (!job.entry && !bases(job).some(b => b.curbless)) throw new ToolError('“entrance” is for a shower without a curb, and this job has none.');
  const had: Entry = job.entry ?? { floor: null, note: '', membrane: null }, far = e.membrane === undefined ? had.membrane : e.membrane === 'open' ? null : e.membrane === 'whole' ? 'whole' : mm(e.membrane, job.units, 'membrane');
  if (typeof far === 'number' && far < 1) throw new ToolError('How far the membrane runs must be more than zero; use “open” while it is not decided.');
  const next: Entry = { floor: e.floor === undefined ? had.floor : e.floor === 'open' ? null : e.floor, note: e.agreed ?? had.note, membrane: far };
  return { ...job, entry: next.floor || next.note || next.membrane !== null ? next : undefined };
}
/** What a shower without a curb leaves open at its entrance, each point on a line. */
const entranceSaid = (job: Job): string => { const all = bases(job).flatMap(b => b.curbless ? curblessWords(b.curbless, v => formatCut(v, job.units)) : []); return all.length ? `\n\nENTRANCE WITHOUT A CURB, to settle with the user and whoever frames the floor:\n${all.map(x => `- ${x}`).join('\n')}\nWhat they decide goes into “entrance” of build_up.` : ''; };
const undrawn = (p: Product) => `${p.name} cannot be drawn. ${whyNotLaid(p, p.items[0])}. use_product counts it by the ${p.kind === 'mosaic' ? 'sheet' : 'piece'}.${drawnLike(p)}`;
/** Tile of the same shape that can be drawn, for whoever asked for one that cannot. */
function drawnLike(p: Product): string {
  const shape = ([[/fish scale|scallop|\bfan\b/i, 'fish-scale'], [/picket/i, 'picket'], [/arabesque|lantern/i, 'lantern'], [/herringbone/i, 'herringbone'], [/chevron/i, 'chevron'], [/basket ?weave/i, 'basketweave'], [/octagon/i, 'octagon-dot'], [/\bcubes?\b/i, 'cubes']] as const).find(([is]) => is.test(p.name))?.[1]; if (!shape) return '';
  const like = catalog().products.filter(x => x !== p && x.shape === 'other' && x.items[0] && (l => l && (l.laidAs?.pattern ?? l.shape) === shape)(layingOf(x, x.items[0]))), same = [...like.filter(x => x.maker === p.maker), ...like.filter(x => x.maker !== p.maker)];
  return same.length ? ` Of this shape ${same.length === 1 ? 'one' : same.length} can be drawn: ${same.slice(0, 3).map(x => x.id).join(', ')}${same.length > 3 ? ', …' : ''}.` : '';
}
/** Whether a tile is one that can only be counted: said wherever it is offered. */
const onlyCounted = (p: Product, i = p.items[0]): boolean => (p.kind === 'tile' || p.kind === 'mosaic') && p.shape === 'other' && !!i && !layingOf(p, i);
/** How a mosaic or shaped tile is laid, for those that are neither square, oblong nor a plain hexagon. */
const laidLike = (p: Product, items: Item[]): string[] => {
  if (p.shape !== 'other' || p.kind !== 'tile' && p.kind !== 'mosaic' || !items[0]) return [];
  const l = layingOf(p, items[0]); return [l ? `  Laid as ${patternWords({ type: l.laidAs?.pattern ?? l.shape, ...l.laidAs?.pattern === 'running-bond' ? { offset: 0.5 } : {} } as Pattern).toLowerCase()}, by lay_tile without a pattern.${l.said.map(s => ` ${s}.`).join('')}${mateOf(catalog().products, p) ? ` Its other half is ${mateOf(catalog().products, p)!.id}: taking one puts both into the job, in two colors that change_look can change one by one.` : ''}` : `  Not drawn: ${undrawn(p)}`];
};
/** What a tile is made to look like, which is all a program can know before it sees the drawing. */
const drawnAs = (p: Product, items: Item[]): string[] => { const l = items[0] && tileLookOf(p, items[0]); return l ? [`  Drawn as ${TILE_KINDS[l.kind].toLowerCase()}, ${Math.round(l.variation * 10) / 10}% lighter or darker from piece to piece. ${l.motif ? `On its face our own pattern, not the maker’s: ${motifWords({ shape: p.shape === 'hexagon' ? 'hexagon' : 'rectangle', size: (items[0].size ?? ['8 in', '8 in']).map(s => lengthMm(s ?? items[0].size![0])) as [number, number], motif: l.motif })}. ` : l.standIn ? 'It is sold with a pattern that is not drawn. ' : ''}${LIKENESS}`] : []; };
const SAY = { yes: 'yes', no: 'NO', unknown: 'not stated' } as const;
/** The items of a product, each color or finish once with its numbers behind it. */
function itemRows(items: Item[], tile: boolean): string[] {
  const parts = (i: Item) => { const at = i.name.indexOf(', '); return at < 0 ? [i.name, ''] : [i.name.slice(0, at), i.name.slice(at + 2)]; };
  return [...Map.groupBy(items, i => JSON.stringify([parts(i)[0], i.color, i.size, i.pack]))].flatMap(([, of]) => {
    if (of.length < 3 || !of.every(i => i.sku && parts(i)[1])) return of.map(i => `  - ${itemLine(i, tile)}`);
    const [first] = of, same = of.every(i => i.thickness === first.thickness), head = itemLine({ ...first, sku: null, name: parts(first)[0], thickness: same ? first.thickness : null }, tile).replace(/^no item number found: /, '');
    return [`  - ${head}: ${of.map(i => `item ${i.sku} (${parts(i)[1]}${same || !i.thickness ? '' : `, ${i.thickness} high or thick`})`).join('; ')}`];
  });
}
/** All that is known of a product, for the one that is chosen. */
function productText(p: Product, items: Item[], most: number): string {
  return [`${p.id}: ${p.maker} ${p.name} (${KIND_NAMES[p.kind]}). ${p.about}`, `  Wet areas: ${SAY[p.wet]}. Floors: ${SAY[p.floors]}. Outdoors: ${SAY[p.exterior]}.${p.showerFloor ? ` Shower floors: ${SAY[p.showerFloor]}.` : ''}${p.dcof === null ? '' : ` Wet DCOF ${p.dcof}.`}${p.joint ? ` Joints ${p.joint.join(' to ')}.` : ''}`, ...steamLine(p.id) ? [`  Steam showers: ${steamLine(p.id)}`] : [],
    ...p.facts.map(f => `  ${f.label}: ${f.value}`), ...p.coverage.length ? ['  Coverage of one pack:', ...p.coverage.map(c => `    “${c.how}”: ${c.least === c.most ? c.least : `${c.least} to ${c.most}`}`)] : [],
    ...p.goesWith.map(g => `  ${g.must ? 'NEEDS' : 'Goes with'} ${g.what}${g.why ? `: ${g.why}` : ''}`), ...drawnAs(p, items), ...laidLike(p, items), ...itemRows(items.slice(0, most), p.kind === 'tile' || p.kind === 'mosaic'), ...items.length > most ? [`  - and ${items.length - most} more: add words such as a color, size or finish`] : [],
    ...sourcesOf(catalog(), p).map(({ source: s, pages }) => `  Read on ${s.read}: ${s.title}${s.dated ? ` (${s.dated})` : ''}${pages.length ? s.by === 'own' ? `, ${pages.join(', ')}` : `, page ${pages.join(', ')}` : ''}${s.by === 'own' ? ', a list the user brought' : `, ${s.url}`}`)].join('\n');
}
/** A tile in a list, in one line: every color with its look on screen, the sizes and the thickness once each. Its name is left out where the id says the same. */
function tileLine({ product: p, items }: Found): string {
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), once = (all: (string | null | undefined)[]) => [...new Set(all.filter((x): x is string => !!x))], some = (all: string[], most: number) => `${all.slice(0, most).join(', ')}${all.length > most ? ` and ${all.length - most} more` : ''}`;
  const cut = (i: Item) => { const at = i.name.indexOf(', '); return at < 0 ? [i.name, ''] : [i.name.slice(0, at), i.name.slice(at + 2)]; }, colors = once(items.map(i => `${cut(i)[0]}${i.color ? ` ${i.color}` : ''}`)), sizes = once(items.map(i => cut(i)[1] || i.size?.filter(Boolean).join(' x '))), thick = once(items.map(i => i.thickness));
  return `- ${p.id}${slug(`${p.maker} ${p.name}`) === p.id ? '' : ` (${p.maker} ${p.name})`}: ${some(colors, 8)}${sizes.length ? `; ${some(sizes, 6)}` : ''}${thick.length ? `; ${some(thick, 3)} thick` : ''}${onlyCounted(p, items[0]) ? '; NOT DRAWN, only counted' : ''}`;
}
/** The one item that is meant by a product and an item number, or by enough words. */
function chosen(product: string, item?: string): { p: Product; i: Item } {
  const all = catalog().products, tight = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ''), p = all.find(x => x.id === product);
  if (!p) { const near = findProducts(catalog(), { text: product }).slice(0, 5); throw new ToolError(`There is no product “${product}” in the catalog. ${near.length ? `Close to it: ${near.map(f => f.product.id).join(', ')}.` : 'Search with find_products.'} If it is the id of a tile or grout that the job has already, give the id alone, as text and not as {"product": …}.`); }
  if (item === undefined && p.items.length === 1) return { p, i: p.items[0] };
  const fits = item === undefined ? p.items : p.items.filter(i => i.sku !== null && tight(i.sku) === tight(item)), named = fits.length ? fits : p.items.filter(i => tight(i.name) === tight(item!)), begins = named.length ? named : p.items.filter(i => tight(i.name).startsWith(tight(item!))) /* “Black, 1.5” is not “Arctic White Black, 1.5” */, found = begins.length === 1 ? begins : named.length ? named : findProducts({ products: [p], sources: new Map() }, { text: item })[0]?.items ?? [];
  if (found.length !== 1) throw new ToolError(`${p.name}: ${item === undefined ? 'say which “item”' : found.length ? `“${item}” fits ${found.length} items` : `there is no item “${item}”`}. ${found.length || item === undefined ? '' : 'It has: '}${(found.length ? found : p.items).slice(0, 12).map(i => itemLine(i)).join('; ')}`);
  return { p, i: found[0] };
}

const chosenProduct = (id: string, text?: string): Found => { const p = catalog().products.find(x => x.id === id); if (!p) return chosen(id) as never; return text ? findProducts({ ...catalog(), products: [p] }, { text })[0] ?? { product: p, items: p.items } : { product: p, items: p.items }; };
const needs = (p: Product): string => p.goesWith.length ? `\n${p.goesWith.map(g => `${g.must ? 'It needs' : 'It goes with'} ${g.what}${g.why ? `: ${g.why}` : ''}`).join('\n')}` : '';

/** A place on a sheet of a plan. */
const planPoint = z.array(z.number()).length(2);
// ---- The tools ----
export function makeTools({ client, eyes, open }: { client: Client; eyes: Eyes; /** Opens the app in the user's browser. Where there is none, it returns words that say where the app is. */ open: (hash: string) => unknown }): Tool[] {
  const openApp = (hash: string, words: string): string => { const said = open(hash); return typeof said === 'string' ? said : words; };
  /** What this caller changed, to take back: the job before it, and what it was then. */
  const done = new Map<string, { before: string; after: string }[]>();
  /** By job: the name or note of a design that a change has just made untrue, for the end of that answer. */
  const untrue = new Map<string, string>();
  /** What is kept of the user's kiln, blank before they said anything. */
  const myKiln = async (): Promise<{ my: MyKiln; rev: string }> => { const { text, rev } = await client.shared('kiln'); try { return { my: text === null ? newMyKiln() : readMyKiln(text), rev }; } catch (e) { throw new ToolError((e as Error).message); } };
  const known = async (id: string) => { try { return await client.read(id); } catch (e) { if (e instanceof Refused && (e.status === 404 || e.status === 400)) throw new ToolError(`${e.message} ${listed(await client.list())}`); throw e; } };
  /** Makes a change on the job as it is now, also when the user changed it a moment ago. */
  async function change<T>(id: string, how: (job: Job) => { job: Job; more: T }): Promise<{ job: Job; more: T; changes: string[] }> {
    for (let i = 0; ; i++) {
      const { text, rev } = await known(id), was = readJob(text);
      let made: { job: Job; more: T }, next: string, kept: ReturnType<typeof keepDoors>;
      try { made = how(was); made = { ...made, job: layersNamedNow(was, namedNow(was, withRecipesLeft((kept = keepDoors(was, settle(was, made.job))).job))) }; next = writeJob({ ...made.job, history: recordSave(was.history, was, made.job, new Date().toISOString()) }); }
      catch (e) { throw e instanceof ToolError ? e : new ToolError(`Nothing was changed. ${(e as Error).message}`); }
      try {
        const { rev: after } = await client.write(id, next, rev);
        if (after !== rev) done.set(id, [...(done.get(id) ?? []).slice(-49), { before: text, after }]);
        const old = staleName(was, made.job); if (old || kept.said.length) untrue.set(id, [...kept.said.map(t => `DOORWAY: ${t}`), ...old ? [old] : []].join('\n'));
        return { job: readJob(next), more: made.more, changes: describeChanges(was, made.job) };
      } catch (e) { if (!(e instanceof Refused) || e.status !== 409 || i > 4) throw e; }
    }
  }
  /** An answer that sizes are cut or ordered by, headed by what has to be taped first. */
  const held = (job: Job, say: (job: Job) => string) => `${tapeFirst(job) ? `TO SETTLE: ${tapeFirst(job)}\n\n` : ''}${say(job)}`;
  const told = (changes: string[]) => changes.length ? `Changed:\n${changes.slice(0, 14).map(c => `- ${c}`).join('\n')}${changes.length > 14 ? `\n- and ${changes.length - 14} more` : ''}` : 'That changed nothing.';
  const library = async () => { const { text } = await client.shared('materials'); try { return text === null ? [] : readMaterials(text); } catch (e) { throw new ToolError(`The user’s library cannot be read. ${(e as Error).message}`); } };
  const opened = (job: Job, id: string) => { try { return openChoice(job, [...letters(job.choices ?? [])].find(([x, l]) => x === id || l === id.toUpperCase())?.[0] ?? id); } catch (e) { throw new ToolError((e as Error).message); } };
  const jobId = z.string().describe('Id of the job');

  const tool = <S extends z.ZodRawShape>(name: string, title: string, about: string, shape: S, run: (a: z.infer<z.ZodObject<S>>) => Promise<Reply>, reads = false): Tool => ({ name, title, about, input: takeSynonyms(z.strictObject(shape) as unknown as z.ZodObject, reads), reads, run: async a => { const said = await run(a), id = (a as { job?: string }).job ?? '', old = untrue.get(id); untrue.delete(id); return old ? { ...said, text: `${said.text}\n${old}` } : said; } });
  /** With several designs each has a picture on the proposal: one from the 3D view where no realistic one was kept. */
  const proposal = async (job: Job, day: string) => {
    const of = offered(job);
    if (of.length > 1) for (const d of of) if (!d.picture && d.job.layers.length) d.picture = await eyes.look(writeJob(d.job), { what: '3d', view: d.job.views[0]?.id, width: 1080, height: 720 }).then(s => `data:image/jpeg;base64,${s.jpeg.toString('base64')}`, () => undefined);
    return proposalHtml(job, day, of, !!lateNow(job, catalog()));
  };
  return [
    tool('design_guide', 'How to design with tile', 'Read this once before the first design: how to find one idea for a space, choose shape, tones and scale, where the eye goes, when to stop, what failed and why, and six compositions that worked, with their calls. With “place” and “wish” it also tells what people said of the designs before that are nearest to it, and how little stands behind that: ask for it again for every new client.', {
      place: z.string().optional().describe('Such as shower, tub, kitchen, fireplace, entry'), wish: z.string().optional().describe('The client’s own words: colors, patterns, feeling'), only_said: z.boolean().optional().describe('true: only what people said before, without the guide'),
    }, async ({ place, wish, only_said }) => {
      const asked = place !== undefined || wish !== undefined || only_said, liked: Taste[] = [], { text: chosen } = asked ? await client.shared('learning') : { text: null }, learn = chosen === null ? ALL_LEARNING : readLearning(chosen);
      if (asked && learn.on) for (const j of await client.list()) if (!learn.forgotten.includes(j.id)) try { const { text } = await client.read(j.id); if (mayTell(text)) liked.push(...tastesOf(readJob(text)).map(t => ({ ...t, id: t.id.replace(/^[^/]*/, j.id) }))); } catch { /* one that cannot be read says nothing */ }
      return { text: [...asked ? [tasteWords([...OWNER_TASTE, ...liked], place ?? '', wish ?? '') + (learn.on ? '' : '\nThe user switched learning from customers off: what customers of this folder said is not in this.')] : [], ...only_said ? [] : [readFileSync(GUIDE, 'utf8')]].join('\n\n') };
    }, true),

    tool('list_jobs', 'List jobs', 'Lists the tile jobs on this PC, newest first, with where each stands with its client (waiting for an answer, changes wanted, approved, changed since, finished) and what is not paid, and the finished samples a job can start from.', {}, async () => {
      const jobs = await client.list(), now = dayOf(new Date());
      // One after the other: an approved job is laid out for it, once for each change.
      for (const j of jobs) if (j.stand === undefined && !j.problem) j.stand = await client.stand(j.id).catch(() => null);
      return { text: `${jobs.length ? jobs.map(j => `- ${j.id}: “${j.name}”${j.client ? ` for ${j.client}` : ''}, ${plural(j.surfaces, 'surface')}, changed ${j.at.slice(0, 16).replace('T', ' ')} UTC${j.problem ? `. Cannot be opened: ${j.problem}` : ''}${j.stand ? `. ${standWords(j.stand, now)}` : ''}${j.owed.map(o => `. Invoice ${o.invoice}: ${money(o.amount, o.currency)} not paid${o.due ? `, due ${o.due}${o.due < dayOf(new Date()) ? ', LATE' : ''}` : ''}`).join('')}${j.coming.map(o => `. Order ${o.number} to ${o.to}: ${o.sent ? `${plural(o.lines, 'line')} still to come` : 'not sent yet'}${o.need ? `, needed by ${o.need}${o.need < dayOf(new Date()) ? ', LATE' : ''}` : ''}`).join('')}`).join('\n') : 'No jobs yet.'}\n\nSamples for create_job: ${sampleNames().join(', ')}.` };
    }, true),

    tool('gallery', 'The gallery', 'The gallery of the app: large pictures of the user’s designs and of the finished samples, by room, to look through alone or with a customer. No client, price or note is in it. Lists what hangs there, with the tile of each and whether there is a finished picture of it. “show” opens it on the user’s screen. “take_out” and “put_back” choose what is in it; the jobs themselves stay as they are. Take something out only when the user asks.', {
      show: z.boolean().optional().describe('true: opens the gallery on the user’s screen'),
      take_out: z.array(z.string().min(1)).max(200).optional().describe('Ids of jobs, or names of samples, that should not be in the gallery'), put_back: z.array(z.string().min(1)).max(200).optional().describe('Those that were taken out and should be in it again'),
    }, async a => {
      const hung = await client.gallery(), samples = sampleNames(), { text, rev } = await client.shared('gallery'), was = (() => { try { return text === null ? [] : readHidden(text); } catch (e) { throw new ToolError((e as Error).message); } })();
      // A job may have the name of the sample it began as: the job is meant then, and “sample/…” names the sample.
      const key = (n: string) => { if (hung.some(h => h.id === n)) return n; const file = n.replace(/^sample\//, ''); if (samples.includes(file)) return sampleKey(file); throw new ToolError(`“${n}” is not in the gallery. Jobs: ${hung.map(h => h.id).join(', ') || 'none with tile yet'}. Samples: ${samples.join(', ')}.`); };
      const out = (a.take_out ?? []).map(key), back = (a.put_back ?? []).map(key), both = out.find(k => back.includes(k)); if (both) throw new ToolError(`“${both}” is in take_out and in put_back.`);
      const now = back.reduce((all, k) => hide(all, k, false), out.reduce((all, k) => hide(all, k, true), was));
      if (out.length || back.length) await client.setShared('gallery', writeHidden(now), rev);
      let shown = ''; if (a.show) { const { windows } = await client.showGallery(); shown = windows ? 'The app is open. It shows the gallery, or offers to if the user is working on something else.\n\n' : `${openApp('#gallery', 'Opened the app with the gallery.')}\n\n`; }
      const line = (h: (typeof hung)[number]) => `- ${h.id}: “${h.name}”, ${ROOMS[h.room].toLowerCase()}${h.tile.length ? `, ${tileWords(h.tile)}` : ''}; ${h.pictures.length ? `${plural(h.pictures.length, 'finished picture')}${h.pictures.every(p => p.old) ? ', taken before the design was changed' : ''}` : h.drawn ? 'no picture of the room yet, so a quick one is made while the gallery is open' : 'a picture taken through the tools'}`;
      const own = hung.filter(h => !now.includes(h.id)), ours = samples.filter(s => !now.includes(sampleKey(s))), gone = [...hung.filter(h => now.includes(h.id)).map(h => h.id), ...samples.map(sampleKey).filter(k => now.includes(k))];
      return { text: `${shown}${own.length ? `Designs of the user:\n${own.map(line).join('\n')}` : 'No design of the user hangs in it.'}\n\nSamples: ${ours.join(', ') || 'none'}.${gone.length ? `\n\nTaken out: ${gone.join(', ')}.` : ''}` };
    }),

    tool('start_session', 'Start a design session', SESSION_SAYS, sessionShape, async a => {
      const said = <T>(f: () => T): T => { try { return f(); } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); } };
      if (a.job !== undefined) {
        if (a.place || a.sizes !== undefined || a.understood || a.name || a.units) throw new ToolError('“job” is for what a customer says later: words, likes, picks and settle. A size is changed with resize_space, and a space added with add_space.');
        if (a.words === undefined && !a.likes?.length && !a.picks?.length && !a.settle) throw new ToolError('Give words, likes, picks or settle.');
        const { job, more } = await change(a.job, was => { const more = said(() => withWishes(catalog(), was.wishes, a)); return { job: { ...was, wishes: more.wishes }, more }; });
        return { text: [`Written down in “${job.name}” (id ${job.id}).`, sessionText(job, catalog(), more)].join('\n\n') };
      }
      if (!a.place) throw new ToolError(`Say with “place” what is tiled: ${Object.keys(SPOTS).join(', ')}. For a job that is there, give “job”.`);
      if (a.settle) throw new ToolError('“settle” goes with “job”.');
      // The space is built before anything is saved, so that a size that cannot be built leaves no empty job behind.
      const place = a.place, begun = said(() => beginSession(catalog(), { ...a, spot: place, sizes: a.sizes ?? '' })), { id } = await client.create(writeJob(begun.job)), now = readJob((await client.read(id)).text);
      return { text: begunText(now, catalog(), place, begun) };
    }),

    tool('first_round', 'Six designs for the first round', ROUND_SAYS, { job: jobId, ...roundShape }, async ({ job: id, ...a }) => { const { job, more } = await change(id, was => takeAny(was, catalog(), a)); return 'ideas' in more ? othersAnswer(job, catalog(), eyes, a.picture !== false, more) : roundAnswer(job, eyes, a, more); }),

    tool('create_job', 'Create a job','Starts a new job, empty or as a copy of a sample or of another job. With a customer’s sizes, words or picked tile, start_session does this and draws the space at once. It is saved at once and stays saved: there is no save tool. Then use add_space, set_material and lay_tile.', {
      name: z.string().min(1), client: z.string().optional(), po: z.string().optional().describe('The purchase order number, for the first page of the book. Later: edit_job, {"at":"","set":{"po":"4711"}}'), notes: z.string().optional().describe('The brief, or anything to remember'), units: z.enum(['in', 'mm']).default('in'), from: z.string().optional().describe('A sample or the id of a job to copy'),
    }, async a => {
      const start = a.from === undefined ? startedJob(newId(a.name, []), a.name, a.units) : readJob(sampleNames().includes(a.from) ? readFileSync(`${SAMPLES}${a.from}.json`, 'utf8') : (await known(a.from)).text);
      const { id } = await client.create(writeJob({ ...start, id: newId(a.name, []), name: a.name, client: a.client ?? (a.from ? '' : start.client), po: a.po?.trim() || undefined, notes: a.notes ?? start.notes, ...a.from ? { approvals: [], orders: undefined, bills: undefined, supply: undefined, spent: undefined, wishes: undefined, gone: undefined, left: undefined, history: [] } : {} }));
      return { text: `Created and saved.\n${summary(readJob((await client.read(id)).text))}` };
    }),

    tool('read_job', 'Read a job', 'Reads a job in short form: surfaces with openings, what is laid on each, materials and their ids. With “item”, all fields of one thing as edit_job changes them; there every length is in millimetres.', {
      job: jobId, item: z.string().optional().describe('For all fields of one thing: surfaces/<id>, layers/<id>, materials/<id>, parts/<id>, things/<id>, views/<id>, or rules, lighting, offer, wishes (what the customer picked and said), composed (the recipes of compose). sides/<id of a surface>: its sides and those of its openings by number, with what each meets and wears, for trim and sealant'),
    }, async a => {
      const job = readJob((await known(a.job)).text);
      if (!a.item) return { text: askFirst(job, [summary(job), ...heightWords(job)].join('\n')) };
      if (a.item.startsWith('sides/')) return { text: sidesText(job, a.item.slice(6)) };
      const [list, id] = a.item.split('/'), whole = (job as unknown as Record<string, unknown>)[list], found = Array.isArray(whole) && id ? whole.find(x => x.id === id) : whole;
      if (found === undefined || list === 'pictures' || list === 'approvals' || list === 'orders' || list === 'bills' || list === 'spent') throw new ToolError(`There is no “${a.item}”.${Array.isArray(whole) ? ` ${listed(whole)}` : ' Try surfaces/<id>, layers/<id>, materials/<id>, rules, lighting or offer.'}`);
      return { text: JSON.stringify(list === 'composed' ? job.composed?.map(recipeShown) : found, (k, v) => k === 'parts' && Array.isArray(v) ? `${v.length} drawn parts, left out here` : k === 'jpeg' || typeof v === 'string' && v.startsWith('data:image/') ? 'left out here' : v, 1) };
    }, true),

    tool('add_space', 'Add a space', 'Builds the surfaces of a space from its measurements: a shower (pan with slope and drain, walls, curb, bench, niches), tub surround, backsplash, room or entryway, fireplace, steps, or a panel, column or island. Sizes are to the bare board or pan, before tile. What is not given gets a common size, which the answer names: tell the user, because real sizes come from the site. A backsplash is {"kind": "backsplash", "width": "10 ft", "height": "18 in", "counter": "36 in"}: its tile starts at the counter, 36 in over the floor, and goes 18 in up; with "range": {"across": "45 in", "width": "30 in", "top": "30 in"} and "kitchen": true it comes with range, hood, cabinets and counter in the pictures. For a whole bathroom or kitchen add the room first and then the tub, shower or backsplash with “in”, so that it stands in that room.', {
      job: jobId, name: z.string().optional().describe('Put in front of the names of its surfaces'), space: z.discriminatedUnion('kind', SPACES), place,
      behind: z.strictObject({ floor: z.string().describe('Id of a floor that is there'), door: z.string().describe('Id of the doorway in it'), wall_thickness: length.optional().describe('Of the wall between, boards included. Left out: 4 1/2 in, our own starting value') }).optional().describe('For a room, in place of “place”: stands it behind a doorway of a floor that is there, its own doorway on that side behind the other. For a house, hall or suite with one tile, give every room so, from the largest on: rows then run on from room to room, and the tile in the doorways, under the walls, is drawn and counted'),
      in: z.strictObject({ floor: z.string().describe('Id of the floor of the room'), wall: z.enum(['back', 'left', 'right', 'front']).describe('The wall it stands against'), across: length.optional().describe('From the left end of that wall, seen from inside the room. Left out: a shower or tub in the left corner, anything else in the middle'),
        wall_thickness: length.optional().describe('Of a side wall of a shower or tub that stands out into the room, boards included. The floor of the room ends at its outer face. Left out: 4 1/2 in, our own starting value'),
        draw: z.boolean().default(true).describe('Also draws the tub, or below a backsplash base cabinets and counter, and with its “range” the range, hood and wall cabinets too, for the pictures only') }).optional().describe('Stands it in a room of the job: the floor then ends at it, and room tile behind it goes. For a shower, tub, backsplash, fireplace or block; a low wall on a patio is a block. For steps: they lead up to that side of the floor, from the lawn to a patio, and make one flight with it, so leave “landing” out'),
    }, async a => {
      const { more, job } = await change(a.job, was => {
        if (a.behind && (a.place || a.in || a.space.kind !== 'room')) throw new ToolError('“behind” is for a room, and goes without “place” and “in”.');
        const { made, room } = spaceIn(was, a.behind ? { ...a, place: { x: 0, y: 0, z: 0, turnDeg: 0 } } : a);
        if (a.behind) {
          const floor = was.surfaces.find(s => s.id === a.behind!.floor); if (!floor) throw new ToolError(`There is no floor “${a.behind.floor}”. ${listed(was.surfaces.filter(s => s.type === 'floor'))}`);
          const by = behindDoor(floor, a.behind.door, made.surfaces, a.behind.wall_thickness === undefined ? inches(4.5) : mm(a.behind.wall_thickness, was.units, 'behind.wall_thickness')); if (typeof by === 'string') throw new ToolError(`${by} ${doorsOf(floor).length ? `Its doorways: ${doorsOf(floor).map(x => x.door.id).join(', ')}.` : ''}`.trim());
          made.surfaces = made.surfaces.map(s => ({ ...s, place: { ...s.place, x: tidy(s.place.x + by[0]), y: tidy(s.place.y + by[1]), z: tidy(s.place.z + floor.place.z) } }));
        }
        const own = new Set(made.surfaces.map(s => s.id)), spot = sameSpot((room?.surfaces ?? was.surfaces).filter(s => !own.has(s.id)), made.surfaces); if (spot?.whole) throw new ToolError(sameSpotWords(spot, was.units));
        const beside = !room && !a.place && canStand(a.space) ? floorsToStandOn(was) : []; const job: Job = room ? { ...was, surfaces: room.surfaces, things: room.things } : { ...was, ...firstLight(was, made.surfaces), surfaces: [...was.surfaces, ...made.surfaces], things: withThings(was.things, made.things ?? []) }; const { job: whole, filled } = intoDoorways(job, made.surfaces.map(s => s.id)), lone = nowhere(whole).filter(x => made.surfaces.some(s => s.id === x.floor.id)), others = whole.surfaces.some(s => s.type === 'floor' && !made.surfaces.some(m => m.id === s.id));
        return { job: takeReady(whole, catalog(), made.surfaces.map(s => s.id)),
        more: { ...made, surfaces: made.surfaces.map(s => whole.surfaces.find(x => x.id === s.id) ?? s), notes: [...room?.notes ?? [], ...made.notes, ...filled.map(f => filledWords(f, was.units)),
          ...a.space.kind === 'backsplash' ? made.surfaces.slice(0, 1).map(s => { const b = bounds([s.outline]); return `The wall tile goes from ${formatLength(s.place.z + b.y0, was.units)} to ${formatLength(s.place.z + b.y1, was.units)} over the floor${a.space.kind === 'backsplash' && a.space.top ? ', and the counter is tiled too' : ''}.`; }) : [],
          ...lone.length && others ? [`The tile goes on through ${lone.map(x => `${x.door.name} of ${x.floor.name}`).join(', ')}, but no floor of the job lies behind it yet. Add the room there with “behind”: {"floor": "${lone[0].floor.id}", "door": "${lone[0].door.id}"}, and rows run on from room to room. If it is there already, undo and add it so.`] : [], ...spot ? [sameSpotWords(spot, was.units)] : [], ...beside.length ? [`It stands by itself, beside what was there. If it belongs in the room of ${beside.map(s => s.id).join(' or ')}, call undo and add it again with “in”: {"floor": "${beside[0].id}", "wall": "back"}.`] : []] } }; });
      return { text: [`Added ${plural(more.surfaces.length, 'surface')}:`, ...more.surfaces.map(s => { const b = bounds([s.outline]); return `- ${s.id} “${s.name}”: ${s.type}, ${formatLength(b.x1 - b.x0, job.units)} x ${formatLength(b.y1 - b.y0, job.units)}${s.openings.length ? `, with ${s.openings.map(o => o.id).join(', ')}` : ''}${doorsOf(s).length ? `, with doorway ${doorsOf(s).map(x => `${x.door.id} in side ${x.side.side + 1}`).join(', ')}` : ''}`; }),
        ...readyIn(job).filter(x => more.surfaces.some(s => s.id === x.wall.id)).map(({ wall, opening: o, ready: r }) => `${o.name} in ${wall.id} is ready-made, item ${r.item}, and on the buying list. Its inside takes no board and no membrane; the hole in the board is ${flangeSize(r).map(v => formatLength(v, job.units)).join(' x ')}. ${READY_NICHES[r.product].fix}`),
        ...more.surfaces.some(s => doorsOf(s).length) ? ['Once the tile is laid, set_behind_and_edges puts the transition into each doorway.'] : [], ...more.taken.length ? [`Not given, so taken: ${more.taken.join(', ')}.`] : [], ...more.notes].join('\n') };
    }),

    tool('resize_space', 'Give a space another size', 'Makes a shower, tub surround, room or backsplash that is drawn already wider, narrower, deeper, shallower, higher or lower, in one step and with everything in it: walls, slopes of the floor, drain, curb, niche, footrest, fittings, holes, tile, a drawing in the middle of a wall, and the floor of the room it stands in. On a backsplash width is along the counter and height that of the tile over the counter: range, hood, window, outlets, cabinets and counter go along, and a composed wall is painted again. Use it whenever the user corrects a size (“the 3 feet includes the curb”: depth_with_curb). In a room everything keeps its distance from the side that stays (doorways with their gap in the base, drain, machines, outlets); only what stands at the side that moves goes with it, and what stands beside that; the answer says where each now is and names what could not be decided. Never take a space out and build it again for that, and never type corners with edit_job. Without a size it says how large each space is. What no longer fits is named and nothing is changed. Afterwards look at the cuts it names (move_tile), and do build_up again when it says so.', {
      job: jobId, space: z.string().optional().describe('Its name, such as Shower, or the id of any surface of it; needed when the job has more than one. The wall of a backsplash round the corner has a width of its own: give its id'), width: length.optional().describe('Inside, between the side walls, to the bare board'), depth: length.optional().describe('Inside, from the back wall to the curb or the open front'),
      depth_with_curb: length.optional().describe('In place of “depth”: from the back wall to the outside of the curb'), height: length.optional().describe('Top of the wall tile over the floor at the entrance; of a backsplash the tile from the counter up. "ceiling" takes it up to the ceiling'),
      moves: z.strictObject({ width: z.enum(['left', 'right']).optional(), depth: z.enum(['front', 'back']).optional() }).optional().describe('Which side moves while the other stays: the right one and the front when left out'),
    }, async a => {
      const sizes = (s: SpaceSize, u: Job['units']) => s.splash ? `${s.name}: ${formatLength(s.width, u)} wide along the counter, tile ${formatLength(s.height, u)} high over the counter${s.splash.raised === null ? '' : ` and ${formatLength(s.splash.raised, u)} behind the range`}, from ${formatLength(s.splash.counter, u)} over the floor${s.splash.others.map(o => `; ${o.name} (space “${o.id}”) ${formatLength(o.width, u)} wide`).join('')}` : `${s.name}: ${formatLength(s.width, u)} wide, ${formatLength(s.depth, u)} deep${s.curb ? ` inside, ${formatLength(s.depth + s.curb, u)} with the curb` : ''}, ${formatLength(s.height, u)} high over the floor at the entrance`;
      const wants = a.width !== undefined || a.depth !== undefined || a.depth_with_curb !== undefined || a.height !== undefined, pick = (job: Job): SpaceSize => {
        const all = spacesIn(job), one = a.space === undefined ? all.length === 1 ? all[0] : null : spaceAt(job, a.space);
        if (one === null || typeof one === 'string') throw new ToolError(`${one === null ? all.length ? 'Say which “space”.' : 'No space of this job has a single width and depth.' : one} ${all.length ? `There are: ${all.map(s => s.name).join(', ')}.` : 'Single walls and floors are changed with edit_job.'}`); return one;
      };
      if (!wants) { const job = readJob((await known(a.job)).text), all = a.space === undefined ? spacesIn(job) : [pick(job)]; return { text: all.length ? all.map(s => `- ${sizes(s, job.units)}`).join('\n') : 'No space of this job has a single width and depth. Single walls and floors are changed with edit_job.' }; }
      const { job, more } = await change(a.job, was => {
        const s = pick(was), up = typeof a.height === 'string' && /^\s*(?:up )?(?:to )?(?:the )?ceiling\s*$/i.test(a.height), size = (v: string | number | undefined, name: string) => v === undefined ? undefined : mm(v, was.units, name);
        try { const { job, ...more } = resizeSpace(was, s.surfaces[0], { width: size(a.width, 'width'), depth: size(a.depth, 'depth'), depthWithCurb: size(a.depth_with_curb, 'depth_with_curb'), height: up ? (was.room?.ceiling ?? inches(96)) - (s.splash ? s.splash.counter : s.at.z) : size(a.height, 'height'), moves: a.moves }); if (up && !was.room?.ceiling) more.notes.push('Nobody gave the height of the ceiling, so 8 ft over the floor was taken: ask, and give “height” again.'); return { job, more: { ...more, before: s } }; }
        catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); }
      });
      if (!more.changed.length) return { text: [...more.notes.filter(n => n.startsWith('NOT IN EVERY DESIGN')), `It has that size already. ${sizes(more.space, job.units)}`].join('\n') };
      const tiled = job.layers.filter(l => l.type === 'field' && more.changed.includes(l.surface));
      const old = more.notes.filter(n => n.startsWith('NOT IN EVERY DESIGN')); return { text: [...old, `Was: ${sizes(more.before, job.units)}`, `Now: ${sizes(more.space, job.units)}`, ...more.notes.filter(n => !old.includes(n)).map(n => `- ${n}`), ...tiled.length ? [more.space.splash ? 'The cuts of the tile now, to be set right with move_tile:' : 'The tile stays where it began. Its cuts now, to be set right with move_tile:', ...tiled.map(l => laidLine(job, l.id))] : [], 'See it with look, and run check_job.'].join('\n') };
    }),

    tool('measure_space', 'Build a space from site measurements', 'For real sizes taken with a tape or laser, also when walls are out of plumb or corners out of square: widths at bottom and top, heights at both ends, diagonals, and what is in each wall. Call it with no sizes to get the list to ask the user for, in the order they are taken; call it again with all sizes known so far. When nothing needed is missing, it builds the surfaces as they really are and says which wall leans and by how much. For a quick space with square walls use add_space.', {
      job: jobId, kind: z.enum(WALKS.map(([k]) => k) as [Walk['kind'], ...Walk['kind'][]]), name: z.string().optional().describe('Put in front of the names of its surfaces'),
      sizes: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).default({}).describe('By the names in the list, such as {"back.bottom": "60 1/8 in", "back.top": "59 3/4 in", "back.1": "niche", "back.1.across": "24 in"}. null for a size that could not be measured'), only_ask: z.boolean().default(false).describe('Only the list, also when it could be built'),
    }, async a => {
      const name = a.name ?? WALKS.find(([k]) => k === a.kind)![1], before = readJob((await known(a.job)).text), { units } = before, { walk, steps, odd } = measured(a.kind, name, a.sizes, units), needed = neededOf(walk, units);
      const line = (s: Step) => `- ${s.key}: ${s.ask}. ${s.how}${s.type === 'choice' ? ` One of: ${s.options.map(([v, w]) => `${v} (${w})`).join(', ')}. ${s.usual} when left out` : s.skip === null ? ' Needed' : s.usual === null ? ' Can be left out' : ` ${formatLength(s.usual, units)} when left out`}`, open = steps.filter(s => walk.answers[s.key] === undefined);
      const doubts = odd.length ? ['Ask the user whether these are right:', ...odd.map(o => `- ${o}`)] : [];
      if (a.only_ask || needed.length) return { text: [`Nothing was built${needed.length ? `: ${plural(needed.length, 'size')} still needed` : ''}. Sizes are to the bare board or wall, before tile.`, ...open.map(line), ...doubts].join('\n') };
      const { more, job } = await change(a.job, was => { const made = buildWalk(walk, was); if (made.problems.length) throw new ToolError(made.problems.join(' ')); return { job: { ...was, surfaces: [...was.surfaces, ...made.surfaces] }, more: made }; });
      return { text: [`Added ${plural(more.surfaces.length, 'surface')} as measured:`, ...more.surfaces.map(s => { const b = bounds([s.outline]); return `- ${s.id} “${s.name}”: ${s.type}, ${formatLength(b.x1 - b.x0, job.units)} x ${formatLength(b.y1 - b.y0, job.units)}${s.openings.length ? `, with ${s.openings.map(o => o.id).join(', ')}` : ''}`; }),
        ...more.found, ...open.length ? [`Not given, so taken: ${open.map(s => `${s.key} ${s.type === 'choice' ? s.usual : s.usual === null ? 'not measured' : formatLength(s.usual, units)}`).join(', ')}.`] : [], ...doubts, ...more.notes].join('\n') };
    }),

    tool('scan_space', 'Build a space from a video or room scan', `For a renovation: reads a phone video of a shower, tub or room (walked slowly from side to side, all corners in view), or a room scan from a phone app (${MESHES.join(', ')}), on this PC. Steps: (1) call with “file”; it takes 1 to 3 minutes, so call again with the “scan” id until it is done. (2) The answer has the box it found, hints, and a picture with that box in red over the video. Ask for “picture” to look closer: wall-back, wall-left, wall-right, floor (straight on), frame-1 to frame-8, or box-1 to box-6. Judge whether the lines follow the real corners, and correct with “box”. (3) Give a size that is known: “tile” or “known”. Without one nothing is built. Ask the user; do not guess it. (4) Mark what you see in the walls and give “build”: true with a job. Sizes are good enough to design and estimate with, never to cut or order: say so to the user.`, {
      file: z.string().optional().describe('Full path of the video or room scan on this PC'), scan: z.string().optional().describe('The id of a scan that was started. Without “file” and “scan”, the scans there are'), again: z.boolean().default(false).describe('Reads the file of this scan once more'),
      picture: z.string().optional().describe('wall-back, wall-left, wall-right, floor, frame-1 … frame-8, box-1 … box-6'),
      kind: z.enum(SCAN_KINDS.map(([k]) => k) as [ScanKind, ...ScanKind[]]).default('shower'), name: z.string().optional(),
      tile: z.strictObject({ width: length, height: length, joint: length.default(0) }).optional().describe('A tile on the walls as it is laid: its width along the wall, its height, and the joint. It sets the size of everything'),
      known: z.strictObject({ size: z.enum(['width', 'depth', 'height']), is: length }).optional().describe('Instead of a tile: one size of the box that was measured by tape'),
      box: z.strictObject({ width: length, depth: length, height: length }).partial().optional().describe('Corrections, once the size is set: the right wall, the front and the top move, the back left corner stays. For what the scan says is only “seen to here”, and where the red lines miss'),
      walls: z.strictObject({ back: z.boolean(), left: z.boolean(), right: z.boolean(), front: z.boolean() }).partial().optional().describe('Which walls get tile; those that were found when left out'),
      marks: z.array(z.strictObject({ type: z.enum(Object.keys(MARKS) as [MarkType, ...MarkType[]]), wall: anyWall, across: length.describe('From the left end of that wall, seen from in front of it, to the left side'), up: length.describe('From the floor to the underside'), width: length.optional(), height: length.optional(), depth: length.optional() })).default([]).describe('What is in the walls and stays, or is wanted again'),
      drain: z.strictObject({ fromLeft: length, fromBack: length }).optional().describe('Middle of the drain of a shower'), curb: z.strictObject({ height: length, width: length }).nullable().optional().describe('null for none'), bench: z.strictObject({ along: wall, depth: length, height: length }).optional(), rim: length.optional().describe('Height of the tub'),
      build: z.boolean().default(false).describe('Adds the surfaces to the job. Left out: only says what would be built'), job: jobId.optional(),
    }, async a => {
      const pictures = 'Pictures to ask for: wall-back, wall-left, wall-right, floor, frame-1 to frame-8, box-1 to box-6.';
      let id = a.scan as string | undefined;
      if (a.file) {
        const type = extname(a.file).toLowerCase();
        if (![...FILMS, ...MESHES].includes(type)) throw new ToolError(`“${a.file}” is not a video or room scan that can be read. Videos: ${FILMS.join(' ')}. Room scans: ${MESHES.join(' ')}.`);
        if (!isAbsolute(a.file) || !existsSync(a.file) || !statSync(a.file).isFile()) throw new ToolError(`There is no file ${a.file}. Give its full path on this PC.`);
        id = (await client.scanNew(basename(a.file), await openAsBlob(a.file))).id;
      } else if (id && a.again) await client.scanAgain(id);
      if (!id) { const all = await client.scans(), p = await client.phone(), now = p.coming ? `A video is arriving from the user's phone, ${Math.round(p.coming.share * 100)}% is here. Ask again in a moment.\n` : p.open ? 'The app is waiting for a video from the user\'s phone.\n' : ''; return { text: now + (all.length ? `Scans, newest first:\n${all.map(s => `- ${s.id}: ${s.name}, ${s.at.slice(0, 16).replace('T', ' ')} UTC, ${s.state === 'reading' ? `${Math.round(s.share * 100)}% read` : s.state}${s.error ? `. ${s.error}` : ''}`).join('\n')}` : 'There are no scans yet. Give “file”, the full path of a video or room scan on this PC, or ask the user to send one: start page, Scan a room, Send it from your phone.') }; }
      // Programs that call tools give up after a minute, so this answers before that.
      let s = await client.scan(id);
      for (const until = Date.now() + 40000; (s.state === 'waiting' || s.state === 'reading') && Date.now() < until;) { await new Promise(done => setTimeout(done, 700)); s = await client.scan(id); }
      if (s.state === 'waiting' || s.state === 'reading') return { text: `Scan ${id} is ${s.state === 'waiting' ? 'waiting for another one to finish' : `${Math.round(s.share * 100)}% done`}. Call scan_space again with “scan”: "${id}".` };
      if (s.state === 'failed') throw new ToolError(`Scan ${id} of ${s.name} failed. ${s.error}`);
      const jpeg = async (name: string) => s.files.includes(name) ? await client.scanPicture(id!, name) : undefined;
      if (a.picture) {
        const m = /^(?:wall-(back|left|right|front)|(floor)|frame-(\d)|box-(\d))$/.exec(a.picture), name = m && (m[1] ?? m[2] ?? (m[3] ? `frame-${m[3]}` : `over-${m[4]}`)), got = name ? await jpeg(`${name}.jpg`) : undefined;
        if (!got) throw new ToolError(`This scan has no picture “${a.picture}”. It has: ${s.files.filter(f => f !== 'over-all.jpg').map(f => f.slice(0, -4).replace(/^over/, 'box').replace(/^(back|left|right|front)$/, 'wall-$1')).join(', ') || 'none'}.`);
        const { units } = a.job ? readJob((await known(a.job)).text) : { units: 'in' as Units }, r = readScan(await client.scanResult(id)), sheet = r.sheets?.[name!], p = planOf(units), f = scaleOf(r, p).factor;
        return { text: sheet ? `The ${name} straight on, ${formatLength(roundScan(sheet.width * sheet.step * f, units), units)} wide and ${formatLength(roundScan(sheet.height * sheet.step * f, units), units)} high at ${scaleOf(r, p).known ? 'the size given' : 'a size that is only guessed'}. Black was not seen. ${name === 'floor' ? '' : (() => { const wallName = name as ScanWall, o = onWall(p.box, wallName, 0, 0), from = (o[0] - sheet.start[0]) * sheet.right[0] + (o[1] - sheet.start[1]) * sheet.right[1], down = sheet.start[2] - o[2]; return `The left end of the wall is ${Math.round(from / sheet.width / sheet.step * 100)}% across the picture and its right end ${Math.round((from + wallWidth(p.box, wallName)) / sheet.width / sheet.step * 100)}%; the floor is ${Math.round(down / sheet.height / sheet.step * 100)}% down it and the top of the box ${Math.round((down - boxSize(p.box).height) / sheet.height / sheet.step * 100)}%.`; })()}` : `${a.picture} of scan ${id}.`, jpeg: got };

        function planOf(u: Units): ScanPlan { return { ...startScanPlan(r, a.kind, u), ruler: ruler(u) }; }
      }
      function ruler(u: Units): ScanPlan['ruler'] {
        if (a.tile && a.known) throw new ToolError('Give “tile” or “known”, not both: one of them sets the size.');
        if (a.known) { const v = mm(a.known.is, u, 'known.is'); if (!(v > 0)) throw new ToolError('known.is must be more than zero.'); return { by: a.known.size as BoxSize, mm: v }; }
        // A width that was taped on site and sent along with the video counts until another size is given.
        if (!a.tile) return s.width ? { by: 'width', mm: s.width } : { by: 'scan' };
        const j = mm(a.tile.joint, u, 'tile.joint'); return { by: 'tile', width: mm(a.tile.width, u, 'tile.width') + j, height: mm(a.tile.height, u, 'tile.height') + j };
      }
      if (a.build && !a.job) throw new ToolError('Give the job to build it in. create_job makes one.');
      const before = a.job ? readJob((await known(a.job)).text) : newJob('scan', 'Scan', 'in'), { units } = before, r = readScan(await client.scanResult(id)), len = (v: number) => formatLength(v, units), size = (v: string | number, what: string) => mm(v, units, what);
      const plan: ScanPlan = { ...startScanPlan(r, a.kind, units), ruler: ruler(units) }, { factor, known: sure } = scaleOf(r, plan);
      if (a.name) plan.name = a.name;
      if (a.walls) plan.walls = { ...plan.walls, ...a.walls };
      if (a.box && sure) { const b = plan.box; plan.box = { ...b, ...a.box.width !== undefined ? { right: b.left + size(a.box.width, 'box.width') / factor } : {}, ...a.box.depth !== undefined ? { front: b.back - size(a.box.depth, 'box.depth') / factor } : {}, ...a.box.height !== undefined ? { top: b.floor + size(a.box.height, 'box.height') / factor } : {} };
        // A box that is given in real sizes must not change the scale it was given in.
        if (!a.known && !a.tile && s.width && a.box.width !== undefined) throw new ToolError('The width was measured by tape and came with the video, so “box” cannot change it. Give “known” if another size is right.');
        if (a.known && a.box[a.known.size as BoxSize] !== undefined) throw new ToolError(`“known” and “box” both give the ${a.known.size}. Leave it out of “box”.`); }
      plan.marks = a.marks.map((m: { type: MarkType; wall: ScanWall; across: string | number; up: string | number; width?: string | number; height?: string | number; depth?: string | number }): Mark => { const [w, h, d] = MARKS[m.type].size.map(inches), at = (v: string | number | undefined, or: number, what: string) => (v === undefined ? or : size(v, `marks.${what}`)) / factor; return { type: m.type, wall: m.wall, across: at(m.across, 0, 'across'), up: at(m.up, 0, 'up'), width: at(m.width, w, 'width'), height: at(m.height, h, 'height'), depth: at(m.depth, d, 'depth') }; });
      if (a.drain) plan.drain = { x: plan.box.left + size(a.drain.fromLeft, 'drain.fromLeft') / factor, y: plan.box.back - size(a.drain.fromBack, 'drain.fromBack') / factor };
      if (a.curb !== undefined) plan.curb = a.curb && { height: size(a.curb.height, 'curb.height'), width: size(a.curb.width, 'curb.width') };
      if (a.bench) plan.bench = { along: a.bench.along, depth: size(a.bench.depth, 'bench.depth'), height: size(a.bench.height, 'bench.height') };
      if (a.rim !== undefined) plan.rim = size(a.rim, 'rim');
      const could = buildScan(r, plan, before), hints = scanHints(r, plan, units), says = [
        sure ? `Scan ${id} of ${s.name}: ${len(could.sizes.width)} wide, ${len(could.sizes.depth)} deep, ${len(could.sizes.height)} high, to the face of the tile that is there. May be off by about ${Math.round(could.about * 100)}%.${s.width && !a.known && !a.tile ? ` The width was measured by tape and came with the video.` : ''}` : `Scan ${id} of ${s.name} has a shape but no size yet. As a rough guess it is ${len(could.sizes.width)} wide. Ask the user for the size of a tile on the wall (“tile”) or one size measured by tape (“known”).`,
        `Found: ${r.walls.join(', ')}.${(['width', 'depth', 'height'] as const).filter(k => r.sizes[k].between !== 'walls').map(k => ` The ${k} was only seen to here, so check it on a picture and correct it with “box”.`).join('')}`, ...r.warnings, ...hints.map(h => `Perhaps: ${h.words}`), ...r.tile?.across || r.tile?.up ? [] : ['No regular tile was found on the walls, so “tile” cannot set the size here.']];
      if (!a.build) return { text: [...says, ...could.problems, ...could.notes, 'Nothing was built yet: give “job” and “build”: true when it is right.', pictures].join('\n'), jpeg: await jpeg('over-all.jpg') };
      // The frames are fetched first: what changes the job does not wait for anything.
      const loaded = new Map<string, Uint8Array>(); for (const f of Object.values(could.frames)) if (s.files.includes(f)) loaded.set(f, await client.scanPicture(id, f));
      const { more, job } = await change(a.job!, was => {
        const made = buildScan(r, plan, was); if (made.problems.length) throw new ToolError(made.problems.join(' '));
        const note = scanNote(s.name, s.at.slice(0, 10), made.about);
        return { job: { ...was, surfaces: [...was.surfaces, ...made.surfaces], things: [...was.things, ...made.things], views: [...was.views, ...withFrames(made.views, made.frames, loaded)], scans: [...was.scans ?? [], scanRecord(was, made, { name: plan.name, file: s.name, on: s.at.slice(0, 10), measured: plan.ruler.by === 'tile' || plan.ruler.by === 'scan' ? null : plan.ruler.by })], notes: was.notes.includes(note) ? was.notes : [was.notes, note].filter(Boolean).join('\n') }, more: made };
      });
      return { text: [`Added ${plural(more.surfaces.length, 'surface')} from the scan${more.things.length ? ` and ${more.things.map(t => t.name.toLowerCase()).join(', ')}` : ''}:`, ...more.surfaces.map(x => { const b = bounds([x.outline]); return `- ${x.id} “${x.name}”: ${x.type}, ${formatLength(b.x1 - b.x0, job.units)} x ${formatLength(b.y1 - b.y0, job.units)}`; }), ...more.notes, ...more.views.length ? [`Saved views from where the phone was, each with the frame of the video taken there: ${more.views.map(v => v.id).join(', ')} (look with “view” and “before”: true shows old and new side by side). A picture made of such a view with “keep” stands beside its frame in the client’s presentation.`] : [], `Sizes are from a video and may be off by about ${Math.round(more.about * 100)}%. The notes of the job say so. Before a cut list, glass or an order, have them measured (measure_space lists what to take).`].join('\n') };
    }),

    tool('floor_plan', 'Take rooms off a floor plan', `Reads a sheet of an architect’s or builder’s plan on this PC (${PLANS.join(', ')}) and turns its rooms into floors, and walls where tile is wanted. Steps: (1) call with “file”: the answer has the scale the sheet prints, the rooms it names with their printed sizes, and a picture with a ruler along its edges in the units of the sheet (x to the right, y down). (2) Set the scale if it is not said: “scale”, or better “known”, both ends of something whose size is printed. (3) Give “rooms”: by “name” as the sheet has it, by a point “at” inside one, or by “outline”. The answer says how large each came out and draws it in red: look whether the outline follows the walls, and compare with the printed size. Walls at a slant, and rooms that are open to others, need an “outline”. (4) “build”: true with a “job”. Sizes come from a drawing: tell the user to measure on site before cutting or ordering.`, {
      file: z.string().describe('Full path of the plan on this PC'), page: z.number().int().min(1).default(1), look_at: z.array(z.number()).length(4).optional().describe('Only this part in the picture, larger: left, top, right, bottom'),
      scale: z.string().optional().describe('As printed: 1/4" = 1\'-0", or 1:50. Left out: the one on the sheet'), known: z.strictObject({ from: planPoint, to: planPoint, length }).optional().describe('In place of a scale'),
      rooms: z.array(z.strictObject({ name: z.string().min(1), at: planPoint.optional().describe('A point inside it, when the sheet does not name it'), outline: z.array(planPoint).min(3).optional().describe('Its corners in order; they go onto lines of the drawing that are close'),
        walls: z.union([z.enum(['all', 'none']), z.array(z.number().int().min(1))]).default('none').describe('Which walls get tile: by the numbers of the sides in the answer'), wall_height: length.optional().describe('How high; 48 in (1200 mm) when left out'),
        leave_out: z.array(z.array(planPoint).min(3)).optional().describe('Outlines inside it without tile. Islands that were found are left out already; [] puts them back') })).default([]),
      build: z.boolean().default(false).describe('Adds the floors and walls to the job'), job: jobId.optional(),
    }, async a => {
      if (!isAbsolute(a.file) || !existsSync(a.file)) throw new ToolError(`There is no file “${a.file}”. Give the full path of a plan on this PC.`);
      const target = a.job ? readJob((await known(a.job)).text) : null, units: Units = target?.units ?? 'in';
      if (a.build && !target) throw new ToolError('Say which job the rooms go into, as “job”. create_job makes one.');
      let plan: Awaited<ReturnType<typeof readPlan>>; try { plan = await readPlan(basename(a.file), readFileSync(a.file), a.page); } catch (e) { throw e instanceof Unreadable ? new ToolError(e.message) : e; }
      const { sheet, raster } = plan, printed = printedScales(sheet), labels = roomLabels(sheet, units), size = (mm: number) => formatLength(Math.round(mm / (units === 'in' ? 25.4 / 8 : 1)) * (units === 'in' ? 25.4 / 8 : 1), units);
      let per = printed.length === 1 ? printed[0].mm : 0, how = per ? `Scale: ${printed[0].words}, as printed on the sheet` : '';
      if (a.scale !== undefined) { const [s] = printedScales({ paper: true, words: [{ x: 0, y: 0, w: 1, h: 1, s: a.scale }] }); if (!s) throw new ToolError(`“${a.scale}” is not a scale. Write it as 1/4" = 1'-0" or 1:50.`); if (!sheet.paper) throw new ToolError('A picture has no paper size, so a printed scale says nothing about it. Use “known” instead: both ends of something whose size is printed.'); per = s.mm; how = `Scale: ${s.words}, as you gave it`; }
      if (a.known) { if (Math.hypot(a.known.to[0] - a.known.from[0], a.known.to[1] - a.known.from[1]) < 5) throw new ToolError('Both ends of “known” are in the same place.'); const long = mm(a.known.length, units, 'known.length'); if (!(long > 0)) throw new ToolError('known.length must be more than zero.'); per = scaleBetween(a.known.from as Point, a.known.to as Point, long); how = 'Scale: by the size you gave'; }
      const say = [`Page ${sheet.page} of ${sheet.pages}, ${Math.round(sheet.width)} x ${Math.round(sheet.height)} ${sheet.paper ? 'points' : 'pixels'}.`, how ? `${how}.${a.known ? '' : ' A print can be made at another size than drawn: check it with one printed size.'}` : printed.length ? `The sheet prints several scales: ${printed.map(s => s.words).join(', ')}. Say with “scale” which one the plan has.` : 'No scale could be read. Give “known”, or “scale” if you see it in the picture.',
        labels.length ? `Named on the sheet:\n${labels.map(l => `- ${l.name}${l.sizeWords ? `, ${l.sizeWords}` : ''}, at ${l.at.map(Math.round).join(', ')}`).join('\n')}` : 'It has no names of rooms that can be read as text.'];
      const rooms: PlanRoom[] = [];
      if (a.rooms.length && !per) throw new ToolError(`The scale has to be set first. ${say[1]}`);
      for (const r of a.rooms) {
        const low = r.name.trim().toLowerCase(), label = labels.find(l => l.name.toLowerCase() === low) ?? (r.at || r.outline ? undefined : labels.find(l => l.name.toLowerCase().includes(low))), at = (r.at ?? label?.at) as Point | undefined;
        if (!r.outline && !at) throw new ToolError(`The sheet names no room “${r.name}”. ${labels.length ? `It names: ${labels.map(l => l.name).join(', ')}.` : ''} Give “at”, a point inside it, or its “outline”.`);
        const found = r.outline ? null : roomOnSheet(sheet, raster, at!, per, label?.size);
        if (!r.outline && !found) throw new ToolError(`No closed walls were found round “${r.name}”. Look closer with “look_at”, and give its corners as “outline”.`);
        const outline = found?.outline ?? tidyOutline(ontoLines((r.outline as Ring).map(p => { const s = snapPlan(p, sheet.lines, 80 / per); return s.to === 'corner' ? s.at : p; }), sheet.lines, 60 / per), per), odd = Array.isArray(r.walls) ? r.walls.find(n => n > outline.length) : undefined;
        if (odd) throw new ToolError(`“${r.name}” has ${outline.length} sides, so there is no side ${odd}.`);
        const name = rooms.some(x => x.name === r.name) ? `${r.name} ${rooms.length + 1}` : r.name;
        rooms.push(newPlanRoom(name, a.page, outline, units, { leave: (r.leave_out as Ring[] | undefined) ?? found?.inside ?? [], doors: found?.doors ?? [], size: label?.size ?? null, sizeWords: label?.sizeWords ?? '', walls: outline.map((_, i) => r.walls === 'all' || Array.isArray(r.walls) && r.walls.includes(i + 1)), ...r.wall_height ? { height: mm(r.wall_height, units, `wall_height of ${r.name}`) } : {} }));
      }
      for (const r of rooms) {
        const [w, h] = roomSize(r, per), off = offPrinted(r, per);
        say.push(`${r.name}: ${size(w)} across, ${size(h)} up the sheet, ${(roomArea(r, per) / (units === 'in' ? SQFT_MM2 : 1e6)).toFixed(1)} ${units === 'in' ? 'sq ft' : 'm²'}${r.leave.length ? ` without ${plural(r.leave.length, 'part')} left out` : ''}${r.doors.length ? `, ${plural(r.doors.length, 'opening')} in its walls` : ''}.${off === null ? '' : off <= PRINTED_WITHIN ? ` The sheet says ${r.sizeWords}: it agrees.` : ` CHECK: the sheet says ${r.sizeWords}. A tub or counter may end the floor there, a side may be off, or the scale is not right.`}\n  Sides: ${r.outline.map((p, i) => { const q = r.outline[(i + 1) % r.outline.length]; return `${i + 1} from ${p.map(v => Math.round(v * 10) / 10).join(', ')} ${size(Math.hypot(q[0] - p[0], q[1] - p[1]) * per)}${r.walls[i] ? ' (tile)' : ''}`; }).join('; ')}`);
      }
      if (rooms.length && a.build) {
        const { more } = await change(a.job!, was => { const right = was.surfaces.length ? freePlace(was).x : 0, made = planSurfaces(rooms, { [a.page]: per }, was, { x: right, y: 0 }); if (made.problems.length) throw new ToolError(made.problems.join(' ')); return { job: { ...was, surfaces: [...was.surfaces, ...made.surfaces] }, more: made }; });
        say.push(`Added ${plural(more.surfaces.length, 'surface')}:`, ...more.surfaces.map(s => `- ${s.id} “${s.name}”${s.openings.length ? `, with ${s.openings.map(o => o.id).join(', ')}` : ''}`), ...more.notes);
      } else if (rooms.length) say.push('Nothing is built yet. When the outlines are right, call again with “build”: true and a “job”.');
      const part = a.look_at ? { x0: a.look_at[0], y0: a.look_at[1], x1: a.look_at[2], y1: a.look_at[3] } : undefined; if (part && !(part.x1 - part.x0 > 5 && part.y1 - part.y0 > 5)) throw new ToolError('“look_at” is left, top, right, bottom, in the units of the sheet.');
      return { text: say.join('\n'), jpeg: await planPicture(plan, rooms, part) };
    }),

    tool('find_products', 'Find real products', 'Searches the app’s catalog of real tile-installation products: tile, trim, profiles, mortar, grout, waterproofing, drains, tools and more, each with its maker’s item number, sizes, limits and the page it was read on. Search by words, size, item number, shelf, maker, or profile height to match a tile. With few results, or with “product”, all that is known is given: coverage by trowel, cure times, what it needs beside it. Then use_product puts one into the job. It holds a part of what is sold, and no prices.', {
      tones: z.string().optional().describe('For composing: words for one series, such as "keystones 2 hexagon" or "zellige neo 3 x 12". Gives all its colors in each size and shape that can lie together, over all products it is sold in, from dark to light, and says where the step between two is wide. “suits” and “least_dcof” hold for it too: with "suits": ["exterior"] only tile whose maker allows it outdoors'), text: z.string().optional().describe('Words that must all fit, in any order, with or without hyphens and accents: "white subway 3 x 6", "jolly satin aluminum", an item number. pink, red, orange, yellow, green, teal, blue, purple and brown also find tile whose color is that but whose name is not, such as Blush'), shelf: z.enum(SHELVES.map(s => s.id) as [string, ...string[]]).optional().describe(SHELVES.map(s => `${s.id}: ${s.kinds.map(k => KIND_NAMES[k].toLowerCase()).join(', ')}`).join('; ')), maker: z.string().optional(), product: z.string().optional().describe('The id of one product, for everything about it'), pattern: z.enum(['any', ...PATTERN_KINDS] as [string, ...string[]]).optional().describe('Only tile with this pattern on its face, for a design made by turning it; says what its arrangements make. “text”, “maker”, “suits” and “least_dcof” narrow it further'),
      color: z.string().optional().describe('Tile nearest to a color, over all series and whatever its maker calls it: hex ("#5b6f4e") or words ("pale sage", "deep teal"). “text” (such as "glossy 3 x 12", "hexagon"), “maker”, “suits” and “least_dcof” narrow it. The way in when the color comes before the tile'),
      suits: z.array(z.enum(['wet', 'floors', 'exterior', 'shower_floor'])).optional().describe('Only what its source says suits all of these. shower_floor: only tile whose maker allows it on a shower floor'), least_dcof: z.number().min(0).max(2).optional().describe('Only tile whose maker prints a wet slip resistance (DCOF) of at least this. 0.42 is what is quoted from ANSI A326.3 for level indoor floors walked on when wet: an entry at an outside door, a bathroom, a kitchen. Tile that says none is left out'), forTileThickness: length.optional().describe('For edge profiles: heights that match a tile this thick'), grout: z.string().optional().describe('Finds grout by color and kind over all makers: "warm gray epoxy", "cream, ready-mixed", "dark sanded". Answers with the colors of each line and the sealant that matches'), forJoint: length.optional().describe('For grout: only lines whose maker allows this joint'), most: z.number().int().min(1).max(60).default(12),
    }, async asked => {
      const pan = !!asked.suits?.includes('shower_floor'), a = { ...asked, suits: asked.suits?.filter(s => s !== 'shower_floor') }, whole = catalog(), all = pan ? { ...whole, products: whole.products.filter(p => p.showerFloor === 'yes') } : whole, makers = [...new Set(all.products.map(p => p.maker))].sort(), maker = a.maker && makers.find(m => fold(m).includes(fold(a.maker!)));
      if (a.maker && !maker) throw new ToolError(`The catalog has nothing from “${a.maker}”. It has: ${makers.join(', ')}.`);
      if (a.tones !== undefined) return { text: tonesText(all, a.tones, maker || undefined, { suits: a.suits, dcof: a.least_dcof }) };
      if (a.grout !== undefined || a.forJoint !== undefined && !a.product) {
        const words = `${a.grout ?? ''} ${a.text ?? ''}`, list = findGrouts(all, { text: words, maker: maker || undefined, joint: a.forJoint === undefined ? undefined : mm(a.forJoint, 'in', 'forJoint') }), lines = Map.groupBy(list, x => x.p);
        if (!list.length) return { text: `No grout fits. Say it in fewer words: a color (warm gray, cream, charcoal), light or dark, cement, ready-mixed or epoxy. Makers: ${[...new Set(all.products.filter(isGroutLine).map(p => p.maker))].join(', ')}.` };
        // Some of every line, so that one maker does not fill the answer.
        const each = Math.max(2, Math.floor(a.most / lines.size));
        return { text: [`${list[0].near ? `No grout is ${list[0].near} by name. Nearest to it: ` : ''}${plural(list.length, 'color')} in ${plural(lines.size, 'line')}. Colors are as judged from a screen; compare real samples.`, ...[...lines].slice(0, a.most).map(([p, l]) => `- ${p.id}: ${p.maker} ${p.name} (${groutMake(p)}${p.joint ? `, joints ${p.joint.join(' to ')}` : ', joint range not read'})\n${[...new Set([...truest(words, l), ...l])].slice(0, each).map(({ i }) => { const m = matchingSealants(all, p, i)[0]; return `    ${i.name}, ${i.color}${i.sku ? `, item ${i.sku}` : ''}${m ? `; sealant to match: ${m.p.id}, ${m.i.name}${m.i.sku ? `, item ${m.i.sku}` : ''}` : ''}`; }).join('\n')}${l.length > each ? `\n    and ${l.length - each} more` : ''}`)].join('\n') };
      }
      if (a.text) a.text = asWritten(all, a.text);
      if (a.color !== undefined && !a.product) {
        if (a.pattern !== undefined) throw new ToolError('Give “color” or “pattern”, not both: a pattern has several colors.');
        const want = wantedColor(a.color); if (!want) throw new ToolError(`“${a.color}” is no color this search knows by name. Give it as hex, such as "#6e2b2a" for a dark brown red, or in common words: pale sage, dark moss green, deep teal, terracotta.`);
        const dcof = a.least_dcof, list = byColor(findProducts(dcof === undefined ? all : { ...all, products: all.products.filter(p => p.dcof !== null && p.dcof >= dcof - 1e-9) }, { text: a.text, maker: maker || undefined, suits: a.suits, shelf: 'tile' }), want.color).slice(0, a.most);
        if (!list.length) return { text: 'No tile of one color fits the rest of what was asked. Leave out words of “text”, or “suits”.' };
        return { text: [`Tile nearest to ${want.color}${want.said ? `, which stands for “${want.said}” here` : ''}, over all series, at most two colors of each. Give another hex to aim better.`, ...list.map(n => { const sizes = [...new Set(n.items.map(i => i.name.split(', ').slice(1).join(', ')).filter(Boolean))]; return `- ${n.items[0].name.split(',')[0]} ${n.color}${n.read ? '' : ' (only judged from its name)'}, ${howNear(n.gap)}: ${n.product.id}${sizes.length ? `; ${sizes.slice(0, 5).join(', ')}${sizes.length > 5 ? ` and ${sizes.length - 5} more` : ''}` : ''}${onlyCounted(n.product, n.items[0]) ? '; NOT DRAWN, only counted' : ''}`; }), ...list[0].gap >= 20 ? ['Nothing in the catalog really has this color.'] : [], 'For its neighbors in the same size, from dark to light, ask with “tones” and the product. Colors on screen are averages; compare a real sample.'].join('\n') };
      }
      const query = { text: a.text, shelf: a.shelf, maker: maker || undefined, suits: a.suits, height: a.forTileThickness === undefined ? undefined : mm(a.forTileThickness, 'in', 'forTileThickness') }, firm = a.least_dcof === undefined ? all : { ...all, products: all.products.filter(p => p.dcof !== null && p.dcof >= a.least_dcof! - 1e-9) };
      if (a.pattern !== undefined && !a.product) {
        const want = a.pattern as Parameters<typeof patterned>[1], list = patterned(findProducts(firm, { ...query, shelf: undefined, kind: 'tile' }), want), what = want === 'any' ? 'a pattern' : `the pattern “${MOTIFS[want].name}”`;
        if (!list.length) { const else_ = patterned(findProducts(firm, { kind: 'tile' }), want); return { text: `No tile with ${what} fits the rest of what was asked.${else_.length ? ` Without that there ${else_.length === 1 ? 'is' : 'are'} ${else_.length}, such as ${else_.slice(0, 4).map(f => f.product.id).join(', ')}.` : ` None in the catalog has it. There are: ${PATTERN_KINDS.filter(k => patterned(findProducts(all, { kind: 'tile' }), k).length).join(', ')}.`}` }; }
        const said = list.filter(f => f.named), ours = list.filter(f => !f.named), line = (f: typeof list[number]) => `${tileLine(f)}${want === 'any' ? `; ${MOTIFS[f.kind].name}` : ''}${f.makes.length ? `\n    turned with compose: ${f.makes.slice(0, 3).join('; ')}` : ''}`;
        return { text: [`${plural(list.length, 'product')} with ${what}${list.length > a.most ? `, the first ${a.most}` : ''}. The drawing on the tile is our own, not the maker’s: look at the maker’s page before it is ordered.`, ...said.slice(0, a.most).map(line), ...ours.length && said.length < a.most ? [`Only drawn so by us, because the maker’s name does not say what the pattern is:`, ...ours.slice(0, a.most - said.length).map(line)] : []].join('\n') };
      }
      const found: Found[] = a.product ? [chosenProduct(a.product, a.text)] : findProducts(firm, query);
      if (!found.length && a.text) {
        const near = nearest(firm, query), unknown = near[0]?.without.length ? [...new Set(near.flatMap(n => n.without))].filter(w => !findProducts(all, { text: w }).length) : [];
        // Tile that fits the words but not the slip resistance is named as such: it must never pass for an answer.
        const slippery = firm === all ? [] : findProducts(all, query), rest = slippery.length ? [`No tile whose maker prints a DCOF of ${a.least_dcof} or more fits these words. ${plural(slippery.length, 'product')} fit the words but do NOT meet it: ${slippery.slice(0, 5).map(({ product: p }) => `${p.id} (${p.dcof === null ? 'its maker prints no DCOF' : `DCOF ${p.dcof}`})`).join(', ')}${slippery.length > 5 ? ', …' : ''}.`] : [];
        if (near.length || rest.length) return { text: [...rest, ...unknown.length ? [`Nothing in the catalog has ${unknown.map(w => `“${w}”`).join(' or ')} in it, so if that is what is needed, the catalog does not have it. Tile and mortar from a maker’s page can be added with set_material.`] : [], ...near.length ? [near[0].without.length ? `Nothing fits every word${firm === all ? '' : ` and has a DCOF of ${a.least_dcof}`}. Without some of them:` : 'Found:'] : [], ...near.map(n => `${n.without.length ? `Without ${n.without.map(w => `“${w}”`).join(' and ')}, ` : ''}${plural(n.found.length, 'product')}:\n${n.found.slice(0, Math.max(2, Math.ceil(a.most / near.length))).map(({ product: p, items }) => p.kind === 'tile' || p.kind === 'mosaic' ? tileLine({ product: p, items }) : `- ${p.id}: ${p.maker} ${p.name} (${KIND_NAMES[p.kind]}), ${plural(items.length, 'item')}: ${items.slice(0, 3).map(i => itemLine(i)).join('; ')}${items.length > 3 ? '; …' : ''}`).join('\n')}`)].join('\n') };
      }
      if (!found.length) return { text: `Nothing in the catalog fits. Try fewer words. Makers: ${makers.join(', ')}. What is not here can be added with set_material, from a page you have read.` };
      if (found.length <= 3) { const said = found.map(f => productText(f.product, f.items, a.product ? 60 : 20)), told = said.filter(t => t.includes(LIKENESS)).length; return { text: told > 1 ? [...said.map(t => t.replace(` ${LIKENESS}`, '')), LIKENESS].join('\n\n') : said.join('\n\n') }; }
      const shown = found.slice(0, a.most), tiles = shown.filter(f => f.product.kind === 'tile' || f.product.kind === 'mosaic'), rest = shown.filter(f => !tiles.includes(f));
      return { text: [`${plural(found.length, 'product')}${found.length > a.most ? `, the first ${a.most}` : ''}. For all about one, call again with its id as “product”.${tiles.length ? ' “item” of a tile is its color and size as they stand here, such as "Argilla, 8 x 8".' : ''}`,
        // What is the same of many tiles is said once, over them.
        ...[...Map.groupBy(tiles, f => f.product.about)].flatMap(([about, of]) => [about, ...of.map(tileLine)]),
        ...rest.map(({ product: p, items }) => `- ${p.id}: ${p.maker} ${p.name} (${KIND_NAMES[p.kind]}). ${p.about}\n    ${plural(items.length, 'item')}: ${items.slice(0, 3).map(i => itemLine(i)).join('; ')}${items.length > 3 ? '; …' : ''}`)].join('\n') };
    }, true),

    tool('job_copies', 'Copies of the jobs, and the way back', 'The app copies all jobs by itself to a second place: beside the jobs until the user chooses another disk or a synced folder on the start page. Without “do”: when the last copy was made, what is in each, and what stands in the way. Use it when a job is lost or was spoiled long ago (for a change made just now, undo is quicker), or to copy before a big change. A job that is brought back never replaces one that is there. Choosing the place is left to the user.', {
      do: z.enum(['copy_now', 'bring_back']).optional(), copy: z.string().optional().describe('For bring_back: which copy, as named in the answer, such as SHOP-PC/2026-12-24'), jobs: z.array(z.string()).min(1).optional().describe('For bring_back: ids of the jobs, from the answer; everything when left out, also the library, rates and usual ways where there are none'),
    }, async a => {
      const said = <T>(work: Promise<T>) => work.catch(e => { throw e instanceof Refused ? new ToolError(e.message) : e; });
      if (a.do === 'copy_now') await said(client.copiesNow());
      if (a.do === 'bring_back') {
        if (!a.copy) throw new ToolError('Say which copy to bring back from: call this without “do” to see them.');
        const r = await said(client.copiesBack(a.copy, a.jobs ?? null));
        return { text: [r.jobs.length ? `Brought back: ${r.jobs.map(j => `${j.name} (${j.id})`).join(', ')}.` : 'No job was brought back.', ...r.shared.length ? [`Also: ${r.shared.join(', ')}.`] : [], ...r.left.map(x => `- ${x}`)].join('\n') };
      }
      const s = await client.copies(); if (s.to === null) return { text: 'No copies are made yet. Ask the user to choose a place for them: start page of the app, “Keep copies somewhere else”.' };
      const list = s.problem ? [] : await said(client.copiesList());
      return { text: [`Copies go to ${s.to}. Last one: ${s.last ?? 'none yet'}${s.behind ? ', and something changed since' : ''}.`, ...s.problem ? [`TO SETTLE: ${s.problem}`] : [], ...s.sameDisk ? ['TO SETTLE: that is the disk the jobs are on, so it does not help when the disk fails.'] : [], ...list.map(c => `- ${c.copy}${c.here ? '' : ' (another PC)'}: ${c.jobs.map(j => `${j.name} (${j.id})`).join(', ')}`)].join('\n') };
    }),

    tool('catalog_updates', 'Keep the catalog up to date', 'How up to date the catalog is: when each maker was last looked at, what its site has changed since, and what was taken in. The app does this by itself, lightly about once a month and completely once a year; “look” does the light part now, “take” reads what a maker changed (or all of it) and takes it in. Both go on in the background for minutes: call again without “do” to see how far. With “job”, says which products of that job are gone or changed since they were chosen, and what could take their place. Jobs never change by themselves: use_product with “replace” does it.', {
      do: z.enum(['look', 'take', 'read_all', 'switch_on', 'switch_off']).optional().describe('read_all reads every page of the maker again, which takes an hour or more'), maker: z.string().optional().describe('For take and read_all: the id from the answer, such as daltile'), job: jobId.optional(),
    }, async a => {
      if ((a.do === 'take' || a.do === 'read_all') && !a.maker) throw new ToolError(`Say which maker: ${(await client.catalog()).makers.map(m => m.id).join(', ')}.`);
      if (a.do === 'look') await client.catalogLook(); else if (a.do === 'take' || a.do === 'read_all') { try { await client.catalogTake(a.maker!, a.do === 'read_all'); } catch (e) { if (e instanceof Refused && e.status === 404) throw new ToolError(`${e.message} There are: ${(await client.catalog()).makers.map(m => m.id).join(', ')}.`); throw e; } } else if (a.do) await client.catalogOn(a.do === 'switch_on');
      const s = await client.catalog(), news = a.job ? newsOf(readJob((await known(a.job)).text), catalog()) : [];
      return { text: [`${s.on ? 'The app looks for changes by itself.' : 'Looking for changes by itself is switched off.'}`,
        ...s.makers.map(m => `- ${m.id}: ${plural(m.items, 'item')}. Last look ${m.looked || 'never'}, last full reading ${m.full || 'never'}${s.on ? `, next ${m.nextLook} and ${m.nextFull}` : ''}.${m.busy ? ` Now ${m.busy.what}, ${m.busy.done} of ${m.busy.of}.` : ''}${m.problem ? ` ${m.problem}` : ''} ${m.terms.says} (${m.terms.url}, read ${m.terms.read})${m.found ? ` Changed on its site and not taken in yet: ${m.found.fresh} new, ${m.found.changed} changed, ${m.found.gone} gone.` : ''}${m.taken ? ` Taken in on ${m.taken.on}: ${m.taken.counts.fresh} new, ${m.taken.counts.changed} changed, ${m.taken.counts.gone} gone${m.taken.gone.length ? ` (gone: ${m.taken.gone.slice(0, 8).join('; ')}${m.taken.counts.gone > 8 ? '; …' : ''})` : ''}.` : ''}`),
        `- The other makers have no reader yet; the app only asks whether their pages changed since they were read. ${s.sheetsBusy ? `Asking now, ${s.sheetsBusy.done} of ${s.sheetsBusy.of}.` : s.sheetsLooked ? `Last asked ${s.sheetsLooked}.` : `Not asked yet, next about ${s.nextSheets}.`}${s.others.some(o => o.changed.length) ? ` Changed: ${s.others.flatMap(o => o.changed.map(c => `${o.maker} ${c.title} (${c.on}) ${c.url}`)).slice(0, 20).join('; ')}.` : ''}`,
        ...a.job ? news.length ? ['In this job:', ...news.map(n => `- ${n.id}: ${n.says}${n.instead.length ? ` Instead: ${n.instead.map(x => `${x.name} (product ${x.product}, item ${x.item})`).join('; ')}.` : ''}`)] : ['Every product of this job is in the catalog as it was chosen.'] : []].join('\n') };
    }),

    tool('price_lists', 'The user’s own price lists', 'Reads a price list or showroom list of the user (PDF, Excel .xlsx, CSV) on this PC into the catalog: items that are new become products for find_products, items the catalog has already get the user’s price and what a box holds. Steps: (1) call with “file” and “maker”: the answer says what each column was taken for and how rows were read. (2) Compare a few rows with the list and correct with “columns” and “where_not_said”; ask the user what the list does not say, do not guess it. (3) “keep”: true. Without anything: the lists that are kept. With “job”: which prices that job lacks or has otherwise; “fill” puts them in. Prices are the user’s own: this tool does not show those of the list, and they must not be sent anywhere.', {
      file: z.string().optional().describe('Full path of the list on this PC'), maker: z.string().min(1).optional().describe('Whose products they are'), part: z.number().int().min(1).optional().describe('Which sheet or part, where the file has several'), dated: z.string().default('').describe('The date printed on the list'),
      columns: z.record(z.string(), z.enum(['', ...FIELDS])).optional().describe(`By the number of the column, from 1: ${FIELDS.map(f => `${f} (${FIELD_NAMES[f].toLowerCase()})`).join(', ')}; empty for not used. Of several price columns, price is the one the user pays`),
      where_not_said: z.strictObject({ kind: z.enum(Object.keys(KIND_NAMES) as [Kind, ...Kind[]]).optional(), made_of: z.enum(BODIES).optional(), price_per: z.enum(PERS).optional().describe('pack is the box, bag or roll'), sizes_in: z.enum(['in', 'cm', 'mm']).optional() }).optional().describe('What counts for rows that do not say it'),
      in_place_of: z.string().optional().describe('The id of the list it renews; left out, the list of this maker with the same headings, if there is one'), keep: z.boolean().default(false), remove: z.string().optional().describe('Takes the list with this id out; jobs keep what they have'), job: jobId.optional(), fill: z.enum(['empty', 'all']).optional().describe('empty: only prices the job lacks; all: also in place of prices it has, which the user may have typed'),
    }, async a => {
      const get = async () => { const { text, rev } = await client.shared('brands'); try { return { all: text === null ? [] : readBrands(text), rev }; } catch (e) { throw new ToolError((e as Error).message); } }, { all, rev } = await get();
      if (a.remove) { if (!all.some(l => l.id === a.remove)) throw new ToolError(`There is no list “${a.remove}”. There are: ${all.map(l => l.id).join(', ') || 'none'}.`); await client.setShared('brands', writeBrands(all.filter(l => l.id !== a.remove)), rev); return { text: `Taken out: ${a.remove}. Jobs keep the products and prices they have.` }; }
      if (a.job) {
        const say = (list: Priced[]) => list.map(x => `- ${x.name}, from ${x.from}`), found = listPrices(readJob((await known(a.job)).text), catalog());
        if (!a.fill) return { text: [`${plural(found.empty.length, 'price')} of the user’s lists that the job lacks:`, ...say(found.empty), `${plural(found.other.length, 'price')} that the job has otherwise:`, ...say(found.other)].join('\n') };
        const { more } = await change(a.job, was => { const now = listPrices(was, catalog()), list = a.fill === 'all' ? [...now.empty, ...now.other] : now.empty; return { job: takePrices(was, list), more: list }; });
        return { text: more.length ? [`Prices put in from the user’s lists: ${more.length}.`, ...say(more)].join('\n') : 'There was nothing to put in.' };
      }
      if (!a.file) return { text: all.length ? all.map(l => `- ${l.id}: ${l.maker}, ${l.file}${l.dated ? `, dated ${l.dated}` : ''}, read ${l.read}, ${plural(l.catalog?.products.reduce((n, p) => n + p.items.length, 0) ?? 0, 'item')} of its own, ${plural(l.own.filter(o => o.price).length, 'price')}${oldList(l, new Date().toISOString().slice(0, 10)) ? '. More than a year old: the user should ask for the current one' : ''}`).join('\n') : 'No price lists yet. Give “file”, the full path of a PDF, Excel or CSV list on this PC, and “maker”.' };
      if (!a.maker) throw new ToolError('Say whose products are on the list, as “maker”.');
      if (!LIST_TYPES.includes(extname(a.file).toLowerCase())) throw new ToolError(`“${a.file}” is not a list that can be read. It can be: ${LIST_TYPES.join(' ')}.`);
      if (!isAbsolute(a.file) || !existsSync(a.file) || !statSync(a.file).isFile()) throw new ToolError(`There is no file ${a.file}. Give its full path on this PC.`);
      let tables: Table[]; try { tables = await client.readList(basename(a.file), await openAsBlob(a.file)); } catch (e) { throw e instanceof Refused ? new ToolError(e.message) : e; }
      const biggest = tables.reduce((b, t, n) => t.rows.length > tables[b].rows.length ? n : b, 0), at = a.part ? a.part - 1 : biggest, table = tables[at]; if (!table) throw new ToolError(`There are ${tables.length} parts.`);
      const guess = guessLayout(table, all), columns = [...guess.columns]; for (const [k, f] of Object.entries(a.columns ?? {}) as [string, Field | ''][]) { const c = Number(k) - 1; if (!(c in columns)) throw new ToolError(`There is no column ${k}: they go from 1 to ${columns.length}.`); if (f) columns.forEach((x, n) => { if (x === f) columns[n] = ''; }); columns[c] = f; }
      const mine = all.filter(l => l.maker.toLowerCase() === a.maker!.toLowerCase()), old = a.in_place_of ? all.find(l => l.id === a.in_place_of) : mine.find(l => l.heads.join('|') === guess.heads.join('|')); if (a.in_place_of && !old) throw new ToolError(`There is no list “${a.in_place_of}”. There are: ${all.map(l => l.id).join(', ') || 'none'}.`);
      const layout = { ...guess, columns }, said = a.where_not_said ?? {}, was = old?.usual ?? guessUsual(table, layout), usual = { kind: said.kind ?? was.kind, body: said.made_of ?? was.body, per: said.price_per ?? was.per, unit: said.sizes_in ?? was.unit }, told = { id: old?.id ?? freeId(all, a.maker), maker: a.maker, file: basename(a.file), dated: a.dated, read: new Date().toISOString().slice(0, 10) };
      const r = readList(table, layout, usual, told, withoutLists()), use = r.rows.filter(x => x.state !== 'out'), out = r.rows.filter(x => x.state === 'out'), line = (x: ListRow) => `- ${x.at}: ${x.name}${x.sku ? `, item ${x.sku}` : ''}${x.pieces || x.area ? `, a box holds ${[x.pieces && `${x.pieces} pieces`, x.area].filter(Boolean).join(', ')}` : ''}${x.price ? `, priced per ${PER_NAMES[x.price.per]}` : ', no price'}${x.why ? `. ${x.why}` : ''}`;
      const text = [`${told.file}${tables.length > 1 ? `, part ${at + 1} of ${tables.length} (${tables.map((t, n) => `${n + 1}: ${t.name || 'no name'}, ${plural(t.rows.length, 'row')}`).join('; ')})` : ''}`, 'Columns:', ...layout.heads.map((h, n) => `  ${n + 1}. “${h}”: ${layout.columns[n] ? FIELD_NAMES[layout.columns[n] as Field].toLowerCase() : 'not used'}`),
        `Where a row does not say it: ${KIND_NAMES[usual.kind].toLowerCase()}, made of ${usual.body || '(not said)'}, price per ${usual.per ? PER_NAMES[usual.per] : '(not said)'}, sizes in ${usual.unit}.`, `${plural(use.filter(x => x.state === 'new').length, 'new item')}, ${use.filter(x => x.state === 'known').length} the catalog has already, ${out.length} left out.`, ...r.warnings,
        ...use.length ? ['As read, some of them:', ...use.slice(0, 12).map(line)] : [], ...use.some(x => x.why) ? ['To look at:', ...use.filter(x => x.why).slice(0, 8).map(line)] : [], ...out.length ? ['Left out:', ...out.slice(0, 12).map(x => `- ${x.at}: ${x.name}${x.sku ? `, item ${x.sku}` : ''}. ${x.why}`)] : []];
      if (!a.keep) return { text: [...text, 'Nothing is kept yet. Compare with the list, then call again with the same and “keep”: true.'].join('\n') };
      if (!use.length) throw new ToolError(`Nothing on it can be used yet.\n${text.join('\n')}`);
      await client.setShared('brands', writeBrands(putList(all, keep(r, layout, usual, told))), rev);
      return { text: [...text, `Kept as “${told.id}”${old ? `, in the place of the one read ${old.read}` : ''}. Find its products with find_products; jobs get its prices as products are chosen, and older jobs with “job” and “fill”.`].join('\n') };
    }),

    tool('use_product', 'Put a real product into a job', 'Takes a product from the catalog into the job with its item number, facts and source. Tile, grout, mortar, membrane and trim become materials, which the drawings count; with “replace” it takes the place of a stand-in everywhere it is used. What is bought by the piece (drain, corners, seals, tray, spacers, trowel) becomes a part with a count; for boards and the like, “enoughFor” works the count out from surfaces.', {
      job: jobId, product: z.string().describe('Id from find_products'), item: z.string().optional().describe('Item number, or words that fit only one of its items'), replace: z.string().optional().describe('Id of the material of the job it takes the place of'),
      coverage: z.string().optional().describe('For mortar and the like: the line of its coverage that counts, word for word, such as the trowel. The low end is used'), count: z.number().min(0).optional().describe('For parts: how many. 1 when left out'), enoughFor: z.array(z.string()).optional().describe('For parts sold by coverage: ids of the surfaces it is for'), note: z.string().optional().describe('For parts: where it goes, or why'),
    }, async a => {
      const { p, i } = chosen(a.product, a.item), warn: string[] = [];
      const { more, job } = await change(a.job, was => {
        if (a.enoughFor) for (const id of a.enoughFor) if (!was.surfaces.some(s => s.id === id)) throw new ToolError(`There is no surface “${id}”. ${listed(was.surfaces)}`);
        const count = a.enoughFor ? enoughFor(was, p, i, a.enoughFor, a.coverage) : a.count;
        if (count === null) throw new ToolError(`${p.name}: its source gives no coverage${coverageChoices(p, i).length > 1 ? ' that is chosen: name one line of it as “coverage”' : ''}, so give “count” instead.`);
        const { job, ...more } = useProduct(was, catalog(), p, i, { replace: a.replace, coverage: a.coverage, count, note: a.note });
        return { job, more };
      });
      if (more.part) return { text: `${onlyCounted(p, i) ? `NOT DRAWN: ${undrawn(p)} It is on the buying list, and lay_tile, looks and drawings cannot show it.\n` : ''}In the job, bought by the piece:\n${partLine(job.parts.find(x => x.id === more.id)!)}${needs(p)}` };
      const m = job.materials.find(x => x.id === more.id)!;
      if (coverageChoices(p, i).length > 1 && !m.packFor) warn.push(`Its coverage depends on the job, so packs are not counted yet. Call again with “replace”: "${m.id}" and “coverage” as one of: ${coverageChoices(p, i).map(c => `“${c.how}”`).join(', ')}.`);
      const mate = mateOf(catalog().products, p), other = mate && job.materials.findLast(x => x.id !== m.id && (x.product === mate.id || x.product === p.id && x.shape !== m.shape)); if (other) warn.push(`Stars and crosses lie only together, so its other half is in the job too: ${other.name} (${other.id}). lay_tile with ${m.shape === 'star' ? m.id : other.id} lays both; change_look with another cross or star changes that one.`);
      if (a.count !== undefined || a.enoughFor) warn.push('The drawings count this one, so the count given was not used.');
      const drawn = tileLookOf(p, i); if (drawn) warn.push(`Drawn as ${lookWords(drawn)}. ${LIKENESS} If the user knows better, set_material changes “color” and “look”, and library_material with “save” keeps it for every size of this color.`);
      const { fits, not, heights } = trimAgainst(job, p, i), f = (n: number) => formatLength(n, job.units), tiles = (list: Material[]) => list.map(t => `${t.name} (${f(t.thickness)})`).join(', '), take = heights.length ? ` In this finish that needs: ${heights.slice(0, 4).map(x => `${f(lengthMm(x.thickness!))}${x.sku ? `, item ${x.sku}` : ''}`).join('; ')}.` : ' It has no height for that in this finish.';
      const high = !not.length ? [] : [`${fits.length ? `Its height goes with ${tiles(fits)}, NOT with` : `WRONG HEIGHT: ${f(m.thickness)} does not go with the tile laid here,`} ${tiles(not)}.${take}`];
      return { text: [...high, `In the job:`, materialLine(job, m), ...a.replace ? [`It took the place of the material “${m.id}” and keeps that id, whatever the id says: go by the name.`] : [], ...warn].join('\n') + needs(p) };
    }),

    tool('my_library', 'The user’s own library', 'What the user keeps for all jobs: the materials they saved, often with their own prices and checked against the real product, so look here before the catalog. Or, with “show”: “ratings”, what they think of the inlay designs, worth reading before choosing or drawing one.', {
      show: z.enum(['materials', 'ratings']).default('materials'), text: z.string().optional().describe('Words that have to be in the name, brand, item number or kind'),
    }, async a => {
      if (a.show === 'ratings') {
        const { text } = await client.shared('ratings'), all = text === null ? {} : readAllRatings(text), lines = Object.entries(all).flatMap(([b, r]) => [...r.overall ? [`${b}, all together: ${r.overall}`] : [], ...Object.entries(r.ratings).map(([id, x]) => `- ${id}: ${x.verdict}${x.reasons.length ? ` (${x.reasons.join(', ')})` : ''}${x.note ? `. ${x.note}` : ''}`)]);
        return { text: lines.length ? lines.join('\n') : 'No ratings given in the app are waiting here. Those saved earlier are in inlay/designs/<batch>/ratings.json.' };
      }
      const all = await library(), words = (a.text ?? '').toLowerCase().split(/\s+/).filter(Boolean), hits = all.filter(m => { const said = `${m.name} ${m.maker} ${m.sku ?? ''} ${m.type}`.toLowerCase(); return words.every(w => said.includes(w)); });
      if (!all.length) return { text: 'The library is empty. The user saves materials to it in the app, and library_material does from here.' };
      return { text: hits.length ? `${hits.length} of ${plural(all.length, 'material')} in the library:\n${hits.slice(0, 60).map(m => `- ${materialLine(newJob('x', 'x', 'in'), m)}`).join('\n')}${hits.length > 60 ? `\n- and ${hits.length - 60} more: add words` : ''}` : `None of the ${all.length} fits these words. Use fewer.` };
    }, true),

    tool('library_material', 'Use or save a library material', 'Between a job and the user’s own library. With “use”, puts a material of the library into the job, in the place of another one with “replace”. With “save”, keeps a material of the job in the library for other jobs; nothing there is overwritten.', {
      job: jobId, use: z.string().optional().describe('Id from my_library'), replace: z.string().optional().describe('With “use”: id of the material of the job it takes the place of'), save: z.string().optional().describe('Id of a material of the job'),
    }, async a => {
      if ((a.use === undefined) === (a.save === undefined) || a.save !== undefined && a.replace !== undefined) throw new ToolError('Give either “use”, with “replace” if wanted, or “save”.');
      if (a.save !== undefined) {
        const job = readJob((await known(a.job)).text), m = job.materials.find(x => x.id === a.save);
        if (!m) throw new ToolError(`There is no material “${a.save}”. ${listed(job.materials)}`);
        for (let i = 0; ; i++) {
          const { text, rev } = await client.shared('materials'), was = text === null ? [] : readMaterials(text), next = merge(was, [m]);
          if (next.length === was.length) return { text: 'It was in the library already.' };
          try { await client.setShared('materials', writeMaterials(next), rev); return { text: `Saved to the library:\n${materialLine(job, next.at(-1)!)}${hasSource(m) ? '' : '\nIt is a stand-in and no real product yet.'}` }; }
          catch (e) { if (!(e instanceof Refused) || e.status !== 409 || i > 4) throw e; }
        }
      }
      const all = await library(), found = all.find(m => m.id === a.use);
      if (!found) throw new ToolError(`There is no “${a.use}” in the library. ${listed(all)}`);
      const { more, job } = await change(a.job, was => {
        if (a.replace !== undefined) {
          if (!was.materials.some(m => m.id === a.replace)) throw new ToolError(`There is no material “${a.replace}”. ${listed(was.materials)}`);
          const next = { ...found, id: a.replace }, why = conflict(was, next);
          if (why) throw new ToolError(why);
          return { job: { ...was, materials: putIn(was.materials, next) }, more: next.id };
        }
        const had = was.materials.find(m => same({ ...m, id: found.id }, found));
        if (had) return { job: was, more: had.id };
        const materials = merge(was.materials, [found]);
        return { job: { ...was, materials }, more: materials.at(-1)!.id };
      });
      return { text: `In the job:\n${materialLine(job, job.materials.find(m => m.id === more)!)}` };
    }),

    tool('set_material', 'Add or change a material', 'For what the catalog does not have (look there first, with find_products): adds a tile, stone, grout, mortar, sealant, waterproofing or trim to the job, or changes one (give its id). Use real products only with what you read on the maker’s or a seller’s page, and put that page in “source”. Never guess a SKU, price, rating or coverage: leave it out, and it stays marked as not known. Only a person can mark a material as checked.', {
      job: jobId, id: z.string().optional().describe('To change one that is there'), type: z.enum(['tile', 'stone', 'glass', 'grout', 'mortar', 'sealant', 'waterproofing', 'strip']).optional(), name: z.string().optional(), maker: z.string().optional().describe('Brand and series'), sku: z.string().optional().describe('Its item number, as read on that page'),
      shape: z.enum(['rectangle', 'hexagon', 'picket', 'diamond', 'fish-scale', 'lantern', 'triangle', 'star', 'cross', 'round', 'pebble']).optional(), size: z.tuple([length, length]).optional().describe('[long side, short side] lies flat, [short, long] stands. For a strip [length of a piece, width]. A hexagon is measured from flat side to flat side, given twice. Use the real size, not the nominal one, when it is known'), thickness: length.optional(),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('Its main color, #rrggbb'), finish: z.enum(['gloss', 'satin', 'matte', 'textured']).optional(), surface: z.enum(SURFACE_IDS).optional().describe(`What the finish is made of, which decides how it shines in pictures; it sets “finish” by itself. ${SURFACE_IDS.map(k => `${k}: ${SURFACES[k].about}`).join('; ')}. Go by the maker’s own words`), edge: z.enum(['rectified', 'pressed']).optional().describe('rectified: sides ground to size, sharp. pressed: slightly rounded'), look: z.enum([...new Set([...Object.keys(LOOKS), ...Object.keys(TILE_KINDS)])] as [TileKind]).optional().describe('What its face looks like in drawings and pictures, made to go with its color. Tile from the catalog has a look already, made from its maker’s words'), veinColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      relief: z.strictObject({ form: z.enum(['flat', 'flutes', 'waves', 'bevel', 'cushion', 'pyramid', 'ledger', 'weave', 'dots', 'grain', 'uneven']).describe('flutes, waves, bevel, cushion (rounded edges), pyramid and ledger (stacked stone) have true depth: they stand out in 3D and pictures and a cut shows their profile. The others are fine relief'), height: length.optional().describe('From the lowest to the highest point of the face; “thickness” is measured at the highest'), spacing: length.optional().describe('From rib to rib or wave to wave, the width of a bevel or rounded edge, or the height of a course of stacked stone') }).optional().describe('For tile that is not flat. Only how it is drawn: cuts, mortar and grout still count the face as flat'),
      variation: z.number().min(0).max(100).optional().describe('How much tiles differ in lightness, percent; 3 is even, 15 lively'),
      motif: z.strictObject({ kind: z.enum(Object.keys(MOTIFS) as [MotifKind, ...MotifKind[]]), colors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(2).max(3) }).nullable().optional().describe('A pattern on the face of every tile, for tile that is sold patterned: our own drawing of that kind, colors from the ground up. It sets “color” to their average. Only rectangles and hexagons. compose turns such tile one by one into circles, waves, diamonds. null takes it away'),
      wetAreas: z.enum(['yes', 'no', 'unknown']).optional(), floors: z.enum(['yes', 'no', 'unknown']).optional(), exterior: z.enum(['yes', 'no', 'unknown']).optional(), dcof: z.number().min(0).max(2).nullable().optional(), source: z.string().optional().describe('The page these facts were read on, and the day'),
      sheet: z.strictObject({ across: z.number().int(), up: z.number().int(), joint: length, offset: z.number().min(0).max(1).default(0) }).nullable().optional().describe('For small tile on sheets: tiles across and up, and the joint between them'),
      pack: z.strictObject({ kind: z.enum(['box', 'sheet', 'bag', 'pail', 'tube', 'roll', 'piece']), pieces: z.number().nullable().default(null), sqft: z.number().nullable().default(null).describe('What one pack covers'), litres: z.number().nullable().default(null) }).optional(), price: z.strictObject({ amount: z.number().min(0), per: z.enum(['piece', 'pack', 'sqft', 'm2', 'ft', 'm']) }).nullable().optional(),
    }, async a => {
      const { more, job, changes } = await change(a.job, was => {
        const had = a.id === undefined ? null : was.materials.find(m => m.id === a.id);
        if (had === undefined) throw new ToolError(`There is no material “${a.id}”. ${listed(was.materials)} To add one, leave “id” out.`);
        if (!had && (!a.type || !a.name)) throw new ToolError('A new material needs at least “type” and “name”.');
        if (!had && ['tile', 'stone', 'glass'].includes(a.type!) && (!a.size || !a.color)) throw new ToolError('A new tile needs “size” and “color” too.');
        const base = had ?? { ...newMaterial(['stone', 'glass'].includes(a.type!) ? 'tile' : a.type as 'tile'), type: a.type! }, { job: _, id: __, size, thickness, look, veinColor, relief, sheet, pack, motif, ...rest } = a, u = was.units;
        if (motif && !bearsMotif({ shape: a.shape ?? base.shape })) throw new ToolError('A pattern on the face is drawn on rectangles and hexagons only.');
        const face = motif && { kind: motif.kind, colors: motif.colors.map(c => c.toLowerCase()) };
        const looks: Partial<Material> & Pick<Material, 'veins'> = !look ? { ...a.color && base.product ? recolored(base, a.color.toLowerCase()) : { veins: base.veins }, relief: base.relief }
          : { marks: undefined, bumps: undefined, ...look in LOOKS ? structuredClone(LOOKS[look as keyof typeof LOOKS].look) : faceOf(look, (a.color ?? base.color).toLowerCase(), null, a.finish ?? base.finish, size ? Math.max(...size.map(n => mm(n, u, 'size'))) : Math.max(...base.size), a.variation ?? base.variation) };
        if (relief?.form === 'flat') Object.assign(looks, { bumps: undefined, relief: { ...looks.relief, height: 0 } });
        else if (relief) {
          const usual = USUAL_RELIEF[relief.form], known = relief.form === (base.bumps ?? 'uneven') && base.relief.height > 0 ? base.relief : usual, height = relief.height === undefined ? known.height : mm(relief.height, u, 'height'), spacing = relief.spacing === undefined ? known.spacing : mm(relief.spacing, u, 'spacing');
          const thick = thickness === undefined ? base.thickness : mm(thickness, u, 'thickness');
          if (height <= 0 || spacing <= 0) throw new ToolError('Relief needs a height and a spacing above 0, or the form “flat”.');
          if (isShaped({ bumps: relief.form === 'uneven' ? undefined : relief.form, relief: { height, spacing } }) && height > thick * 0.65) throw new ToolError(`A relief ${formatLength(height, u)} high leaves too little of a tile ${formatLength(thick, u)} thick. Give “thickness” at its highest point too: at least ${formatLength(height / 0.65, u)}.`);
          Object.assign(looks, { bumps: relief.form === 'uneven' ? undefined : relief.form, relief: { height, spacing } });
        }
        const patch = { ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)), ...looks, ...veinColor ? { veins: { ...looks.veins, color: veinColor.toLowerCase() } } : {}, ...face ? { motif: face, color: averageOf(face, { shape: a.shape ?? base.shape, size: size ? size.map(n => mm(n, u, 'size')) as [number, number] : base.size }) } : motif === null ? { motif: undefined, ...a.color ? { color: a.color.toLowerCase() } : {} } : a.color ? { color: a.color.toLowerCase(), motif: undefined } : {}, ...size ? { size: size.map(n => mm(n, u, 'size')) } : {}, ...thickness !== undefined ? { thickness: mm(thickness, u, 'thickness') } : {},
          ...sheet !== undefined ? { sheet: sheet && { ...sheet, joint: mm(sheet.joint, u, 'joint') } } : {}, ...pack ? { pack: { kind: pack.kind, pieces: pack.pieces, litres: pack.litres, area: pack.sqft === null ? null : tidy(pack.sqft * 304.8 ** 2) } } : {} } as Partial<Material>;
        const next = editMaterial(base, patch), why = had && conflict(was, next);
        if (why) throw new ToolError(why);
        return { job: { ...was, materials: had ? was.materials.map(m => m === had ? next : m) : [...was.materials, next] }, more: next.id };
      });
      return { text: `${a.id ? told(changes) : 'Added.'}\n${materialLine(job, job.materials.find(m => m.id === more)!)}` };
    }),

    tool('lay_tile', 'Lay tile', 'Lays field tile on one or more surfaces, in place of the field tile there, and finds the starting point with the fewest narrow cuts; rows meet round the corners of a room, and run on from floor to floor through doorways where the same tile goes on: name all these floors in one call, so that the start suits every room. With “area”, only on a part, in front of what is there: an accent band or panel. Patterns that need a second size beside the tile get it made as a stand-in to replace with a real product; a pattern of another shape (hexagon for a rectangle) is refused, with those that fit.', {
      job: jobId, surfaces: z.union([z.enum(['all', 'walls', 'floors', 'bare']), z.array(z.string()).min(1)]).describe('Ids of surfaces, or: all; walls, everything upright, also curb and niche sides; floors; bare, everything with nothing on it yet'), tile: z.union([z.string(), PRODUCT]).describe('Id of a tile of the job, or a product from find_products. Penny rounds, octagon and dot, basketweave and the like bring their own pattern, and the second tile of their sheet'), pattern: z.enum(PATTERNS).optional().describe('running-bond when left out, or the pattern of the tile’s own shape'), offset: z.number().min(0).max(1).optional().describe('For running-bond: how far each row moves, 0.5 is half a tile. When left out it is half, or the limit of the job for long tile (a third)'),
      joint: length.optional().describe('Grout joint; 1/8 in when left out, and 0 for stacked stone. 0 is also right for other tile set tight: then no grout is counted'), grout: GROUT_ASKED.optional().describe('Id of a grout of the job, a product with its item, or a look, for which the real color nearest to it beside the tile is taken. When left out, inside a niche that of the wall round it, elsewhere the one laid last, or else the one of the job nearest in color to the tile'), mortar: z.string().optional(), turned: z.number().min(-360).max(360).optional().describe('Degrees; 90 stands the tile up, 45 lays it on the diagonal'), start: z.enum(['best', 'corner']).default('best').describe('corner: a whole tile in the lower left'), niche_within: WITHIN, fit_niches: z.union([z.boolean(), z.literal('with_tile')]).default(false).describe('"with_tile" moves the tile side to side as well where only that brings all sides of a niche to a joint, and says what the cuts at the ends of the wall are then. true: Then sizes every niche built on site in these walls so that its sides lie at joints and no tile is cut there, and moves ready-made ones to the nearest joint. The usual wish for a niche that is not built yet; never for one that is there'),
      area: z.strictObject({ left: length, up: length, width: length, height: length }).optional().describe('A joint lies along each side inside it: for one row of 3 in tile with 1/8 in joints give a height of 3 1/4 in'),
      lines: z.strictObject({ tile: z.union([z.string(), PRODUCT]).describe('A pencil, liner, rail or narrow tile'), every: z.number().int().min(1).max(6).describe('How many rows of the tile lie between two lines') }).optional().describe('A thin line in the joints between rows all over the wall, at every so many rows, in one call: {"tile": {"product": …, "item": …}, "every": 3}. For tile in level rows (grid, or running-bond with its offset); with turned: 90 the lines stand upright between its columns. Counted, drawn and cut like any tile; compose colors the rows between and leaves the lines. They run round the corners at the height of the wall that is named first. For one line only, lay the narrow tile with “area”'),
      mix: z.discriminatedUnion('type', [
        z.strictObject({ type: z.literal('flowers'), material: z.string(), middle: z.string().optional(), apart: z.number().int().min(3).max(1000).optional() }),
        z.strictObject({ type: z.literal('alternate'), material: z.string() }),
        z.strictObject({ type: z.literal('spaced'), material: z.string(), across: z.number().int().min(1).max(1000), up: z.number().int().min(1).max(1000), first: z.tuple([z.number().int(), z.number().int()]).optional() }),
        z.strictObject({ type: z.literal('scatter'), shares: z.array(z.strictObject({ material: z.string(), percent: z.number().min(0).max(100) })).min(1), seed: z.number().optional() }),
      ]).optional().describe('Other tile of the same size laid in place of some of it. flowers, for hexagons: rings of six of “material”, with “middle” in the middle (the field’s own tile when left out), the middles “apart” tiles from each other (4). alternate: every other tile. spaced: one in every “across” and “up”. scatter: percents at random'),
    }, async a => {
      const { more, job } = await change(a.job, was => {
        let start = was, tile = a.tile;
        if (typeof tile === 'object') { const { p, i } = chosen(tile.product, tile.item); if (!materialType(p, i)) throw new ToolError(undrawn(p)); const made = useProduct(was, catalog(), p, i); if (made.part || !isTile(made.job.materials.find(m => m.id === made.id)!)) throw new ToolError(`${p.name} is not a tile${p.kind === 'tile-trim' ? ' that is laid over an area, but trim along an edge: put it into the job with use_product, then set_behind_and_edges with trim: {"strip": its id, "at": [{"surface": …, "sides": ["top"]}]}. It then takes the height of its face off the tile there' : ''}.`); start = made.job; tile = made.id; }
        const { grout: wish, fit_niches: _, niche_within: within, lines, ...rest } = a, thin = lines && lineTile(start, lines.tile); if (thin) start = thin.job; fitsPattern(start, tile, a.pattern);
        const grout = wish === undefined ? undefined : groutAsked(start, wish), named = typeof grout === 'object', large = isPanel(start.materials.find(m => m.id === tile) ?? start.materials[0]) && !a.pattern && !a.area, { job: laid, ...more } = layTile(start, { ...rest, tile, ...thin ? { lines: { tile: thin.id, every: lines!.every } } : {}, ...large ? { pattern: 'grid' } : {}, ...named ? {} : { grout } } as Lay);
        // A sheet that only lies one way, asked for in another pattern, gives a stand-in: said at once, or a whole wall is composed on it.
        const other = laid.layers.find((l): l is FieldLayer => more.layers.includes(l.id) && l.type === 'field' && l.material !== tile && isStandIn(laid.materials.find(m => m.id === l.material)!)), asked = laid.materials.find(m => m.id === tile);
        sameTile(start, laid.layers.filter((l): l is FieldLayer => more.layers.includes(l.id) && l.type === 'field'), tile);
        const instead = other && asked ? [`NOT the tile that was asked for: ${asked.name} cannot be laid as ${other.pattern.type}, so ${laid.materials.find(m => m.id === other.material)!.name} lies there in its place. Leave “pattern” out for its own, or name one that suits its shape.`] : [];
        // Large porcelain panels: seams are planned, not found like the start of small tile.
        const slabs = large ? withPanels(laid, more.layers, { seams: 'fewest' }) : null, job = slabs?.job ?? laid, about = [...slabs ? [...slabs.said, 'These are large panels: laid with the fewest seams. The tool “panels” has the plan of whole panels, other seams and the veins.'] : []];
        if (!named) return round(job, { ...more, said: about });
        // The grout is chosen beside the tile that now lies there, once for all of it.
        let next = job, own: string | undefined; const said: string[] = [...about];
        for (const id of more.layers) { const l = next.layers.find(l => l.id === id)!, made = changeLook(next, { surface: l.surface, layer: id, grout: own ?? grout, everywhere: false }); next = made.job; own ??= next.layers.find(l => l.id === id)!.grout; for (const x of made.said) if (!said.includes(x)) said.push(x); }
        return round(next, { ...more, said });
        function round<T extends { said: string[]; layers: string[] }>(job: Job, more: T): { job: Job; more: T & { instead: string[] } } {
          if (a.area) return { job, more: { ...more, instead, said: [...new Set([...more.said, ...more.layers.flatMap(id => bandWords(job, id)), ...olderBands(was, job, more.layers)])] } }; const fit = nichesFit(job, more.layers, a.fit_niches, within === undefined ? undefined : mm(within, was.units, 'niche_within')); const trim = trimFollows(was, fit.job); return { job: trim.job, more: { ...more, instead: [...instead, ...trim.first], said: [...more.said, ...fit.said, ...trim.said, ...olderBands(was, trim.job, more.layers)] } };
        }
      });
      return { text: [...more.instead, `Laid:`, ...laidLines(job, more.layers), ...a.lines && (a.turned ?? 0) % 180 ? ['The tile is turned, so the lines stand upright between its columns. For a level line, lay a thin tile with “area” across the wall.'] : [], ...a.area ? [] : betterStart(job, more.layers), ...more.said, ...looseLaid(job, more.layers), ...raisedLaid(job, more.layers), ...jointsLaid(job, more.layers), ...stepsLaid(job, more.layers), ...numbersKept(job, more.layers), ...more.skipped.length ? [`Left bare: ${more.skipped.map(s => s.id).join(', ')}. The source of this tile says it is not for floors, so choose another there.`] : [], ...more.added.some(isStandIn) ? [`Made as stand-ins, to replace with real products: ${more.added.filter(isStandIn).map(m => `${m.name} (${m.id})`).join(', ')}.`] : []].join('\n') };
    }),

    tool('change_look', 'Change the tile, pattern or grout', 'Changes what is laid already into another tile, pattern or grout, and keeps the rest: area, joint, mortar, and how far the rows move. By default everywhere the same tile (or grout) is, so one call changes all walls of a shower. A tile that does not fit the pattern is laid in the usual one of its shape. When the size or pattern changes, the starting point with the fewest narrow cuts is found again and rows meet round the corners. Takes products straight from the catalog. Use it to compare: change, look, then undo or keep.', {
      job: jobId, surface: z.string().optional().describe('Id of a surface that has the field tile to change; may be left out with “layer”'), layer: z.string().optional().describe('Id of the field layer, where the surface has more than one; the one that covers it all when left out'),
      tile: z.union([z.string(), PRODUCT]).optional().describe('Id of a tile of the job, or a product from find_products'), pattern: z.enum(PATTERNS).optional(),
      grout: GROUT_ASKED.optional().describe('Id of a grout of the job, a product with its item, or a look: the real color that comes nearest to it beside the tile is taken'),
      everywhere: z.boolean().default(true).describe('false changes only this surface'),
    }, async a => {
      const { more, job } = await change(a.job, was => { const { job, ...more } = changeLook(was, { ...a, surface: a.surface ?? was.layers.find(l => l.id === a.layer)?.surface ?? a.layer ?? '' }), trim = trimFollows(was, job); return { job: trim.job, more: { ...more, first: trim.first, said: [...more.said, ...trim.said] } }; });
      return { text: [...more.first, `Changed on ${plural(more.layers.length, 'surface')}:`, ...laidLines(job, more.layers), ...more.said, ...looseLaid(job, more.layers), ...raisedLaid(job, more.layers), ...jointsLaid(job, more.layers), ...numbersKept(job, more.layers)].join('\n') };
    }),

    tool('compose', 'Compose a whole wall from real tile', `The way to a design worth stopping for: gives every tile that is laid its own color, by where it lies, so that a whole wall, a shower round its corners or a floor becomes one picture made of tile one can buy. Shades from dark to light, a glow behind a tub, drifts, waves, hills, a sun, rays, stripes that swell, a carpet with a border. Nothing is cut or painted.
First lay_tile on all the surfaces: one tile in the shape and pattern of the design (cubes, diamond, picket, fish-scale, lantern, star-cross, chevron, herringbone, triangle, hexagon, grid …). Then compose with 3 to 8 colors of the same series and size, then look, and compose again until it is right. The job keeps the recipe: call again with the parts that change (only “paint”, only “turn”, or “tiles” to give a name another color) and the rest stays; {"job": "bath", "again": true} does it all again after tile was moved or laid anew, a wall resized or a niche added.
Tile with a pattern on its face can be turned tile by tile with “turn”: {"job": "bath", "surfaces": ["floor"], "turn": "circles"}, or {"turn": [{"turn": "circles"}, {"turn": "random", "where": "y / h"}]} for an order that comes apart upward. Without “turn”, turns made earlier stay. A field that thins out: paint plain tile over the patterned one with a “where” that grows.
Places are counted in inches (mm in a metric job) from the lower left: x across all walls in a row, y up. A floor may be drawn the other way round than one sees it on coming in: the answer says which way its x and y run from the entrance. Formulas know x, y, w and h (the whole width and height), wall (0 for the first), lean (which way a tile points, 0 to 179 degrees: herringbone, chevron and cubes differ by it), r (chance, 0 to 1, of each tile), col and row (whole numbers, counted on round corners; they keep meaning the same places after the tile is moved or laid again; on tile turned by 90 degrees col counts up and row across, which the answer says), pi, + - * / % ^, comparisons, && ||, a ? b : c, and sin cos abs sqrt floor round exp sign atan2 pow min max mod clamp(v,0,1) mix(a,b,t) smooth(from,to,v), noise(x/8,y/8,seed), cloud(x/20,y/20,seed) (0 to 1), dist(x0,y0), contour(f,step,tiles) (1 on the tiles through which a line f = 0, step, 2 * step … passes: a whole line without gaps, one tile wide or as many as “tiles” says, however steep or flat f is; use it for every thin line, such as {"where": "contour(dist(w/2,0), 6)"}, not a threshold such as abs(mod(f,5)-2.5) > 2, which breaks into dashes and clots; keep lines three tiles apart or more). With a shape: above(line) how far over it, to(line) distance, along(line) 0 to 1, inside(area).
What makes it good: one idea that covers the whole surface; few colors from one family and at most one that stands out; dark and light far enough apart to read from across the room; one calm part; a grout that lets the shapes show or vanish on purpose.`, {
      job: jobId, surfaces: z.array(z.string()).min(1).optional().describe('The walls from left to right as one sees them, such as left, back, right wall of a shower; or one floor. May be left out where one composition is kept'), again: z.boolean().optional().describe('true: works out again what is kept, on the job as it is now; without surfaces everything that was composed'), with: z.array(z.string()).optional().describe('Surfaces that take the color the picture has where they lie: the inside of a niche, a curb'),
      tiles: z.record(z.string().regex(/^[A-Za-z]\w*$/), z.union([z.string(), PRODUCT])).optional().describe('Short names for the colors: id of a tile of the job, or a product with its item'),
      turn: z.union([z.string(), z.array(z.strictObject({ turn: z.string().describe('An arrangement or a formula'), where: z.string().optional().describe('As in paint'), seed: z.number().int().optional() })).min(1).max(40)]).optional().describe(`How tiles are turned. By name: ${Object.entries(WAYS).map(([k, w]) => `${k} (${w.says}; ${w.for})`).join(', ')}. Or a formula: how many of the smallest turns counterclockwise (squares 0 to 3, hexagons 0 to 5, rectangles 0 to 1), such as "mod(col + 2 * row, 4)"`),
      shapes: z.record(z.string().regex(/^[A-Za-z]\w*$/), z.union([z.strictObject({ line: z.array(z.tuple([z.number(), z.number()])).min(2).max(200) }), z.strictObject({ area: z.array(z.tuple([z.number(), z.number()])).min(3).max(200) })])).optional().describe('Lines and closed areas through these points [x, y], rounded into smooth curves'),
      paint: z.array(z.strictObject({ tiles: z.array(z.string()).min(1).describe('Short names, from tone 0 to tone 1'), tone: z.string().optional().describe('Formula, 0 to 1: which of the tiles. 0 when left out'), where: z.string().optional().describe('Formula: only where it is more than 0. Between 0 and 1 it is the chance of each tile, so an edge drifts apart. Everywhere when left out'), spread: z.number().min(0).max(6).optional().describe('How far neighboring colors mingle: 0 clean steps, 1 even (usual), 2 and more lively'), seed: z.number().int().optional() })).min(1).max(40).optional().describe('Later steps lie over earlier ones. Left out: the kept paint, or colors stay as they are'),
    }, async a => {
      const { more, job } = await change(a.job, was => {
        const left = recipesLeft(was); let job = withRecipesLeft(was); const named: Record<string, string> = {}; // of a job from before recipes were cleared with their walls
        for (const [k, t] of Object.entries(a.tiles ?? {})) { if (typeof t === 'string') { named[k] = t; continue; } const { p, i } = chosen(t.product, t.item); if (!materialType(p, i)) throw new ToolError(undrawn(p)); const made = useProduct(job, catalog(), p, i); if (made.part) throw new ToolError(`${p.name} is not a tile.`); job = made.job; named[k] = job.materials.findLast(m => m.product === p.id && m.name === itemName(p, i))?.id ?? made.id; /* a cross itself, not the star it lies with */ }
        const parts: Again = { along: a.with, shapes: a.shapes as Composition['shapes'], tiles: a.tiles && named, paint: a.paint, turn: typeof a.turn === 'string' ? [{ turn: a.turn }] : a.turn }, unit = was.units === 'in' ? inches(1) : 1, had = recipeFor(job, a.surfaces);
        try {
          const { job: next, ...more } = had || a.again || !a.surfaces ? recompose(job, { surfaces: a.surfaces, ...parts }) : compose(job, { ...parts, surfaces: a.surfaces, paint: a.paint ?? [], unit, keepNumbers: true });
          const trim = trimFollows(was, next); more.said.push(...trim.first, ...trim.said, ...leftInOld(was, next));
          if (had && had.unit !== unit) more.said.push(`This composition counts in ${had.unit === 1 ? 'mm' : 'inches'}, as it was first made.`); if (left) more.said.push(`${left.gone.join(', ')}: no longer in the job, so left out of what was composed.`); return { job: trim.job, more };
        } catch (e) { if (e instanceof ComposeError) throw new ToolError(e.message); throw e; }
      });
      const recipe = recipeFor(job, a.surfaces) ?? job.composed!.at(-1)!, { unit } = recipe, first = recipe.surfaces.flatMap(id => job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === id))[0], steps = first && stepsWords(job, first, unit);
      const all = more.tiles.reduce((n, t) => n + t.count, 0), ways = floorWays(job, a.surfaces ?? [...new Set(job.composed?.flatMap(r => r.surfaces))]);
      const first0 = more.said.filter(t => /^(NOT LAID|LOOK AT|LEFT IN THE OLD|TRIM NO LONGER)/.test(t)); // what spoils the picture comes before the picture
      return { text: [...first0, ...wishLine(job) ? [wishLine(job)] : [], `Composed over ${formatLength(more.size[0], job.units)} x ${formatLength(more.size[1], job.units)}, ${all} tiles${more.turned ? `, ${more.turned} of them turned` : ''}:`, ...more.tiles.map(t => { const m = job.materials.find(m => m.id === t.id)!; return `- ${m.name} (${m.id}) ${m.color}: ${t.count}, ${Math.round(100 * t.count / all)}%`; }), ...more.center ? [middleWords(job, first, more.center, more.size.map(v => v / unit) as [number, number], unit), ...steps ? [steps] : []] : [], ...recipe.surfaces.length > 1 || a.again ? [xRuns(job, recipe)] : [], ...ways, ...more.said.filter(t => !first0.includes(t)), 'Look at it now, from as far away as one will stand, and be hard on it.'].join('\n') };
    }),

    tool('goes_with', 'What goes with a tile', MATCH_SAYS, matchShape, async a => {
      const job = a.job ? readJob((await known(a.job)).text) : null; try { return { text: matchText(catalog(), a, job) }; } catch (e) { if (e instanceof MatchError) throw new ToolError(e.message); throw e; }
    }, true),

    tool('carry_idea', 'Carry the idea through the room', CARRY_SAYS, { job: jobId, ...carryShape }, async ({ job: id, ...a }) => {
      const said = (e: unknown): never => { if (e instanceof CarryError) throw new ToolError(e.message); throw e; }, { take } = a;
      const wished = (job: Job, text: string) => [wishLine(job), text].filter(Boolean).join('\n\n');
      if (take) return { text: (await change(id, was => { try { const { job, text } = takeCarried(was, catalog(), { ...a, take }); return { job, more: wished(job, text) }; } catch (e) { return said(e); } })).more };
      const now = readJob((await known(id)).text), shown = await showCarried(now, catalog(), eyes, a).catch(said); return { ...shown, text: wished(now, shown.text) };
    }),

    tool('drift_tile', 'A free edge, or one tile drifting into another', `Ends a field of tile along the outlines of its own tiles instead of at a straight cut. Two uses: a free upper or side edge, where a row of hexagons, fans, pickets, cubes or stars stands against painted wall; and a drift, where hexagons or cubes thin out into plain subway tile that is cut round them a joint away, as setters do with a wet saw and a grinder.
First lay_tile the tile with the shape (the figure) over the whole wall, and compose it if it has several colors. Then say with “where” which tiles stay: {"surfaces": ["backsplash-wall"], "where": "above(edge) < 0", "shapes": {"edge": {"line": [[0, 14], [30, 20], [60, 12]]}}} keeps every tile whose middle lies under a curve. A value between 0 and 1 is the chance of each tile, so {"where": "smooth(70, 30, x)"} keeps all up to 30 in and none past 70 in, thinning out between. With “into” the open part is filled: "into": {"tile": {"product": …}, "pattern": "running-bond"}; without it the wall stays bare there. Only whole tiles are left out, and cubes only as whole cubes. A start for the second tile is sought, and single tiles at the seam are taken away or put back, so that few pieces are too narrow to cut. "tidy": true also moves the whole line a little, on all its walls alike, to where the fewest pieces of the second tile come out too narrow or with a sharp tip, and says how far; use it instead of trying places for the line yourself.
Call it again with only what changes; "again": true works it out anew after tile was moved or a wall resized; "where": "1" brings all tiles back. Undo takes it back in one step. Formulas, places and shapes are those of compose: x, y, w, h (inches, or mm in a metric job, from the lower left across all walls in a row), wall, lean, r, col, row (counted on each wall), above(line), to(line), inside(area), noise(x/8,y/8), smooth(from,to,v) ….
What makes it look meant: let the figure cover a third to two thirds; a short zone of thinning (3 to 5 tiles) with a few strays; two tiles near in color, or one strong contrast; a figure tile at least as high as a row of the second tile; the same thickness. Beside level rows lay hexagons with a flat side up (turned: 90): with a point up their slopes leave sharp tips on the second tile that break. Beside cubes, or hexagons that keep a point up, lay the second tile upright ("turned": 90 in “into”): it leaves far fewer narrow pieces. One deliberate sweep, the same white in both shapes and the same quiet grout read as one drawing.`, {
      job: jobId, surfaces: z.array(z.string()).min(1).optional().describe('The walls from left to right as one sees them. May be left out where it was done before'), where: z.string().optional().describe('Formula: a tile stays where this is more than 0; between 0 and 1 it is its chance'), again: z.boolean().optional().describe('true: the same once more, on the job as it is now'),
      shapes: z.record(z.string().regex(/^[A-Za-z]\w*$/), z.union([z.strictObject({ line: z.array(z.tuple([z.number(), z.number()])).min(2).max(200) }), z.strictObject({ area: z.array(z.tuple([z.number(), z.number()])).min(3).max(200) })])).optional().describe('Lines and closed areas through these points [x, y], rounded into smooth curves'), seed: z.number().int().optional().describe('Another number throws the dice anew'),
      tidy: z.boolean().optional().describe('true: looks for the place of the line, near the one asked for, and the start of the second tile that leave the fewest narrow pieces (as check_job counts them), then the fewest sharp tips, then the smallest move. A figure that stands round a middle, a niche or a hood stays there. Takes a few seconds'), tidy_within: length.optional().describe('The most the line may move for “tidy”. Left out: one tile of the figure'),
      into: z.strictObject({ tile: z.union([z.string(), PRODUCT]), pattern: z.enum(PATTERNS).optional().describe('running-bond when left out for rectangles'), offset: z.number().min(0).max(1).optional(), joint: length.optional().describe('As the first tile when left out'), grout: GROUT_ASKED.optional().describe('As in lay_tile: id of a grout of the job, a product with its item, or a look; that of the first tile (the figure) on the wall when left out'), turned: z.number().min(-360).max(360).optional() }).optional().describe('The tile that fills what is left open. Takes the place of what lies behind already'),
    }, async a => {
      if (a.tidy_within !== undefined && !a.tidy) throw new ToolError('“tidy_within” goes with "tidy": true.');
      const { more, job } = await change(a.job, was => {
        const had = driftFor(was, a.surfaces); let job = was, into: Drift['into'];
        const wish = a.into?.grout === undefined ? undefined : groutAsked(was, a.into.grout), named = typeof wish === 'object';
        if (!had && (!a.where || !a.surfaces)) throw new ToolError(a.again ? 'No tile ends freely in this job yet, so there is nothing to do again. Give “surfaces” and “where”.' : 'Give “surfaces” (walls from left to right) and “where”, such as "y < 20".');
        if (a.into) { let id = a.into.tile; if (typeof id === 'object') { const { p, i } = chosen(id.product, id.item); if (!materialType(p, i)) throw new ToolError(undrawn(p)); const made = useProduct(job, catalog(), p, i); if (made.part || !isTile(made.job.materials.find(m => m.id === made.id)!)) throw new ToolError(`${p.name} is not a tile.`); job = made.job; id = made.id; } const { grout: _, ...how } = a.into; into = { ...how, tile: id, ...typeof wish === 'string' ? { grout: wish } : {} } as Drift['into'];
          if (typeof wish === 'string' && job.materials.find(m => m.id === wish)?.type !== 'grout') throw new ToolError(`“${wish}” is not a grout of this job. ${listed(job.materials.filter(m => m.type === 'grout'))} Or name a product from find_products, or a look.`); }
        try { const wanted: Drift = { surfaces: a.surfaces ?? had!.surfaces, where: a.where ?? had!.where, shapes: { ...had?.shapes as Drift['shapes'], ...a.shapes as Drift['shapes'] }, seed: a.seed, unit: had && !(a.where && a.surfaces) ? had.unit : was.units === 'in' ? inches(1) : 1, into };
          const tidy = a.tidy ? tidied(job, wanted, a.tidy_within === undefined ? undefined : mm(a.tidy_within, was.units, 'tidy_within')) : null, { job: next, ...more } = tidy ?? drift(job, wanted), found = tidy ? tidyWords(tidy, was.units) : narrowLine({ job: next, ...more });
          // As in lay_tile, the grout is chosen beside the second tile once that lies there, once for all walls.
          let last = next, own: string | undefined; const said = [...more.said];
          if (named) for (const { surface, behind } of more.layers) { if (!behind) continue; const made = changeLook(last, { surface, layer: behind, grout: own ?? wish, everywhere: false }); last = made.job; own ??= last.layers.find(l => l.id === behind)!.grout; for (const x of made.said) if (!said.includes(x)) said.push(x); }
          return { job: last, more: { ...more, said, found } }; }
        catch (e) { if (e instanceof ComposeError) throw new ToolError(e.message); throw e; }
      });
      const bare = more.layers.some(l => l.left && !l.behind), cut = more.layers.some(l => l.behind);
      return { text: [...more.layers.filter(l => l.left).map(l => `${l.surface}: ${plural(l.kept, 'tile')} of ${l.id} stay, ${l.left} are left out${l.behind ? `; ${l.behind} fills the rest, ${plural(l.round, 'piece')} of it cut round the outlines${l.moved ? `, and ${plural(l.moved, 'tile')} at the seam taken away or put back against slivers` : ''}` : ', the wall is bare there'}.`), ...more.found, ...more.said,
        ...bare ? ['The sides of the tiles along the free edge stay in view. Order tile with glazed or finished sides there (ask the maker: many glaze two or four sides, some none), or have the setter paint or glaze them; a straight trim does not fit an outline. Finish the line to the paint with a thin bead of caulk in the color of the wall, and paint before setting. In a shower keep the edge above the shower head and outside the splash: the bare wall is not for wet.'] : [],
        ...cut ? ['For the setter: lay the figure tiles first from the layout lines, mark each second tile against them a joint away, cut on a wet saw and finish inside corners with a grinder. Both faces must be level.', ...more.layers.flatMap(l => levelProblems(job, layoutSurface(job, l.surface)).filter(t => t.includes('proud of')).map(t => `${l.surface}: ${t}`))] : [], ...more.layers.map(l => laidLine(job, l.id)), 'Look at it now, and be hard on it; then check_job.'].join('\n') };
    }),

    tool('move_tile', 'Move the tile', 'Moves field tile that is laid already, as a setter does before starting: balanced from the middle, a whole tile at one end, or the cut you want at an edge. Answers with the cuts that then remain at every edge. Good practice is no cut under half a tile, equal cuts at both ends of a wall that is seen whole, and whole tile where the eye goes first. Use it after set_behind_and_edges, which can change the cuts.', {
      job: jobId, layer: z.string().describe('Id of a field layer'), center_on: z.union([z.enum(['middle', 'best']), z.tuple([length, length])]).optional().describe('"best" keeps the wall alike on both sides and finds the best cuts for that: a tile or a joint on the middle, whichever leaves the fewest narrow pieces and the largest cuts, for any pattern; the answer says which. "middle" puts the middle of a whole tile exactly on the middle of the surface, and [across, up] on that point from its lower left: for a medallion or a star. Compose again afterwards'), across: z.enum(['balanced', 'tile-centered', 'joint-centered', 'full-first', 'full-last']).optional().describe('Side to side; balanced: equal cuts at both ends, a tile or a joint on the middle, whichever leaves the larger ones; full-first is a whole tile at the left'), up: z.enum(['balanced', 'tile-centered', 'joint-centered', 'full-first', 'full-last']).optional().describe('Up and down; full-first is a whole tile at the bottom, full-last at the top'),
      cut: z.strictObject({ left: length, right: length, bottom: length, top: length }).partial().optional().describe('The size a cut tile should have at one end; at most one of left and right, and one of bottom and top. With rows that are offset it is that of the row at the starting point'),
      beside: z.array(z.strictObject({ opening: z.string(), side: z.enum(['left', 'right', 'bottom', 'top']).describe('The side of the opening that whole tile ends at') })).max(2).optional().describe('Whole tile at a side of a niche, window, door or outlet; one side across and one up and down'),
      largest: z.union([z.enum(['here', 'everywhere']), z.boolean()]).optional().describe('The best first step, for any pattern: looks at every start and takes the one whose smallest cut is largest, or for herringbone, hexagon, chevron and tile turned at an angle the one with the fewest small pieces, at walls, ceiling, floor, bench and niche together, with rows level round the corners. everywhere: all surfaces of the job at once. It never leaves more narrow pieces than there were: what would is not moved, and the answer says so. Use it after set_behind_and_edges'),
      fit_niches: z.union([z.boolean(), z.literal('with_tile')]).default(false).describe('"with_tile" moves the tile side to side as well where only that brings all sides of a niche to a joint, and says what the cuts at the ends of the wall are then. true: Then sizes the niches in the walls that moved so that they end at joints, as in lay_tile. Goes with any other choice here; best with the last move. A niche that would get more narrow pieces than it has stays as it is'),
      niche_within: WITHIN,
      fewest: z.boolean().optional().describe('Tries the balanced starts, and on a wall with outlets many between them, and takes the one with the fewest narrow cuts'), round_corners: z.boolean().optional().describe('Lets the tile seem to run on round the corners: the next wall with the same tile begins with the rest of the tile cut at the end of this one, at the same height; stars, scales and herringbone too, and together with “center_on”. Niche sides, a curb and other tile with the same rows go up or down with it'),
      pipes: z.boolean().optional().describe('Leaves the tile and moves the valve, shower head and spout of this wall, with their holes, up to 3 in to the middle or a joint of the tile, where the holes leave no narrow piece. New plumbing only'),
      opening_to_joint: z.strictObject({ opening: z.string(), way: z.enum(['up-down', 'side-to-side', 'both']) }).optional().describe('Moves a niche (or another opening) with its inside, and not the tile, the shortest way to a joint. Side to side the studs often decide, so ask first'),
    }, async a => {
      const { more, job } = await change(a.job, was => { const id = fieldOn(was, a.layer), { job, ...more } = moveTile(was, { ...a, layer: id, largest: a.largest === true ? 'here' : a.largest || undefined } as Move); if (a.center_on === 'best' || a.fewest) more.said = more.said.map(t => t.replace(TAKES_ALONG, () => alongWords(job, id))); const fit = nichesFit(job, more.layers, a.fit_niches, a.niche_within === undefined ? undefined : mm(a.niche_within, was.units, 'niche_within'));
        const now = new Map(fit.job.layers.map(l => [l.id, JSON.stringify(l)])), moved = [...new Set(was.layers.filter(l => now.get(l.id) !== JSON.stringify(l)).map(l => l.surface))], again = repaint(was, fit.job, moved, null, true); return { job: again.job, more: { ...more, said: [...more.said, ...fit.said, ...again.said] } }; });
      return { text: [...more.said, ...laidLines(job, more.layers), ...numbersKept(job, more.layers)].join('\n') };
    }),

    tool('panels', 'Large porcelain panels', 'For tile of a square metre and more (gauged porcelain panels, slabs), laid with lay_tile before: where the seams go, how the veins of neighbors meet, and which piece is cut from which whole panel, on all walls together, with weights, cut-outs to drill first, the order of setting and how many to order. Without “seams”, “veins” and “top” it only reads. Seams keep off niches and valves where they can. The drawing of every whole panel is in the installer’s package.', {
      job: jobId, surfaces: z.array(z.string()).min(1).optional().describe('Ids of surfaces to change; all with panels when left out'),
      seams: z.enum(Object.keys(SEAM_WAYS) as [SeamWay]).optional().describe('fewest: the fewest panels without a sliver. middle: a seam in the middle of the wall. niche: a seam at the side of the niche, so that it is cut out of the edges of two panels or one. corner: the rest of the panel cut at the end of one wall goes on round the corner, for veins that run round a shower; walls are done from the left'),
      veins: z.enum(Object.keys(VEIN_WAYS) as [VeinWay]).optional().describe('any: every piece from anywhere, the fewest panels. same: every panel the same face and way up. book: neighbors mirror each other, which takes the maker’s matched pair of faces (A and B). flow: veins run on from panel to panel, which takes faces the maker prints as one picture. Ask the seller before promising book or flow; Daltile’s sheet names colors that have them (find_products: Panoramic)'),
      strip: length.optional().describe('The narrowest strip of a panel you accept, 6 in when left out'), stand: z.enum(['upright', 'lying']).optional().describe('Left out: whichever takes fewer'), top: z.enum(['one_panel']).optional().describe('Ends the tile of these walls where one panel ends, level all round, so that no wall takes a level seam. The wall above stays without tile, and the answer says how much. Take all walls of a shower together'), rules: z.boolean().default(false).describe('Also what makers ask for: flatness, mortar, trowel, coverage, joints, people, with sources'),
    }, async a => {
      const layersOf = (job: Job): FieldLayer[] => job.layers.filter((l): l is FieldLayer => l.type === 'field' && !l.region && isPanel(job.materials.find(m => m.id === l.material)!)), none = (job: Job) => new ToolError(`No large panels are laid in this job. A panel is a rectangular tile of 1 m² (10.8 sq ft) or more: ${job.materials.filter(isPanel).map(m => `${m.id} is one, lay it with lay_tile`).join(', ') || 'find one with find_products (Panoramic), or add it with set_material, then lay_tile'}.`);
      let job = readJob((await known(a.job)).text), said: string[] = []; if (!layersOf(job).length) throw none(job);
      const lost = a.surfaces?.filter(id => !layersOf(job).some(l => l.surface === id)); if (lost?.length) throw new ToolError(`No large panels on ${lost.join(', ')}. They are on: ${layersOf(job).map(l => l.surface).join(', ')}.`);
      if ((a.strip !== undefined || a.stand) && !a.seams && !a.top) throw new ToolError('“strip” and “stand” go with “seams”, for example "seams": "fewest".');
      if (a.seams || a.veins || a.top) ({ job, more: said } = await change(a.job, start => {
        const ids = layersOf(start).filter(l => !a.surfaces || a.surfaces.includes(l.surface)).map(l => l.id), wish = { seams: a.seams, veins: a.veins, strip: a.strip === undefined ? undefined : mm(a.strip, start.units, 'strip'), stand: a.stand }, made = a.top ? onePanelHigh(start, ids, wish) : { ...withPanels(start, ids, wish), problem: null };
        if (made.problem) throw new ToolError(made.problem); return { job: made.job, more: made.said.map(t => t.replace('Finish it with a trim,', 'Finish it with a trim (set_behind_and_edges),')) };
      }));
      return { text: [...said, ...panelSaid(job), ...a.rules ? ['What makers ask for (the instructions of this panel and this mortar go first):', ...PANEL_RULES.map(r => `- ${r.what}: ${r.says} (${PANEL_SOURCES[r.from].name}, ${PANEL_SOURCES[r.from].url})`)] : []].join('\n') };
    }),

    tool('stone_art', 'Inlay, opus sectile and mosaic art', 'Pictures and patterns cut from stone, for a shower floor, an entry, a feature wall, a niche or a rug in a floor. Without “design” and “draw” it lists what there is for the surface. “design” places one. For elegant opus sectile in veined marble take one of the first in the list: large blooms from edge to edge, or a scrolling vine on a stone ground. Those, geometric designs and pictures (water, mountains, trees, birds, fish, a moonrise) are drawn by rule for the width and height you give, or for the whole surface, and end cleanly at its edges. “draw” is your own original drawing, piece by piece or by rule, never a copy of someone’s work. The answer names every piece the shop cannot cut and where it lies: change the drawing and send it again with “replace”. Tile behind it is cut to fit round it.', {
      job: jobId, surface: z.string().optional().describe('Id of the surface; needed to place or draw'), find: z.string().optional().describe('For the list: a word such as star, wave, gardenia, deco'), design: z.string().optional().describe('Id from the list'),
      draw: z.looseObject({ ground: z.string(), stones: z.record(z.string(), z.string()), parts: z.array(z.looseObject({ t: z.string() })) }).optional().describe(`Your own drawing. Inches, 0,0 in the middle, y DOWN. {"canvas": {"rect": [w, h]} or {"circle": radius} (left out: the size asked for, or the whole surface), "ground": "W", "stones": {"W": "crema", "N1": "nero"}, "request": "what it shows", "parts": [...]}. Later parts lie on top. Parts: {"t":"shape","p":[[x,y],...],"s":"N1","smooth":1?,"holes":[[...]]?}; {"t":"disc","c":[x,y],"r":2,"s"}; {"t":"ring","c","r0","r1","s"}; {"t":"rib","p":[points],"w":0.6 or [start,end],"s"} for stems, waves and bands; {"t":"leaf","b":[base],"e":[tip],"w","bend":0.2?,"lobes"?,"deep"?,"s","s2"? second half}; {"t":"flower","c","n":6,"r","w","rot"?,"s","s2"?,"inner"?,"center"?,"pet":"round"?}; {"t":"blob","c","rx","ry","rot"?,"wob"?,"s"}; {"t":"radial","n":8,"items":[parts turned round 0,0],"half":[parts turned and mirrored]}; {"t":"mirror","axis":"x"|"y","items"}; {"t":"group","at":[x,y],"rot","sc","items"}. Touching parts with the same letter can become one piece, so give neighbors of one stone letters of their own (N1, N2). Keep pieces over 3/8 in wide and on a shower floor under about 5 in long, or set “longest”. A stone is one of the list, or the id of a tile or stone of this job, which is then cut for it. Stones: ${STONES()}`),
      width: length.optional().describe('Overall. A drawing from the library keeps its proportions'), height: length.optional(), left: length.optional().describe('Its middle, from the left end of the surface; the middle when left out'), up: length.optional().describe('Its middle, above the foot of the surface'), turned: z.number().min(-360).max(360).optional().describe('Degrees, counterclockwise'),
      as: z.enum(['inlay', 'mosaic', 'border']).optional().describe('inlay: each shape one piece of stone, the usual. mosaic: the same drawing laid in small square chips. border: a band that repeats a drawing round the surface or across it; “width” is then the width of the band. Draw one with “draw”: canvas [length of one repeat, height of the band], the edge of the room at the bottom, what runs out at the right coming in at the left; and "corner": [parts] in a square as high as the band, in at the left and out at the top; "turn": [parts], in at the left and out at the bottom, for corners that point into the room'),
      run: z.enum(['round', 'level', 'upright']).optional().describe('Border: round the surface (the usual), or straight across it, with “up” or “left” for its middle'), inset: length.optional().describe('Border: from the edge of the surface to the band; 4 in when left out'), replace: z.string().optional().describe('Id of an inlay or mosaic there, which this takes the place of'), clear: z.boolean().optional().describe('Takes all else off the surface first; done by itself for shower floors made for their drain'),
      name: z.string().min(1).optional(), grout: z.string().optional().describe('Id of a grout of the job'), joint: length.optional().describe('Between its pieces; 3/32 in for blooms, 1/16 in for vines, geometric designs and shower floors, 1/32 in for the others'), longest: length.optional().describe('Pieces longer than this get a seam'),
      made_as: z.enum(['cut', 'printed']).optional().describe('printed: laid at once as printed tile, 6 in white blanks, in place of cut stone; cut when left out. cut_or_print changes it later, sets both side by side and chooses the tile. Always tell the client that it is printed tile and not stone'),
      way: z.number().int().min(1).optional().describe('Another drawing of the same kind, by number, for designs whose list line says so'),
      favorite: z.boolean().optional().describe('With “design”: gives it the user’s star in the library, or takes it off. Only when they say that they like it. Without “surface” nothing is laid'),
      colors: z.string().optional().describe('A ready color way of a design, one of the “colors” its list line names: the same pieces in stones that go together, such as night, forest or blush; or tile, for stones worked out from the tile that is laid in the job (a vine or iris then takes the ready way nearest to it). With “design”, or with “replace” alone for one that is there. For a client who wants to choose, place it, look, and try two or three'),
      stones: z.record(z.string(), z.string()).optional().describe('Other stones, by what they are now: {"shell": "petal", "ground": "charcoal"} makes the pearl flowers white and the ground dark. With “design” while placing it, or with “replace” alone for one that is there. The new one is a stone from the list under “draw”, or the id of a tile or stone of this job (a real product). Whites: petal (striped), snow (calm), paonazzo (strongly veined)'),
    }, async a => {
      const { text: rated } = await client.shared('ratings'), kept = artLibrary(rated === null ? {} : readAllRatings(rated)), { text: starred, rev: starRev } = await client.shared('favorites'), stars = starred === null ? [] : readFavorites(starred);
      if (a.favorite !== undefined) {
        if (!a.design) throw new ToolError('Say which “design” gets or loses the star.');
        if (!designNames(kept).has(a.design)) throw new ToolError(`There is no design “${a.design}”. Call this without “design” for the list.`);
        const next = star(stars, a.design, a.favorite); await client.setShared('favorites', writeFavorites(next), starRev);
        if (!a.surface) return { text: next.length ? `Favorites: ${next.join(', ')}.` : 'No design has a star now.' };
      }
      if (!a.design && !a.draw && !a.stones && a.colors === undefined) { const { text } = await known(a.job), job = readJob(text), s = a.surface === undefined ? null : job.surfaces.find(x => x.id === a.surface); if (s === undefined) throw new ToolError(`There is no surface “${a.surface}”. ${listed(job.surfaces)}`); return { text: artList(job, s, a.find ?? '', kept, stars) }; }
      if (!a.surface) throw new ToolError('Say on which “surface”.');
      const { more, job } = await change(a.job, was => {
        const s = was.surfaces.find(x => x.id === a.surface), n = (v: string | number | undefined, name: string) => v === undefined ? undefined : mm(v, was.units, name), b = s && bounds([s.outline]), left = n(a.left, 'left'), up = n(a.up, 'up');
        for (const k of ['width', 'height', 'joint', 'longest'] as const) { const v = n(a[k], k); if (v !== undefined && !(v > 0)) throw new ToolError(`“${k}” has to be more than 0.`); }
        const at: Point | undefined = b && (left !== undefined || up !== undefined) ? [left === undefined ? (b.x0 + b.x1) / 2 : b.x0 + left, up === undefined ? (b.y0 + b.y1) / 2 : b.y0 + up] : undefined;
        const { job, ...more } = putArt(was, { ...a, width: n(a.width, 'width'), height: n(a.height, 'height'), joint: n(a.joint, 'joint'), longest: n(a.longest, 'longest'), inset: n(a.inset, 'inset'), at } as ArtAsk, kept);
        if (a.made_as !== 'printed') return { job, more: { ...more, prints: [] as string[] } };
        try { const made = printNew(job, more.layers); if (!made.prints.length) throw new ToolError('Nothing new was laid that could be printed. For a design that is there, use cut_or_print.'); return { job: made.job, more: { said: [...more.said, ...made.said], layers: [] as string[], prints: made.prints } }; } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); }
      });
      return { text: [...more.said, ...more.layers.map(id => artReport(job, id)), ...more.prints.map(id => printReport(job, id)), ...notCounted(job)].join('\n') };
    }),

    tool('picture_to_stone', 'A picture into cut stone', PICTURE_STONE_SAYS, pictureStoneShape, async a => {
      let picture: Awaited<ReturnType<typeof pixelsOf>>; try { picture = await pixelsOf(a); } catch (e) { throw new ToolError((e as Error).message); }
      const { job, more } = await change(a.job, was => {
        const sizes = Object.fromEntries(PICTURE_STONE_LENGTHS.map(k => [k, a[k] === undefined ? undefined : mm(a[k]!, was.units, k)]));
        const { job, ...more } = putPicture(was, { ...a, ...sizes } as PictureStoneAsk, picture); return { job, more };
      });
      return { text: [pictureStoneReport(job, more), ...notCounted(job)].join('\n') };
    }),
    tool('cut_or_print', 'Cut from stone, or printed on tile', 'Every inlay, opus sectile, mosaic and drawn border can be made two ways from one drawing: cut from stone, or as a picture of that stone painted, printed or fired on ordinary tile. This changes a design that is laid (stone_art) from one to the other and back; nothing is lost, and cut again it is exactly as it was. “compare” only sets both side by side. Printed, it is a picture on tile: picture_on_tile with “change” chooses the method and saves the sheets with every tile at true size. To change its size, stones or drawing, cut it again first. Always tell the client that a printed one is printed tile and not stone.', {
      job: jobId, layer: z.string().describe('Id of the inlay, mosaic or border, or of the tile it is printed on'), as: z.enum(['cut', 'printed']).optional(), compare: z.boolean().optional().describe('Pieces, look, cost, time and place of both ways; changes nothing'),
      tile: z.union([z.number(), z.string()]).optional().describe('What it is printed on: the side of a square white blank, 6 in when left out (a border takes the size that suits its width), sold in 4.25, 6, 8 and 12 in; or the id of a rectangular tile of the job'), joint: length.optional().describe('Between the tiles; 1/16 in when left out'),
      shows: z.enum(['stone', 'plain']).optional().describe('stone: each piece with the veins of its stone, the usual. plain: even colors, for hand painting'), lines: z.boolean().optional().describe('Whether the joints of the design are printed as lines; true when left out'), line_color: z.string().regex(/^#[0-9a-f]{6}$/).optional().describe('The color of the grout when left out'), line_width: length.optional(),
    }, async a => {
      const text = (j: Job, id: string) => bothWays(j, id).rows.map(r => `${r.what}\n  Cut: ${r.cut}.\n  Printed: ${r.printed}.`).join('\n'), say = <T,>(f: () => T): T => { try { return f(); } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); } };
      const there = (j: Job) => { if (!j.layers.some(l => l.id === a.layer)) throw new ToolError(`There is no layer “${a.layer}”. ${listed(j.layers.filter(l => canPrint(l) || printedOn(j, l.id)))}`); return printedOn(j, a.layer)?.id ?? null; };
      if (a.compare || !a.as) { const j = readJob((await known(a.job)).text); return { text: `${say(() => text(j, there(j) ?? a.layer))}\nNothing was changed. “as” chooses one.` }; }
      const { more, job } = await change(a.job, was => say(() => {
        const n = (v: string | number, name: string) => mm(v, was.units, name), print = there(was);
        if (a.as === 'cut') { if (!print) throw new ToolError(`${a.layer} is cut already.`); return { job: cutAgain(was, print), more: { said: ['It is cut from stone again, exactly as it was. The white tile brought in for it is gone, unless you gave it a price or a product.'], print: null as string | null } }; }
        const ask: StoneAsk = { ...a.tile === undefined ? {} : { tile: typeof a.tile === 'string' && was.materials.some(m => m.id === a.tile) ? a.tile : n(a.tile, 'tile') }, ...a.joint === undefined ? {} : { joint: n(a.joint, 'joint') }, ...a.shows ? { look: a.shows } : {}, ...a.lines === false ? { line: null } : a.lines || a.line_color || a.line_width !== undefined ? { line: { ...a.line_color ? { color: a.line_color } : {}, ...a.line_width === undefined ? {} : { width: n(a.line_width, 'line_width') } } } : {} };
        const { job, ...more } = print ? printAgain(was, print, ask) : printInstead(was, a.layer, ask); return { job, more };
      }));
      return { text: [...more.said, ...more.print ? [printReport(job, more.print), 'Look at it (look, 3d), choose the “method” with picture_on_tile, and save the sheets there.'] : []].join('\n') };
    }),

    tool('picture_on_tile', 'Painted or printed picture on tile', 'Puts a picture or pattern on the face of field tile that is laid already: painted, printed or fired on, nothing is cut for it. A mural behind a range, a band, a panel in a shower wall, single decorated tiles, or a pattern on every tile. The picture comes from a file on this PC (JPEG, PNG, WebP, SVG) or is an SVG you draw yourself, original and never a copy of someone’s work. Or it is one of our own murals (“art”). It runs on over walls that meet at a corner and leaves out niches, windows and valves. Without a picture, “change” or “remove” it lists what is there. Look at it afterwards (look, drawing and 3d).', {
      job: jobId, file: z.string().optional().describe('Whole path of a picture on this PC'), svg: z.string().optional().describe('Your own drawing: <svg viewBox="0 0 60 36">…</svg>, best with one unit to the inch. No scripts, no links, no pictures from the web. What is left clear shows the tile'), art: z.string().optional().describe('Id of a picture the job has already, or a mural drawn by this app for the size it gets: hill-country, koi-pond, wisteria, flower-jar, kitchen-garden, each also in another color as “koi-pond/blue”. “murals” lists them with their colors'), name: z.string().min(1).optional(), made_by: z.string().optional().describe('Who made the picture and that it may be used, in the user’s words'),
      keep_whole: z.array(z.strictObject({ name: z.string().min(1), box: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1)]) })).optional().describe('Parts that no joint may cut, such as a face, an eye or lettering: [left, top, width, height] as shares of the whole picture. Look at the picture and mark them'),
      surfaces: z.array(z.string()).min(1).optional().describe('The first is where it is placed; it runs on over the others, which have to meet it at a corner'), layer: z.string().optional().describe('Id of a field layer, where a surface has several'),
      width: length.optional(), height: length.optional().describe('With one of the two the picture keeps its shape; with both it is cropped to them'), left: length.optional().describe('Its left edge, from the left end of the first surface'), up: length.optional().describe('Its lower edge, above the foot of the surface'), turned: z.number().min(-360).max(360).optional(), fill: z.boolean().optional().describe('Covers all tile of the first surface and crops what is over'),
      crop: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1)]).optional().describe('The part that is used: [left, top, width, height] as shares'), repeat: z.enum(['none', 'grid', 'mirror', 'half-drop']).optional().describe('How a pattern goes on over all of the tile'),
      joints: z.enum(['hide', 'spread']).optional().describe('hide: the grout hides a strip of the picture, as behind a window with bars. spread: the picture is divided among the tiles so that nothing is lost, better for lettering and fine lines'),
      method: z.enum(METHOD_IDS).nullable().optional().describe('How the tile is made. Leave it out first: the answer lists what suits the place, what does not and why. Then ask the user'),
      firings: z.array(z.strictObject({ what: z.string().min(1), cone: z.string().nullable() })).optional().describe('For a method that is fired in the user’s own kiln: every firing with the cone on the label of its color or glaze, [{"what": "Clear glaze", "cone": "06"}]. Ask, never guess; null while not known. Then my_kiln with the job'),
      each: z.boolean().optional().describe('The whole picture on every tile, for decorated tile'), turns: z.array(z.array(z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])).min(1)).min(1).optional().describe('With “each”: quarter turns from tile to tile, rows from the bottom, repeated: [[0, 1], [3, 2]] joins four quarter circles'), tiles: z.array(z.string()).nullable().optional().describe('Only these tiles, by their names in the pattern, "row:column"; null for all'),
      change: z.string().optional().describe('Id of a picture on the tile to change; only what you give changes'), settle: z.enum(['picture', 'tile']).optional().describe('Moves the picture, or the tile under it, by the least that keeps the marked parts off joints and cuts'), whole_tiles: z.boolean().optional().describe('Lets it end where whole tiles end, with a little cropped to keep its shape, so that no tile is made for a sliver'), remove: z.string().optional().describe('Id of a picture on the tile to take off'),
      pattern: z.strictObject({ find: z.string().optional().describe('For the list: a word such as blue, moorish, floor'), design: z.string().optional().describe('Id from the list'), way: z.number().int().min(1).optional().describe('Another drawing of the same pattern, by number'), colors: z.union([z.string(), z.record(z.string(), z.string())]).optional().describe('A color way by its id, or single colors: {"dark": "#1f3f6e"}'), border: z.boolean().optional().describe('With its border and corners in the outermost whole tiles') }).optional().describe('Our own patterns for square tile, a decorated tile on every one, turned so that they join. {} lists them. With “design” and “surfaces” it lays one; on a surface that has one, only what you give changes'),
      making: z.strictObject({ by: z.enum(['self', 'shop']).optional().describe('self: the user paints, prints or fires. shop: a print shop or studio makes them'), tests: z.number().int().min(0).max(1000).nullable().optional().describe('Tiles used up for tests'), spare_percent: z.number().min(0).max(300).nullable().optional(), artwork_hours: z.number().min(0).max(2000).nullable().optional().describe('For the drawing, films and tests'), minutes_a_tile: z.number().min(0).max(1000).nullable().optional(), hour_costs: z.number().min(0).max(1e5).nullable().optional(), colors_cost: z.number().min(0).nullable().optional().describe('Colors, glaze, decals and films together'), shop_price: z.number().min(0).nullable().optional(), shop_days: z.number().int().min(0).max(1000).nullable().optional().describe('From the order until the tiles are here'),
        to_estimate: z.boolean().optional().describe('Puts the cost, and that of the firings, into the estimate as lines of their own, in place of those put there before') }).optional().describe('With “change”: what it takes to make the tiles, only as the user says it, never a guess. Spares and tests go on the buying list as blanks; work_plan then says by when to begin. Loads and hours come from my_kiln by themselves. {} only reads'),
      sheets: z.strictObject({ paper: z.tuple([length, length]).optional().describe('Of the paper, decal film or printer; Letter or A4 when left out'), bleed: length.optional().describe('Picture past the sides of the tile; 1/8 in when left out'), mirror: z.boolean().optional().describe('For transfers laid on face down'), lines: z.boolean().optional().describe('Only the outlines, to trace for painting by hand. Drawings (SVG) only'), one_of_each: z.boolean().optional().describe('Every different tile once, with how many are needed'), spares_each: z.number().int().min(0).max(100).optional().describe('So many spares of every tile'), spares_percent: z.number().min(0).max(200).optional().describe('Or spares in percent, rounded up for each tile'), color_key: z.boolean().optional().describe('Pages at the end with every color, what it covers, and a test tile. Drawings with plain colors only') }).optional().describe('Saves a PDF in the job’s folder with every tile numbered and at true size, for a decal printer, a print shop or a brush. Alone, or with “change” to say which picture'),
      shop: z.strictObject({
        svg: z.boolean().optional().describe('One drawing per different tile at true size; the usual when neither png nor films is asked for. Drawings only'),
        png: z.union([z.literal(150), z.literal(200), z.literal(300), z.literal(600)]).optional().describe('One picture per different tile at so many dots per inch, sRGB'),
        films: z.strictObject({ way: z.enum(['knock-out', 'overprint']).optional().describe('knock-out: bare tile under every color, the usual. overprint: a color runs on under those printed after it'), overlap: length.optional().describe('How far each color grows over the ones it is drawn on; 0 when left out. Ask the shop, never guess'), order: z.enum(['drawn', 'light']).optional().describe('Printed first: as the drawing lays them, or the lightest') }).optional().describe('Silk screen: one black film per color and tile. Drawings with plain colors only'),
        bleed: length.optional(), mirror: z.boolean().optional().describe('For transfers laid on face down'),
        spares_each: z.number().int().min(0).max(100).optional(), spares_percent: z.number().min(0).max(200).optional(),
        jar_covers: z.string().optional().describe('Area one jar of color covers, such as "2 sq ft", only as the user says it: the key then says how many jars'),
      }).optional().describe('Saves a ZIP for a print shop, decal printer or silk screener: a file per different tile, a list, a map, and for drawings the color key and a test tile. Alone, or with “change” to say which picture'),
    }, async a => {
      if (a.sheets && !a.file && !a.svg && !a.art && !a.remove) {
        const job = readJob((await known(a.job)).text), { sheets: q } = a; let made: ReturnType<typeof sheetsOf>;
        try { made = sheetsOf(job, a.change, { mirror: q.mirror, lines: q.lines, one_of_each: q.one_of_each, spares_each: q.spares_each, spares_percent: q.spares_percent, color_key: q.color_key, ...q.paper ? { paper: [mm(q.paper[0], job.units, 'paper'), mm(q.paper[1], job.units, 'paper')] } : {}, ...q.bleed === undefined ? {} : { bleed: mm(q.bleed, job.units, 'bleed') } }); } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); }
        const { folder } = await client.setFiles(a.job, 'printed-tile', [{ name: `${made.name}.pdf`, base64: (await client.pdf(made.html)).toString('base64') }]);
        return { text: `Saved in ${folder}: ${made.name}.pdf. ${made.line} The numbers are those of the map in the installer’s package (save_package).\n${UNPROVEN_PRINT}` };
      }
      if (a.shop && !a.file && !a.svg && !a.art && !a.remove) {
        const job = readJob((await known(a.job)).text), { shop: q } = a, jar = q.jar_covers === undefined ? undefined : parseArea(q.jar_covers, job.units); if (jar === null) throw new ToolError('“jar_covers” is an area, such as "2 sq ft" or "0.2 m²".');
        let made: Awaited<ReturnType<typeof shopOf>>;
        try { made = await shopOf(job, a.change, { svg: q.svg, png: q.png, mirror: q.mirror, spares_each: q.spares_each, spares_percent: q.spares_percent, jar_covers: jar, ...q.bleed === undefined ? {} : { bleed: mm(q.bleed, job.units, 'bleed') }, ...q.films ? { films: { way: q.films.way, order: q.films.order, ...q.films.overlap === undefined ? {} : { overlap: mm(q.films.overlap, job.units, 'overlap') } } } : {} }); } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); }
        let folder = ''; for (const f of made.files) folder = (await client.setFiles(a.job, 'printed-tile', [{ name: f.name, base64: Buffer.from(f.data).toString('base64') }])).folder;
        return { text: `Saved in ${folder}: ${made.files.map(f => f.name).join(', ')}. ${made.line}\n${UNPROVEN_PRINT}` };
      }
      if (a.pattern) {
        const q: LayAsk = a.pattern; if (!q.design && q.way === undefined && q.colors === undefined && q.border === undefined) return { text: patternList(q.find) };
        const { more, job } = await change(a.job, was => { const { job, ...more } = putPattern(was, { ...a, pattern: q } as Parameters<typeof putPattern>[1]); return { job, more }; });
        return { text: [...more.said, ...more.ids.map(id => printReport(job, id))].join('\n') };
      }
      if (a.making) {
        const q = a.making, id = a.change; if (!id) throw new ToolError('Say with “change” for which picture on the tile “making” is.'); const { my } = await myKiln(), { job: _, change: __, making: ___, ...also } = a; if (Object.keys(also).length) throw new ToolError('Give “making” with nothing but “change”: change the picture in a call of its own.');
        const patch: Partial<Work> = Object.fromEntries(([['by', q.by], ['tests', q.tests], ['spare', q.spare_percent], ['artwork', q.artwork_hours], ['each', q.minutes_a_tile], ['rate', q.hour_costs], ['colors', q.colors_cost], ['price', q.shop_price], ['days', q.shop_days]] as const).filter(([, v]) => v !== undefined)), touched = Object.keys(patch).length > 0 || q.to_estimate, now = readJob((await known(a.job)).text); if (!now.prints?.some(p => p.id === id)) throw new ToolError(`There is no picture on the tile called “${id}”. ${listed(now.prints ?? [])}`);
        const { job } = touched ? await change(a.job, was => { const typed = withKiln(withWork(was, id, patch), my); return { job: q.to_estimate ? estimateFirings(estimateMaking(typed), my) : typed, more: null }; }) : { job: now };
        return { text: makingSaid(job, id) };
      }
      if (a.art === 'murals') return { text: muralList() };
      if (!a.file && !a.svg && !a.art && !a.change && !a.remove) return { text: printList(readJob((await known(a.job)).text)) };
      const { more, job } = await change(a.job, was => { const n = (v: string | number | undefined, name: string) => v === undefined ? undefined : mm(v, was.units, name); for (const k of ['width', 'height'] as const) if (a[k] !== undefined && !(n(a[k], k)! > 0)) throw new ToolError(`“${k}” has to be more than 0.`);
        const { job, ...more } = putPrint(was, { ...a, width: n(a.width, 'width'), height: n(a.height, 'height'), left: n(a.left, 'left'), up: n(a.up, 'up') } as PrintAsk); return { job, more }; });
      return { text: [...more.said, ...more.id ? [printReport(job, more.id)] : []].join('\n') };
    }),

    tool('my_kiln', 'The user’s own kiln, and a plan for firing', 'Keeps what the user says about their own kiln, for all jobs: size inside, shelves, posts, highest cone, how it is loaded, hours and cost of a firing. Never guess a number: ask the user, and leave out what they do not know. With “job” it works out for tile the user decorates and fires alone (picture_on_tile with such a “method” and its “firings”) how many tiles go in a load, the loads, the order of firings, days and cost, and with “save” it writes a paper for the kiln with a sheet for test tiles. Without options it tells what is kept.', {
      ...kilnTestShape,
      job: jobId.optional(), save: z.boolean().optional().describe('With “job”: saves the paper for the kiln as a PDF in the job’s folder'), to_estimate: z.boolean().optional().describe('With “job”: puts the cost of all its firings into the estimate as one line, in place of the one put there before'),
      set: z.strictObject({
        name: z.string().min(1).optional(), shape: z.enum(['rect', 'round']).optional(), width: length.optional().describe('Inside; with a rect kiln'), depth: length.optional(), diameter: length.optional().describe('Inside; with a round one'), height: length.optional(), shelf_width: length.optional(), shelf_depth: length.optional(), shelf_diameter: length.optional(), shelf_thick: length.optional(),
        posts: length.optional().describe('The shortest posts between two shelves'), shelves: z.number().int().min(1).optional().describe('How many layers of shelf there are; two half shelves are one'), cone: z.string().optional().describe('The highest cone on its plate, such as 6 or 05'), control: z.enum(['manual', 'sitter', 'controller']).optional(), volts: z.number().min(1).optional(),
        load: z.enum(['flat', 'setters']).optional(), setter_tiles: z.number().int().min(1).optional(), setter_height: length.optional(), setter_width: length.optional(), setter_depth: length.optional(), spare_percent: z.number().min(0).max(300).optional().describe('Tiles made on top for breakage and tests'), gap: length.optional().describe('Between two tiles on a shelf'), hours_heating: z.number().min(0).optional(), hours_cooling: z.number().min(0).optional(), cost_of_a_firing: z.number().min(0).optional(),
      }).optional().describe('Lengths with their unit, such as "18 in"; a number alone is in inches'),
    }, async a => {
      if ((a.save || a.to_estimate) && !a.job) throw new ToolError('Say for which “job” that is.');
      let { my, rev } = await myKiln(); const q = a.set, l = (v: string | number | undefined, was: number | null, name: string) => v === undefined ? was : mm(v, 'in', name);
      if (q) {
        const k = my.kiln, next = { kiln: { ...k, name: q.name ?? k.name, shape: q.shape ?? k.shape, width: l(q.width, k.width, 'width'), depth: l(q.depth, k.depth, 'depth'), diameter: l(q.diameter, k.diameter, 'diameter'), height: l(q.height, k.height, 'height'), shelf: { width: l(q.shelf_width, k.shelf.width, 'shelf_width'), depth: l(q.shelf_depth, k.shelf.depth, 'shelf_depth'), diameter: l(q.shelf_diameter, k.shelf.diameter, 'shelf_diameter'), thick: l(q.shelf_thick, k.shelf.thick, 'shelf_thick') }, post: l(q.posts, k.post, 'posts'), shelves: q.shelves ?? k.shelves, cone: q.cone ?? k.cone, control: q.control ?? k.control, volts: q.volts ?? k.volts },
          way: q.load ?? my.way, setter: { tiles: q.setter_tiles ?? my.setter.tiles, height: l(q.setter_height, my.setter.height, 'setter_height'), width: l(q.setter_width, my.setter.width, 'setter_width'), depth: l(q.setter_depth, my.setter.depth, 'setter_depth') }, spare: q.spare_percent ?? my.spare, gap: l(q.gap, my.gap, 'gap'), heat: q.hours_heating ?? my.heat, cool: q.hours_cooling ?? my.cool, cost: q.cost_of_a_firing ?? my.cost, tests: my.tests };
        let text: string; try { text = writeMyKiln(my = readMyKiln(writeMyKiln(next))); } catch (e) { throw new ToolError((e as Error).message); } await client.setShared('kiln', text, rev);
      }
      let told: string[] = [];
      if (a.test || a.forget_test) { const now = await myKiln(); let kept; try { kept = keepTest(now.my, a, dayOf(new Date())); } catch (e) { throw new ToolError((e as Error).message); } await client.setShared('kiln', writeMyKiln(my = kept.my), now.rev); told = kept.said; }
      const job = a.job ? readJob((await known(a.job)).text) : null, lines = [...told, kilnLine(my, job?.units ?? 'in')]; if (!job) { const need = kilnMissing(my.kiln); return { text: [...lines, testList(my), ...need.length ? [`Still to ask the user: ${need.join(', ')}.`] : []].join('\n') }; }
      const all = kilnPrints(job); if (!all.length) return { text: [...lines, 'Nothing in this job is decorated and fired by the user yet. Put a picture on the tile with picture_on_tile and give it a “method” that can be fired in an own kiln.'].join('\n') };
      for (const p of all) lines.push(firingSaid(job, p, my), testsSaid(job, p, my));
      if (a.to_estimate) {
        const sum = jobFirings(job, my); if (!sum) throw new ToolError(`The cost of the firings cannot be worked out yet, so the estimate is as it was. ${lines.at(-1)}`);
        await change(a.job!, was => ({ job: estimateFirings(withKiln(was, my), my), more: null })); lines.push(`Loads and hours are in the work plan (work_plan). In the estimate: ${job.currency}${sum.cost.toFixed(2)} for ${plural(sum.firings, 'firing')}. Do this again when the tile, the firings or the kiln change.`);
      }
      if (a.save) { const html = kilnHtml(job, my, new Date().toLocaleDateString('en-US', { dateStyle: 'long' }))!, { folder } = await client.setFiles(a.job!, 'printed-tile', [{ name: 'kiln.pdf', base64: (await client.pdf(stamped(html, job, new Date().toLocaleDateString('en-US', { dateStyle: 'long' })))).toString('base64') }]); lines.push(`Saved in ${folder}: kiln.pdf.`); }
      return { text: lines.join('\n') };
    }),

    tool('put_in_wall', 'Niche, valve, outlet, window or door in a wall', 'Puts one into a wall that is there already, also when it is tiled: a niche comes with back, sill, top and sides, the wall’s tile running on into it at the same rows, and corners, trim and sealant done as in the rest of the job. Also changes the size, depth or place of an opening with its inside following, sizes it so that whole tile goes round it (whole_tile), or takes it out. For the holes of real fixtures use choose_fixtures. A niche can be a ready-made one from the catalog (ready). After build_up, the answer says what is not counted for it yet; build_up without choices brings that up to date.', {
      job: jobId, surface: z.string().describe('Id of the wall'), add: z.enum(FITS as [Fit, ...Fit[]]).optional().describe('What to put in. valve: a round hole, its width is the diameter'), opening: z.string().optional().describe('Id of an opening that is there, to change or remove'), remove: z.boolean().optional(), name: z.string().min(1).optional(),
      left: length.optional().describe('From the left end of the wall to the opening'), up: length.optional().describe('From the foot of the wall to its lower edge'), centered: z.boolean().optional().describe('In the middle of the wall, in place of left'), width: length.optional(), height: length.optional(),
      depth: length.optional().describe('Of a niche, or of the sides of a window; gives an inside to a niche that is only a hole'), whole_tile: z.boolean().optional().describe('Takes the nearest size whose sides lie at joints of the wall’s tile. A niche that fits between two studs is not made wider than that. Lay the tile first'),
      to_wall: z.string().optional().describe('With “opening”: takes it to this other wall as it is, with inside, sill, tile, trim and sealant; “left” (or “centered”) and “up” are then on that wall. Never take a niche out and build it again for that'),
      ready: z.union([z.literal(false), PRODUCT]).optional().describe('A ready-made niche to buy: product and item from find_products (kind niche; Schluter, LATICRETE, wedi). The niche takes its size, its lower edge and middle stay. false: built on site again'),
    }, async a => {
      const { more, job } = await change(a.job, was => { const { job, ...more } = inWall(was, a as InWall); return { job, more }; });
      return { text: [...more.said, ...job.layers.filter(l => (l.surface === a.surface || l.surface === a.to_wall) && l.type === 'field').map(l => laidLine(job, l.id)), ...footWords(job, a.to_wall ?? a.surface), ...reachWords(job), ...notCounted(job)].join('\n') };
    }),

    tool('seat_or_shelf', 'Bench, corner seat, footrest or shelf', 'Puts a bench along a whole wall, a triangular corner seat, a footrest for shaving, or a real metal shelf (Schluter SHELF, held in the grout joint) into a shower that is there already, also when it is tiled. A bench, seat or footrest is built: walls, curb and floor give way to it, and it gets top, front and underside, tiled, sealed and drained like the rest. A shelf lies at the joint nearest to the height asked for and goes on the buying list. A bench: {"add": "bench", "surface": "shower-left-wall", "depth": "14 in", "up": "18 in"}, from the corner to the other corner or the curb; “remove” takes it out again, also one drawn with the shower. Afterwards run build_up when the answer says what is not counted yet.', {
      job: jobId, add: z.enum(['bench', ...SEAT_KINDS, 'shelf']).optional().describe('Needs “surface”; seat, footrest and shelf also “corner” (a shelf may have “niche” instead). Leave it out with “change” or “remove”'), depth: length.optional().describe('Of a bench: how far it stands out from its wall; 14 in when left out'), surface: z.string().optional().describe('Id of the wall, to add something'), corner: z.enum(['left', 'right']).optional().describe('Which end of that wall, seen from inside the shower'), niche: z.string().optional().describe('For a shelf across a niche 12 in wide, in place of corner: the id of the opening in that wall'),
      side: length.optional().describe('Of a seat or footrest: along each of the two walls'), up: length.optional().describe('Of a bench, seat or footrest: its front edge above the floor. Of a shelf: above the foot of the wall'), on_floor: z.boolean().optional().describe('It stands on the floor instead of hanging from the walls. Not over a drain'), thickness: length.optional().describe('Makes it hang, and says how high its front is'),
      product: z.string().optional().describe('Of a shelf: schluter-shelf-e-triangular, -pentagonal, -quadrilateral, or schluter-shelf-n for a niche. Of a corner seat bought ready-made: schluter-kerdi-board-sb, laticrete-hydro-ban-bench or wedi-bench; leave it out for one built on site. With change: “built” makes a ready-made one built again'), item: z.string().optional().describe('Of a shelf: item number, which is its design and finish. Of a ready-made seat: its item number, or its name where the maker prints none; a wrong one lists them all'),
      change: z.string().optional().describe('Id of a surface of a bench, seat or footrest, to give it another size'), remove: z.string().optional().describe('Id of a surface of a bench, seat or footrest, or of a shelf, to take it out'),
    }, async a => {
      const { more, job } = await change(a.job, was => { const { job, said } = satOn(was, inCorner(was, a as InCorner)), before = new Map(was.surfaces.map(s => [s.id, JSON.stringify(s.outline)])), color = repaint(was, job, [...was.surfaces.filter(s => !job.surfaces.some(x => x.id === s.id)), ...job.surfaces.filter(s => before.has(s.id) && before.get(s.id) !== JSON.stringify(s.outline))].map(s => s.id), null, true); return { job: color.job, more: [...said, ...color.said] }; });
      return { text: [...more, ...a.remove || a.add === 'shelf' ? [] : [...barsAway(job), ...seatedReach(job)], ...notCounted(job)].join('\n') };
    }),

    tool('set_behind_and_edges', 'Set what is behind and round the tile', 'For the whole job at once: mortar behind all tile, waterproofing on every wet surface, band in the inside corners of wet surfaces, trim along edges that show, a threshold or transition strip in every doorway of a floor in the height of its tile, sealant in every movement joint that is still missing one, and which tile runs behind or laps over in each corner. Add these products first with use_product or set_material (types mortar, waterproofing, sealant, strip). It changes the cuts, so lay the tile first, run this, then look at the cuts again; lay_tile afterwards keeps all of it. Which products belong together is for their makers’ data sheets to say.', {
      job: jobId, mortar: z.string().optional().describe('Id of a mortar'), waterproofing: z.string().optional().describe('Id of a waterproofing'), sealant: z.string().optional().describe('Id of a sealant'), band: z.string().optional().describe('Id of a strip that seals the inside corners'), substrate: z.string().optional().describe('What the tile is set on, in words'),
      corners: z.boolean().default(true).describe('Decide the corners that are still open'),
      put_right: z.array(z.enum(MENDS)).optional().describe('What check_job says is drawn better now than when an older job was made. side-walls: a wall between shower and room gets its thickness on the floor of the room; sills: the sill of a niche or window fits between the sides, so the wall tile round it is cut straight; valve-holes: square for a valve with a square guard, or the size the sheet of the valve asks for; outlets: cut to the box in the wall instead of to its cover plate; art: an inlay that was drawn to fit a wall or floor whose size has changed since is drawn again, in the same way and stones; pieces: an inlay with pieces a hair larger than one tile of their stone gets a joint a hair wider, or is drawn that little smaller, so that they fit'),
      wall_thickness: length.optional().describe('For side-walls, boards on both sides included. Left out: 4 1/2 in, our own starting value'),
      trim: z.strictObject({ strip: z.string().describe('Id of a strip. Name wall and curb in one call: where the tile is thinner, the same profile goes on in its own height'), shows: length.default('1/8 in').describe('How much of it shows'), at: z.union([z.literal('outside-corners'), z.array(z.strictObject({ surface: z.string(), opening: z.string().optional(), sides: z.array(z.union([z.enum(SIDE_NAMES), z.number().int().min(1)])).min(1).describe('By where they are: left, right, bottom, top, on a floor or curb top also front (the entrance) and back. On a wall with a notch that takes every side facing so; for one of them give its number, from read_job with item “sides/<id of the surface>”') })).min(1)]).default('outside-corners'), add: z.boolean().optional().describe('Beside the trim that is on these edges; left out, it takes its place') }).optional(),
      doors: z.array(z.strictObject({ surface: z.string().describe('Id of a floor'), door: z.string().optional().describe('Id of a doorway that is there, to change or remove; left out: a new one'), side: z.union([z.number().int().min(1), z.enum(['front', 'right', 'back', 'left'])]).optional().describe('The side of the floor it is in: 1 runs from corner 1 to corner 2; or by its name, for a floor of four sides'), across: length.optional().describe('From the left end of that side, seen from inside the room; in the middle when left out'), width: length.optional().describe('Of the opening; 32 in when left out'),
        name: z.string().min(1).optional(), next: nextFloor.optional(), lower: lowerBy.optional(), over_slab: length.optional().describe('In place of “lower”: how high the finished top of that floor lies over the bare slab or subfloor under the new tile, as a contractor says it ("the hardwood is 3/4 high"). The difference to the new tile, with its mortar, mat, board, leveler or sloped bed, is worked out, and both heights are in the answer. Lay the tile and run build_up first'), open: openWay.optional(), transition: z.union([z.enum(['best', 'none']), z.strictObject({ product: z.string(), finish: z.string().optional() }), z.strictObject({ strip: z.string().describe('Id of a strip of the job, such as a marble threshold added with set_material') })]).optional().describe('best: the profile of the catalog made for these two floors, in the height of the tile. none: the user wants nothing there'), remove: z.boolean().optional() })).min(1).optional().describe('Doorways of floors to add, change or take out. Every doorway that needs a transition and has none gets the best one with any call of this tool, once its floor is tiled'),
    }, async a => { const { changes, job, more } = await change(a.job, was => {
      if (a.wall_thickness !== undefined && !a.put_right?.includes('side-walls')) throw new ToolError('“wall_thickness” goes with put_right: ["side-walls"].');
      const none = (a.put_right ?? []).filter(k => !mends(was).some(m => m.kind === k)); if (none.length) throw new ToolError(`There is nothing to put right here for: ${none.join(', ')}.${mends(was).length ? ` There is for: ${mends(was).map(m => m.kind).join(', ')}.` : ''}`);
      const thick = a.wall_thickness === undefined ? undefined : mm(a.wall_thickness, was.units, 'wall_thickness'); if (thick !== undefined && !(thick > 0)) throw new ToolError('“wall_thickness” has to be more than 0.');
      const { job: now, notes } = a.put_right?.length ? mended(was, a.put_right, thick) : { job: was, notes: [] }; const ways = setDoors(now, a.doors ?? []), set = setTransitions(setBehind(ways.job, a), catalog()), fit = wholeAgain(was, set.job), color = stillPainted(was, settleBases(panelsAgain(fit.job))); return { job: color.job, more: [...notes, ...ways.said, ...set.said, ...otherHeights(color.job, a), ...againWords(fit.names), ...color.said, ...set.open.map(t => `OPEN: ${t}`)] }; }); return { text: [...more, told(changes), '', checked(job)].join('\n') }; }),

    tool('wall_base', 'Tile base round a room', 'Lays a base along the foot of the walls of a room, tiled or painted: cove base of the catalog (find_products “cove base 6 x 12”), or strips cut from a tile of the job, such as the floor tile. It stops at every door, wall tile then begins with a whole tile on top of it, and it is drawn, cut, counted by the piece, grouted and priced like other tile, with a corner piece for every outside corner where the catalog has one. Lay the floor and the walls first. Without “product”, “tile” and “remove” it only reads. For a metal cove profile or a base that is not tile use set_behind_and_edges.', {
      job: jobId, floor: z.string().optional().describe('Id of the floor; may be left out when the job has only one that is not a shower'), product: z.string().optional().describe('Id of a trim product with cove base, such as daltile-color-wheel-classic-trim'), item: z.string().optional().describe('Its item: number or words, such as "Cove Base, 6 x 12"'),
      tile: z.string().optional().describe('In place of “product”: id of a tile of the job that is cut into strips, or a cove base added with set_material as a tile'), height: length.optional().describe('Of strips cut from a tile, such as "4 in"; the height of the piece when left out'),
      match: z.enum(['walls', 'floor']).optional().describe('Whose color the base is ordered in where the catalog names none: walls when they are tiled, else the floor'), joint: length.optional(), grout: z.string().optional().describe('Id of a grout of the job; that of the wall tile, or of the floor, when left out'),
      without: z.array(z.enum(['back', 'left', 'right', 'front'])).optional().describe('Sides of the floor that get none, such as behind base cabinets'), corner: z.union([z.literal('none'), z.string()]).optional().describe('Words for the piece at outside corners, of the same product. Left out: the one its maker calls an outside corner in this height'), remove: z.boolean().optional(),
    }, async a => {
      const floorOf = (job: Job): Surface => { const all = job.surfaces.filter(s => s.type === 'floor' && !s.wet), s = a.floor === undefined ? all.length === 1 ? all[0] : undefined : all.find(x => x.id === a.floor); if (!s) throw new ToolError(`${a.floor === undefined ? 'Name the floor' : `There is no dry floor “${a.floor}”`}. ${listed(all)}`); return s; };
      const said = (job: Job): string => {
        const runs = baseRuns(job), u = job.units; if (!runs.length) return 'No wall has a tile base yet.';
        const m = job.materials.find(x => x.id === runs[0].layer.material)!, n = baseCorners(job), part = job.parts.find(p => p.role === BASE_CORNER), take = jobTakeoff(job), line = take.items.find(i => i.material.id === m.id), only = !job.layers.some(l => l.type === 'field' && !isFoot(l) && l.material === m.id), mitered = job.surfaces.filter(s => !job.layers.some(l => l.surface === s.id && !isFoot(l)) && runs.some(r => r.surface === s));
        return [`BASE: ${m.name}, ${formatLength(runs[0].layer.foot, u)} high, ${formatRun(runs.reduce((t, r) => t + r.length, 0), u)} in all, doors taken off.`, ...runs.map(r => { const own = layoutSurface(job, r.surface.id).layers.find(l => l.layer === r.layer)!.pieces, cuts = own.filter(p => p.cut).map(p => { const b = bounds([p.shape.outer]); return b.x1 - b.x0; }).sort((x, y) => x - y); return `- ${r.surface.name}: ${formatRun(r.length, u)}, ${plural(own.length, 'piece')}${cuts.length ? `, cut to ${cuts.map(n => formatCut(n, u)).join(', ')}` : ', none cut'} (layer ${r.layer.id})`; }),
          ...[...new Map(runs.flatMap(r => { const t = topCut(job, r.surface); return t ? [[formatCut(t.cut, u), { t, on: runs.filter(x => { const y = topCut(job, x.surface); return y && formatCut(y.cut, u) === formatCut(t.cut, u); }).map(x => x.surface.name) }] as const] : []; })).values()].map(({ t, on }) => `Wall tile begins with a whole tile on the base, and its top row is cut to ${formatCut(t.cut, u)} (${on.join(', ')}). It ends with a whole tile where the wall is tiled to ${t.heights.map(n => formatCut(n, u)).join(' or ')}.`),
          ...line && only ? [`On the buying list: uses ${line.used}, buy ${line.need} pieces with ${job.rules.wastePercent}% waste.`] : [],
          n ? `${plural(n, 'outside corner')}: ${part ? `one ${part.name} at each, with a line of its own on the buying list. How far it reaches round the corner its source does not say, so the runs are not shortened for it: hold one up before you cut` : 'no corner piece is on the list. Miter the base, or name one of the product with “corner”'}.` : 'No outside corners.',
          'Inside corners: one run stops against the other, with sealant. Some makers sell pieces for them: ask.',
          ...m.product && /base/i.test(m.name) ? ['NOT KNOWN from the source, so ask before the floor is set: whether its foot stands on the finished floor tile or lies level with it. It is drawn standing on the floor; if its toe lies level, the floor tile has to stop that much short of the wall.'] : [],
          ...mitered.length ? [`Walls without tile over the base (${mitered.map(s => s.name).join(', ')}) are drawn as high as the base. Its top edge shows there: ${/bull/i.test(m.name) ? 'see that it is finished' : 'say how it is closed, with trim or sealant on “top” (set_behind_and_edges)'}.`] : []].join('\n');
      };
      if (!a.product && !a.tile && !a.remove) return { text: said(readJob((await known(a.job)).text)) };
      if ([a.product, a.tile, a.remove].filter(Boolean).length > 1) throw new ToolError('Give one of “product”, “tile” and “remove”.');
      const { job, changes } = await change(a.job, was => {
        const floor = floorOf(was); if (a.remove) return { job: withoutBase(was, floor), more: null };
        const field = (s: Surface | undefined) => s && was.layers.find(l => l.type === 'field' && l.surface === s.id && !l.region), walls = was.surfaces.filter(s => s.type === 'wall' && !s.wet && field(s)), of = a.match === 'floor' || !walls.length ? field(floor) : field(walls[0]), like = of && was.materials.find(m => m.id === ('material' in of ? of.material : ''));
        if (!like) throw new ToolError('Lay the tile of the floor first: joint, grout and thickness of the base go with it.');
        const len = (v: string | number, what: string) => mm(v, was.units, what); let tile = a.tile === undefined ? undefined : was.materials.find(m => m.id === a.tile && isTile(m)), corner: Parameters<typeof withCorner>[2] = null;
        if (a.tile !== undefined && !tile) throw new ToolError(`“${a.tile}” is not a tile of this job. ${listed(was.materials.filter(isTile))}`);
        if (a.product) {
          const { p, i } = chosen(a.product, a.item); if (!isBaseItem(p, i)) throw new ToolError(`${itemName(p, i)} is not a base that runs along a wall. ${p.items.some(x => isBaseItem(p, x)) ? `This product has: ${p.items.filter(x => isBaseItem(p, x)).map(x => x.name).join('; ')}.` : 'Look for “cove base” or a bullnose 3 in high or more with find_products, or cut the base from a tile of the job with “tile” and “height”.'}`);
          const made = baseMaterial(catalog(), p, i, newId(`${p.maker} ${i.name}`, was.materials.map(m => m.id)), like), had = was.materials.find(m => m.product === p.id && m.name === made.name && isTile(m)); tile = had ? { ...had, color: made.color } : made;
          const c = a.corner === 'none' ? null : a.corner !== undefined ? chosen(a.product, a.corner).i : cornerFor(p, i); corner = c && { product: p, item: c };
        }
        const start = { ...was, materials: was.materials.map(m => m.id === tile!.id ? tile! : m) };
        try { const { job } = layBase(start, { floor: floor.id, tile: tile!, high: a.height === undefined ? undefined : len(a.height, 'height'), grout: a.grout, joint: a.joint === undefined ? undefined : len(a.joint, 'joint'), without: a.without }); return { job: withCorner(job, catalog(), corner), more: null }; } catch (e) { throw new ToolError((e as Error).message); }
      });
      return { text: a.remove ? told(changes) : `${said(job)}\n\n${told(changes)}` };
    }),

    tool('floor_drain', 'Floor drain in a room', 'Puts a drain into the floor of a room that is no shower (laundry, restroom, garage, basement, kitchen), and keeps how the floor falls to it: heights for the screeds on the installer’s sheet, the sloped mortar bed counted in bags, whether the tile is small enough to lie flat on the fall, and how steep it gets for a wheelchair. Run build_up afterwards for drain, grate and bed. Ask the user for the fall and whether the slab has it already: neither is ever assumed. The floor stays flat in the drawing and in 3D. A shower has its own drain (add_space). Without choices it only reads.', {
      job: jobId, floor: z.string().optional().describe('Id of the floor; may be left out when the job has one dry floor'), drain: z.string().optional().describe('Id of a drain that is there, to change or remove; left out: the one in this floor, or a new one'),
      from_left: length.optional().describe('Middle of the drain; the middle of the floor when left out'), from_front: length.optional(), size: z.union([length, z.tuple([length, length])]).optional().describe('Of the opening in the tile, as the grate asks; 4 in when left out, our own start'), add: z.boolean().optional().describe('true: a second drain beside the one there'),
      fall: z.number().min(0.1).max(20).optional().describe('Percent, as the plan or the user says: 2 is about 1/4 in in a foot. From the walls it is the fall of the longest line, and shorter ones are steeper'), starts: z.union([z.literal('walls'), length]).optional().describe('Where the fall begins: walls, or so far from the drain, with the rest of the floor level'),
      made: z.enum(['bed', 'slab', 'unknown']).optional().describe('bed: a mortar bed over the whole floor makes the fall; slab: the slab has it already; unknown: nobody has said'), bed_at_drain: length.optional().describe('Thickness of that bed at the drain, 1 1/4 in when left out, our own starting value'), remove: z.boolean().optional(),
    }, async a => {
      const dry = (job: Job) => job.surfaces.filter(s => s.type === 'floor' && !s.wet && Math.abs(s.place.tiltDeg) < 5), floorOf = (job: Job): Surface => { const all = dry(job), s = a.floor === undefined ? all.length === 1 ? all[0] : undefined : all.find(x => x.id === a.floor); if (!s) throw new ToolError(`${a.floor === undefined ? 'Name the floor' : `There is no dry, level floor “${a.floor}”`}. ${listed(all)}`); return s; };
      const said = (job: Job): string => { const all = floorDrains(job), bed = floorBeds(job); return all.length ? all.map(d => `${d.surface.name}, ${d.drain.name} (${d.drain.id}):\n${d.falls ? floorDrainFacts(job, d).map(([k, v]) => `- ${k}: ${v}`).join('\n') : '- no fall entered yet: give “fall”, “starts” and “made”'}${Object.values(drainNotes(job, d.surface, tryLayout(job, d.surface).layout)).flat().filter(t => t.startsWith(`${d.drain.name}:`)).map(t => `\n- TO SETTLE: ${t.slice(d.drain.name.length + 2)}`).join('')}`).join('\n') + (bed.length && !job.parts.some(p => p.role === 'floor-bed') ? '\nThe bed is not on the buying list yet: run build_up.' : '') : 'No floor of a room has a drain.'; };
      const edits = [a.from_left, a.from_front, a.size, a.fall, a.starts, a.made, a.bed_at_drain].some(x => x !== undefined) || a.add || a.remove; if (!edits && a.floor === undefined && a.drain === undefined) return { text: said(readJob((await known(a.job)).text)) };
      const { job, changes } = await change(a.job, was => {
        const s = floorOf(was), own = floorDrains(was).filter(d => d.surface === s), had = a.add ? undefined : a.drain === undefined ? own.length > 1 ? undefined : own[0] : own.find(d => d.drain.id === a.drain), len = (v: string | number, what: string) => mm(v, was.units, what), put = (openings: Opening[]) => ({ job: { ...was, surfaces: was.surfaces.map(x => x === s ? { ...s, openings } : x) }, more: null });
        if (!had && (a.drain !== undefined || own.length > 1 && !a.add)) throw new ToolError(`Name the drain. ${listed(own.map(d => d.drain))}`);
        if (a.remove) { if (!had) throw new ToolError(`${s.name} has no drain.`); return put(s.openings.filter(o => o !== had.drain)); }
        const b = bounds([s.outline]), old = had && bounds([had.drain.outline]), [w, h] = a.size === undefined ? old ? [old.x1 - old.x0, old.y1 - old.y0] : [inches(4), inches(4)] : Array.isArray(a.size) ? a.size.map(v => len(v, 'size')) : [len(a.size, 'size'), len(a.size, 'size')];
        const x = a.from_left === undefined ? had ? had.at[0] : (b.x0 + b.x1) / 2 : b.x0 + len(a.from_left, 'from_left'), y = a.from_front === undefined ? had ? had.at[1] : (b.y0 + b.y1) / 2 : b.y0 + len(a.from_front, 'from_front'), box = rect(x - w / 2, y - h / 2, w, h).map(([u, v]): [number, number] => [tidy(u), tidy(v)]);
        if (Math.abs(area(intersect([poly(box)], tileable({ ...s, openings: s.openings.filter(o => o !== had?.drain) }))) - w * h) > 1) throw new ToolError(`A drain there does not lie on the free floor of ${s.name}, which is ${formatLength(b.x1 - b.x0, was.units)} x ${formatLength(b.y1 - b.y0, was.units)}.`);
        const was2 = had?.falls, percent = a.fall ?? was2?.percent; if (percent === undefined && (a.starts !== undefined || a.made !== undefined || a.bed_at_drain !== undefined)) throw new ToolError('Give “fall” too, in percent: how much the floor falls to the drain is for the plan or the user to say.');
        const falls = percent === undefined ? undefined : { percent, reach: a.starts === undefined ? was2?.reach ?? null : a.starts === 'walls' ? null : len(a.starts, 'starts'), made: a.made ?? was2?.made ?? 'unknown' as const, low: a.bed_at_drain === undefined ? was2?.low ?? inches(1.25) : len(a.bed_at_drain, 'bed_at_drain') };
        const now: Opening = { ...had?.drain ?? { id: newId('floor drain', s.openings.map(o => o.id)), name: own.length ? `Floor drain ${own.length + 1}` : 'Floor drain', type: 'drain' as const }, outline: box, ...falls ? { falls } : {} };
        return put(had ? s.openings.map(o => o === had.drain ? now : o) : [...s.openings, now]);
      });
      return { text: `${said(job)}\n\n${told(changes)}` };
    }),

    tool('build_up', 'Build up behind the tile', 'Fills in everything between the framing and the finished joint from one maker’s system, with real products: boards, screws, tape, membrane, tray or mortar bed, drain and grate, curb, band, corners, pipe seals, mats, mortar by trowel, grout in the nearest color, sealant. Amounts are counted from the drawing and follow it afterwards. Lay the tile first, so that its size, thickness and color count. Say what is there now: walls and floor differ from job to job. The answer gives the reason for each choice, what to check, what the catalog lacks, and others to swap in. Run it again with other choices to replace what it put in; “preview” changes nothing. It leaves tile, trim and the layout alone, so set_behind_and_edges is then only needed for trim and corners.', {
      job: jobId, system: z.enum(SYSTEMS).optional().describe('schluter when left out, or the last one'), walls: z.enum(['studs', 'drywall', 'cement-board', 'concrete']).optional().describe('What is behind wet walls now; studs when left out'), dryWalls: z.enum(['studs', 'drywall', 'cement-board', 'concrete']).optional().describe('What is behind dry walls, such as a backsplash; drywall when left out'), floor: z.enum(['wood', 'concrete']).optional(), pan: z.enum(['tray', 'mortar']).optional().describe('A ready tray where the maker has one that fits (Schluter; LATICRETE for a point drain), or a mortar bed'), studs: length.optional().describe('Studs, middle to middle; 16 in when left out'),
      wall_board: z.enum(['system', ...Object.keys(BOARDS)] as [string, ...string[]]).optional().describe('Board on bare studs in place of the system’s own; over cement board its membrane then goes, GoBoard is sealed at joints and screws instead. Ask the user which board they hang, if they have not said'), floor_board: z.enum(['system', ...Object.keys(BOARDS)] as [string, ...string[]]).optional().describe('1/4 in board on a wood floor in place of an uncoupling mat'),
      grout: z.string().optional().describe('Whose grout, in the color nearest to the one in the job: custom, laticrete or mapei for their usual line, the id of any grout from find_products (epoxy too), or keep to leave it as it is'), trowels: z.array(z.enum(NOTCHES)).length(3).optional().describe('The setter’s own notches for tile up to 8 in, up to 15 in, and longer; 3/4 is the U-notch. The app starts with 1/4 x 1/4, 1/4 x 3/8, 1/2 x 1/2'), swap: z.array(z.strictObject({ role: z.string().describe('As named in the answer'), product: z.string().describe('Id of the product, from the answer or find_products'), item: z.string().optional().describe('Item number, or words that fit only one of its items') })).optional(), leave_out: z.array(z.string()).optional().describe('Roles the job does not need'), steam: z.boolean().optional().describe('true when the shower is a steam shower: marks its wet surfaces, ceiling too, and takes a sheet or board whose own maker names it for steam rooms. The answer and check_job then say which products are ruled out for steam and which maker to ask. false takes it back'), fit_drain: z.boolean().optional().describe('Also draws a linear drain in the size of the grate that is chosen, which changes the cuts beside it'), fit_curb: z.boolean().optional().describe('Also draws the curb in the width and height of the ready Schluter curb that is chosen, and lifts the shower, with niches and fittings, to the height of its tray or mortar bed over the floor of the room. Use it for a new shower: otherwise the tile that meets the curb is cut wrong'), entrance: z.strictObject({ floor: z.enum(['joists-lower', 'subfloor-between', 'room-raised', 'other', 'open']).optional().describe('joists-lower: joists lowered or cut down, subfloor-between: subfloor set between the joists, room-raised: floor of the room raised; open: not decided'), agreed: z.string().optional().describe('How much lower, and with whom it was agreed'), membrane: z.union([z.literal('whole'), z.literal('open'), length]).optional().describe('How far the membrane runs on into the room, or whole for its whole floor') }).optional().describe('Only for a shower without a curb: how its floor and that of the room are brought level. Ask the user, never decide it: cutting joists needs whoever is responsible for the framing'), preview: z.boolean().optional(), full: z.boolean().optional().describe('Every reason, place and alternative in the answer'),
    }, async a => {
      const settled = (p: ReturnType<typeof assemble>): ReturnType<typeof assemble> => { if (a.full || !curb.startsWith('\n\nThe curb is not drawn')) return p; const first = curb.trim(); curb = ''; return { ...p, warnings: [first, ...p.warnings.filter(w => !w.startsWith('The curb is drawn '))] }; };
      const make = (job: Job) => {
        const had = withEntrance(job, a.entrance), was = a.steam === undefined ? had : withSteam(had, a.steam); if (a.steam && !was.surfaces.some(s => s.steam)) throw new ToolError('There is no shower to make a steam shower of: mark its surfaces as wet first.');
        const start = startBuild(was), system = a.system ?? start.system, moved = system !== start.system, given = Object.fromEntries((['walls', 'dryWalls', 'floor', 'pan'] as const).flatMap(k => a[k] === undefined ? [] : [[k, a[k]]])) as Partial<Build>;
        const swaps = (a.swap ?? []).map(x => { const { p, i } = chosen(x.product, x.item); return { role: x.role, product: p.id, item: i.sku ?? i.name }; });
        const inJob = job.materials.find(m => m.id === a.grout && m.type === 'grout'); if (inJob) { if (!inJob.product) throw new ToolError(`${inJob.name} is a stand-in of this job and no product: “keep” leaves it, or name a maker or a grout from find_products.`); a.grout = inJob.product; } // the id it has in the job
        if (a.grout !== undefined && !['keep', 'custom', 'laticrete', 'mapei'].includes(a.grout) && !groutLines(catalog()).some(p => p.id === a.grout)) throw new ToolError(`There is no grout “${a.grout}”. Use keep, custom, laticrete, mapei, or one of: ${groutLines(catalog()).map(p => p.id).join(', ')}.`);
        const { wallBoard, floorBoard, groutLine, ...plain } = start, asked = a.grout as Build['grout'] | undefined, line = asked === undefined ? groutLine : ['keep', 'custom', 'laticrete', 'mapei'].includes(asked) ? undefined : asked, board = (asked: string | undefined, had: string | undefined) => asked === undefined ? had : asked === 'system' ? undefined : asked, wall = board(a.wall_board, wallBoard), floor = board(a.floor_board, floorBoard);
        const build: Build = { ...plain, ...wall ? { wallBoard: wall } : {}, ...floor ? { floorBoard: floor } : {}, ...given, system, ...a.studs === undefined ? {} : { studs: mm(a.studs, was.units, 'studs') }, ...line ? { groutLine: line } : {}, ...a.trowels ? { trowels: a.trowels as Build['trowels'] } : {}, grout: line ? start.grout : asked ?? (moved && start.grout !== 'keep' ? system === 'schluter' ? 'custom' : system : start.grout), picks: [...(moved ? [] : start.picks).filter(x => !swaps.some(s => s.role === x.role) && !(a.wall_board && /^(dry-)?wall-(board|screws)$/.test(x.role)) && !(a.floor_board && /^floor-(board|screws)$/.test(x.role))), ...swaps], skip: a.leave_out ?? (moved ? [] : start.skip) };
        const plan = assemble(was, catalog(), build), unknown = [...swaps.map(s => s.role), ...a.leave_out ?? []].filter(r => !plan.lines.some(l => l.role === r));
        const bad = plan.refused.find(r => swaps.some(s => s.role === r.role)); if (bad) throw new ToolError(`Nothing was changed. ${bad.text}${/^(dry-)?wall-board$/.test(bad.role) && swaps.find(s => s.role === bad.role)!.product.length ? ` Here: wall_board: "usg-durock" (or ${Object.keys(BOARDS).filter(b => b !== 'usg-durock').map(b => `"${b}"`).join(', ')})${/\bmembrane over it/.test(bad.text) ? `, with swap: [{"role": "membrane", "product": "${swaps.find(s => s.role === bad.role)!.product}"}]` : ''}.` : ''}`);
        if (!plan.groups.length) throw new ToolError('There is nothing to build up yet: lay tile first, or mark the surfaces that get wet.');
        if (unknown.length) throw new ToolError(`There is no role “${unknown[0]}” in this build-up. There are: ${plan.lines.map(l => l.role).join(', ')}.`);
        const drained = a.fit_drain && plan.drain ? assemble(fitDrain(was, plan.drain), catalog(), build) : plan;
        curb = ''; const fit = curbFit(drained.job), len = (v: number) => formatCut(v, was.units);
        if (!a.fit_curb) { if (fit && !fit.done && !fit.hindered) curb = `\n\nThe curb is not drawn as it is bought. ${curbWords(fit, len)} Do that with fit_curb: true, before the tile is moved to its final place.`; return drained; }
        if (!fit && bases(drained.job).some(b => b.curbless)) { curb = '\n\nfit_curb did nothing: this shower has no curb. What counts here is how much lower its subfloor has to lie, see ENTRANCE WITHOUT A CURB.'; return drained; }
        if (!fit) { curb = '\n\nfit_curb did nothing: it needs one shower with one ready Schluter curb and its tray or mortar bed.'; return drained; }
        if (fit.done) { curb = '\n\nThe curb is drawn as it is bought already.'; return drained; }
        try { const { job, notes } = drawCurb(drained.job); curb = `\n\nDrawn as it is bought. ${curbWords(fit, len)}${notes.map(n => ` ${n}`).join('')} Cuts at the curb and at the top of the walls changed: look at them, and use move_tile with largest: everywhere.`; return assemble(job, catalog(), build); }
        catch (e) { throw new ToolError((e as Error).message); }
      };
      let decided = false, curb = '', again: string[] = [];
      const plan = a.preview ? make(readJob((await known(a.job)).text)) : (await change(a.job, was => { const surfaces = decideCorners(was); decided = surfaces !== was.surfaces; const fit = wholeAgain(was, { ...was, surfaces }), plan = make(fit.job); again = againWords(fit.names); const color = stillPainted(was, settleBases(panelsAgain({ ...plan.job, surfaces: decideCorners(plan.job) })) /* a drain or curb drawn as it is bought brings corners of its own */); again.push(...color.said); return { job: color.job, more: plan }; })).more;
      return { text: `${a.preview ? 'Only a preview: nothing is changed yet.\n' : ''}${builtUp(settled(plan), a.full)}${warrantied(warranties(plan.job, catalog()))}${curb}${bases(plan.job).flatMap(b => { const step = stepOver(plan.job, b); return step === null ? [] : [`\n\nOne steps ${formatCut(step, plan.job.units)} over the finished curb of ${b.name}, from the tile outside.${b.parts.curb ? ' For a lower step, build the curb on the site and draw it so (leave_out: ["curb"]), or plan a shower without one.' : ''}`]; }).join('')}${again.map(x => `\n\n${x}`).join('')}${entranceSaid(plan.job)}${decided ? '\n\nCorners that were open are decided: one tile runs behind the other, and tile that faces up laps over. Cuts there changed a little; set_behind_and_edges or edit_job changes a corner.' : ''}` };
    }),

    tool('cut_boards', 'Backer board, sheet by sheet', 'How the backer board of the job lies on every wall and floor: pieces with sizes and cut-outs, seams on studs, screws, and how the pieces come out of the fewest sheets. The board itself is chosen with build_up. Without changes it only reads. Say how sheets run on a surface, or where its first stud really is, and everything is laid out and counted again. See it with look, what “boards”.', {
      job: jobId, studs: length.optional().describe('Studs, middle to middle, for the whole job'), surfaces: z.array(z.strictObject({ surface: z.string(), way: z.enum(['best', 'across', 'up']).optional().describe('across: sheets lying; up: standing; best: the app chooses'), first_stud: length.nullable().optional().describe('Middle of the first stud from the left end of the wall; null for one spacing from it') })).optional(),
    }, async a => {
      if (!a.surfaces?.length && a.studs === undefined) return { text: held(readJob((await known(a.job)).text), boarded) };
      const { job, changes } = await change(a.job, was => {
        const on = new Set(boardsOf(was).flatMap(p => p.surfaces.map(x => x.surface.id)));
        if (!was.build || !on.size) throw new ToolError('This job has no backer board yet. Run build_up with walls “studs”, or floor “wood” and a floor_board.');
        let boards = was.build.boards ?? [];
        for (const x of a.surfaces ?? []) {
          if (!on.has(x.surface)) throw new ToolError(`There is no backer board on “${x.surface}”. There is on: ${[...on].join(', ')}.`);
          const { way, first, ...old } = boards.find(b => b.surface === x.surface) ?? { surface: x.surface }, next = { ...old, ...x.way === undefined ? way ? { way } : {} : x.way === 'best' ? {} : { way: x.way }, ...x.first_stud === undefined ? first === undefined ? {} : { first } : x.first_stud === null ? {} : { first: mm(x.first_stud, was.units, 'first_stud') } };
          boards = [...boards.filter(b => b.surface !== x.surface), ...Object.keys(next).length > 1 ? [next] : []];
        }
        const { boards: _, ...build } = was.build;
        return { job: { ...was, build: { ...build, ...a.studs === undefined ? {} : { studs: mm(a.studs, was.units, 'studs') }, ...boards.length ? { boards } : {} } }, more: null };
      });
      return { text: `${told(changes)}\n\n${held(job, boarded)}` };
    }),

    tool('waterproofing', 'Waterproofing, strip by strip', 'How the showers and other wet surfaces of the job are kept dry: strips of a sheet membrane with laps and how they are cut from the roll, or the coats of a liquid one with gallons for each surface and coat; bands over corners, edges, seams and rows of screws; ready corners, pipes, valve and drain; the order to work in, the waiting time and the water test, from the maker’s own sheet. The system itself is chosen with build_up. Without changes it only reads. Say how the strips run on a surface, and everything is laid out and counted again. See it with look, what “waterproofing”.', {
      job: jobId, surfaces: z.array(z.strictObject({ surface: z.string(), way: z.enum(['best', 'up', 'across']).describe('up: strips upright; across: level, the upper over the lower; best: what takes the least off the roll') })).optional(),
    }, async a => {
      if (!a.surfaces?.length) return { text: waterproofed(readJob((await known(a.job)).text)) };
      const { job, changes } = await change(a.job, was => {
        const plan = wetOf(was), faces = plan.sheets.flatMap(s => s.faces.map(f => f.face)); let membrane = was.build?.membrane ?? [];
        if (!was.build || !faces.length) throw new ToolError(`This job has no sheet membrane whose strips could be turned.${plan.coats.length ? ' Its membrane is rolled on.' : ' Run build_up first.'}`);
        for (const x of a.surfaces!) {
          const face = faces.find(f => f.surfaces.some(s => s.id === x.surface)); if (!face) throw new ToolError(`There is no sheet membrane on “${x.surface}”. There is on: ${faces.map(f => f.id).join(', ')}.`);
          membrane = [...membrane.filter(m => !face.surfaces.some(s => s.id === m.surface)), ...x.way === 'best' ? [] : [{ surface: face.id, way: x.way }]];
        }
        const { membrane: _, ...build } = was.build;
        return { job: { ...was, build: { ...build, ...membrane.length ? { membrane } : {} } }, more: null };
      });
      return { text: `${told(changes)}\n\n${waterproofed(job)}` };
    }),

    tool('renovation', 'Renovation: the old out, and sizes checked by tape', 'For a job where something is there already. “start” lists the walls and floors that will be tiled as they probably are now. The drawing is the NEW room, so say in the same call what was “there”: a tub or a shower, how high the old tile went, whether the old floor comes out; what is not said is asked for as TO SETTLE: ask the user, never guess. New fixtures, glass, tray and curb are never listed as old: name old ones under “things”. Say what is really on and behind the walls, what else comes out or is set aside, and it answers with area, weight, bags, dangers to think of (lead paint, asbestos, silica) with their source, how much larger the room gets, and the order of work. price_job with “start” then has the lines for it, and work_plan the days. “tape” puts a size measured by tape into a space that was drawn from a video (scan_space): walls, floor and cuts follow. “to_board”: “new” redraws such a space from the face of the old tile to that of the new board, by what is listed on and behind its walls: do it once that is right, and before the tile is settled. Until all three sizes are taped, lists and sheets say so: ask the user for them before anything is cut or ordered. Without changes it only reads.', {
      job: jobId, start: z.boolean().optional().describe('List what comes out; what is listed already stays'),
      there: z.strictObject({ stood: z.enum(STOOD).optional().describe('What stood where the new shower or tub goes'), tile_up_to: length.optional().describe('How high the old wall tile went, over the floor'), tile_from: length.optional().describe('Where it began, over the floor: the rim of the tub'), floor_out: z.boolean().optional().describe('Whether the old floor of the room comes out; say what it is with “faces”') }).optional().describe('The room as it was, from the user. Goes in before “faces” and “things” of this call'), off: z.boolean().optional().describe('Nothing is taken out on this job'),
      faces: z.array(z.strictObject({ face: z.string().describe('Id of a listed wall or floor, or of a surface of the job'), remove: z.boolean().optional().describe('It stays as it is'), on: z.enum(COVERS).optional().describe('What is seen; panel: acrylic or fiberglass; none: bare or painted'), on_thick: length.optional(), behind: z.enum(BEHINDS).optional().describe('What that is fixed to; mortar: a mortar bed; stays: only the covering comes off'), behind_thick: length.optional(), sqft: z.number().positive().optional().describe('Only when it is not as drawn: area in sq ft') })).optional(),
      things: z.array(z.strictObject({ name: z.string().min(1), count: z.number().int().min(0).max(10000).optional().describe('0 takes it off the list'), put_back: z.boolean().optional().describe('Set aside and put back, instead of going out'), pounds: z.number().min(0).max(20000).nullable().optional().describe('Weight of one, only when known') })).optional().describe('Tub, toilet, vanity, glass and the like; adds them or changes those with the same name'),
      before_1978: z.enum(['yes', 'no', 'unknown']).optional().describe('Ask the user; never guess'), haul: z.enum(['bags', 'dumpster', 'others']).optional(), bag_pounds: z.number().min(3).max(440).optional().describe('What goes into one bag'), new_board: length.optional().describe('Thickness of the new board'),
      tape: z.strictObject({ space: z.string().optional().describe('Id of the scanned space, when there is more than one'), width: length.optional(), depth: length.optional(), height: length.optional() }).optional().describe('Only what the user measured. On the old tile, unless the space was taken to the new board'),
      to_board: z.enum(['new', 'old']).optional().describe('Where the drawing of a scanned space ends: at the new board, or at the old tile again. Done after the rest of this call, so a “tape” given with it counts as measured on the old tile'),
    }, async ({ job: id, ...a }) => {
      const asked = (job: Job) => tearoutAsks(job).map(t => `TO SETTLE: ${t} Ask the user, then give “there”.\n`).join('');
      if (!Object.values(a).some(v => v !== undefined)) { const job = readJob((await known(id)).text); return { text: `${asked(job)}${renovated(job)}` }; }
      const said: string[] = [];
      const { job, changes } = await change(id, was => {
        let job = was; const u = was.units;
        if (a.tape) {
          const scans = job.scans ?? [], scan = a.tape.space ? scans.find(s => s.id === a.tape!.space) : scans.length === 1 ? scans[0] : null;
          if (!scan) throw new ToolError(scans.length ? `Say which space: ${scans.map(s => `${s.id} (${s.name})`).join(', ')}.` : 'No space of this job was drawn from a scan. Give other spaces their sizes with resize_space.');
          for (const k of SIZES) if (a.tape[k] !== undefined) try { job = tape(job, scan.id, k, mm(a.tape[k], u, `tape.${k}`)); } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); }
        }
        if (a.off) return { job: { ...job, tearout: undefined }, more: null };
        if (a.start || a.there || a.faces || a.things || a.before_1978 || a.haul || a.bag_pounds !== undefined || a.new_board !== undefined) {
          let t = job.tearout ?? startTearout(job);
          if (a.there) { const w = a.there, made = withStood(job, t, { what: w.stood, tileTo: w.tile_up_to === undefined ? undefined : mm(w.tile_up_to, u, 'there.tile_up_to'), tileFrom: w.tile_from === undefined ? undefined : mm(w.tile_from, u, 'there.tile_from'), floorOut: w.floor_out }); t = made.tearout; said.push(...made.notes); }
          for (const f of a.faces ?? []) {
            const s = job.surfaces.find(s => s.id === f.face); let old = t.faces.find(x => x.id === f.face) ?? (s && t.faces.find(x => x.surface === s.id));
            if (f.remove) { if (old) t = leaveFace(job, t, old.id); continue; }
            if (!old) { if (!s) throw new ToolError(`There is no wall or floor “${f.face}”. Listed: ${t.faces.map(x => x.id).join(', ') || 'nothing'}. Surfaces: ${job.surfaces.map(x => x.id).join(', ')}.`); old = faceFrom(s, 'drywall'); t = { ...t, faces: [...t.faces, old] }; }
            t = changeFace(t, old.id, { ...f.on ? { cover: f.on } : {}, ...f.on_thick !== undefined ? { coverThick: mm(f.on_thick, u, 'on_thick') } : {}, ...f.behind ? { behind: f.behind } : {}, ...f.behind_thick !== undefined ? { behindThick: mm(f.behind_thick, u, 'behind_thick') } : {}, ...f.sqft !== undefined ? { area: f.sqft * SQFT_MM2 } : {} });
          }
          for (const x of a.things ?? []) {
            const same = t.things.find(y => y.name.toLowerCase() === x.name.toLowerCase()), old = same ?? namedCloser(t, x.name), next = { id: old?.id ?? newId(x.name, t.things.map(y => y.id)), name: same?.name ?? x.name, count: x.count ?? old?.count ?? 1, keep: x.put_back ?? old?.keep ?? false, weight: x.pounds === undefined ? old?.weight ?? null : x.pounds === null ? null : x.pounds * 0.45359237 };
            t = { ...t, things: x.count === 0 ? t.things.filter(y => y !== old) : old ? t.things.map(y => y === old ? next : y) : [...t.things, next] };
          }
          job = { ...job, tearout: { ...t, ...a.before_1978 ? { before1978: a.before_1978 } : {}, ...a.haul ? { haul: a.haul } : {}, ...a.bag_pounds !== undefined ? { bag: a.bag_pounds * 0.45359237 } : {}, ...a.new_board !== undefined ? { board: mm(a.new_board, u, 'new_board') } : {} } };
        }
        if (a.to_board) {
          const plans = boardPlans(job).filter(p => !a.tape?.space || p.scan.id === a.tape.space);
          if (!plans.length) throw new ToolError(job.scans?.length ? 'Nothing is listed that comes out of the walls of a scanned space. Give “start” first, and say what is on and behind the walls.' : 'No space of this job was drawn from a scan, so nothing says where its old tile was. Draw other spaces to the board from the start.');
          for (const p of plans) try { const made = toBoard(job, p.scan.id, a.to_board === 'old'); job = made.job; said.push(...made.notes); } catch (e) { throw new ToolError((e as Error).message); }
        }
        return { job, more: null };
      });
      const fresh = a.start ? job.parts.filter(p => p.fixture && p.count > 0 && /^(valve|shower-door|tub|toilet|basin|sink|tub-spout|shower-head)$/.test(p.fixture.slot)).map(p => p.name) : [];
      return { text: `${told(changes)}\n\n${asked(job)}${[...new Set(said)].map(x => `TO SETTLE: ${x}\n`).join('')}${fresh.length ? `NEW, so not counted as old: ${fresh.join('; ')}. If an old one of these comes out, name it under “things”.\n` : ''}${renovated(job)}` };
    }),

    tool('floor_ready', 'Is the floor ready for tile', 'Checks a dry indoor floor before it is tiled: whether its joists are stiff enough for this tile (L/360, stone L/720) and within the span table of the code, the subfloor or slab, and how flat it is from heights measured down from one level line; and puts self-leveler, primer and lath on the buying list in the amount those heights ask for. Use only what the user measured or knows: leave the rest out, and it is listed as still to look at. It is never an approval. Without floors it only reads. See it with look, what “floor”. Run it before floor_warming and build_up.', {
      job: jobId, floors: z.array(z.strictObject({
        surface: z.string(), off: z.boolean().optional().describe('Forget all of this floor'), base: z.enum(['wood', 'slab']).optional(),
        joists: z.strictObject({ size: z.enum(JOISTS).optional().describe('other: I-joists and trusses'), wood: z.enum(WOODS).optional().describe('df Douglas fir-larch, spf spruce-pine-fir, sp southern pine, hf hem-fir'), spacing: length.optional().describe('Middle to middle'), span: length.optional().describe('Free length between supports; ask, never guess'), doubled: z.boolean().optional().describe('A second one along the whole length of each') }).optional(),
        subfloor: z.enum(['plywood', 'osb', 'boards', 'unknown']).optional(), subfloor_thick: length.optional(), second_layer: length.optional().describe('Plywood on top of it, 0 for none'),
        cracks: z.enum(['none', 'still', 'step', 'unknown']).optional().describe('Of a slab. still: both sides level; step: one side higher'), moisture_tested: z.boolean().optional(),
        floor_weight: z.number().min(0).max(500).optional().describe('Floor and framing without new tile, lb per sq ft; 10 when left out'), live_load: z.number().min(0).max(1000).optional().describe('lb per sq ft; 40 when left out'),
        marks_every: length.optional().describe('How far apart the heights are, both ways from the lower left corner; the last mark is at the wall. Takes the heights out'),
        heights: z.array(z.array(length.nullable())).optional().describe('Down from the level line to the floor, one row for each line of marks, the nearest (lowest on the drawing) row first, each from left to right; null where not measured or no floor. Takes the place of all heights before'),
        low_spot: z.union([z.literal(false), z.strictObject({ deep: length, over: length.describe('Along what length, such as "10 ft"'), sqft: z.number().positive().optional().describe('Area of the spot, when the user knows it: bags are then given as a range') })]).optional().describe('One low spot as the user says it ("3/8 in 10 feet"), without heights. Held against the limit at once and kept as a line in the notes of the job; false takes it out. Heights, once there are three, take its place'),
        leveler: z.strictObject({ off: z.boolean().optional(), product: z.enum(Object.keys(LEVELERS) as [string, ...string[]]).optional(), least: length.optional().describe('Over the highest spot'), lath: z.boolean().optional(), primer: z.string().optional().describe('Its product id') }).optional().describe('Pour self-leveler; {} lets the app choose. Needs at least three heights'),
      })).optional(),
    }, async a => {
      if (!a.floors?.length) return { text: footed(readJob((await known(a.job)).text)) };
      const { job, changes } = await change(a.job, was => {
        let job = was; const u = was.units;
        for (const f of a.floors!) {
          const s = prepable(job).find(s => s.id === f.surface); if (!s) throw new ToolError(`“${f.surface}” is not a dry floor indoors. ${prepable(job).length ? `There is: ${prepable(job).map(s => s.id).join(', ')}.` : 'This job has none.'} Shower floors are sloped, and are not leveled.`);
          if (f.off) { job = withoutPrep(job, s.id); continue; }
          let p = job.prep?.find(x => x.surface === s.id) ?? startPrep(job, s); const j = f.joists, had = p.pour, base = p.base;
          p = { ...p, base: f.base ?? p.base, joists: { ...p.joists, ...j?.size ? { size: j.size } : {}, ...j?.wood ? { wood: j.wood } : {}, ...j?.spacing !== undefined ? { spacing: mm(j.spacing, u, 'joists.spacing') } : {}, ...j?.span !== undefined ? { span: mm(j.span, u, 'joists.span') } : {}, ...j?.doubled !== undefined ? { doubled: j.doubled } : {} },
            deck: f.subfloor ?? p.deck, deckThick: f.subfloor_thick === undefined ? p.deckThick : mm(f.subfloor_thick, u, 'subfloor_thick'), second: f.second_layer === undefined ? p.second : mm(f.second_layer, u, 'second_layer'), cracks: f.cracks ?? p.cracks, moisture: f.moisture_tested === undefined ? p.moisture : f.moisture_tested ? 'tested' : 'not-tested', dead: f.floor_weight ?? p.dead, live: f.live_load ?? p.live };
          if (!(p.joists.spacing > 0) || p.joists.span !== null && !(p.joists.span > 0)) throw new ToolError('Spacing and span of the joists have to be more than nothing.');
          if (f.marks_every !== undefined) { const step = mm(f.marks_every, u, 'marks_every'); if (step < 150) throw new ToolError('Marks closer than 6 in apart say no more about a floor. Use 2 ft or so.'); if (Math.abs(step - p.step) > 0.1) p = { ...p, step, readings: [] }; }
          if (f.heights) {
            const g = gridOf(s, p), rows = g.ys.length, columns = g.xs.length; if (f.heights.length !== rows || f.heights.some(r => r.length !== columns)) throw new ToolError(`With marks every ${formatLength(p.step, u)} this floor has ${rows} rows of ${columns}: up at ${g.ys.map(y => formatCut(y - g.ys[0], u)).join(', ')}; from the left at ${g.xs.map(x => formatCut(x - g.xs[0], u)).join(', ')}. Give ${rows} lists of ${columns}, with null where nothing was measured.`);
            p = { ...p, readings: [] }; f.heights.forEach((r, i) => r.forEach((h, k) => { if (h !== null && g.there[i][k]) p = withReading(p, [g.xs[k], g.ys[i]], mm(h, u, `heights[${i}][${k}]`)); }));
          }
          if (f.low_spot !== undefined) { const w = f.low_spot, spot = w ? { deep: mm(w.deep, u, 'low_spot.deep'), over: mm(w.over, u, 'low_spot.over'), area: w.sqft === undefined ? null : w.sqft * SQFT_MM2 } : null; if (spot && !(spot.deep > 0 && spot.over > 0)) throw new ToolError('A low spot needs a depth and a length of more than nothing.'); job = withLowSpot(job, s, spot); }
          const other = p.base !== base; job = withPrep(job, other ? { ...p, pour: null } : p);
          if (f.leveler?.off) { job = withoutPour(job, s.id); continue; }
          if (f.leveler || other && had) {
            const w = f.leveler ?? {}; if (f.leveler && p.readings.length < 3) throw new ToolError('Self-leveler is counted from heights. Give “heights” first; ask the user for them.');
            try { job = pourOn(job, catalog(), s.id, { ...other && had ? { product: had.product } : {}, ...w.product ? { product: w.product } : {}, ...w.least !== undefined ? { least: mm(w.least, u, 'leveler.least') } : {}, ...w.lath !== undefined ? { lath: w.lath } : {}, ...w.primer ? { primer: w.primer } : {} }); } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); }
          }
        }
        return { job, more: null };
      });
      return { text: `${told(changes)}\n\n${footed(job)}` };
    }),

    tool('floor_warming', 'Floor warming', 'Warms a dry indoor floor: one heating cable (Schluter DITRA-HEAT or LATICRETE STRATA_HEAT) drawn round everything that stands there, the longest real cable that fits because it cannot be cut, thermostat, power module when needed, and the mat that holds it; with watts, amps, sensor, tests and the order of work. Cabinets, tub and toilet that stand in the drawing are gone round by themselves; add the others with “keep”. Without floors it only reads. Run build_up afterwards so that mat and mortar are counted. See it with look, what “warming”.', {
      job: jobId, floors: z.array(z.strictObject({
        surface: z.string(), off: z.boolean().optional().describe('Take the warming out again'), system: z.enum(['schluter', 'laticrete']).optional().describe('That of the build-up when left out'), volts: z.union([z.literal(120), z.literal(240)]).optional().describe('What the electrician brings; 120 as long as one thermostat carries it when left out'),
        thermostat_at: z.tuple([length, length]).optional().describe('Near which point of the floor it hangs, [from the left, up]; it goes on the wall nearest to that'), thermostat: z.string().optional().describe('Item number, such as "DHE RT 102/BW" or "0804-0403-TW"'),
        cables: z.array(z.string()).max(2).optional().describe('Item numbers of cables to use, such as one that is there already; empty to let the app choose'), way: z.enum(['best', 'across', 'up']).optional(),
        keep: z.array(z.strictObject({ name: z.string().min(1), kind: z.enum(['cabinet', 'toilet', 'drain', 'heat']).describe('cabinet: also tubs and islands; toilet: its drain is taken to be the middle of the box; drain: also floor registers; heat: fireplace or heater'), at: z.tuple([length, length]).describe('Lower left corner on the floor, [from the left, up]'), size: z.tuple([length, length]) })).optional().describe('What else stands there. Takes the place of what was given before'),
      })).optional(),
    }, async a => {
      if (!a.floors?.length) return { text: warmed(readJob((await known(a.job)).text)) };
      const { job, changes } = await change(a.job, was => {
        let job = was;
        for (const f of a.floors!) {
          const s = warmable(job).find(s => s.id === f.surface); if (!s) throw new ToolError(`“${f.surface}” is not a dry floor indoors. ${warmable(job).length ? `There is: ${warmable(job).map(s => s.id).join(', ')}.` : 'This job has none.'} Shower floors are not offered.`);
          if (f.off) { job = coldFloor(job, s.id); continue; }
          const whose = f.system ?? job.heat?.find(h => h.surface === s.id)?.system ?? (job.build?.system === 'laticrete' ? 'laticrete' : 'schluter'), boxes = thermostatsOf(catalog(), whose);
          if (f.thermostat !== undefined && !boxes.some(t => t.i.sku === f.thermostat)) throw new ToolError(`There is no thermostat “${f.thermostat}” for this system. There is: ${boxes.map(t => `${t.i.sku} (${t.i.name})`).join('; ')}.`);
          const b = bounds([s.outline]), at = ([x, y]: (string | number)[], what: string): [number, number] => [b.x0 + mm(x, was.units, `${what}[0]`), b.y0 + mm(y, was.units, `${what}[1]`)], wall = f.thermostat_at && wallAt(s, at(f.thermostat_at, 'thermostat_at')), ids: string[] = [];
          const keep = f.keep?.map(k => { const id = newId(k.name, ids), size: [number, number] = [mm(k.size[0], was.units, 'size[0]'), mm(k.size[1], was.units, 'size[1]')]; ids.push(id); if (!(size[0] > 0 && size[1] > 0)) throw new ToolError(`“${k.name}” needs a size.`); return { id, name: k.name, kind: k.kind, at: at(k.at, 'at'), size }; });
          try { job = warmFloor(job, catalog(), s.id, { ...f.system ? { system: f.system } : {}, ...f.volts ? { volts: f.volts } : {}, ...f.way ? { way: f.way } : {}, ...f.cables ? { cables: f.cables } : {}, ...f.thermostat ? { thermostat: f.thermostat } : {}, ...wall ? { wall: { side: wall.side, along: wall.along } } : {}, ...keep ? { keep } : {} }); } catch (e) { throw new ToolError((e as Error).message); }
        }
        return { job, more: null };
      });
      return { text: `${told(changes)}\n\n${warmed(job)}` };
    }),

    tool('stairs', 'Steps: nosing, whole tile and even heights', 'For steps in the job (add_space with kind steps). Puts a real stair nosing on the front of every tread in the height that fits the tile, starts the tile whole at the nosing so that cuts lie at the back, lets joints run on from step to step, and works out how high each step is once the tile is on: the first gets higher and the last lower by the whole thickness of the tile. Says when steps differ by more than the building code allows and what evens them out. Lay tile on treads and risers first. Without choices it only reads.', {
      job: jobId, nosing: z.string().optional().describe(`Id of the nosing, or “usual”: a grip nosing outdoors, a plain square one indoors. One of: ${nosings(catalog()).map(p => p.id).join(', ')}`), finish: z.string().optional().describe('Its finish or color, in words: "matte black"'),
      whole_tile: z.boolean().optional().describe('Start the tile whole at the front of the treads and the top of the risers; done with “nosing” when left out'),
      foot: length.optional().describe('How much higher the finished floor at the foot becomes with this work, such as new tile on the walk; 0 for none. A floor of the job at the foot counts by itself'), top: length.optional().describe('How much higher the finished floor on top stands than the last riser was drawn, when that floor is not in the job'), under: length.optional().describe('A mat or board under the tile of the treads'),
      use: z.enum(['home', 'public']).optional().describe('Whose limits count; home when left out'),
    }, async a => {
      const need = (job: Job) => { const f = flightsOf(job); if (!f.length) throw new ToolError('There are no steps in this job. Add them with add_space, kind “steps”.'); return f; };
      const out = (job: Job) => need(job).flatMap(f => { const r = risesOf(job, f), name = f.steps[0].riser.name; return [`${name}: ${flightLine(job, f)}.`, ...f.steps.map((s, i) => `- step ${i + 1}: rises ${formatLength(r.now[i], job.units)} (${formatLength(r.bare[i], job.units)} before tile)${s.tread ? `, ${s.tread.surface.id}` : ', to the floor on top'}`), ...flightProblems(job, f).map(p => `PROBLEM: ${p}`), ...evenOut(job, f)]; });
      const nose = (job: Job) => { const n = nosingOf(job, catalog()); return n ? [`Nosing: ${n.product.name}${n.item ? `, ${n.item.name}` : ''}${n.missing ? `; ${n.missing} treads have none` : ''}.`] : ['Nosing: none yet. Give “nosing”, such as “usual”.']; };
      if ([a.nosing, a.finish, a.whole_tile, a.foot, a.top, a.under, a.use].every(v => v === undefined)) { const job = readJob((await known(a.job)).text); return { text: [...out(job), ...nose(job), STAIR_SOURCE].join('\n') }; }
      const { job, more, changes } = await change(a.job, was => {
        need(was);
        const say = startStairs(was), size = (v: string | number | undefined, now: number, what: string) => v === undefined ? now : mm(v, was.units, what), next = { use: a.use ?? say.use, foot: size(a.foot, say.foot, 'foot'), top: size(a.top, say.top, 'top'), under: size(a.under, say.under, 'under') };
        let job: Job = JSON.stringify(next) === JSON.stringify(say) ? was : { ...was, stairs: next };
        const said: string[] = [], open: string[] = [], take = (d: Dressed) => { job = d.job; said.push(...d.said); open.push(...d.open); };
        if (a.nosing !== undefined || a.finish !== undefined) { const d = putNosing(job, catalog(), { product: a.nosing === undefined ? nosingOf(job, catalog())?.product.id : a.nosing === 'usual' ? undefined : a.nosing, finish: a.finish }); if (d.job === job) throw new ToolError(d.open.join(' ')); take(d); }
        if (a.whole_tile ?? a.nosing !== undefined) take(wholeAtNosing(job));
        return { job, more: { said, open } };
      });
      return { text: [told(changes), '', ...more.said, ...more.open.map(o => `CHECK: ${o}`), '', ...out(job), STAIR_SOURCE].join('\n') };
    }),

    tool('movement_joints', 'Movement joints through the tile', 'Puts movement joints into tiled floors, patios and long walls: as many as the job’s limit asks for, over the joints of the slab, at the edges of the rows so that the tile moves apart instead of being cut, and as wide as the sources ask (outdoors 3/8 in up to 8 ft apart, 1/2 in up to 12 ft; indoors 1/4 in). Filled with sealant, or with a real Schluter DILEX profile in the height of the tile, which goes on the buying list. Corners and edges without sealant get it too. Joints then follow when the tile is moved. Lay the tile first, and ask the user where the slab has saw cuts or expansion joints. Without choices it only reads.', {
      job: jobId, put: z.boolean().optional().describe('true puts them in; any other choice here does too'), surfaces: z.array(z.string()).optional().describe('Ids; all that need joints or have some when left out'),
      slab: z.array(z.strictObject({ surface: z.string(), runs: z.enum(['up', 'across']).describe('up: bottom to top on the drawing; across: left to right'), at: length.describe('How far from the left edge of the floor (up) or from its lower edge (across)'), moves: z.boolean().optional().describe('true for an expansion or isolation joint, where the slab moves; a saw cut only shrinks') })).optional().describe('Joints in the slab, all of each floor named; [] with “surfaces” forgets them'),
      saw_cuts: z.enum(['over', 'nearest']).optional().describe('over: the tile joint right over a saw cut (when left out); nearest: at the nearest row, which needs a crack isolation membrane over the whole floor'), start_at_slab: z.boolean().optional().describe('Moves the tile so that a row ends at the joint of the slab, so nothing is cut there'),
      width: length.optional().describe('In place of the width the sources ask for'), swing_f: z.number().min(0).max(250).optional().describe('How many °F warmer the face of the tile gets in summer than in winter; over 100 the joints get wider'),
      fill: z.string().optional().describe(`“sealant”, the id of a sealant in the job, or a profile: ${jointProfiles(catalog()).map(p => p.id).join(', ')}`), finish: z.string().optional().describe('Color or finish of the profile, in words'), remove: z.boolean().optional().describe('Takes the joints out again'),
    }, async a => {
      const out = (job: Job) => { const own = jointed(job), more = overSlab(job).filter(s => !own.includes(s)); return [...own.map(s => `- ${s.name} (${s.id}): ${jointLine(job, s)}.${s.movementJoints.map(j => { const b = bounds([s.outline]); return `\n    ${j.id}: ${j.runs}, middle ${formatSpan(j.at - (j.runs === 'up' ? b.x0 : b.y0), job.units)} from the ${j.runs === 'up' ? 'left' : 'lower'} edge${j.slab ? `, for a joint of the slab at ${formatSpan(j.slab.at - (j.runs === 'up' ? b.x0 : b.y0), job.units)}` : ''}`; }).join('')}`), ...own.length ? [] : ['No surface is long enough to need one.'], ...more.length ? [`Short enough without: ${more.map(s => `${s.name} (${s.id})`).join(', ')}. Joints of the slab still carry through: ask where they are.`] : []].join('\n'); };
      const { job: _, ...choices } = a;
      if (Object.values(choices).every(v => v === undefined)) return { text: `${out(readJob((await known(a.job)).text))}\n\n${MOVEMENT_WORDS} ${MOVEMENT_SOURCE.widths}` };
      const { job, more, changes } = await change(a.job, was => {
        for (const id of [...a.surfaces ?? [], ...(a.slab ?? []).map(x => x.surface)]) if (!was.surfaces.some(s => s.id === id)) throw new ToolError(`There is no surface “${id}”. ${listed(was.surfaces)}`);
        if (a.remove) return { job: { ...was, surfaces: was.surfaces.map(s => !a.surfaces || a.surfaces.includes(s.id) ? { ...s, movementJoints: [] } : s) }, more: { said: [], open: [] } };
        const slab: Record<string, SlabJoint[]> = {};
        if (a.slab) for (const id of [...a.surfaces ?? [], ...a.slab.map(x => x.surface)]) slab[id] = a.slab.filter(x => x.surface === id).map(x => { const b = bounds([was.surfaces.find(s => s.id === id)!.outline]); return { runs: x.runs, at: mm(x.at, was.units, 'slab.at') + (x.runs === 'up' ? b.x0 : b.y0), moves: x.moves ?? false }; });
        const own = a.fill && was.materials.find(m => m.id === a.fill && m.type === 'sealant')?.id, sealant = own || (a.fill === 'sealant' ? was.surfaces.flatMap(s => s.edges).find(e => e.sealant)?.sealant ?? was.materials.find(m => m.type === 'sealant')?.id : undefined);
        if (a.fill === 'sealant' && !sealant) throw new ToolError('There is no sealant in the job yet. Run build_up first, which chooses one in the color of the grout.');
        const width = a.width === undefined ? undefined : mm(a.width, was.units, 'width'); if (width !== undefined && !(width >= 1 && width <= 50)) throw new ToolError('width: must be between 1 mm and 2 in.');
        try { const d = putJoints(was, catalog(), a.surfaces ?? null, { slab, saw: a.saw_cuts, start: a.start_at_slab, width, swing: a.swing_f, edges: true, ...sealant ? { sealant } : a.fill && a.fill !== 'sealant' ? { profile: { product: a.fill, finish: a.finish } } : {} }); return { job: d.job, more: { said: d.said, open: d.open } }; } catch (e) { throw new ToolError((e as Error).message); }
      });
      return { text: [told(changes), '', ...more.said, ...more.open.map(o => `CHECK: ${o}`), '', out(job), '', `${MOVEMENT_WORDS} ${MOVEMENT_SOURCE.widths}`].join('\n') };
    }),

    tool('spacers_and_clips', 'Spacers and leveling clips', 'Puts tile spacers, leveling clips and their wedges on the buying list as real products, counted from the tiles as drawn: clips by the maker’s own table for the size of the tile, the right clip for joint and thickness, spacers where the corners of tiles meet. The numbers then follow every change of the drawing. Without choices it only reads. Lay the tile first.', {
      job: jobId, leveling: z.enum(['none', 'lash', 'rls', 'nothing']).optional().describe('lash: QEP LASH; rls: Raimondi R.L.S.; none: spacers only; nothing: take spacers and clips off the list'), from: length.optional().describe('Clips for tile whose longest side is at least this, such as "15 in"; what the job calls long tile when left out'),
    }, async a => {
      if (a.leveling === undefined && a.from === undefined) return { text: spacedOut(readJob((await known(a.job)).text)) };
      const { job, changes } = await change(a.job, was => {
        if (a.leveling === 'nothing') return { job: withoutSpacing(was), more: null };
        const start = startSpacing(was), from = a.from === undefined ? start.from : mm(a.from, was.units, 'from');
        if (!spacingLines(was).length) throw new ToolError('There is no tile to count yet. Lay some with lay_tile first.');
        return { job: putSpacing(was, catalog(), { system: a.leveling ?? start.system, from }), more: null };
      });
      const why = a.leveling !== 'nothing' && !spacingOf(job) ? whyNone(job, catalog(), { ...startSpacing(job), ...a.leveling ? { system: a.leveling } : {} }) : [];
      return { text: `${why.length && !changes.length ? '' : `${told(changes)}\n\n`}${spacedOut(job, why)}` };
    }),

    tool('choose_fixtures', 'Choose fixtures and glass', 'Picks the plumbing fixtures and glass the space calls for as real products in one finish: valve trim with the valve that fits behind it, shower head, arm, spout, glass door that fits the opening over the curb, and tub, toilet, basin, faucet or sink where they stand in the room. Puts them on the buying list with item numbers, draws them, and cuts the holes for the shower at the size the maker’s sheet gives. Answers with the reason and alternates for each, the schedule of heights, holes and depths, and what does not fit. Run it again with other choices to replace what it put in; “preview” changes nothing. Lay the tile and move it where it starts first: its thickness counts, and new fittings go up to 3 in from their usual height to where their holes suit the tile. A toilet or basin named in “add” is drawn at a free wall as a start; ask where its drain is. Move a fitting afterwards with edit_job (at things/<id>), then run this again to move its hole along. A grab bar is drawn at a start of our own: ask where the user wants to hold on. It needs solid wood in the wall before the board goes on, which check_job asks for until “blocking_in”.', {
      job: jobId, finish: z.enum(Object.keys(FAMILIES) as [Family, ...Family[]]).optional().describe('The metal; what the job has when left out, or chrome'), maker: z.string().optional().describe('Whose, where there is a choice'), like: z.string().optional().describe('Words for the style, looked for in what the catalog says: "traditional", "round", "rain"'), add: z.array(z.enum(SLOT_IDS as [SlotId, ...SlotId[]])).optional().describe('Places besides those the space calls for'), leave_out: z.array(z.enum(SLOT_IDS as [SlotId, ...SlotId[]])).optional().describe('Places to leave off the list. A glass door this tool drew leaves the drawing too; the rest stays drawn'),
      swap: z.array(z.strictObject({ place: z.enum(SLOT_IDS as [SlotId, ...SlotId[]]), product: z.string().describe('Id, from the answer or find_products'), item: z.string().optional().describe('Item number, or words that fit only one of its items; the one in the job’s metal when left out') })).optional(), wall: z.string().optional().describe('Id of the wet wall for the valve; the narrowest one without a niche when left out'), holes: z.boolean().optional().describe('false leaves the tile uncut'), blocking_in: z.boolean().optional().describe('Only when the user says that the solid wood behind the grab bar is in the wall: writes it down under Site with today’s date'), tile_to_tub: z.boolean().optional().describe('Runs the wall tile down to the rim of the tub that is chosen, or up to it; rows, niche and pipes stay where they are'), preview: z.boolean().optional(), full: z.boolean().optional().describe('Every reason, alternative and maker’s note in the answer'),
    }, async a => {
      const make = (was: Job) => {
        const start = startWish(was), swaps = (a.swap ?? []).map(x => {
          const p = catalog().products.find(p => p.id === x.product) ?? chosen(x.product).p;
          if (!(SLOTS[x.place].kinds as readonly string[]).includes(p.kind)) throw new ToolError(`${p.id} is no ${SLOTS[x.place].does.toLowerCase()}. Look for one with find_products, shelf “fixtures”.`);
          return { slot: x.place, product: p.id, item: x.item ? keyOf(chosen(p.id, x.item).i) : '' };
        }), anew = a.finish !== undefined && a.finish !== start.finish || a.maker !== undefined || a.like !== undefined;
        const wish: Wish = { finish: a.finish ?? start.finish, maker: a.maker ?? '', like: a.like ?? '', add: [...new Set([...start.add, ...a.add ?? [], ...swaps.map(x => x.slot)])], without: a.leave_out ?? start.without.filter(x => !a.add?.includes(x)), picks: [...anew ? [] : start.picks.filter(x => !swaps.some(s => s.slot === x.slot)), ...swaps], wall: a.wall ?? '', holes: a.holes ?? true }, made = chooseFixtures(was, catalog(), wish, standAtWall), off = offFinish(made, wish.finish), whole = off.length ? wholeSets(was, catalog(), wish) : null, plan = { ...made, first: whole ? [`NOT ALL IN ${wish.finish}: ${off.map(l => `${l.does} comes in ${l.finish} (${l.product!.maker} ${l.product!.name})`).join('; ')}. The catalog has none in ${FAMILIES[wish.finish].toLowerCase()}. ${whole.sets.length ? `Complete in one finish: ${whole.sets.map(s => `${s.family} (${s.lead})`).join(', ')}.` : 'No finish is complete here.'}${whole.noHand ? ` Without the hand shower all is ${wish.finish}: “leave_out”: ["hand-shower"].` : ''} Tell the user.\n`] : [] };
        if (a.blocking_in) { const noted = noteBlocking(plan.job, dayOf(new Date())); if (!noted) throw new ToolError('No grab bar hangs on a wall of this job, so there is no blocking to write down.'); plan.job = noted; }
        if (!plan.lines.length) throw new ToolError(`Nothing in this job calls for fixtures yet. Add a shower or tub surround, put a sink or toilet in the room, or name places in “add”: ${SLOT_IDS.join(', ')}.`);
        // A tub that is on the list and not drawn has its height from its sheet.
        const tub = plan.lines.find(l => l.slot === 'tub' && !l.skipped)?.product?.fit?.body[2], high = tub ? lengthMm(tub) : null, over = overRim(plan.job, high);
        if (!over) return a.tile_to_tub ? { ...plan, notes: [...plan.notes, high || plan.job.things.some(t => t.kind === 'tub') ? 'tile_to_tub changed nothing: the tile starts at the rim of the tub already, within the inch or so that its lip reaches up behind the tile.' : 'tile_to_tub changed nothing: no tub with a known height is chosen or drawn.'] } : plan;
        const len = (n: number) => formatLength(n, was.units);
        return a.tile_to_tub ? { ...plan, job: toRim(plan.job, high), lines: plan.lines.map(l => l.rim ? { ...l, check: l.check.replace(l.rim, '').trim() } : l), notes: [...plan.notes, `The tile now starts at the rim of the tub, ${len(over.rim)} above the floor, not ${len(over.foot)}. Heights on these walls (“up”, niches, read_job) count from this new foot. Look at the lowest cuts: move_tile with “largest” starts the rows anew.${was.composed?.length ? ' Then compose with “again”: true, which also paints the new rows; its y counts from the new foot.' : ''} The build-up counts the walls as they were: run build_up again without choices.`] } : { ...plan, notes: [...plan.notes, `To run the tile ${over.rim < over.foot ? 'down' : 'up'} to the rim of this tub: choose_fixtures with “tile_to_tub”: true.`] };
      };
      const plan = a.preview ? make(readJob((await known(a.job)).text)) : (await change(a.job, was => { const plan = make(was); return { job: plan.job, more: plan }; })).more;
      const panes = a.leave_out?.includes('shower-door') ? stillGlass(plan.job) : []; const reach = reachWords(plan.job, true), far = reach.filter(t => t.startsWith('OUT OF REACH')); return { text: [...plan.first, ...far, `${a.preview ? 'Only a preview: nothing is changed yet.\n' : ''}${held(plan.job, () => fitted(plan, a.full))}`, ...panes, ...figureWords(plan.job), ...reach.filter(t => !far.includes(t)), ...grateToo(plan.job, a.finish), ...notCounted(plan.job)].join('\n') };
    }),

    tool('shower_glass', 'Shower and tub glass made to measure', 'The sheet a glass shop quotes from, for glass that is not bought ready: every opening of the shower, and the front rim of a tub between tiled walls (fixed screen, swinging or sliding door), with its width at the bottom, middle and top, height, curb or floor out of level, walls out of plumb, bench to go round, door, hinges, and where solid wood has to be in the wall. Each size says whether it was taped on site, worked out, or only drawn. Without “openings” it only reads and lists their ids. Ask the user for the height and the side of the hinges: neither is ever guessed. All is seen from OUTSIDE the shower or tub. Over a tub also ask for the width of its front rim and what a level says of it. Use it where no ready door fits: without a curb, glass round a corner, odd widths, steam. For a ready door use choose_fixtures. A pane, door or slider whose width, height and place (from_left, or the side of the hinges) are given is drawn in 3D and pictures as clear glass and named on what the client approves; the answer says when it is not.', {
      job: jobId, openings: z.array(z.strictObject({ opening: z.string().optional().describe('Its id, from the answer; not needed when there is only one'), stands: z.enum(['door', 'slider', 'fixed', 'none']).optional().describe('door: on hinges; slider; fixed: one pane; none: no glass here'), height: length.optional(),
        width_bottom: length.optional().describe('Taped between the finished walls; leave out what was not measured'), width_middle: length.optional(), width_top: length.optional(), lean_left: length.optional().describe('How far the top of the left wall leans over the opening, on the length of the level; with a minus when it leans away'), lean_right: length.optional(), level: length.optional().describe('Length of that level, 72 in when left out'),
        hinges: z.enum(['left', 'right']).optional(), pane_width: length.optional().describe('Of the door, or of a fixed pane that leaves the rest open'), from_left: length.optional().describe('Where that door or pane starts; at the wall of the hinges when left out'), top: z.enum(['open', 'transom', 'closed']).optional().describe('transom: a flap over the door, for steam; closed: up to the ceiling'),
        higher_at_right: length.optional().describe('By a level: how much higher the right end of the curb, floor or rim is; with a minus when the left end is; 0 when level'), falls_in: length.optional().describe('By a level: how much it falls towards the shower or tub, front to back; with a minus when it falls to the room'),
        rim_width: length.optional().describe('Only of a tub: width of its front rim, taped'), shower_head: z.enum(['left', 'right', 'back']).optional().describe('Only of a tub: the end with the shower head; read off the drawing when left out'),
        goes_round: z.string().optional().describe('What else the glass has to be cut round, in words'), metal: z.string().optional().describe('Finish of hinges and clamps; that of the chosen fixtures when left out'), forget: z.boolean().optional().describe('Takes back all that was typed for this opening first') })).optional(),
    }, async a => {
      if (!a.openings?.length) return { text: glassed(readJob((await known(a.job)).text)) };
      const { job, changes } = await change(a.job, was => {
        let job = was;
        for (const x of a.openings!) {
          const all = glassOpenings(job); if (typeof all === 'string') throw new ToolError(all);
          const o = x.opening ? all.find(o => o.id === x.opening) : all.length === 1 ? all[0] : null; if (!o) throw new ToolError(`${x.opening ? `There is no opening “${x.opening}”` : 'Say which opening'}. There are: ${all.map(o => `${o.id} (${o.name})`).join(', ')}.`);
          const size = (v: string | number | undefined, what: string, signed = false) => { if (v === undefined) return undefined; const n = mm(v, job.units, what); if (!signed && n <= 0) throw new ToolError(`${what} must be more than zero.`); return n; }, some = (v: Record<string, number | undefined>) => { const got = Object.entries(v).filter(([, y]) => y !== undefined); return got.length ? Object.fromEntries(got) : undefined; };
          const patch = Object.fromEntries(Object.entries({ use: x.stands, height: size(x.height, 'The height'), widths: some({ bottom: size(x.width_bottom, 'A width'), middle: size(x.width_middle, 'A width'), top: size(x.width_top, 'A width') }), lean: some({ left: size(x.lean_left, 'lean_left', true), right: size(x.lean_right, 'lean_right', true) }), level: size(x.level, 'The level'), hinge: x.hinges, pane: size(x.pane_width, 'The width of the door or pane'), from: x.from_left === undefined ? undefined : Math.max(0, mm(x.from_left, job.units, 'from_left')), top: x.top, rise: size(x.higher_at_right, 'higher_at_right', true), fall: size(x.falls_in, 'falls_in', true), rim: size(x.rim_width, 'The width of the rim'), head: x.shower_head, around: x.goes_round, metal: x.metal }).filter(([, v]) => v !== undefined));
          if (!o.tub && (x.rim_width !== undefined || x.shower_head)) throw new ToolError(`${o.name} is not a tub: rim_width and shower_head are only for glass on the rim of a tub.`);
          if (x.forget) job = { ...job, glass: job.glass?.filter(g => !(g.surface === o.surface.id && g.side === o.side)) };
          job = { ...job, ...withGlass(job, o, patch, all) };
        }
        return { job, more: null };
      });
      return { text: `${told(changes)}\n\n${glassed(job)}` };
    }),

    tool('accessible', accessTitle, accessAbout, { job: jobId, ...accessShape }, async a => {
      let job = readJob((await known(a.job)).text); try { if (accessChanges(a)) ({ job } = await change(a.job, was => ({ job: withAccess(was, a), more: null }))); } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); }
      return { text: accessSaid(job, a) };
    }),

    tool('edit_job', 'Change anything in a job', 'Changes, adds or removes single things. For another width, depth or height of a whole space use resize_space. All changes of one call go in together or not at all, and make one step to undo. Lengths: text with a unit ("1/8 in", "5\' 3\\"", "3 mm"); a bare number is millimetres, as in the job file. Give them as a list: {"changes": [ … ]}. Examples of one change: {"at":"","set":{"client":"Ann","rules":{"wastePercent":12}}}; {"at":"layers/field","set":{"grout":"grout-grey","joint":"1/16 in"}}; {"at":"surfaces/back-wall/openings","add":{"type":"outlet","name":"Outlet","left":"20 in","up":"4 in","width":"2 1/4 in","height":"3 3/4 in"}}; {"at":"surfaces","add":{"name":"Side wall","type":"wall","width":"5 ft","height":"8 ft"}}; {"at":"things","add":{"preset":"shower-head","surface":"shower-left-wall"}} (a shower head takes {"head": "wall"} for a tilted one on a short arm, a window {"glass": "privacy"} or "clear" for frame, sashes and glass; other presets: washer, dryer, mud-bench, patio-table, planter, vanity, base-cabinets and more; a wrong one lists them all. Name a wall to stand it against, a floor to stand it in the middle; a washer, dryer, bench, table or pot is moved in on the finished floor, so the tile under it is counted); {"at":"layers","add":{"type":"border","surface":"floor","material":"marble-1x2","inset":"4 in"}}; {"at":"layers/accent","remove":true}; what the user pays {"at":"materials/<id>","set":{"price":{"amount":2.1,"per":"sqft"}}} (or per piece, pack, m2, ft, m) and {"at":"parts/<id>","set":{"price":14.5}} for one of a part; the light in 3D and pictures {"at":"lighting","set":{"mood":"evening"}} (day, evening, graze or even); the room drawn round the job in 3D and pictures (floor: oak, walnut, concrete or stone): {"at":"","set":{"room":{"paint":"#cfc8bb","floor":"oak","ceiling":"9 ft"}}}; {"at":"","set":{"room":{"house":{"wall":"brick","color":"#9a5b46"}}}} makes the house behind a patio or steps siding, brick, stucco or stone, with or without a color of its own: ask what the client’s house is; {"at":"","set":{"room":{"furnished":true}}; side walls at both ends of a tiled wall, so that it does not stop on bare wall {"at":"","set":{"room":{"snug":true}}}} furnishes it by what kind of room the names of its surfaces or of the job say (bath, laundry, mudroom, kitchen, entry), or a tub or shower in it: a vanity, mirror, toilet and towels in a bathroom, a washer and dryer in a laundry, a bench with hooks in a mudroom, cabinets and a range round a kitchen floor. For the pictures only and in no price. Read an item first to see its fields.', {
      job: jobId, changes: z.array(z.strictObject({ at: z.string().describe('Empty for the job itself, a list (surfaces, layers, materials, parts, things, views, stock, surfaces/<id>/openings) to add to, or one item in it'), set: z.record(z.string(), z.unknown()).optional().describe('For one item: only the fields that change. Of a thing: at {x, y, z} (left end of its back, in the room), size [width, depth, height], turnDeg, color, name'), add: z.record(z.string(), z.unknown()).optional().describe('For a list: the new item. For things: preset (needed), surface (the wall or floor), and size, at, name, color where they are not the usual ones; range, hood, cabinets and counter go beside and over one another on their wall by themselves'), remove: z.boolean().optional().describe('true: takes the item out. Each change has one of set, add, remove') })).min(1),
    }, async a => {
      let trim = { first: [] as string[], said: [] as string[] }, had: string[] = [], bands: string[] = [], cleared: string[] = [], loose: string[] = [], lightWas = '', shifted: string[] = [];
      const { job, more, changes } = await change(a.job, was => { had = was.things.map(t => t.id); bands = was.layers.flatMap(l => l.type === 'field' ? [bandKey(l)] : []); lightWas = JSON.stringify(was.lighting); const fitted = trimFollows(was, applyChanges(was, a.changes)), { job } = fitted; trim = fitted; cleared = recipesLeft({ surfaces: job.surfaces, composed: was.composed })?.gone ?? []; loose = leftBehind(was, job); shifted = xMoved(was, withRecipesLeft(job)); return { job, more: was.things.map(t => JSON.stringify(t)) }; }), len = (n: number) => formatLength(n, job.units);
      const off = besideFloors(job, job.things.filter(t => !more.includes(JSON.stringify(t))).map(t => t.id));
      const came = job.things.filter(t => !had.includes(t.id));
      return { text: [...trim.first, told(changes), ...trim.said, ...onOneSpot(job).map(x => `PROBLEM: ${x.text} “at” is the left end of its back, seen from the front.`), ...new Set(job.layers.flatMap(l => l.type === 'field' && l.region && !bands.includes(bandKey(l)) ? bandWords(job, l.id) : [])), ...lightWas !== JSON.stringify(job.lighting) && (job.choices?.length ?? 0) > 1 ? ['The light belongs to the room: it is now this way in every design of this job, not only in the open one. To see one design in another light, give look a “light” of its own.'] : [], ...loose, ...cleared.length ? [`${cleared.join(', ')} belonged to a composition, which now goes over what is left of it${job.composed?.length ? ` (${job.composed.map(r => r.surfaces.join(', ')).join('; ')})` : ': nothing'}.${job.composed?.length ? ` ${shifted.join(' ')} Look at it.` : ''}`] : [], ...job.things.filter(t => t.kind === 'hood' && !more.includes(JSON.stringify(t))).flatMap(t => bareUnder(job, t) ?? []), ...came.length ? [`To move or change what came in: ${came.map(t => `${t.name} is “things/${t.id}”`).join('; ')}.`] : [], ...off.map(({ thing: t, floor, box: b }) => `LOOK: ${t.name} does not stand on a floor. “at” counts in the room, not on the drawing of a floor: x to the right, y away. ${floor.name} reaches from x ${len(b.x0)} to ${len(b.x1)} and from y ${len(b.y0)} (front) to ${len(b.y1)} (back). “at” is the left end of the back of the thing, seen from in front.`), ...barProblems(job).filter(x => / hangs over /.test(x.text)).map(x => `PROBLEM: ${x.text}`)].join('\n') };
    }),

    tool('check_job', 'Check a job', 'Looks for problems on every surface: narrow cuts, rows that do not meet, slope, missing movement joints and sealant, tile not suited to wet areas, floors or outdoors, and what the buying list lacks. Run it after a change and put right what it calls a problem.', { job: jobId }, async a => { const job = readJob((await known(a.job)).text); const off = driftedFrom(job); return { text: [checked(job), ...reachWords(job), ...off?.surfaces.length ? [off.why ? `A composition cannot be worked out any more. ${off.why}` : `The composed tile of ${off.surfaces.join(', ')} is not as its recipe lays it: tile, wall or single tiles were changed since. compose with again: true works it out anew; tiles changed by hand on purpose would go back too.`] : [], ...mends(job).map(m => `Drawn better now than when this job was made: ${m.why} Put right with set_behind_and_edges, put_right: ["${m.kind}"], after asking the user when the job is priced or approved already.`), ...notCounted(job)].join('\n') }; }, true),

    tool('buying_list', 'Buying list', 'What to buy for the whole job, with waste, in packs and cost as far as the pack contents and prices are entered.', { job: jobId }, async a => { const job = readJob((await known(a.job)).text); return { text: [buying(job), ...notCounted(job)].join('\n') }; }, true),

    tool('saw_list', 'Saw list', 'Every cut of the field tile by size, for the whole job: to length and to width with the fence set once for all pieces of a line, cuts at an angle, then notches, holes and shapes. Each piece has the number it has on the drawings (2-7 is cut 7 on surface 2). Sizes are what is kept. Use it to answer what has to be cut and how often, or to find a start with fewer different cuts. The user ticks the lines off under Cutting in the app; it is on paper in the installer’s package. Tile on sheets, inlay, mosaic and large panels are not in it; for panels use the tool panels.', { job: jobId, tile: z.string().optional().describe('Only this tile, by its id in the job') }, async a => {
      const job = readJob((await known(a.job)).text), all = benchOf(job), own = a.tile ? all.filter(t => t.material.id === a.tile) : all, slabs = panelPlans(job).filter(p => !a.tile || p.material.id === a.tile).map(p => `${p.material.name} comes in large panels, cut one by one: ask the tool panels for its pieces and sizes; the drawings are in the installer’s package under Large panels.`); if (a.tile && !own.length && !slabs.length) throw new ToolError(`No cuts of “${a.tile}”.${all.length ? ` There are cuts of: ${all.map(t => t.material.id).join(', ')}.` : ''}`);
      return { text: own.length || slabs.length ? [...slabs, ...own.length ? [`${plural(benchCount(own), 'cut piece')} in ${plural(own.reduce((n, t) => n + t.lines.length, 0), 'line')}. Measure on site before cutting; leave the cuts along the last wall and round niches, drains and curbs until the tile beside them is set.`, ...own.map(t => `\n${t.material.name} (${t.material.id}), ${t.size}:\n${t.lines.map(l => `- ${benchWords(l)}`).join('\n')}`)] : []].join('\n') : 'No field tile of this job is cut, apart from tile on sheets, inlay and mosaic, which this list leaves out.' }; }, true),

    tool('tile_map', 'Which color goes where, tile by tile', 'For a wall whose tiles differ from one to the next: composed (compose), changed by hand, turned or mixed by chance. Gives what the setter works from: a letter for each color with how many, and every row in words, counted from the line he starts on, such as “Row 7 (17): 3A 1B | 2A”; with turned tiles an arrow after the letter says where the top of the tile points. For mosaic on sheets of one color it says how many sheets stay whole and how many chips are changed by hand. The picture is the page as the setter gets it; it is in the installer’s package (save_package) by itself, in English and Spanish. Use it to answer which tile goes at a place, or to check that a composed wall can be built. Without “surface” it lists the maps.', { job: jobId, surface: z.string().optional().describe('The wall or floor'), rows: z.tuple([z.number().int(), z.number().int()]).optional().describe('Only the rows from one to another, such as [1, 10] or [-3, -1]; all when left out'), page: z.number().int().min(1).default(1).describe('Page of the picture: a large map has several'), picture: z.boolean().default(true) }, async a => {
      const job = readJob((await known(a.job)).text), { maps, letters } = tileMaps(job, laidOut(job)); if (!maps.length) return { text: 'No surface of this job needs a tile map: its tiles are all alike or follow a rule. compose gives every tile its own color.' };
      const own = a.surface ? maps.filter(m => m.surface.id === a.surface) : []; if (a.surface && !own.length) throw new ToolError(`There is no tile map for “${a.surface}”. There is one for: ${maps.map(m => m.surface.id).join(', ')}.`);
      const key = letters.map(l => `${l.letter} = ${l.material.name} (${l.material.id}): ${l.count}`); if (!own.length) return { text: ['Letters, the same on every map:', ...key, '', 'Maps:', ...maps.map(m => `- ${m.surface.name} (${m.surface.id}), ${m.layer.name}: ${m.rows.reduce((n, r) => n + r.spots.length, 0)} tiles in ${plural(m.rows.length, m.upright ? 'column' : 'row')}${m.hand?.some(h => h.chips) ? `; mosaic on sheets, ${m.hand.reduce((n, h) => n + h.chips, 0)} chips set by hand` : ''}`), 'Name one with “surface” to read it.'].join('\n') };
      const text = own.flatMap(m => {
        const what = m.upright ? 'Column' : 'Row', rows = inOrder(m.rows).filter(r => !a.rows || r.row >= Math.min(...a.rows) && r.row <= Math.max(...a.rows)), lines = rows.map(r => `${what} ${rowName(r.row)} (${r.spots.length}): ${rowText(r)}`); let long = 0; const fit = lines.findIndex(l => (long += l.length) > 14000), shown = fit < 0 ? lines : lines.slice(0, fit);
        return [`${m.surface.name}, ${m.layer.name}:`, ...howCounted(m), ...m.turned ? ['An arrow is where the top of the tile points on the wall, the nearest of eight; the page shows which side is the top.'] : [], ...m.hand?.some(h => h.chips) ? handWords(m.hand) : [], ...m.onLine ? ['| is where the red line crosses.'] : [], '… is an opening or other tile.', '', ...shown, ...rowHeights(m, shown === lines ? rows : rows.slice(0, shown.length)), ...shown.length < lines.length ? [`${lines.length - shown.length} more: ask for them with “rows”, from ${rowName(rows[shown.length].row)} on.`] : []];
      }), more: string[] = [];
      let jpeg: Buffer | undefined;
      if (a.picture) {
        const { Press } = await import('./press.ts'), press = new Press();
        try {
          const pdf = await press.print(onePage(job.name, own.map(m => mapHtml(m, letters)).join(''))), first = await readPlan('map.pdf', pdf, 1), at = Math.min(a.page, first.sheet.pages), { png } = at > 1 ? await readPlan('map.pdf', pdf, at) : first, { createCanvas, loadImage } = await import('@napi-rs/canvas');
          const whole = await loadImage(png), by = Math.min(1, 1600 / Math.max(whole.width, whole.height)), canvas = createCanvas(Math.round(whole.width * by), Math.round(whole.height * by)); canvas.getContext('2d').drawImage(whole, 0, 0, canvas.width, canvas.height); jpeg = await canvas.encode('jpeg', 88); more.push(`The picture is page ${at} of ${first.sheet.pages}.`);
        } finally { await press.close(); }
      }
      return { ...jpeg ? { jpeg } : {}, text: [...key, '', ...text, ...more].join('\n') }; }, true),

    tool('supplier_orders', 'Orders to suppliers, and what came', 'Splits the buying list into orders to suppliers and keeps track of them: what is ordered from whom, what came and in which shade lot, what is on no order yet, and what no longer agrees because the drawing changed after the order. It writes a sheet with item numbers and amounts, without prices; nothing is sent or bought: the user sends it and says so in the app. Also what went back to a supplier (left over, wrong or broken), what could go back by the leftovers written down in job_result, and the credit for it: a credit that came lowers what the job cost, an awaited one does not. Never guess a restocking fee, a last day for returns or an amount: write down what the user says the supplier told them. Write an order or a return only when the user asks. Without anything to write it only reads.', {
      job: jobId, write: z.strictObject({ to: z.string().min(1).describe('Supplier, in the user’s words'), what: z.array(z.string()).min(1).describe(`Keys from this tool’s answer, or a whole group: ${Object.entries(SUPPLY_SHELVES).map(([k, w]) => `${k} (${w.toLowerCase()})`).join(', ')}. Only what is not ordered yet goes on it`), needed_by: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional(), deliver_to: z.string().optional().describe('Only as the user says; the same as on the last order when left out'), note: z.string().optional() }).optional(),
      came: z.strictObject({ order: z.number().int().min(1), lines: z.array(z.strictObject({ what: z.string().describe('Key of the line'), count: z.number().positive(), lot: z.string().optional().describe('Shade, size or batch as printed on the boxes'), broken: z.number().int().positive().optional().describe('Single tiles found broken in these boxes (count still says all boxes that came); of goods not sold by the box, how many of them'), note: z.string().optional() })).min(1), broken_get: z.enum(['credit', 'replacements']).optional().describe('What the user wants for the broken ones; ask when they did not say') }).optional().describe('What the user says was delivered'),
      take_back: z.number().int().min(1).optional().describe('Number of an order of which nothing came: removes it'),
      return: z.strictObject({ order: z.number().int().min(1), lines: z.array(z.strictObject({ what: z.string().describe('Key of the line'), count: z.number().int().positive().describe('Full boxes or packs, as ordered, never more than came; or single pieces with “pieces”'), pieces: z.boolean().optional().describe('count is single tiles found broken or wrong in a box, not boxes') })).min(1), why: z.enum(['over', 'wrong', 'broken']).describe('over: left over'), on: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional().describe('Today when left out'), note: z.string().optional().describe('What the supplier says of fees or last days, in the user’s words'),
        replaced: z.boolean().optional().describe('They send new goods instead of a credit; only for wrong or broken'), credit_expected: z.number().min(0).max(1e7).optional().describe('What the supplier said the credit will be, after any fee, with tax; not counted until it came. For broken or wrong goods it may be left out: the entered price is taken, before tax, for single pieces that of a box divided by its pieces'), credit_came: z.number().min(0).max(1e7).optional().describe('Only when the credit is really here already, with tax') }).optional().describe('What the user took back to the supplier. save_package writes a return sheet for the counter'),
      credit: z.strictObject({ order: z.number().int().min(1), return: z.number().int().min(1), amount: z.number().min(0).max(1e7).nullable().describe('What really came, with tax; null when it did not come after all'), on: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional() }).optional().describe('The credit for a return that is written down came'),
      new_pieces: z.strictObject({ order: z.number().int().min(1), return: z.number().int().min(1), here: z.boolean().optional().describe('false: they are not here after all'), on: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional() }).optional().describe('The new tiles in place of broken ones are here. New whole boxes go into “came” instead'),
      remove_return: z.strictObject({ order: z.number().int().min(1), return: z.number().int().min(1) }).optional().describe('A return that was written down by mistake'),
    }, async a => {
      const day = dayOf(new Date()), asked = [a.write, a.came, a.take_back, a.return, a.credit, a.new_pieces, a.remove_return].filter(x => x !== undefined).length; if (asked > 1) throw new ToolError('Give only one of “write”, “came”, “take_back”, “return”, “credit”, “new_pieces” and “remove_return”.');
      if (a.came?.lines.some(l => l.broken) && !a.came.broken_get) throw new ToolError('Say with “broken_get” whether the user wants a credit or replacements for the broken ones.');
      let why = ''; for (const on of [a.return?.on, a.credit?.on, a.new_pieces?.on]) if (on && on > day) throw new ToolError(`${on} has not come yet. Write it down once it happened.`);
      if (!asked) { const job = readJob((await known(a.job)).text), names = once((await client.list()).flatMap(j => j.suppliers)); return { text: `${supplied(job, day)}${names.length ? `\n\nSuppliers the user ordered from before, over all jobs: ${names.join(', ')}. Write a name the same way again.` : ''}` }; }
      const { job } = await change(a.job, was => {
        const find = (n: number) => { const o = was.supply?.find(o => o.number === n); if (!o) throw new ToolError(`There is no order ${n}. There are: ${(was.supply ?? []).map(o => `${o.number} to ${o.to}`).join(', ') || 'none'}.`); return o; };
        if (a.take_back !== undefined) { const o = find(a.take_back); if (stateOf(o) === 'part' || stateOf(o) === 'came') throw new ToolError(`Some of order ${o.number} came already, so it stays.`); if (o.sent) throw new ToolError(`The user marked order ${o.number} as sent on ${o.sent}, so only they can remove it, in the app under Buying list.`); return { job: { ...was, supply: withoutSupply(was, o.id) }, more: null }; }
        try {
          if (a.came) { const { why: said, ...got } = checkIn(was, find(a.came.order).id, a.came.lines.map(({ what, ...l }) => ({ key: what, ...l })), day, a.came.broken_get === 'replacements'); why = said; return { job: { ...was, ...got }, more: null }; }
          if (a.return) { const r = a.return, on = r.on ?? day, take = r.lines.map(l => ({ key: l.what, count: l.count, pieces: l.pieces })), worth = r.why !== 'over' && !r.replaced && r.credit_expected === undefined && r.credit_came === undefined ? piecesWorth(was, take) : null; why = worth?.why ?? ''; return { job: { ...was, supply: writeBack(was, find(r.order).id, { on, why: r.why, take, note: r.note, swap: r.replaced, expect: r.credit_expected ?? worth?.amount ?? null, credit: r.credit_came === undefined ? null : { on, amount: r.credit_came } }).supply }, more: null }; }
          if (a.credit) return { job: { ...was, supply: withCredit(was, find(a.credit.order).id, a.credit.return, a.credit.amount === null ? null : { on: a.credit.on ?? day, amount: a.credit.amount }) }, more: null };
          if (a.new_pieces) return { job: { ...was, supply: withNewPieces(was, find(a.new_pieces.order).id, a.new_pieces.return, a.new_pieces.here === false ? null : a.new_pieces.on ?? day) }, more: null };
          if (a.remove_return) return { job: { ...was, supply: withoutBack(was, find(a.remove_return.order).id, a.remove_return.return) }, more: null };
          const w = a.write!, needs = needsOf(was), keys = [...new Set(w.what.flatMap(k => k in SUPPLY_SHELVES ? needs.filter(n => n.shelf === k as Shelf && !n.loose && missingOf(was, n) > 0).map(n => n.key) : [k]))];
          if (!keys.length) throw new ToolError('Everything of that is ordered already, or the job needs none of it.');
          return { job: { ...was, supply: withSupply(was, writeSupply(was, { to: w.to, on: day, take: keys.map(key => ({ key })), need: w.needed_by ?? null, ship: w.deliver_to, note: w.note }, needs)) }, more: null };
        } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); }
      });
      return { text: `${a.write ? 'Written, not sent. The user finds it under Buying list, as a PDF or as text to paste into a mail; save_package puts it into the job folder too.' : a.came ? `Checked in.${a.came.lines.some(l => l.broken) ? ' The broken ones are written down as a return, with a sheet for the supplier.' : ''}` : a.new_pieces ? a.new_pieces.here === false ? 'The new pieces are awaited again.' : 'The new pieces are here.' : a.return ? 'The return is written down. Its sheet for the counter is in the app under Buying list, and save_package puts it into the job folder.' : a.credit ? a.credit.amount === null ? 'The credit is awaited again.' : 'The credit is written down and lowers what the job cost.' : 'Removed.'}${why ? ` ${why.replace('type the amount', 'give the amount with “credit” once it came')}` : ''}\n\n${supplied(job, day)}` };
    }),

    tool('price_job', 'Price the job', 'The estimate and proposal: materials from the buying list with a markup, labor counted in the drawing (floor, shower floor and wall tile, benches and curbs, waterproofing, trim, niches, holes) at the contractor’s rates, other work and amounts, options, tax, deposit and conditions. With “start”, adds the lines a job like this has, at the rates the contractor kept from earlier jobs. Without changes it only reads. Rates, markup and tax are the contractor’s own: use what they told you or kept, never invent one; a line without a rate is named as missing.', {
      job: jobId, start: z.boolean().optional().describe('Add the usual lines and rates for what is in the drawing; lines that are there stay'),
      labor: z.array(z.strictObject({ text: z.string().min(1).optional(), of: z.enum(Object.keys(WORK_UNITS) as [WorkOf, ...WorkOf[]]).optional().describe(`What it counts: ${Object.entries(WORK_WORDS).map(([k, w]) => `${k}: ${w.toLowerCase()}`).join('; ')}`), count: z.number().min(0).optional().describe('Only for typed'), per: z.enum(WORK_UNITS.typed).optional(), rate: z.number().min(0).nullable().optional(), optional: z.boolean().optional().describe('Offered beside the price, not in it'), remove: z.boolean().optional() })).optional().describe('Adds lines or changes those with the same text'),
      amounts: z.array(z.strictObject({ text: z.string().min(1), amount: z.number().optional().describe('Below 0 for a discount'), optional: z.boolean().optional(), remove: z.boolean().optional() })).optional(),
      materials: z.boolean().optional().describe('Include the buying list'), markupPercent: z.number().min(-100).max(1000).optional().describe('Added to materials'), taxPercent: z.number().min(0).max(100).optional(), taxOn: z.enum(['materials', 'everything']).optional(), depositPercent: z.number().min(0).max(100).optional(), validDays: z.number().int().min(0).max(1000).optional(),
      itemized: z.boolean().optional().describe('The client sees every line, not only the total'), from: z.string().optional().describe('The contractor’s business, as it heads the proposal'), excludes: z.string().optional().describe('What the price does not include'), terms: z.string().optional(), keep_as_usual: z.boolean().optional().describe('Keep these rates and conditions for later jobs. Only when the contractor asks for it'),
    }, async ({ job: id, start, keep_as_usual, ...a }) => {
      const usual = async () => { const { text, rev } = await client.shared('usual'); try { return { usual: text === null ? noUsual() : readUsual(text), rev }; } catch (e) { throw new ToolError((e as Error).message); } };
      let job: Job;
      if (start || Object.values(a).some(v => v !== undefined)) { const known = start ? (await usual()).usual : noUsual(); ({ job } = await change(id, was => ({ job: { ...was, offer: setPrice(start ? startOffer(was, known) : was.offer, a, was.units) }, more: null }))); }
      else job = readJob((await known(id)).text);
      if (keep_as_usual) { const { usual: was, rev } = await usual(); await client.setShared('usual', writeUsual(learn(was, job.offer)), rev); }
      return { text: `${priced(job)}${keep_as_usual ? '\nKept as the usual rates and conditions.' : ''}` };
    }),

    tool('work_plan', 'The work plan, day by day', 'Which work is on which day, what has to dry in between, what must be on site each morning, in which order the surfaces are tiled and what each is cut to, and when the shower can be used. The work and its areas come from the drawing, the waiting times from the makers’ sheets of the products in the job, with their source. How fast the crew works is theirs alone: use what the contractor told you or kept, never a guess; a task without a time is named. Before a day is promised, look at calendar: another job may need the crew then. Without changes it only reads.', {
      job: jobId, start: z.string().regex(/^\d{4}-\d\d-\d\d$/).refine(d => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'There is no such day').nullable().optional().describe('First day of work, such as 2027-01-07; null for days without dates'), hours: z.number().min(1).max(16).optional().describe('Hours of work in a day'), weekends: z.boolean().optional().describe('Saturday and Sunday are worked too'),
      times: z.array(z.strictObject({ task: z.enum(TASKS), value: z.number().min(0).max(100000).nullable().describe('null: not known') })).optional().describe(`How long the crew takes. By area in a day (sq ft, or m² in a metric job; more than 0): ${TASKS.filter(t => TASK_WORDS[t].by === 'area').join(', ')}. In hours of work, 0 when there is none: ${TASKS.filter(t => TASK_WORDS[t].by === 'hours').join(', ')}. In hours the water stands, as the local inspector wants: test`),
      keep_speeds: z.boolean().optional().describe('Keep these speeds for later jobs. Only when the contractor asks for it'),
    }, async a => {
      const usual = async () => { const { text, rev } = await client.shared('usual'); try { return { usual: text === null ? noUsual() : readUsual(text), rev }; } catch (e) { throw new ToolError((e as Error).message); } };
      const { usual: kept, rev } = await usual(); let job: Job;
      if (a.start !== undefined || a.hours !== undefined || a.weekends !== undefined || a.times?.length) ({ job } = await change(a.job, was => {
        let plan = was.plan ?? newPlan(kept); const there = tasksOf(was);
        for (const { task, value } of a.times ?? []) {
          if (!there.has(task)) throw new ToolError(`This job has no work of the kind “${task}”. It has: ${[...there.keys()].join(', ')}.`);
          const area = TASK_WORDS[task].by === 'area'; if (area && value === 0) throw new ToolError(`${task}: an area in a day has to be more than 0.`);
          plan = withTime(plan, task, value === null ? null : area ? speedFrom(value, was.units) : value);
        }
        return { job: { ...was, plan: { ...plan, ...a.start !== undefined ? { start: a.start } : {}, ...a.hours !== undefined ? { hours: a.hours } : {}, ...a.weekends !== undefined ? { weekends: a.weekends } : {} } }, more: null };
      }));
      else job = readJob((await known(a.job)).text);
      const plan = job.plan ?? newPlan(kept);
      if (a.keep_speeds) await client.setShared('usual', writeUsual({ ...kept, pace: paceOf(plan, kept.pace) }), rev);
      return { text: `${planned(job, plan)}${a.keep_speeds ? '\nKept as the usual speeds.' : ''}` };
    }),

    tool('rough_price', 'A rough price for the first call', ROUGH_SAYS, roughShape, async a => { try { return { text: await roughPrice(client, a, dayOf(new Date())) }; } catch (e) { throw e instanceof Refused ? e : new ToolError((e as Error).message); } }),
    tool('calendar', 'The calendar of all jobs', CALENDAR_SAYS, calendarShape, async a => { try { return { text: await calendar(client, a, dayOf(new Date())) }; } catch (e) { throw e instanceof Refused ? e : new ToolError((e as Error).message); } }),

    tool('change_orders', 'Change orders', 'For a job the client has agreed to: what differs from it now, what that costs line by line and how many days it adds, and the change orders written so far. The usual way: make the change in the drawing, products or price with the other tools, read this, then “write” the next change order for the client to sign. It is worked out from the job; give only the title, the reason and what the drawing cannot know, such as a fee for sending tile back or for redoing work. One waits for an answer at a time; writing again brings that one up to date. Whether the client agreed is recorded by a person in the app, never here. Without “write” or “take_back” it only reads.', {
      job: jobId, write: z.strictObject({ title: z.string().max(120).optional(), reason: z.string().optional().describe('Why, or who asked for it'), note: z.string().optional().describe('Words for the client under the price, such as when it is due'),
        extras: z.array(z.strictObject({ text: z.string().min(1), amount: z.number().min(-1e8).max(1e8) })).optional().describe('Amounts to add, only as the contractor names them; negative takes off. Replaces those there'), days: z.number().int().min(-1000).max(1000).nullable().optional().describe('Days later the work is done, when the contractor says otherwise than the work plan'),
        changes: z.array(z.string().min(1)).optional().describe('What changes, in your own words for the client, in the place of the list worked out from the job. Leave nothing out'), todays_prices: z.boolean().optional().describe('true: at the prices and rates of today, also for what does not change; otherwise the agreed ones are held') }).optional(),
      take_back: z.boolean().optional().describe('Removes the one that is waiting. The drawing stays as it is'),
    }, async a => {
      if (!a.write && !a.take_back) return { text: ordered(readJob((await known(a.job)).text)) };
      if (a.write && a.take_back) throw new ToolError('Give either “write” or “take_back”.');
      const { job } = await change(a.job, was => {
        if (a.take_back) { const w = agreedOf(was)?.waiting; if (!w) throw new ToolError('No change order is waiting for an answer.'); return { job: { ...was, orders: withoutOrder(was, w.id) }, more: null }; }
        const { extras, todays_prices, ...rest } = a.write!, ids: string[] = [], own = extras?.map(x => { const id = newId(x.text, ids); ids.push(id); return { id, ...x }; });
        try { return { job: { ...was, orders: withOrder(was, writeOrder(was, { ...rest, on: dayOf(new Date()), ...own ? { extras: own } : {}, ...todays_prices === undefined ? {} : { hold: !todays_prices } })) }, more: null }; } catch (e) { throw new ToolError((e as Error).message); }
      });
      return { text: `${a.take_back ? 'Taken back.' : 'Written. save_package puts it into the job folder as a PDF to print and sign.'}\n\n${ordered(job)}` };
    }),

    tool('invoices', 'Invoices', 'Bills the agreed total of a job in parts: a deposit, progress payments, a change order, and a final bill that takes all that is left, so that they add up to the cent. Without “job” it lists every invoice of every job as a table for the bookkeeper. Shows what is agreed, billed, paid and late. Write one only when the user asks for it. It is a page to print; nothing is sent, and what the client paid is recorded by a person in the app, never here. Without “write” or “take_back” it only reads.', {
      job: jobId.optional().describe('Left out: all jobs, to read'), write: z.strictObject({ kind: z.enum(Object.keys(BILL_KINDS) as [BillKind, ...BillKind[]]).describe('deposit: the share in the agreed offer unless given; change: an agreed change order; final: all that is left'), percent: z.number().positive().max(100).optional().describe('Of the agreed total'), amount: z.number().min(-1e8).max(1e8).optional().describe('With tax; instead of percent'),
        order: z.string().optional().describe('Id of the change order; the first that is not billed when left out'), text: z.string().optional().describe('What it is for, in the client’s words'), due: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional(), how_to_pay: z.string().optional().describe('Only as the contractor says; the same as on the last one, or as kept for all jobs, when left out'), keep_how_to_pay: z.boolean().optional().describe('Keeps how_to_pay for the first invoice of every later job. Only when the user asks') }).optional(),
      take_back: z.string().optional().describe('Number of an invoice that nothing was paid on: removes it'),
    }, async a => {
      if (a.job === undefined) {
        if (a.write || a.take_back) throw new ToolError('Say for which “job”.');
        const jobs = await Promise.all((await client.list()).filter(j => j.invoices.length).map(async j => readJob((await known(j.id)).text))); return { text: jobs.length ? `All invoices of all jobs, oldest first, as a table for a spreadsheet. The user gets the same file on the start page.\n\n${billsCsv(jobs, dayOf(new Date())).slice(1)}` : 'No job has an invoice yet.' };
      }
      const id = a.job;
      if (!a.write && !a.take_back) return { text: billed(readJob((await known(id)).text)) };
      if (a.write && a.take_back) throw new ToolError('Give either “write” or “take_back”.');
      const taken = a.write ? (await client.list()).filter(j => j.id !== id).flatMap(j => j.invoices) : [];
      const { text: usualText, rev: usualRev } = await client.shared('usual'), usually = usualText === null ? noUsual() : readUsual(usualText); if (a.write?.keep_how_to_pay && !a.write.how_to_pay?.trim()) throw new ToolError('“keep_how_to_pay” keeps “how_to_pay”: give it too.');
      const { job } = await change(id, was => {
        if (a.take_back) { const b = was.bills?.find(b => b.name === a.take_back || b.id === a.take_back); if (!b) throw new ToolError(`There is no invoice “${a.take_back}”. There are: ${(was.bills ?? []).map(b => b.name).join(', ') || 'none'}.`); if (b.paid.length) throw new ToolError(`Something was paid on ${b.name}, so it stays.`); return { job: { ...was, bills: withoutBill(was, b.id) }, more: null }; }
        const { how_to_pay, keep_how_to_pay: _, ...w } = a.write!;
        try { return { job: { ...was, bills: withBill(was, writeBill(was, { ...w, taken, payTo: usually.payTo, on: dayOf(new Date()), ...how_to_pay === undefined ? {} : { note: how_to_pay } })) }, more: null }; } catch (e) { throw new ToolError((e as Error).message); }
      });
      if (a.write?.keep_how_to_pay) await client.setShared('usual', writeUsual({ ...usually, payTo: a.write.how_to_pay!.trim() }), usualRev);
      return { text: `${a.take_back ? 'Removed.' : 'Written. save_package puts it into the job folder as a PDF.'}\n\n${billed(job)}` };
    }),

    tool('job_result', 'Was it worth it', 'What a job really took beside what was estimated: hours, receipts and leftovers, what an hour of work brought in, which work earned it, real speeds, the rate it would have taken, and the real waste. For the contractor alone: never put any of it before the client. Write down only what the user tells you. Compare a few jobs before suggesting another rate, and keep a speed, rate or waste for later jobs only when the user asks for it. Without anything to write it only reads. With “all” it compares every job: which kind pays best, and speeds, rates and waste averaged over the finished ones.', {
      job: z.string().optional().describe('Id of the job; left out with “all” or “receipts_table”'), all: z.boolean().optional().describe('Every job with something written down, side by side; hour_should_bring goes with it'), keep: z.boolean().optional().describe('With “all”: keeps the averages that rest on two finished jobs or more as the usual speeds, rates and waste. Changes no job. Only when the user asks'), receipts_table: z.boolean().optional().describe('Every receipt and credit of every job as a CSV table for the bookkeeper'), money_table: z.boolean().optional().describe('What clients paid and what was paid out in every job, by day, as one CSV table'),
      hours: z.array(z.strictObject({ task: z.enum([...TASKS, 'other']).describe('other: driving, buying, meetings'), on: z.string().regex(/^\d{4}-\d\d-\d\d$/), people: z.number().int().min(1).max(100).default(1), hours: z.number().min(0.01).max(2000).describe('Hours each of them worked'), note: z.string().optional() })).optional().describe('Added to those that are there'),
      receipts: z.array(z.strictObject({ on: z.string().regex(/^\d{4}-\d\d-\d\d$/), kind: z.enum(['materials', 'other']).describe('other: dump fees, rental, a helper, a permit'), amount: z.number().min(-1e7).max(1e7).describe('With its tax; below zero for money back'), from: z.string().optional(), text: z.string().optional() })).optional().describe('Added to those that are there'),
      left: z.array(z.strictObject({ material: z.string().describe('Id of a material on the buying list'), left: z.number().min(0).max(1e6).nullable().describe('Tiles, sheets or pieces of trim; packs of the rest, half a bag is 0.5. null takes the line out'), bought: z.number().min(0).max(1e6).optional().describe('In the same unit; as on the buying list when left out') })).optional(),
      remove: z.array(z.string()).optional().describe('Ids of hours or receipts that were wrong'), hour_should_bring: z.number().positive().max(1e5).optional().describe('What an hour of one person has to bring in, as the user says: wages, their taxes, insurance, truck, tools, profit. Kept for all jobs'),
      keep_speeds: z.array(z.enum(TASKS)).optional().describe('Keep how fast these went here for later work plans'), keep_rates: z.array(z.enum(['floors', 'wet-floors', 'walls', 'tops', 'boards', 'waterproofing', 'mats', 'leveling'])).optional().describe('Keep the rates under RATES for later estimates'), keep_waste_in: z.string().optional().describe('Name of one of the kept ways of building (my_usual) that should allow the waste found here'),
    }, async a => {
      if (a.all || a.receipts_table || a.money_table) {
        const one = Object.keys(a).filter(k => a[k as keyof typeof a] !== undefined && !['all', 'receipts_table', 'money_table', 'keep', 'hour_should_bring'].includes(k)); if (one.length) throw new ToolError(`“${one[0]}” is for one job. Leave it out with “all” and “receipts_table”.`);
        try { return { text: [...a.all ? [await allResults(client, { keep: a.keep, hour: a.hour_should_bring })] : [], ...a.receipts_table ? [await allReceipts(client)] : [], ...a.money_table ? [await allMoney(client)] : []].join('\n\n') }; } catch (e) { throw new ToolError((e as Error).message); }
      }
      if (!a.job) throw new ToolError('Give “job”, the id of the job, or “all”.'); if (a.keep) throw new ToolError('“keep” goes with “all”. For one job there are keep_speeds, keep_rates and keep_waste_in.');
      const now = dayOf(new Date()), writes = !!(a.hours?.length || a.receipts?.length || a.left?.length || a.remove?.length), said: string[] = [];
      const { job } = writes ? await change(a.job, was => {
        let j = was; const there = loggable(was);
        for (const h of a.hours ?? []) { if (h.on > now) throw new ToolError(`${h.on} has not come yet. Write down hours once they are worked.`); if (h.task !== 'other' && !there.includes(h.task)) throw new ToolError(`This job has no work of the kind “${h.task}”. It has: ${there.join(', ')}, other.`); j = { ...j, ...addHours(j, { task: h.task === 'other' ? null : h.task, on: h.on, people: h.people, hours: h.hours, note: h.note ?? '' }) }; }
        for (const r of a.receipts ?? []) { if (r.on > now) throw new ToolError(`${r.on} has not come yet.`); j = { ...j, ...addReceipt(j, { on: r.on, kind: r.kind, amount: r.amount, from: r.from ?? '', text: r.text ?? '' }) }; }
        const can = a.left?.length ? leftable(jobTakeoff(was).items) : [];
        for (const x of a.left ?? []) { if (x.left !== null && !can.some(c => c.purchase.material.id === x.material)) throw new ToolError(`“${x.material}” is not on the buying list. There are: ${can.map(c => `${c.purchase.material.id} (${c.unit})`).join(', ')}.`); j = { ...j, ...setLeft(j, x.material, x.left === null ? null : { count: x.left, bought: x.bought ?? null }) }; }
        for (const id of a.remove ?? []) { const s = j.spent; if (!s || ![...s.hours, ...s.receipts].some(x => x.id === id)) throw new ToolError(`There are no hours and no receipt “${id}”.`); j = { ...j, ...withSpent(j, { hours: s.hours.filter(x => x.id !== id), receipts: s.receipts.filter(x => x.id !== id) }) }; }
        return { job: j, more: null };
      }) : { job: readJob((await known(a.job)).text) };
      const { text, rev } = await client.shared('usual'); let kept: Usual; try { kept = text === null ? noUsual() : readUsual(text); } catch (e) { throw new ToolError((e as Error).message); }
      const goal = a.hour_should_bring ?? kept.hour ?? null, r = resultOf(job, goal); let next = goal === null ? kept : { ...kept, hour: goal };
      for (const t of a.keep_speeds ?? []) { const d = r.did.find(d => d.task === t); if (!d || d.speed === null) throw new ToolError(`There is no speed for “${t}”: it needs hours, and work that goes by area.`); next = keepSpeed(next, job, d); said.push(`Kept the speed of ${t}.`); }
      for (const of of a.keep_rates ?? []) { const x = r.rates.find(x => x.labor.of === of); if (!x) throw new ToolError(`There is no rate to keep for “${of}”. It takes hours for that work, one line for it in the estimate, and hour_should_bring.`); next = keepRate(next, x.labor, x.needed); said.push(`Kept the rate for ${of}.`); }
      if (next !== kept && writeUsual(next) !== text) await client.setShared('usual', writeUsual(next), rev);
      if (a.keep_waste_in !== undefined) {
        const w = await client.shared('ways'), all = w.text === null ? [] : readWays(w.text), way = all.find(x => x.id === a.keep_waste_in || x.name.toLowerCase() === a.keep_waste_in!.toLowerCase()), waste = wasteToAllow(r);
        if (!way) throw new ToolError(`No way of building is kept as “${a.keep_waste_in}”. ${all.length ? `There are: ${all.map(x => x.name).join(', ')}.` : 'None is kept yet: see my_usual.'}`); if (waste === null) throw new ToolError('The real waste is not known: write down with “left” how much tile is over.');
        await client.setShared('ways', writeWays(keepWay(all, { ...way, waste: [waste, way.waste?.[1] ?? job.rules.minPiece] })), w.rev); said.push(`“${way.name}” now allows ${waste}% waste.`);
      }
      return { text: [...said, resulted(job, goal)].join('\n') };
    }),

    tool('my_usual', 'The contractor’s usual way', 'How this contractor builds, kept by name: system, boards, trowels, grout line, trim and finish, spacers and clips, waste. When the user says “my usual way” or names one of these, use it after the tile is laid; it does the work of build_up, spacers_and_clips and trim in one call, chosen again for the sizes and colors of this job, and starts the estimate at the kept rates. Without “use”, “keep” or “remove” it lists what is kept. Keep one only when the user asks for it: it is learned from a job that is built the way they like.', {
      job: z.string().optional().describe('Id of the job to use it in, or to learn from; when listing, says which one is offered for that job'),
      use: z.string().optional().describe('Name or id of the way, or “best” for the one that goes with this kind of job'), parts: z.array(z.enum(ALL_PARTS as [WayPart, ...WayPart[]])).min(1).optional().describe('Only these; all when left out'), preview: z.boolean().optional().describe('Only says what would happen'),
      keep: z.strictObject({ name: z.string().trim().min(1).max(80), note: z.string().optional(), for: z.array(z.enum(Object.keys(WAY_KINDS) as [WayKind, ...WayKind[]])).optional().describe('Kinds of job it is offered for first; everything when empty'), rates: z.boolean().optional().describe('Also keep the rates and conditions of this job’s estimate, for all ways') }).optional().describe('Learns the way of this job. The same name replaces what was kept under it'),
      remove: z.string().optional(),
    }, async a => {
      const kept = async () => { const { text, rev } = await client.shared('ways'); try { return { ways: text === null ? [] : readWays(text), rev }; } catch (e) { throw new ToolError((e as Error).message); } };
      const rated = async () => { const { text, rev } = await client.shared('usual'); try { return { usual: text === null ? noUsual() : readUsual(text), rev }; } catch (e) { throw new ToolError((e as Error).message); } };
      const { ways, rev } = await kept(), named = (x: string) => { const w = ways.find(w => w.id === x) ?? ways.find(w => w.name.toLowerCase() === x.trim().toLowerCase()); if (!w) throw new ToolError(ways.length ? `Nothing is kept as “${x}”. There is: ${ways.map(w => `${w.name} (${w.id})`).join(', ')}.` : 'Nothing is kept yet. Build one job the way the contractor likes it, then keep it with “keep”.'); return w; };
      const told = (w: Way, units: Job['units'] = 'in') => `${w.name} (${w.id})${w.for.length ? `, for ${w.for.map(k => WAY_KINDS[k].toLowerCase()).join(' and ')}` : ''}${w.note ? `. ${w.note}` : ''}\n${wayLines(w, catalog(), units).map(l => `- ${l.name}: ${l.text}`).join('\n')}`;
      if ([a.use, a.keep, a.remove].filter(x => x !== undefined).length > 1) throw new ToolError('Give only one of use, keep and remove.');
      if (a.remove !== undefined) { const w = named(a.remove); await client.setShared('ways', writeWays(ways.filter(x => x !== w)), rev); return { text: `${w.name} is not kept any more. Jobs built with it stay as they are.` }; }
      const id = a.job;
      if (id === undefined) { if (a.use !== undefined || a.keep) throw new ToolError('Give “job”: the id of the job.'); return { text: ways.length ? ways.map(w => told(w)).join('\n\n') : 'No usual way is kept yet. Build one job the way the contractor likes it (build_up, trim, spacers_and_clips), then call this with “keep”.' }; }
      if (a.keep) {
        const job = readJob((await known(id)).text), { rates, ...as } = a.keep, w = learnWay(job, catalog(), { id: 'way', name: as.name, note: as.note ?? '', for: as.for ?? [] });
        if (!w.build && !w.trim && !w.spacing) throw new ToolError('This job has no system, trim or spacers yet, so there is nothing to learn from it. Run build_up first.');
        const next = keepWay(ways, w); await client.setShared('ways', writeWays(next), rev);
        if (rates) { const { usual, rev } = await rated(); await client.setShared('usual', writeUsual(learn(usual, job.offer)), rev); }
        return { text: `Kept${rates ? ', with the rates and conditions' : ''}.\n${told(next.find(x => x.name === w.name)!, job.units)}` };
      }
      if (a.use === undefined) { const job = readJob((await known(id)).text), best = wayFor(job, ways); return { text: ways.length ? `${best ? `For this job: ${best.name}.` : 'None is meant for this kind of job, or nothing is laid yet.'}\n\n${ways.map(w => told(w, job.units)).join('\n\n')}` : 'No usual way is kept yet.' }; }
      const rates = (await rated()).usual, make = (was: Job) => {
        const best = a.use!.trim().toLowerCase() === 'best', w = best ? wayFor(was, ways) : named(a.use!);
        if (!w) throw new ToolError(ways.length ? `None of the kept ways is meant for this kind of job. There is: ${ways.map(w => w.name).join(', ')}.` : 'Nothing is kept yet. Build one job the way the contractor likes it, then keep it with “keep”.');
        return { w, made: applyWay(was, catalog(), w, a.parts ?? ALL_PARTS, rates) };
      };
      const { w, made } = a.preview ? make(readJob((await known(id)).text)) : (await change(id, was => { const x = make(was); return { job: x.made.job, more: x }; })).more;
      const open = made.open.filter(x => !made.plan?.warnings.includes(x) && !x.startsWith('Not in the catalog yet')); // the build-up below says these
      return { text: `${a.preview ? 'Only a preview: nothing is changed yet.\n' : ''}${w.name}:\n${made.said.map(x => `- ${x}`).join('\n') || '- Nothing of it could be put in.'}${open.length ? `\nTo look at:\n${open.map(x => `- ${x}`).join('\n')}` : ''}${made.plan ? `\n\n${builtUp(made.plan)}` : ''}` };
    }),

    tool('choices', 'Designs to choose from', 'Several designs of the same space in one job, each with its own tile, layout, system and fixtures, its own price and picture; the client marks one on the proposal. Good for “show me two or three options” or “good, better, best”, and the right answer to a plain wish from somebody who does not know what they want: three designs with three different ideas, then “picture”. One design is open, and every other tool works on that one. The usual way: finish the first design, add the next (a copy, then open), change it with change_look, build_up or choose_fixtures, look, and compare. Without changes it compares all. Each design keeps its letter, in the picture and in every answer, and a letter does for an id. Paint goes with each design; the room, client, rates, conditions and the prices of products are shared.', {
      job: jobId, add: z.strictObject({ name: z.string().optional().describe('What the client reads, such as “Warm limestone”; called after its main tile when left out'), note: z.string().optional(), from: z.string().optional().describe('Id of the design to copy; the open one when left out. In a new round the customer reads on its card which design it comes from') }).optional(),
      open: z.string().optional().describe('Id of the design to work on from now'),
      change: z.array(z.strictObject({ choice: z.string(), name: z.string().optional(), note: z.string().optional().describe('For the client: what speaks for it, in a sentence or two'), on_proposal: z.boolean().optional(), amounts: z.array(z.strictObject({ text: z.string().min(1), amount: z.number() })).optional().describe('Amounts that only this design has, in place of those it had. Only what the contractor told you') })).optional(),
      same_sizes: z.string().optional().describe('Id of a design that takes over sizes, openings and places of the open one, after a wall was measured again'), remove: z.string().optional(), client_chose: z.string().optional().describe('Opens this one and takes the others off the proposal. Only when the user says so. It is not an approval'),
      picture: z.enum(['3d', 'picture']).optional().describe('Two to six designs side by side in one picture, from the same place, after whatever else is asked for: “3d” quick, “picture” realistic and slow. Show it to the user with one sentence for each'), of: z.array(z.string()).min(2).max(6).optional().describe('With “picture”: ids of the designs in it, in this order. Left out: all, or with more than six the newest'), list: z.boolean().optional().describe('Every design in full. Otherwise a change answers with the changed one in full and a line for each other'),
    }, async ({ job: id, picture, of: chosen, list, ...given }) => {
      const byLetter = readJob((await known(id)).text), named = letters(byLetter.choices ?? []), asId = <T extends string | undefined>(x: T): T => (x === undefined || named.has(x) ? x : [...named].find(([, l]) => l === x.trim().toUpperCase())?.[0] ?? x) as T, of = chosen?.map(asId);
      const a = { ...given, open: asId(given.open), remove: asId(given.remove), client_chose: asId(given.client_chose), same_sizes: asId(given.same_sizes), add: given.add && { ...given.add, from: asId(given.add.from) }, change: given.change?.map(c => ({ ...c, choice: asId(c.choice) })) };
      if (of && !picture) throw new ToolError('“of” says which designs stand in the picture: give “picture” with it.');
      const besideOf = (job: Job) => { const laid = designs(job).filter(d => d.job.layers.length), strange = of?.filter(x => !laid.some(d => d.id === x)) ?? []; if (strange.length) throw new ToolError(`of: there is no design with tile laid ${strange.map(x => `“${x}”`).join(' or ')}. There are: ${laid.map(d => d.id).join(', ')}.`); return of ? of.map(x => laid.find(d => d.id === x)!) : laid.slice(-6); };
      const beside = async (job: Job) => { const all = besideOf(job); if (all.length < 2) throw new ToolError(`A picture side by side needs two to six designs with tile laid; there ${all.length === 1 ? 'is' : 'are'} ${all.length}.`); const rooms = all.map(d => ({ title: d.name, letter: d.letter, job: d.job })); return together(eyes, rooms, picture); }, inPicture = (job: Job) => { const all = besideOf(job); return `In the picture, from left to right and down: ${all.map(d => `${d.letter}. “${d.name}”`).join(', ')}.\n\n`; }, left = (job: Job) => { const n = designs(job).filter(d => d.job.layers.length).length; return picture && !of && n > 6 ? `The picture holds the newest six of ${n} designs: ${besideOf(job).map(d => d.name).join(', ')}. “of” chooses others.\n\n` : ''; };
      if (!Object.values(a).some(v => v !== undefined)) { const job = readJob((await known(id)).text); return { ...picture ? { jpeg: await beside(job) } : {}, text: (picture ? left(job) + inPicture(job) : '') + askFirst(job, compared(job)) }; }
      let from: Job | null = null; // what a copy of another design than the open one is compared with
      const { job, changes } = await change(id, was => {
        let now = was; from = a.add?.from && a.add.from !== was.openChoice && was.choices?.some(c => c.id === a.add!.from) ? openChoice(was, a.add.from) : null;
        if (a.add) { now = addChoice(now, a.add.name ?? '', a.add.from); if (a.add.note) now = changeChoice(now, now.openChoice!, { note: a.add.note }); }
        if (a.open) now = openChoice(now, a.open);
        const wrong = (a.change ?? []).map(c => c.choice).filter(c => !now.choices?.some(x => x.id === c)), there = was.choices?.map(c => c.id) ?? [];
        if (wrong.length) throw new ToolError(`change: there is no design ${wrong.map(w => `“${w}”`).join(' or ')}. ${there.length ? `There are: ${there.join(', ')}.` : 'This job has one design only.'}${a.add ? ` So the new design was not added either. Give “add” again with a right id; the new one itself would be ${now.openChoice}.` : ''}`);
        for (const c of a.change ?? []) now = changeChoice(now, c.choice, { ...c.name === undefined ? {} : { name: c.name }, ...c.note === undefined ? {} : { note: c.note }, ...c.on_proposal === undefined ? {} : { shown: c.on_proposal }, ...c.amounts ? { lines: c.amounts.reduce<{ id: string; text: string; amount: number }[]>((l, x) => [...l, { id: newId(x.text, l.map(y => y.id)), ...x }], []) } : {} });
        if (a.same_sizes) now = takeSizes(now, a.same_sizes);
        if (a.remove) now = removeChoice(now, a.remove);
        if (a.client_chose) now = settleOn(now, a.client_chose);
        return { job: now, more: null };
      });
      return { ...picture ? { jpeg: await beside(job) } : {}, text: `${left(job)}${from ? `Copied from “${openName(from)!.name}” (${a.add!.from}), and compared with that one:\n${told(describeChanges(from, job))}` : told(changes)}\n\n${picture ? inPicture(job) : ''}${askFirst(job, compared(job, list ? undefined : [...a.add || a.open || a.client_chose ? [job.openChoice!] : [], ...a.same_sizes ? [a.same_sizes] : [], ...(a.change ?? []).map(c => c.choice)]))}` };
    }),

    tool('suggest_designs', 'Suggest whole designs', 'Four complete designs for the space, from real tile, each laid, set out and grouted: walls, shower floor and floor that go together; a patio; treads and risers of steps; the face and hearth of a fireplace. When the user shows a picture they like, give the colors you see in it as “like”: the nearest real tile is laid, and the answer says how near it comes. To try another tile in one place of a design, give “swap”; without a tile it lists what could go there. The tile cost stands beside each design when the user has prices. Nothing is changed until you say “use” (in place of what is laid in the open design) or “add” (each becomes a design to choose from, beside what is there). A start, and good when the user wants to see some options; your own judgment may well do better: change single things afterwards with change_look and lay_tile, and look at every design you add. Same question, same answer.', {
      job: jobId, color: z.enum(Object.keys(TONES) as [Tone, ...Tone[]]).optional().describe('Of the walls, or of the floor where there are no walls'), like: z.object({ walls: LIKED.optional().describe('Walls, risers or the face of a fireplace'), shower_floor: LIKED.optional(), floor: LIKED.optional().describe('Floor, patio, treads or hearth') }).strict().optional().describe('Colors from a picture the user likes, in place of “color”. Give the color of the tile itself, not of yellow lamps or shadow on it. A place left out follows the others'), feel: z.enum(Object.keys(FEELS) as [Feel, ...Feel[]]).optional(), leave: z.array(z.enum(Object.keys(PLACES) as [Place, ...Place[]])).optional().describe('Places that keep their tile. wet: shower and tub walls; walls: other walls; pan: shower floor; riser and tread: of steps; face and hearth: of a fireplace'),
      more: z.number().int().min(0).max(50).default(0).describe('1 for the next four, 2 for those after'), use: z.string().optional().describe('Id of a design from this list, asked for with the same color, like, feel, leave and more'), add: z.array(z.string()).min(1).max(4).optional(),
      swap: z.array(z.object({ design: z.string().describe('Id of a design from this list'), place: z.enum(['main', ...Object.keys(PLACES) as Place[]]).describe('main: the main wall, or every second riser, where a design has one'), tile: z.string().optional().describe('Item number. Left out: lists tiles that could go there') })).min(1).max(8).optional().describe('Another tile in one place of a design; the rest of it stays. Give it again, together with “use” or “add”, to take the changed design'),
    }, async a => {
      if (a.color && a.like) throw new ToolError('Give “color” or “like”, not both.');
      const like = a.like && Object.fromEntries(([['wall', a.like.walls], ['pan', a.like.shower_floor], ['floor', a.like.floor]] as const).filter(([, v]) => v)) as Like | undefined, wish = { tone: a.color, like, feel: a.feel, keep: a.leave, turn: a.more }, now = readJob((await known(a.job)).text), { places, drawn, setting } = placesOf(now);
      if (a.use && a.add) throw new ToolError('Give “use” or “add”, not both.');
      if (!Object.keys(places).length) throw new ToolError(drawn.length ? `Every surface that could be tiled has an inlay, mosaic or border of its own (${drawn.join(', ')}), and those are left alone.` : 'There is nothing to tile in this job yet. Add a space first, with add_space.');
      const written = (i: Idea) => [`${i.name} (${i.id}). ${i.why}`, ...ideaLines(i).map((l, k) => { const n = nearPicture(like, i.chosen[k], i); return `  ${l.place}: ${l.tile}${isPicked(now, i.chosen[k].tile) ? ' (THE CUSTOMER’S PICK)' : ''}; ${l.how}; grout ${l.grout}${n ? `. ${n.words}, ${n.color}: this tile is drawn as ${i.chosen[k].tile.color}` : ''}`; }), `  ${[cutWords(i), ...i.notes].join(' ')}`, ...(({ amount, without }) => amount === null ? [] : [`  Tile with waste: ${money(Math.round(amount * 100) / 100, now.currency)}${without.length ? `, without ${without.join(' and ')}, which has no price yet` : ''}.`])(tileCost(i))].join('\n');
      const placeOf = (list: Idea[], w: { design: string; place: string }) => { const i = list.find(x => x.id === w.design); if (!i) throw new ToolError(`swap: there is no design “${w.design}” in this list. It has: ${list.map(x => x.id).join(', ')}.`); const at = i.chosen.findIndex(x => x.place === w.place); if (at < 0) throw new ToolError(`swap: ${w.design} lays no tile at “${w.place}”. Its places: ${i.chosen.map(x => x.place).join(', ')}.`); return { i, at }; };
      const list = (job: Job): Idea[] => { let ideas = [...suggest(job, catalog(), wish)]; for (const w of a.swap ?? []) { const { i, at } = placeOf(ideas, w); if (w.tile === undefined) continue; try { const next = withTile(job, catalog(), i, at, w.tile); ideas = ideas.map(x => x === i ? next : x); } catch (e) { throw new ToolError(`swap: ${(e as Error).message}`); } } return ideas; };
      const asked = a.use ? [a.use] : a.add;
      if (!asked && a.swap) {
        const ideas = list(now), changed = ideas.filter(i => a.swap!.some(w => w.design === i.id && w.tile !== undefined));
        return { text: [...changed.map(written), ...a.swap.filter(w => w.tile === undefined).map(w => { const { i, at } = placeOf(ideas, w), near = nearTo(now, catalog(), i, at); return near.length ? `Could go at “${w.place}” in ${i.id}, in place of ${shortName(i.chosen[at].tile)}:\n${near.filter(n => n.tile.sku).map(n => `  ${n.tile.maker} ${shortName(n.tile)}, item ${n.tile.sku} (${n.why.toLowerCase()})`).join('\n')}\nAny other tile of the catalog may be tried by its item number.` : `The catalog has no other tile near ${shortName(i.chosen[at].tile)} that suits “${w.place}”.`; }), ...changed.length ? ['Nothing is laid yet. To take it, ask again with the same “swap” and “use” or “add”.'] : []].join('\n\n') };
      }
      if (!asked) { const ideas = list(now); return { text: ideas.length ? [...picksIn(now, catalog(), ideas), ...ideas.map(written), ...ideas.length < 4 ? [fewWords(setting, ideas.length)] : [], ...ideas.every(i => i.chosen.every(x => !x.tile.price)) ? ['No price yet for any of this tile, so no cost is given.'] : [], ...drawn.length ? [`Left alone, because they have an inlay, mosaic or border: ${drawn.join(', ')}.`] : [], `${LIKENESS} Which tile goes with which is the app’s own judgment.`].join('\n\n') : fewWords(setting, 0) }; }
      const { job, more } = await change(a.job, was => {
        const ideas = list(was), found = asked.map(id => { const i = ideas.find(x => x.id === id); if (!i) throw new ToolError(`There is no design “${id}” in this list. It has: ${ideas.map(x => x.id).join(', ')}. Ask with the same color, like, feel, leave and more as before.`); return i; });
        return { job: found.reduce((j, i) => takeIdea(j, i, !a.use), was), more: found };
      });
      return { text: [...more.map(i => `${a.use ? 'Laid' : 'Added'}: ${written(i)}`), a.use ? 'Run build_up next, or again if it was done already.' : compared(job)].join('\n\n') };
    }),

    tool('look', 'Look at the job', 'Returns a picture, so you can judge your own work: “drawing” is one surface flat with sizes and cuts, narrow cuts in red; “boards” is the backer board behind it with seams, studs and screws; “waterproofing” is the membrane on it with laps, bands, corners and seals; “warming” is the heating cable on a warmed floor; “floor” is how high or low a floor lies at every mark, or how deep its self-leveler gets; “3d” is the room, quick; “picture” is a realistic one with light and shadow, which takes up to a few minutes. The job stands in a painted room that is not part of it (edit_job sets its paint, floor and ceiling); “furnished” makes it look lived in, which a picture for a client should; to stand in it, give “from” and “to” at eye height, about 5 ft 3 in up. Look after every visible change, and put right what does not look good.', {
      job: jobId, what: z.enum(['drawing', 'boards', 'waterproofing', 'warming', 'floor', '3d', 'picture']).default('3d'), surface: z.string().optional().describe('Needed for a drawing, boards, waterproofing, warming and floor. In 3d and picture: straight on to this surface'), view: z.string().optional().describe('A saved view'), choice: z.string().optional().describe('Id of another design of the job to look at, without opening it'),
      from: z.tuple([length, length, length]).optional().describe('Where the camera stands in the room, [right, away, up]'), to: z.tuple([length, length, length]).optional().describe('What it looks at'), width: z.number().int().min(200).max(1920).default(1200).describe('Of the picture, in pixels'), height: z.number().int().min(200).max(1440).default(800).describe('Of the picture, in pixels'), compare: z.array(z.strictObject({ tile: z.union([z.string(), PRODUCT]).optional(), pattern: z.enum(PATTERNS).optional(), grout: GROUT_ASKED.optional(), joint: length.optional() })).min(1).max(4).optional().describe('Two to four choices of tile, pattern, grout or joint side by side in one picture (A, B, C, D), all from the same place, without changing the job: each as in change_look. Needs “surface”, the one whose field tile is tried in other looks; an empty {} is what is laid now, and one choice alone is set beside that. A bare wall can be compared too: every choice then names its “tile”, and is laid on the bare walls beside it as well. With what: “3d”, “picture” or “drawing”. See straight on to the surface unless “view”, “place” or “from” says otherwise. Before you choose a tile for a client, look at the best three like this'),
      light: z.enum(['day', 'evening', 'graze', 'even']).optional().describe('Try a ready light: soft daylight from the window; evening: warm lamps at night, or out of doors the last hour of sun; narrow lamps along the main tiled wall, for relief; even and neutral, for judging color. Only for this look or, with “keep”, this picture. To give it to the job: edit_job, lighting, {"mood": "evening"}'), fired: z.boolean().default(false).describe('Painted tile as it came out of the user’s own kiln, for colors with a good test (my_kiln “test”); the rest as drawn. Only for this look'), standard: z.boolean().default(false).describe('The one standard for every picture that people get to see: with what “picture”, the room alone, furnished, in the light of the gallery, from its doorway with tile and floor in view, upright and finely made. Always use it for renders to show; in a job of several rooms name one with “surface”, one picture for each'), place: z.enum(['front', 'side', 'close', 'floor']).optional().describe('Where a photographer would stand: square before the main tiled wall, from one side, close up (at the niche if there is one), or over the tiled floor. A shower looks best in “front”, higher than wide, such as 1000 x 1250'), leave_out: z.array(z.string().min(1)).min(1).optional().describe('Not shown in this one picture, so that the tile behind is seen: "glass" for every shower door and pane, or ids of things that stand in the room (read_job, things). The job stays as it is'), furnished: z.boolean().optional().describe('Stand furniture, towels and a plant in the room, or leave them out. Only for this look, unless “keep” is set. They are on no list and in no price'), before: z.boolean().default(false).describe('In 3d, with a view that came from a scan: the old room as filmed on the left, the new design from the same place on the right'), keep: z.boolean().default(false).describe('For a picture: put it in the client’s presentation'),
    }, async a => {
      const { text: kept } = await known(a.job), was = readJob(kept), job = a.choice === undefined ? was : opened(was, a.choice), text = job === was ? kept : writeJob(job), xyz = (p: (string | number)[]) => { const [x, y, z] = p.map((n, i) => mm(n, job.units, `camera ${'xyz'[i]}`)); return { x, y, z }; };
      if (!job.surfaces.length) throw new ToolError('The job has no surfaces yet, so there is nothing to see. Use add_space first.');
      if (a.surface !== undefined && !job.surfaces.some(s => s.id === a.surface) || (a.what === 'drawing' || a.what === 'boards' || a.what === 'waterproofing' || a.what === 'warming' || a.what === 'floor') && !a.surface) throw new ToolError(`${a.surface ? `There is no surface “${a.surface}”.` : 'Say which surface to draw.'} ${listed(job.surfaces)}`);
      if (a.what === 'boards' && !boardsOf(job).some(p => p.surfaces.some(x => x.surface.id === a.surface))) throw new ToolError(`There is no backer board on “${a.surface}”. cut_boards tells where there is.`);
      if (a.what === 'waterproofing' && !wetOf(job).faces.some(f => f.face.surfaces.some(s => s.id === a.surface))) throw new ToolError(`“${a.surface}” does not get wet and has no membrane. The tool waterproofing tells where there is one.`);
      if (a.what === 'floor' && !prepsOf(job).some(p => p.surface.id === a.surface)) throw new ToolError(`Nothing was entered for the floor under “${a.surface}”. floor_ready does that.`);
      if (a.what === 'warming' && !job.heat?.some(h => h.surface === a.surface)) throw new ToolError(`“${a.surface}” is not warmed. floor_warming puts a cable there.`);
      if (a.view !== undefined && !job.views.some(v => v.id === a.view)) throw new ToolError(`There is no saved view “${a.view}”. ${listed(job.views)}`);
      if (a.before && (a.what !== '3d' || !job.views.some(v => v.id === a.view && hasBefore(v)))) throw new ToolError(`“before” needs what: “3d” and a “view” that came from the video of a scan. ${job.views.some(hasBefore) ? `Those are: ${job.views.filter(hasBefore).map(v => v.id).join(', ')}.` : 'This job has none.'}`);
      if ((a.from === undefined) !== (a.to === undefined)) throw new ToolError('Give both “from” and “to”, or neither.');
      if (a.light && !moodsFor(job).includes(a.light)) throw new ToolError(`Out of doors there is only: ${moodsFor(job).join(', ')}.`);
      if (a.standard && (a.what !== 'picture' || a.compare || a.place || a.view !== undefined || a.from || a.light || a.furnished !== undefined || a.fired)) throw new ToolError('“standard” chooses light, furniture, camera and size itself. Give it with what: “picture” and, in a job of several rooms, “surface”; leave place, view, from, light, furnished, compare and fired out.');
      const rooms = a.standard ? roomsOf(job) : []; if (rooms.length > 1 && !a.surface) throw new ToolError(`This job has ${rooms.length} rooms. Take one picture of each, and say with “surface” which: ${rooms.map(r => r[0].id).join(', ')}.`);
      const place = a.place && photo(job, a.place, a.width / a.height); if (a.place && !place) throw new ToolError(`There is nothing tiled to see from the place “${a.place}”.`);
      if (a.leave_out && a.keep) throw new ToolError('“leave_out” is only for looking. For the client’s presentation leave it away, or take the thing out of the job first (edit_job, things/<id>, remove; glass of the list: choose_fixtures with leave_out: ["shower-door"]).');
      const PANES = ['glass', 'glass-door', 'glass-slider'], no = (a.leave_out ?? []).filter(x => x !== 'glass' && !job.things.some(t => t.id === x)); if (no.length) throw new ToolError(`leave_out: there is no ${no.map(x => `“${x}”`).join(', ')} in the room. Say "glass" for shower doors and panes, or an id. ${listed(job.things)}`);
      const hidden = (j: Job): Job => { if (!a.leave_out) return j; const glass = a.leave_out.includes('glass'), { glass: made, ...rest } = j; return { ...rest, ...made && !glass ? { glass: made } : {}, things: j.things.filter(t => !a.leave_out!.includes(t.id) && !(glass && PANES.includes(t.kind))) }; };
      const tried = (j: Job): Job => { if (a.standard) return standardJob(hidden(j), a.surface); const { furnished: _, ...room } = lookOf(j); return { ...hidden(j), ...a.light ? { lighting: moodLight(j, a.light) } : {}, ...a.furnished === undefined ? {} : { room: a.furnished ? { ...room, furnished: true } : room } }; }, other = a.standard || a.light !== undefined || a.furnished !== undefined || a.leave_out !== undefined;
      if (a.furnished !== undefined && a.keep && job === was) await change(a.job, was => ({ job: { ...was, room: tried(was).room }, more: null }));
      if (a.compare) {
        if (!a.surface) throw new ToolError('Say with “surface” whose tile is to be tried in other looks.');
        if (a.what !== '3d' && a.what !== 'picture' && a.what !== 'drawing') throw new ToolError('Choices are compared with what: “3d”, “picture” or “drawing”.');
        if (a.keep || a.before || a.fired) throw new ToolError('A comparison is only to look at: leave “keep”, “before” and “fired” out. Take the one you like with change_look, then look with “keep”.');
        const bare = !job.layers.some(l => l.type === 'field' && l.surface === a.surface);
        if (bare && (a.compare.length < 2 || a.compare.some(c => !c.tile))) throw new ToolError(`${a.surface} has no tile yet, so give two to four choices, each with a “tile”.`);
        const asked = a.compare.length === 1 && Object.keys(a.compare[0]).length ? [{}, ...a.compare] : a.compare; if (asked.length < 2) throw new ToolError('Give two to four choices to compare, or one to set beside what is laid now.');
        const layerOn = (j: Job, ids?: string[]) => j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === a.surface && (!ids || ids.includes(l.id))) ?? j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === a.surface);
        const tries = asked.map((c, n): Try => {
          const { joint, ...look } = c, now = !Object.keys(c).length, wide = joint === undefined ? null : mm(joint, job.units, 'joint'); let made: ReturnType<typeof changeLook> | null; if (wide !== null && !(wide >= 0 && wide <= 25)) throw new ToolError(`Choice ${'ABCD'[n]}: the joint has to be between 0 and 1 in.`);
          try { made = !Object.keys(look).length ? null : bare ? tryOn(job, a.surface!, look as Partial<Look>) : changeLook(job, { surface: a.surface!, ...look, everywhere: true } as Look); if (wide !== null) made = withJoint(made ?? { job, layers: alikeLayers(job, layerOn(job)!, 'material').map(l => l.id), said: [] }, wide); } catch (e) { throw new ToolError(`Choice ${'ABCD'[n]}: ${(e as Error).message}`); }
          const l = layerOn(made?.job ?? job, made?.layers); if (!l) throw new ToolError(`There is no field tile on ${a.surface} yet, so there is nothing to compare. Lay one with lay_tile.`);
          const m = (id: string) => (made?.job ?? job).materials.find(m => m.id === id)!, pattern = l.pattern.type.replaceAll('-', ' ');
          const parts = [shortName(m(l.material)), pattern, shortName(m(l.grout)), `joint ${formatLength(l.joint, job.units)}`]; return { title: `${now ? 'As laid: ' : ''}${parts.join(', ')}`, parts, job: other ? tried(made?.job ?? job) : made?.job ?? job, said: (made?.said ?? []).filter(x => !x.startsWith('Everywhere the same')) };
        }), camera = a.from && a.to ? { from: xyz(a.from), to: xyz(a.to), fovDeg: 50 } : place || undefined;
        const { jpeg, failed } = await sideBySide(eyes, tries, { what: a.what, surface: a.surface, view: a.view, width: Math.max(a.width, 1500), height: Math.max(a.height, 1000), ...camera ? { look: camera } : {} });
        return { jpeg, text: ['Side by side; the job is as it was:', ...tries.map((t, n) => `${'ABCD'[n]}. ${t.title}.${t.said.length ? ` ${t.said.join(' ')}` : ''}`), ...failed.map(f => `Could not be laid out: ${f}.`), 'Colors are our own likeness: choose from real samples. To take one, call change_look with the same words; a joint is set on its layers with edit_job.'].join('\n') };
      }
      if (a.fired && a.keep) throw new ToolError('“fired” is only for looking: the client’s pictures keep the colors of the drawing.');
      const kiln = a.fired ? (await myKiln()).my : null, seen = await eyes.look(kiln ? writeJob(firedJob(tried(job), kiln)) : other ? writeJob(tried(job)) : text, { what: a.what, surface: a.surface, view: a.view, width: a.width, height: a.height, keep: a.keep, before: a.before, ...a.standard ? { ...STANDARD, look: standardLook(tried(job)), fine: true } : {}, ...a.from && a.to ? { look: { from: xyz(a.from), to: xyz(a.to), fovDeg: 50 } } : place ? { look: place } : {} });
      if (a.what !== 'drawing' && a.what !== 'boards' && a.what !== 'waterproofing' && a.what !== 'warming' && a.what !== 'floor' && job === was && !kiln && !a.leave_out) await client.setPicture(a.job, new Uint8Array(seen.jpeg)).catch(() => {}); // for the start page
      if (seen.picture) { const p = a.standard && job === was ? { ...seen.picture, made: sceneMark(job) } : a.light && job === was ? { ...seen.picture, made: sceneMark({ ...job, room: tried(job).room }) } : seen.picture; /* it shows the job, in a light of its own */ await change(a.job, was => ({ job: { ...was, pictures: [...was.pictures, { ...p, id: newId(p.id, was.pictures.map(x => x.id)) }] }, more: null })); }
      const camera = seen.look && ([seen.look.from, seen.look.to].map(p => `[${[p.x, p.y, p.z].map(n => `"${formatLength(n, job.units).replace('≈ ', '')}"`).join(', ')}]`));
      return { jpeg: seen.jpeg, text: [`${job.name}, ${a.before ? 'before (left) and the new design (right), from the same place' : a.what === '3d' ? '3D view' : a.what === 'boards' ? 'backer board' : a.what}${a.surface ? ` of ${job.surfaces.find(s => s.id === a.surface)!.name}` : ''}.`, ...kiln ? [`Shown as fired, not as drawn: ${firedWords(job, kiln)}`] : [], ...a.leave_out ? [`Left out of this picture only: ${a.leave_out.join(', ')}; the job is as it was.`] : [], ...camera ? [`Camera from ${camera[0]} to ${camera[1]}.`] : [], ...seen.failed.length ? [`Could not be laid out: ${seen.failed.join(', ')}.`] : [], ...a.what === 'picture' && unlit(other ? tried(job) : job) ? ['The room has no window and the job no lamps, so ceiling lamps were lit for this picture. “light” chooses another light.'] : [], ...seen.picture ? [`Put in the client’s presentation.${a.light ? ' The light is that of this picture only; the job keeps its own.' : ''}`] : []].join(' ') };
    }, true),

    tool('undo', 'Undo', 'Takes back your last change to a job, and again for the one before. With “version”, puts back an earlier version; without knowing one, set “list” to see them. With “version” and “surfaces”, only the tile of those surfaces goes back and all the rest stays: “keep the wall, but give me the floor of before”.', { job: jobId, version: z.string().optional(), surfaces: z.array(z.string()).min(1).optional().describe('Ids of surfaces whose tile goes back to that version; sizes, openings, trim and fixtures stay as they are now'), list: z.boolean().optional() }, async a => {
      const names = async () => { const all = await client.versions(a.job); if (!all.length) return 'There are no earlier versions yet.';
        // What the change after each version did, for the newest: one looks for “before it got calmer”, not for a time.
        const texts = [(await client.read(a.job)).text, ...await Promise.all(all.slice(0, 15).map(v => client.version(a.job, v.version).catch(() => null)))], jobs = texts.map(t => { try { return t === null ? null : readJob(t); } catch { return null; } });
        const did = (i: number): string => { const [now, was] = [jobs[i], jobs[i + 1]]; if (!now || !was) return ''; const all = describeChanges(was, now), some = all.slice(0, 2).join('; '); return all.length ? `: ${some.length > 160 ? `${some.slice(0, 160)}…` : some}${all.length > 2 ? `; and ${all.length - 2} more` : ''}` : ''; };
        return `Earlier versions, newest first. Each is the job as it was before the change named beside it, and going back to it takes away that change and all later ones:\n${all.slice(0, 30).map((v, i) => `- ${v.version}, before ${v.by === 'mcp' ? 'a change through MCP' : `a change by ${v.who.join(' and ') || 'the user'}`}${did(i)}`).join('\n')}${all.length > 30 ? `\nAnd ${plural(all.length - 30, 'older version')}, back to ${all.at(-1)!.version}. The name of a version is its time (UTC).` : ''}`; };
      const { rev } = await known(a.job);
      if (a.list) return { text: await names() };
      if (a.surfaces && !a.version) throw new ToolError(`Give the version whose tile these surfaces should have. ${await names()}`);
      const mine = done.get(a.job) ?? [], last = mine.at(-1);
      if (!a.version && !last) throw new ToolError(`You have changed nothing in this job since you connected. ${await names()}`);
      if (!a.version && last!.after !== rev) throw new ToolError(`The job was changed by someone else after your last change, and undoing yours would take that away too. To go back all the same, give a version. ${await names()}`);
      const old = readJob(a.version ? await client.version(a.job, a.version).catch(async e => { throw new ToolError(`${(e as Error).message} ${await names()}`); }) : last!.before);
      if (a.surfaces) { const { more, changes } = await change(a.job, was => { const { job, said } = tileBack(was, old, a.surfaces!); return { job, more: said }; }); return { text: [told(changes), ...more].join('\n') }; }
      // What a person wrote down since stays: the client's yes, their answers to change orders, payments.
      let opened = ''; // another design of the job was only opened: what was changed in the one before is another step
      const { changes, job: now } = await change(a.job, was => { if (!a.version && was.openChoice !== old.openChoice && was.choices?.length === old.choices?.length) opened = was.choices?.find(c => c.id === old.openChoice)?.name ?? 'the design before'; return { job: { ...old, history: was.history, ...sameWord(old, was) ? {} : { approvals: was.approvals, orders: was.orders, bills: was.bills }, /* and what is under way from a supplier */ ...a.version && was.supply?.some(o => o.sent) ? { supply: was.supply } : {} }, more: null }; });
      if (!a.version) {
        // What was before the undone change can be undone next.
        const { rev } = await client.read(a.job), rest = mine.slice(0, -1);
        done.set(a.job, rest.map((d, i) => i === rest.length - 1 ? { ...d, after: rev } : d));
      }
      const next = () => { const list = done.get(a.job) ?? [], before = list.at(-1)?.before; if (!before) return ' You have made no change before that.'; const all = describeChanges(readJob(before), now); return ` For the change before that, undo once more${all.length ? `: ${all.slice(0, 2).join('; ').slice(0, 200)}${all.length > 2 ? `; and ${all.length - 2} more` : ''}` : ''}.`; };
      return { text: `${told(changes)}${opened ? `\nOnly the opening of a design was taken back, so “${opened}” is open again.${next()}` : ''}` };
    }),

    tool('show_job', 'Show the job to the user', 'Shows the job in the app on the user’s screen, where every later change appears as you make it.', { job: jobId }, async a => {
      const { windows } = await client.show((await known(a.job), a.job));
      return { text: windows ? 'The app is open. It shows the job, or offers to if the user is working on something else.' : openApp(`#job=${a.job}`, 'Opened the app with this job.') };
    }),

    tool('closing_file', 'Closing file and site record', 'The end of a job: the file the client keeps (products with lot numbers, photos of each layer, water test, the makers’ system warranties and what they ask for, care by the makers’ pages, tile left for repairs). Says what is still missing, and which system warranty of Schluter, LATICRETE, Custom or MAPEI the chosen products are on the list of; ask that before buying too, since one other product can lose it. It also writes down what the user tells you: lot numbers, a water test, spare tile, points of the punch list, the day the work was finished, the contractor’s own warranty in their words. Record only what the user said happened, never what you expect. Photos are added by a person under On site. Without anything to write it only reads, and answers how this tile and grout are cleaned and what has to be sealed, at any time of a job. save_package puts the file into the job folder once the day the work was finished is there.', {
      job: jobId, lots: z.array(z.strictObject({ material: z.string().describe('Id or name of a material in the job'), lot: z.string().describe('As printed on the box or bag; empty takes it out') })).optional(),
      water_test: z.strictObject({ on: z.string().regex(/^\d{4}-\d\d-\d\d$/).describe('The day it was filled'), hours: z.number().min(0.1).max(1000).describe('How long it stood'), held: z.boolean().describe('Whether the water level held'), by: z.string().optional(), surface: z.string().optional().describe('Id of one surface; the whole shower when left out'), note: z.string().optional() }).optional(),
      spare: z.array(z.strictObject({ material: z.string(), amount: z.string().min(1).describe('In words: 6 pieces, half a box'), where: z.string().optional() })).optional().describe('Left with the client for repairs. Again for the same material replaces it'),
      punch: z.strictObject({ add: z.array(z.strictObject({ text: z.string().min(1), surface: z.string().optional() })).optional(), done: z.array(z.string()).optional().describe('Ids of points that are put right') }).optional(),
      finished: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional(), own_warranty: z.string().optional().describe('What the contractor promises, only in their own words; empty takes it out'),
    }, async a => {
      const { job: id, ...asked } = a, writes = Object.values(asked).some(v => v !== undefined), now = dayOf(new Date());
      const { job } = writes ? await change(id, was => {
        const material = (x: string) => { const m = was.materials.find(m => m.id === x) ?? was.materials.filter(m => m.name.toLowerCase() === x.toLowerCase())[0]; if (!m) throw new ToolError(`There is no material “${x}”. The job is made of: ${usedIn(was).map(m => `${m.id} (${m.name})`).join(', ')}.`); return m.id; };
        const surface = (x: string | undefined) => { if (x === undefined) return null; if (!was.surfaces.some(s => s.id === x)) throw new ToolError(`There is no surface “${x}”. There are: ${was.surfaces.map(s => s.id).join(', ')}.`); return x; };
        let site = was.site;
        for (const l of a.lots ?? []) site = withLot(site, material(l.material), l.lot, taken => newId('lot', taken));
        if (a.water_test) { const t = a.water_test; if (t.on > now) throw new ToolError(`${t.on} has not come yet. Record a water test only when it is done.`); site = { ...site, tests: [...site.tests ?? [], { id: newId('test', (site.tests ?? []).map(x => x.id)), surface: surface(t.surface), on: t.on, hours: t.hours, tight: t.held, by: t.by ?? '', note: t.note ?? '' }] }; }
        for (const x of a.spare ?? []) { const m = material(x.material), others = (site.spare ?? []).filter(y => y.material !== m); site = { ...site, spare: [...others, { id: newId('spare', others.map(y => y.id)), material: m, amount: x.amount.trim(), note: x.where ?? '' }] }; }
        for (const p of a.punch?.add ?? []) site = { ...site, punch: [...site.punch, { id: newId('point', site.punch.map(y => y.id)), surface: surface(p.surface), text: p.text.trim(), by: '', found: now, done: null }] };
        for (const d of a.punch?.done ?? []) { if (!site.punch.some(p => p.id === d)) throw new ToolError(`There is no point “${d}” on the punch list. ${site.punch.length ? `There are: ${site.punch.map(p => `${p.id} (${p.text})`).join(', ')}.` : 'It is empty.'}`); site = { ...site, punch: site.punch.map(p => p.id === d ? { ...p, done: p.done ?? now } : p) }; }
        if (a.finished !== undefined || a.own_warranty !== undefined) { if (a.finished && a.finished > now) throw new ToolError(`${a.finished} has not come yet.`); const end = { finished: a.finished ?? site.closing?.finished ?? null, promise: a.own_warranty ?? site.closing?.promise ?? '' }; site = { ...site, closing: end.finished || end.promise.trim() ? end : undefined }; }
        return { job: { ...was, site }, more: null };
      }) : { job: readJob((await known(id)).text) };
      const c = closingOf(job, catalog()), care = careLines(c.care); return { text: `${closed(job, c)}${care.length ? `\n\nHOW TO CLEAN IT AND WHAT TO SEAL, by the makers’ pages:\n${care.join('\n')}` : ''}` };
    }),

    tool('approval', 'Approval, and the finished book', 'The last part of a job, from “it looks good” to the PDF the user is left with. Without options it only reads: which steps are done, what is still open and what to ask the user for, whether the design as it is now is approved, and which books there are. Settle what you can and ask the user the rest in one go; whatever stays open is said on the page and in the book. Then tell the user in a few lines what they would approve (space, tile, fixtures, price, days, open points) and use “open”: it shows them a page with pictures, products, price and open points, and a button. Only a person can press it; you cannot approve, and must not claim that somebody did. Once they have, the app makes the book by itself from exactly that version, in less than a minute: a complete copy, and copies for client, installer and buyer. Call this again without options to hear that it is ready and where it is, and with “page” to see its pages. A later change of the design leaves that book as it is and out of date; ask for approval again, and the next book says what changed. Most clients decide at home: “paper” makes “For your approval”, a PDF of a few pages for the client alone, without costs or notes, with boxes to tick and a page to answer on. The app sends it to nobody; tell the user where it is, so that they can attach it to a text or an email. Without options you also hear which version was on the paper, whether the job changed since, and what the client answered, in their words. Only a person can write that answer down.', {
      job: jobId, open: z.boolean().optional().describe('Show the approval page to the user. Where no picture shows the design as it is now, it takes some from the 3D view first; for a realistic one use look, picture, with keep, before'),
      page: z.number().int().min(1).optional().describe('Return this page of the newest finished book as a picture'), copy: z.enum([...COPIES, 'paper']).default('complete').describe('Of which copy; paper is the one for the client at home'), book: z.number().int().min(1).optional().describe('An older book, or paper, by its number'),
      paper: z.boolean().optional().describe('Make “For your approval”, the paper for a client who decides at home, of the job as it is now. It takes up to a minute. Look at it with page and copy paper before the user sends it'),
      make: z.boolean().optional().describe('Make the book of an approved design that has none, or whose book went wrong'),
    }, async a => {
      let job = readJob((await known(a.job)).text); const c = catalog();
      if (a.page !== undefined) {
        const { issues, papers } = await client.books(a.job), ready = issues.filter(i => i.state === 'ready'), issue = a.book === undefined ? ready[0] : ready.find(i => i.number === a.book), file = issue?.files.find(f => f.copy === a.copy);
        const picture = async (name: string, pdf: Buffer, n: number) => {
          const { png } = await readPlan(name, pdf, n), { createCanvas, loadImage } = await import('@napi-rs/canvas'), whole = await loadImage(png), by = Math.min(1, 1600 / Math.max(whole.width, whole.height)), canvas = createCanvas(Math.round(whole.width * by), Math.round(whole.height * by));
          canvas.getContext('2d').drawImage(whole, 0, 0, canvas.width, canvas.height); return canvas.encode('jpeg', 85);
        };
        if (a.copy === 'paper') {
          const made = papers.filter(p => p.state === 'ready'), p = a.book === undefined ? made[0] : made.find(x => x.number === a.book);
          if (!p) throw new ToolError(made.length ? `There is no paper ${a.book}. There are: ${made.map(x => x.number).join(', ')}.` : papers[0]?.state === 'making' ? 'The paper is still being made. Ask again in half a minute.' : 'There is no paper for the client yet. Make it with “paper”.');
          if (a.page > p.pages) throw new ToolError(`This paper has ${plural(p.pages, 'page')}.`);
          return { text: `Paper ${p.number}, version ${p.version}, ${p.file}, page ${a.page} of ${p.pages}.`, jpeg: await picture(p.file, await papersAt(client, a.job).file(p), a.page) };
        }
        if (!issue || !file) throw new ToolError(ready.length ? `There is no finished book ${a.book}. There are: ${ready.map(i => i.number).join(', ')}.` : issues[0]?.state === 'making' ? 'The book is still being made. Ask again in half a minute.' : 'There is no finished book yet. It is made once a person has approved the design.');
        if (a.page > file.pages) throw new ToolError(`This copy has ${plural(file.pages, 'page')}.`);
        return { text: `Book ${issue.number}, ${file.name}, page ${a.page} of ${file.pages}.`, jpeg: await picture(file.name, await client.bookFile(a.job, issue.number, file.name), a.page) };
      }
      if (a.make) { try { await client.makeBook(a.job); } catch (e) { throw e instanceof Refused ? new ToolError(e.message) : e; } }
      if (a.paper) {
        try { const { number } = await papersAt(client, a.job).make(); for (let i = 0; i < 180 && (await client.books(a.job)).papers.some(p => p.number === number && p.state === 'making'); i++) await new Promise(done => setTimeout(done, 500)); }
        catch (e) { throw e instanceof Refused ? new ToolError(e.message) : e; }
      }
      const said = async (needs = bookNeeds(job, c)) => { const shelf = await client.books(a.job), last = shelf.papers.find(p => p.state === 'ready'); return `${approvalSaid(job, needs, shelf)}\n${papersSaid(job, shelf, last ? await papersAt(client, a.job).since(last.number) : [])}`; };
      if (!a.open) return { text: await said() };
      const needs = bookNeeds(job, c), stop = needs.filter(n => n.state === 'missing'); if (stop.length) throw new ToolError(`There is nothing to approve yet. ${stop.map(n => `${n.step}: ${n.text} Use ${n.tool}.`).join(' ')}`);
      if (!job.pictures.some(p => isCurrent(job, p))) {
        const { pictures } = await pictured(job, eyes);
        if (pictures !== job.pictures) job = (await change(a.job, was => ({ job: { ...was, pictures }, more: null }))).job;
      }
      const { windows } = await client.show(a.job, true);
      return { text: `${windows ? 'The app is open. It shows the approval page, or offers it when the user is working on something else.' : openApp(`#approve=${a.job}`, 'Opened the approval page.')} ${approvalNow(job) ? 'The design is approved already as it is.' : 'Only the user can press the button there. Call approval again after they say they did.'}\n\n${await said(needs)}` };
    }),

    tool('save_package', 'Save the job package', 'Takes about 15 to 30 seconds, longer with thousands of small tiles. Writes the finished papers of a job into its folder as PDF files, with the version of the job on every page and drawings to a true scale. First the whole job as one book (book.pdf: the picture with name and PO number, the design on one page, elevations, setting sequence, framing, base, build-up and corners, a dimensioned sheet for every surface, and a bill of materials with drawn quantity, waste and order; it holds costs and notes, so it is for the contractor alone) and its copies: book-client.pdf and book-installer.pdf without costs, markup or notes, and book-buyer.pdf with the bill of materials and its prices. Fixtures and glass are in the papers of their own, not in the book. Until the client’s approval of the design as it is now is recorded, every page of a book says “draft, not approved”. Then each part as a paper of its own: installer’s package with layout lines, cut lists and all straight cuts by size for the saw, the tear-out sheet of a renovation, the sheet of a floor that was looked at with floor_ready, backer board sheets, waterproofing sheets, the floor warming sheet, the work plan once it is started (work_plan), labels, buying list (also for a spreadsheet) the client’s presentation, the proposal once the job is priced (price_job), change orders, invoices, and the closing file once the work is finished (closing_file). With `language`, the sheets for the crew are written in Spanish as well, or in Spanish with the English beside it. Run check_job first.', { job: jobId, language: z.enum(['en', 'es', 'both']).optional().describe('Language of the sheets for the crew: en (the usual), es (Spanish), or both side by side. The English ones are always written too. Papers for the client and the buying list for the shop stay in English.'), model: z.boolean().optional().describe('true: only the room as a 3D file, room.glb, at its true size with tile, grout and fixtures as named parts and the saved views as cameras, for an architect’s, designer’s or client’s own program such as Blender. To look at, not to cut from. No papers are written with it') }, async a => {
      const job = readJob((await known(a.job)).text), day = new Date().toLocaleDateString('en-US', { dateStyle: 'long' });
      if (!job.layers.length) throw new ToolError('Nothing is laid in this job yet, so there is nothing to print.');
      if (a.model) {
        const m = await eyes.model(writeJob(job)), { folder } = await client.setFiles(a.job, 'package', [{ name: 'room.glb', base64: m.data.toString('base64') }]);
        return { text: `Saved in ${folder}: room.glb, ${(m.data.length / 1e6).toFixed(1)} MB, ${plural(m.meshes, 'part')}, ${m.cameras ? `${plural(m.cameras, 'saved view')} as cameras (a name that ends in “hide …” says which wall to hide to look in)` : 'no cameras, because the job has no saved views'}.${m.failed.length ? ` Left out, because it cannot be laid: ${m.failed.join(', ')}.` : ''}` };
      }
      const speech = a.language ?? 'en', left = new Set<string>(), papers = await papersOf(job, day, { catalog: catalog(), kiln: (await myKiln()).my, speech, left, proposal: () => proposal(job, day), shown: await pictured(job, eyes) });
      const files: FileIn[] = [], said: string[] = [];
      const printed = await Promise.all(papers.map(p => p.text === undefined ? client.pdf(p.html) : null));
      for (const [i, p] of papers.entries()) {
        if (p.text !== undefined) { files.push({ name: `${p.name}.csv`, text: p.text }); said.push(`${p.name}.csv`); continue; }
        const pdf = printed[i]!, n = pagesIn(pdf); files.push({ name: `${p.name}.pdf`, base64: pdf.toString('base64') }); said.push(`${p.name}.pdf (${plural(n, 'page')})`);
      }
      const { folder } = await client.setFiles(a.job, 'package', files);
      return { text: `Saved in ${folder}, version ${versionOf(job)}: ${said.join(', ')}.${tapeFirst(job) ? `\nTO SETTLE: ${tapeFirst(job)}` : ''}${speech === 'en' ? '' : `\nThe Spanish was made by the app from a phrase book; no Spanish-speaking tile setter has read it yet, and the sheets say so.${left.size ? ` Still in English: ${[...left].slice(0, 12).join(' | ')}${left.size > 12 ? ` and ${left.size - 12} more` : ''}.` : ''}`}\n\n${checked(job)}` };
    }),
  ];
}
