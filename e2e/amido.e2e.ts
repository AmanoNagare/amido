import { expect, test, type Locator, type Page } from '@playwright/test';

const SLIDE_LOGICAL_WIDTH = 1280;

async function getCanvasScale(page: Page): Promise<number> {
  const surface = page.locator('.stage-surface');
  const box = await surface.boundingBox();
  if (!box) throw new Error('Stage surface bounding box not found');
  return box.width / SLIDE_LOGICAL_WIDTH;
}

async function getRect(locator: Locator) {
  return await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
  });
}

async function getComputedSpacing(locator: Locator, prop: 'margin' | 'padding') {
  return await locator.evaluate((el, p) => {
    const cs = window.getComputedStyle(el);
    return {
      top: parseFloat(cs[`${p}Top` as keyof CSSStyleDeclaration] as string),
      right: parseFloat(cs[`${p}Right` as keyof CSSStyleDeclaration] as string),
      bottom: parseFloat(cs[`${p}Bottom` as keyof CSSStyleDeclaration] as string),
      left: parseFloat(cs[`${p}Left` as keyof CSSStyleDeclaration] as string),
    };
  }, prop);
}

function inspectorSection(page: Page, heading: string): Locator {
  return page.locator('.inspector-body section.group').filter({
    has: page.locator('h3', { hasText: heading }),
  });
}

async function getInspectorSpacingValues(page: Page, heading: 'Margin (px)' | 'Padding (px)') {
  const inputs = inspectorSection(page, heading).locator('input[type="number"]');
  return {
    top: Number(await inputs.nth(0).inputValue()),
    right: Number(await inputs.nth(1).inputValue()),
    bottom: Number(await inputs.nth(2).inputValue()),
    left: Number(await inputs.nth(3).inputValue()),
  };
}

async function setInspectorSpacingValues(
  page: Page,
  heading: 'Margin (px)' | 'Padding (px)',
  values: Partial<{ top: number; right: number; bottom: number; left: number }>,
) {
  const inputs = inspectorSection(page, heading).locator('input[type="number"]');
  if (values.top !== undefined) await inputs.nth(0).fill(String(values.top));
  if (values.right !== undefined) await inputs.nth(1).fill(String(values.right));
  if (values.bottom !== undefined) await inputs.nth(2).fill(String(values.bottom));
  if (values.left !== undefined) await inputs.nth(3).fill(String(values.left));
}

async function dragHandle(
  page: Page,
  handle: Locator,
  dxScreen: number,
  dyScreen: number,
  options?: { shift?: boolean; steps?: number },
) {
  const box = await handle.boundingBox();
  if (!box) throw new Error('Drag handle bounding box not found');
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;

  if (options?.shift) {
    await page.keyboard.down('Shift');
  }
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dxScreen, startY + dyScreen, { steps: options?.steps ?? 10 });
  await page.mouse.up();
  if (options?.shift) {
    await page.keyboard.up('Shift');
  }
}

test.describe('Amido E2E Real Browser Acceptance Suite', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.stage-surface .amido-container.is-root')).toBeVisible();
  });

  test('1. Recursive 4-direction split keeps focus on target across fractal nesting', async ({
    page,
  }) => {
    const root = page.locator('.stage-surface .amido-container.is-root');
    const rootId = await root.getAttribute('data-container-id');
    expect(rootId).toBeTruthy();

    // Split root right twice -> 2 horizontal children, focus remains on root
    await root.locator('> .split-btn.split-right').click();
    await expect(page.locator('.stage-surface .amido-container.is-primary-selected')).toHaveAttribute(
      'data-container-id',
      rootId!,
    );

    await root.locator('> .split-btn.split-right').click();
    await expect(page.locator('.stage-surface .amido-container.is-primary-selected')).toHaveAttribute(
      'data-container-id',
      rootId!,
    );
    await expect(root.locator('> .amido-slot > .amido-container')).toHaveCount(2);

    // Split root bottom -> wraps existing 2 horizontal children into an orthogonal wrapper + new bottom child
    await root.locator('> .split-btn.split-bottom').click();
    await expect(page.locator('.stage-surface .amido-container.is-primary-selected')).toHaveAttribute(
      'data-container-id',
      rootId!,
    );
    await expect(root.locator('> .amido-slot > .amido-container')).toHaveCount(2);

    const topWrapper = root.locator('> .amido-slot > .amido-container').nth(0);
    const bottomChild = root.locator('> .amido-slot > .amido-container').nth(1);
    await expect(topWrapper.locator('> .amido-slot > .amido-container')).toHaveCount(2);

    // Select bottom child and split it twice -> nested grandchildren, focus remains on bottom child
    const bottomId = await bottomChild.getAttribute('data-container-id');
    await bottomChild.click();
    await expect(page.locator('.stage-surface .amido-container.is-primary-selected')).toHaveAttribute(
      'data-container-id',
      bottomId!,
    );

    await bottomChild.locator('> .split-btn.split-right').click();
    await bottomChild.locator('> .split-btn.split-right').click();
    await expect(bottomChild.locator('> .amido-slot > .amido-container')).toHaveCount(2);
    await expect(page.locator('.stage-surface .amido-container.is-primary-selected')).toHaveAttribute(
      'data-container-id',
      bottomId!,
    );
  });

  test('2. Zero-gap adjacency between sibling containers with margin: 0', async ({ page }) => {
    // Open Default Settings tab and set default margin to 0 so new siblings spawn with 0 margin
    await page.getByRole('tab', { name: 'デフォルト設定' }).click();
    const defaultsPanel = page.locator('section[aria-label="新規コンテナのデフォルト設定"]');
    await defaultsPanel.locator('input[aria-label="デフォルト Margin 上"]').fill('0');
    await defaultsPanel.locator('input[aria-label="デフォルト Margin 右"]').fill('0');
    await defaultsPanel.locator('input[aria-label="デフォルト Margin 下"]').fill('0');
    await defaultsPanel.locator('input[aria-label="デフォルト Margin 左"]').fill('0');

    const root = page.locator('.stage-surface .amido-container.is-root');
    await root.locator('> .split-btn.split-right').click();
    await root.locator('> .split-btn.split-right').click();

    const leftChild = root.locator('> .amido-slot > .amido-container').nth(0);
    const rightChild = root.locator('> .amido-slot > .amido-container').nth(1);

    const leftRect = await getRect(leftChild);
    const rightRect = await getRect(rightChild);

    expect(Math.abs(rightRect.left - leftRect.right)).toBeLessThan(1);
    expect(Math.abs(leftRect.top - rightRect.top)).toBeLessThan(1);
    expect(Math.abs(leftRect.height - rightRect.height)).toBeLessThan(1);
  });

  test('3. Single-side margin drag (no Shift) moves ONLY dragged edge 1:1 without shifting opposite edge or sibling', async ({
    page,
  }) => {
    const root = page.locator('.stage-surface .amido-container.is-root');
    await root.locator('> .split-btn.split-right').click();
    await root.locator('> .split-btn.split-right').click();

    const leftChild = root.locator('> .amido-slot > .amido-container').nth(0);
    const rightChild = root.locator('> .amido-slot > .amido-container').nth(1);

    await leftChild.click();
    const scale = await getCanvasScale(page);

    const beforeLeftRect = await getRect(leftChild);
    const beforeRightRect = await getRect(rightChild);
    const beforeInspector = await getInspectorSpacingValues(page, 'Margin (px)');

    // Drag RIGHT margin handle leftward by +40 logical px (inward) WITHOUT Shift
    const logicalDeltaRight = 40;
    const screenDeltaRight = logicalDeltaRight * scale;
    await dragHandle(page, leftChild.locator('> .margin-handle.side-right'), -screenDeltaRight, 0);

    const afterRightDragLeftRect = await getRect(leftChild);
    const afterRightDragRightRect = await getRect(rightChild);
    const afterRightInspector = await getInspectorSpacingValues(page, 'Margin (px)');

    // Inspector right margin increases 1:1; all other sides stay identical
    expect(Math.abs(afterRightInspector.right - (beforeInspector.right + logicalDeltaRight))).toBeLessThanOrEqual(1);
    expect(afterRightInspector.left).toBe(beforeInspector.left);
    expect(afterRightInspector.top).toBe(beforeInspector.top);
    expect(afterRightInspector.bottom).toBe(beforeInspector.bottom);

    // Left edge of dragged box and entire sibling box must NOT move (< 0.5px)
    expect(Math.abs(afterRightDragLeftRect.left - beforeLeftRect.left)).toBeLessThan(0.5);
    expect(Math.abs(afterRightDragLeftRect.right - (beforeLeftRect.right - screenDeltaRight))).toBeLessThan(1.5);
    expect(Math.abs(afterRightDragRightRect.left - beforeRightRect.left)).toBeLessThan(0.5);
    expect(Math.abs(afterRightDragRightRect.right - beforeRightRect.right)).toBeLessThan(0.5);
    expect(Math.abs(afterRightDragRightRect.width - beforeRightRect.width)).toBeLessThan(0.5);

    // Now drag LEFT margin handle rightward by +30 logical px WITHOUT Shift
    const beforeLeftDragRect = await getRect(leftChild);
    const beforeLeftDragInspector = await getInspectorSpacingValues(page, 'Margin (px)');
    const logicalDeltaLeft = 30;
    const screenDeltaLeft = logicalDeltaLeft * scale;
    await dragHandle(page, leftChild.locator('> .margin-handle.side-left'), screenDeltaLeft, 0);

    const afterLeftDragRect = await getRect(leftChild);
    const afterLeftDragRightRect = await getRect(rightChild);
    const afterLeftDragInspector = await getInspectorSpacingValues(page, 'Margin (px)');

    expect(Math.abs(afterLeftDragInspector.left - (beforeLeftDragInspector.left + logicalDeltaLeft))).toBeLessThanOrEqual(1);
    expect(afterLeftDragInspector.right).toBe(beforeLeftDragInspector.right);
    expect(Math.abs(afterLeftDragRect.right - beforeLeftDragRect.right)).toBeLessThan(0.5);
    expect(Math.abs(afterLeftDragRect.left - (beforeLeftDragRect.left + screenDeltaLeft))).toBeLessThan(1.5);
    expect(Math.abs(afterLeftDragRightRect.left - beforeRightRect.left)).toBeLessThan(0.5);
  });

  test('4. Shift-key symmetric mirror drag updates opposite sides simultaneously for margin and padding', async ({
    page,
  }) => {
    const root = page.locator('.stage-surface .amido-container.is-root');
    await root.locator('> .split-btn.split-right').click();
    const box = root.locator('> .amido-slot > .amido-container').nth(0);
    await box.click();

    const scale = await getCanvasScale(page);
    const beforeMargin = await getInspectorSpacingValues(page, 'Margin (px)');
    const beforeRect = await getRect(box);

    // Shift + drag LEFT margin handle rightward by +36 logical px
    const logicalDeltaM = 36;
    await dragHandle(page, box.locator('> .margin-handle.side-left'), logicalDeltaM * scale, 0, {
      shift: true,
    });

    const afterMargin = await getInspectorSpacingValues(page, 'Margin (px)');
    const afterRect = await getRect(box);

    expect(Math.abs(afterMargin.left - (beforeMargin.left + logicalDeltaM))).toBeLessThanOrEqual(1);
    expect(afterMargin.right).toBe(afterMargin.left); // both started at 6 -> equal mirror
    expect(afterMargin.top).toBe(beforeMargin.top);
    expect(afterMargin.bottom).toBe(beforeMargin.bottom);
    expect(Math.abs(afterRect.left - beforeRect.left - (beforeRect.right - afterRect.right))).toBeLessThan(1.5);

    // Shift + drag TOP padding handle downward by +24 logical px
    const beforePadding = await getInspectorSpacingValues(page, 'Padding (px)');
    const logicalDeltaP = 24;
    await dragHandle(page, box.locator('> .padding-handle.side-top'), 0, logicalDeltaP * scale, {
      shift: true,
    });

    const afterPadding = await getInspectorSpacingValues(page, 'Padding (px)');
    expect(Math.abs(afterPadding.top - (beforePadding.top + logicalDeltaP))).toBeLessThanOrEqual(1);
    expect(afterPadding.bottom).toBe(afterPadding.top); // both started at 16 -> equal mirror
    expect(afterPadding.left).toBe(beforePadding.left);
    expect(afterPadding.right).toBe(beforePadding.right);
  });

  test('5. Ctrl+Click multi-select on text-filled leaves, toggle-off, and non-negative batch drag across mismatched paddings', async ({
    page,
  }) => {
    const root = page.locator('.stage-surface .amido-container.is-root');
    await root.locator('> .split-btn.split-right').click();
    await root.locator('> .split-btn.split-right').click();
    await root.locator('> .split-btn.split-right').click();

    const c1 = root.locator('> .amido-slot > .amido-container').nth(0);
    const c2 = root.locator('> .amido-slot > .amido-container').nth(1);
    const c3 = root.locator('> .amido-slot > .amido-container').nth(2);

    // Enter text into all 3 leaves so textareas are actively populated
    await c1.locator('textarea.amido-text-editor').fill('Box Alpha');
    await c2.locator('textarea.amido-text-editor').fill('Box Beta');
    await c3.locator('textarea.amido-text-editor').fill('Box Gamma');

    // Click c1 textarea normally -> single select
    await c1.locator('textarea.amido-text-editor').click();
    await expect(page.locator('.stage-surface .amido-container.is-selected')).toHaveCount(1);

    // Ctrl+Click c2 textarea -> 2 selected
    await c2.locator('textarea.amido-text-editor').click({ modifiers: ['Control'] });
    await expect(page.locator('.stage-surface .amido-container.is-selected')).toHaveCount(2);
    await expect(page.locator('.inspector-pane .node-badge')).toHaveText('2 個選択中');

    // Ctrl+Click c3 textarea -> 3 selected
    await c3.locator('textarea.amido-text-editor').click({ modifiers: ['Control'] });
    await expect(page.locator('.stage-surface .amido-container.is-selected')).toHaveCount(3);
    await expect(page.locator('.inspector-pane .node-badge')).toHaveText('3 個選択中');

    // Ctrl+Click c2 textarea -> toggles c2 OFF (2 remain: c1 and c3)
    await c2.locator('textarea.amido-text-editor').click({ modifiers: ['Control'] });
    await expect(page.locator('.stage-surface .amido-container.is-selected')).toHaveCount(2);
    await expect(c1).toHaveClass(/is-selected/);
    await expect(c2).not.toHaveClass(/is-selected/);
    await expect(c3).toHaveClass(/is-selected/);

    // Prepare mismatched paddings: c1 padding.left = 0, c2 padding.left = 20
    await c1.locator('textarea.amido-text-editor').click();
    await setInspectorSpacingValues(page, 'Padding (px)', { left: 0 });
    await c2.locator('textarea.amido-text-editor').click();
    await setInspectorSpacingValues(page, 'Padding (px)', { left: 20 });

    // Multi-select c1 + c2 (c2 becomes primary so its handles are active)
    await c1.locator('textarea.amido-text-editor').click();
    await c2.locator('textarea.amido-text-editor').click({ modifiers: ['Control'] });
    await expect(page.locator('.stage-surface .amido-container.is-selected')).toHaveCount(2);

    // Drag c2's left padding handle leftward (negative direction: -12 logical px)
    // c1 (0px) must clamp cleanly to 0px without going negative; c2 (20px) becomes ~8px
    const scale = await getCanvasScale(page);
    await dragHandle(page, c2.locator('> .padding-handle.side-left'), -12 * scale, 0);

    const c1Pad = await getComputedSpacing(c1, 'padding');
    const c2Pad = await getComputedSpacing(c2, 'padding');

    expect(c1Pad.left).toBe(0);
    expect(c2Pad.left).toBeGreaterThanOrEqual(7);
    expect(c2Pad.left).toBeLessThanOrEqual(9);
  });

  test('6. Independent background alpha keeps text color fully opaque (alpha = 1)', async ({
    page,
  }) => {
    const root = page.locator('.stage-surface .amido-container.is-root');
    await root.locator('> .split-btn.split-right').click();
    const card = root.locator('> .amido-slot > .amido-container').nth(0);
    const textarea = card.locator('textarea.amido-text-editor');

    await textarea.fill('Opaque Text on Translucent Box');
    await textarea.click();

    const bgSection = inspectorSection(page, '背景・比率');
    await bgSection.locator('input[type="color"]').fill('#3b82f6');
    // First .small-num inside 背景・比率 is backgroundAlpha (%)
    const bgAlphaNum = bgSection.locator('input.small-num').nth(0);
    await bgAlphaNum.fill('35');

    const styles = await card.evaluate((el) => {
      const containerCs = window.getComputedStyle(el);
      const ta = el.querySelector('textarea') as HTMLElement;
      const textCs = window.getComputedStyle(ta);
      return {
        bgColor: containerCs.backgroundColor,
        containerOpacity: containerCs.opacity,
        textColor: textCs.color,
        textOpacity: textCs.opacity,
      };
    });

    expect(styles.bgColor).toMatch(/rgba\(\s*59,\s*130,\s*246,\s*0\.35\s*\)/);
    expect(styles.containerOpacity).toBe('1');
    // Text color must remain opaque rgb(...) (alpha = 1), never rgba(..., <1)
    expect(styles.textColor).toMatch(/^rgb\(\s*15,\s*23,\s*42\s*\)$/);
    expect(styles.textOpacity).toBe('1');
  });

  test('7. Default Settings tab applies to new containers and slide pointer drag reorders slides', async ({
    page,
  }) => {
    await page.getByRole('tab', { name: 'デフォルト設定' }).click();
    const defaultsPanel = page.locator('section[aria-label="新規コンテナのデフォルト設定"]');
    await expect(defaultsPanel).toBeVisible();

    // Customize defaults: Margin = 14 all around, Padding = 22 all around
    for (const side of ['上', '右', '下', '左']) {
      await defaultsPanel.locator(`input[aria-label="デフォルト Margin ${side}"]`).fill('14');
      await defaultsPanel.locator(`input[aria-label="デフォルト Padding ${side}"]`).fill('22');
    }

    // Create a new child container -> should inherit 14px margin & 22px padding
    const root = page.locator('.stage-surface .amido-container.is-root');
    await root.locator('> .split-btn.split-right').click();
    const child = root.locator('> .amido-slot > .amido-container').nth(0);

    const computedMargin = await getComputedSpacing(child, 'margin');
    const computedPadding = await getComputedSpacing(child, 'padding');
    expect(computedMargin).toEqual({ top: 14, right: 14, bottom: 14, left: 14 });
    expect(computedPadding).toEqual({ top: 22, right: 22, bottom: 22, left: 22 });

    // Switch back to Style tab, modify child margin, then click "デフォルトに戻す" -> restores to 14px
    await page.getByRole('tab', { name: 'スタイル' }).click();
    await child.click();
    await setInspectorSpacingValues(page, 'Margin (px)', { top: 40, left: 40 });
    await inspectorSection(page, 'Margin (px)').locator('button.reset-btn').click();
    expect(await getComputedSpacing(child, 'margin')).toEqual({
      top: 14,
      right: 14,
      bottom: 14,
      left: 14,
    });

    // Slide management: add 2 more slides -> Slide 1, Slide 2, Slide 3
    const addSlideBtn = page.locator('.slide-list-pane .add-slide-btn');
    await addSlideBtn.click();
    await addSlideBtn.click();

    const slideNames = page.locator('.slide-list-pane .slide-card .slide-name');
    await expect(slideNames).toHaveText(['Slide 1', 'Slide 2', 'Slide 3']);

    // Pointer-drag Slide 3 above Slide 1
    const card1 = page.locator('.slide-list-pane .slide-card').nth(0);
    const card3 = page.locator('.slide-list-pane .slide-card').nth(2);
    const box1 = await card1.boundingBox();
    const box3 = await card3.boundingBox();
    if (!box1 || !box3) throw new Error('Slide card bounding box not found');

    await page.mouse.move(box3.x + box3.width / 2, box3.y + box3.height / 2);
    await page.mouse.down();
    await page.mouse.move(box1.x + box1.width / 2, box1.y + 10, { steps: 12 });
    await page.mouse.up();

    await expect(slideNames).toHaveText(['Slide 3', 'Slide 1', 'Slide 2']);
  });

  test('8. Direct image placement (paste, drag-and-drop, inspector), box-model tracking, fit toggle, and clear', async ({
    page,
  }) => {
    // 4x4 valid PNG (vibrant blue) encoded as base64
    const SAMPLE_PNG_BASE64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAADklEQVR4nGNg+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0284c7"/><stop offset="100%" stop-color="#6366f1"/></linearGradient></defs><rect width="320" height="200" fill="url(#g)"/><circle cx="90" cy="100" r="46" fill="rgba(255,255,255,0.28)"/><rect x="156" y="58" width="124" height="24" rx="8" fill="#ffffff"/><rect x="156" y="96" width="92" height="16" rx="6" fill="rgba(255,255,255,0.75)"/><rect x="156" y="124" width="110" height="16" rx="6" fill="rgba(255,255,255,0.55)"/></svg>`;

    const root = page.locator('.stage-surface .amido-container.is-root');
    await root.locator('> .split-btn.split-right').click();
    await root.locator('> .split-btn.split-right').click();

    const leftBox = root.locator('> .amido-slot > .amido-container').nth(0);
    const rightBox = root.locator('> .amido-slot > .amido-container').nth(1);

    // 1) Clipboard Ctrl+V image paste into selected container
    await leftBox.click();
    await page.evaluate((b64) => {
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const file = new File([bytes], 'pasted.png', { type: 'image/png' });
      const dt = new DataTransfer();
      dt.items.add(file);
      const evt = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      window.dispatchEvent(evt);
    }, SAMPLE_PNG_BASE64);

    const leftImg = leftBox.locator('img.amido-image');
    await expect(leftImg).toBeVisible();
    await expect(leftImg).toHaveAttribute('src', /^data:image\/png;base64,/);

    // Verify padding & borderRadius changes track layout and clipping accurately
    await setInspectorSpacingValues(page, 'Padding (px)', { top: 0, right: 0, bottom: 0, left: 0 });
    const imgRectPad0 = await getRect(leftImg);
    const scale = await getCanvasScale(page);

    await setInspectorSpacingValues(page, 'Padding (px)', { top: 30, right: 30, bottom: 30, left: 30 });
    const imgRectPad30 = await getRect(leftImg);
    expect(Math.abs(imgRectPad30.left - (imgRectPad0.left + 30 * scale))).toBeLessThan(2);
    expect(Math.abs(imgRectPad30.width - (imgRectPad0.width - 60 * scale))).toBeLessThan(2.5);

    // Change borderRadius -> .amido-image-frame radius tracks container borderRadius
    const borderSection = inspectorSection(page, '枠線・角丸');
    await borderSection.locator('input.small-num').nth(1).fill('28');
    const frameRadius = await leftBox
      .locator('.amido-image-frame')
      .evaluate((el) => parseFloat(window.getComputedStyle(el).borderRadius));
    expect(frameRadius).toBeGreaterThanOrEqual(26);

    // Fit toggle: Cover -> Fill -> Contain
    const imageSection = inspectorSection(page, '画像 (Image)');
    await imageSection.locator('button', { hasText: 'Cover' }).click();
    expect(
      await leftImg.evaluate((el) => window.getComputedStyle(el).objectFit),
    ).toBe('cover');
    await imageSection.locator('button', { hasText: 'Fill' }).click();
    expect(
      await leftImg.evaluate((el) => window.getComputedStyle(el).objectFit),
    ).toBe('fill');
    await imageSection.locator('button', { hasText: 'Contain' }).click();
    expect(
      await leftImg.evaluate((el) => window.getComputedStyle(el).objectFit),
    ).toBe('contain');

    // 2) Drag & Drop image directly onto rightBox (with highlight verification)
    await rightBox.evaluate((el, svgText) => {
      const file = new File([svgText], 'diagram.svg', { type: 'image/svg+xml' });
      const dt = new DataTransfer();
      dt.items.add(file);
      el.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true, cancelable: true }));
      el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, SAMPLE_SVG);
    await expect(rightBox.locator('.drop-image-overlay')).toBeVisible();

    await rightBox.evaluate((el, svgText) => {
      const file = new File([svgText], 'diagram.svg', { type: 'image/svg+xml' });
      const dt = new DataTransfer();
      dt.items.add(file);
      el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, SAMPLE_SVG);
    await expect(rightBox.locator('.drop-image-overlay')).toHaveCount(0);
    await expect(rightBox.locator('img.amido-image')).toBeVisible();

    // 3) Clear image via inspector button -> returns to textarea editing mode
    await rightBox.click();
    await imageSection.locator('button', { hasText: '画像を削除' }).click();
    await expect(rightBox.locator('img.amido-image')).toHaveCount(0);
    await expect(rightBox.locator('textarea.amido-text-editor')).toBeVisible();

    // 4) Inspector file input sets image cleanly
    await imageSection.locator('input[type="file"]').setInputFiles({
      name: 'card.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(SAMPLE_SVG, 'utf-8'),
    });
    await expect(rightBox.locator('img.amido-image')).toBeVisible();

    // 5) Splitting an image-filled container still works and preserves the image in child
    await rightBox.locator('> .split-btn.split-bottom').click();
    await expect(rightBox.locator('> .amido-slot > .amido-container')).toHaveCount(2);
    await expect(
      rightBox.locator('> .amido-slot > .amido-container').nth(0).locator('img.amido-image'),
    ).toBeVisible();
  });

  test('9. Floating toolbar quick styling, full-property default reset, 2-node Swap, and Tree Outliner D&D Swap', async ({
    page,
  }) => {
    const root = page.locator('.stage-surface .amido-container.is-root');
    await root.locator('> .split-btn.split-right').click();
    await root.locator('> .split-btn.split-right').click();

    const boxA = root.locator('> .amido-slot > .amido-container').nth(0);
    const boxB = root.locator('> .amido-slot > .amido-container').nth(1);
    const idA = (await boxA.getAttribute('data-container-id'))!;
    const idB = (await boxB.getAttribute('data-container-id'))!;

    await boxA.locator('textarea.amido-text-editor').fill('First Card');
    await boxB.locator('textarea.amido-text-editor').fill('Second Card');

    // 1) Floating toolbar quick actions on selected container (boxA)
    await boxA.locator('textarea.amido-text-editor').click();
    const floatingBar = page.locator('[aria-label="フローティングツールバー"]');
    await expect(floatingBar).toBeVisible();

    await floatingBar.locator('input[aria-label="クイック文字色"]').fill('#dc2626');
    await floatingBar.locator('input[aria-label="クイック背景色"]').fill('#fef08a');
    await floatingBar.locator('input[aria-label="クイック背景アルファ"]').fill('60');
    await floatingBar.locator('button[aria-label="クイック太字"]').click();
    await floatingBar.locator('button[aria-label="クイック斜体"]').click();
    await floatingBar.locator('button[aria-label="文字サイズを大きく"]').click();

    const quickStyles = await boxA.evaluate((el) => {
      const boxCs = window.getComputedStyle(el);
      const taCs = window.getComputedStyle(el.querySelector('textarea')!);
      return {
        bg: boxCs.backgroundColor,
        textColor: taCs.color,
        fontWeight: taCs.fontWeight,
        fontStyle: taCs.fontStyle,
        fontSize: parseFloat(taCs.fontSize),
      };
    });
    expect(quickStyles.bg).toMatch(/rgba\(\s*254,\s*240,\s*138,\s*0\.6\s*\)/);
    expect(quickStyles.textColor).toBe('rgb(220, 38, 38)');
    expect(Number(quickStyles.fontWeight)).toBeGreaterThanOrEqual(700);
    expect(quickStyles.fontStyle).toBe('italic');
    expect(quickStyles.fontSize).toBe(30);

    // 2) Full-property Default Settings -> reset restores to custom configured defaults
    await page.getByRole('tab', { name: 'デフォルト設定' }).click();
    const defaultsPanel = page.locator('section[aria-label="新規コンテナのデフォルト設定"]');
    await defaultsPanel.locator('input[aria-label="デフォルト背景色"]').fill('#dbeafe');
    await defaultsPanel.locator('input[aria-label="デフォルト背景アルファ"]').fill('80');
    await defaultsPanel.locator('input[aria-label="デフォルト角丸"]').fill('18');
    await defaultsPanel.locator('input[aria-label="デフォルト文字色"]').fill('#1e3a8a');
    await defaultsPanel.locator('input[aria-label="デフォルトフォントサイズ"]').fill('34');

    await page.getByRole('tab', { name: 'スタイル' }).click();
    await page.locator('button.reset-all-btn').click();

    const resetStyles = await boxA.evaluate((el) => {
      const boxCs = window.getComputedStyle(el);
      const taCs = window.getComputedStyle(el.querySelector('textarea')!);
      return {
        bg: boxCs.backgroundColor,
        radius: parseFloat(boxCs.borderRadius),
        textColor: taCs.color,
        fontSize: parseFloat(taCs.fontSize),
      };
    });
    expect(resetStyles.bg).toMatch(/rgba\(\s*219,\s*234,\s*254,\s*0\.8\s*\)/);
    expect(resetStyles.radius).toBe(18);
    expect(resetStyles.textColor).toBe('rgb(30, 58, 138)');
    expect(resetStyles.fontSize).toBe(34);

    // 3) Multi-select 2 containers -> Swap via floating toolbar button
    await boxA.locator('textarea.amido-text-editor').click();
    await boxB.locator('textarea.amido-text-editor').click({ modifiers: ['Control'] });
    await expect(floatingBar.locator('button[aria-label="選択した2要素を入れ替え"]')).toBeVisible();
    await floatingBar.locator('button[aria-label="選択した2要素を入れ替え"]').click();

    // Order is now [idB ('Second Card'), idA ('First Card')]
    await expect(root.locator('> .amido-slot > .amido-container').nth(0)).toHaveAttribute(
      'data-container-id',
      idB,
    );
    await expect(root.locator('> .amido-slot > .amido-container').nth(1)).toHaveAttribute(
      'data-container-id',
      idA,
    );

    // 4) Tree Outliner: shows previews, supports Ctrl+Click multi-select, and swaps via Drag & Drop
    await page.getByRole('tab', { name: '木構造ツリー' }).click();
    const tree = page.locator('[aria-label="コンテナ木構造"]');
    const rowA = tree.locator(`[data-tree-node-id="${idA}"]`);
    const rowB = tree.locator(`[data-tree-node-id="${idB}"]`);

    await expect(rowA).toContainText('First Card');
    await expect(rowB).toContainText('Second Card');

    // Click rowA then Ctrl+Click rowB inside tree outliner
    await rowA.click();
    await expect(page.locator('.stage-surface .amido-container.is-selected')).toHaveCount(1);
    await rowB.click({ modifiers: ['Control'] });
    await expect(page.locator('.stage-surface .amido-container.is-selected')).toHaveCount(2);

    // Drag & Drop rowA onto rowB inside tree outliner -> swaps back to [idA, idB]
    await rowA.dragTo(rowB);
    await expect(root.locator('> .amido-slot > .amido-container').nth(0)).toHaveAttribute(
      'data-container-id',
      idA,
    );
    await expect(root.locator('> .amido-slot > .amido-container').nth(1)).toHaveAttribute(
      'data-container-id',
      idB,
    );
  });

  test('10. Build styled multi-panel slide with embedded image and save preview screenshot to ./e2e-preview.png', async ({
    page,
  }) => {
    const SHOWCASE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#18181b"/><rect x="44" y="44" width="180" height="14" rx="7" fill="#a1a1aa"/><rect x="44" y="84" width="552" height="224" rx="14" fill="#27272a" stroke="#3f3f46" stroke-width="2"/><rect x="84" y="214" width="64" height="62" rx="6" fill="#71717a"/><rect x="176" y="168" width="64" height="108" rx="6" fill="#a1a1aa"/><rect x="268" y="132" width="64" height="144" rx="6" fill="#d4d4d8"/><rect x="360" y="154" width="64" height="122" rx="6" fill="#e4e4e7"/><rect x="452" y="112" width="64" height="164" rx="6" fill="#fafafa"/></svg>`;

    await page.locator('.deck-title-input').fill('Architecture Overview');

    const root = page.locator('.stage-surface .amido-container.is-root');
    // Top header + bottom body (2 rows)
    await root.locator('> .split-btn.split-bottom').click();
    await root.locator('> .split-btn.split-bottom').click();

    const header = root.locator('> .amido-slot > .amido-container').nth(0);
    const body = root.locator('> .amido-slot > .amido-container').nth(1);

    await header.locator('textarea.amido-text-editor').fill('Amido — Box-Model Layout Architecture');
    await header.click();
    await inspectorSection(page, '背景・比率').locator('input[type="color"]').fill('#18181b');
    await inspectorSection(page, '背景・比率').locator('input.small-num').nth(0).fill('95');
    await inspectorSection(page, '背景・比率').locator('input.small-num').nth(1).fill('0.45');
    await inspectorSection(page, '枠線・角丸').locator('input.small-num').nth(1).fill('10');
    await inspectorSection(page, 'テキスト装飾').locator('input[type="color"]').fill('#fafafa');
    await inspectorSection(page, 'テキスト装飾').locator('input[type="number"]').fill('36');
    await inspectorSection(page, 'テキスト装飾').locator('button[title="太字"]').click();

    await body.click();
    await body.locator('> .split-btn.split-right').click();
    await body.locator('> .split-btn.split-right').click();

    const leftCol = body.locator('> .amido-slot > .amido-container').nth(0);
    const rightCol = body.locator('> .amido-slot > .amido-container').nth(1);

    await leftCol
      .locator('textarea.amido-text-editor')
      .fill(
        '• Recursive Flexbox Container Tree\n• Slot-Isolated Margin & Padding\n• Shift Symmetric Spacing Drag\n• Multi-Select & Element Swap\n• Direct Image Paste & Export',
      );
    await leftCol.click();
    await inspectorSection(page, '背景・比率').locator('input[type="color"]').fill('#f4f4f5');
    await inspectorSection(page, '背景・比率').locator('input.small-num').nth(0).fill('100');
    await inspectorSection(page, '枠線・角丸').locator('input.small-num').nth(1).fill('10');

    await rightCol.click();
    await rightCol.locator('> .split-btn.split-bottom').click();
    await rightCol.locator('> .split-btn.split-bottom').click();

    const rightTop = rightCol.locator('> .amido-slot > .amido-container').nth(0);
    const rightBottom = rightCol.locator('> .amido-slot > .amido-container').nth(1);

    await rightTop.click();
    await inspectorSection(page, '画像 (Image)')
      .locator('input[type="file"]')
      .setInputFiles({
        name: 'metrics.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from(SHOWCASE_SVG, 'utf-8'),
      });
    await inspectorSection(page, '画像 (Image)').locator('button', { hasText: 'Cover' }).click();
    await inspectorSection(page, '枠線・角丸').locator('input.small-num').nth(1).fill('10');
    await setInspectorSpacingValues(page, 'Padding (px)', { top: 8, right: 8, bottom: 8, left: 8 });
    await inspectorSection(page, '背景・比率').locator('input.small-num').nth(1).fill('1.6');
    await expect(rightTop.locator('img.amido-image')).toBeVisible();

    await rightBottom.locator('textarea.amido-text-editor').fill('JSON / PDF / PPTX Export Ready');
    await rightBottom.click();
    await inspectorSection(page, '背景・比率').locator('input[type="color"]').fill('#e4e4e7');
    await inspectorSection(page, '背景・比率').locator('input.small-num').nth(0).fill('75');
    await inspectorSection(page, '枠線・角丸').locator('input.small-num').nth(1).fill('10');

    await leftCol.locator('textarea.amido-text-editor').click();
    await rightTop.click({ modifiers: ['Control'] });
    await expect(page.locator('.stage-surface .amido-container.is-selected')).toHaveCount(2);

    await page.screenshot({ path: 'e2e-preview.png', fullPage: false });
  });

  test('11. Edge-case hardening: IME composing guard, zero-move drag history, slider 1-step undo, multi-delete, and extreme margin clamp', async ({
    page,
  }) => {
    const root = page.locator('.stage-surface .amido-container.is-root');
    await root.locator('> .split-btn.split-right').click();
    await root.locator('> .split-btn.split-right').click();
    await root.locator('> .split-btn.split-right').click();

    const c1 = root.locator('> .amido-slot > .amido-container').nth(0);
    const c2 = root.locator('> .amido-slot > .amido-container').nth(1);
    const c3 = root.locator('> .amido-slot > .amido-container').nth(2);
    const c1Id = (await c1.getAttribute('data-container-id'))!;
    const c3Id = (await c3.getAttribute('data-container-id'))!;

    // 1) Issue #3: Escape while IME is composing must NOT blur textarea or move selection to parent
    const ta1 = c1.locator('textarea.amido-text-editor');
    await ta1.click();
    await ta1.fill('日本語');
    await ta1.evaluate((el) => {
      el.focus();
      const evt = new KeyboardEvent('keydown', {
        key: 'Escape',
        isComposing: true,
        bubbles: true,
        cancelable: true,
      });
      el.dispatchEvent(evt);
    });
    await expect(page.locator('.stage-surface .amido-container.is-primary-selected')).toHaveAttribute(
      'data-container-id',
      c1Id,
    );
    expect(await ta1.evaluate((el) => document.activeElement === el)).toBe(true);

    // 2) Issue #4a: Clicking a margin handle without dragging must NOT push an empty undo entry
    const undoBtn = page.locator('header.toolbar button', { hasText: '戻す' });
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const marginBeforeClick = await getInspectorSpacingValues(page, 'Margin (px)');
    const leftHandle = c1.locator('> .margin-handle.side-left');
    const hBox = (await leftHandle.boundingBox())!;
    await page.mouse.move(hBox.x + hBox.width / 2, hBox.y + hBox.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    // Clicking undo now must undo the text edit ("日本語" -> ""), NOT a no-op margin drag
    await undoBtn.click();
    expect(await ta1.inputValue()).toBe('');
    // Redo restores text so we stay in clean state
    await page.locator('header.toolbar button', { hasText: 'やり直し' }).click();
    expect(await getInspectorSpacingValues(page, 'Margin (px)')).toEqual(marginBeforeClick);

    // 3) Issue #4b: Continuous range slider drag records a single Undo step
    await c1.click();
    const borderSection = inspectorSection(page, '枠線・角丸');
    const radiusRange = borderSection.locator('input[type="range"]').nth(1);
    await radiusRange.scrollIntoViewIfNeeded();
    const rBox = (await radiusRange.boundingBox())!;
    await page.mouse.move(rBox.x + 6, rBox.y + rBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(rBox.x + rBox.width * 0.4, rBox.y + rBox.height / 2, { steps: 6 });
    await page.mouse.move(rBox.x + rBox.width * 0.8, rBox.y + rBox.height / 2, { steps: 6 });
    await page.mouse.up();
    const radiusAfterDrag = Number(await borderSection.locator('input.small-num').nth(1).inputValue());
    expect(radiusAfterDrag).toBeGreaterThan(20);
    // Single Undo restores borderRadius back to 0 in one step
    await undoBtn.click();
    expect(Number(await borderSection.locator('input.small-num').nth(1).inputValue())).toBe(0);

    // 4) Issue #5: Extreme rightward margin drag must clamp inside slot and never invade sibling
    const c2RectBefore = await getRect(c2);
    await dragHandle(page, c1.locator('> .margin-handle.side-left'), 1200, 0, { steps: 8 });
    const c1RectAfterExtreme = await getRect(c1);
    const c2RectAfterExtreme = await getRect(c2);
    expect(c1RectAfterExtreme.right).toBeLessThanOrEqual(c2RectBefore.left + 1);
    expect(c1RectAfterExtreme.width).toBeGreaterThan(10);
    expect(Math.abs(c2RectAfterExtreme.left - c2RectBefore.left)).toBeLessThan(1);

    // 5) Issue #2: Multi-select c1 + c2 and press Delete -> deletes BOTH in one Undo step
    await c1.locator('textarea.amido-text-editor').click();
    await c2.locator('textarea.amido-text-editor').click({ modifiers: ['Control'] });
    await expect(page.locator('.stage-surface .amido-container.is-selected')).toHaveCount(2);
    await page.keyboard.press('Delete');
    await expect(root.locator('> .amido-slot > .amido-container')).toHaveCount(1);
    await expect(root.locator('> .amido-slot > .amido-container').nth(0)).toHaveAttribute(
      'data-container-id',
      c3Id,
    );
    // Single Ctrl+Z restores both c1 and c2
    await page.keyboard.press('Control+z');
    await expect(root.locator('> .amido-slot > .amido-container')).toHaveCount(3);
  });
});
