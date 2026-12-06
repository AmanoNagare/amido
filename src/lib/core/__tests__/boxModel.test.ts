import { describe, expect, test } from 'bun:test';
import {
  adjustBoxSpacing,
  buildContainerInlineStyle,
  buildSlotInlineStyle,
  buildTextInlineStyle,
  colorWithAlphaToCss,
  computeBatchAdjustedSpacing,
  computeLayoutRects,
  computeResizedFlexGrowPair,
  computeSafeSpacingMax,
  computeSpacingDeltaForDrag,
  evaluateSpacingDragSession,
  getOppositeBoxSide,
} from '../boxModel';
import { SLIDE_HEIGHT_PX, SLIDE_WIDTH_PX } from '../constants';
import { createContainerNode, createRootContainer, createZeroSpacing } from '../factory';
import { createContainer, updateContainerStyle, updateContainerTextStyle } from '../tree';

function makeSeqId(prefix = 'b') {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

describe('Box Model: Inline CSS Generation', () => {
  test('generates CSS box-model inline style string from Container', () => {
    let node = createContainerNode('c1', { direction: 'row' });
    node = updateContainerStyle(node, 'c1', {
      margin: { top: 4, right: 8, bottom: 12, left: 16 },
      padding: { top: 10, right: 20, bottom: 30, left: 40 },
      borderWidth: 2,
      borderColor: '#3b82f6',
      backgroundColor: '#eff6ff',
      flexGrow: 2.5,
    });

    const css = buildContainerInlineStyle(node);
    expect(css).toContain('display: flex');
    expect(css).toContain('flex-direction: row');
    expect(css).toContain('flex-grow: 2.5');
    expect(css).toContain('margin: 4px 8px 12px 16px');
    expect(css).toContain('padding: 10px 20px 30px 40px');
    expect(css).toContain('border: 2px solid #3b82f6');
    expect(css).toContain('border-radius: 0px');
    expect(css).toContain('background-color: #eff6ff');
  });

  test('supports borderStyle (dashed, dotted, none) and borderRadius in CSS output', () => {
    const dashed = createContainerNode('c-dash', {
      style: {
        borderWidth: 3,
        borderColor: '#0f172a',
        borderStyle: 'dashed',
        borderRadius: 16,
      },
    });
    const dashedCss = buildContainerInlineStyle(dashed);
    expect(dashedCss).toContain('border: 3px dashed #0f172a');
    expect(dashedCss).toContain('border-radius: 16px');

    const noneStyle = createContainerNode('c-none', {
      style: {
        borderWidth: 4,
        borderColor: '#0f172a',
        borderStyle: 'none',
        borderRadius: 24,
      },
    });
    const noneCss = buildContainerInlineStyle(noneStyle);
    expect(noneCss).toContain('border: none');
    expect(noneCss).toContain('border-radius: 24px');
  });

  test('applies independent RGBA alpha to backgroundColor and borderColor without container opacity', () => {
    expect(colorWithAlphaToCss('#3b82f6', 0.5)).toBe('rgba(59, 130, 246, 0.5)');
    expect(colorWithAlphaToCss('#3b82f6', 1)).toBe('#3b82f6');
    expect(colorWithAlphaToCss('#3b82f6', 0)).toBe('transparent');
    expect(colorWithAlphaToCss('transparent', 0.8)).toBe('transparent');

    const node = createContainerNode('c-alpha', {
      style: {
        backgroundColor: '#3b82f6',
        backgroundAlpha: 0.4,
        borderWidth: 2,
        borderColor: '#ef4444',
        borderAlpha: 0.75,
        borderStyle: 'solid',
      },
    });
    const css = buildContainerInlineStyle(node);
    expect(css).toContain('background-color: rgba(59, 130, 246, 0.4)');
    expect(css).toContain('border: 2px solid rgba(239, 68, 68, 0.75)');
    expect(css).not.toContain('opacity:');
  });

  test('generates border: none when borderWidth is 0 and preserves transparent background', () => {
    const node = createContainerNode('c2', {
      style: {
        borderWidth: 0,
        backgroundColor: 'transparent',
      },
    });
    const css = buildContainerInlineStyle(node);
    expect(css).toContain('border: none');
    expect(css).toContain('background-color: transparent');
  });

  test('generates CSS typography inline style string from TextStyle', () => {
    let node = createContainerNode('t1');
    node = updateContainerTextStyle(node, 't1', {
      fontFamily: 'Georgia, serif',
      fontSize: 34,
      color: '#be123c',
      bold: true,
      italic: true,
      textAlign: 'center',
    });

    const css = buildTextInlineStyle(node.style.text);
    expect(css).toContain('font-family: Georgia, serif');
    expect(css).toContain('font-size: 34px');
    expect(css).toContain('color: #be123c');
    expect(css).toContain('font-weight: 700');
    expect(css).toContain('font-style: italic');
    expect(css).toContain('text-align: center');
  });
});

describe('Box Model: 16:9 Recursive Layout Rect Computation', () => {
  test('computes borderBox and contentBox for root slide container', () => {
    let root = createRootContainer('root');
    root = updateContainerStyle(root, 'root', {
      margin: { top: 10, right: 20, bottom: 30, left: 40 },
      padding: { top: 15, right: 25, bottom: 35, left: 45 },
      borderWidth: 5,
    });

    const rects = computeLayoutRects(root);
    expect(rects).toHaveLength(1);

    const r = rects[0];
    expect(r.id).toBe('root');
    expect(r.depth).toBe(0);
    expect(r.borderBox).toEqual({
      x: 40,
      y: 10,
      width: SLIDE_WIDTH_PX - 60,
      height: SLIDE_HEIGHT_PX - 40,
    });
    expect(r.contentBox).toEqual({
      x: 40 + 5 + 45,
      y: 10 + 5 + 15,
      width: SLIDE_WIDTH_PX - 60 - 10 - 70,
      height: SLIDE_HEIGHT_PX - 40 - 10 - 50,
    });
  });

  test('distributes row children proportionally by flexGrow', () => {
    const idGen = makeSeqId();
    let root = createRootContainer('root');
    root = updateContainerStyle(root, 'root', {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
    });
    root = createContainer(root, 'root', 'right', idGen).root; // b-1
    root = createContainer(root, 'root', 'right', idGen).root; // b-2
    root = updateContainerStyle(root, 'b-1', {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
      flexGrow: 1,
    });
    root = updateContainerStyle(root, 'b-2', {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
      flexGrow: 3,
    });

    const rects = computeLayoutRects(root);
    expect(rects.map((n) => n.id)).toEqual(['root', 'b-1', 'b-2']);
    expect(rects[1].borderBox).toEqual({ x: 0, y: 0, width: 320, height: 720 });
    expect(rects[2].borderBox).toEqual({ x: 320, y: 0, width: 960, height: 720 });
  });

  test('computes cumulative coordinates across nested row + column with margins & borders', () => {
    const idGen = makeSeqId();
    let root = createRootContainer('root');
    root = updateContainerStyle(root, 'root', {
      margin: createZeroSpacing(),
      padding: { top: 20, right: 20, bottom: 20, left: 20 },
      borderWidth: 0,
    });
    // Root contentBox: x=20, y=20, w=1240, h=680
    root = createContainer(root, 'root', 'right', idGen).root; // b-1 (left half: w=620)
    root = createContainer(root, 'root', 'right', idGen).root; // b-2 (right half: x=640, w=620)
    root = updateContainerStyle(root, 'b-1', {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
    });
    root = updateContainerStyle(root, 'b-2', {
      margin: { top: 10, right: 10, bottom: 10, left: 10 },
      padding: createZeroSpacing(),
      borderWidth: 0,
    });
    // b-2 borderBox: x=650, y=30, w=600, h=660
    root = createContainer(root, 'b-2', 'bottom', idGen).root; // b-3
    root = createContainer(root, 'b-2', 'bottom', idGen).root; // b-4
    root = updateContainerStyle(root, 'b-3', {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
    });
    root = updateContainerStyle(root, 'b-4', {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
    });

    const rects = computeLayoutRects(root);
    const b3 = rects.find((n) => n.id === 'b-3')!;
    const b4 = rects.find((n) => n.id === 'b-4')!;

    expect(b3.depth).toBe(2);
    expect(b3.borderBox).toEqual({ x: 650, y: 30, width: 600, height: 330 });
    expect(b4.borderBox).toEqual({ x: 650, y: 360, width: 600, height: 330 });
  });

  test('clamps dimensions to >= 0 when margin/padding exceeds container size', () => {
    let root = createRootContainer('root');
    root = updateContainerStyle(root, 'root', {
      margin: { top: 500, right: 1000, bottom: 500, left: 1000 },
      padding: { top: 200, right: 200, bottom: 200, left: 200 },
    });

    const rects = computeLayoutRects(root);
    expect(rects[0].borderBox.width).toBe(0);
    expect(rects[0].borderBox.height).toBe(0);
    expect(rects[0].contentBox.width).toBe(0);
    expect(rects[0].contentBox.height).toBe(0);
  });

  test('treats borderStyle "none" as zero border inset in layout computation', () => {
    let root = createRootContainer('root');
    root = updateContainerStyle(root, 'root', {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 10,
      borderStyle: 'none',
    });
    const rects = computeLayoutRects(root);
    expect(rects[0].contentBox).toEqual({
      x: 0,
      y: 0,
      width: SLIDE_WIDTH_PX,
      height: SLIDE_HEIGHT_PX,
    });
  });
});

describe('Box Model: Drag Resize Calculations (flexGrow / margin / padding)', () => {
  test('computes updated flexGrow pair proportionally from drag deltaPx', () => {
    // 2 siblings [1, 1] inside 1000px parent -> +250px shifts to [1.5, 0.5]
    const [a, b] = computeResizedFlexGrowPair(1, 1, 250, 1000);
    expect(a).toBeCloseTo(1.5, 2);
    expect(b).toBeCloseTo(0.5, 2);
  });

  test('computes flexGrow pair accurately when 3+ siblings share parent span', () => {
    // 3 siblings [1, 1, 1] inside 900px parent (totalFlex = 3, 300px per unit) -> +150px shifts A|B to [1.5, 0.5]
    const [a, b] = computeResizedFlexGrowPair(1, 1, 150, 900, 3);
    expect(a).toBeCloseTo(1.5, 2);
    expect(b).toBeCloseTo(0.5, 2);
  });

  test('clamps flexGrow pair to positive minimum bound on extreme drag', () => {
    const [a1, b1] = computeResizedFlexGrowPair(1, 1, 5000, 1000, 2, 0.15);
    expect(a1).toBeCloseTo(1.85, 2);
    expect(b1).toBeCloseTo(0.15, 2);
    expect(b1).toBeGreaterThan(0);

    const [a2, b2] = computeResizedFlexGrowPair(1, 1, -5000, 1000, 2, 0.15);
    expect(a2).toBeCloseTo(0.15, 2);
    expect(b2).toBeCloseTo(1.85, 2);
    expect(a2).toBeGreaterThan(0);
  });

  test('returns original flexGrow pair when parent span is zero or non-positive', () => {
    expect(computeResizedFlexGrowPair(1, 2, 100, 0)).toEqual([1, 2]);
  });

  test('maps pointer drag (dx, dy) to inward spacing delta for all 4 sides', () => {
    expect(computeSpacingDeltaForDrag('top', 5, 20)).toBe(20);
    expect(computeSpacingDeltaForDrag('bottom', 5, -20)).toBe(20);
    expect(computeSpacingDeltaForDrag('left', 15, 5)).toBe(15);
    expect(computeSpacingDeltaForDrag('right', -15, 5)).toBe(15);
  });

  test('adjusts margin/padding side immutably and clamps to >= 0', () => {
    const base = { top: 10, right: 20, bottom: 30, left: 40 };
    const grown = adjustBoxSpacing(base, 'top', 14.6);
    expect(grown).toEqual({ top: 25, right: 20, bottom: 30, left: 40 });
    expect(base.top).toBe(10); // immutable

    const clamped = adjustBoxSpacing(base, 'left', -100);
    expect(clamped.left).toBe(0);
  });

  test('supports Shift-key symmetric mirror adjustment on opposite sides', () => {
    expect(getOppositeBoxSide('left')).toBe('right');
    expect(getOppositeBoxSide('right')).toBe('left');
    expect(getOppositeBoxSide('top')).toBe('bottom');
    expect(getOppositeBoxSide('bottom')).toBe('top');

    const base = { top: 10, right: 12, bottom: 20, left: 8 };
    const mirroredH = adjustBoxSpacing(base, 'left', 10, undefined, true);
    expect(mirroredH).toEqual({ top: 10, right: 22, bottom: 20, left: 18 });

    const mirroredV = adjustBoxSpacing(base, 'top', -15, undefined, true);
    // top clamps to 0 while bottom independently becomes 5
    expect(mirroredV).toEqual({ top: 0, right: 12, bottom: 5, left: 8 });
  });

  test('computes multi-select batch spacing deltas from initial snapshots with independent 0-clamping', () => {
    const snapshots = [
      { id: 'a', spacing: { top: 10, right: 10, bottom: 10, left: 5 } },
      { id: 'b', spacing: { top: 10, right: 10, bottom: 10, left: 30 } },
    ];

    // Drag leftward by -10: 'a' clamps to 0 while 'b' decreases accurately to 20
    const step1 = computeBatchAdjustedSpacing(snapshots, 'left', -10);
    expect(step1.a.left).toBe(0);
    expect(step1.b.left).toBe(20);

    // Drag further leftward to -20: 'a' stays 0, 'b' becomes 10
    const step2 = computeBatchAdjustedSpacing(snapshots, 'left', -20);
    expect(step2.a.left).toBe(0);
    expect(step2.b.left).toBe(10);

    // Drag back rightward to -2 relative to initial snapshot: both recover cleanly without drift
    const step3 = computeBatchAdjustedSpacing(snapshots, 'left', -2);
    expect(step3.a.left).toBe(3);
    expect(step3.b.left).toBe(28);

    // Mirror mode applies symmetric delta to opposite side independently per container
    const mirrored = computeBatchAdjustedSpacing(snapshots, 'left', -8, { mirror: true });
    expect(mirrored.a).toEqual({ top: 10, right: 2, bottom: 10, left: 0 });
    expect(mirrored.b).toEqual({ top: 10, right: 2, bottom: 10, left: 22 });
  });

  test('normal margin drag (without Shift) changes ONLY the dragged side and keeps opposite side untouched from start snapshot', () => {
    const initial = { top: 12, right: 18, bottom: 24, left: 30 };
    const session = {
      mode: 'margin' as const,
      side: 'left' as const,
      startClientX: 200,
      startClientY: 150,
      canvasScale: 0.5, // 10 screen px = 20 logical px
      snapshots: [{ id: 'c1', spacing: { ...initial } }],
    };

    // Drag rightward by +20 screen px (+40 logical px) without Shift
    const step1 = evaluateSpacingDragSession(session, 220, 150, false);
    expect(step1.deltaPx).toBe(40);
    expect(step1.spacingById.c1).toEqual({ top: 12, right: 18, bottom: 24, left: 70 });

    // Drag further and then back to start coordinate -> returns to exact initial snapshot without layout drift
    const step2 = evaluateSpacingDragSession(session, 250, 150, false);
    expect(step2.spacingById.c1).toEqual({ top: 12, right: 18, bottom: 24, left: 130 });
    const stepBack = evaluateSpacingDragSession(session, 200, 150, false);
    expect(stepBack.spacingById.c1).toEqual(initial);

    // Opposite side (right) is untouched across all 4 sides when mirror=false
    const rightSession = { ...session, side: 'right' as const };
    const rightRes = evaluateSpacingDragSession(rightSession, 185, 150, false); // dx = -30 logical -> +30 inward
    expect(rightRes.spacingById.c1).toEqual({ top: 12, right: 48, bottom: 24, left: 30 });

    const topSession = { ...session, side: 'top' as const };
    const topRes = evaluateSpacingDragSession(topSession, 200, 175, false); // dy = +50 logical
    expect(topRes.spacingById.c1).toEqual({ top: 62, right: 18, bottom: 24, left: 30 });

    const bottomSession = { ...session, side: 'bottom' as const };
    const bottomRes = evaluateSpacingDragSession(bottomSession, 200, 130, false); // dy = -40 logical -> +40 inward
    expect(bottomRes.spacingById.c1).toEqual({ top: 12, right: 18, bottom: 64, left: 30 });

    // Only when Shift (mirror=true) is active does the opposite side move symmetrically
    const mirroredRes = evaluateSpacingDragSession(session, 220, 150, true);
    expect(mirroredRes.spacingById.c1).toEqual({ top: 12, right: 58, bottom: 24, left: 70 });
  });

  test('isolates flexGrow onto outer slot so single-side margin changes never shift opposite edge or sibling geometry', () => {
    const node = createContainerNode('c-slot', {
      direction: 'column',
      style: { flexGrow: 2.5, margin: { top: 8, right: 12, bottom: 16, left: 20 } },
    });

    const slotCss = buildSlotInlineStyle(node);
    expect(slotCss).toContain('display: flex');
    expect(slotCss).toContain('flex-grow: 2.5');
    expect(slotCss).toContain('flex-basis: 0');
    expect(slotCss).not.toContain('margin:');

    const innerCss = buildContainerInlineStyle(node, { managedBySlot: true });
    expect(innerCss).toContain('flex-grow: 1');
    expect(innerCss).toContain('margin: 8px 12px 16px 20px');

    // Verify computed layout geometry: increasing left sibling's margin.right does NOT shift left edge or right sibling
    const idGen = makeSeqId('iso');
    let root = createRootContainer('root');
    root = updateContainerStyle(root, 'root', {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
    });
    const c1 = createContainer(root, 'root', 'right', idGen);
    root = c1.root;
    const c2 = createContainer(root, 'root', 'right', idGen);
    root = c2.root;
    root = updateContainerStyle(root, c1.createdId, {
      margin: { top: 10, right: 10, bottom: 10, left: 10 },
      borderWidth: 0,
    });
    root = updateContainerStyle(root, c2.createdId, {
      margin: { top: 10, right: 10, bottom: 10, left: 10 },
      borderWidth: 0,
    });

    const before = computeLayoutRects(root);
    const beforeC1 = before.find((n) => n.id === c1.createdId)!.borderBox;
    const beforeC2 = before.find((n) => n.id === c2.createdId)!.borderBox;

    // Increase ONLY c1.margin.right by +50px
    const updatedRoot = updateContainerStyle(root, c1.createdId, {
      margin: { right: 60 },
    });
    const after = computeLayoutRects(updatedRoot);
    const afterC1 = after.find((n) => n.id === c1.createdId)!.borderBox;
    const afterC2 = after.find((n) => n.id === c2.createdId)!.borderBox;

    // c1 left edge stays fixed; right edge shrinks inward by exactly 50px; c2 does not move at all
    expect(afterC1.x).toBe(beforeC1.x);
    expect(afterC1.x + afterC1.width).toBe(beforeC1.x + beforeC1.width - 50);
    expect(afterC2).toEqual(beforeC2);

    // Increase ONLY c1.margin.left by +40px -> c1 right edge stays fixed; c2 stays untouched
    const updatedLeftRoot = updateContainerStyle(root, c1.createdId, {
      margin: { left: 50 },
    });
    const afterLeft = computeLayoutRects(updatedLeftRoot);
    const afterLeftC1 = afterLeft.find((n) => n.id === c1.createdId)!.borderBox;
    const afterLeftC2 = afterLeft.find((n) => n.id === c2.createdId)!.borderBox;

    expect(afterLeftC1.x).toBe(beforeC1.x + 40);
    expect(afterLeftC1.x + afterLeftC1.width).toBe(beforeC1.x + beforeC1.width);
    expect(afterLeftC2).toEqual(beforeC2);
  });

  test('computes safe maximum spacing within slot bounds and clamps extreme computeLayoutRects coordinates inside available rect', () => {
    // Slot width 400px, opposite margin 20px, minInner 24px -> max left margin is 356px
    expect(
      computeSafeSpacingMax({
        slotSpanPx: 400,
        initialSidePx: 10,
        oppositeSidePx: 20,
        mirror: false,
        minInnerPx: 24,
      }),
    ).toBe(356);

    // Symmetric Shift drag on 400px slot (minInner 24px) -> each side capped at floor((400 - 24) / 2) = 188px
    expect(
      computeSafeSpacingMax({
        slotSpanPx: 400,
        initialSidePx: 10,
        oppositeSidePx: 10,
        mirror: true,
        minInnerPx: 24,
      }),
    ).toBe(188);

    // If initialSidePx already exceeds computed safe max, allow reducing from initialSidePx without jumping
    expect(
      computeSafeSpacingMax({
        slotSpanPx: 400,
        initialSidePx: 380,
        oppositeSidePx: 20,
        mirror: false,
        minInnerPx: 24,
      }),
    ).toBe(380);

    // Extreme margins in computeLayoutRects never push borderBox.x / y outside available slot bounds
    let root = createRootContainer('root');
    root = updateContainerStyle(root, 'root', {
      margin: { top: 2000, right: 0, bottom: 0, left: 3000 },
      padding: createZeroSpacing(),
      borderWidth: 0,
    });
    const rects = computeLayoutRects(root);
    expect(rects[0].borderBox.x).toBeLessThanOrEqual(SLIDE_WIDTH_PX);
    expect(rects[0].borderBox.y).toBeLessThanOrEqual(SLIDE_HEIGHT_PX);
    expect(rects[0].borderBox.width).toBe(0);
    expect(rects[0].borderBox.height).toBe(0);
  });
});
