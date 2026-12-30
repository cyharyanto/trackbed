// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Every action that a key can start, with its usual keys. Letters follow Open Rails.

// [id, name, usual keys, whether holding the key repeats it]
export const ACTIONS = [
  ['powerUp', 'More power', ['d', 'ArrowUp'], true],
  ['powerDown', 'Less power', ['a', 'ArrowDown'], true],
  ['brakeUp', 'Train brake on', ["'", 'ArrowRight'], true],
  ['brakeDown', 'Train brake off', [';', 'ArrowLeft'], true],
  ['emergency', 'Emergency brake', ['Backspace']],
  ['forward', 'Forward', ['w']],
  ['neutral', 'Neutral', ['n']],
  ['reverse', 'Reverse', ['s']],
  ['horn', 'Horn or whistle', [' ']],
  ['cutoffUp', 'Steam: longer cutoff', [']'], true],
  ['cutoffDown', 'Steam: shorter cutoff', ['['], true],
  ['cocks', 'Steam: cylinder cocks', ['c']],
  ['switchAhead', 'Throw the switch ahead', ['g']],
  ['cab', "Driver's seat", ['1']],
  ['chase', 'Camera outside', ['2']],
  ['lineside', 'Camera beside the line', ['3']],
  ['rider', "Passenger's seat", ['5']],
  ['towardsFront', 'Look at the vehicle before', ['PageUp'], true],
  ['towardsBack', 'Look at the vehicle behind', ['PageDown'], true],
  ['first', 'Look at the first vehicle', ['Home']],
  ['last', 'Look at the last vehicle', ['End']],
  ['stats', 'Train stats', ['i']],
  ['pause', 'Pause', ['p']],
  ['save', 'Save the drive', ['F2']],
  ['help', 'This list', ['?']],
];

const REPEATS = new Set(ACTIONS.filter(([, , , repeats]) => repeats).map(([id]) => id));
const NAMES = {
  ' ': 'Space',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  PageUp: 'Page Up',
  PageDown: 'Page Down',
};

/** One spelling for a key, whether or not Shift or Caps Lock is on. */
export const keyOf = event => (event.key.length === 1 ? event.key.toLowerCase() : event.key);
export const nameOf = key => NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key);

/** The keys of each action: { id: [keys] }. A key that the player gave to another action is taken away from its usual one. */
export function keysFrom(own) {
  const taken = new Set(Object.values(own).flat());
  return Object.fromEntries(
    ACTIONS.map(([id, , usual]) => [id, own[id] ?? usual.filter(key => !taken.has(key))]),
  );
}

/** Calls jobs[id](held) when a key goes down, `held` when it only repeats, and jobs[id].up() when it goes up, if there is one. `ready` says whether keys count now. */
export function listenToKeys(options, jobs, ready) {
  const actionOf = event => Object.keys(jobs).find(id => options.keys[id].includes(keyOf(event)));
  addEventListener('keydown', event => {
    const id = !event.ctrlKey && !event.metaKey && !event.altKey && ready() && actionOf(event);
    if (!id) {
      return;
    }
    event.preventDefault();
    if (!event.repeat || REPEATS.has(id)) {
      (jobs[id].down ?? jobs[id])(event.repeat);
    }
  });
  addEventListener('keyup', event => {
    const id = ready() && actionOf(event);
    if (id && jobs[id].up) {
      event.preventDefault();
      jobs[id].up();
    }
  });
}
