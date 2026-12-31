// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What may stand in the content files of template/climates and template/railways. Lengths are metres at full size unless a word says otherwise.
// `about` explains a thing to people and may stand in any object, so it is not repeated here. Only the type checker reads this file.
// Files from players are checked when they are read, by web/view/land/climate.js and tools/lib/template.mjs.

/** From the least to the most. */
export type Range = [least: number, most: number];
/** One number, or any number between two. */
export type Spread = number | Range;
/** "#rrggbb" */
export type Hex = string;
/** Factors for red, green and blue. 1 leaves the picture of a surface as it is. */
export type Tone = [red: number, green: number, blue: number];
/** Hue, saturation and light, each from 0 to 1. */
export type Hsl = [hue: number, saturation: number, light: number];
/** Names, and how often each comes beside the others: { "gum": 2, "palm": 1 } has two gums for each palm. */
export type Mix = Record<string, number>;

/** Shifts the colour of a plant. Each from 0 to 1. */
export interface Tint {
  hue: Spread;
  saturation: Spread;
  light: Spread;
}

// --- trees ---

interface TreeSizes {
  /** Decides the chances in its shape. Another seed is another tree. */
  seed: number;
  height: number;
  /** Radius of the trunk. */
  trunk: number;
  leaves: 'leaves' | 'fronds' | 'palm' | 'banana';
}
export interface LimbTree extends TreeSizes {
  form: 'limbs';
  /** How many limbs climb from the trunk, and how far they reach. */
  limbs: number;
  reach: number;
  /** The size of a spray of leaves, and how many there are. */
  spray: number;
  sprays: number;
  /** Whether the leaves hang. */
  droop?: boolean;
}
export interface PalmTree extends TreeSizes {
  form: 'palm';
  fronds: number;
  /** Length and width of a frond. */
  long: number;
  wide: number;
  /** How far the top stands from above the foot. */
  lean: number;
  /** How steeply the fronds rise, and how far they bend down again. */
  rise: number;
  droop: number;
}
/** `form` tells which one it is. */
export type Tree = LimbTree | PalmTree;

// --- what grows where ---

/** Which trees, how large beside their own height, and in which shades. */
export interface Stand {
  mix: Mix;
  size: Spread;
  tint: Tint;
  /** For trees of the mix that differ from the rest. */
  sizes?: Record<string, Spread>;
  tints?: Record<string, Tint[]>;
  /** Radians that a tree may stand off upright. */
  lean?: number;
}
interface Growing extends Stand {
  /** Metres that stay free beside the track. */
  margin: number;
  /** Letters of the land cover that it grows on, where a map gives it: see web/view/land/cover.js. */
  on?: string;
}
/** Trees in clumps, `count` tried in each square of ground. */
export interface WoodRule extends Growing {
  rule: 'wood';
  count: number;
  /** From -1 to 1: how thick the wood must be for a tree to stand. */
  thicket: Spread;
}
/** Trees that somebody planted, `spacing` apart. */
export interface RowsRule extends Growing {
  rule: 'rows';
  spacing: number;
  /** Share of the places that stay empty. */
  missing: number;
}
/** Plants near the track: where people live, or at the edge of a forest. */
export interface HomesRule extends Growing {
  rule: 'homes';
  count: number;
  /** Metres from the track. */
  within: number;
}
/** Trees around the houses of farms. */
export interface ShelterRule extends Growing {
  rule: 'shelter';
  /** For each house. */
  count: Spread;
  /** Metres from the house. */
  within: Spread;
}
/** Trees close around the houses of a village. */
export interface YardsRule extends Growing {
  rule: 'yards';
  /** For each house. */
  count: Spread;
  /** Metres from its walls. */
  within: Spread;
}
export type TownRole = 'palm' | 'street' | 'garden';
/** Trees of a town, by where they stand. */
export interface StreetsRule {
  rule: 'streets';
  margin: number;
  lean?: number;
  roles: Record<TownRole, Stand>;
}
/** `rule` tells which one it is, and with it which other words must be there. */
export type GrowthRule = WoodRule | RowsRule | HomesRule | ShelterRule | StreetsRule | YardsRule;

/** Small plants and stones from the common stock. */
export interface Undergrowth {
  /** In each square of ground. */
  count: number;
  margin: number;
  size: Spread;
  tint?: Tint;
  /** From -1 to 1: how thick the wood must be. Without the word it grows anywhere. */
  wooded?: number;
  /** Whether it also grows beside water. */
  damp?: boolean;
  /** Share of the squares that have any. */
  chance?: number;
}
export type UndergrowthName = 'shrub' | 'fern' | 'rocks' | 'stump' | 'log';

// --- farms, herds and towns ---

/** The body of an animal. */
export interface Animal {
  /** Of the shoulder. */
  height: number;
  long: number;
  wide: number;
  /** Share of the height that lies below the belly. */
  leg: number;
  neck: number;
  head: number;
  /** Radians: how high it holds its neck when it looks up. */
  lift: number;
  coat: Hex;
  face: Hex;
  legs: Hex;
  chest?: Hex;
  nose?: Hex;
  /** How thick the bones of its legs are, and how long its tail, as shares of the height. */
  bone?: number;
  tail?: number;
  /** Depth of a fleece. */
  wool?: number;
}
export interface Herd {
  /** A name in `animals`. */
  animal: string;
  count: Range;
  /** Metres from the middle of the herd. */
  spread: number;
}
export interface Herds {
  /** On a square kilometre. */
  count: number;
  kinds: Herd[];
}
export interface Dams {
  /** On a square kilometre. */
  count: number;
  /** Metres from the middle to the shore. */
  size: Range;
}
export interface Farms {
  /** On a square kilometre: those with a house, and sheds that stand alone. */
  homes: number;
  sheds: number;
  /** How many buildings a home has, and how often: { "1": 23, "2": 24 }. */
  buildings: Mix;
  /** Metres from the track to look at. */
  within: number;
  /** The steepest ground to build on: 0.09 rises 9 m in 100 m. */
  rise: number;
  dams: Dams;
  herds: Herds;
  /** Paints to choose from. One that stands twice is chosen twice as often. */
  walls: Hex[];
  renders: Hex[];
  trims: Hex[];
  roofs: Hex[];
  /** Share of the roofs that are rusty. */
  rust: { sheds: number; homes: number };
  /** Draws farms to the stations: how many times likelier one is there, and how many metres away that has mostly worn off. */
  gather?: { times: number; metres: number };
}

/** A small town behind a station. */
export interface Town {
  /** The names of its stations. */
  at: string[];
  /** Metres along the line from the middle of the platform to the main street. */
  along: number;
}

/** How the houses of a real place are painted. The map says where they stand. */
export interface Village {
  /** Share of the roofs that have clay tiles, and not iron. */
  tiled: number;
  walls: Hex[];
  trims: Hex[];
  doors: Hex[];
  shutters: Hex[];
  boards: Hex[];
  plinth: Hex;
  tiles: Hex[];
  irons: Hex[];
  mosques: { walls: Hex[]; domes: Hex[] };
}
/** How rice looks at one stage of its year. */
export interface RiceLook {
  ground: [dry: number, bare: number, light: number];
  /** Whether it stands under water. */
  water?: boolean;
  /** high: metres. */
  plants?: { high: number; hue: number; saturation: number; light: number };
}
export interface Rice {
  /** Metres of one plot. */
  size: [across: number, along: number];
  /** Degrees by which all plots are turned. */
  heading: number;
  /** Metres from the track. */
  within: number;
  /** How many plots across and along are planted at one time. */
  together: [across: number, along: number];
  /** Fields that no map shows: share of the land, metres from the track, and metres from the next house. */
  besideLine?: { share: number; within: number; houses: Range };
  /** How often each stage is met. */
  stages: Mix;
  looks: Record<string, RiceLook>;
}

/** The strip between the track and the railway's fence. */
export interface Verge {
  /** Metres from the track. */
  fence: number;
  /** How much more grass there is, and how high, beside common grass. */
  thick: number;
  height: number;
  /** Share of the plants that stand tall. */
  stalks: number;
  /** Metres from the track, and metres between the poles. */
  telegraph: { away: number; every: number };
  /** Metres from the track. */
  road: number;
}
/** Beyond the fence, where stock grazes. */
export interface Paddock {
  /** Share that turns to straw. */
  drought: number;
  /** Of the grass, beside grass that nobody grazes. */
  height: number;
  /** Share of the plants. */
  flowers: number;
}

// --- a landscape ---

/**
 * A landscape in full, with all that it is `like`. A word with `| null` may be null, which says "this landscape has none", where the one that
 * it is like has some. That differs from a word left out, which says "as in the other one".
 */
export interface Climate {
  /** What a player may choose. Without the word it is always clear. */
  weather?: ('clear' | 'rain' | 'snow')[];
  ground: {
    grass: Tone;
    straw: Tone;
    soil: Tone;
    /** Share of the grass that dry places turn to straw. */
    drought: number;
  };
  hills: { bush: Hex; open: Hex };
  /** Metres that the hills rise and fall, and that the land lies above the line on average. */
  relief?: { hills: number; above: number } | null;
  grass: {
    fresh: Hsl;
    dried: Hsl;
    /** 0 to 1: how much single blades dry. */
    wilting: number;
    tall: { hue: Range; saturation: number; light: number };
  };
  verge?: Verge | null;
  paddock?: Paddock | null;
  trees: Record<string, Tree>;
  growth: GrowthRule[];
  undergrowth: Partial<Record<UndergrowthName, Undergrowth>>;
  farms?: Farms | null;
  /** By name, for the herds. */
  animals?: Record<string, Animal> | null;
  town?: Town | null;
  village?: Village | null;
  rice?: Rice | null;
}

/**
 * A description that nobody has checked yet: each word may be missing, at any depth. A file that is `like` another one is such a draft,
 * because it holds only what differs.
 */
export type Draft<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [Word in keyof T]?: Draft<T[Word]> }
    : T;

/** The words with which a description names another one of its kind. */
export interface Like {
  like?: string;
  about?: string;
}
export type ClimateFile = Draft<Climate> & Like;

// --- a railway ---

export type Side = 'left' | 'right';
/** Something built around the track. */
export interface FeatureOptions {
  /** How high the ground stands over the track of a tunnel. */
  hill?: number;
  /** Whether water runs under a bridge, degrees between track and valley, and how deep it is. */
  water?: boolean;
  angle?: number;
  depth?: number;
  /** Of a shed. */
  length?: number;
}
/** Short pieces of track. radius: more than 0 turns right, less turns left, and 0 is straight. grade: 0.01 climbs 1 m in 100 m. */
export type Pieces = [length: number, radius: number, grade: number][];
/** One part of a measured line. `kind` tells which one it is. */
export type SurveyPart =
  | { kind: 'track' | 'crossing'; pieces: Pieces }
  | { kind: 'bridge' | 'tunnel'; pieces: Pieces; depth: number }
  | { kind: 'station'; name: string; length: number }
  /** length: of the platform. loop: of the second track. */
  | { kind: 'loop'; name: string; length: number; loop: number };
/** What stands around a real line, where a map says it. */
export interface Surroundings {
  /** heading: degrees of the longer side. long, deep: metres. */
  houses: [x: number, z: number, heading: number, long: number, deep: number][];
  roads: { kind: 'main' | 'lane' | 'path'; points: [x: number, z: number][] }[];
  /** Letters of the land cover with how often each repeats: "t120b3". On the grid of the heights. */
  cover: string;
}
/** What tools/import-place.mjs measured, in template/surveys. */
export interface Survey {
  origin: Sizes['origin'];
  parts: SurveyPart[];
  /** Heights on a grid: `step` between them, row by row. */
  terrain: { x: number; z: number; step: number; columns: number; rows: number; heights: number[] };
  sources: { name: string; licence: string }[];
  around?: Surroundings;
}
/** A real place, in template/places. */
export type Place = Pick<Sizes, 'pieceLength' | 'gradeStep' | 'turnout'>;

/** Descriptions that have no type of their own yet. */
export type Untyped = Record<string, unknown> & Like;

/** All files of some template folders, by kind and then by name. */
export interface Library {
  railways: Record<string, RailwayFile>;
  climates: Record<string, ClimateFile>;
  surveys: Record<string, Survey>;
  places: Record<string, Place>;
  vehicles: Record<string, Untyped>;
  couplings: Record<string, Untyped>;
  looks: Record<string, Untyped>;
  sounds: Record<string, Untyped>;
}

/** One step of laying track. The first word tells which step it is, and what the numbers after it mean. */
export type Step =
  | [step: 'straight', length: number, grade?: number]
  | [step: 'curve', radius: number, degrees: number, grade?: number]
  | [step: 'level']
  | [step: 'station', name: string, length: number, side?: Side]
  | [step: 'passingLoop', name: string, platform: number, options?: { length: number }]
  | [step: 'yard', name: string, tracks: [length: number, side: Side][]]
  | [step: 'signal', towards: 'forward' | 'backward']
  | [
      step: 'feature',
      type: 'tunnel' | 'bridge' | 'viaduct' | 'footcrossing' | 'crossing',
      steps: Step[],
      options?: FeatureOptions,
    ]
  | [
      step: 'beside',
      type: 'signalbox' | 'silos' | 'shed' | 'picnic',
      right: number,
      options?: FeatureOptions,
    ];

export interface TrainFile {
  id: string;
  label: string;
  name: string;
  /** The folder of its vehicles, in the words of Open Rails. */
  set: string;
  speedKmh: number;
  /** Names of vehicles, from the front. `times` stands for so many of the same. */
  vehicles: (string | { vehicle: string; times: number })[];
}

export interface TimetableFile {
  id: string;
  name: string;
  about?: string;
  trains: {
    name: string;
    briefing?: string;
    /** The id of a train of this railway. */
    train: string;
    path: string;
    /** "09:30" */
    start: string;
    /** Station by name: "09:34-09:35", or "09:46" at the end. */
    stops?: Record<string, string>;
  }[];
}

/** What a railway is laid out with. A real place brings some of these from its survey. */
export interface Sizes {
  /** Where the line begins, and degrees clockwise from north. */
  origin: { x: number; y: number; z: number; heading: number };
  /** Longest single piece of track. */
  pieceLength: number;
  /** Most that the slope may change between two pieces. */
  gradeStep: number;
  /** `angle` in degrees. */
  turnout: { spacing: number; radius: number; angle: number };
}
interface RailwayWords {
  id: string;
  name: string;
  note?: string;
  about: string;
  description: string;
  /** Its place in the list of the first screen. */
  place?: number;
  /** Between the rails. */
  gauge: number;
  /** Kilometres an hour. */
  speedKmh: number;
  /** A landscape by name, or what differs from one. */
  climate: string | ClimateFile;
  /** Names of the two ends. */
  firstName: string;
  lastName: string;
  /** From each end to the front of a waiting train. */
  trainStart: number;
  /** The tile of Open Rails that the origin lies in. */
  tile: { x: number; z: number };
  signalOffset: number;
  /** Room that a passing train needs. */
  trainWidth: number;
  /** Straight track after each switch of a yard. */
  yardGap: number;
  trains: TrainFile[];
  timetables?: TimetableFile[];
}
/** An invented railway says how its track is laid. */
export interface InventedRailway extends RailwayWords, Sizes {
  track: Step[];
  survey?: undefined;
}
/** A real one names its survey in template/surveys, and the sizes come from template/places. */
export interface MeasuredRailway extends RailwayWords {
  survey: string;
  track?: undefined;
}
export type RailwayFile = InventedRailway | MeasuredRailway;
