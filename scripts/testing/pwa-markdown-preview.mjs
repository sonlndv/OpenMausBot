import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchVerificationServer, runControlOmb } from '../control-omb.ts';
import { openHeadlessChrome } from './headless-chrome.ts';
import { fixtureApi } from './preview-fixture.ts';

assert(process.env.OMB_WEB_APP_BUILD, 'Set OMB_WEB_APP_BUILD to the isolated production renderer');
const build = resolve(process.env.OMB_WEB_APP_BUILD);
const html = readFileSync(join(build, 'index.html'), 'utf8');
const filename = 'audit-notes.md', heading = 'Field visit', body = 'Packing receipt 73.';
const draft = 'Field visit\nReview the packing list', addition = ' before leaving.';
const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
const editor = 'textarea[aria-label="Message Pepper"]';
const picker = '[data-chathead-threads]', title = `${picker} [data-chathead-conversation]`;
const drawer = 'button[aria-label="Open bot list"]';
const previewButton = `button[aria-label="Preview: ${filename}"]`;
const sentButton = `[role="log"] ${previewButton}`;

for (const mode of ['Simple', 'Advanced']) {
  const fixture = await launchVerificationServer({}, undefined, undefined, undefined, undefined, undefined, [], undefined, build);
  const { url, dataDir, logPath } = fixture.info;
  let page;
  try {
    assert.equal(await (await fetch(url)).text(), html, 'Fixture served a different build');
    const api = fixtureApi(url, { headers: { origin: url } });
    const cli = (...args) => runControlOmb([...args, '--url', url]);
    const { bot } = await cli('new-bot', '--name', 'Pepper');
    const starter = (await api('GET', '/api/bots')).bots.find(other => other.id !== bot.id);
    if (starter) await api('PATCH', `/api/bots/${starter.id}`, { welcomed: true });
    const selected = bot.activeTaskId, tasks = `/api/bots/${bot.id}/tasks`;
    await api('PATCH', `${tasks}/${selected}`, { title: 'Monday equipment' });
    const { task: neighbor } = await api('POST', tasks, { title: 'Tuesday equipment', select: false });
    const messages = async id => (await api('GET', `/api/threads/${id}/messages?limit=100`)).messages;
    const originalNeighbor = await messages(neighbor.threadId);
    writeFileSync(join(dataDir, filename), `# ${heading}\n\n${body}`);

    page = await openHeadlessChrome(join(dataDir, 'chrome-preview'));
    const { send, until, evaluate } = page;
    const tap = async selector => {
      await until(q(selector), 10000);
      await evaluate(`${q(selector)}.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})`);
      const hit = `(() => { const e = ${q(selector)}; if (!e || e.disabled) return null;
        const r = e.getBoundingClientRect(), x = r.x + r.width/2, y = r.y + r.height/2;
        return e.contains(document.elementFromPoint(x,y)) ? {x,y} : null; })()`;
      await until(hit, 8000);
      const point = await evaluate(hit);
      assert(point, `Lost touch target: ${selector}`);
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const select = async (id, name) => {
      await tap(picker);
      await tap(`[role="dialog"] [data-thread-chip="${id}"]`);
      await until(`${q(title)}?.textContent === ${JSON.stringify(name)}`, 8000);
    };
    const readAndBack = async trigger => {
      await tap(trigger);
      await until(`${q('dialog[open] [data-markdown-file]')}?.innerText.includes(${JSON.stringify(body)})`, 10000);
      assert.equal(await evaluate(`${q('dialog[open] .md-heading')}?.textContent`), heading);
      assert.equal(await evaluate(`${q('dialog[open] h2')}?.textContent`), filename);
      assert.equal(await evaluate(`${q('dialog[open] header button')}?.ariaLabel`), `Close preview: ${filename}`);
      await evaluate(`window.editorRefocused = false; ${q(editor)}.addEventListener('focus', () => { window.editorRefocused = true; }, { once: true })`);
      const { entries, currentIndex } = await send('Page.getNavigationHistory');
      assert(currentIndex > 0, 'Preview did not leave a browser Back entry');
      await send('Page.navigateToHistoryEntry', { entryId: entries[currentIndex - 1].id });
      await until(`!${q('dialog[open]')} && document.activeElement === ${q(trigger)}`, 8000);
      assert.equal(await evaluate('window.editorRefocused'), false, 'Back focused the editor');
      assert.equal(await evaluate(`${q(drawer)}?.ariaExpanded`), 'false', 'Back opened Bots');
      assert.equal(await evaluate(`${q(title)}?.textContent`), 'Monday equipment');
    };

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `if(location.origin === ${JSON.stringify(url)}) {
      localStorage.setItem('omb-email-gate','skipped'); localStorage.setItem('omb-advanced-mode', '${mode === 'Advanced' ? '1' : '0'}');
      for(const k of ['omb-analytics-opt-out','omb-simple-mode-prompt','grok-move-2026-11','teams-2026-11b','modelgo-offer-2026-11','whats-new-2026-11b','whats-new-2026-11c','whats-new-2026-12','modelgo-offer-2026-12','cloud-offer-2026-12','boat-credit-2026-11','github-star-dismissed','updates-consent','together-default','announcement']) localStorage.setItem(k,'1');
    }` });
    await send('Page.navigate', { url });
    await until(q('textarea[aria-label^="Message"]'), 25000);
    await tap(drawer);
    await tap(`[data-sidebar-bot-row="${bot.id}"]`);
    await until(q(editor), 10000);
    if (await evaluate(`${q(title)}?.textContent`) !== 'Monday equipment') await select(selected, 'Monday equipment');
    await tap(editor);
    await send('Input.insertText', { text: draft });
    await send('Page.setInterceptFileChooserDialog', { enabled: true });
    const add = '[data-tour="composer"] button[aria-label="Add"]';
    if (await evaluate(`!!${q(add)}`)) {
      await tap(add);
      await tap('[data-menu-key="attach"]');
    } else await tap('[data-tour="composer"] button[aria-label="Attach files"]');
    const { root } = await send('DOM.getDocument');
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-tour="composer"] input[type=file]' });
    await send('DOM.setFileInputFiles', { nodeId, files: [join(dataDir, filename)] });
    await readAndBack(previewButton);
    assert.equal(await evaluate(`${q(editor)}.value`), draft);
    assert(await evaluate(`!!${q('[aria-label="Remove file"]')}`));
    await tap(editor);
    for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'End', code: 'End', windowsVirtualKeyCode: 35, modifiers: 2 });
    await send('Input.insertText', { text: addition });
    const completed = draft + addition;
    assert.equal(await evaluate(`${q(editor)}.value`), completed);

    await select(neighbor.threadId, 'Tuesday equipment');
    await until(`${q(editor)}?.value === '' && !${q(previewButton)}`, 8000);
    await select(selected, 'Monday equipment');
    const previousLoad = await evaluate('performance.timeOrigin');
    await send('Page.reload');
    await until(`performance.timeOrigin !== ${previousLoad}`, 10000);
    await until(q('textarea[aria-label^="Message"]'), 25000);
    await tap(drawer);
    await tap(`[data-sidebar-bot-row="${bot.id}"]`);
    await until(q(editor), 10000);
    if (await evaluate(`${q(title)}?.textContent`) !== 'Monday equipment') await select(selected, 'Monday equipment');
    await until(`${q(editor)}?.value === ${JSON.stringify(completed)} && !!${q(previewButton)}`, 25000);
    await readAndBack(previewButton);
    await tap('[data-tour="composer"] button[aria-label="Send message"], [data-tour="composer"] button[aria-label="Send"]');
    await until(q(sentButton), 10000);
    await cli('wait', '--bot', bot.id, '--task', selected, '--timeout', '25');
    await readAndBack(sentButton);
    assert.equal(await evaluate(`${q(editor)}.value`), '');
    const submitted = (await messages(selected)).filter(message => message.role === 'user');
    assert.equal(submitted.length, 1);
    assert.equal(submitted[0].text.split('\n\n<attached-file')[0], completed);
    assert.equal(submitted[0].text.match(/<attached-file /g)?.length, 1);
    assert(submitted[0].text.includes(`name="${filename}"`));
    const draftUrl = await evaluate(`performance.getEntriesByType('resource').find(r => new URL(r.name).pathname === '/api/files/draft-preview')?.name`);
    assert(draftUrl, 'Restored attachment never used its draft grant');
    assert.equal((await fetch(draftUrl)).status, 404, 'A sent file remained available through its draft grant');
    await select(neighbor.threadId, 'Tuesday equipment');
    await until(`${q(editor)}?.value === '' && !${q(previewButton)}`, 8000);
    assert.deepEqual(await messages(neighbor.threadId), originalNeighbor);
    if (mode === 'Advanced') {
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await send('Emulation.setTouchEmulationEnabled', { enabled: false });
      const press = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
        for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode, modifiers });
      };
      await press('k', 'KeyK', 75, 2);
      await until(`document.activeElement === ${q('[role="dialog"] input')}`, 5000);
      await send('Input.insertText', { text: filename });
      const result = q('[role="dialog"] button:has(mark)');
      await until(`${result}?.querySelector('mark')?.textContent === ${JSON.stringify(filename)}`, 8000);
      const excerpt = await evaluate(`${result}.innerText`);
      assert(excerpt.includes(addition.trim()) && !excerpt.includes('<attached-') && !excerpt.includes(dataDir), excerpt);
      await press('Enter', 'Enter', 13);
      await until(`!${q('[role="dialog"]')} && !!${q(`[role="log"] [data-mid="${submitted[0].id}"]`)}`, 10000);
      console.log('PASS desktop search: the visible filename was highlighted and Enter opened the exact message from another thread.');
    }
    console.log(`PASS ${mode}: staged and restored preview, Back to the same draft, one send, sent preview and Back. Neighbor unchanged.`);
  } catch (error) {
    if (page) writeFileSync(`${logPath}.markdown-preview.png`, await page.capture());
    throw error;
  } finally {
    page?.close(); await page?.exited(2000); await fixture.close();
  }
}
