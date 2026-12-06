<script lang="ts">
  import type { EditorController } from '../state/editor.svelte';

  interface Props {
    editor: EditorController;
    viewportEl: HTMLDivElement | undefined;
    canvasScale: number;
  }

  let { editor, viewportEl, canvasScale }: Props = $props();

  let barEl: HTMLDivElement | undefined = $state();
  let posLeft = $state(0);
  let posTop = $state(0);
  let visible = $state(false);
  let placement = $state<'top' | 'bottom'>('top');

  const node = $derived(editor.selectedContainer);
  const style = $derived(node.style);
  const textStyle = $derived(node.style.text);
  const bgPickerHex = $derived(
    style.backgroundColor.startsWith('#') ? style.backgroundColor : '#ffffff',
  );
  const bgAlphaPct = $derived(Math.round(style.backgroundAlpha * 100));
  const siblingMeta = $derived(editor.selectedSiblingMeta);

  function recomputePosition(): void {
    if (!viewportEl) {
      visible = false;
      return;
    }

    const targetId = editor.selectedContainerId;
    const targetEl = viewportEl.querySelector<HTMLElement>(
      `.stage-surface [data-container-id="${CSS.escape(targetId)}"]`,
    );
    if (!targetEl) {
      visible = false;
      return;
    }

    const vpRect = viewportEl.getBoundingClientRect();
    const tRect = targetEl.getBoundingClientRect();
    const barW = barEl?.offsetWidth ?? 440;
    const barH = barEl?.offsetHeight ?? 38;
    const gap = 22; // Clear split '+' buttons & outer margin drag handles

    const relTop = tRect.top - vpRect.top + viewportEl.scrollTop;
    const relBottom = tRect.bottom - vpRect.top + viewportEl.scrollTop;
    const relCenterX = tRect.left - vpRect.left + tRect.width / 2 + viewportEl.scrollLeft;

    const minTop = viewportEl.scrollTop + 8;
    const maxTop = viewportEl.scrollTop + vpRect.height - barH - 8;

    let nextTop = relTop - barH - gap;
    let nextPlacement: 'top' | 'bottom' = 'top';

    if (nextTop < minTop) {
      const belowTop = relBottom + gap;
      if (belowTop <= maxTop) {
        nextTop = belowTop;
        nextPlacement = 'bottom';
      } else {
        // Fallback inside top edge when container fills nearly the whole viewport (e.g. root)
        nextTop = minTop;
        nextPlacement = 'top';
      }
    }

    const minLeft = viewportEl.scrollLeft + 10;
    const maxLeft = Math.max(minLeft, viewportEl.scrollLeft + vpRect.width - barW - 10);
    const nextLeft = Math.min(maxLeft, Math.max(minLeft, relCenterX - barW / 2));

    posLeft = Math.round(nextLeft);
    posTop = Math.round(nextTop);
    placement = nextPlacement;
    visible = true;
  }

  $effect(() => {
    // Track reactive dependencies so position updates whenever selection, layout, or zoom changes
    void editor.selectedContainerId;
    void editor.selectedContainerIds;
    void editor.activeSlide;
    void canvasScale;
    void viewportEl;
    void barEl;

    const rafId = requestAnimationFrame(() => recomputePosition());
    return () => cancelAnimationFrame(rafId);
  });

  $effect(() => {
    if (!viewportEl) return;
    const onScrollOrResize = () => recomputePosition();
    viewportEl.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      viewportEl.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  });

  function updateBgAlpha(rawVal: string): void {
    const num = Number(rawVal);
    if (!Number.isFinite(num)) return;
    const pct = Math.min(100, Math.max(0, Math.round(num)));
    const nextAlpha = pct / 100;
    const nextColor =
      nextAlpha > 0 && style.backgroundColor.trim().toLowerCase() === 'transparent'
        ? '#f8fafc'
        : style.backgroundColor;
    editor.updateSelectedStyle({ backgroundColor: nextColor, backgroundAlpha: nextAlpha });
  }

  function stepFontSize(delta: number): void {
    editor.updateSelectedTextStyle({ fontSize: Math.max(8, Math.min(160, textStyle.fontSize + delta)) });
  }
</script>

{#if visible}
  <div
    bind:this={barEl}
    class="floating-toolbar"
    data-placement={placement}
    role="toolbar"
    tabindex="-1"
    aria-label="フローティングツールバー"
    style={`left: ${posLeft}px; top: ${posTop}px;`}
    onmousedown={(e) => e.stopPropagation()}
  >
    <label class="ft-color-pill" title="文字色">
      <span class="ft-label">文字</span>
      <input
        type="color"
        aria-label="クイック文字色"
        value={textStyle.color}
        oninput={(e) =>
          editor.updateSelectedTextStyle({
            color: (e.currentTarget as HTMLInputElement).value,
          })}
      />
    </label>

    <label class="ft-color-pill" title="背景色">
      <span class="ft-label">背景</span>
      <input
        type="color"
        aria-label="クイック背景色"
        value={bgPickerHex}
        oninput={(e) =>
          editor.updateSelectedStyle({
            backgroundColor: (e.currentTarget as HTMLInputElement).value,
            backgroundAlpha: style.backgroundAlpha <= 0 ? 1 : style.backgroundAlpha,
          })}
      />
    </label>

    <label class="ft-alpha-group" title="背景アルファ (%)">
      <input
        type="number"
        min="0"
        max="100"
        step="5"
        aria-label="クイック背景アルファ"
        value={bgAlphaPct}
        oninput={(e) => updateBgAlpha((e.currentTarget as HTMLInputElement).value)}
      />
      <span>%</span>
    </label>

    <span class="ft-divider" aria-hidden="true"></span>

    <!-- Bold / Italic -->
    <button
      type="button"
      class="ft-btn"
      class:is-on={textStyle.bold}
      title="太字"
      aria-label="クイック太字"
      onclick={() => editor.updateSelectedTextStyle({ bold: !textStyle.bold })}
    >
      <strong>B</strong>
    </button>
    <button
      type="button"
      class="ft-btn"
      class:is-on={textStyle.italic}
      title="斜体"
      aria-label="クイック斜体"
      onclick={() => editor.updateSelectedTextStyle({ italic: !textStyle.italic })}
    >
      <em>I</em>
    </button>

    <!-- Font Size -->
    <div class="ft-size-group" title="フォントサイズ (px)">
      <button
        type="button"
        class="ft-step-btn"
        aria-label="文字サイズを小さく"
        onclick={() => stepFontSize(-2)}
      >
        −
      </button>
      <input
        type="number"
        min="8"
        max="160"
        aria-label="クイックフォントサイズ"
        value={textStyle.fontSize}
        oninput={(e) => {
          const v = Number((e.currentTarget as HTMLInputElement).value);
          if (Number.isFinite(v)) {
            editor.updateSelectedTextStyle({ fontSize: Math.max(8, Math.min(160, v)) });
          }
        }}
      />
      <button
        type="button"
        class="ft-step-btn"
        aria-label="文字サイズを大きく"
        onclick={() => stepFontSize(2)}
      >
        +
      </button>
    </div>

    <span class="ft-divider" aria-hidden="true"></span>

    {#if editor.canSwapSelected}
      <button
        type="button"
        class="ft-btn accent-swap"
        title="選択した2要素を入れ替え (Alt+S)"
        aria-label="選択した2要素を入れ替え"
        onclick={() => editor.swapSelectedContainers()}
      >
        入替
      </button>
    {:else if siblingMeta.parentDirection}
      {@const isRow = siblingMeta.parentDirection === 'row'}
      <button
        type="button"
        class="ft-btn"
        disabled={!siblingMeta.prevId}
        title={isRow ? '左の兄弟要素と入れ替え' : '上の兄弟要素と入れ替え'}
        aria-label="前の兄弟要素と入れ替え"
        onclick={() => editor.moveContainerSibling(editor.selectedContainerId, -1)}
      >
        {isRow ? '←' : '↑'}
      </button>
      <button
        type="button"
        class="ft-btn"
        disabled={!siblingMeta.nextId}
        title={isRow ? '右の兄弟要素と入れ替え' : '下の兄弟要素と入れ替え'}
        aria-label="次の兄弟要素と入れ替え"
        onclick={() => editor.moveContainerSibling(editor.selectedContainerId, 1)}
      >
        {isRow ? '→' : '↓'}
      </button>
    {/if}

    <!-- Delete -->
    <button
      type="button"
      class="ft-btn danger"
      disabled={editor.isRootSelected}
      title="選択コンテナを削除 (Delete)"
      aria-label="クイック削除"
      onclick={() => editor.deleteSelectedContainer()}
    >
      削除
    </button>
  </div>
{/if}

<style>
  .floating-toolbar {
    position: absolute;
    z-index: 60;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 8px;
    background: rgba(255, 255, 255, 0.97);
    border: 1px solid #a1a1aa;
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(24, 24, 27, 0.16);
    backdrop-filter: blur(8px);
    user-select: none;
    white-space: nowrap;
  }

  .ft-color-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: #f4f4f5;
    border: 1px solid #d4d4d8;
    border-radius: 5px;
    padding: 2px 5px;
    cursor: pointer;
  }

  .ft-label {
    font-size: 10px;
    font-weight: 600;
    color: #52525b;
    line-height: 1;
  }

  .ft-color-pill input[type='color'] {
    width: 17px;
    height: 17px;
    padding: 0;
    border: none;
    background: transparent;
    cursor: pointer;
  }

  .ft-alpha-group {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    background: #f4f4f5;
    border: 1px solid #d4d4d8;
    border-radius: 5px;
    padding: 2px 5px;
    font-size: 10px;
    color: #71717a;
  }

  .ft-alpha-group input[type='number'] {
    width: 36px;
    border: none;
    background: transparent;
    color: #18181b;
    font-size: 11px;
    font-family: monospace;
    text-align: right;
    padding: 0;
  }

  .ft-alpha-group input[type='number']:focus {
    outline: none;
  }

  .ft-size-group {
    display: inline-flex;
    align-items: center;
    background: #f4f4f5;
    border: 1px solid #d4d4d8;
    border-radius: 5px;
    overflow: hidden;
  }

  .ft-step-btn {
    background: transparent;
    border: none;
    color: #3f3f46;
    width: 20px;
    height: 24px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    padding: 0;
  }

  .ft-step-btn:hover {
    background: #e4e4e7;
    color: #18181b;
  }

  .ft-size-group input[type='number'] {
    width: 36px;
    height: 24px;
    border: none;
    border-left: 1px solid #d4d4d8;
    border-right: 1px solid #d4d4d8;
    background: #ffffff;
    color: #18181b;
    font-size: 11px;
    text-align: center;
    padding: 0 2px;
  }

  .ft-size-group input[type='number']:focus {
    outline: none;
  }

  .ft-divider {
    width: 1px;
    height: 18px;
    background: #d4d4d8;
    margin: 0 1px;
  }

  .ft-btn {
    height: 24px;
    min-width: 24px;
    padding: 0 7px;
    border-radius: 5px;
    border: 1px solid #d4d4d8;
    background: #ffffff;
    color: #18181b;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .ft-btn:hover:not(:disabled) {
    background: #e4e4e7;
    color: #18181b;
  }

  .ft-btn.is-on {
    background: #18181b;
    border-color: #18181b;
    color: #fafafa;
  }

  .ft-btn.accent-swap {
    background: #18181b;
    border-color: #18181b;
    color: #fafafa;
  }

  .ft-btn.accent-swap:hover {
    background: #27272a;
  }

  .ft-btn.danger:hover:not(:disabled) {
    background: #fee2e2;
    border-color: #fca5a5;
    color: #991b1b;
  }

  .ft-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
</style>
