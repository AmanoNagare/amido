import { describe, expect, test } from 'bun:test';
import { createInitialDeck } from '../factory';
import { DeckStore } from '../store';

function makeSeqId(prefix = 'id') {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

describe('DeckStore: Slide & Selection Management', () => {
  test('initializes with 1 slide and selects its root container', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId()), makeSeqId('op'));
    const snap = store.getState();

    expect(snap.deck.slides).toHaveLength(1);
    expect(snap.activeSlideId).toBe(snap.deck.slides[0].id);
    expect(snap.selectedContainerId).toBe(snap.deck.slides[0].root.id);
  });

  test('adds, duplicates, switches, and deletes slides (protecting last slide)', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('s'));
    const firstSlideId = store.getState().activeSlideId;

    // Cannot delete when only 1 slide exists
    expect(store.deleteSlide(firstSlideId)).toBe(false);
    expect(store.getState().deck.slides).toHaveLength(1);

    // Add slide -> switches active slide to new slide
    const secondId = store.addSlide();
    expect(store.getState().deck.slides).toHaveLength(2);
    expect(store.getState().activeSlideId).toBe(secondId);

    // Duplicate slide -> clones content with fresh IDs
    store.updateSelectedText('Slide 2 Text');
    const dupId = store.duplicateSlide(secondId);
    expect(dupId).not.toBeNull();
    expect(store.getState().deck.slides).toHaveLength(3);
    expect(store.getActiveSlide().root.text).toBe('Slide 2 Text');
    expect(store.getActiveSlide().root.id).not.toBe(
      store.getState().deck.slides[1].root.id,
    );

    // Delete active slide -> falls back cleanly to valid slide
    expect(store.deleteSlide(dupId!)).toBe(true);
    expect(store.getState().deck.slides).toHaveLength(2);
    expect(store.getActiveSlide()).toBeDefined();
  });

  test('creates containers while keeping selection on target across consecutive splits, then navigates and deletes', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('n'));
    const rootId = store.getActiveSlide().root.id;

    // Repeated 4-direction splits keep focus on target (root)
    const firstChildId = store.createContainer('right');
    expect(store.getState().selectedContainerId).toBe(rootId);
    expect(store.getSelectedContainer().id).toBe(rootId);

    const secondChildId = store.createContainer('right');
    expect(store.getState().selectedContainerId).toBe(rootId);
    expect(store.getActiveSlide().root.children.map((c) => c.id)).toEqual([
      firstChildId,
      secondChildId,
    ]);

    const bottomChildId = store.createContainer('bottom');
    expect(store.getState().selectedContainerId).toBe(rootId);
    expect(store.getActiveSlide().root.direction).toBe('column');
    expect(store.getActiveSlide().root.children[1].id).toBe(bottomChildId);

    // Explicitly selecting a child, splitting it keeps focus on that child
    store.selectContainer(bottomChildId);
    const grandChildId = store.createContainer('left');
    expect(store.getState().selectedContainerId).toBe(bottomChildId);

    // Select parent returns to root
    store.selectParent();
    expect(store.getState().selectedContainerId).toBe(rootId);

    // Select parent on root stays on root
    store.selectParent();
    expect(store.getState().selectedContainerId).toBe(rootId);

    // Select grandchild and delete -> focus returns to its parent
    store.selectContainer(grandChildId);
    expect(store.deleteSelectedContainer()).toBe(true);
    expect(store.getState().selectedContainerId).toBe(bottomChildId);
  });

  test('reorders slides safely while keeping active slide selected and supporting undo/redo', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('r'));
    const s1 = store.getState().deck.slides[0].id;
    const s2 = store.addSlide();
    const s3 = store.addSlide();

    // Active slide is s3 (index 2)
    expect(store.getState().activeSlideId).toBe(s3);
    expect(store.getState().deck.slides.map((s) => s.id)).toEqual([s1, s2, s3]);

    // Move s3 from index 2 to index 0
    expect(store.reorderSlides(2, 0)).toBe(true);
    expect(store.getState().deck.slides.map((s) => s.id)).toEqual([s3, s1, s2]);
    expect(store.getState().activeSlideId).toBe(s3);

    // Move s1 from index 1 to index 2
    expect(store.reorderSlides(1, 2)).toBe(true);
    expect(store.getState().deck.slides.map((s) => s.id)).toEqual([s3, s2, s1]);
    expect(store.getState().activeSlideId).toBe(s3);

    // Out-of-bounds or same-index guards return false without mutating
    expect(store.reorderSlides(-1, 1)).toBe(false);
    expect(store.reorderSlides(0, 99)).toBe(false);
    expect(store.reorderSlides(1, 1)).toBe(false);
    expect(store.getState().deck.slides.map((s) => s.id)).toEqual([s3, s2, s1]);

    // Undo restores prior slide order
    expect(store.undo()).toBe(true);
    expect(store.getState().deck.slides.map((s) => s.id)).toEqual([s3, s1, s2]);
    expect(store.redo()).toBe(true);
    expect(store.getState().deck.slides.map((s) => s.id)).toEqual([s3, s2, s1]);
  });

  test('updates sibling flexGrow pair and container style by id with optional history suppression', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('f'));
    const c1 = store.createContainer('right');
    const c2 = store.createContainer('right');

    store.pushHistorySnapshot();
    store.updateSiblingFlexGrow(c1, 1.5, c2, 0.5, false);
    const children = store.getActiveSlide().root.children;
    expect(children[0].style.flexGrow).toBe(1.5);
    expect(children[1].style.flexGrow).toBe(0.5);

    // Single undo reverts back to 1:1
    expect(store.undo()).toBe(true);
    const reverted = store.getActiveSlide().root.children;
    expect(reverted[0].style.flexGrow).toBe(1);
    expect(reverted[1].style.flexGrow).toBe(1);
  });

  test('applies configured default margin/padding to new containers and resets selected sections to defaults', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('d'));
    store.updateDefaultMargin({ top: 12, right: 12, bottom: 12, left: 12 });
    store.updateDefaultPadding({ top: 24, right: 24, bottom: 24, left: 24 });

    const c1 = store.createContainer('right');
    store.selectContainer(c1);
    expect(store.getSelectedContainer().style.margin).toEqual({
      top: 12,
      right: 12,
      bottom: 12,
      left: 12,
    });
    expect(store.getSelectedContainer().style.padding).toEqual({
      top: 24,
      right: 24,
      bottom: 24,
      left: 24,
    });

    // Modify style then reset each section back to defaults
    store.updateSelectedStyle({
      margin: { top: 40, right: 40, bottom: 40, left: 40 },
      padding: { top: 2, right: 2, bottom: 2, left: 2 },
      borderRadius: 28,
      flexGrow: 3.5,
    });

    store.resetSelectedMarginToDefault();
    expect(store.getSelectedContainer().style.margin).toEqual({
      top: 12,
      right: 12,
      bottom: 12,
      left: 12,
    });

    store.resetSelectedPaddingToDefault();
    expect(store.getSelectedContainer().style.padding).toEqual({
      top: 24,
      right: 24,
      bottom: 24,
      left: 24,
    });

    store.resetSelectedBorderRadiusToDefault();
    expect(store.getSelectedContainer().style.borderRadius).toBe(0);

    store.resetSelectedFlexGrowToDefault();
    expect(store.getSelectedContainer().style.flexGrow).toBe(1);
  });

  test('supports multi-select (Ctrl+click toggle) and batch style updates', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('m'));
    const c1 = store.createContainer('right');
    const c2 = store.createContainer('right');

    // Select c1, then additive-select c2
    store.selectContainer(c1, false);
    expect(store.getState().selectedContainerIds).toEqual([c1]);

    store.selectContainer(c2, true);
    expect(store.getState().selectedContainerIds).toEqual([c1, c2]);
    expect(store.getState().selectedContainerId).toBe(c2);

    // Direct style update applies to ALL selected containers
    store.updateSelectedStyle({ padding: { top: 30, right: 30, bottom: 30, left: 30 } });
    const [node1, node2] = store.getActiveSlide().root.children;
    expect(node1.style.padding.top).toBe(30);
    expect(node2.style.padding.top).toBe(30);

    // Batch per-container update applies distinct clamped values atomically
    store.pushHistorySnapshot();
    store.updateBatchContainerStyles(
      {
        [c1]: { margin: { top: 0, right: 6, bottom: 6, left: 6 } },
        [c2]: { margin: { top: 14, right: 6, bottom: 6, left: 6 } },
      },
      false,
    );
    const [after1, after2] = store.getActiveSlide().root.children;
    expect(after1.style.margin.top).toBe(0);
    expect(after2.style.margin.top).toBe(14);

    // Toggle c2 off with additive click -> only c1 remains
    store.selectContainer(c2, true);
    expect(store.getState().selectedContainerIds).toEqual([c1]);

    // Normal click selects only c2
    store.selectContainer(c2, false);
    expect(store.getState().selectedContainerIds).toEqual([c2]);
  });

  test('transitions cleanly across 3-item multi-select (single -> +2nd -> +3rd -> toggle off -> single) and applies batch margin/padding & default resets', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('ms'));
    const c1 = store.createContainer('right');
    const c2 = store.createContainer('right');
    const c3 = store.createContainer('right');

    // Add text to containers to mirror text-filled leaves in UI
    store.updateContainerTextById(c1, 'First');
    store.updateContainerTextById(c2, 'Second');
    store.updateContainerTextById(c3, 'Third');

    // 1. Single select c1
    store.selectContainer(c1, false);
    expect(store.getState().selectedContainerIds).toEqual([c1]);
    expect(store.getState().selectedContainerId).toBe(c1);

    // 2. Ctrl+click adds 2nd container (c2)
    store.selectContainer(c2, true);
    expect(store.getState().selectedContainerIds).toEqual([c1, c2]);
    expect(store.getState().selectedContainerId).toBe(c2);

    // 3. Ctrl+click adds 3rd container (c3)
    store.selectContainer(c3, true);
    expect(store.getState().selectedContainerIds).toEqual([c1, c2, c3]);
    expect(store.getState().selectedContainerId).toBe(c3);
    expect(store.getSelectedContainers().map((c) => c.id)).toEqual([c1, c2, c3]);

    // Batch edit margin & padding across all 3 selected containers
    store.updateSelectedStyle({
      margin: { top: 20, right: 20, bottom: 20, left: 20 },
      padding: { top: 28, right: 28, bottom: 28, left: 28 },
    });
    for (const child of store.getActiveSlide().root.children) {
      expect(child.style.margin).toEqual({ top: 20, right: 20, bottom: 20, left: 20 });
      expect(child.style.padding).toEqual({ top: 28, right: 28, bottom: 28, left: 28 });
    }

    // 4. Ctrl+click on already-selected c2 toggles it OFF while keeping c1 & c3
    store.selectContainer(c2, true);
    expect(store.getState().selectedContainerIds).toEqual([c1, c3]);
    expect(store.getState().selectedContainerId).toBe(c3);

    // Update default margin/padding and reset selected (c1 & c3 only; c2 must stay unchanged)
    store.updateDefaultMargin({ top: 4, right: 8, bottom: 4, left: 8 });
    store.updateDefaultPadding({ top: 10, right: 14, bottom: 10, left: 14 });
    store.resetSelectedMarginToDefault();
    store.resetSelectedPaddingToDefault();

    const [node1, node2, node3] = store.getActiveSlide().root.children;
    expect(node1.style.margin).toEqual({ top: 4, right: 8, bottom: 4, left: 8 });
    expect(node1.style.padding).toEqual({ top: 10, right: 14, bottom: 10, left: 14 });
    expect(node2.style.margin).toEqual({ top: 20, right: 20, bottom: 20, left: 20 });
    expect(node2.style.padding).toEqual({ top: 28, right: 28, bottom: 28, left: 28 });
    expect(node3.style.margin).toEqual({ top: 4, right: 8, bottom: 4, left: 8 });
    expect(node3.style.padding).toEqual({ top: 10, right: 14, bottom: 10, left: 14 });

    // 5. Normal click on c2 returns to single selection
    store.selectContainer(c2, false);
    expect(store.getState().selectedContainerIds).toEqual([c2]);
    expect(store.getState().selectedContainerId).toBe(c2);
  });

  test('supports undo and redo across edits', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('u'));
    store.updateSelectedText('First');
    store.updateSelectedText('Second');
    expect(store.getSelectedContainer().text).toBe('Second');

    expect(store.undo()).toBe(true);
    expect(store.getSelectedContainer().text).toBe('First');

    expect(store.redo()).toBe(true);
    expect(store.getSelectedContainer().text).toBe('Second');
  });

  test('sets, updates fit, clears container image with undo/redo and preserves image on slide duplicate', () => {
    const SAMPLE_PNG =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('img'));
    const childId = store.createContainer('right');
    store.selectContainer(childId);

    expect(store.setContainerImage(childId, SAMPLE_PNG)).toBe(true);
    expect(store.getSelectedContainer().imageSrc).toBe(SAMPLE_PNG);
    expect(store.getSelectedContainer().imageFit).toBe('contain');

    expect(store.updateContainerImageFit(childId, 'cover')).toBe(true);
    expect(store.getSelectedContainer().imageFit).toBe('cover');

    // Slide duplication clones imageSrc and imageFit cleanly
    const activeSlideId = store.getState().activeSlideId;
    const dupSlideId = store.duplicateSlide(activeSlideId);
    expect(dupSlideId).not.toBeNull();
    expect(store.getActiveSlide().root.children[0].imageSrc).toBe(SAMPLE_PNG);
    expect(store.getActiveSlide().root.children[0].imageFit).toBe('cover');

    // Switch back and clear image -> undo restores image
    store.selectSlide(activeSlideId);
    store.selectContainer(childId);
    expect(store.clearContainerImage(childId)).toBe(true);
    expect(store.getSelectedContainer().imageSrc).toBeNull();

    expect(store.undo()).toBe(true);
    expect(store.getSelectedContainer().imageSrc).toBe(SAMPLE_PNG);
    expect(store.getSelectedContainer().imageFit).toBe('cover');
  });

  test('supports full-property default styles for new containers and resets every property group to current defaults', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('fd'));

    store.updateDefaults({
      margin: { top: 8, right: 10, bottom: 12, left: 14 },
      padding: { top: 18, right: 20, bottom: 22, left: 24 },
      backgroundColor: '#fef3c7',
      backgroundAlpha: 0.7,
      borderWidth: 3,
      borderColor: '#f59e0b',
      borderAlpha: 0.85,
      borderStyle: 'dashed',
      borderRadius: 16,
      flexGrow: 2,
      text: {
        fontFamily: 'Georgia, "Noto Serif JP", serif',
        fontSize: 32,
        color: '#78350f',
        bold: true,
        italic: true,
        textAlign: 'center',
      },
    });

    // Newly created container inherits ALL configured defaults
    const c1 = store.createContainer('right');
    store.selectContainer(c1);
    const created = store.getSelectedContainer();
    expect(created.style).toEqual({
      margin: { top: 8, right: 10, bottom: 12, left: 14 },
      padding: { top: 18, right: 20, bottom: 22, left: 24 },
      backgroundColor: '#fef3c7',
      backgroundAlpha: 0.7,
      borderWidth: 3,
      borderColor: '#f59e0b',
      borderAlpha: 0.85,
      borderStyle: 'dashed',
      borderRadius: 16,
      flexGrow: 2,
      text: {
        fontFamily: 'Georgia, "Noto Serif JP", serif',
        fontSize: 32,
        color: '#78350f',
        bold: true,
        italic: true,
        textAlign: 'center',
      },
    });

    // Override every property on c1
    store.updateSelectedStyle({
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      padding: { top: 2, right: 2, bottom: 2, left: 2 },
      backgroundColor: '#000000',
      backgroundAlpha: 1,
      borderWidth: 0,
      borderColor: '#ffffff',
      borderAlpha: 0.2,
      borderStyle: 'dotted',
      borderRadius: 40,
      flexGrow: 4.5,
      text: {
        fontFamily: 'system-ui, sans-serif',
        fontSize: 12,
        color: '#ffffff',
        bold: false,
        italic: false,
        textAlign: 'right',
      },
    });

    // Individual resets MUST reset to current configured defaults (not hardcoded constants!)
    store.resetSelectedBackgroundToDefault();
    expect(store.getSelectedContainer().style.backgroundColor).toBe('#fef3c7');
    expect(store.getSelectedContainer().style.backgroundAlpha).toBe(0.7);

    store.resetSelectedBorderToDefault();
    expect(store.getSelectedContainer().style.borderWidth).toBe(3);
    expect(store.getSelectedContainer().style.borderColor).toBe('#f59e0b');
    expect(store.getSelectedContainer().style.borderAlpha).toBe(0.85);
    expect(store.getSelectedContainer().style.borderStyle).toBe('dashed');
    expect(store.getSelectedContainer().style.borderRadius).toBe(16);

    store.updateSelectedStyle({ borderRadius: 50 });
    store.resetSelectedBorderRadiusToDefault();
    expect(store.getSelectedContainer().style.borderRadius).toBe(16);

    store.resetSelectedFlexGrowToDefault();
    expect(store.getSelectedContainer().style.flexGrow).toBe(2);

    store.resetSelectedTextStyleToDefault();
    expect(store.getSelectedContainer().style.text).toEqual({
      fontFamily: 'Georgia, "Noto Serif JP", serif',
      fontSize: 32,
      color: '#78350f',
      bold: true,
      italic: true,
      textAlign: 'center',
    });

    // Full reset restores margin/padding too in a single step
    store.resetSelectedAllStyleToDefault();
    expect(store.getSelectedContainer().style).toEqual(store.getDefaults());

    // Deck snapshot stores updated defaults for JSON persistence
    expect(store.getState().deck.defaults).toEqual(store.getDefaults());
  });

  test('swaps two selected containers or adjacent siblings with undo/redo support', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('sw'));
    const c1 = store.createContainer('right');
    const c2 = store.createContainer('right');
    store.updateContainerTextById(c1, 'One');
    store.updateContainerTextById(c2, 'Two');

    // Select both c1 and c2 -> swapSelectedContainers swaps them
    store.selectContainer(c1, false);
    store.selectContainer(c2, true);
    expect(store.canSwapSelected()).toBe(true);
    expect(store.swapSelectedContainers()).toBe(true);
    expect(store.getActiveSlide().root.children.map((c) => c.id)).toEqual([c2, c1]);

    // Undo restores original order
    expect(store.undo()).toBe(true);
    expect(store.getActiveSlide().root.children.map((c) => c.id)).toEqual([c1, c2]);

    // Adjacent sibling move helper swaps with next sibling
    expect(store.moveContainerSibling(c1, 1)).toBe(true);
    expect(store.getActiveSlide().root.children.map((c) => c.id)).toEqual([c2, c1]);
    expect(store.moveContainerSibling(c1, 1)).toBe(false); // already last
  });

  test('deletes all selected non-root containers atomically in a single undo step and protects root', () => {
    const store = new DeckStore(createInitialDeck(makeSeqId('init')), makeSeqId('md'));
    const rootId = store.getActiveSlide().root.id;
    const c1 = store.createContainer('right');
    const c2 = store.createContainer('right');
    const c3 = store.createContainer('right');

    // Multi-select root + c1 + c2 -> deleteSelectedContainer removes c1 & c2 while protecting root
    store.selectContainer(rootId, false);
    store.selectContainer(c1, true);
    store.selectContainer(c2, true);

    expect(store.deleteSelectedContainer()).toBe(true);
    expect(store.getActiveSlide().root.children.map((c) => c.id)).toEqual([c3]);
    expect(store.getState().selectedContainerId).toBe(rootId);

    // A single undo restores BOTH c1 and c2 atomically
    expect(store.undo()).toBe(true);
    expect(store.getActiveSlide().root.children.map((c) => c.id)).toEqual([c1, c2, c3]);
  });
});
