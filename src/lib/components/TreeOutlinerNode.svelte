<script lang="ts">
  import { canSwapContainers } from '../core/tree';
  import type { Container } from '../core/types';
  import type { EditorController } from '../state/editor.svelte';
  import TreeOutlinerNode from './TreeOutlinerNode.svelte';

  interface Props {
    editor: EditorController;
    node: Container;
    depth: number;
    isRoot?: boolean;
    siblingIndex?: number;
    siblingCount?: number;
    draggingNodeId: string | null;
    onDragStartNode: (id: string) => void;
    onDragEndNode: () => void;
  }

  let {
    editor,
    node,
    depth,
    isRoot = false,
    siblingIndex = 0,
    siblingCount = 1,
    draggingNodeId,
    onDragStartNode,
    onDragEndNode,
  }: Props = $props();

  let isSwapTarget = $state(false);

  const isSelected = $derived(editor.selectedContainerIds.includes(node.id));
  const isPrimarySelected = $derived(editor.selectedContainerId === node.id);
  const isBranch = $derived(node.children.length > 0);

  const kindInfo = $derived.by(() => {
    if (isRoot) {
      return { code: 'BODY', label: 'ルート', kindClass: 'kind-root' };
    }
    if (isBranch) {
      return node.direction === 'row'
        ? { code: 'ROW', label: '横分割', kindClass: 'kind-branch' }
        : { code: 'COL', label: '縦分割', kindClass: 'kind-branch' };
    }
    if (node.imageSrc) {
      return { code: 'IMG', label: '画像', kindClass: 'kind-img' };
    }
    return { code: 'TXT', label: 'テキスト', kindClass: 'kind-text' };
  });

  const previewText = $derived.by(() => {
    if (node.imageSrc) {
      return `画像 (${node.imageFit})`;
    }
    const compact = node.text.replace(/\s+/g, ' ').trim();
    if (compact.length > 0) {
      return compact.length > 20 ? `${compact.slice(0, 20)}…` : compact;
    }
    if (isBranch) {
      return `${node.children.length} 個の子`;
    }
    return isRoot ? 'スライド本体' : '(空)';
  });

  function canAcceptSwap(sourceId: string | null): boolean {
    if (!sourceId || isRoot) return false;
    return canSwapContainers(editor.activeSlide.root, sourceId, node.id);
  }

  function handleSelectClick(event: MouseEvent): void {
    event.stopPropagation();
    editor.selectContainer(node.id, event.ctrlKey || event.metaKey);
  }

  function handleDragStart(event: DragEvent): void {
    if (isRoot) {
      event.preventDefault();
      return;
    }
    event.stopPropagation();
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('application/x-amido-node', node.id);
      event.dataTransfer.setData('text/plain', node.id);
    }
    onDragStartNode(node.id);
  }

  function handleDragOver(event: DragEvent): void {
    const sourceId =
      draggingNodeId ||
      event.dataTransfer?.getData('application/x-amido-node') ||
      null;
    if (!canAcceptSwap(sourceId)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    isSwapTarget = true;
  }

  function handleDragLeave(): void {
    isSwapTarget = false;
  }

  function handleDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    isSwapTarget = false;
    const sourceId =
      draggingNodeId ||
      event.dataTransfer?.getData('application/x-amido-node') ||
      event.dataTransfer?.getData('text/plain') ||
      null;
    if (sourceId && canAcceptSwap(sourceId)) {
      editor.swapContainers(sourceId, node.id);
    }
    onDragEndNode();
  }
</script>

<div class="tree-branch" role="treeitem" aria-selected={isSelected}>
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="tree-row"
    class:is-selected={isSelected}
    class:is-primary={isPrimarySelected}
    class:is-dragging={draggingNodeId === node.id}
    class:is-swap-target={isSwapTarget}
    data-tree-node-id={node.id}
    style={`padding-left: ${8 + depth * 14}px;`}
    draggable={!isRoot}
    onclick={handleSelectClick}
    ondragstart={handleDragStart}
    ondragover={handleDragOver}
    ondragleave={handleDragLeave}
    ondrop={handleDrop}
    ondragend={() => {
      isSwapTarget = false;
      onDragEndNode();
    }}
  >
    <span class={`kind-code ${kindInfo.kindClass}`} title={kindInfo.label}>
      {kindInfo.code}
    </span>
    <span class="node-preview">{previewText}</span>

    {#if !isRoot && siblingCount > 1}
      <div class="row-swap-actions">
        <button
          type="button"
          class="row-swap-btn"
          disabled={siblingIndex <= 0}
          title="前の兄弟要素と入れ替え"
          aria-label="前の兄弟と入れ替え"
          onclick={(e) => {
            e.stopPropagation();
            editor.moveContainerSibling(node.id, -1);
          }}
        >
          ↑
        </button>
        <button
          type="button"
          class="row-swap-btn"
          disabled={siblingIndex >= siblingCount - 1}
          title="次の兄弟要素と入れ替え"
          aria-label="次の兄弟と入れ替え"
          onclick={(e) => {
            e.stopPropagation();
            editor.moveContainerSibling(node.id, 1);
          }}
        >
          ↓
        </button>
      </div>
    {/if}
  </div>

  {#if isBranch}
    <div class="tree-children" role="group">
      {#each node.children as child, idx (child.id)}
        <TreeOutlinerNode
          {editor}
          node={child}
          depth={depth + 1}
          isRoot={false}
          siblingIndex={idx}
          siblingCount={node.children.length}
          {draggingNodeId}
          {onDragStartNode}
          {onDragEndNode}
        />
      {/each}
    </div>
  {/if}
</div>

<style>
  .tree-branch {
    display: flex;
    flex-direction: column;
  }

  .tree-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    border-radius: 5px;
    border: 1px solid transparent;
    cursor: pointer;
    font-size: 12px;
    color: #3f3f46;
    user-select: none;
    transition: background-color 0.1s ease, border-color 0.1s ease;
  }

  .tree-row:hover {
    background: #f4f4f5;
  }

  .tree-row.is-selected {
    background: #f4f4f5;
    border-color: #71717a;
    border-style: dashed;
    color: #18181b;
  }

  .tree-row.is-primary {
    background: #e4e4e7;
    border-color: #18181b;
    border-style: solid;
    color: #18181b;
    font-weight: 500;
  }

  .tree-row.is-dragging {
    opacity: 0.45;
  }

  .tree-row.is-swap-target {
    background: #e4e4e7;
    border: 1.5px dashed #18181b;
  }

  .kind-code {
    min-width: 34px;
    height: 18px;
    padding: 0 4px;
    border-radius: 3px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 9px;
    font-weight: 700;
    font-family: monospace;
    letter-spacing: 0.03em;
    flex-shrink: 0;
  }

  .kind-root {
    background: #18181b;
    color: #fafafa;
  }

  .kind-branch {
    background: #e4e4e7;
    color: #27272a;
    border: 1px solid #d4d4d8;
  }

  .kind-img {
    background: #3f3f46;
    color: #fafafa;
  }

  .kind-text {
    background: #ffffff;
    color: #52525b;
    border: 1px solid #d4d4d8;
  }

  .node-preview {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
  }

  .row-swap-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }

  .row-swap-btn {
    width: 18px;
    height: 18px;
    padding: 0;
    border-radius: 3px;
    border: 1px solid #d4d4d8;
    background: #ffffff;
    color: #3f3f46;
    font-size: 10px;
    line-height: 1;
    cursor: pointer;
  }

  .row-swap-btn:hover:not(:disabled) {
    background: #e4e4e7;
    color: #18181b;
  }

  .row-swap-btn:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }

  .tree-children {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 2px;
  }
</style>
