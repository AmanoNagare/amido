<script lang="ts">
  import { onMount } from 'svelte';
  import { SLIDE_HEIGHT_PX, SLIDE_WIDTH_PX } from '../core/constants';
  import type { SpacingSnapshotEntry } from '../core/types';
  import type { EditorController } from '../state/editor.svelte';
  import ContainerNode from './ContainerNode.svelte';
  import FloatingToolbar from './FloatingToolbar.svelte';

  interface Props {
    editor: EditorController;
    onImagePlaced?: () => void;
  }

  let { editor, onImagePlaced }: Props = $props();

  let viewportEl: HTMLDivElement | undefined = $state();
  let scale = $state(0.65);

  function updateScale(): void {
    if (!viewportEl) return;
    const rect = viewportEl.getBoundingClientRect();
    const padX = 64;
    const padY = 64;
    const availW = Math.max(200, rect.width - padX);
    const availH = Math.max(120, rect.height - padY);
    const next = Math.min(availW / SLIDE_WIDTH_PX, availH / SLIDE_HEIGHT_PX, 1.25);
    scale = Math.max(0.2, next);
  }

  onMount(() => {
    updateScale();
    if (!viewportEl) return;
    const ro = new ResizeObserver(() => updateScale());
    ro.observe(viewportEl);
    return () => ro.disconnect();
  });

  function nodeLabel(index: number, isBranch: boolean, direction: 'row' | 'column'): string {
    if (index === 0) return 'Root';
    return isBranch ? `Box ${index} (${direction === 'row' ? '横' : '縦'})` : `Leaf ${index}`;
  }

  function getSpacingSnapshots(
    mode: 'margin' | 'padding',
    fallbackId: string,
  ): SpacingSnapshotEntry[] {
    const selected = editor.selectedContainers;
    if (selected.some((c) => c.id === fallbackId)) {
      return selected.map((c) => ({ id: c.id, spacing: { ...c.style[mode] } }));
    }
    return [
      {
        id: editor.selectedContainer.id,
        spacing: { ...editor.selectedContainer.style[mode] },
      },
    ];
  }
</script>

<section class="canvas-pane" aria-label="メインキャンバス">
  <div class="canvas-subbar">
    <nav class="breadcrumbs" aria-label="コンテナ階層">
      {#each editor.selectedPath as node, idx (node.id)}
        {#if idx > 0}
          <span class="crumb-sep">/</span>
        {/if}
        <button
          type="button"
          class="crumb-btn"
          class:is-current={node.id === editor.selectedContainerId}
          onclick={() => editor.selectContainer(node.id)}
        >
          {nodeLabel(idx, node.children.length > 0, node.direction)}
        </button>
      {/each}
    </nav>

    <div class="subbar-actions">
      <span class="shortcut-hint">Ctrl+クリック: 複数選択 / Shift+ドラッグ: 対称余白 / Alt+矢印: 生成 / Alt+S: 入替</span>
      {#if editor.canSwapSelected}
        <button
          type="button"
          class="mini-btn accent-swap"
          title="選択した2要素を入れ替え (Alt+S)"
          onclick={() => editor.swapSelectedContainers()}
        >
          入れ替え
        </button>
      {/if}
      <button
        type="button"
        class="mini-btn"
        disabled={editor.isRootSelected}
        onclick={() => editor.selectParent()}
      >
        ↑ 親コンテナ
      </button>
      <button
        type="button"
        class="mini-btn danger"
        disabled={editor.isRootSelected}
        onclick={() => editor.deleteSelectedContainer()}
      >
        削除
      </button>
    </div>
  </div>

  <div class="stage-viewport" bind:this={viewportEl}>
    <div
      class="stage-frame"
      style={`width: ${SLIDE_WIDTH_PX * scale}px; height: ${SLIDE_HEIGHT_PX * scale}px;`}
    >
      <div
        class="stage-surface"
        style={`width: ${SLIDE_WIDTH_PX}px; height: ${SLIDE_HEIGHT_PX}px; transform: scale(${scale});`}
      >
        <ContainerNode
          container={editor.activeSlide.root}
          selectedIds={editor.selectedContainerIds}
          primarySelectedId={editor.selectedContainerId}
          isRoot={true}
          canvasScale={scale}
          {getSpacingSnapshots}
          onSelect={(id, additive) => editor.selectContainer(id, additive)}
          onCreate={(targetId, dir) => editor.createContainer(dir, targetId)}
          onTextChange={(id, text) => editor.updateContainerText(id, text)}
          onImageDrop={(id, dataUrl) => {
            editor.setContainerImage(id, dataUrl);
            editor.selectContainer(id, false);
            onImagePlaced?.();
          }}
          onBeginDrag={() => editor.pushHistorySnapshot()}
          onResizeSiblings={(idA, growA, idB, growB) =>
            editor.updateSiblingFlexGrow(idA, growA, idB, growB, false)}
          onBatchStyleChange={(patches) => editor.updateBatchContainerStyles(patches, false)}
        />
      </div>
    </div>

    <FloatingToolbar {editor} {viewportEl} canvasScale={scale} />
  </div>
</section>

<style>
  .canvas-pane {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    background: #e4e4e7;
    overflow: hidden;
  }

  .canvas-subbar {
    height: 40px;
    padding: 0 14px;
    background: #f4f4f5;
    border-bottom: 1px solid #d4d4d8;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-shrink: 0;
  }

  .breadcrumbs {
    display: flex;
    align-items: center;
    gap: 4px;
    overflow-x: auto;
    min-width: 0;
  }

  .crumb-sep {
    color: #a1a1aa;
    font-size: 12px;
  }

  .crumb-btn {
    background: transparent;
    border: 1px solid transparent;
    color: #52525b;
    font-size: 12px;
    padding: 3px 7px;
    border-radius: 4px;
    cursor: pointer;
    white-space: nowrap;
  }

  .crumb-btn:hover {
    color: #18181b;
    background: #e4e4e7;
  }

  .crumb-btn.is-current {
    color: #18181b;
    background: #ffffff;
    border-color: #d4d4d8;
    font-weight: 600;
  }

  .subbar-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .shortcut-hint {
    font-size: 11px;
    color: #71717a;
    margin-right: 4px;
  }

  .mini-btn {
    background: #ffffff;
    border: 1px solid #d4d4d8;
    color: #18181b;
    font-size: 12px;
    padding: 4px 10px;
    border-radius: 5px;
    cursor: pointer;
  }

  .mini-btn:hover:not(:disabled) {
    background: #e4e4e7;
  }

  .mini-btn.accent-swap {
    background: #18181b;
    border-color: #18181b;
    color: #fafafa;
  }

  .mini-btn.accent-swap:hover {
    background: #27272a;
  }

  .mini-btn.danger:hover:not(:disabled) {
    background: #fee2e2;
    border-color: #fca5a5;
    color: #991b1b;
  }

  .mini-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .stage-viewport {
    position: relative;
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: auto;
    background:
      radial-gradient(circle at 1px 1px, rgba(24, 24, 27, 0.1) 1px, transparent 0);
    background-size: 20px 20px;
  }

  .stage-frame {
    position: relative;
    flex-shrink: 0;
    box-shadow: 0 12px 32px rgba(24, 24, 27, 0.14);
    border: 1px solid #d4d4d8;
    border-radius: 2px;
  }

  .stage-surface {
    display: flex;
    flex-direction: row;
    transform-origin: top left;
    background: #ffffff;
  }
</style>
