<script lang="ts">
  import {
    buildContainerInlineStyle,
    buildSlotInlineStyle,
    buildTextInlineStyle,
    computeResizedFlexGrowPair,
    computeSafeSpacingMax,
    evaluateSpacingDragSession,
    getOppositeBoxSide,
  } from '../core/boxModel';
  import type {
    BoxSide,
    Container,
    ContainerStylePatch,
    Direction,
    FlexDirection,
    SpacingSnapshotEntry,
  } from '../core/types';
  import {
    extractImageFileFromDataTransfer,
    hasImageDragPayload,
    readImageFileAsDataUrl,
  } from '../platform/io';
  import ContainerNode from './ContainerNode.svelte';

  interface SiblingResizeInfo {
    parentDirection: FlexDirection;
    nextSiblingId: string;
    nextSiblingGrow: number;
    totalSiblingsFlex: number;
    parentPaddingX: number;
    parentPaddingY: number;
  }

  interface Props {
    container: Container;
    selectedIds?: string[];
    primarySelectedId?: string | null;
    readOnly?: boolean;
    isRoot?: boolean;
    canvasScale?: number;
    siblingResize?: SiblingResizeInfo | null;
    getSpacingSnapshots?: (mode: 'margin' | 'padding', containerId: string) => SpacingSnapshotEntry[];
    onSelect?: (id: string, additive: boolean) => void;
    onCreate?: (targetId: string, direction: Direction) => void;
    onTextChange?: (id: string, text: string) => void;
    onImageDrop?: (id: string, dataUrl: string) => void;
    onBeginDrag?: () => void;
    onResizeSiblings?: (idA: string, growA: number, idB: string, growB: number) => void;
    onBatchStyleChange?: (patches: Record<string, ContainerStylePatch>) => void;
  }

  let {
    container,
    selectedIds = [],
    primarySelectedId = null,
    readOnly = false,
    isRoot = false,
    canvasScale = 1,
    siblingResize = null,
    getSpacingSnapshots,
    onSelect,
    onCreate,
    onTextChange,
    onImageDrop,
    onBeginDrag,
    onResizeSiblings,
    onBatchStyleChange,
  }: Props = $props();

  let slotEl: HTMLDivElement | undefined = $state();
  let suppressNextFocus = false;
  let isDragOver = $state(false);
  let dragEnterDepth = 0;

  // Active sibling flexGrow drag state (overlay on trailing edge of this slot)
  interface SiblingDragState {
    idA: string;
    idB: string;
    axis: FlexDirection;
    startClientPos: number;
    startGrowA: number;
    startGrowB: number;
    parentContentSpan: number;
    totalFlex: number;
    historyCommitted: boolean;
    label: string;
  }
  let siblingDrag = $state<SiblingDragState | null>(null);

  // Active margin/padding edge drag state (supports multi-select + live Shift mirror)
  interface SpacingDragState {
    mode: 'margin' | 'padding';
    side: BoxSide;
    startClientX: number;
    startClientY: number;
    lastClientX: number;
    lastClientY: number;
    canvasScale: number;
    slotSpanPx: number | null;
    shiftKey: boolean;
    historyCommitted: boolean;
    snapshots: SpacingSnapshotEntry[];
    label: string;
  }
  let spacingDrag = $state<SpacingDragState | null>(null);

  const isSelected = $derived(!readOnly && selectedIds.includes(container.id));
  const isPrimarySelected = $derived(!readOnly && primarySelectedId === container.id);
  const isLeaf = $derived(container.children.length === 0);
  const slotStyle = $derived(
    isRoot
      ? 'display: flex; flex-direction: row; width: 100%; height: 100%; min-width: 0; min-height: 0;'
      : buildSlotInlineStyle(container),
  );
  const containerStyle = $derived(buildContainerInlineStyle(container, { managedBySlot: true }));
  const textStyle = $derived(buildTextInlineStyle(container.style.text));
  const safeScale = $derived(canvasScale > 0 ? canvasScale : 1);
  const innerImageRadius = $derived(
    Math.max(
      0,
      container.style.borderRadius -
        (container.style.borderStyle === 'none' ? 0 : container.style.borderWidth),
    ),
  );

  const totalChildrenFlex = $derived(
    container.children.reduce((sum, c) => sum + (c.style.flexGrow > 0 ? c.style.flexGrow : 1), 0),
  );

  const BOX_SIDES: BoxSide[] = ['top', 'right', 'bottom', 'left'];

  function blurActiveEditable(): void {
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
    ) {
      document.activeElement.blur();
    }
  }

  function handleContainerMouseDown(event: MouseEvent): void {
    if (readOnly) return;
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      event.stopPropagation();
      blurActiveEditable();
    }
  }

  function handleContainerClick(event: MouseEvent): void {
    if (readOnly) return;
    event.stopPropagation();
    const additive = event.ctrlKey || event.metaKey;
    if (additive) {
      blurActiveEditable();
    }
    onSelect?.(container.id, additive);
  }

  function handleSplitClick(event: MouseEvent, direction: Direction): void {
    event.stopPropagation();
    onCreate?.(container.id, direction);
  }

  function handleTextMouseDown(event: MouseEvent): void {
    if (readOnly) return;
    if (event.ctrlKey || event.metaKey) {
      // Prevent textarea focus from firing before click and resetting multi-selection
      event.preventDefault();
      event.stopPropagation();
      suppressNextFocus = true;
      blurActiveEditable();
      queueMicrotask(() => {
        suppressNextFocus = false;
      });
    }
  }

  function handleTextInput(event: Event): void {
    const target = event.currentTarget as HTMLTextAreaElement;
    onTextChange?.(container.id, target.value);
  }

  function handleTextFocus(): void {
    if (readOnly || suppressNextFocus) return;
    if (!selectedIds.includes(container.id)) {
      onSelect?.(container.id, false);
    }
  }

  function handleImageDragEnter(event: DragEvent): void {
    if (readOnly || !isLeaf || !hasImageDragPayload(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    dragEnterDepth += 1;
    isDragOver = true;
  }

  function handleImageDragOver(event: DragEvent): void {
    if (readOnly || !isLeaf || !hasImageDragPayload(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
    isDragOver = true;
  }

  function handleImageDragLeave(event: DragEvent): void {
    if (readOnly || !isLeaf || !isDragOver) return;
    event.stopPropagation();
    dragEnterDepth = Math.max(0, dragEnterDepth - 1);
    if (dragEnterDepth === 0) {
      isDragOver = false;
    }
  }

  async function handleImageDrop(event: DragEvent): Promise<void> {
    if (readOnly || !isLeaf) return;
    const file = extractImageFileFromDataTransfer(event.dataTransfer);
    dragEnterDepth = 0;
    isDragOver = false;
    if (!file) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      onImageDrop?.(container.id, dataUrl);
    } catch {
      // Ignore unreadable drop payload
    }
  }

  function startSiblingResize(event: PointerEvent): void {
    if (readOnly || !siblingResize || !slotEl) return;
    const parentEl = slotEl.parentElement;
    if (!parentEl) return;

    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);

    const isRow = siblingResize.parentDirection === 'row';
    const parentContentSpan = isRow
      ? Math.max(1, parentEl.clientWidth - siblingResize.parentPaddingX)
      : Math.max(1, parentEl.clientHeight - siblingResize.parentPaddingY);

    siblingDrag = {
      idA: container.id,
      idB: siblingResize.nextSiblingId,
      axis: siblingResize.parentDirection,
      startClientPos: isRow ? event.clientX : event.clientY,
      startGrowA: container.style.flexGrow,
      startGrowB: siblingResize.nextSiblingGrow,
      parentContentSpan,
      totalFlex: siblingResize.totalSiblingsFlex,
      historyCommitted: false,
      label: `${container.style.flexGrow} : ${siblingResize.nextSiblingGrow}`,
    };
  }

  function moveSiblingResize(event: PointerEvent): void {
    if (!siblingDrag) return;
    event.preventDefault();
    event.stopPropagation();

    const isRow = siblingDrag.axis === 'row';
    const currentPos = isRow ? event.clientX : event.clientY;
    const deltaLogicalPx = (currentPos - siblingDrag.startClientPos) / safeScale;

    const [nextA, nextB] = computeResizedFlexGrowPair(
      siblingDrag.startGrowA,
      siblingDrag.startGrowB,
      deltaLogicalPx,
      siblingDrag.parentContentSpan,
      siblingDrag.totalFlex,
    );

    const changed = nextA !== siblingDrag.startGrowA || nextB !== siblingDrag.startGrowB;
    let historyCommitted = siblingDrag.historyCommitted;
    if (!historyCommitted && changed) {
      onBeginDrag?.();
      historyCommitted = true;
    }

    siblingDrag = { ...siblingDrag, historyCommitted, label: `${nextA} : ${nextB}` };
    if (historyCommitted) {
      onResizeSiblings?.(siblingDrag.idA, nextA, siblingDrag.idB, nextB);
    }
  }

  function endSiblingResize(event: PointerEvent): void {
    if (!siblingDrag) return;
    event.stopPropagation();
    siblingDrag = null;
  }

  function applySpacingDragUpdate(state: SpacingDragState): void {
    let maxValue: number | undefined = undefined;
    if (state.snapshots.length === 1 && state.slotSpanPx !== null) {
      const snap = state.snapshots[0].spacing;
      const opposite = getOppositeBoxSide(state.side);
      const isHorizontal = state.side === 'left' || state.side === 'right';
      const effectiveBorder =
        container.style.borderStyle === 'none' ? 0 : container.style.borderWidth;
      const paddingAxis = isHorizontal
        ? container.style.padding.left + container.style.padding.right
        : container.style.padding.top + container.style.padding.bottom;
      const minInnerPx = state.mode === 'margin' ? paddingAxis + effectiveBorder * 2 + 24 : 24;
      maxValue = computeSafeSpacingMax({
        slotSpanPx: state.slotSpanPx,
        initialSidePx: snap[state.side],
        oppositeSidePx: snap[opposite],
        mirror: state.shiftKey,
        minInnerPx,
      });
    }

    const { spacingById } = evaluateSpacingDragSession(
      state,
      state.lastClientX,
      state.lastClientY,
      state.shiftKey,
      maxValue,
    );

    let anyChanged = false;
    const patches: Record<string, ContainerStylePatch> = {};
    for (const entry of state.snapshots) {
      const nextSpacing = spacingById[entry.id];
      if (!nextSpacing) continue;
      if (
        nextSpacing.top !== entry.spacing.top ||
        nextSpacing.right !== entry.spacing.right ||
        nextSpacing.bottom !== entry.spacing.bottom ||
        nextSpacing.left !== entry.spacing.left
      ) {
        anyChanged = true;
      }
      patches[entry.id] = { [state.mode]: nextSpacing };
    }

    let historyCommitted = state.historyCommitted;
    if (!historyCommitted && anyChanged) {
      onBeginDrag?.();
      historyCommitted = true;
    }

    const ownNext = spacingById[container.id];
    const sideText = state.shiftKey
      ? `${state.side}⇔${getOppositeBoxSide(state.side)}`
      : state.side;
    const countSuffix = state.snapshots.length > 1 ? ` (×${state.snapshots.length})` : '';
    const prefix = state.mode === 'margin' ? 'M' : 'P';
    const valText = ownNext ? `${ownNext[state.side]}px` : '';

    spacingDrag = {
      ...state,
      historyCommitted,
      label: `${prefix} ${sideText}${countSuffix}: ${valText}`,
    };
    if (historyCommitted) {
      onBatchStyleChange?.(patches);
    }
  }

  function startSpacingDrag(
    event: PointerEvent,
    mode: 'margin' | 'padding',
    side: BoxSide,
  ): void {
    if (readOnly) return;
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);

    const snapshots = getSpacingSnapshots
      ? getSpacingSnapshots(mode, container.id)
      : [{ id: container.id, spacing: { ...container.style[mode] } }];

    const isHorizontal = side === 'left' || side === 'right';
    let slotSpanPx: number | null = null;
    if (slotEl) {
      const rawSpan = isHorizontal ? slotEl.clientWidth : slotEl.clientHeight;
      if (mode === 'margin') {
        slotSpanPx = rawSpan;
      } else {
        const effectiveBorder =
          container.style.borderStyle === 'none' ? 0 : container.style.borderWidth;
        const marginAxis = isHorizontal
          ? container.style.margin.left + container.style.margin.right
          : container.style.margin.top + container.style.margin.bottom;
        slotSpanPx = Math.max(0, rawSpan - marginAxis - effectiveBorder * 2);
      }
    }

    const initial: SpacingDragState = {
      mode,
      side,
      startClientX: event.clientX,
      startClientY: event.clientY,
      lastClientX: event.clientX,
      lastClientY: event.clientY,
      canvasScale: safeScale,
      slotSpanPx,
      shiftKey: event.shiftKey,
      historyCommitted: false,
      snapshots,
      label: `${mode === 'margin' ? 'M' : 'P'} ${side}: ${container.style[mode][side]}px`,
    };
    spacingDrag = initial;
  }

  function moveSpacingDrag(event: PointerEvent): void {
    if (!spacingDrag) return;
    event.preventDefault();
    event.stopPropagation();

    applySpacingDragUpdate({
      ...spacingDrag,
      lastClientX: event.clientX,
      lastClientY: event.clientY,
      shiftKey: event.shiftKey,
    });
  }

  function endSpacingDrag(event: PointerEvent): void {
    if (!spacingDrag) return;
    event.stopPropagation();
    spacingDrag = null;
  }

  function handleWindowShiftToggle(event: KeyboardEvent): void {
    if (!spacingDrag || event.key !== 'Shift') return;
    if (spacingDrag.shiftKey === event.shiftKey) return;
    applySpacingDragUpdate({
      ...spacingDrag,
      shiftKey: event.shiftKey,
    });
  }

  // Trailing boundary overlay sits exactly on the outer flex slot seam with zero flex footprint
  const resizerOverlayStyle = $derived(
    siblingResize
      ? siblingResize.parentDirection === 'row'
        ? 'right: -7px; top: 0; bottom: 0; width: 14px;'
        : 'bottom: -7px; left: 0; right: 0; height: 14px;'
      : '',
  );
</script>

<svelte:window onkeydown={handleWindowShiftToggle} onkeyup={handleWindowShiftToggle} />

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={slotEl}
  class="amido-slot"
  class:is-root-slot={isRoot}
  style={slotStyle}
>
  <div
    class="amido-container"
    class:is-root={isRoot}
    class:is-selected={isSelected}
    class:is-primary-selected={isPrimarySelected}
    class:is-editable={!readOnly}
    class:is-empty-leaf={!readOnly && isLeaf && container.text.length === 0 && !container.imageSrc}
    class:is-image-drag-over={!readOnly && isDragOver}
    data-container-id={container.id}
    style={containerStyle}
    onmousedown={handleContainerMouseDown}
    onclick={handleContainerClick}
    ondragenter={handleImageDragEnter}
    ondragover={handleImageDragOver}
    ondragleave={handleImageDragLeave}
    ondrop={handleImageDrop}
  >
    {#if isLeaf}
      {#if container.imageSrc}
        <div
          class="amido-image-frame"
          style={`border-radius: ${innerImageRadius}px;`}
        >
          <img
            class="amido-image"
            src={container.imageSrc}
            alt=""
            draggable="false"
            style={`object-fit: ${container.imageFit};`}
          />
        </div>
      {:else if readOnly}
        {#if container.text.length > 0}
          <div class="amido-text-static" style={textStyle}>{container.text}</div>
        {/if}
      {:else}
        <textarea
          class="amido-text-editor"
          style={textStyle}
          value={container.text}
          placeholder={isRoot ? 'クリックしてテキスト入力、画像貼付/D&D、または上下左右の + で分割' : 'テキスト入力 / 画像を貼付・ドロップ...'}
          aria-label="コンテナテキスト"
          onmousedown={handleTextMouseDown}
          oninput={handleTextInput}
          onfocus={handleTextFocus}
          onclick={(e) => {
            if (readOnly) return;
            e.stopPropagation();
            const additive = e.ctrlKey || e.metaKey;
            if (additive) {
              blurActiveEditable();
            }
            onSelect?.(container.id, additive);
          }}
        ></textarea>
      {/if}
    {:else}
      {#if container.text.length > 0}
        <div class="amido-branch-text" style={textStyle}>{container.text}</div>
      {/if}
      {#each container.children as child, idx (child.id)}
        {@const nextSibling = idx < container.children.length - 1 ? container.children[idx + 1] : null}
        <ContainerNode
          container={child}
          {selectedIds}
          {primarySelectedId}
          {readOnly}
          isRoot={false}
          {canvasScale}
          siblingResize={
            !readOnly && nextSibling
              ? {
                  parentDirection: container.direction,
                  nextSiblingId: nextSibling.id,
                  nextSiblingGrow: nextSibling.style.flexGrow,
                  totalSiblingsFlex: totalChildrenFlex,
                  parentPaddingX: container.style.padding.left + container.style.padding.right,
                  parentPaddingY: container.style.padding.top + container.style.padding.bottom,
                }
              : null
          }
          {getSpacingSnapshots}
          {onSelect}
          {onCreate}
          {onTextChange}
          {onImageDrop}
          {onBeginDrag}
          {onResizeSiblings}
          {onBatchStyleChange}
        />
      {/each}
    {/if}

    {#if !readOnly && isDragOver}
      <div class="drop-image-overlay" aria-hidden="true">
        <span>ドロップして画像を配置</span>
      </div>
    {/if}

    {#if isSelected}
      <div
        class="selection-ring"
        class:is-secondary-selection={!isPrimarySelected}
        aria-hidden="true"
      ></div>

      {#if isPrimarySelected}
        <!-- 4-Direction Split Buttons -->
        <button
          type="button"
          class="split-btn split-top"
          title="上方向へコンテナ生成 (Alt+↑)"
          aria-label="上方向へコンテナ生成"
          onclick={(e) => handleSplitClick(e, 'top')}
        >
          +
        </button>
        <button
          type="button"
          class="split-btn split-bottom"
          title="下方向へコンテナ生成 (Alt+↓)"
          aria-label="下方向へコンテナ生成"
          onclick={(e) => handleSplitClick(e, 'bottom')}
        >
          +
        </button>
        <button
          type="button"
          class="split-btn split-left"
          title="左方向へコンテナ生成 (Alt+←)"
          aria-label="左方向へコンテナ生成"
          onclick={(e) => handleSplitClick(e, 'left')}
        >
          +
        </button>
        <button
          type="button"
          class="split-btn split-right"
          title="右方向へコンテナ生成 (Alt+→)"
          aria-label="右方向へコンテナ生成"
          onclick={(e) => handleSplitClick(e, 'right')}
        >
          +
        </button>

        <!-- Edge Drag Handles (Margin outer / Padding inner) -->
        {#each BOX_SIDES as side (side)}
          <button
            type="button"
            class={`spacing-handle margin-handle side-${side}`}
            class:is-active={spacingDrag?.mode === 'margin' && spacingDrag?.side === side}
            title={`ドラッグして Margin (${side}) を調整 / Shift で反対側と対称調整`}
            aria-label={`Margin ${side} ドラッグハンドル`}
            onpointerdown={(e) => startSpacingDrag(e, 'margin', side)}
            onpointermove={moveSpacingDrag}
            onpointerup={endSpacingDrag}
            onpointercancel={endSpacingDrag}
            onlostpointercapture={endSpacingDrag}
            onclick={(e) => e.stopPropagation()}
          ></button>
          <button
            type="button"
            class={`spacing-handle padding-handle side-${side}`}
            class:is-active={spacingDrag?.mode === 'padding' && spacingDrag?.side === side}
            title={`ドラッグして Padding (${side}) を調整 / Shift で反対側と対称調整`}
            aria-label={`Padding ${side} ドラッグハンドル`}
            onpointerdown={(e) => startSpacingDrag(e, 'padding', side)}
            onpointermove={moveSpacingDrag}
            onpointerup={endSpacingDrag}
            onpointercancel={endSpacingDrag}
            onlostpointercapture={endSpacingDrag}
            onclick={(e) => e.stopPropagation()}
          ></button>
        {/each}

        {#if spacingDrag}
          <span class="drag-hud spacing-hud">{spacingDrag.label}</span>
        {/if}
      {/if}
    {/if}
  </div>

  <!-- Sibling boundary resize overlay on slot seam -->
  {#if !readOnly && siblingResize}
    <button
      type="button"
      class="sibling-resizer-overlay"
      class:is-row={siblingResize.parentDirection === 'row'}
      class:is-column={siblingResize.parentDirection === 'column'}
      class:is-dragging={siblingDrag !== null}
      style={resizerOverlayStyle}
      aria-label="兄弟コンテナの比率をドラッグ調整"
      title="ドラッグして flexGrow 比率を調整"
      onpointerdown={startSiblingResize}
      onpointermove={moveSiblingResize}
      onpointerup={endSiblingResize}
      onpointercancel={endSiblingResize}
      onlostpointercapture={endSiblingResize}
      onclick={(e) => e.stopPropagation()}
    >
      <span class="resizer-grip"></span>
    </button>
    {#if siblingDrag}
      <span class="drag-hud resizer-hud">{siblingDrag.label}</span>
    {/if}
  {/if}
</div>

<style>
  .amido-slot {
    position: relative;
    box-sizing: border-box;
    overflow: visible;
  }

  .amido-container {
    position: relative;
    box-sizing: border-box;
    overflow: visible;
  }

  .amido-container.is-editable {
    cursor: pointer;
    transition: outline-color 0.12s ease;
  }

  .amido-container.is-editable:hover:not(.is-selected) {
    outline: 1px dashed rgba(24, 24, 27, 0.45);
    outline-offset: -1px;
  }

  .amido-container.is-empty-leaf:not(.is-root) {
    box-shadow: inset 0 0 0 1px rgba(113, 113, 122, 0.35);
  }

  .selection-ring {
    position: absolute;
    inset: -2px;
    border: 2px solid #18181b;
    border-radius: inherit;
    pointer-events: none;
    z-index: 20;
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.9);
  }

  .selection-ring.is-secondary-selection {
    border-color: #52525b;
    border-style: dashed;
    background: rgba(24, 24, 27, 0.05);
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.9), 0 0 0 2px rgba(82, 82, 91, 0.25);
  }

  .amido-text-editor {
    width: 100%;
    height: 100%;
    flex: 1 1 auto;
    resize: none;
    border: none;
    outline: none;
    background: transparent;
    padding: 0;
    margin: 0;
    line-height: 1.35;
    overflow: hidden;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .amido-text-editor::placeholder {
    color: rgba(100, 116, 139, 0.45);
    font-weight: 400;
    font-style: normal;
    font-size: 16px;
  }

  .amido-text-static {
    width: 100%;
    height: 100%;
    flex: 1 1 auto;
    line-height: 1.35;
    white-space: pre-wrap;
    word-break: break-word;
    overflow: hidden;
  }

  .amido-branch-text {
    flex: 0 0 auto;
    line-height: 1.35;
    white-space: pre-wrap;
    word-break: break-word;
    margin-bottom: 6px;
  }

  .amido-image-frame {
    width: 100%;
    height: 100%;
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    user-select: none;
  }

  .amido-image {
    width: 100%;
    height: 100%;
    display: block;
    pointer-events: none;
    user-select: none;
  }

  .drop-image-overlay {
    position: absolute;
    inset: 0;
    z-index: 25;
    pointer-events: none;
    background: rgba(24, 24, 27, 0.12);
    border: 2px dashed #18181b;
    border-radius: inherit;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .drop-image-overlay span {
    background: #18181b;
    color: #fafafa;
    border: 1px solid #3f3f46;
    border-radius: 9999px;
    padding: 5px 14px;
    font-size: 12px;
    font-weight: 600;
  }

  .sibling-resizer-overlay {
    position: absolute;
    z-index: 26;
    display: flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: none;
    padding: 0;
    user-select: none;
    touch-action: none;
  }

  .sibling-resizer-overlay.is-row {
    cursor: col-resize;
  }

  .sibling-resizer-overlay.is-column {
    cursor: row-resize;
  }

  .resizer-grip {
    display: block;
    border-radius: 9999px;
    background: rgba(24, 24, 27, 0.28);
    transition: background-color 0.12s ease;
  }

  .sibling-resizer-overlay.is-row .resizer-grip {
    width: 4px;
    height: 36px;
  }

  .sibling-resizer-overlay.is-column .resizer-grip {
    height: 4px;
    width: 36px;
  }

  .sibling-resizer-overlay:hover .resizer-grip,
  .sibling-resizer-overlay.is-dragging .resizer-grip {
    background: #18181b;
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.92);
  }

  .split-btn {
    position: absolute;
    z-index: 32;
    width: 24px;
    height: 24px;
    border-radius: 9999px;
    border: 2px solid #ffffff;
    background: #18181b;
    color: #ffffff;
    font-size: 16px;
    font-weight: 600;
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: 0 2px 6px rgba(24, 24, 27, 0.28);
    transition: transform 0.12s ease, background-color 0.12s ease;
    padding: 0;
  }

  .split-btn:hover {
    background: #3f3f46;
  }

  .split-top {
    top: -12px;
    left: 50%;
    transform: translateX(-50%);
  }
  .split-top:hover {
    transform: translateX(-50%) scale(1.1);
  }

  .split-bottom {
    bottom: -12px;
    left: 50%;
    transform: translateX(-50%);
  }
  .split-bottom:hover {
    transform: translateX(-50%) scale(1.1);
  }

  .split-left {
    left: -12px;
    top: 50%;
    transform: translateY(-50%);
  }
  .split-left:hover {
    transform: translateY(-50%) scale(1.1);
  }

  .split-right {
    right: -12px;
    top: 50%;
    transform: translateY(-50%);
  }
  .split-right:hover {
    transform: translateY(-50%) scale(1.1);
  }

  .spacing-handle {
    position: absolute;
    z-index: 30;
    padding: 0;
    border-radius: 9999px;
    border: 1.5px solid #ffffff;
    box-shadow: 0 1px 4px rgba(24, 24, 27, 0.35);
    user-select: none;
    touch-action: none;
    transition: transform 0.1s ease, opacity 0.1s ease;
    opacity: 0.9;
  }

  .spacing-handle:hover,
  .spacing-handle.is-active {
    opacity: 1;
    z-index: 35;
  }

  .margin-handle {
    background: #27272a;
  }

  .padding-handle {
    background: #71717a;
  }

  .margin-handle.side-top {
    top: -8px;
    left: 26%;
    width: 24px;
    height: 8px;
    transform: translateX(-50%);
    cursor: ns-resize;
  }
  .padding-handle.side-top {
    top: 3px;
    left: 74%;
    width: 24px;
    height: 8px;
    transform: translateX(-50%);
    cursor: ns-resize;
  }

  .margin-handle.side-bottom {
    bottom: -8px;
    left: 26%;
    width: 24px;
    height: 8px;
    transform: translateX(-50%);
    cursor: ns-resize;
  }
  .padding-handle.side-bottom {
    bottom: 3px;
    left: 74%;
    width: 24px;
    height: 8px;
    transform: translateX(-50%);
    cursor: ns-resize;
  }

  .margin-handle.side-left {
    left: -8px;
    top: 26%;
    width: 8px;
    height: 24px;
    transform: translateY(-50%);
    cursor: ew-resize;
  }
  .padding-handle.side-left {
    left: 3px;
    top: 74%;
    width: 8px;
    height: 24px;
    transform: translateY(-50%);
    cursor: ew-resize;
  }

  .margin-handle.side-right {
    right: -8px;
    top: 26%;
    width: 8px;
    height: 24px;
    transform: translateY(-50%);
    cursor: ew-resize;
  }
  .padding-handle.side-right {
    right: 3px;
    top: 74%;
    width: 8px;
    height: 24px;
    transform: translateY(-50%);
    cursor: ew-resize;
  }

  .drag-hud {
    position: absolute;
    z-index: 40;
    pointer-events: none;
    background: #18181b;
    color: #fafafa;
    border: 1px solid #3f3f46;
    border-radius: 5px;
    padding: 3px 8px;
    font-size: 12px;
    font-weight: 600;
    font-family: monospace;
    white-space: nowrap;
    box-shadow: 0 4px 12px rgba(24, 24, 27, 0.28);
  }

  .resizer-hud {
    top: 50%;
    right: -28px;
    transform: translateY(-50%);
  }

  .spacing-hud {
    top: 8px;
    right: 8px;
  }
</style>
