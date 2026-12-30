// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Measures how fast a drive is drawn, with the load on the machine before the test. A result under other load is no comparison.
//
//   node tests/speed.mjs <route> <consist> [--level high] [--light day] [--size 2560x1440] [--views chase,cab,lineside,rider]
//                        [--repeat 3] [--seconds 4] [--parts] [--json file]
//
// gpu: milliseconds of graphics work per frame. cpu: milliseconds of script per frame. late: frames that took over 1.5 times
// as long as the usual one. --parts also draws each view without one part of the picture, to show what that part costs.

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { advance, openBrowser, startDrive } from './browser.mjs';

const [route, consist] = process.argv.slice(2);
const option = (name, fallback) =>
  process.argv.includes(`--${name}`)
    ? process.argv[process.argv.indexOf(`--${name}`) + 1]
    : fallback;
const level = option('level', 'high');
const light = option('light', 'day');
const [width, height] = option('size', '2560x1440').split('x').map(Number);
const views = option('views', 'chase,cab,lineside,rider').split(',');
const repeat = Number(option('repeat', 3));
const seconds = Number(option('seconds', 4));

const wait = ms => new Promise(done => setTimeout(done, ms));
const ticks = () =>
  cpus().reduce(
    ([busy, all], { times: t }) => {
      const sum = t.user + t.nice + t.sys + t.idle + t.irq;
      return [busy + sum - t.idle, all + sum];
    },
    [0, 0],
  );
async function load() {
  const before = ticks();
  await wait(1500);
  const after = ticks();
  let card = 'unknown';
  try {
    card = execFileSync('nvidia-smi', [
      '--query-gpu=utilization.gpu,memory.used,clocks.gr',
      '--format=csv,noheader,nounits',
    ])
      .toString()
      .trim();
  } catch {
    /* another maker's card */
  }
  const [gpu, memory, clock] = card.split(',').map(Number);
  return {
    cpu: Math.round(((after[0] - before[0]) / (after[1] - before[1])) * 100),
    gpu,
    memory,
    clock,
  };
}

const before = await load();
const browser = await openBrowser({ width, height });
const results = [];
console.log(
  `${browser.card}\nLoad before: processor ${before.cpu}%, graphics ${before.gpu}%, ${before.memory} MiB in use, ${before.clock} MHz`,
);
if (!browser.real) {
  console.error('This is not a real graphics card.');
  process.exitCode = 1;
}
try {
  const { page, errors, opened } = await startDrive(browser, { route, consist, light, level });
  console.log(
    `${route} ${consist} ${level} ${light} ${width}x${height}, opened in ${opened.toFixed(1)} s`,
  );
  await page.evaluate(() => {
    trackbed.set('trainBrake', 0);
    trackbed.set('throttle', 55);
  });
  await advance(page, 40);
  await page.evaluate(() => {
    const world = trackbed.world;
    const gl = world.renderer.getContext();
    const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const draw = world.render.bind(world);
    const open = [];
    const now = (globalThis.speed = { on: false, gpu: [], cpu: [], frames: [], last: 0 });
    world.render = (...given) => {
      const start = performance.now();
      if (now.on) {
        if (now.last) {
          now.frames.push(start - now.last);
        }
        now.last = start;
      }
      const query = now.on && timer && gl.createQuery();
      if (query) {
        gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      }
      draw(...given);
      if (query) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        open.push(query);
      }
      if (now.on) {
        now.cpu.push(performance.now() - start);
      }
      while (open.length && gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
          now.gpu.push(gl.getQueryParameter(open[0], gl.QUERY_RESULT) / 1e6);
        }
        gl.deleteQuery(open.shift());
      }
    };
  });
  const measure = async time => {
    await page.evaluate(() => {
      Object.assign(speed, { on: true, gpu: [], cpu: [], frames: [], last: 0 });
    });
    await page.waitForTimeout(time * 1000);
    return page.evaluate(() => {
      speed.on = false;
      const sorted = list => [...list].sort((a, b) => a - b);
      const at = (list, p) =>
        Math.round((sorted(list)[Math.floor(list.length * p)] ?? NaN) * 100) / 100;
      const usual = at(speed.frames, 0.5);
      return {
        fps:
          Math.round((10000 * speed.frames.length) / speed.frames.reduce((a, b) => a + b, 0)) / 10,
        gpu: at(speed.gpu, 0.5),
        gpu95: at(speed.gpu, 0.95),
        cpu: at(speed.cpu, 0.5),
        cpu95: at(speed.cpu, 0.95),
        worst: at(speed.frames, 0.999),
        late: speed.frames.filter(f => f > Math.max(usual, 1000 / 60) * 1.5).length,
        frames: speed.frames.length,
        triangles: Math.round(trackbed.world.triangles / 1e5) / 10,
      };
    });
  };
  for (let turn = 1; turn <= repeat; turn++) {
    for (const view of views) {
      await page.evaluate(view => trackbed.setView(view), view);
      await page.waitForTimeout(1200);
      const result = { turn, view, ...(await measure(seconds)) };
      results.push(result);
      console.log(
        `${turn} ${view.padEnd(8)} ${String(result.fps).padStart(5)} fps, gpu ${result.gpu} ms (95%: ${result.gpu95}), cpu ${result.cpu} ms (95%: ${result.cpu95}), worst frame ${result.worst} ms, late ${result.late} of ${result.frames}, ${result.triangles} M triangles`,
      );
    }
  }
  if (process.argv.includes('--parts')) {
    for (const view of views) {
      await page.evaluate(view => trackbed.setView(view), view);
      await page.waitForTimeout(800);
      for (const part of [
        'nothing',
        'shadows',
        'ao',
        'bloom',
        'effects',
        'grass',
        'trees',
        'plants',
        'ground',
        'smoke',
        'trains',
      ]) {
        await page.evaluate(part => {
          const world = trackbed.world;
          const off = (globalThis.undo = []);
          const hide = thing => {
            const was = thing.visible;
            thing.visible = false;
            const parent = thing.parent;
            const i = parent?.children.indexOf(thing);
            parent?.children.splice(i, 1);
            off.push(() => {
              thing.visible = was;
              parent?.children.push(thing);
            });
          };
          const passes = kind =>
            world.composer?.passes.filter(p => p.constructor.name.includes(kind)) ?? [];
          const drop = pass => {
            pass.enabled = false;
            off.push(() => {
              pass.enabled = true;
            });
          };
          if (part === 'shadows') {
            world.renderer.shadowMap.autoUpdate = false;
            off.push(() => {
              world.renderer.shadowMap.autoUpdate = true;
            });
          }
          if (part === 'ao' && world.ao) {
            drop(world.ao);
          }
          if (part === 'bloom') {
            passes('Bloom').forEach(drop);
          }
          if (part === 'effects') {
            const was = world.composer;
            world.composer = null;
            off.push(() => {
              world.composer = was;
            });
          }
          const { land } = world;
          const found = {
            grass: [],
            trees: [],
            plants: [],
            ground: [],
            smoke: [],
            trains: world.trains.vehicles.map(v => v.group),
          };
          world.scene.traverse(o => {
            if (!o.isMesh && !o.isPoints) {
              return;
            }
            if (o.material === world.smoke?.mesh?.material || o === world.smoke?.points) {
              found.smoke.push(o);
            } else if (o.isInstancedMesh && o.material.vertexColors) {
              found.grass.push(o);
            } else if (
              (o.isInstancedMesh && o.geometry.index === null) ||
              /bark|leaves|fronds/i.test(o.material.name)
            ) {
              found.trees.push(o);
            } else if (o.isInstancedMesh) {
              found.plants.push(o);
            } else if (
              !o.isInstancedMesh &&
              o.receiveShadow &&
              o.geometry.attributes.position.count > 3000 &&
              o.material === land.materials?.ground
            ) {
              found.ground.push(o);
            }
          });
          (found[part] ?? []).forEach(hide);
        }, part);
        await page.waitForTimeout(250);
        const r = await measure(1.5);
        await page.evaluate(() => undo.forEach(f => f()));
        console.log(
          `  ${view} without ${part.padEnd(8)} gpu ${r.gpu} ms, cpu ${r.cpu} ms, ${r.fps} fps, ${r.triangles} M triangles`,
        );
      }
    }
  }
  if (errors.length) {
    console.error([...new Set(errors)].slice(0, 5).join('\n'));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
const after = await load();
console.log(`Load after: processor ${after.cpu}%, graphics ${after.gpu}%`);
if (option('json')) {
  writeFileSync(
    option('json'),
    JSON.stringify(
      {
        when: new Date().toISOString(),
        route,
        consist,
        level,
        light,
        width,
        height,
        card: browser.card,
        before,
        after,
        results,
      },
      null,
      1,
    ),
  );
}
