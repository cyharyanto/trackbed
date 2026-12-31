// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The messages between the page, web/engine.js, and its worker, web/engine-worker.js. A message says by `type` what it is, and the other
// words follow from that. Only the type checker reads this file.

import type {
  CommandName,
  CommandNote,
  Details,
  NextStation,
  Railway,
  Replay,
  RosterVehicle,
  SessionOptions,
  SimulationEvent,
  SoundReport,
} from './engine.ts';

/** Where the engine finds the files that come with the site. */
export interface HostedContent {
  /** The address that the paths follow. */
  base: string;
  files: string[];
  /** One file that holds all others, for hosts that refuse unknown kinds. */
  pack?: string;
}

/** What a drive is started with. The content comes from the site, or from a folder that a person has opened. */
export type StartOptions = FromSite | FromFolder;
interface FromSite extends Start {
  content: HostedContent;
  opened?: undefined;
}
interface FromFolder extends Start {
  content?: undefined;
  /** Files by path, from a person's own folder. */
  opened: Map<string, File>;
}
interface Start {
  /** The address of dotnet.js. */
  runtime: string;
  session: SessionOptions;
  /** What `save` gave, to go on with that drive. */
  saved?: Uint8Array | null;
  repeat?: Replay | null;
}

/** From the page to the worker. */
export type ToWorker =
  | ({ type: 'start' } & StartOptions)
  | { type: 'command'; name: CommandName; value: number }
  | { type: 'pause'; value: boolean }
  | { type: 'save' | 'details' | 'log' }
  | { type: 'advance' | 'scriptedDrive'; seconds: number };

/** What the worker answers when the page asks. */
export interface Answers {
  save: Replay & { drive: Uint8Array };
  details: Details;
  /** What Open Rails reported, and the files that it did not find, one on each line. */
  log: { log: string; missing: string };
  /** Said when the time has passed. */
  advance: true;
  scriptedDrive: string;
}

/** What the worker tells without being asked, and what each word brings with it. */
export interface Reports extends Answers {
  /** Bytes of the engine. opening: they are all there, and the railway is being opened. */
  progress: { loaded: number; total: number; opening?: boolean };
  /** The drive can begin. */
  ready: Railway;
  /** The vehicles have changed. The numbers in the state follow this order. */
  roster: RosterVehicle[];
  /** The aspect of each signal of the railway. */
  signals: number[];
  /** The branch that each switch is set for, 0 or 1. */
  switches: number[];
  /** What each instrument shows. */
  instruments: number[];
  /** null: no station ahead. */
  station: NextStation | null;
  events: SimulationEvent[];
  /** null: from here on the page makes all sounds itself. */
  sounds: SoundReport | null;
  /** What the driver did here, in a drive that is being repeated. */
  command: { name: CommandName; value: number };
  replayed: true;
  /** One part has stopped, and the drive goes on. */
  fault: { part: string; text: string };
  /** The drive cannot go on. */
  failed: string;
}

/** The state goes out up to 60 times a second, so it is a bare list of numbers. `ready` has told what each is. */
export interface StateMessage {
  type: 'state';
  value: Float64Array;
  /** Seconds of the simulation since the drive began. */
  simulated: number;
  /** Milliseconds that one step took, or 0 when none was made. */
  cost: number;
}

/** From the worker to the page. */
export type FromWorker =
  StateMessage | { [Word in keyof Reports]: { type: Word; value: Reports[Word] } }[keyof Reports];

/** A report as the page hears it: an event with a value. */
export interface ReportEvent<Word extends keyof Reports> extends Event {
  value: Reports[Word];
}
