// Real browser -> frontend proxy -> Java -> Python acceptance. No paid services.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MISSION_PLAYWRIGHT_MODULE || 'playwright');
const output = path.resolve(process.argv[2] || 'run-artifacts/mission-browser-check');
await mkdir(output, { recursive: false });
const browser = await chromium.launch({ channel: process.env.MISSION_BROWSER_CHANNEL || 'msedge', headless: true });
const failures = [];
const rows = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
  page.on('pageerror', error => failures.push(error.message));
  await page.goto(process.env.MISSION_UI_URL || 'http://127.0.0.1:5174/planning.html');
  assert.equal(await page.title(), '知识约束规划与执行恢复');
  async function clickRun(button, name, expected) {
    const responsePromise = page.waitForResponse(r => r.url().endsWith('/api/missions/execute') && r.request().method() === 'POST');
    await page.locator(button).click();
    const response = await responsePromise;
    assert.equal(response.status(), 200);
    const result = await response.json();
    assert.equal(result.outcome, expected);
    await page.waitForFunction(id => document.querySelector('#missionStatus').textContent.includes(id), result.runId);
    assert.ok(await page.locator('#missionJson').textContent().then(text => text.includes(result.runId)));
    if (expected === 'completed') assert.deepEqual(result.executionAuditErrors, []);
    const status = await page.locator('#missionStatus').innerText();
    rows.push({ case: name, outcome: result.outcome, status, runId: result.runId, artifactDirectory: result.artifactDirectory,
      evidence: await page.locator('#missionEvidence').innerText(), table: await page.locator('#missionRows').innerText() });
    await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true });
    return result;
  }
  const first = await clickRun('#initialMission', 'initial', 'completed');
  assert.deepEqual(first.execution.completed, ['observe']);
  assert.equal(first.execution.results.recheck, undefined);
  await page.locator('#recoveryKind').selectOption('reuse');
  const reuse = await clickRun('#recoverMission', 'reuse', 'completed');
  assert.deepEqual(reuse.execution.completed, ['recheck']);
  assert.equal(reuse.evidenceDecisions[0].reuse, true);
  await page.locator('#recoveryKind').selectOption('region');
  const regenerated = await clickRun('#recoverMission', 'regenerate', 'completed');
  assert.equal(regenerated.execution.results.observe.robot_id, 'UAV-02');
  await page.locator('#recoveryKind').selectOption('infeasible');
  const infeasible = await clickRun('#recoverMission', 'infeasible', 'infeasible');
  assert.equal(infeasible.missionComplete, false);
  assert.equal(infeasible.execution, null);
  await page.locator('#recoveryKind').selectOption('negative');
  const negative = await clickRun('#recoverMission', 'negative', 'execution_failed');
  assert.equal(negative.missionComplete, false);
  assert.deepEqual(negative.executionGoals.required_missing, ['confirmed_anomaly']);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true,
    'Mobile viewport has page-level horizontal overflow');
  await page.screenshot({ path: path.join(output, 'mobile.png'), fullPage: true });
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#downloadMission').click();
  const download = await downloadPromise;
  await download.saveAs(path.join(output, 'downloaded-result.json'));
  assert.deepEqual(failures, []);
  await writeFile(path.join(output, 'summary.json'), JSON.stringify({
    stage: 'Real browser software-in-the-loop acceptance, not independent performance experiments',
    cases: rows, browserErrors: failures, mobilePageOverflow: false, downloadVerified: true,
    boundaries: ['Declared synthetic observations', 'No live KG writes, ROS/Gazebo or paid API calls']
  }, null, 2));
  console.log(JSON.stringify({ cases: rows.length, browserErrors: failures.length, output }));
} finally { await browser.close(); }
