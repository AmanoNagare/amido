<script lang="ts">
  import type { EditorController } from '../state/editor.svelte';

  interface Props {
    editor: EditorController;
    statusMessage?: string | null;
    onSaveJson?: () => void;
    onLoadJson?: () => void;
    onExportPdf?: () => void;
    onExportPptx?: () => void;
  }

  let {
    editor,
    statusMessage = null,
    onSaveJson,
    onLoadJson,
    onExportPdf,
    onExportPptx,
  }: Props = $props();
</script>

<header class="toolbar">
  <div class="brand-group">
    <span class="brand-name">Amido</span>
    <input
      type="text"
      class="deck-title-input"
      value={editor.deck.title}
      aria-label="プレゼンテーションタイトル"
      oninput={(e) => editor.setDeckTitle((e.currentTarget as HTMLInputElement).value)}
    />
  </div>

  <div class="toolbar-center">
    <button
      type="button"
      class="tb-btn"
      disabled={!editor.canUndo}
      title="元に戻す (Ctrl+Z)"
      onclick={() => editor.undo()}
    >
      戻す
    </button>
    <button
      type="button"
      class="tb-btn"
      disabled={!editor.canRedo}
      title="やり直す (Ctrl+Y)"
      onclick={() => editor.redo()}
    >
      やり直し
    </button>
    {#if statusMessage}
      <span class="status-pill">{statusMessage}</span>
    {/if}
  </div>

  <div class="action-group">
    <button type="button" class="tb-btn" onclick={() => onLoadJson?.()}>
      JSON 読込
    </button>
    <button type="button" class="tb-btn" onclick={() => onSaveJson?.()}>
      JSON 保存
    </button>
    <button type="button" class="tb-btn" onclick={() => onExportPdf?.()}>
      PDF 出力
    </button>
    <button type="button" class="tb-btn primary" onclick={() => onExportPptx?.()}>
      PPTX 出力
    </button>
  </div>
</header>

<style>
  .toolbar {
    height: 48px;
    padding: 0 16px;
    background: #fafafa;
    border-bottom: 1px solid #d4d4d8;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-shrink: 0;
  }

  .brand-group {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .brand-name {
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #18181b;
  }

  .deck-title-input {
    background: #ffffff;
    border: 1px solid #d4d4d8;
    border-radius: 5px;
    color: #18181b;
    font-size: 13px;
    font-weight: 500;
    padding: 4px 10px;
    width: 220px;
  }

  .deck-title-input:focus {
    outline: none;
    border-color: #18181b;
  }

  .toolbar-center {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .status-pill {
    font-size: 11px;
    color: #27272a;
    background: #e4e4e7;
    border: 1px solid #d4d4d8;
    padding: 3px 10px;
    border-radius: 9999px;
  }

  .action-group {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .tb-btn {
    background: #ffffff;
    border: 1px solid #d4d4d8;
    color: #18181b;
    font-size: 12px;
    font-weight: 500;
    padding: 5px 11px;
    border-radius: 5px;
    cursor: pointer;
    white-space: nowrap;
  }

  .tb-btn:hover:not(:disabled) {
    background: #f4f4f5;
    border-color: #a1a1aa;
  }

  .tb-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .tb-btn.primary {
    background: #18181b;
    border-color: #18181b;
    color: #fafafa;
  }

  .tb-btn.primary:hover {
    background: #27272a;
    border-color: #27272a;
  }
</style>
