import assert from 'node:assert/strict';

// Continues the phone choices replay with its unread North thread and its pinned South neighbour.
export async function checkInboxReveal({ page, tap, openList, botState, poll, north, south, screenshot, northTitle }) {
  const { evaluate, send, until } = page;
  const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
  const sheet = q('[data-inbox-panel="sheet"]'), side = q('[data-inbox-panel="side"]');
  const inbox = q('[data-sidebar-inbox]');
  const pin = q('[data-inbox-pinned] [data-pinned-row][aria-label*="South"]');
  const active = q(`[data-inbox-active] button[aria-label*="${northTitle}"]`);
  const finished = q(`[data-inbox-finished] button[aria-label*="${northTitle}"]`);
  const editor = q('textarea[aria-label="Message Tess"]');
  const draft = 'Keep the south delivery note here.';
  const selected = id => poll(async () => (await botState()).threadId === id, `Server did not retain ${id}`);
  const openSheet = async () => { await openList(); await tap(inbox); await until(sheet, 6000); };

  await tap(q('[data-thread-panel] [data-thread-back], [data-thread-panel] button[aria-label^="Close"]'));
  await openSheet();
  const toggle = q('[data-inbox-pin]');
  const was = await evaluate(`${toggle}.ariaLabel`);
  await tap(toggle);
  await until(`${sheet} && ${toggle}.ariaLabel !== ${JSON.stringify(was)}`, 5000);
  await tap(pin);
  await until(`!${sheet} && ${editor}`, 8000);
  await selected(south);
  await tap(editor);
  await send('Input.insertText', { text: draft });
  await openSheet();
  await until(`${pin}?.getAttribute('aria-current') === 'page'`, 5000);
  await tap(pin);
  await until(`!${sheet} && ${editor}?.value === ${JSON.stringify(draft)}`, 8000);
  assert((await botState()).tasks.find(task => task.threadId === north)?.unread, 'Reopening South read North');

  await openSheet();
  await tap(active);
  const transcript = q('[role="log"]');
  const northVisible = `${transcript}?.innerText.includes('North gate: slate crates.')`;
  await until(`!${sheet} && ${northVisible} && ${editor}?.value === ''`, 8000);
  await selected(north);
  await screenshot('inbox-revealed');

  // Keep the touch input while widening so a device or pointer guess cannot pass.
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: true });
  await tap(inbox);
  await until(side, 6000);
  await tap(finished);
  await until(`${side} && ${northVisible}`, 8000);
  await tap(pin);
  await selected(south);
  await until(`${side} && ${editor}?.value === ${JSON.stringify(draft)}`, 8000);
  const fits = await evaluate(`(() => {const c=${editor}.getBoundingClientRect(), p=${side}.getBoundingClientRect();
    return c.width > 0 && p.width > 0 && c.right <= p.left && ${editor}.contains(document.elementFromPoint(c.x+c.width/2,c.y+c.height/2));})()`);
  assert(fits, 'Inbox covers the chat instead of staying beside it');
  await screenshot('inbox-beside-chat');
}
