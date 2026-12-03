import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

// Continues pwa-phone-thread-choices with the same production PWA and disposable server.
export async function checkFolderScroll({ page, api, cli, mode, tap, press, screenshot }) {
  const { send, evaluate, until } = page;
  const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
  const { bot } = await cli('new-bot', '--name', 'Juniper');
  const base = `/api/bots/${bot.id}`;
  const folder = async name => (await api('POST', `${base}/projects`, { name })).project.id;
  const create = async (title, projectId) => (await api('POST', `${base}/tasks`, { title, projectId, select: false })).task.threadId;
  const plans = await folder('Planting plans');
  await api('PATCH', `${base}/tasks/${bot.activeTaskId}`, { projectId: plans, title: 'Inventory for the sheltered northeast planting beds' });
  const frame = q(`[data-sidebar-thread-viewport="${bot.id}"]`);
  const list = q(`[role="group"][aria-label="Juniper threads"]`);
  const row = id => q(`[data-sidebar-thread-row="${id}"]`);
  const drawer = q('[aria-label="Open bot list"]');
  const toggle = name => q(`button[aria-label="${name}"]`);
  const menuItem = name => `[...document.querySelectorAll('[data-thread-overlay] button')].find(b => b.innerText.trim() === ${JSON.stringify(name)})`;
  const sizes = [[390, 844], [820, 1180], [1440, 900]];
  const size = async ([width, height]) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width !== 1440 });
    await send('Emulation.setTouchEmulationEnabled', { enabled: width !== 1440, maxTouchPoints: 1 });
    await until(`innerWidth === ${width}`, 6000);
    if (width === 390 && await evaluate(`${drawer}.ariaExpanded !== 'true'`)) await tap(drawer);
    const expand = toggle('Expand Juniper threads');
    await until(`${list}?.getBoundingClientRect().width > 0 || ${expand}?.getBoundingClientRect().width > 0`, 8000);
    if (await evaluate(`!!${expand}?.getBoundingClientRect().width`)) await tap(expand);
    await until(`${list}?.getBoundingClientRect().width > 0`, 8000);
  };
  const metrics = `(() => {
    const frame = ${frame}, bounds = frame.getBoundingClientRect();
    const rects = [...frame.querySelectorAll('[data-sidebar-thread-row], input[aria-label="Rename thread"]')].map(node =>
      (node.matches('input') ? node.parentElement.parentElement : node.parentElement).getBoundingClientRect());
    return { count: rects.length, height: bounds.height, natural: frame.firstElementChild.getBoundingClientRect().height,
      fullyVisible: rects.filter(r => r.top >= bounds.top - 0.5 && r.bottom <= bounds.bottom + 0.5).length,
      partlyVisible: rects.filter(r => r.bottom > bounds.top + 0.5 && r.top < bounds.bottom - 0.5).length,
      heights: rects.map(r => r.height) };
  })()`;
  const atTop = async count => {
    await until(`${frame} && ${metrics}.count === ${count}`, 8000);
    await evaluate(`${frame}.scrollIntoView({block:'center',behavior:'instant'}); ${frame}.scrollTop = 0`);
    const visible = Math.min(5, count);
    await until(`${metrics}.fullyVisible === ${visible} && ${metrics}.partlyVisible === ${visible}`, 6000);
    const s = await evaluate(metrics);
    if (count <= 5) assert(Math.abs(s.height - s.natural) < 1, `Blank space or clipping at ${count} rows`);
    else assert(s.height < s.natural, 'Extra rows grew the outer sidebar');
    return s;
  };
  // Every filed row sits in its folder, above and outside the scroller, with no clipping ancestor of its own.
  const foldersOpen = async filed => {
    await until(`${list}.querySelectorAll('[data-sidebar-project] [data-sidebar-thread-row]').length === ${filed}`, 8000);
    assert(await evaluate(`(() => {
      const f = ${frame}, rows = [...${list}.querySelectorAll('[data-sidebar-project] [data-sidebar-thread-row]')];
      return rows.every(r => !f?.contains(r) && (!f || (r.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING)) &&
        r.parentElement.getBoundingClientRect().height > 0 &&
        [...function* () { for (let e = r.parentElement; e && e !== ${list}; e = e.parentElement) yield e; }()].every(e => getComputedStyle(e).overflowY === 'visible'));
    })()`), 'A folder thread was clipped or placed in the unfiled scroller');
  };

  // Close the preceding Inbox check's desktop panel before exercising tablet width.
  const closeInbox = toggle('Close inbox');
  if (await evaluate(`!!${closeInbox}?.getBoundingClientRect().width`)) await tap(closeInbox);
  await size(sizes[0]);
  await foldersOpen(1);
  assert.equal(await evaluate(`!!${frame}`), false, 'Scroller shown without unfiled threads');
  const plots = await folder('Plot notes');
  await create('Seed count', plans); await create('Bed labels', plans);
  await create('Plot west', plots); await create('Plot east', plots);
  await foldersOpen(5);
  assert.equal(await evaluate(`!!${frame}`), false, 'Folder threads entered the unfiled scroller');

  const last = await create('Loose ledger');
  for (const title of ['Loose receipt', 'Loose tally', 'Loose invoice', 'Loose seed order']) await create(title);
  const five = new Map();
  for (const dimensions of sizes) {
    await size(dimensions);
    await foldersOpen(5);
    five.set(dimensions[0], (await atTop(5)).height);
  }

  await create('Loose payment'); await create('Loose receipt copy');
  const wrapping = await create('Compost, mulch and drip line deliveries for the sheltered northeast beds before frost');
  for (const dimensions of sizes) {
    const [width] = dimensions;
    await size(dimensions);
    await foldersOpen(5);
    const s = await atTop(8);
    assert(Math.abs(s.height - five.get(width)) <= 2 || width === 390, `Older unfiled threads moved other bots at ${width}px: ${s.height} vs ${five.get(width)}`);
    assert(await evaluate(`(() => {const f=${frame}, loose=${row(last)}; return [...${list}.querySelectorAll('[data-sidebar-folder-label]')].length === 2 &&
      [...${list}.querySelectorAll('[data-sidebar-folder-label]')].every(label => label.compareDocumentPosition(loose) & Node.DOCUMENT_POSITION_FOLLOWING) &&
      f.contains(loose) && !${list}.textContent.includes('Show all');})()`), 'Folders or unfiled threads misplaced');
    await screenshot(`folder-first-${width}`);
    if (width === 390) {
      assert(Math.max(...s.heights) > Math.min(...s.heights) + 4, 'Fixture did not wrap a phone title');
      await tap(`${row(wrapping)}.parentElement.querySelector('button[aria-expanded]')`);
      await tap(menuItem('Rename thread'));
      await until(`${frame}.querySelector('input[aria-label="Rename thread"]')`, 5000);
      await atTop(8);
      await press('Escape', 27);
      await atTop(8);
    }
    const point = await evaluate(`(() => {const f=${frame}, r=f.getBoundingClientRect(), x=r.x+r.width/2,y=r.y+r.height*0.75; return f.contains(document.elementFromPoint(x,y)) ? {x,y} : null;})()`);
    assert(point, `Cannot point at the thread scroller at ${width}px`);
    if (width === 1440) {
      await send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...point, deltaX: 0, deltaY: 80 });
    } else {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      for (let step = 1; step <= 6; step++) {
        await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x, y: point.y - step * 12 }] });
        await sleep(20);
      }
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await until(`${frame}.scrollTop > 10`, 5000);
    // Tab from the neighbouring row's last action must both reach and reveal the final unfiled thread.
    const beforeLast = await evaluate(`${frame}.querySelectorAll('[data-sidebar-thread-row]')[6].dataset.sidebarThreadRow`);
    await evaluate(`${row(beforeLast)}.parentElement.querySelector('button[aria-expanded]').focus()`);
    await press('Tab', 9);
    await until(`(() => {const e=${row(last)}, r=e.getBoundingClientRect();return document.activeElement === e && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()`, 5000);
    await screenshot(`local-scroll-${width}`);
  }

  // A folder larger than the unfiled allowance stays fully open and leaves the unfiled scroller as it was.
  await size(sizes[0]);
  const phone = (await atTop(8)).height;
  for (let i = 1; i <= 6; i++) await create(`Extra bed ${i}`, plans);
  await foldersOpen(11);
  assert.equal(await evaluate(`${list}.querySelectorAll('[data-sidebar-project="${plans}"] [data-sidebar-thread-row]').length`), 9);
  assert(Math.abs((await atTop(8)).height - phone) <= 2, 'Folder threads changed the unfiled allowance');
  await tap(row(last));
  await until(`${drawer}.ariaExpanded === 'false' && ${q('[data-chathead-threads]')}?.innerText.includes('Loose ledger')`, 8000);
  await tap(q('[data-chathead-threads]'));
  await until(`document.querySelectorAll('[role="dialog"] [data-thread-chip]').length === 19`, 6000);
  assert.equal(await evaluate(`${q(`[role="dialog"] [data-thread-chip="${last}"]`)}.ariaSelected`), 'true');
  console.log(`PASS ${mode}: folders fully open at 1/5/11 threads, five-row unfiled scroller at 5/8, wrapping and rename, touch/wheel scroll, keyboard reach and full picker.`);
}
