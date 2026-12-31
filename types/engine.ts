// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What passes between the page, its worker and the engine. Names, types and units are those of src/Engine/ and of
// src/Hosts/Browser/Program.cs. Only the type checker reads this file: the browser never sees it. docs/design/10-types.md explains it.

/** East, up and south of the place where the train began, in metres. */
export type Point = [x: number, y: number, z: number];

/** The numbers at the start of State(), by name: StateReport.StateFields. Pressures are above that of the air outside. */
export interface StateNumbers {
  /** Seconds since midnight. */
  time: number;
  /** Metres a second. Less than nothing when the engine moves backwards. */
  speed: number;
  /** Percent, 0 to 100. */
  throttle: number;
  /** 1 forwards, 0 neutral, -1 backwards. */
  reverser: number;
  /** Percent: 0 released, 100 full service, 110 emergency. */
  trainBrake: number;
  /** Percent, 0 to 100. */
  engineBrake: number;
  /** Pascals, at the driven engine. */
  brakePipe: number;
  /** Pascals, at the driven engine. */
  brakeCylinder: number;
  /** Newtons: the pull of the driven engine. */
  force: number;
  /** Percent: 1 climbs 1 m in 100 m. */
  gradient: number;
  /** Metres a second. */
  speedLimit: number;
  /** Metres since the start. */
  distance: number;
  /** The aspect of the next signal: 0 and 1 stop, 2 to 5 caution, 6 and more clear. -1 without a signal ahead. */
  signalAspect: number;
  /** Metres to the next signal, or -1. */
  signalDistance: number;
  /** Turns a minute of the diesel engine, or 0. */
  engineSpeed: number;
  /** Goes up by one whenever the vehicles have changed. Then a new roster follows. */
  rosterVersion: number;
  /** Pascals. 0 without a boiler, as are the next four. */
  boilerPressure: number;
  /** Pascals: the most that the boiler may hold. */
  boilerLimit: number;
  /** Share of the glass, 0 to 1. */
  waterLevel: number;
  /** Share of the ideal fire: 1 is just right. */
  fire: number;
  /** Percent of the stroke. Less than nothing for running backwards. */
  cutoff: number;
  /** Pascals, or -1 for a train without air brakes, as are the next three. */
  equalizing: number;
  /** Pascals in the brake pipe of the last vehicle. */
  pipeRear: number;
  /** Pascals. */
  mainReservoir: number;
  /** Cubic metres a second into the brake pipe. */
  pipeFlow: number;
}

/** The numbers of each vehicle, by name: StateReport.VehicleFields. */
export interface VehicleNumbers {
  /** Metres: the place of the vehicle, as in Point. */
  x: number;
  y: number;
  z: number;
  /** How the vehicle is turned, as a quaternion. */
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  /** Metres that its wheels have rolled. */
  travelled: number;
  /** 0 to 1: how much smoke or steam leaves the chimney. */
  exhaust: number;
  /** 0 to 1: how dark it is. */
  darkness: number;
  /** 0 or 1. */
  safetyValve: number;
  /** 0 to 1. */
  cylinderCocks: number;
  /** Metres a second. */
  speed: number;
  /** Turns a minute of its diesel engine, or 0. */
  revs: number;
  /** Newtons. */
  pull: number;
  /** Pascals in the brake cylinder. */
  brake: number;
  /** 1 while the compressor runs. */
  compressor: number;
}

export type StateField = keyof StateNumbers;
export type VehicleField = keyof VehicleNumbers;

/** A moment of the drive, as Engine.sample() gives it to the picture and the sound. */
export interface State extends StateNumbers {
  /** The numbers of all vehicles, one vehicle after the other, in the order of the roster. */
  vehicles: Float64Array;
  /** How many numbers each vehicle has. */
  vehicleSize: number;
  /** What each of them is. */
  vehicleFields: VehicleField[];
}

/** What a player chose: SessionOptions.FromJson. File names have no folder and no ending, except that of a timetable. */
export interface SessionOptions {
  route: string;
  path?: string;
  consist?: string;
  activity?: string;
  timetable?: string;
  /** "description of the table:name of the train" */
  timetableTrain?: string;
  /** "09:30" */
  time?: string;
  /** 0 spring, 1 summer, 2 autumn, 3 winter. */
  season?: number;
  /** 0 clear, 1 snow, 2 rain. */
  weather?: number;
  /** Settings of Open Rails by its own names, where they differ from the usual. */
  settings?: Record<string, string | number | boolean>;
}

/** What a driver can do, and what `value` means for each: DriverCommands.Command. */
export interface Commands {
  /** Percent, 0 to 100. */
  throttle: number;
  /** Percent: up to 100 is service braking, and more is the emergency position. */
  trainBrake: number;
  /** Percent, 0 to 100. */
  engineBrake: number;
  /** More than 0 forwards, 0 neutral, less than 0 backwards. */
  reverser: number;
  /** 0 off, anything else on. The same holds for the next two. */
  horn: number;
  sander: number;
  cylinderCocks: number;
  /** Percent of the stroke, less than nothing for running backwards. */
  cutoff: number;
  /** The value means nothing here, as with the next one and the alerter. */
  switchAhead: number;
  switchBehind: number;
  /** Less than 0 asks for the signal behind. */
  signalPermission: number;
  alerter: number;
}
export type CommandName = keyof Commands;

/** One thing that the driver did: how many steps were done before, what, and how much. */
export type CommandNote = [step: number, name: CommandName, value: number];

/** A drive to repeat. */
export interface Replay {
  commands: CommandNote[];
  /** The number of the step where it ends. */
  steps: number;
}

export interface Platform {
  station: string;
  name: string;
  /** Seen from `from` towards `to`. */
  side: 'left' | 'right';
  from: Point;
  to: Point;
}

/** One end of a part of the track. */
export interface TrackEnd {
  part: number;
  end: 'start' | 'end';
}

export interface Switch {
  at: Point;
  /** Metres. */
  clearance: number;
  stems: TrackEnd[];
  branches: TrackEnd[];
}

export interface Signal {
  at: Point;
  /** Radians, clockwise from north. */
  heading: number;
}

/** What stays the same during a drive, as RailwayReport.cs writes it. */
export interface RailwayReport {
  interfaceVersion: number;
  name: string;
  /** Metres between the rails. */
  gauge: number;
  /** Metres from the line of the track to the top of the rail. */
  railTop: number;
  /** How many parts TrackPart can be asked for. */
  trackParts: number;
  skippedScripts: number;
  platforms: Platform[];
  /** The Open Rails tile, and metres in it, that all places are measured from. */
  origin: { tileX: number; tileZ: number; x: number; z: number };
  switches: Switch[];
  signals: Signal[];
}

/** The railway as the page gets it: what the engine wrote, and what the worker adds. */
export interface Railway extends RailwayReport {
  /** Each part of the track with a length, as x, y, z, x, y, z, ... in metres. */
  track: Float64Array[];
  /** Where a part, by its own number, stands in `track`. */
  trackIndex: Record<number, number>;
  /** trackbed-scenery.json. A route that was not made with our tools has none. */
  scenery?: unknown;
  stateFields: StateField[];
  vehicleFields: VehicleField[];
  soundFields: string[];
  instruments: Instrument[];
}

/** One instrument of a cab that came with an engine: src/Engine/Cab.cs. Places are on a picture of 640 by 480. */
export type Instrument = InstrumentPlace &
  (
    | { kind: 'dial'; turn: [from: number, to: number, centre: number, direction: number] }
    | { kind: 'fire' }
    | {
        kind: 'gauge';
        lie: [orientation: number, direction: number];
        area: Box;
        above: Colour;
        below: Colour;
      }
    | {
        kind: 'clock' | 'digital';
        /** Leading zeros, accuracy, accuracy switch, justification, font size, font style, rotation. */
        digits: number[];
        above: Colour;
        below: Colour;
      }
    | { kind: 'frames'; sheet: [frames: number, across: number, down: number] }
    | { kind: 'other' }
  );
interface InstrumentPlace {
  /** What it shows, in the words of Open Rails. */
  type: string;
  picture: string;
  box: Box;
  range: [least: number, most: number];
  style: string;
  view: number;
}
type Box = [x: number, y: number, width: number, height: number];
/** Red, green, blue and opacity, 0 to 255. */
type Colour = [r: number, g: number, b: number, a: number];

/** Where somebody looks out from. */
export interface Eye {
  at: Point;
  /** Degrees: down, to the side, over. */
  way: Point;
  picture?: string;
}

/** One vehicle, as VehicleReport.cs describes it. */
export interface VehicleReport {
  /** Whether it belongs to the player's train. */
  player: boolean;
  /** Whether it is the engine that the player drives. */
  driven: boolean;
  /** The number of its train. */
  train: number;
  /** The name of its file, in small letters. */
  name: string;
  power: 'steam' | 'diesel' | 'electric' | 'none';
  /** "engine", or the kind of wagon in the words of Open Rails. */
  kind: string;
  /** Metres. */
  length: number;
  width: number;
  height: number;
  /** Kilograms. */
  mass: number;
  /** Newtons. 0 for a wagon. */
  maxForce: number;
  /** Metres. */
  wheelRadius: number;
  /** Turns a minute, idle and at most. Only for a diesel. */
  revs?: [idle: number, most: number];
  /** Only for a diesel. */
  watts?: number;
  /** The places of the power lever, from 0 to 1. Left out for a lever that slides. */
  notches?: number[];
  /** Whether it stands the other way round in its train. */
  flipped: boolean;
  /** Paths of the sound files that its own file names. */
  sounds?: string[];
  shapes?: { shape: string; at: Point; turned: boolean }[];
  inside?: string;
  lights?: Lamp[];
  seat?: Eye;
  cab?: Eye;
}

export interface Lamp {
  cone: boolean;
  at: Point;
  colour: Colour;
  /** Metres. */
  radius: number;
  /** Degrees, as the next two. */
  angle: number;
  way: number;
  rise: number;
  /** Sets of conditions by the numbers of Open Rails: headlight, unit, control, time of day, coupling. One that holds is enough. */
  when: [number, number, number, number, number][];
}

/** A vehicle with what lies beside its file: web/beside.js. */
export type RosterVehicle<Vehicle = VehicleReport> = Vehicle & {
  /** Checked by web/voices.js when it is used. */
  sound?: unknown;
  /** Checked by web/view/vehicle/format.js when it is used. */
  look?: unknown;
};

/** ForcesReport.cs: what the player's train is doing. Motive and gravity forces push it on when they are more than nothing. */
export interface Details {
  /** The mode of signalling, in the words of Open Rails. */
  control: string;
  train: {
    /** Kilograms. */
    mass: number;
    /** Metres. */
    length: number;
    /** Metres a second. */
    speed: number;
    /** Metres a second, each second. */
    acceleration: number;
    /** Newtons, as all that follow. */
    motive: number;
    rolling: number;
    gravity: number;
    curve: number;
    tunnel: number;
    wind: number;
    brake: number;
  };
  wheels?: {
    /** Newtons on the driven axles. */
    adhesiveWeight: number;
    /** Share of the weight that the wheels can pull with. */
    adhesion: number;
    /** Metres a second. */
    slipSpeed: number;
    /** 1 while they slip. */
    slipping: number;
  };
  diesel?: {
    /** Turns a minute. */
    speed: number;
    /** Watts. */
    power: number;
    /** Litres. */
    fuel: number;
  };
  steam?: {
    /** Pascals. */
    pressure: number;
    limit: number;
    /** Share of the glass, 0 to 1. */
    glass: number;
    /** Kilograms. */
    fire: number;
    /** Share of the stroke, -1 to 1. */
    cutoff: number;
    /** Pascals, as the next one. */
    chest: number;
    meanPressure: number;
  };
  vehicles: {
    name: string;
    /** Kilograms. */
    mass: number;
    /** Newtons, as the next four. */
    motive: number;
    rolling: number;
    gravity: number;
    curve: number;
    brake: number;
    /** Pascals, as the next one. */
    pipe: number;
    cylinder: number;
    /** Newtons. */
    coupler: number;
    /** Metres. */
    slack: number;
  }[];
}

/** Something that happened. The words for it belong to the page. */
export type SimulationEvent =
  | { kind: 'request'; text: 'detach' | 'stop' }
  | { kind: 'message'; text: string }
  | { kind: 'sound'; text: 'error' }
  | { kind: 'switch'; text: 'none' | 'moved' | 'refused' };

/** A station ahead, and metres to it. */
export interface NextStation {
  station: string;
  distance: number;
}

/** For content that brings its own sounds. */
export interface SoundReport {
  /** The numbers of `soundFields` for each vehicle, one vehicle after the other. */
  values: Float64Array;
  /** Vehicle, event, vehicle, event, ... */
  events: (number | string)[];
}

/** What the functions that answer in JSON say. */
export interface JsonAnswers {
  Railway: RailwayReport;
  Roster: VehicleReport[];
  NextStation: NextStation | null;
  Events: SimulationEvent[];
  Details: Details;
  Instruments: Instrument[];
  SoundEvents: SoundReport['events'];
}

/** What a tool gets from a function of the engine that runs in another thread: lists arrive as plain ones. See tools/lib/engine-worker.mjs. */
export type Answer<Name extends keyof Bridge> =
  ReturnType<Bridge[Name]> extends Float64Array | Int32Array | Uint8Array
    ? number[]
    : ReturnType<Bridge[Name]>;

/** A moment of the drive for tools, with a named list of numbers for each vehicle. */
export interface NamedState extends StateNumbers {
  vehicles: VehicleNumbers[];
}

/** The functions of the engine: every [JSExport] in Program.cs. Text that holds JSON says in its comment what it holds. */
export interface Bridge {
  AddFiles(paths: string[]): void;
  /** options: SessionOptions as JSON. */
  Start(options: string): void;
  Resume(options: string, saved: Uint8Array): void;
  Save(): Uint8Array;
  /** StateField, separated by commas. */
  StateFields(): string;
  /** VehicleField, separated by commas. */
  VehicleFields(): string;
  /** JSON: RailwayReport. */
  Railway(): string;
  /** JSON: VehicleReport[]. */
  Roster(): string;
  /** JSON: NextStation or null. */
  NextStation(): string;
  /** JSON: SimulationEvent[]. */
  Events(): string;
  SoundFields(): string;
  SoundValues(): Float64Array;
  /** JSON: SoundReport.events. */
  SoundEvents(): string;
  Log(): string;
  /** One path on each line. */
  MissingFiles(): string;
  /** JSON: Details. */
  Details(): string;
  /** JSON: Instrument[]. */
  Instruments(): string;
  InstrumentValues(): Float64Array;
  Switches(): Int32Array;
  Signals(): Int32Array;
  TrackPart(index: number): Float64Array;
  /** Seven numbers for each joint: part, metres along it, x, y, z, the gap in metres, the turn in radians. */
  Joints(): Float64Array;
  /** The numbers of StateFields, then those of VehicleFields for each vehicle. */
  State(): Float64Array;
  Step(seconds: number): void;
  /** False if nothing came of it: an unknown name, a switch that did not move, or a lever that only a steam engine has. */
  Command(name: CommandName, value: number): boolean;
  PrepareScenery(): void;
  Offered(): string;
  Runs(route: string): string;
  Shape(path: string, still: boolean): Uint8Array;
  World(route: string, file: string): string;
  Sound(file: string): string;
  TrackSounds(file: string): string;
  Ground(file: string): string;
  GroundName(tileX: number, tileZ: number, size: number): string;
  ScriptedDrive(seconds: number): string;
}
