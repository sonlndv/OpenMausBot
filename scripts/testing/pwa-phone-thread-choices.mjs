import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { launchVerificationServer, runControlOmb } from '../control-omb.ts';
import { openHeadlessChrome } from './headless-chrome.ts';
import { fixtureApi } from './preview-fixture.ts';
import { checkInboxReveal } from './pwa-inbox-reveal.mjs';
import { checkFolderScroll } from './pwa-folder-scroll.mjs';

assert(process.env.OMB_WEB_APP_BUILD, 'Set OMB_WEB_APP_BUILD to an isolated production renderer');
const build = resolve(process.env.OMB_WEB_APP_BUILD);
const html = readFileSync(join(build, 'index.html'), 'utf8');
const prefix = 'June inventory review for the community garden delivery route — ';
const sourceTitle = 'North planting plan', forkTitle = 'Raised bed follow-up';
const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
const named = (selector, text) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.innerText.trim() === ${JSON.stringify(text)} && e.getBoundingClientRect().width)`;
const row = id => q(`[data-sidebar-thread-row="${id}"]`);
const chip = id => q(`[role="dialog"] [data-thread-chip="${id}"]`);

async function poll(read, what) {
  const deadline = Date.now() + 12000;
  do { const result = await read(); if (result) return result; await sleep(60); } while (Date.now() < deadline);
  throw Error(what);
}

async function scenario(mode, width, height) {
  const fixture = await launchVerificationServer({}, undefined, undefined, undefined, undefined, undefined, [], undefined, build);
  const { url, dataDir, logPath } = fixture.info;
  let page;
  try {
    assert.equal(await (await fetch(url)).text(), html, 'Wrong renderer');
    const cli = (...args) => runControlOmb([...args, '--url', url]);
    const api = fixtureApi(url, { headers: { origin: url } });
    const snapshot = () => api('GET', '/api/bots?messages=0');
    const { bot } = await cli('new-bot', '--name', 'Tess');
    const starter = (await snapshot()).bots.find(b => b.id !== bot.id);
    await api('PATCH', `/api/bots/${starter.id}`, { welcomed: true });
    const tasks = `/api/bots/${bot.id}/tasks`;
    const makeThread = async side => (await api('POST', tasks, { title: prefix + side, select: false })).task.threadId;
    const north = await makeThread('North'), south = await makeThread('South');
    await cli('send', '--bot', bot.id, '--task', north, '--text', 'North gate: slate crates.');
    await cli('wait', '--bot', bot.id, '--task', north, '--timeout', '25');
    await api('PATCH', `${tasks}/${north}`, { title: prefix + 'North' });
    await api('POST', `${tasks}/${bot.activeTaskId}`, {});
    const botState = async () => (await snapshot()).bots.find(b => b.id === bot.id);
    await poll(async () => (await botState()).tasks.find(t => t.threadId === north)?.unread, 'Missing unread North reply');

    const room = (await api('POST', '/api/groups', { name: 'Garden room', memberIds: [bot.id, starter.id], setup: { bulletin: '', defaultResponder: { kind: 'mentions' } } })).group;
    const rooms = `/api/groups/${room.id}`;
    const source = (await api('POST', `${rooms}/tasks`, { title: sourceTitle, activate: false })).task.threadId;
    const marker = 'Check the marked bed before planting.';
    for (let i = 0; i < 20; i++) await api('POST', `${rooms}/messages`, { threadId: source, text: [4, 14].includes(i) ? marker : `Bed ${i}: water the seedlings and check the labels. ` + 'Keep the rows straight. '.repeat(3) });
    const history = (await api('GET', `/api/threads/${source}/messages?limit=100`)).messages;
    const duplicates = history.filter(m => m.role === 'user' && m.text === marker);
    assert.equal(duplicates.length, 2);
    const anchor = duplicates[0].id;
    const fork = (await api('POST', `${rooms}/tasks/${source}/forks`, { messageId: anchor })).task.threadId;
    await api('PATCH', `${rooms}/tasks/${fork}`, { title: forkTitle });

    page = await openHeadlessChrome(join(dataDir, 'phone-thread-choices'));
    const { send, until, evaluate } = page;
    const tap = async expr => {
      await until(`(${expr})?.getBoundingClientRect().width > 0`, 12000);
      await evaluate(`(${expr}).scrollIntoView({block:'nearest', inline:'nearest', behavior:'instant'})`);
      const point = await poll(() => evaluate(`(async () => {
        const e = (${expr}); if (!e || e.disabled) return null;
        const r = e.getBoundingClientRect(), x = r.x + r.width/2, y = r.y + r.height/2;
        await new Promise(requestAnimationFrame); const end = e.getBoundingClientRect();
        return Math.abs(r.x-end.x)+Math.abs(r.y-end.y)<0.1 && e.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
      })()`), `Obscured touch target: ${expr}`);
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const ax = async expr => {
      const { result } = await send('Runtime.evaluate', { expression: expr });
      try {
        const { nodes } = await send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false });
        return { role: nodes[0]?.role?.value, name: nodes[0]?.name?.value };
      } finally { if (result.objectId) await send('Runtime.releaseObject', { objectId: result.objectId }); }
    };
    const visibleSuffix = async (expr, suffix) => {
      await until(`(${expr})?.getBoundingClientRect().width > 0`, 8000);
      await evaluate(`(${expr}).scrollIntoView({block:'nearest', behavior:'instant'})`);
      return evaluate(`(() => {
        const e = (${expr}), title = e.querySelector('[dir="auto"]'), s = title?.firstChild;
        if (!s?.textContent.endsWith(${JSON.stringify(suffix)})) return false;
        const range = document.createRange(); range.setStart(s, s.length - ${suffix.length}); range.setEnd(s, s.length);
        const r = range.getBoundingClientRect(), b = title.getBoundingClientRect();
        return r.width > 0 && r.left >= b.left - 1 && r.right <= b.right + 1 && r.bottom <= b.bottom + 1 && title.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
      })()`);
    };
    const screenshot = async step => writeFileSync(`${logPath}.${mode}-${width}-${step}.png`, await page.capture());
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `if(location.origin===${JSON.stringify(url)}) {
      localStorage.setItem('omb-advanced-mode', '${mode === 'Advanced' ? '1' : '0'}'); localStorage.setItem('omb-email-gate', 'skipped');
      for (const k of ['omb-analytics-opt-out','omb-simple-mode-prompt','grok-move-2026-11','teams-2026-11b','modelgo-offer-2026-11','whats-new-2026-11b','whats-new-2026-11c','whats-new-2026-12','modelgo-offer-2026-12','cloud-offer-2026-12','boat-credit-2026-11','github-star-dismissed']) localStorage.setItem(k,'1');
    }` });
    await send('Page.navigate', { url });
    await until(q('textarea[aria-label^="Message"]'), 25000);
    const drawer = q('[aria-label="Open bot list"]');
    const openList = async () => { await tap(drawer); await until(`${drawer}.ariaExpanded === 'true'`, 5000); };
    await openList();
    const expand = q('button[aria-label="Expand Tess threads"]');
    if (await evaluate(`!!${expand}`)) await tap(expand);
    for (const [id, suffix] of [[north, 'North'], [south, 'South']]) {
      assert(await visibleSuffix(row(id), suffix), `Drawer hides ${suffix}`);
      const { role, name } = await ax(row(id));
      assert.equal(role, 'button'); assert(name.includes(prefix + suffix)); assert.equal(name.includes('Unread'), id === north);
      // Advanced previews load on visibility and can add a line after the title first comes into view.
      if (mode === 'Advanced' && id === north) await until(`${row(id)}.querySelector('[dir="auto"][title]')?.textContent`, 8000);
      await evaluate(`${row(id)}.parentElement.scrollIntoView({block:'center', behavior:'instant'})`);
      const layout = await evaluate(`(() => {
        const button = ${row(id)}, group = button.parentElement;
        const rect = el => el.getBoundingClientRect();
        const title = rect(button.querySelector('[dir="auto"]')), time = group.querySelector('time');
        const more = group.querySelector('button[aria-expanded]'), dot = button.querySelector('[aria-label="Unread"]');
        const hit = el => { const r = rect(el); return r.width > 0 && r.height > 0 && el.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)); };
        return { timestampBelow: !!time?.textContent && rect(time).top >= title.bottom - 1 && hit(time),
          moreVisible: hit(more) && rect(more).left >= title.right - 1,
          unreadVisible: !!dot && hit(dot),
          faded: [...button.closest('[data-sidebar]').querySelectorAll('[data-scroll-fade-edge]')].some(edge => edge.getBoundingClientRect().height && Number(getComputedStyle(edge).opacity) > 0) };
      })()`);
      assert.deepEqual(layout, { timestampBelow: true, moreVisible: true, unreadVisible: id === north, faded: false }, `Unreadable ${suffix} row`);
    }
    await screenshot('drawer');
    await tap(q(`button[aria-label="Actions for ${prefix}South"]`));
    await tap(named('[data-thread-overlay] button', 'Pin'));
    await poll(async () => (await botState()).tasks.find(t => t.threadId === south)?.pinned, 'South did not pin');
    const pinned = await botState();
    assert.deepEqual(pinned.tasks.filter(t => t.pinned).map(t => t.threadId), [south]);
    assert.equal(pinned.threadId, bot.activeTaskId, 'Row action switched the conversation');
    const actions = title => q(`button[aria-label="Actions for ${title}"]`);
    const editor = q('[data-sidebar] input[aria-label="Rename thread"]');
    const control = label => `([...${editor}.parentElement.querySelectorAll('button')].find(b => b.textContent === ${JSON.stringify(label)}))`;
    const editTitle = async (title, draft) => {
      await tap(actions(title));
      await tap(named('[data-thread-overlay] button', 'Rename thread'));
      await until(`!!${editor} && document.activeElement === ${editor}`, 6000);
      await send('Input.insertText', { text: draft });
      assert.equal(await evaluate(`${editor}.value`), draft);
    };
    const press = async (key, keyCode) => {
      for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: keyCode });
    };
    const checkTitle = async title => {
      await until(`${row(south)}?.querySelector('[dir="auto"]').textContent === ${JSON.stringify(title)}`, 6000);
      await poll(async () => (await botState()).tasks.find(t => t.threadId === south)?.title === title, 'Wrong stored South title');
    };
    const original = prefix + 'South', saved = 'South gate final delivery';
    await editTitle(original, saved);
    await screenshot('rename');
    await tap(control('Save'));
    await checkTitle(saved);
    await editTitle(saved, 'Discarded on touch');
    await tap(control('Cancel'));
    await checkTitle(saved);
    await editTitle(saved, 'Discarded on leaving');
    const listSearch = q('[data-sidebar-phone-bar] input');
    await tap(listSearch);
    await until(`document.activeElement === ${listSearch} && !${editor}`, 6000);
    await checkTitle(saved);
    await editTitle(saved, 'Discarded from the keyboard');
    await press('Tab', 9);
    assert.equal(await evaluate('document.activeElement.textContent'), 'Cancel');
    await press('Tab', 9);
    assert.equal(await evaluate('document.activeElement.textContent'), 'Save');
    await press('Escape', 27);
    await checkTitle(saved);
    await until(`document.activeElement === ${actions(saved)}`, 6000);
    await editTitle(saved, original);
    await press('Enter', 13);
    await checkTitle(original);
    const afterRename = await botState();
    assert.equal(afterRename.threadId, pinned.threadId);
    assert.deepEqual(afterRename.tasks.filter(t => t.threadId !== south).map(t => [t.threadId, t.title, t.unread, t.pinned]),
      pinned.tasks.filter(t => t.threadId !== south).map(t => [t.threadId, t.title, t.unread, t.pinned]));
    await tap(q(`[data-sidebar-bot-row="${bot.id}"]`));
    await until(q('textarea[aria-label="Message Tess"]'), 8000);
    const picker = q('[data-chathead-threads]');
    await tap(picker);
    for (const [id, suffix] of [[north, 'North'], [south, 'South']]) {
      assert(await visibleSuffix(chip(id), suffix), `Picker hides ${suffix}`);
      const { role, name } = await ax(chip(id));
      assert.equal(role, 'option'); assert(name.includes(prefix + suffix)); assert.equal(name.includes('Unread'), id === north);
      assert.equal(await evaluate(`!!${chip(id)}.querySelector('[aria-label="Unread"]')?.getBoundingClientRect().width`), id === north);
    }
    await screenshot('picker');
    await tap(q('[role="dialog"] button[aria-label="Close"]'));
    await openList();
    await tap(q(`[data-sidebar-group-row="${room.id}"]`));
    await until(`${drawer}.ariaExpanded === 'false'`, 6000);
    for (const [thread, title] of [[source, sourceTitle], [fork, forkTitle]]) {
      await openList(); await tap(row(thread));
      const heading = named('[data-roomhead-identity] h2', title);
      await until(heading, 8000);
      assert.deepEqual(await ax(heading), { role: 'heading', name: title });
    }
    const link = named('[data-roomhead-identity] button', `Go to source · ${sourceTitle}`);
    await until(link, 8000);
    assert((await ax(link)).name.includes(sourceTitle));
    await screenshot('direct-fork');
    const roomState = async () => (await snapshot()).groups.find(g => g.id === room.id);
    const sharedBefore = (await roomState()).threadId;
    await tap(link);
    const panel = `[data-thread-panel="${source}"]`;
    const origin = q(`${panel} [data-mid="${anchor}"] [data-chat-bubble]`);
    await until(`(() => { const e=${origin}; if(!e || !e.textContent.includes(${JSON.stringify(marker)})) return false;
      const r=e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)); })()`, 10000);
    assert((await ax(named(`${panel} h2`, sourceTitle))).name.includes(sourceTitle));
    assert.equal((await roomState()).threadId, sharedBefore, 'Reading the origin changed the shared room selection');
    assert((await botState()).tasks.find(t => t.threadId === north)?.unread, 'Navigating elsewhere read North');
    await screenshot('origin');
    if (width === 390) await checkInboxReveal({ page, tap, openList, botState, poll, north, south, screenshot, northTitle: prefix + 'North' });
    if (width === 390) await checkFolderScroll({ page, api, cli, mode, tap, press, screenshot });
    console.log(`PASS ${mode} ${width}×${height}: only South pinned, North unread, ${forkTitle} → ${sourceTitle} / ${anchor}. Screenshots: ${logPath}.${mode}-${width}-*.png`);
  } catch (error) {
    if (page) { writeFileSync(`${logPath}.failure.png`, await page.capture()); console.error(`Failure screenshot: ${logPath}.failure.png`); }
    throw error;
  } finally { page?.close(); await page?.exited(2000); await fixture.close(); }
}

for (const mode of ['Simple', 'Advanced']) for (const [width, height] of [[320, 568], [390, 844]]) await scenario(mode, width, height);
