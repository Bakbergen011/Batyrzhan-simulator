import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { chromium } from 'playwright-core';

const url = process.env.SIM_URL ?? 'http://127.0.0.1:5173';
const screenshots = path.resolve('screenshots', 'power');
await mkdir(screenshots, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? (process.platform === 'win32'
    ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' : '/usr/bin/google-chrome'),
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(20_000);
const errors = [];
const audioRequests = new Set();
const shots = [];
const perf = {};
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
page.on('response', response => {
  if (/\.wav(?:\?|$)/.test(response.url()) && response.ok()) audioRequests.add(path.basename(new URL(response.url()).pathname));
});

// Add read-only browser probes to Vite's entry response for this test session.
// All equipment changes still use the simulated controls and normal input handlers.
await page.route(/\/src\/main\.ts(?:\?.*)?$/, async route => {
  const response = await route.fetch();
  const entry = await response.text();
  const marker = 'const engine = new Engine(canvas, uiRoot);';
  assert.ok(entry.includes(marker));
  await route.fulfill({
    response,
    body: entry.replace(marker, marker + `
      window.powerProbe = {
        state() {
          const n = engine.elecSim.network;
          const e = engine.elecSim.getState();
          const m = engine.mechSim.getState();
          const yard = engine.yard;
          return {
            switches: {...n.position}, volts: {...n.voltage}, doors: {...n.doors},
            primary: n.primaryKv, grounded: n.grounded, verified: n.hvVerified,
            emergency: n.emergencyStop, protection: n.motorProtection, locked: n.lockedOut,
            contactor: n.contactor, grid: n.gridAvailable, ready: n.ready, fault: e.activeFault,
            rpm: e.motorSpeedRpm, current: e.lineCurrentA, crank: m.crankAngleRad, belt: m.beltTravelM,
            mainBlade: yard.mainBlades.map(mesh => mesh.rotation.x),
            earthBlade: yard.earthBlades.map(mesh => mesh.rotation.x),
            hvDoor: yard.doors.hv.rotation.y,
            cutaway: [...engine.cutaways],
            mode: engine.cameraCtrl.getMode(),
            view: engine.powerView,
            settled: engine.cameraCtrl.camera.position.distanceTo(engine.cameraCtrl.inspectEye) < 0.045,
            player: engine.character.position.toArray(),
            fps: engine.perfMon.currentFps, ms: engine.perfMon.currentFrameMs,
            calls: engine.renderer.info.render.calls, triangles: engine.renderer.info.render.triangles,
            ratio: engine.renderer.getPixelRatio(),
          };
        },
        point(id, target, part) {
          const objects = target === 'mcc' ? engine.cabinet.pickableMeshes : engine.yard.pickables;
          const visible = (object) => {
            for (let p = object; p; p = p.parent) if (!p.visible) return false;
            return true;
          };
          const match = objects.filter(object => object.userData.componentId === id && visible(object));
          if (!match.length) return null;
          const object = part === 'last' ? match.at(-1) : match[0];
          const pos = object.getWorldPosition(object.position.clone()).project(engine.cameraCtrl.camera);
          const rect = canvas.getBoundingClientRect();
          return { x: (pos.x + 1) / 2 * rect.width + rect.x, y: (1 - pos.y) / 2 * rect.height + rect.y };
        },
      };`),
  });
});

const state = () => page.evaluate(() => window.powerProbe.state());
const waitState = async (condition, arg) => {
  await page.waitForFunction(([source, arg]) => window.powerProbe &&
    Function('s', 'arg', `return (${source})(s,arg)`)(window.powerProbe.state(), arg),
    [String(condition), arg], { polling: 125 });
};
const button = (selector) => page.locator(selector).click();
const panel = (action, value = '') => button(`.power-panel button[data-power="${action}"][value="${value}"]`);
const setupView = async (id) => {
  if (!await page.locator('.power-panel[data-mode="diagram"] button[data-equipment="line"]').isVisible()) {
    if (await page.locator('.power-panel').isVisible()) await panel('diagram');
    else await button('[data-act="open-power"]');
  }
  if (id === 'ktp') await panel('focus', 'ktp');
  else await button(`[data-equipment="${id}"]`);
  await waitState((s, id) => s.settled && s.view === id, id);
};
const clickPoint = async (id, target = 'yard', part = 'first') => {
  const point = await page.evaluate(args => window.powerProbe.point(...args), [id, target, part]);
  assert.ok(point, `No visible rendered mesh for ${id}`);
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, point);
  assert.equal(hit, 'sim-canvas', `3D control ${id} covered at ${JSON.stringify(point)}`);
  await page.mouse.click(point.x, point.y);
};
const screenshot = async (name) => {
  const filename = `${name}.png`;
  await page.screenshot({ path: path.join(screenshots, filename) });
  const { fps, ms, calls, triangles, ratio } = await state();
  shots.push(filename);
  perf[name] = { fps, ms: Number(ms.toFixed(1)), calls, triangles, ratio: Number(ratio.toFixed(2)) };
};
const train = async (action) => {
  await panel('training');
  await panel('action', action);
};
const warning = async (literal) => {
  await page.locator('.power-message:not([hidden])').filter({ hasText: literal }).waitFor();
};

try {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.powerProbe));
  await button('[data-menu="free"]');
  await button('[data-act="open-settings"]');
  await page.locator('#chk-perf-hud').check();
  await button('[data-gfx="medium"]');
  await button('[data-close-modal]');
  await page.keyboard.press('KeyV');
  await waitState(s => s.mode === 'first_person');
  await page.keyboard.press('KeyV');
  await waitState(s => s.mode === 'third_person');
  const initialPlayer = (await state()).player[2];
  await page.keyboard.down('KeyW');
  await waitState((s, initial) => s.player[2] < initial - 0.25, initialPlayer);
  await page.keyboard.up('KeyW');

  await setupView('line');
  await screenshot('01-overhead-line-rlnd');
  await panel('diagram');
  await panel('overlay');
  await setupView('qs');
  await clickPoint('qs');
  await warning('Q0');
  assert.equal((await state()).switches.qs, 'ON');
  await setupView('ground');
  await panel('action', 'ground');
  await warning('QS1');
  assert.equal((await state()).grounded, false);
  await setupView('ktp');
  await panel('focus', 'hv');
  await waitState(s => s.settled && s.view === 'hv');
  await panel('door', 'hv');
  await warning('оқшаулануы');
  await panel('cutaway', 'hv');
  assert.equal((await state()).doors.hv, false);
  await page.waitForFunction(() => window.powerProbe.state().cutaway.includes('hv'));
  await panel('cutaway', 'hv');

  await setupView('source');
  await clickPoint('source', 'yard', 'last');
  await waitState(s => s.switches.source === 'OFF' && s.volts.secondary === 0);
  await setupView('qs');
  await panel('action', 'qs');
  await waitState(s => s.mainBlade.every(angle => angle < -1.12));
  assert.equal((await state()).switches.qs, 'OFF');
  await setupView('ground');
  await panel('action', 'ground');
  await warning('Кабельде');
  await panel('action', 'verifyHV');
  await clickPoint('ground', 'yard', 'last');
  await waitState(s => s.verified && s.grounded && s.earthBlade.every(angle => angle < 0.06));
  await screenshot('02-grounding-mechanism');
  await setupView('ktp');
  await screenshot('03-ktp-exterior');
  await panel('focus', 'hv');
  await waitState(s => s.settled);
  await panel('door', 'hv');
  await waitState(s => s.doors.hv && s.hvDoor < -1.70);
  await screenshot('10-high-voltage-compartment');
  await setupView('source');
  await panel('action', 'source');
  await warning('КТП');
  assert.equal((await state()).switches.source, 'OFF');
  await setupView('ktp');
  await panel('focus', 'hv');
  await panel('door', 'hv');
  await setupView('transformer');
  await panel('cutaway', 'transformer');
  await screenshot('04-transformer-compartment');
  await setupView('qf1');
  await panel('action', 'qf1');
  assert.equal((await state()).switches.qf1, 'OFF');
  await setupView('ktp');
  await panel('focus', 'lv');
  await waitState(s => s.settled && s.view === 'lv');
  await panel('door', 'lv');
  await waitState(s => s.doors.lv);
  await screenshot('05-low-voltage-distribution');
  await panel('door', 'lv');

  await setupView('ground');
  await panel('action', 'ground');
  await setupView('qs');
  await panel('action', 'qs');
  await waitState(s => s.mainBlade.every(angle => Math.abs(angle) < 0.05));
  await panel('diagram');
  await page.locator('#power-voltage').selectOption('6');
  await waitState(s => s.primary === 6 && s.volts.line === 6000 && s.volts.secondary === 0);
  await setupView('source');
  await panel('action', 'source');
  await waitState(s => s.volts.secondary === 400 && s.volts.bus === 0);
  await setupView('qf1');
  await panel('action', 'qf1');
  await waitState(s => s.volts.bus === 400);
  await setupView('qf2');
  await panel('action', 'qf2');
  await waitState(s => s.volts.bus === 400 && s.volts.feeder === 0);
  await setupView('mcc');
  await clickPoint('btn_start', 'mcc');
  assert.equal((await state()).contactor, false);
  await setupView('qf2');
  await panel('action', 'qf2');
  await waitState(s => s.volts.cabinet === 400);

  await setupView('mcc');
  await screenshot('06-external-control-panel');
  await clickPoint('btn_start', 'mcc');
  await waitState(s => s.contactor && s.current > 250 && s.belt > 0);
  const runningCrank = (await state()).crank;
  await clickPoint('btn_stop', 'mcc');
  await waitState(s => !s.contactor && s.current === 0);
  await waitState((s, angle) => s.crank !== angle && s.rpm === 0, runningCrank);
  const stoppedCrank = (await state()).crank;
  await page.waitForTimeout(300);
  assert.equal((await state()).crank, stoppedCrank);
  await clickPoint('btn_start', 'mcc');
  await waitState(s => s.contactor);
  await clickPoint('btn_estop', 'mcc');
  await waitState(s => s.emergency && !s.contactor);
  await clickPoint('btn_start', 'mcc');
  assert.equal((await state()).contactor, false);
  await clickPoint('btn_estop', 'mcc');
  await waitState(s => !s.emergency && !s.contactor);
  await clickPoint('btn_start', 'mcc');
  await waitState(s => s.contactor);
  await train('grid');
  await waitState(s => !s.grid && !s.contactor && s.volts.secondary === 0);
  await panel('action', 'grid');
  await waitState(s => s.grid && !s.contactor && s.volts.secondary === 400);
  await panel('action', 'motorTrip');
  await waitState(s => s.protection && s.switches.qf3 === 'TRIPPED');
  await setupView('mcc');
  await panel('cutaway', 'mcc');
  await waitState(s => s.cutaway.includes('mcc'));
  await clickPoint('kk1_overload', 'mcc');
  await page.locator('[data-power-info="overload"]').waitFor();
  await screenshot('07-motor-control-cabinet');
  await setupView('mcc');
  await clickPoint('btn_reset', 'mcc');
  await waitState(s => !s.protection && s.switches.qf3 === 'OFF' && !s.contactor);
  await setupView('qf3');
  await panel('action', 'qf3');
  await waitState(s => s.ready);

  await train('controlTrip');
  await waitState(s => s.switches.control === 'TRIPPED' && s.volts.cabinet === 400 && s.volts.control === 0);
  await panel('action', 'reset');
  await setupView('control');
  await panel('action', 'control');
  await waitState(s => s.ready);
  await train('sourceTrip');
  await waitState(s => s.switches.source === 'TRIPPED' && !s.volts.secondary);
  await panel('action', 'reset');
  await setupView('source');
  await panel('action', 'source');
  await waitState(s => s.volts.secondary === 400);
  await setupView('fuses');
  await panel('action', 'fuses');
  await waitState(s => s.volts.cable === 6000 && s.volts.secondary === 0);
  await panel('action', 'fuses');
  await waitState(s => s.ready);
  await train('transformerFault');
  await waitState(s => s.switches.fuses === 'TRIPPED' && !s.volts.secondary);
  await panel('action', 'reset');
  await warning('оқшаулануы');
  await setupView('source');
  await panel('action', 'source');
  await setupView('qs');
  await panel('action', 'qs');
  await setupView('ground');
  await panel('action', 'verifyHV');
  await panel('action', 'ground');
  await train('reset');
  await waitState(s => s.grounded && s.switches.fuses === 'OFF');
  await setupView('ground');
  await panel('action', 'ground');
  await setupView('qs');
  await panel('action', 'qs');
  await setupView('source');
  await panel('action', 'source');
  await setupView('fuses');
  await panel('action', 'fuses');
  await waitState(s => s.ready);

  await setupView('mcc');
  await panel('door', 'mcc');
  await page.locator('.toast-banner').filter({ hasText: 'ЖҚҚ' }).waitFor();
  assert.equal((await state()).doors.mcc, false);
  await button('[data-act="safe-ppe"]');
  await button('[data-act="safe-permit"]');
  await button('#safe-qf1-btn');
  await button('[data-act="safe-loto"]');
  await button('[data-act="safe-0v"]');
  await panel('door', 'mcc');
  await waitState(s => s.doors.mcc && s.locked && !s.volts.feeder);
  await button('#safe-qf1-btn');
  assert.equal((await state()).switches.qf1, 'OFF');
  await panel('door', 'mcc');
  await button('[data-act="safe-loto"]');
  await button('#safe-qf1-btn');
  await waitState(s => s.ready);
  await panel('training');
  await page.locator('[data-exercise][data-complete="true"]').first().waitFor();
  assert.equal(await page.locator('[data-exercise][data-complete="true"]').count(), 10);

  await button('[data-act="mode-after"]');
  await setupView('mcc');
  await clickPoint('btn_start', 'mcc');
  await waitState(s => s.contactor && s.rpm > 100 && s.current > 20 && s.current < 120);
  await setupView('motor');
  await screenshot('08-motor-and-pumping-unit');
  await panel('diagram');
  assert.equal(await page.locator('[data-equipment="motor"]').getAttribute('data-volts'), '400');
  assert.equal(await page.locator('[data-equipment="line"]').getAttribute('data-volts'), '6000');
  await screenshot('09-single-line-diagram');
  await button('[data-act="toggle-lang"]');
  await page.locator('.power-panel h2').filter({ hasText: 'Однолинейная схема' }).waitFor();
  await panel('hide');
  await page.keyboard.press('Escape');
  await button('[data-act="open-mod"]');
  await button('[data-close-modal]');
  await button('[data-act="open-pres"]');
  await page.locator('[data-pres="next"]').waitFor();
  await button('[data-pres="next"]');
  await button('[data-pres="exit"]');
  assert.equal(audioRequests.size, 2, 'both generated effects should be fetched');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ errors, audio: [...audioRequests], scenarios: 10, perf, screenshots: shots }, null, 2));
} finally {
  await browser.close();
}
