// The finished samples that come with the app: on the start page and in the gallery.
import herringbonePicture from '../assets/samples/herringbone-shower.webp';
import emeraldPicture from '../assets/samples/emerald-shower.webp';
import greenToWhitePicture from '../assets/samples/green-to-white-shower.webp';
import deepPicture from '../assets/samples/deep-water-shower.webp';
import whiteStarPicture from '../assets/samples/white-star-tub.webp';
import greenPicture from '../assets/samples/green-kitchen.webp';
import cubePicture from '../assets/samples/cube-kitchen.webp';
import curtainPicture from '../assets/samples/curtain-powder-room.webp';
import stringPicture from '../assets/samples/golden-string-bar.webp';
import ringsPicture from '../assets/samples/tree-ring-tub.webp';
import starPicture from '../assets/samples/star-entry.webp';
import backsplashPicture from '../assets/samples/kitchen-backsplash.webp';
import entrywayPicture from '../assets/samples/entryway.webp';
import hillCountryPicture from '../assets/samples/hill-country-shower.webp';
import cornerPicture from '../assets/samples/corner-shower.webp';
import paintedPicture from '../assets/samples/painted-kitchen.webp';
import marblePicture from '../assets/samples/marble-bathroom.webp';
import barPicture from '../assets/samples/restaurant-bar.webp';
import rosesPicture from '../assets/samples/rose-wall-bath.webp';
import muralPicture from '../assets/samples/mural-wall.webp';
import mosaicPicture from '../assets/samples/mosaic-panel.webp';
import showerPicture from '../assets/samples/walk-in-shower.webp';
import { readJob, type Job } from '../core/job.ts';

/** The sample jobs are only read when one is opened, so that they do not hold up the start page. */
const FILES = import.meta.glob<string>('../../samples/*.json', { query: '?raw', import: 'default' });
export type Sample = { file: string; picture: string; name: string; /** As “Open the … sample” says it. */ button: string; words: string };
/** Whole rooms of tile one can buy, each made from one idea. */
export const ROOMS: Sample[] = [
  { file: 'emerald-shower', picture: emeraldPicture, name: 'Emerald shower', button: 'emerald shower', words: 'Hand-cut emerald zellige, pale marble, solid brass. Riad Tile New Wave, 2 x 6' },
  { file: 'white-star-tub', picture: whiteStarPicture, name: 'White star tub', button: 'white star tub', words: 'White star and cross drawn by clay grout, a clay floor, brass. Marazzi Constellaire' },
  { file: 'green-to-white-shower', picture: greenToWhitePicture, name: 'Green to white shower', button: 'green to white shower', words: 'Deep green thins through sage into warm white, higher by the bench. Daltile Remedy, 2 x 10' },
  { file: 'green-kitchen', picture: greenPicture, name: 'Green kitchen', button: 'green kitchen', words: 'One green glaze in small pickets, white oak and brass. Daltile Miramo, 2 x 5' },
  { file: 'deep-water-shower', picture: deepPicture, name: 'Deep water shower', button: 'deep water shower', words: 'Navy rises to cream in one inch mosaic, tone by tone. Daltile Keystones' },
  { file: 'herringbone-shower', picture: herringbonePicture, name: 'Petrol shower', button: 'petrol herringbone shower', words: 'One glaze, one pattern, brass. Marazzi Zellige Neo, 3 x 12' },
];
export const SAMPLES: Sample[] = [
  { file: 'hill-country-shower', picture: hillCountryPicture, name: 'Hill Country shower', button: 'Hill Country shower', words: 'Real tile, bronze fixtures and glass, all with item numbers' },
  { file: 'marble-bathroom', picture: marblePicture, name: 'Marble bathroom', button: 'marble bathroom', words: 'Calacatta look walls, a black and white floor, black fixtures, all with item numbers' },
  { file: 'painted-kitchen', picture: paintedPicture, name: 'Painted kitchen', button: 'painted kitchen', words: 'A lemon tree painted on tile for your own kiln, with firings, days and cost' },
  { file: 'corner-shower', picture: cornerPicture, name: 'Corner shower', button: 'corner shower', words: 'Stone fronds that open from the corner over the drain, with curb and niche to match' },
  { file: 'restaurant-bar', picture: barPicture, name: 'Restaurant bar', button: 'restaurant bar', words: 'Green glaze in herringbone, a bar front of whole tile' },
  { file: 'rose-wall-bath', picture: rosesPicture, name: 'Rose wall bath', button: 'rose wall bath', words: 'Opus sectile roses in veined marble, floor to ceiling behind the tub' },
  { file: 'mural-wall', picture: muralPicture, name: 'Mural wall', button: 'mural wall', words: 'Magnolia and moon in waterjet stone, framed by a border' },
  { file: 'walk-in-shower', picture: showerPicture, name: 'Walk-in shower', button: 'walk-in shower', words: 'Sloped pan, linear drain, bench, niche' },
  { file: 'entryway', picture: entrywayPicture, name: 'Entryway floor', button: 'entryway floor', words: 'Octagons, vine border, medallion' },
  { file: 'kitchen-backsplash', picture: backsplashPicture, name: 'Kitchen backsplash', button: 'kitchen backsplash', words: 'Brick bond, herringbone panel, outlets' },
  { file: 'mosaic-panel', picture: mosaicPicture, name: 'Mosaic panel', button: 'mosaic panel', words: 'Cut stone chips in shaded colors' },
  { file: 'golden-string-bar', picture: stringPicture, name: 'Whisky bar', button: 'whisky bar', words: 'Seven strings swing in gold on black, from fine to bold. Daltile Color Wheel penny rounds' },
  { file: 'cube-kitchen', picture: cubePicture, name: 'Cube kitchen', button: 'cube kitchen', words: 'Blue cubes turn white along one sweep, toward the window. Daltile Color Wheel, 2 x 3' },
  { file: 'star-entry', picture: starPicture, name: 'Entry of stars', button: 'entry of stars', words: 'A carpet of clay stars in an ochre frame. Marazzi Constellaire star and cross' },
  { file: 'curtain-powder-room', picture: curtainPicture, name: 'Powder room', button: 'curtain powder room', words: 'A curtain of ochre lines parts round the mirror. Marazzi Cotto Revival, 1 x 6' },
  { file: 'tree-ring-tub', picture: ringsPicture, name: 'Tree ring tub', button: 'tree ring tub', words: 'The rings of an old tree, one of them a dry year. Daltile hexagons, 1 in' },
];
export const sampleJob = async (file: string): Promise<Job> => readJob(await FILES[`../../samples/${file}.json`]());
