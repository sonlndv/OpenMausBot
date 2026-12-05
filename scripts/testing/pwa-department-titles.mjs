import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchVerificationServer, runControlOmb } from '../control-omb.ts';
import { openHeadlessChrome } from './headless-chrome.ts';
import { fixtureApi } from './preview-fixture.ts';
import { checkMapControls } from './pwa-map-controls.mjs';

assert(process.env.OMB_WEB_APP_BUILD, 'Set OMB_WEB_APP_BUILD to the isolated production renderer');
const build = resolve(process.env.OMB_WEB_APP_BUILD);
const html = readFileSync(join(build, 'index.html'), 'utf8');
const fixture = await launchVerificationServer({}, undefined, undefined, undefined, undefined, undefined, [], undefined, build);
const { url, dataDir, logPath } = fixture.info;
let page;
try {
  assert.equal(await (await fetch(url)).text(), html, 'Fixture served a different build');
  const cli = (...args) => runControlOmb([...args, '--url', url]);
  const api = fixtureApi(url, { headers: { origin: url } });
  const { bot } = await cli('new-bot', '--name', 'Cedar');
  const starter = (await api('GET', '/api/bots')).bots.find(other => other.id !== bot.id);
  if (starter) await api('PATCH', `/api/bots/${starter.id}`, { welcomed: true });
  const tasks = `/api/bots/${bot.id}/tasks`;
  const first = { threadId: bot.activeTaskId, title: 'Amber packet' };
  const receipt = 'Original Amber packing note';
  await cli('send', '--bot', bot.id, '--task', first.threadId, '--text', receipt);
  await cli('wait', '--bot', bot.id, '--task', first.threadId, '--timeout', '25');
  await api('PATCH', `${tasks}/${first.threadId}`, { title: first.title });
  const { task: second } = await api('POST', tasks, { title: 'Blue packet', select: false });
  const messages = async id => (await api('GET', `/api/threads/${id}/messages?limit=100`)).messages;
  const original = await messages(first.threadId);
  assert(original.some(message => message.role === 'user' && message.text === receipt));

  page = await openHeadlessChrome(join(dataDir, 'chrome-department-titles'));
  const { send, until, evaluate } = page;
  const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
  const byText = (selector, text) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.innerText.trim() === ${JSON.stringify(text)})`;
  const tap = async expression => {
    const point = `(() => { const e = (${expression}); if (!e || e.disabled) return null;
      const r = e.getBoundingClientRect(), x = r.x + r.width/2, y = r.y + r.height/2;
      return e.contains(document.elementFromPoint(x, y)) ? {x, y} : null; })()`;
    await until(point, 10000);
    const target = await evaluate(point);
    assert(target, `Lost touch target: ${expression}`);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [target] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.origin === ${JSON.stringify(url)}) {
    localStorage.setItem('omb-email-gate', 'skipped');
    if (localStorage.getItem('omb-advanced-mode') === null) localStorage.setItem('omb-advanced-mode', '1');
    if (localStorage.getItem('omb-skin') === null) localStorage.setItem('omb-skin', 'midnight');
    for (const key of ['omb-analytics-opt-out', 'omb-simple-mode-prompt', 'grok-move-2026-11', 'teams-2026-11b', 'modelgo-offer-2026-11', 'whats-new-2026-11b', 'whats-new-2026-11c', 'whats-new-2026-12', 'modelgo-offer-2026-12', 'cloud-offer-2026-12', 'boat-credit-2026-11', 'github-star-dismissed']) localStorage.setItem(key, '1');
  }` });
  await send('Page.navigate', { url });
  await until(q('textarea[aria-label^="Message"]'), 25000);
  const drawer = q('[aria-label="Open bot list"]');
  const picker = q('[data-chathead-threads]');
  const title = q('[data-chathead-threads] [data-chathead-conversation]');
  const option = id => q(`[role="dialog"] [data-thread-chip="${id}"]`);
  const editor = q('textarea[aria-label="Message Cedar"]');
  const openMap = async () => {
    await tap(drawer);
    await tap(q('button[aria-label="Tools"]'));
    await tap(q('[data-menu-key="team-map"]'));
  };
  const checkTitles = async selected => {
    await until(editor, 10000);
    assert.equal(await evaluate(`${title}?.textContent`), selected.title, 'Selected header');
    await tap(picker);
    for (const thread of [first, second]) {
      const row = option(thread.threadId);
      await until(row, 5000);
      assert.equal(await evaluate(`${row}.querySelector('[dir="auto"]')?.innerText`), thread.title, `Picker title for ${thread.threadId}`);
      assert.equal(await evaluate(`${row}.ariaSelected`), String(selected.threadId === thread.threadId));
    }
    await tap(q('[role="dialog"] button[aria-label="Close"]'));
  };
  await tap(drawer);
  await tap(q(`[data-sidebar-bot-row="${bot.id}"]`));
  for (const [thread, department] of [[first, 'Dispatch'], [second, 'Sorting']]) {
    if (thread === second) {
      await tap(picker);
      await tap(option(second.threadId));
      await until(`${title}?.textContent === 'Blue packet'`, 10000);
    }
    await checkTitles(thread);
    await openMap();
    await tap(q('[aria-label="Add to team map"]'));
    await tap(byText('details[open] button', 'Create department'));
    await tap(q('[role="dialog"] input'));
    await send('Input.insertText', { text: department });
    await tap(q('[role="checkbox"][aria-label="Cedar"]'));
    await tap(byText('[role="dialog"] button', 'Create department'));
    await tap(q(`[data-team-key="${department}"] [aria-label="Open chat with Cedar"]`));
    await checkTitles(thread);
  }
  const sent = 'Blue dispatch receipt';
  await tap(editor);
  await send('Input.insertText', { text: sent });
  await tap(q('[aria-label="Send message"], [data-tour="composer"] button[aria-label="Send"]'));
  await until(`${q('[role="log"]')}?.innerText.includes(${JSON.stringify(sent)})`, 10000);
  await cli('wait', '--bot', bot.id, '--task', second.threadId, '--timeout', '25');
  assert.equal((await messages(second.threadId)).filter(message => message.role === 'user' && message.text === sent).length, 1);
  assert.deepEqual(await messages(first.threadId), original, 'Neighbouring transcript changed');
  console.log('PASS: two department moves kept both titles and local selection; only Blue packet received the send.');

  const userLines = async () => Promise.all([first, second].map(async ({ threadId }) =>
    (await messages(threadId)).filter(m => m.role === 'user').map(m => m.id)));
  const beforeZoom = await userLines();
  for (const mode of ['Advanced', 'Simple']) {
    if (mode === 'Simple') {
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await evaluate(`localStorage.setItem('omb-advanced-mode','0'); localStorage.setItem('omb-skin','daylight')`);
      await send('Page.navigate', { url });
    }
    await until(`document.documentElement.dataset.skin === '${mode === 'Advanced' ? 'midnight' : 'daylight'}' && ${q('textarea[aria-label^="Message"]')}`, 25000);
    if (!await evaluate(`Boolean(${q('[data-team-canvas]')})`)) await openMap();
    await checkMapControls({ page, tap, bot, mode });
    assert.deepEqual(await userLines(), beforeZoom, 'Map controls sent a message to Cedar');
  }
} catch (error) {
  if (page) writeFileSync(`${logPath}.department-titles.png`, await page.capture());
  throw error;
} finally {
  page?.close();
  await page?.exited(2000);
  await fixture.close();
}
