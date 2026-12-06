<script lang="ts">
  import { SLIDE_HEIGHT_PX, SLIDE_WIDTH_PX } from '../core/constants';
  import type { EditorController } from '../state/editor.svelte';
  import ContainerNode from './ContainerNode.svelte';

  interface Props {
    editor: EditorController;
  }

  let { editor }: Props = $props();

  const THUMB_WIDTH = 176;
  const THUMB_SCALE = THUMB_WIDTH / SLIDE_WIDTH_PX;
  const THUMB_HEIGHT = Math.round(SLIDE_HEIGHT_PX * THUMB_SCALE);

  let listContainerEl: HTMLDivElement | undefined = $state();

  // Pointer-event based drag reordering (avoids OS/WebView2 forbidden cursor completely)
  interface PointerReorderState {
    pointerId: number;
    fromIndex: number;
    slideId: string;
    startY: number;
    isDragging: boolean;
    dropIndex: number;
  }
  let dragState = $state<PointerReorderState | null>(null);

  function computeDropIndex(clientY: number): number {
    if (!listContainerEl) return 0;
    const cards = Array.from(listContainerEl.querySelectorAll<HTMLElement>('[data-slide-index]'));
    if (cards.length === 0) return 0;

    for (let i = 0; i < cards.length; i++) {
      const rect = cards[i].getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (clientY < midY) {
        return i;
      }
    }
    return cards.length - 1;
  }

  function handleCardPointerDown(event: PointerEvent, index: number, slideId: string): void {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('.card-actions')) return;

    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    dragState = {
      pointerId: event.pointerId,
      fromIndex: index,
      slideId,
      startY: event.clientY,
      isDragging: false,
      dropIndex: index,
    };
  }

  function handleCardPointerMove(event: PointerEvent): void {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    const moved = Math.abs(event.clientY - dragState.startY);
    if (!dragState.isDragging && moved < 5) return;

    const nextDropIndex = computeDropIndex(event.clientY);
    dragState = {
      ...dragState,
      isDragging: true,
      dropIndex: nextDropIndex,
    };
  }

  function handleCardPointerUp(event: PointerEvent): void {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    const finished = dragState;
    dragState = null;

    if (finished.isDragging) {
      if (finished.dropIndex !== finished.fromIndex) {
        editor.reorderSlides(finished.fromIndex, finished.dropIndex);
      }
    } else {
      editor.selectSlide(finished.slideId);
    }
  }

  function handleCardPointerCancel(): void {
    dragState = null;
  }
</script>

<aside
  class="slide-list-pane"
  class:is-reordering={dragState?.isDragging === true}
  aria-label="スライド一覧"
>
  <div class="pane-header">
    <h2>スライド ({editor.deck.slides.length})</h2>
    <button type="button" class="add-slide-btn" onclick={() => editor.addSlide()}>
      + 追加
    </button>
  </div>

  <div class="slide-items" bind:this={listContainerEl} role="list">
    {#each editor.deck.slides as slide, idx (slide.id)}
      {@const active = slide.id === editor.activeSlideId}
      {@const isDragging = dragState?.isDragging === true && dragState.fromIndex === idx}
      {@const isDropBefore =
        dragState?.isDragging === true &&
        dragState.dropIndex === idx &&
        dragState.fromIndex > idx}
      {@const isDropAfter =
        dragState?.isDragging === true &&
        dragState.dropIndex === idx &&
        dragState.fromIndex < idx}

      <div
        class="slide-card"
        class:is-active={active}
        class:is-dragging={isDragging}
        class:drop-before={isDropBefore}
        class:drop-after={isDropAfter}
        data-slide-index={idx}
        role="listitem"
        onpointerdown={(e) => handleCardPointerDown(e, idx, slide.id)}
        onpointermove={handleCardPointerMove}
        onpointerup={handleCardPointerUp}
        onpointercancel={handleCardPointerCancel}
      >
        <div class="slide-select-area">
          <div class="thumb-meta">
            <span class="slide-num">{idx + 1}</span>
            <span class="slide-name">{slide.name}</span>
          </div>
          <div
            class="thumb-frame"
            style={`width: ${THUMB_WIDTH}px; height: ${THUMB_HEIGHT}px;`}
          >
            <div
              class="thumb-surface"
              style={`width: ${SLIDE_WIDTH_PX}px; height: ${SLIDE_HEIGHT_PX}px; transform: scale(${THUMB_SCALE});`}
            >
              <ContainerNode container={slide.root} readOnly={true} isRoot={true} />
            </div>
          </div>
        </div>

        <div class="card-actions">
          <button
            type="button"
            class="card-btn"
            title="スライドを複製"
            onclick={() => editor.duplicateSlide(slide.id)}
          >
            複製
          </button>
          <button
            type="button"
            class="card-btn danger"
            title="スライドを削除"
            disabled={editor.deck.slides.length <= 1}
            onclick={() => editor.deleteSlide(slide.id)}
          >
            削除
          </button>
        </div>
      </div>
    {/each}
  </div>
</aside>

<style>
  .slide-list-pane {
    width: 224px;
    flex-shrink: 0;
    background: #f4f4f5;
    border-right: 1px solid #d4d4d8;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    user-select: none;
  }

  .slide-list-pane.is-reordering,
  .slide-list-pane.is-reordering * {
    cursor: grabbing !important;
  }

  .pane-header {
    height: 42px;
    padding: 0 12px;
    border-bottom: 1px solid #e4e4e7;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .pane-header h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    color: #27272a;
  }

  .add-slide-btn {
    background: #18181b;
    color: #fafafa;
    border: 1px solid #18181b;
    border-radius: 5px;
    padding: 3px 9px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }

  .add-slide-btn:hover {
    background: #27272a;
  }

  .slide-items {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .slide-card {
    position: relative;
    background: #ffffff;
    border: 1.5px solid #d4d4d8;
    border-radius: 7px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    cursor: grab;
    touch-action: none;
    transition: opacity 0.12s ease, border-color 0.12s ease;
  }

  .slide-card:active {
    cursor: grabbing;
  }

  .slide-card.is-active {
    border-color: #18181b;
    box-shadow: 0 0 0 1px #18181b;
  }

  .slide-card.is-dragging {
    opacity: 0.45;
  }

  .slide-card.drop-before::before {
    content: '';
    position: absolute;
    top: -7px;
    left: 2px;
    right: 2px;
    height: 3px;
    border-radius: 9999px;
    background: #18181b;
  }

  .slide-card.drop-after::after {
    content: '';
    position: absolute;
    bottom: -7px;
    left: 2px;
    right: 2px;
    height: 3px;
    border-radius: 9999px;
    background: #18181b;
  }

  .slide-select-area {
    display: flex;
    flex-direction: column;
    gap: 6px;
    pointer-events: none;
  }

  .thumb-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: #3f3f46;
  }

  .slide-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 19px;
    height: 19px;
    border-radius: 4px;
    background: #e4e4e7;
    color: #18181b;
    font-weight: 600;
    font-size: 11px;
  }

  .slide-card.is-active .slide-num {
    background: #18181b;
    color: #fafafa;
  }

  .slide-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .thumb-frame {
    overflow: hidden;
    border-radius: 3px;
    background: #ffffff;
    pointer-events: none;
    border: 1px solid #d4d4d8;
  }

  .thumb-surface {
    display: flex;
    flex-direction: row;
    transform-origin: top left;
  }

  .card-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }

  .card-btn {
    background: #fafafa;
    border: 1px solid #d4d4d8;
    color: #3f3f46;
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 4px;
    cursor: pointer;
  }

  .card-btn:hover:not(:disabled) {
    background: #e4e4e7;
    color: #18181b;
  }

  .card-btn.danger:hover:not(:disabled) {
    background: #fee2e2;
    border-color: #fca5a5;
    color: #991b1b;
  }

  .card-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
</style>
