// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Vehicles that bring their own sounds are heard with those, and the page makes none for them. The sound file here is made up: a low tone while the train stands,
// a middle one that rises with the speed, and a high one for the horn.
//
//   node tests/own-sounds.mjs

import { openBrowser } from './browser.mjs';
import { nameSound, openOwn, ownFiles } from './chosen-files.mjs';

const HERTZ = 24000;
const STANDING = 200;
const MOVING = 700;
const HORN = 2400;

/** One second of a tone, as a file. The part from 0.25 to 0.75 s is marked to repeat. */
function toneFile(pitch) {
  const samples = Int16Array.from(
    { length: HERTZ },
    (_, i) => 12000 * Math.sin((2 * Math.PI * pitch * i) / HERTZ),
  );
  const chunk = (name, body) => {
    const head = Buffer.alloc(8, name);
    head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, body]);
  };
  const form = Buffer.alloc(16);
  form.writeUInt16LE(1, 0);
  form.writeUInt16LE(1, 2);
  form.writeUInt32LE(HERTZ, 4);
  form.writeUInt32LE(HERTZ * 2, 8);
  form.writeUInt16LE(2, 12);
  form.writeUInt16LE(16, 14);
  const marks = Buffer.alloc(4 + 2 * 24);
  marks.writeUInt32LE(2, 0);
  marks.writeUInt32LE(HERTZ / 4, 4 + 20);
  marks.writeUInt32LE((HERTZ * 3) / 4, 4 + 24 + 20);
  const body = Buffer.concat([
    Buffer.from('WAVE'),
    chunk('fmt ', form),
    chunk('data', Buffer.from(samples.buffer)),
    chunk('cue ', marks),
  ]);
  return chunk('RIFF', body).toString('base64');
}

const play = (how, name) =>
  `${how} ( 1 File ( "${name}.wav" -1 ) SelectionMethod ( SequentialSelection ) )`;
const soundFile = `SIMISA@@@@@@@@@@JINX0t1t______
Tr_SMS (
  ScalabiltyGroup ( 5
    Activation ( ExternalCam () Distance ( 500 ) )
    Deactivation ( CabCam () PassengerCam () Distance ( 500 ) )
    Streams ( 3
      Stream (
        Triggers ( 2
          Initial_Trigger ( ${play('StartLoop', 'standing')} )
          Variable_Trigger ( Speed_Inc_Past 0.5 ReleaseLoopRelease () )
        )
      )
      Stream (
        Triggers ( 1 Variable_Trigger ( Speed_Inc_Past 0.5 ${play('StartLoopRelease', 'moving')} ) )
        FrequencyCurve ( SpeedControlled CurvePoints ( 2 0 ${HERTZ} 40 ${HERTZ * 2} ) Granularity ( 1 ) )
      )
      Stream (
        Triggers ( 2
          Discrete_Trigger ( 8 ${play('StartLoopRelease', 'horn')} )
          Discrete_Trigger ( 9 ReleaseLoopRelease () )
        )
      )
    )
  )
)
`;

/** How loud each pitch is in what is heard now, in decibels. Runs in the page. */
async function hearPitches(pitches) {
  const { context, air } = trackbed.sound;
  const ear = context.createAnalyser();
  ear.fftSize = 8192;
  ear.smoothingTimeConstant = 0;
  air.connect(ear);
  await new Promise(resolve => setTimeout(resolve, 500));
  const levels = new Float32Array(ear.frequencyBinCount);
  ear.getFloatFrequencyData(levels);
  air.disconnect(ear);
  const bin = context.sampleRate / ear.fftSize;
  return pitches.map(pitch => {
    // Room for a rate that rises with speed.
    const part = levels.slice(Math.floor((pitch * 0.97) / bin), Math.ceil((pitch * 1.2) / bin));
    return Math.round(Math.max(...part));
  });
}

const files = [
  ...nameSound(ownFiles(), 'made-up.sms'),
  ['sound/made-up.sms', Buffer.from(soundFile).toString('base64')],
  ['sound/standing.wav', toneFile(STANDING)],
  ['sound/moving.wav', toneFile(MOVING)],
  ['sound/horn.wav', toneFile(HORN)],
];
const CLEAR = 25; // decibels between a tone that plays and one that does not

const browser = await openBrowser({ width: 640, height: 360 });
let failed = false;
const check = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  failed ||= !good;
};
try {
  const page = await browser.context.newPage();
  page.on('pageerror', error => check(false, `the page reported: ${error}`));
  await page.goto(browser.url);
  await page.waitForFunction(() => document.querySelector('#railways input'));
  await page.evaluate(openOwn, files);
  await page.waitForSelector('#choose[data-from=folder]', { timeout: 30000 });
  await page.evaluate(session => void trackbed.drive(session), {
    route: 'WattleCreek',
    path: 'outbound',
    consist: 'branch-train',
    time: '10:00',
    level: 'low',
  });
  await page.waitForFunction(() => trackbed.open, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const hear = () => page.evaluate(hearPitches, [STANDING, MOVING, HORN]);

  const speaks = await page.evaluate(() => trackbed.ownSounds.speaks);
  check(
    speaks.length > 1 && speaks.every(Boolean),
    `${speaks.length} vehicles speak for themselves`,
  );
  const quiet = await page.evaluate(() => trackbed.sound.main.out.gain.value);
  check(quiet < 0.001, 'the page makes no sound for the engine');

  const standing = await hear();
  check(standing[0] > standing[1] + CLEAR, `at rest the low tone is heard: ${standing} dB`);

  await page.keyboard.down('Space');
  await page.waitForTimeout(500);
  const horn = await hear();
  await page.keyboard.up('Space');
  await page.waitForTimeout(1500);
  const after = await hear();
  check(horn[2] > standing[2] + CLEAR, `the horn is heard: ${horn} dB`);
  check(after[2] < horn[2] - CLEAR, `and ends when the key is let go: ${after} dB`);

  await page.evaluate(() => {
    trackbed.set('trainBrake', 0);
    trackbed.set('throttle', 60);
  });
  await page.waitForFunction(() => trackbed.engine.sample().speed > 1.5, null, { timeout: 40000 });
  await page.waitForTimeout(1200);
  const moving = await hear();
  check(moving[1] > moving[0] + CLEAR, `under way the middle tone takes over: ${moving} dB`);

  await page.evaluate(() => trackbed.setView('cab'));
  await page.waitForTimeout(1000);
  const inside = await page.evaluate(
    () => [...trackbed.ownSounds.open.values()].flat().filter(source => source.on).length,
  );
  check(inside > 0, `from the cab, ${inside} other vehicles are still heard`);
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;
