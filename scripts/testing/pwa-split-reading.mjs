import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { WELCOME_VERSION } from '../../electron/onboarding-record.mjs';
import { launchVerificationServer, runControlOmb } from '../control-omb.ts';
import { openHeadlessChrome } from './headless-chrome.ts';
import { fixtureApi } from './preview-fixture.ts';

assert(process.env.OMB_WEB_APP_BUILD, 'Set OMB_WEB_APP_BUILD to the isolated production renderer');
const build = resolve(process.env.OMB_WEB_APP_BUILD);
const shell = readFileSync(join(build, 'index.html'), 'utf8');
const fixture = await launchVerificationServer({}, undefined, undefined, undefined, undefined, undefined, [], undefined, build);
const { url, dataDir } = fixture.info;
const api = fixtureApi(url, { headers: { origin: url } });
const pages = [];
const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
const button = (selector, label) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find(el => el.textContent.trim() === ${JSON.stringify(label)})`;
const frames = 'new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))))';

// Measure the words themselves: an element can be on screen even when its text is folded or covered.
function locateNote(panel, text) {
  const body = panel?.querySelector('[data-citation-source]');
  if (!body) return null;
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const start = node.data.indexOf(text);
    if (start < 0) continue;
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, start + text.length);
    const rect = range.getBoundingClientRect();
    const view = panel.querySelector('.glass-scroller').getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return { offset: rect.top - view.top, visible: rect.top >= view.top && rect.bottom <= view.bottom && body.contains(hit) };
  }
  return null;
}

async function resize(page, width, height) {
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
  await page.until(`innerWidth === ${width} && innerHeight === ${height}`, 6000);
  await page.evaluate(frames);
  await page.until(`![...document.querySelectorAll('[data-thread-panel], [data-sidebar], [data-workspace-area]')]
    .some(el => el.getAnimations().some(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime)))`, 6000);
}
async function start(label) {
  const p = await openHeadlessChrome(join(dataDir, label));
  await p.send('Page.enable');
  pages.push(p);
  await p.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', platform: 'iPad' });
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await p.send('Emulation.setDeviceMetricsOverride', { width: 820, height: 1180, deviceScaleFactor: 1, mobile: true });
  const prefs = { 'omb-advanced-mode': '0', 'omb-skin': 'daylight', 'omb-email-gate': 'skipped', 'omb-analytics-opt-out': '1' };
  for (const key of ['grok-move-2026-11', 'teams-2026-11b', 'modelgo-offer-2026-11', 'whats-new-2026-11b', 'whats-new-2026-11c', 'whats-new-2026-12', 'modelgo-offer-2026-12', 'cloud-offer-2026-12', 'omb-simple-mode-prompt', 'boat-credit-2026-11', 'github-star-dismissed']) prefs[key] = '1';
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.origin === ${JSON.stringify(url)}) for (const [k,v] of Object.entries(${JSON.stringify(prefs)})) localStorage.setItem(k,v)` });
  await p.send('Page.navigate', { url });
  await p.until('document.querySelector("textarea")', 20000);
  await p.evaluate('document.fonts.ready.then(() => true)');
  return p;
}
async function tap(page, expression) {
  await page.until(`!!(${expression})`, 8000);
  await page.evaluate(`(${expression}).scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })`);
  const point = `(() => { const el = (${expression}); if (!el) return null; const r = el.getBoundingClientRect(), x = r.left+r.width/2, y = r.top+r.height/2; return el.contains(document.elementFromPoint(x,y)) ? { x,y } : null })()`;
  try {
    await page.until(point, 6000);
  } catch (error) {
    const target = await page.evaluate(`(() => { const r = (${expression}).getBoundingClientRect(); return {rect:r.toJSON(), hit:document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.outerHTML.slice(0,400), dialogs:[...document.querySelectorAll('[role=dialog]')].map(d=>d.innerText.slice(0,300)), text:document.body.innerText.slice(-1500)} })()`);
    throw new Error(`Cannot tap ${expression}: ${JSON.stringify(target)}`, { cause: error });
  }
  await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await page.evaluate(point)] });
  await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function type(page, word) {
  for (const key of word) {
    const code = key === ' ' ? 'Space' : `Key${key.toUpperCase()}`;
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text: key });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code });
  }
}
async function evidence(page, name) {
  if (!process.env.OMB_UI_EVIDENCE_DIR) return;
  mkdirSync(process.env.OMB_UI_EVIDENCE_DIR, { recursive: true });
  writeFileSync(join(process.env.OMB_UI_EVIDENCE_DIR, `${name}.png`), await page.capture());
}
try {
  assert.equal(await (await fetch(url)).text(), shell);
  await api('PATCH', '/api/config', { onboarding: { completedAt: new Date().toISOString(), version: WELCOME_VERSION } });
  const { bot } = await runControlOmb(['new-bot', '--name', 'Pepper', '--url', url]);
  const starter = (await api('GET', '/api/bots')).bots.find(other => other.id !== bot.id);
  await api('PATCH', `/api/bots/${starter.id}`, { welcomed: true });
  const { group } = await api('POST', '/api/groups', { name: 'Launch room', memberIds: [bot.id, starter.id], setup: { bulletin: '', defaultResponder: { kind: 'mentions' } } });
  const room = `/api/groups/${group.id}`;
  const notes = Array.from({ length: 52 }, (_, i) => `Note ${i + 1}. The orange ledger covers the south desk.`).join('\n\n');
  const side = async (title, text) => {
    const { task } = await api('POST', `${room}/tasks`, { title, activate: false });
    await api('POST', `${room}/messages`, { threadId: task.threadId, text });
    return task.threadId;
  };
  await api('POST', `${room}/messages`, { threadId: group.threadId, text: 'Peer handoff stays here' });
  const report = await side('Archive field report', notes);
  const source = await side('Side notes', 'Room reference line');
  const panel = id => `[data-thread-panel="${id}"]`;
  const editor = id => q(`${panel(id)} textarea`);
  const row = id => q(`[data-feed-thread="${id}"] > button:first-child`);
  const openRoom = p => tap(p, q(`[data-sidebar-group-row="${group.id}"]`));
  const peer = await start('peer');
  await openRoom(peer);
  await tap(peer, row(group.threadId));
  const reader = await start('ipad');
  await openRoom(reader);
  await tap(reader, row(report));
  await api('PATCH', `/api/bots/${bot.id}`, { unread: true });
  const unread = q(`[data-sidebar-bot-row="${bot.id}"]`);
  const checkPeer = async () => {
    const log = q(`${panel(group.threadId)} [role=log]`);
    await peer.until(`${log}?.innerText.includes('Peer handoff stays here') &&
      /unread/i.test([${unread}?.ariaLabel, ${unread}?.textContent, ${unread}?.querySelector('[aria-label*="unread" i]')?.ariaLabel].join(' '))`, 6000);
    const state = await api('GET', '/api/bots?messages=0');
    assert.equal(state.groups.find(g => g.id === group.id).threadId, group.threadId);
    assert.equal(state.bots.find(b => b.id === bot.id).unread, true);
  };
  await checkPeer();
  await tap(reader, button(`${panel(report)} button`, 'Show full message'));
  await reader.evaluate(frames);
  const scroller = q(`${panel(report)} .glass-scroller`);
  const note = `(${locateNote})(${q(panel(report))}, 'Note 14.')`;
  const wheel = async deltaY => {
    const point = await reader.evaluate(`(() => { const b = ${scroller}.getBoundingClientRect(); return { x:b.left+b.width/2, y:b.top+b.height/2 }; })()`);
    await reader.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...point, deltaX: 0, deltaY });
    await reader.evaluate(frames);
  };
  await wheel(await reader.evaluate(`${scroller}.scrollHeight`));
  await reader.until(`${scroller}.scrollTop > 0`);
  await wheel(await reader.evaluate(`${note}.offset - 48`));
  await reader.until(`${note}?.visible && Math.abs(${note}.offset - 48) < 12`);
  for (const [w,h] of [[507,1024],[820,1180]]) {
    await resize(reader,w,h);
    const line = await reader.evaluate(note);
    assert(line?.visible && Math.abs(line.offset - 48) < 72, `Note 14 lost its place at ${w}px: ${JSON.stringify(line)}`);
    assert(await reader.evaluate(`!!(${button(`${panel(report)} button`, 'Show less')})`), `report folded at ${w}px`);
    assert.equal(await reader.evaluate(`document.activeElement?.matches('textarea, [contenteditable="true"]')`), false, `reader was put in an editor at ${w}px`);
    await checkPeer();
    await evidence(reader, `reader-${w}`);
  }
  await tap(reader, q(`${panel(report)} [data-thread-back]`));
  await tap(reader, row(source));
  const bubble = q(`${panel(source)} [data-chat-bubble]`);
  await tap(reader, bubble);
  await tap(reader, `(${bubble}).closest('[data-message-row]').querySelector('button[aria-haspopup=menu]')`);
  await tap(reader, button('[role=menuitem]', 'Fork conversation from here'));
  await reader.until(`${q('[data-thread-panel]')}?.dataset.threadPanel !== ${JSON.stringify(source)} && ${q('[data-thread-panel] [role=log]')}?.innerText.includes('Room reference line')`);
  const fork = await reader.evaluate(`${q('[data-thread-panel]')}.dataset.threadPanel`);
  const detail = (await api('GET','/api/bots?messages=0')).groups.find(g => g.id === group.id).tasks.find(t => t.threadId === fork);
  assert.equal(detail.origin.threadId, source);
  await resize(reader,1180,820);
  await tap(reader, editor(fork));
  await type(reader, 'before');
  let draft = 'before';
  for (const [w,h,word] of [[507,1024,' narrow'],[1180,820,' wide']]) {
    await resize(reader,w,h);
    assert(await reader.evaluate(`document.activeElement === ${editor(fork)}`), `fork editor lost focus at ${w}px`);
    await type(reader, word);
    draft += word;
    assert.equal(await reader.evaluate(`${editor(fork)}.value`), draft);
    await checkPeer();
    await evidence(reader, `typer-${w}`);
  }
  console.log('PASS: Note 14 remained visible and expanded, reader unfocused, typing continued exactly once in the fork, peer stayed in its own thread with unread work.');
} finally {
  for (const p of pages) p.close();
  await Promise.all(pages.map(p => p.exited(2000)));
  await fixture.close();
}
