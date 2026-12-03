import assert from 'node:assert/strict';

// Called from pwa-department-titles.mjs with its real map, disposable bots and CDP touch driver.
export async function checkMapControls({ page, tap, bot, mode }) {
  const { evaluate, send, until } = page;
  const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
  const editor = q('textarea[aria-label="Message bots on the map"]');
  const submit = q('button[aria-label="Send to tagged bots"]');
  const control = name => q(`button[aria-label="${name}"]`);
  const fit = control('Fit departments to view');
  const card = q(`[data-team-key] [data-bot-id="${bot.id}"]`);
  const widthOfCard = `${card}.getBoundingClientRect().width`;
  const percent = `parseInt(${fit}.textContent, 10)`;
  const draft = `@${bot.name} keep this packing list unsent\nCrates\nLabels\nSeals\nPaper\n@`;
  await until(`${editor} && ${card}?.checkVisibility({ visibilityProperty: true })`, 10000);

  const touchControl = async button => {
    await evaluate(`window.mapControlClick = new Promise(resolve => ${button}.addEventListener('click', () =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))), {once:true})); true`);
    await tap(button);
    assert(await evaluate(`Promise.race([window.mapControlClick, new Promise(resolve => setTimeout(() => resolve(false), 1200))])`),
      `${mode}: tap did not click ${button}`);
  };
  async function exercise(expectedDraft) {
    for (const name of ['Zoom in', 'Zoom out', 'Fit departments to view']) {
      const button = control(name);
      assert(await evaluate(`(() => {
        const e = ${button}, r = e.getBoundingClientRect();
        if (r.width < 40 || r.height < 40) return false;
        const clear = [${editor}, ${submit}].every(field => {
          const b = field.getBoundingClientRect();
          return r.bottom <= b.top || r.top >= b.bottom || r.right <= b.left || r.left >= b.right;
        });
        return clear && [r.left+6,r.right-6].every(x => [r.top+6,r.bottom-6].every(y => e.contains(document.elementFromPoint(x,y))));
      })()`), `${mode}: ${name} overlaps the composer or loses part of its touch target`);
    }
    await touchControl(fit);
    const bounds = `(() => {
      const rect = e => { const {left, right, top, bottom} = e.getBoundingClientRect(); return {left, right, top, bottom}; };
      return { canvas:rect(document.querySelector('[data-team-canvas]')), tiles:[...document.querySelectorAll('[data-team-key]')].map(rect) };
    })()`;
    await until(`(() => { const {canvas, tiles}=${bounds}; return tiles.every(r => r.left >= canvas.left-1 && r.right <= canvas.right+1 && r.top >= canvas.top-1 && r.bottom <= canvas.bottom+1); })()`, 3000)
      .catch(async cause => { throw new Error(`${mode}: Fit did not contain the departments: ${JSON.stringify(await evaluate(bounds))}`, { cause }); });
    const [fitted, label] = await evaluate(`[${widthOfCard}, ${percent}]`);
    assert(fitted > 0 && label > 0);
    await touchControl(control('Zoom in'));
    await until(`${percent} > ${label} && ${widthOfCard} > ${fitted + 1}`, 5000);
    const larger = await evaluate(widthOfCard), largerLabel = await evaluate(percent);
    await touchControl(control('Zoom in'));
    await until(`${percent} > ${largerLabel} && ${widthOfCard} > ${larger + 1}`, 5000);
    await touchControl(control('Zoom out'));
    await until(`${percent} === ${largerLabel} && Math.abs(${widthOfCard} - ${larger}) < 1`, 5000);
    await touchControl(fit);
    await until(`${percent} === ${label} && Math.abs(${widthOfCard} - ${fitted}) < 1`, 5000);
    assert.equal(await evaluate(`${editor}.value`), expectedDraft, `${mode}: touch changed or sent the draft`);
    assert.equal(await evaluate(`document.activeElement === ${editor} || window.mapEditorFocused`), false, `${mode}: map controls focused the editor`);
  }

  await evaluate(`${editor}.addEventListener('focus', () => { window.mapEditorFocused = true; }); window.mapEditorFocused = false`);
  await exercise('');
  const compact = await evaluate(`${editor}.getBoundingClientRect().height`);
  await tap(editor);
  await send('Input.insertText', { text: draft });
  await until(`!${submit}.disabled && ${editor}.getBoundingClientRect().height > ${compact} && ${q('[role="listbox"]')}`, 5000);
  await evaluate('window.mapEditorFocused = false');
  for (const [width, height] of [[390, 844], [390, 568], [1440, 900]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
    await until(`innerWidth === ${width} && innerHeight === ${height}`, 5000);
    await exercise(draft);
    console.log(`PASS: ${mode} ${width}×${height}: all three touch controls changed the map and left the draft unsent.`);
  }
}
