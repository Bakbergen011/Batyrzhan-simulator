import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = 'http://localhost:5173';

async function run() {
  const consoleErrors = [];
  const pageErrors = [];

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--no-sandbox',
    ],
  });

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  // 1. Main Menu + Language toggle
  await page.screenshot({ path: path.join(OUT_DIR, '01_main_menu.png') });
  await page.click('[data-lang="ru"]');
  await page.waitForTimeout(200);
  const ruTitle = await page.textContent('.menu-btn[data-menu="start"]');
  await page.click('[data-lang="kk"]');
  await page.waitForTimeout(200);
  const kkTitle = await page.textContent('.menu-btn[data-menu="start"]');

  // 2. Start Simulator
  await page.click('[data-menu="start"]');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(OUT_DIR, '02_oilfield_overview.png') });

  // 3. Test WASD movement, Shift, V camera toggle, F headlamp
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyF');
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(300);

  // 4. Safety PPE + Permit + Start DOL motor via Cabinet inspection
  await page.click('[data-act="safe-ppe"]');
  await page.waitForTimeout(150);
  await page.click('[data-act="safe-permit"]');
  await page.waitForTimeout(150);

  // Walk toward cabinet at (6.8, 2.8) from spawn ~(9.2, 9.8) -> press W+A briefly or test interacting
  // Open Settings first to enable Perf HUD so we can record metrics too
  await page.click('[data-act="open-settings"]');
  await page.waitForTimeout(250);
  await page.click('#chk-perf-hud');
  await page.click('[data-gfx="medium"]');
  await page.click('[data-close-modal]');
  await page.waitForTimeout(600);

  // Sprint from spawn (7.6, 6.2) toward Electrical Cabinet (6.4, 2.4) until cabinet prompt appears
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(250);
    const pText = (await page.locator('#interact-prompt').textContent().catch(() => '')) || '';
    if (pText.includes('ШУЭ') || pText.includes('Шкаф')) break;
  }
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(900);

  let inInspect = (await page.locator('[data-act="cab-start"]').count()) > 0;

  // Click inside the open 3D cabinet canvas to pick an internal component
  if (inInspect) {
    await page.mouse.click(720, 390);
    await page.waitForTimeout(250);
  }

  // Test starting in BEFORE (DOL) mode if cab-start is visible
  let dolPeakObserved = false;
  if ((await page.locator('[data-act="cab-start"]').count()) > 0) {
    await page.click('[data-act="cab-start"]');
    await page.waitForTimeout(650);
    await page.click('[data-tool="clamp_meter"]');
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT_DIR, '03_before_dol_running.png') });
    const hudText = await page.textContent('.left-stack');
    dolPeakObserved = Boolean(hudText && /[1-9]\d{2}\.\d\s*A/.test(hudText));
  }

  // 5. Fault injection + unsafe repair block + LOTO repair
  await page.selectOption('#fault-select', 'motor_overload');
  await page.waitForTimeout(300);
  await page.click('[data-act="fault-diagnose"]');
  await page.waitForTimeout(200);
  // Attempt unsafe repair while energized -> should show warning toast
  await page.click('[data-act="fault-repair"]');
  await page.waitForTimeout(250);
  const warnToast = await page.textContent('.toast-banner');

  // Perform proper LOTO sequence: Open QF1 -> Apply LOTO -> Verify 0V -> Repair
  await page.click('[data-act="cab-breaker"]');
  await page.waitForTimeout(150);
  await page.click('[data-act="safe-loto"]');
  await page.waitForTimeout(150);
  await page.click('[data-act="safe-0v"]');
  await page.waitForTimeout(150);
  await page.click('[data-act="fault-repair"]');
  await page.waitForTimeout(250);
  const repairToast = await page.textContent('.toast-banner');

  // Release LOTO & close QF1
  await page.click('[data-act="safe-loto"]');
  await page.waitForTimeout(150);
  await page.click('[data-act="cab-breaker"]');
  await page.waitForTimeout(150);

  // 6. Modernization Modal + Comparison Charts + Switch to AFTER (VFD)
  if ((await page.locator('[data-act="exit-inspect"]').count()) > 0) {
    await page.click('[data-act="exit-inspect"]');
    await page.waitForTimeout(300);
  }
  await page.click('[data-act="open-mod"]');
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(OUT_DIR, '04_modernization_comparison.png') });
  await page.click('[data-mod-switch="after"]');
  await page.waitForTimeout(400);
  await page.click('[data-close-modal]');
  await page.waitForTimeout(500);

  // Start VFD in AFTER mode & inspect open cabinet
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(500);
  if ((await page.locator('[data-act="cab-start"]').count()) > 0) {
    await page.click('[data-act="cab-start"]');
    await page.waitForTimeout(1600);
  }
  await page.click('[data-tool="thermal_camera"]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT_DIR, '05_after_vfd_active.png') });

  if ((await page.locator('[data-act="exit-inspect"]').count()) > 0) {
    await page.click('[data-act="exit-inspect"]');
    await page.waitForTimeout(300);
  }

  // Capture perf HUD reading
  const perfText = await page.textContent('.perf-hud');

  // 7. Presentation Mode
  await page.click('[data-act="open-pres"]');
  await page.waitForTimeout(1200);
  await page.click('[data-pres="next"]');
  await page.waitForTimeout(1200);
  await page.click('[data-pres="next"]');
  await page.waitForTimeout(1200);
  await page.click('[data-pres="next"]');
  await page.waitForTimeout(1400);
  await page.screenshot({ path: path.join(OUT_DIR, '06_presentation_mode.png') });
  await page.click('[data-pres="exit"]');
  await page.waitForTimeout(400);

  await browser.close();

  console.log(JSON.stringify({
    consoleErrors,
    pageErrors,
    ruTitle: ruTitle?.trim(),
    kkTitle: kkTitle?.trim(),
    dolPeakObserved,
    warnToast: warnToast?.trim(),
    repairToast: repairToast?.trim(),
    perfText: perfText?.trim(),
    screenshots: fs.readdirSync(OUT_DIR),
  }, null, 2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
