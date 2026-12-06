import { describe, expect, test } from 'bun:test';
import { createContainerNode, createRootContainer } from '../factory';
import {
  canSwapContainers,
  clearContainerImage,
  createContainer,
  deleteContainer,
  findContainer,
  findParent,
  findPath,
  getAdjacentSiblingId,
  setContainerImage,
  swapContainers,
  updateContainerImageFit,
  updateContainerStyle,
  updateContainerText,
  updateContainerTextStyle,
} from '../tree';
import type { Direction } from '../types';

function makeSeqId(prefix = 'c') {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

describe('Container Tree: 4-Direction Fractal Creation', () => {
  describe('Empty leaf node (children: [], empty text)', () => {
    const cases: Array<{ dir: Direction; expectedAxis: 'row' | 'column' }> = [
      { dir: 'left', expectedAxis: 'row' },
      { dir: 'right', expectedAxis: 'row' },
      { dir: 'top', expectedAxis: 'column' },
      { dir: 'bottom', expectedAxis: 'column' },
    ];

    for (const { dir, expectedAxis } of cases) {
      test(`"${dir}" on empty leaf creates 1 empty child inside with direction "${expectedAxis}"`, () => {
        const idGen = makeSeqId();
        const root = createRootContainer('root');
        const result = createContainer(root, 'root', dir, idGen);

        expect(result.root.direction).toBe(expectedAxis);
        expect(result.root.children).toHaveLength(1);
        expect(result.createdId).toBe('c-1');
        expect(result.root.children[0].id).toBe('c-1');
        expect(result.root.children[0].text).toBe('');
        expect(result.root.children[0].children).toEqual([]);
      });
    }

    test('whitespace-only leaf is treated as empty leaf (creates 1 child)', () => {
      const idGen = makeSeqId();
      const root = updateContainerText(createRootContainer('root'), 'root', '   \n  ');
      const result = createContainer(root, 'root', 'right', idGen);

      expect(result.root.children).toHaveLength(1);
      expect(result.createdId).toBe('c-1');
    });
  });

  describe('Text-filled leaf node (children: [], non-empty text)', () => {
    function makeStyledLeaf() {
      let leaf = createContainerNode('leaf', { text: 'Original Title' });
      leaf = updateContainerStyle(leaf, 'leaf', {
        margin: { top: 8, right: 10, bottom: 12, left: 14 },
        padding: { top: 16, right: 20, bottom: 16, left: 20 },
        borderWidth: 2,
        borderColor: '#dc2626',
        borderStyle: 'dashed',
        borderRadius: 14,
        backgroundColor: '#fef2f2',
        flexGrow: 2,
      });
      leaf = updateContainerTextStyle(leaf, 'leaf', {
        fontFamily: 'Georgia, serif',
        fontSize: 40,
        color: '#991b1b',
        bold: true,
        italic: true,
        textAlign: 'center',
      });
      return leaf;
    }

    test('"right" splits text-filled leaf into [preserved, newEmpty] horizontally', () => {
      const idGen = makeSeqId();
      const leaf = makeStyledLeaf();
      const res = createContainer(leaf, 'leaf', 'right', idGen);

      expect(res.root.direction).toBe('row');
      expect(res.root.text).toBe('');
      expect(res.root.children).toHaveLength(2);

      const [preserved, created] = res.root.children;
      expect(res.createdId).toBe(created.id);
      expect(preserved.text).toBe('Original Title');
      expect(preserved.style.backgroundColor).toBe('#fef2f2');
      expect(preserved.style.borderWidth).toBe(2);
      expect(preserved.style.borderColor).toBe('#dc2626');
      expect(preserved.style.borderStyle).toBe('dashed');
      expect(preserved.style.borderRadius).toBe(14);
      expect(preserved.style.padding).toEqual({ top: 16, right: 20, bottom: 16, left: 20 });
      expect(preserved.style.text).toEqual({
        fontFamily: 'Georgia, serif',
        fontSize: 40,
        color: '#991b1b',
        bold: true,
        italic: true,
        textAlign: 'center',
      });
      // Outer margin & flexGrow stay on parent so it keeps its slot; preserved gets zero margin
      expect(res.root.style.margin).toEqual({ top: 8, right: 10, bottom: 12, left: 14 });
      expect(res.root.style.flexGrow).toBe(2);
      expect(preserved.style.margin).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
      expect(preserved.style.flexGrow).toBe(1);

      expect(created.text).toBe('');
      expect(created.children).toEqual([]);
    });

    test('"left" splits text-filled leaf into [newEmpty, preserved] horizontally', () => {
      const idGen = makeSeqId();
      const leaf = makeStyledLeaf();
      const res = createContainer(leaf, 'leaf', 'left', idGen);

      expect(res.root.direction).toBe('row');
      expect(res.root.children).toHaveLength(2);
      const [created, preserved] = res.root.children;
      expect(res.createdId).toBe(created.id);
      expect(created.text).toBe('');
      expect(preserved.text).toBe('Original Title');
      expect(preserved.style.text.bold).toBe(true);
    });

    test('"bottom" splits text-filled leaf into [preserved, newEmpty] vertically', () => {
      const idGen = makeSeqId();
      const leaf = makeStyledLeaf();
      const res = createContainer(leaf, 'leaf', 'bottom', idGen);

      expect(res.root.direction).toBe('column');
      expect(res.root.children).toHaveLength(2);
      const [preserved, created] = res.root.children;
      expect(res.createdId).toBe(created.id);
      expect(preserved.text).toBe('Original Title');
      expect(created.text).toBe('');
    });

    test('"top" splits text-filled leaf into [newEmpty, preserved] vertically', () => {
      const idGen = makeSeqId();
      const leaf = makeStyledLeaf();
      const res = createContainer(leaf, 'leaf', 'top', idGen);

      expect(res.root.direction).toBe('column');
      expect(res.root.children).toHaveLength(2);
      const [created, preserved] = res.root.children;
      expect(res.createdId).toBe(created.id);
      expect(created.text).toBe('');
      expect(preserved.text).toBe('Original Title');
    });

    test('splitting a text-filled non-root leaf clears parent box border/padding/bg to avoid doubling', () => {
      const idGen = makeSeqId();
      let root = createRootContainer('root');
      const r1 = createContainer(root, 'root', 'right', idGen); // c-1
      root = updateContainerText(r1.root, 'c-1', 'Card');
      root = updateContainerStyle(root, 'c-1', {
        borderWidth: 3,
        backgroundColor: '#dbeafe',
        padding: { top: 12, right: 12, bottom: 12, left: 12 },
      });

      const r2 = createContainer(root, 'c-1', 'bottom', idGen);
      const cardParent = findContainer(r2.root, 'c-1')!;
      expect(cardParent.text).toBe('');
      expect(cardParent.style.borderWidth).toBe(0);
      expect(cardParent.style.backgroundColor).toBe('transparent');
      expect(cardParent.style.padding).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
      expect(cardParent.children).toHaveLength(2);
      expect(cardParent.children[0].text).toBe('Card');
      expect(cardParent.children[0].style.borderWidth).toBe(3);
      expect(cardParent.children[0].style.backgroundColor).toBe('#dbeafe');
    });
  });

  describe('Branch node with 1 child', () => {
    test('adding on same axis appends (right) or prepends (left)', () => {
      const idGen = makeSeqId();
      const r1 = createContainer(createRootContainer('root'), 'root', 'right', idGen); // c-1
      const r2 = createContainer(r1.root, 'root', 'right', idGen); // c-2
      expect(r2.root.direction).toBe('row');
      expect(r2.root.children.map((c) => c.id)).toEqual(['c-1', 'c-2']);

      const r3 = createContainer(r1.root, 'root', 'left', idGen); // c-3
      expect(r3.root.direction).toBe('row');
      expect(r3.root.children.map((c) => c.id)).toEqual(['c-3', 'c-1']);
    });

    test('adding on orthogonal axis updates direction without redundant wrapper', () => {
      const idGen = makeSeqId();
      const r1 = createContainer(createRootContainer('root'), 'root', 'right', idGen); // row [c-1]
      const r2 = createContainer(r1.root, 'root', 'bottom', idGen); // column [c-1, c-2]
      expect(r2.root.direction).toBe('column');
      expect(r2.root.children.map((c) => c.id)).toEqual(['c-1', 'c-2']);

      const r3 = createContainer(r1.root, 'root', 'top', idGen); // column [c-3, c-1]
      expect(r3.root.direction).toBe('column');
      expect(r3.root.children.map((c) => c.id)).toEqual(['c-3', 'c-1']);
    });
  });

  describe('Branch node with 2+ children', () => {
    test('same axis adds parallel child at start (left/top) or end (right/bottom)', () => {
      const idGen = makeSeqId();
      let root = createRootContainer('root');
      root = createContainer(root, 'root', 'right', idGen).root; // [c-1]
      root = createContainer(root, 'root', 'right', idGen).root; // [c-1, c-2]
      root = createContainer(root, 'root', 'right', idGen).root; // [c-1, c-2, c-3]
      root = createContainer(root, 'root', 'left', idGen).root; // [c-4, c-1, c-2, c-3]

      expect(root.direction).toBe('row');
      expect(root.children.map((c) => c.id)).toEqual(['c-4', 'c-1', 'c-2', 'c-3']);
    });

    test('orthogonal split on row [c-1, c-2] with "bottom" wraps existing children in transparent row', () => {
      const idGen = makeSeqId();
      let root = createRootContainer('root');
      root = createContainer(root, 'root', 'right', idGen).root; // c-1
      root = createContainer(root, 'root', 'right', idGen).root; // c-2

      const res = createContainer(root, 'root', 'bottom', idGen);
      expect(res.root.direction).toBe('column');
      expect(res.root.children).toHaveLength(2);

      const [wrapper, created] = res.root.children;
      expect(res.createdId).toBe(created.id);
      expect(wrapper.direction).toBe('row');
      expect(wrapper.children.map((c) => c.id)).toEqual(['c-1', 'c-2']);
      expect(wrapper.style.margin).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
      expect(wrapper.style.padding).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
      expect(wrapper.style.borderWidth).toBe(0);
      expect(wrapper.style.backgroundColor).toBe('transparent');
      expect(wrapper.style.flexGrow).toBe(1);
    });

    test('orthogonal split on row [c-1, c-2] with "top" places new child before wrapper', () => {
      const idGen = makeSeqId();
      let root = createRootContainer('root');
      root = createContainer(root, 'root', 'right', idGen).root; // c-1
      root = createContainer(root, 'root', 'right', idGen).root; // c-2

      const res = createContainer(root, 'root', 'top', idGen);
      expect(res.root.direction).toBe('column');
      expect(res.root.children).toHaveLength(2);
      const [created, wrapper] = res.root.children;
      expect(res.createdId).toBe(created.id);
      expect(wrapper.direction).toBe('row');
      expect(wrapper.children.map((c) => c.id)).toEqual(['c-1', 'c-2']);
    });

    test('orthogonal split on column [c-1, c-2] with "left" and "right" preserves column layout', () => {
      const idGen = makeSeqId();
      let root = createRootContainer('root');
      root = createContainer(root, 'root', 'bottom', idGen).root; // c-1
      root = createContainer(root, 'root', 'bottom', idGen).root; // c-2

      const resLeft = createContainer(root, 'root', 'left', idGen);
      expect(resLeft.root.direction).toBe('row');
      expect(resLeft.root.children[0].id).toBe(resLeft.createdId);
      expect(resLeft.root.children[1].direction).toBe('column');
      expect(resLeft.root.children[1].children.map((c) => c.id)).toEqual(['c-1', 'c-2']);

      const resRight = createContainer(root, 'root', 'right', idGen);
      expect(resRight.root.direction).toBe('row');
      expect(resRight.root.children[1].id).toBe(resRight.createdId);
      expect(resRight.root.children[0].direction).toBe('column');
      expect(resRight.root.children[0].children.map((c) => c.id)).toEqual(['c-1', 'c-2']);
    });
  });

  describe('Deep fractal nesting, traversal, deletion & immutability', () => {
    test('supports 3+ level fractal nesting without mutating prior trees', () => {
      const idGen = makeSeqId();
      const root0 = createRootContainer('root');
      const root1 = createContainer(root0, 'root', 'right', idGen).root; // c-1
      const root2 = createContainer(root1, 'c-1', 'bottom', idGen).root; // c-2 inside c-1
      const root3 = createContainer(root2, 'c-2', 'left', idGen).root; // c-3 inside c-2

      expect(root0.children).toHaveLength(0);
      expect(root1.children[0].children).toHaveLength(0);
      expect(findPath(root3, 'c-3').map((n) => n.id)).toEqual(['root', 'c-1', 'c-2', 'c-3']);
      expect(findParent(root3, 'c-3')?.id).toBe('c-2');
      expect(findParent(root3, 'root')).toBeNull();
    });

    test('deletes non-root container and refuses to delete root', () => {
      const idGen = makeSeqId();
      let root = createRootContainer('root');
      root = createContainer(root, 'root', 'right', idGen).root; // c-1
      root = createContainer(root, 'root', 'right', idGen).root; // c-2

      const delRoot = deleteContainer(root, 'root');
      expect(delRoot.deleted).toBe(false);
      expect(delRoot.root.children).toHaveLength(2);

      const delChild = deleteContainer(root, 'c-1');
      expect(delChild.deleted).toBe(true);
      expect(delChild.parentId).toBe('root');
      expect(delChild.root.children.map((c) => c.id)).toEqual(['c-2']);
    });

    test('throws on createContainer with unknown targetId', () => {
      const root = createRootContainer('root');
      expect(() => createContainer(root, 'non-existent', 'right')).toThrow(/not found/i);
    });
  });

  describe('Image container operations & split preservation', () => {
    const SAMPLE_PNG =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    test('sets, updates fit, and clears container image immutably', () => {
      const idGen = makeSeqId('img');
      const r1 = createContainer(createRootContainer('root'), 'root', 'right', idGen);
      const targetId = r1.createdId;

      const withImg = setContainerImage(r1.root, targetId, SAMPLE_PNG, 'cover');
      const nodeWithImg = findContainer(withImg, targetId)!;
      expect(nodeWithImg.imageSrc).toBe(SAMPLE_PNG);
      expect(nodeWithImg.imageFit).toBe('cover');
      // Original tree remains untouched
      expect(findContainer(r1.root, targetId)!.imageSrc).toBeNull();
      expect(findContainer(r1.root, targetId)!.imageFit).toBe('contain');

      const withFill = updateContainerImageFit(withImg, targetId, 'fill');
      expect(findContainer(withFill, targetId)!.imageFit).toBe('fill');

      const cleared = clearContainerImage(withFill, targetId);
      expect(findContainer(cleared, targetId)!.imageSrc).toBeNull();
    });

    test('splitting an image-filled leaf preserves image & fit in 1st child and clears parent image', () => {
      const idGen = makeSeqId('isplit');
      let root = createRootContainer('root');
      const r1 = createContainer(root, 'root', 'right', idGen);
      root = setContainerImage(r1.root, r1.createdId, SAMPLE_PNG, 'cover');

      const r2 = createContainer(root, r1.createdId, 'bottom', idGen);
      const parent = findContainer(r2.root, r1.createdId)!;
      expect(parent.imageSrc).toBeNull();
      expect(parent.children).toHaveLength(2);
      expect(parent.children[0].imageSrc).toBe(SAMPLE_PNG);
      expect(parent.children[0].imageFit).toBe('cover');
      expect(parent.children[1].imageSrc).toBeNull();
    });
  });

  describe('swapContainers & adjacent sibling helpers', () => {
    test('swaps two sibling containers with their text, styles, and subtrees intact', () => {
      const idGen = makeSeqId('sw');
      let root = createRootContainer('root');
      const r1 = createContainer(root, 'root', 'right', idGen); // sw-1
      const r2 = createContainer(r1.root, 'root', 'right', idGen); // sw-2
      const r3 = createContainer(r2.root, 'root', 'right', idGen); // sw-3
      root = updateContainerText(r3.root, 'sw-1', 'Alpha');
      root = updateContainerText(root, 'sw-2', 'Beta');
      root = updateContainerStyle(root, 'sw-1', { backgroundColor: '#fee2e2', flexGrow: 2 });
      root = updateContainerStyle(root, 'sw-2', { backgroundColor: '#dbeafe', flexGrow: 1 });

      expect(getAdjacentSiblingId(root, 'sw-1', 1)).toBe('sw-2');
      expect(getAdjacentSiblingId(root, 'sw-1', -1)).toBeNull();
      expect(getAdjacentSiblingId(root, 'sw-3', -1)).toBe('sw-2');
      expect(getAdjacentSiblingId(root, 'sw-3', 1)).toBeNull();

      const res = swapContainers(root, 'sw-1', 'sw-2');
      expect(res.swapped).toBe(true);
      expect(res.root.children.map((c) => c.id)).toEqual(['sw-2', 'sw-1', 'sw-3']);
      expect(res.root.children[0].text).toBe('Beta');
      expect(res.root.children[0].style.backgroundColor).toBe('#dbeafe');
      expect(res.root.children[1].text).toBe('Alpha');
      expect(res.root.children[1].style.backgroundColor).toBe('#fee2e2');
      expect(res.root.children[1].style.flexGrow).toBe(2);
      // Original tree remains immutable
      expect(root.children.map((c) => c.id)).toEqual(['sw-1', 'sw-2', 'sw-3']);
    });

    test('swaps two containers across different branches while preserving their subtrees', () => {
      const idGen = makeSeqId('br');
      let root = createRootContainer('root');
      const l = createContainer(root, 'root', 'right', idGen); // br-1
      const r = createContainer(l.root, 'root', 'right', idGen); // br-2
      const l1 = createContainer(r.root, 'br-1', 'bottom', idGen); // br-3
      const l2 = createContainer(l1.root, 'br-1', 'bottom', idGen); // br-4
      const r1 = createContainer(l2.root, 'br-2', 'bottom', idGen); // br-5
      const r2 = createContainer(r1.root, 'br-2', 'bottom', idGen); // br-6

      root = updateContainerText(r2.root, 'br-3', 'Left-Top');
      root = updateContainerText(root, 'br-6', 'Right-Bottom');

      expect(canSwapContainers(root, 'br-3', 'br-6')).toBe(true);
      const res = swapContainers(root, 'br-3', 'br-6');
      expect(res.swapped).toBe(true);

      const leftBranch = findContainer(res.root, 'br-1')!;
      const rightBranch = findContainer(res.root, 'br-2')!;
      expect(leftBranch.children.map((c) => c.id)).toEqual(['br-6', 'br-4']);
      expect(rightBranch.children.map((c) => c.id)).toEqual(['br-5', 'br-3']);
      expect(leftBranch.children[0].text).toBe('Right-Bottom');
      expect(rightBranch.children[1].text).toBe('Left-Top');
    });

    test('safely guards against invalid swaps (parent-child, ancestor-descendant, root, same id, unknown id)', () => {
      const idGen = makeSeqId('gd');
      let root = createRootContainer('root');
      const c1 = createContainer(root, 'root', 'right', idGen); // gd-1
      const c2 = createContainer(c1.root, 'gd-1', 'bottom', idGen); // gd-2
      const c3 = createContainer(c2.root, 'gd-2', 'right', idGen); // gd-3
      root = c3.root;

      // Ancestor-descendant pairs must be rejected
      expect(canSwapContainers(root, 'gd-1', 'gd-2')).toBe(false);
      expect(canSwapContainers(root, 'gd-1', 'gd-3')).toBe(false);
      expect(canSwapContainers(root, 'gd-3', 'gd-1')).toBe(false);
      expect(swapContainers(root, 'gd-1', 'gd-3')).toEqual({ root, swapped: false });

      // Root, identical ID, and missing ID must be rejected
      expect(canSwapContainers(root, 'root', 'gd-1')).toBe(false);
      expect(canSwapContainers(root, 'gd-1', 'gd-1')).toBe(false);
      expect(canSwapContainers(root, 'gd-1', 'missing')).toBe(false);
      expect(swapContainers(root, 'root', 'gd-1')).toEqual({ root, swapped: false });
      expect(swapContainers(root, 'gd-1', 'gd-1')).toEqual({ root, swapped: false });
    });
  });

  describe('Transparent structural wrapper cleanup on delete', () => {
    test('unwraps single-child transparent wrapper after orthogonal split deletion and removes empty wrapper cleanly', () => {
      const idGen = makeSeqId('cl');
      let root = createRootContainer('root');
      root = createContainer(root, 'root', 'right', idGen).root; // cl-1
      root = createContainer(root, 'root', 'right', idGen).root; // cl-2
      // Orthogonal bottom split creates transparent wrapper (cl-3) wrapping [cl-1, cl-2], plus sibling cl-4
      root = createContainer(root, 'root', 'bottom', idGen).root;
      expect(root.children).toHaveLength(2);
      const wrapperId = root.children[0].id;
      const bottomId = root.children[1].id;
      expect(root.children[0].children.map((c) => c.id)).toEqual(['cl-1', 'cl-2']);

      // Give wrapper flexGrow 2 so we verify flexGrow is preserved when unwrapped
      root = updateContainerStyle(root, wrapperId, { flexGrow: 2 });

      // Delete cl-1 -> wrapper now has only [cl-2], so wrapper should be unwrapped automatically
      const afterDel1 = deleteContainer(root, 'cl-1');
      expect(afterDel1.deleted).toBe(true);
      expect(findContainer(afterDel1.root, wrapperId)).toBeNull();
      expect(afterDel1.root.children.map((c) => c.id)).toEqual(['cl-2', bottomId]);
      expect(afterDel1.root.children[0].style.flexGrow).toBe(2);
      expect(afterDel1.parentId).toBe('root');

      // Deleting cl-2 leaves only bottomId directly under root with zero leftover wrappers
      const afterDel2 = deleteContainer(afterDel1.root, 'cl-2');
      expect(afterDel2.deleted).toBe(true);
      expect(afterDel2.root.children.map((c) => c.id)).toEqual([bottomId]);
    });

    test('preserves user-styled containers (non-transparent) even when their only child is deleted', () => {
      const idGen = makeSeqId('kp');
      let root = createRootContainer('root');
      const r1 = createContainer(root, 'root', 'right', idGen); // kp-1 (default styled)
      const r2 = createContainer(r1.root, 'kp-1', 'bottom', idGen); // kp-2 inside kp-1

      const afterDel = deleteContainer(r2.root, 'kp-2');
      expect(afterDel.deleted).toBe(true);
      expect(findContainer(afterDel.root, 'kp-1')).not.toBeNull();
      expect(afterDel.parentId).toBe('kp-1');
    });
  });
});
