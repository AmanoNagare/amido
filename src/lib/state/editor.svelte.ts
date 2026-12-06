import { DeckStore } from '../core/store';
import {
  canSwapContainers,
  findContainer,
  findParent,
  findPath,
  getAdjacentSiblingId,
} from '../core/tree';
import type {
  BoxSpacing,
  Container,
  ContainerDefaults,
  ContainerStylePatch,
  Deck,
  Direction,
  EditorStateSnapshot,
  ImageFit,
  Slide,
  TextStyle,
} from '../core/types';

export function createEditorState(initialDeck?: Deck) {
  const store = new DeckStore(initialDeck);
  let snapshot = $state<EditorStateSnapshot>(store.getState());

  function sync(): void {
    snapshot = store.getState();
  }

  // Read from reactive snapshot so derived state updates on store mutations.
  const activeSlide = $derived<Slide>(
    snapshot.deck.slides.find((s) => s.id === snapshot.activeSlideId) ?? snapshot.deck.slides[0],
  );

  const selectedContainer = $derived<Container>(
    findContainer(activeSlide.root, snapshot.selectedContainerId) ?? activeSlide.root,
  );

  const selectedContainers = $derived<Container[]>(
    (() => {
      const list: Container[] = [];
      for (const id of snapshot.selectedContainerIds) {
        const found = findContainer(activeSlide.root, id);
        if (found) list.push(found);
      }
      return list.length > 0 ? list : [activeSlide.root];
    })(),
  );

  const selectedPath = $derived<Container[]>(
    (() => {
      const path = findPath(activeSlide.root, snapshot.selectedContainerId);
      return path.length > 0 ? path : [activeSlide.root];
    })(),
  );

  const isRootSelected = $derived<boolean>(
    activeSlide.root.id === snapshot.selectedContainerId &&
      snapshot.selectedContainerIds.length === 1,
  );

  const canSwapSelected = $derived<boolean>(
    snapshot.selectedContainerIds.length === 2 &&
      canSwapContainers(
        activeSlide.root,
        snapshot.selectedContainerIds[0],
        snapshot.selectedContainerIds[1],
      ),
  );

  const selectedSiblingMeta = $derived<{
    parentDirection: 'row' | 'column' | null;
    prevId: string | null;
    nextId: string | null;
  }>(
    (() => {
      const parent = findParent(activeSlide.root, snapshot.selectedContainerId);
      if (!parent) {
        return { parentDirection: null, prevId: null, nextId: null };
      }
      return {
        parentDirection: parent.direction,
        prevId: getAdjacentSiblingId(activeSlide.root, snapshot.selectedContainerId, -1),
        nextId: getAdjacentSiblingId(activeSlide.root, snapshot.selectedContainerId, 1),
      };
    })(),
  );

  return {
    get deck() {
      return snapshot.deck;
    },
    get activeSlideId() {
      return snapshot.activeSlideId;
    },
    get selectedContainerId() {
      return snapshot.selectedContainerId;
    },
    get selectedContainerIds() {
      return snapshot.selectedContainerIds;
    },
    get defaults(): ContainerDefaults {
      return snapshot.defaults;
    },
    get canUndo() {
      return snapshot.canUndo;
    },
    get canRedo() {
      return snapshot.canRedo;
    },
    get activeSlide() {
      return activeSlide;
    },
    get selectedContainer() {
      return selectedContainer;
    },
    get selectedContainers() {
      return selectedContainers;
    },
    get selectedPath() {
      return selectedPath;
    },
    get isRootSelected() {
      return isRootSelected;
    },
    get canSwapSelected() {
      return canSwapSelected;
    },
    get selectedSiblingMeta() {
      return selectedSiblingMeta;
    },

    setDeckTitle(title: string) {
      store.setDeckTitle(title);
      sync();
    },
    loadDeck(deck: Deck) {
      store.loadDeck(deck);
      sync();
    },
    updateDefaults(patch: ContainerStylePatch) {
      store.updateDefaults(patch);
      sync();
    },
    resetDefaultsToFactory() {
      store.resetDefaultsToFactory();
      sync();
    },
    updateDefaultMargin(patch: Partial<BoxSpacing>) {
      store.updateDefaultMargin(patch);
      sync();
    },
    updateDefaultPadding(patch: Partial<BoxSpacing>) {
      store.updateDefaultPadding(patch);
      sync();
    },
    resetSelectedMarginToDefault() {
      store.resetSelectedMarginToDefault();
      sync();
    },
    resetSelectedPaddingToDefault() {
      store.resetSelectedPaddingToDefault();
      sync();
    },
    resetSelectedBorderToDefault() {
      store.resetSelectedBorderToDefault();
      sync();
    },
    resetSelectedBorderRadiusToDefault() {
      store.resetSelectedBorderRadiusToDefault();
      sync();
    },
    resetSelectedFlexGrowToDefault() {
      store.resetSelectedFlexGrowToDefault();
      sync();
    },
    resetSelectedBackgroundToDefault() {
      store.resetSelectedBackgroundToDefault();
      sync();
    },
    resetSelectedTextStyleToDefault() {
      store.resetSelectedTextStyleToDefault();
      sync();
    },
    resetSelectedAllStyleToDefault() {
      store.resetSelectedAllStyleToDefault();
      sync();
    },
    addSlide() {
      const id = store.addSlide();
      sync();
      return id;
    },
    duplicateSlide(slideId: string) {
      const id = store.duplicateSlide(slideId);
      sync();
      return id;
    },
    deleteSlide(slideId: string) {
      const ok = store.deleteSlide(slideId);
      sync();
      return ok;
    },
    reorderSlides(fromIndex: number, toIndex: number) {
      const ok = store.reorderSlides(fromIndex, toIndex);
      sync();
      return ok;
    },
    selectSlide(slideId: string) {
      store.selectSlide(slideId);
      sync();
    },
    selectContainer(containerId: string, additive = false) {
      store.selectContainer(containerId, additive);
      sync();
    },
    selectParent() {
      store.selectParent();
      sync();
    },
    createContainer(direction: Direction, targetId?: string) {
      const id = store.createContainer(direction, targetId);
      sync();
      return id;
    },
    swapContainers(idA: string, idB: string) {
      const ok = store.swapContainers(idA, idB);
      sync();
      return ok;
    },
    swapSelectedContainers() {
      const ok = store.swapSelectedContainers();
      sync();
      return ok;
    },
    moveContainerSibling(targetId: string, offset: -1 | 1) {
      const ok = store.moveContainerSibling(targetId, offset);
      sync();
      return ok;
    },
    deleteSelectedContainer() {
      const ok = store.deleteSelectedContainer();
      sync();
      return ok;
    },
    updateContainerText(containerId: string, text: string) {
      store.updateContainerTextById(containerId, text);
      sync();
    },
    setContainerImage(targetId: string, imageSrc: string, fit?: ImageFit) {
      const ok = store.setContainerImage(targetId, imageSrc, fit);
      sync();
      return ok;
    },
    updateContainerImageFit(targetId: string, fit: ImageFit) {
      const ok = store.updateContainerImageFit(targetId, fit);
      sync();
      return ok;
    },
    clearContainerImage(targetId: string) {
      const ok = store.clearContainerImage(targetId);
      sync();
      return ok;
    },
    pushHistorySnapshot() {
      store.pushHistorySnapshot();
      sync();
    },
    updateSelectedStyle(patch: ContainerStylePatch, recordHistory = true) {
      store.updateSelectedStyle(patch, recordHistory);
      sync();
    },
    updateContainerStyle(containerId: string, patch: ContainerStylePatch, recordHistory = true) {
      store.updateContainerStyleById(containerId, patch, recordHistory);
      sync();
    },
    updateBatchContainerStyles(
      patches: Record<string, ContainerStylePatch>,
      recordHistory = true,
    ) {
      store.updateBatchContainerStyles(patches, recordHistory);
      sync();
    },
    updateSiblingFlexGrow(
      idA: string,
      growA: number,
      idB: string,
      growB: number,
      recordHistory = true,
    ) {
      store.updateSiblingFlexGrow(idA, growA, idB, growB, recordHistory);
      sync();
    },
    updateSelectedTextStyle(patch: Partial<TextStyle>) {
      store.updateSelectedTextStyle(patch);
      sync();
    },
    undo() {
      const ok = store.undo();
      sync();
      return ok;
    },
    redo() {
      const ok = store.redo();
      sync();
      return ok;
    },
  };
}

export type EditorController = ReturnType<typeof createEditorState>;
