import {
  cloneContainerStyle,
  cloneContainerWithNewIds,
  createDefaultContainerDefaults,
  createInitialDeck,
  createSlide,
  defaultIdGenerator,
} from './factory';
import {
  applyStylePatch,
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
  updateContainersStyleBatch,
  updateContainerStyle,
  updateContainerText,
} from './tree';
import type {
  BoxSpacing,
  Container,
  ContainerDefaults,
  ContainerStylePatch,
  Deck,
  Direction,
  EditorStateSnapshot,
  IdGenerator,
  ImageFit,
  Slide,
  TextStyle,
} from './types';

interface HistoryEntry {
  deck: Deck;
  activeSlideId: string;
  selectedContainerIds: string[];
}

const MAX_HISTORY = 100;

export class DeckStore {
  private deck: Deck;
  private activeSlideId: string;
  private selectedContainerIds: string[];
  private defaults: ContainerDefaults;
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private readonly idGen: IdGenerator;

  constructor(initialDeck?: Deck, idGen: IdGenerator = defaultIdGenerator) {
    this.idGen = idGen;
    const baseDeck = initialDeck ?? createInitialDeck(idGen);
    this.defaults = baseDeck.defaults
      ? cloneContainerStyle(baseDeck.defaults)
      : createDefaultContainerDefaults();
    this.deck =
      baseDeck.slides.length === 0
        ? {
            ...baseDeck,
            slides: [createSlide('Slide 1', this.idGen)],
            defaults: cloneContainerStyle(this.defaults),
          }
        : {
            ...baseDeck,
            defaults: cloneContainerStyle(this.defaults),
          };
    const firstSlide = this.deck.slides[0];
    this.activeSlideId = firstSlide.id;
    this.selectedContainerIds = [firstSlide.root.id];
  }

  private get primarySelectedId(): string {
    const slide = this.getActiveSlide();
    if (this.selectedContainerIds.length === 0) {
      return slide.root.id;
    }
    return this.selectedContainerIds[this.selectedContainerIds.length - 1];
  }

  getState(): EditorStateSnapshot {
    const ids = [...this.selectedContainerIds];
    return {
      deck: this.deck,
      activeSlideId: this.activeSlideId,
      selectedContainerId: this.primarySelectedId,
      selectedContainerIds: ids,
      defaults: cloneContainerStyle(this.defaults),
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
    };
  }

  getDefaults(): ContainerDefaults {
    return cloneContainerStyle(this.defaults);
  }

  getActiveSlide(): Slide {
    const found = this.deck.slides.find((s) => s.id === this.activeSlideId);
    return found ?? this.deck.slides[0];
  }

  getSelectedContainer(): Container {
    const slide = this.getActiveSlide();
    return findContainer(slide.root, this.primarySelectedId) ?? slide.root;
  }

  getSelectedContainers(): Container[] {
    const slide = this.getActiveSlide();
    const list: Container[] = [];
    for (const id of this.selectedContainerIds) {
      const found = findContainer(slide.root, id);
      if (found) list.push(found);
    }
    return list.length > 0 ? list : [slide.root];
  }

  getSelectedPath(): Container[] {
    const slide = this.getActiveSlide();
    const path = findPath(slide.root, this.primarySelectedId);
    return path.length > 0 ? path : [slide.root];
  }

  private pushHistory(): void {
    this.undoStack.push({
      deck: this.deck,
      activeSlideId: this.activeSlideId,
      selectedContainerIds: [...this.selectedContainerIds],
    });
    if (this.undoStack.length > MAX_HISTORY) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  pushHistorySnapshot(): void {
    this.pushHistory();
  }

  private replaceActiveSlideRoot(nextRoot: Container): void {
    const activeId = this.getActiveSlide().id;
    this.deck = {
      ...this.deck,
      slides: this.deck.slides.map((slide) =>
        slide.id === activeId ? { ...slide, root: nextRoot } : slide,
      ),
    };
  }

  setDeckTitle(title: string): void {
    if (this.deck.title === title) return;
    this.pushHistory();
    this.deck = { ...this.deck, title };
  }

  loadDeck(deck: Deck): void {
    if (deck.slides.length === 0) {
      throw new Error('Cannot load an empty deck with zero slides.');
    }
    this.pushHistory();
    this.defaults = deck.defaults
      ? cloneContainerStyle(deck.defaults)
      : createDefaultContainerDefaults();
    this.deck = {
      ...deck,
      defaults: cloneContainerStyle(this.defaults),
    };
    this.activeSlideId = deck.slides[0].id;
    this.selectedContainerIds = [deck.slides[0].root.id];
  }

  updateDefaults(patch: ContainerStylePatch): void {
    this.defaults = applyStylePatch(this.defaults, patch);
    this.deck = {
      ...this.deck,
      defaults: cloneContainerStyle(this.defaults),
    };
  }

  resetDefaultsToFactory(): void {
    this.defaults = createDefaultContainerDefaults();
    this.deck = {
      ...this.deck,
      defaults: cloneContainerStyle(this.defaults),
    };
  }

  updateDefaultMargin(patch: Partial<BoxSpacing>): void {
    this.updateDefaults({ margin: patch });
  }

  updateDefaultPadding(patch: Partial<BoxSpacing>): void {
    this.updateDefaults({ padding: patch });
  }

  resetSelectedMarginToDefault(): void {
    this.updateSelectedStyle({ margin: { ...this.defaults.margin } });
  }

  resetSelectedPaddingToDefault(): void {
    this.updateSelectedStyle({ padding: { ...this.defaults.padding } });
  }

  resetSelectedBorderToDefault(): void {
    this.updateSelectedStyle({
      borderWidth: this.defaults.borderWidth,
      borderColor: this.defaults.borderColor,
      borderStyle: this.defaults.borderStyle,
      borderAlpha: this.defaults.borderAlpha,
      borderRadius: this.defaults.borderRadius,
    });
  }

  resetSelectedBorderRadiusToDefault(): void {
    this.updateSelectedStyle({ borderRadius: this.defaults.borderRadius });
  }

  resetSelectedFlexGrowToDefault(): void {
    this.updateSelectedStyle({ flexGrow: this.defaults.flexGrow });
  }

  resetSelectedBackgroundToDefault(): void {
    this.updateSelectedStyle({
      backgroundColor: this.defaults.backgroundColor,
      backgroundAlpha: this.defaults.backgroundAlpha,
    });
  }

  resetSelectedTextStyleToDefault(): void {
    this.updateSelectedStyle({ text: { ...this.defaults.text } });
  }

  resetSelectedAllStyleToDefault(): void {
    this.updateSelectedStyle(cloneContainerStyle(this.defaults));
  }

  addSlide(): string {
    this.pushHistory();
    const nextIndex = this.deck.slides.length + 1;
    const slide = createSlide(`Slide ${nextIndex}`, this.idGen);
    this.deck = {
      ...this.deck,
      slides: [...this.deck.slides, slide],
    };
    this.activeSlideId = slide.id;
    this.selectedContainerIds = [slide.root.id];
    return slide.id;
  }

  duplicateSlide(slideId: string): string | null {
    const index = this.deck.slides.findIndex((s) => s.id === slideId);
    if (index === -1) return null;
    this.pushHistory();
    const source = this.deck.slides[index];
    const duplicated: Slide = {
      id: this.idGen(),
      name: `${source.name} (Copy)`,
      root: cloneContainerWithNewIds(source.root, this.idGen),
    };
    const nextSlides = [
      ...this.deck.slides.slice(0, index + 1),
      duplicated,
      ...this.deck.slides.slice(index + 1),
    ];
    this.deck = { ...this.deck, slides: nextSlides };
    this.activeSlideId = duplicated.id;
    this.selectedContainerIds = [duplicated.root.id];
    return duplicated.id;
  }

  deleteSlide(slideId: string): boolean {
    if (this.deck.slides.length <= 1) return false;
    const index = this.deck.slides.findIndex((s) => s.id === slideId);
    if (index === -1) return false;

    this.pushHistory();
    const nextSlides = [
      ...this.deck.slides.slice(0, index),
      ...this.deck.slides.slice(index + 1),
    ];
    this.deck = { ...this.deck, slides: nextSlides };

    if (this.activeSlideId === slideId) {
      const fallback = nextSlides[Math.min(index, nextSlides.length - 1)];
      this.activeSlideId = fallback.id;
      this.selectedContainerIds = [fallback.root.id];
    }
    return true;
  }

  reorderSlides(fromIndex: number, toIndex: number): boolean {
    const len = this.deck.slides.length;
    if (
      !Number.isInteger(fromIndex) ||
      !Number.isInteger(toIndex) ||
      fromIndex < 0 ||
      fromIndex >= len ||
      toIndex < 0 ||
      toIndex >= len ||
      fromIndex === toIndex
    ) {
      return false;
    }

    this.pushHistory();
    const nextSlides = [...this.deck.slides];
    const [moved] = nextSlides.splice(fromIndex, 1);
    nextSlides.splice(toIndex, 0, moved);
    this.deck = { ...this.deck, slides: nextSlides };
    return true;
  }

  selectSlide(slideId: string): boolean {
    const slide = this.deck.slides.find((s) => s.id === slideId);
    if (!slide) return false;
    this.activeSlideId = slide.id;
    this.selectedContainerIds = [slide.root.id];
    return true;
  }

  selectContainer(containerId: string, additive = false): boolean {
    const slide = this.getActiveSlide();
    if (!findContainer(slide.root, containerId)) return false;

    if (!additive) {
      this.selectedContainerIds = [containerId];
      return true;
    }

    const existsIdx = this.selectedContainerIds.indexOf(containerId);
    if (existsIdx !== -1) {
      if (this.selectedContainerIds.length > 1) {
        this.selectedContainerIds = [
          ...this.selectedContainerIds.slice(0, existsIdx),
          ...this.selectedContainerIds.slice(existsIdx + 1),
        ];
      }
      return true;
    }

    this.selectedContainerIds = [...this.selectedContainerIds, containerId];
    return true;
  }

  selectParent(): boolean {
    const slide = this.getActiveSlide();
    const parent = findParent(slide.root, this.primarySelectedId);
    if (!parent) return false;
    this.selectedContainerIds = [parent.id];
    return true;
  }

  createContainer(direction: Direction, targetId?: string): string {
    const slide = this.getActiveSlide();
    const resolvedTargetId = targetId ?? this.primarySelectedId;
    this.pushHistory();
    const result = createContainer(
      slide.root,
      resolvedTargetId,
      direction,
      this.idGen,
      cloneContainerStyle(this.defaults),
    );
    this.replaceActiveSlideRoot(result.root);
    this.selectedContainerIds = [resolvedTargetId];
    return result.createdId;
  }

  canSwapSelected(): boolean {
    if (this.selectedContainerIds.length !== 2) return false;
    const slide = this.getActiveSlide();
    return canSwapContainers(
      slide.root,
      this.selectedContainerIds[0],
      this.selectedContainerIds[1],
    );
  }

  swapContainers(idA: string, idB: string): boolean {
    const slide = this.getActiveSlide();
    const result = swapContainers(slide.root, idA, idB);
    if (!result.swapped) return false;
    this.pushHistory();
    this.replaceActiveSlideRoot(result.root);
    return true;
  }

  swapSelectedContainers(): boolean {
    if (this.selectedContainerIds.length !== 2) return false;
    return this.swapContainers(this.selectedContainerIds[0], this.selectedContainerIds[1]);
  }

  moveContainerSibling(targetId: string, offset: -1 | 1): boolean {
    const slide = this.getActiveSlide();
    const neighborId = getAdjacentSiblingId(slide.root, targetId, offset);
    if (!neighborId) return false;
    return this.swapContainers(targetId, neighborId);
  }

  deleteSelectedContainer(): boolean {
    const slide = this.getActiveSlide();
    const targetIds = this.selectedContainerIds.filter((id) => id !== slide.root.id);
    if (targetIds.length === 0) return false;
    if (targetIds.length === 1) {
      return this.deleteContainerById(targetIds[0]);
    }

    let nextRoot = slide.root;
    let anyDeleted = false;
    let lastParentId: string | null = null;

    for (const id of targetIds) {
      if (!findContainer(nextRoot, id)) continue;
      const result = deleteContainer(nextRoot, id);
      if (result.deleted) {
        nextRoot = result.root;
        anyDeleted = true;
        lastParentId = result.parentId;
      }
    }

    if (!anyDeleted) return false;

    this.pushHistory();
    this.replaceActiveSlideRoot(nextRoot);

    const remaining = this.selectedContainerIds.filter(
      (id) => !targetIds.includes(id) && findContainer(nextRoot, id) !== null,
    );
    const fallbackParent =
      lastParentId && findContainer(nextRoot, lastParentId) ? lastParentId : nextRoot.id;
    this.selectedContainerIds = remaining.length > 0 ? remaining : [fallbackParent];
    return true;
  }

  deleteContainerById(containerId: string): boolean {
    const slide = this.getActiveSlide();
    const result = deleteContainer(slide.root, containerId);
    if (!result.deleted) return false;

    this.pushHistory();
    this.replaceActiveSlideRoot(result.root);

    const remaining = this.selectedContainerIds.filter(
      (id) => id !== containerId && findContainer(result.root, id) !== null,
    );
    this.selectedContainerIds =
      remaining.length > 0 ? remaining : [result.parentId ?? result.root.id];
    return true;
  }

  updateSelectedText(text: string): void {
    this.updateContainerTextById(this.primarySelectedId, text);
  }

  updateContainerTextById(containerId: string, text: string): void {
    const slide = this.getActiveSlide();
    const current = findContainer(slide.root, containerId);
    if (!current || current.text === text) return;
    this.pushHistory();
    this.replaceActiveSlideRoot(updateContainerText(slide.root, containerId, text));
  }

  setContainerImage(targetId: string, imageSrc: string, fit?: ImageFit): boolean {
    const slide = this.getActiveSlide();
    const current = findContainer(slide.root, targetId);
    if (!current) return false;
    this.pushHistory();
    this.replaceActiveSlideRoot(setContainerImage(slide.root, targetId, imageSrc, fit));
    return true;
  }

  updateContainerImageFit(targetId: string, fit: ImageFit): boolean {
    const slide = this.getActiveSlide();
    const current = findContainer(slide.root, targetId);
    if (!current) return false;
    if (current.imageFit === fit) return true;
    this.pushHistory();
    this.replaceActiveSlideRoot(updateContainerImageFit(slide.root, targetId, fit));
    return true;
  }

  clearContainerImage(targetId: string): boolean {
    const slide = this.getActiveSlide();
    const current = findContainer(slide.root, targetId);
    if (!current || current.imageSrc === null) return false;
    this.pushHistory();
    this.replaceActiveSlideRoot(clearContainerImage(slide.root, targetId));
    return true;
  }

  updateSelectedStyle(patch: ContainerStylePatch, recordHistory = true): void {
    const patches: Record<string, ContainerStylePatch> = {};
    for (const id of this.selectedContainerIds) {
      patches[id] = patch;
    }
    this.updateBatchContainerStyles(patches, recordHistory);
  }

  updateContainerStyleById(
    containerId: string,
    patch: ContainerStylePatch,
    recordHistory = true,
  ): void {
    const slide = this.getActiveSlide();
    if (!findContainer(slide.root, containerId)) return;
    if (recordHistory) {
      this.pushHistory();
    }
    this.replaceActiveSlideRoot(updateContainerStyle(slide.root, containerId, patch));
  }

  updateBatchContainerStyles(
    patches: Record<string, ContainerStylePatch>,
    recordHistory = true,
  ): void {
    if (Object.keys(patches).length === 0) return;
    const slide = this.getActiveSlide();
    if (recordHistory) {
      this.pushHistory();
    }
    this.replaceActiveSlideRoot(updateContainersStyleBatch(slide.root, patches));
  }

  updateSiblingFlexGrow(
    idA: string,
    growA: number,
    idB: string,
    growB: number,
    recordHistory = true,
  ): void {
    const slide = this.getActiveSlide();
    if (!findContainer(slide.root, idA) || !findContainer(slide.root, idB)) return;
    if (recordHistory) {
      this.pushHistory();
    }
    this.replaceActiveSlideRoot(
      updateContainersStyleBatch(slide.root, {
        [idA]: { flexGrow: growA },
        [idB]: { flexGrow: growB },
      }),
    );
  }

  updateSelectedTextStyle(patch: Partial<TextStyle>): void {
    this.updateSelectedStyle({ text: patch }, true);
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push({
      deck: this.deck,
      activeSlideId: this.activeSlideId,
      selectedContainerIds: [...this.selectedContainerIds],
    });
    this.deck = prev.deck;
    if (prev.deck.defaults) {
      this.defaults = cloneContainerStyle(prev.deck.defaults);
    }
    this.activeSlideId = prev.activeSlideId;
    this.selectedContainerIds = [...prev.selectedContainerIds];
    return true;
  }

  redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push({
      deck: this.deck,
      activeSlideId: this.activeSlideId,
      selectedContainerIds: [...this.selectedContainerIds],
    });
    this.deck = next.deck;
    if (next.deck.defaults) {
      this.defaults = cloneContainerStyle(next.deck.defaults);
    }
    this.activeSlideId = next.activeSlideId;
    this.selectedContainerIds = [...next.selectedContainerIds];
    return true;
  }
}
