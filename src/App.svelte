<script lang="ts">
  import InspectorPanel from './lib/components/InspectorPanel.svelte';
  import PrintSlides from './lib/components/PrintSlides.svelte';
  import SlideCanvas from './lib/components/SlideCanvas.svelte';
  import SlideList from './lib/components/SlideList.svelte';
  import Toolbar from './lib/components/Toolbar.svelte';
  import { generatePptxBytes } from './lib/core/pptxExporter';
  import { deserializeDeck, serializeDeck } from './lib/core/serializer';
  import { findFirstLeaf } from './lib/core/tree';
  import {
    extractImageFileFromDataTransfer,
    hasImageDragPayload,
    openTextFile,
    readImageFileAsDataUrl,
    sanitizeFilename,
    saveBinaryFile,
    saveTextFile,
  } from './lib/platform/io';
  import { createEditorState } from './lib/state/editor.svelte';

  const editor = createEditorState();
  let statusMessage = $state<string | null>(null);
  let statusTimer: ReturnType<typeof setTimeout> | null = null;

  function showStatus(message: string): void {
    statusMessage = message;
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      statusMessage = null;
      statusTimer = null;
    }, 3500);
  }

  async function handleSaveJson(): Promise<void> {
    try {
      const json = serializeDeck(editor.deck);
      const filename = sanitizeFilename(editor.deck.title, 'json');
      const saved = await saveTextFile(filename, json, 'Amido Deck JSON', ['json']);
      if (saved) {
        showStatus('JSON を保存しました');
      }
    } catch (err) {
      showStatus(`JSON 保存エラー: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function handleLoadJson(): Promise<void> {
    try {
      const content = await openTextFile('Amido Deck JSON', ['json']);
      if (content === null) return;
      const loaded = deserializeDeck(content);
      editor.loadDeck(loaded);
      showStatus(`「${loaded.title}」を読み込みました`);
    } catch (err) {
      showStatus(`JSON 読込エラー: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  function handleExportPdf(): void {
    showStatus('PDF 印刷ダイアログを開いています...');
    window.print();
  }

  async function handleExportPptx(): Promise<void> {
    try {
      showStatus('PPTX を生成中...');
      const bytes = await generatePptxBytes(editor.deck);
      const filename = sanitizeFilename(editor.deck.title, 'pptx');
      const saved = await saveBinaryFile(
        filename,
        bytes,
        'PowerPoint Presentation',
        ['pptx'],
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      );
      if (saved) {
        showStatus('PPTX を出力しました');
      } else {
        statusMessage = null;
      }
    } catch (err) {
      showStatus(`PPTX 出力エラー: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function handlePaste(event: ClipboardEvent): Promise<void> {
    const imageFile = extractImageFileFromDataTransfer(event.clipboardData);
    // Allow normal text pasting inside inputs/textareas when no image is on clipboard
    if (!imageFile) return;

    event.preventDefault();
    try {
      const dataUrl = await readImageFileAsDataUrl(imageFile);
      const selected = editor.selectedContainer;
      const target =
        selected.children.length === 0 ? selected : findFirstLeaf(selected);
      editor.setContainerImage(target.id, dataUrl);
      editor.selectContainer(target.id, false);
      showStatus('画像を貼り付けました');
    } catch (err) {
      showStatus(`画像貼付エラー: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  function handleWindowDragOver(event: DragEvent): void {
    if (hasImageDragPayload(event.dataTransfer)) {
      event.preventDefault();
    }
  }

  function handleWindowDrop(event: DragEvent): void {
    if (hasImageDragPayload(event.dataTransfer)) {
      event.preventDefault();
    }
  }

  function handleKeyDown(event: KeyboardEvent): void {
    // Ignore key events while an IME composition session is active
    if (event.isComposing || event.keyCode === 229) return;

    const target = event.target as HTMLElement | null;
    const isTypingField =
      target !== null &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

    if (event.altKey) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        editor.createContainer('left');
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        editor.createContainer('right');
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        editor.createContainer('top');
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        editor.createContainer('bottom');
        return;
      }
      if (event.key.toLowerCase() === 's' && editor.canSwapSelected) {
        event.preventDefault();
        if (editor.swapSelectedContainers()) {
          showStatus('選択した2要素を入れ替えました');
        }
        return;
      }
    }

    if (event.key === 'Escape') {
      if (isTypingField) {
        (target as HTMLElement).blur();
      }
      editor.selectParent();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !isTypingField) {
      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        editor.undo();
        return;
      }
      if (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey)) {
        event.preventDefault();
        editor.redo();
        return;
      }
    }

    if ((event.key === 'Delete' || event.key === 'Backspace') && !isTypingField) {
      if (!editor.isRootSelected) {
        event.preventDefault();
        editor.deleteSelectedContainer();
      }
    }
  }
</script>

<svelte:window
  onkeydown={handleKeyDown}
  onpaste={handlePaste}
  ondragover={handleWindowDragOver}
  ondrop={handleWindowDrop}
/>

<div class="app-shell">
  <Toolbar
    {editor}
    {statusMessage}
    onSaveJson={handleSaveJson}
    onLoadJson={handleLoadJson}
    onExportPdf={handleExportPdf}
    onExportPptx={handleExportPptx}
  />
  <div class="workspace">
    <SlideList {editor} />
    <SlideCanvas {editor} onImagePlaced={() => showStatus('画像を配置しました')} />
    <InspectorPanel {editor} onImagePlaced={() => showStatus('画像を配置しました')} />
  </div>
</div>

<PrintSlides deck={editor.deck} />

<style>
  .app-shell {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .workspace {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    overflow: hidden;
  }
</style>
