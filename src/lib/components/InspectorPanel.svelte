<script lang="ts">
  import { findFirstLeaf } from '../core/tree';
  import type {
    BorderStyle,
    BoxSpacing,
    ContainerStylePatch,
    ImageFit,
    TextAlign,
  } from '../core/types';
  import { isImageFile, readImageFileAsDataUrl } from '../platform/io';
  import type { EditorController } from '../state/editor.svelte';
  import TreeOutlinerNode from './TreeOutlinerNode.svelte';

  type InspectorTab = 'style' | 'tree' | 'defaults';

  interface Props {
    editor: EditorController;
    onImagePlaced?: () => void;
  }

  let { editor, onImagePlaced }: Props = $props();

  let activeTab = $state<InspectorTab>('style');
  let draggingNodeId = $state<string | null>(null);
  let imageFileInput: HTMLInputElement | undefined = $state();
  let rangeDragActive = false;
  let rangeHistoryCommitted = false;

  const node = $derived(editor.selectedContainer);
  const style = $derived(node.style);
  const textStyle = $derived(node.style.text);
  const selectedCount = $derived(editor.selectedContainers.length);
  const defaults = $derived(editor.defaults);

  const bgPickerHex = $derived(
    style.backgroundColor.startsWith('#') ? style.backgroundColor : '#ffffff',
  );
  const bgAlphaPct = $derived(Math.round(style.backgroundAlpha * 100));
  const borderAlphaPct = $derived(Math.round(style.borderAlpha * 100));

  const defBgPickerHex = $derived(
    defaults.backgroundColor.startsWith('#') ? defaults.backgroundColor : '#ffffff',
  );
  const defBgAlphaPct = $derived(Math.round(defaults.backgroundAlpha * 100));
  const defBorderAlphaPct = $derived(Math.round(defaults.borderAlpha * 100));

  const defaultMarginSummary = $derived(
    `${defaults.margin.top}/${defaults.margin.right}/${defaults.margin.bottom}/${defaults.margin.left}`,
  );
  const defaultPaddingSummary = $derived(
    `${defaults.padding.top}/${defaults.padding.right}/${defaults.padding.bottom}/${defaults.padding.left}`,
  );

  const FONT_OPTIONS = [
    { label: 'Inter / Noto Sans JP (Sans)', value: 'Inter, Noto Sans JP, sans-serif' },
    { label: 'Hiragino / Yu Gothic (Sans)', value: '"Yu Gothic", "Hiragino Kaku Gothic ProN", sans-serif' },
    { label: 'Georgia (Serif)', value: 'Georgia, "Noto Serif JP", serif' },
    { label: 'JetBrains Mono (Mono)', value: '"JetBrains Mono", Consolas, monospace' },
    { label: 'System UI', value: 'system-ui, sans-serif' },
  ];

  const BORDER_STYLE_OPTIONS: Array<{ label: string; value: BorderStyle }> = [
    { label: '実線 (solid)', value: 'solid' },
    { label: '破線 (dashed)', value: 'dashed' },
    { label: '点線 (dotted)', value: 'dotted' },
    { label: 'なし (none)', value: 'none' },
  ];

  const IMAGE_FIT_OPTIONS: Array<{ label: string; value: ImageFit }> = [
    { label: 'Contain', value: 'contain' },
    { label: 'Cover', value: 'cover' },
    { label: 'Fill', value: 'fill' },
  ];

  function parseNumber(event: Event, fallback = 0): number {
    const val = Number((event.currentTarget as HTMLInputElement).value);
    return Number.isFinite(val) ? val : fallback;
  }

  function updateMargin(side: keyof BoxSpacing, event: Event): void {
    editor.updateSelectedStyle({
      margin: { [side]: Math.max(0, parseNumber(event, 0)) },
    });
  }

  function updatePadding(side: keyof BoxSpacing, event: Event): void {
    editor.updateSelectedStyle({
      padding: { [side]: Math.max(0, parseNumber(event, 0)) },
    });
  }

  function updateDefaultMargin(side: keyof BoxSpacing, event: Event): void {
    editor.updateDefaultMargin({ [side]: Math.max(0, parseNumber(event, 0)) });
  }

  function updateDefaultPadding(side: keyof BoxSpacing, event: Event): void {
    editor.updateDefaultPadding({ [side]: Math.max(0, parseNumber(event, 0)) });
  }

  function beginRangeDrag(): void {
    rangeDragActive = true;
    rangeHistoryCommitted = false;
  }

  function endRangeDrag(): void {
    rangeDragActive = false;
    rangeHistoryCommitted = false;
  }

  function applySelectedStyleFromInput(patch: ContainerStylePatch, fromRange = false): void {
    if (fromRange && rangeDragActive) {
      if (!rangeHistoryCommitted) {
        editor.pushHistorySnapshot();
        rangeHistoryCommitted = true;
      }
      editor.updateSelectedStyle(patch, false);
      return;
    }
    editor.updateSelectedStyle(patch, true);
  }

  function updateBackgroundAlphaPct(pct: number, fromRange = false): void {
    const clampedPct = Math.min(100, Math.max(0, Math.round(pct)));
    const nextAlpha = clampedPct / 100;
    const nextColor =
      nextAlpha > 0 && style.backgroundColor.trim().toLowerCase() === 'transparent'
        ? '#f8fafc'
        : style.backgroundColor;
    applySelectedStyleFromInput(
      {
        backgroundColor: nextColor,
        backgroundAlpha: nextAlpha,
      },
      fromRange,
    );
  }

  function updateBorderAlphaPct(pct: number, fromRange = false): void {
    const clampedPct = Math.min(100, Math.max(0, Math.round(pct)));
    applySelectedStyleFromInput({ borderAlpha: clampedPct / 100 }, fromRange);
  }

  function updateDefaultBgAlphaPct(pct: number): void {
    const clampedPct = Math.min(100, Math.max(0, Math.round(pct)));
    const nextAlpha = clampedPct / 100;
    const nextColor =
      nextAlpha > 0 && defaults.backgroundColor.trim().toLowerCase() === 'transparent'
        ? '#f8fafc'
        : defaults.backgroundColor;
    editor.updateDefaults({
      backgroundColor: nextColor,
      backgroundAlpha: nextAlpha,
    });
  }

  function updateDefaultBorderAlphaPct(pct: number): void {
    const clampedPct = Math.min(100, Math.max(0, Math.round(pct)));
    editor.updateDefaults({ borderAlpha: clampedPct / 100 });
  }

  function setTextAlign(align: TextAlign): void {
    editor.updateSelectedTextStyle({ textAlign: align });
  }

  async function handleImageFileChange(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !isImageFile(file)) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      const target = node.children.length === 0 ? node : findFirstLeaf(node);
      editor.setContainerImage(target.id, dataUrl);
      editor.selectContainer(target.id, false);
      onImagePlaced?.();
    } catch {
      // Ignore unreadable file
    }
  }
</script>

<aside class="inspector-pane" aria-label="インスペクタ">
  <div class="pane-header">
    <h2>インスペクタ</h2>
    <span class="node-badge" class:is-multi={selectedCount > 1}>
      {#if selectedCount > 1}
        {selectedCount} 個選択中
      {:else if editor.isRootSelected}
        Root
      {:else if node.children.length > 0}
        Branch ({node.direction})
      {:else}
        Leaf
      {/if}
    </span>
  </div>

  <!-- 3-Tab Switcher: Style / Tree Outliner / Default Styles -->
  <div class="inspector-tabs" role="tablist" aria-label="インスペクタ表示切替">
    <button
      type="button"
      role="tab"
      class="tab-btn"
      class:is-active={activeTab === 'style'}
      aria-selected={activeTab === 'style'}
      onclick={() => (activeTab = 'style')}
    >
      スタイル
    </button>
    <button
      type="button"
      role="tab"
      class="tab-btn"
      class:is-active={activeTab === 'tree'}
      aria-selected={activeTab === 'tree'}
      onclick={() => (activeTab = 'tree')}
    >
      木構造ツリー
    </button>
    <button
      type="button"
      role="tab"
      class="tab-btn"
      class:is-active={activeTab === 'defaults'}
      aria-selected={activeTab === 'defaults'}
      onclick={() => (activeTab = 'defaults')}
    >
      デフォルト設定
    </button>
  </div>

  <div class="inspector-body">
    {#if activeTab === 'style'}
      <div class="quick-action-bar">
        {#if editor.canSwapSelected}
          <button
            type="button"
            class="swap-primary-btn"
            title="選択した2要素の位置と内容を入れ替え (Alt+S)"
            onclick={() => editor.swapSelectedContainers()}
          >
            選択した2要素を入れ替え
          </button>
        {/if}
        <button
          type="button"
          class="reset-all-btn"
          title="選択コンテナの全スタイルを現在のデフォルト設定へ一括リセット"
          onclick={() => editor.resetSelectedAllStyleToDefault()}
        >
          全スタイルをデフォルトに戻す
        </button>
      </div>

      <!-- 4-Direction Split Controls -->
      <section class="group">
        <h3>4方向コンテナ生成</h3>
        <div class="dir-grid">
          <div></div>
          <button type="button" class="dir-btn" onclick={() => editor.createContainer('top')}>
            ↑ 上
          </button>
          <div></div>

          <button type="button" class="dir-btn" onclick={() => editor.createContainer('left')}>
            ← 左
          </button>
          <div class="dir-center">BOX</div>
          <button type="button" class="dir-btn" onclick={() => editor.createContainer('right')}>
            右 →
          </button>

          <div></div>
          <button type="button" class="dir-btn" onclick={() => editor.createContainer('bottom')}>
            ↓ 下
          </button>
          <div></div>
        </div>
      </section>

      <!-- Image Placement & Fit Controls -->
      <section class="group">
        <div class="section-head">
          <h3>画像 (Image)</h3>
          {#if node.imageSrc}
            <span class="image-status-badge">設定済</span>
          {/if}
        </div>

        <input
          bind:this={imageFileInput}
          type="file"
          accept="image/*"
          class="sr-only-file-input"
          aria-label="コンテナ画像ファイルを選択"
          onchange={handleImageFileChange}
        />

        <div class="field-row">
          <button
            type="button"
            class="img-action-btn primary"
            onclick={() => imageFileInput?.click()}
          >
            {node.imageSrc ? '画像を変更...' : '画像を選択...'}
          </button>
          <button
            type="button"
            class="img-action-btn danger"
            disabled={!node.imageSrc}
            onclick={() => editor.clearContainerImage(node.id)}
          >
            画像を削除
          </button>
        </div>

        <div class="field-col">
          <span>表示フィット (object-fit)</span>
          <div class="btn-group fit-group">
            {#each IMAGE_FIT_OPTIONS as opt (opt.value)}
              <button
                type="button"
                class="style-toggle fit-btn"
                class:is-on={node.imageFit === opt.value}
                onclick={() => editor.updateContainerImageFit(node.id, opt.value)}
              >
                {opt.label}
              </button>
            {/each}
          </div>
        </div>

        <p class="hint-text">Ctrl+V で直接貼付 / コンテナへ D&amp;D に対応</p>
      </section>

      <!-- Box Model: Margin -->
      <section class="group">
        <div class="section-head">
          <h3>Margin (px)</h3>
          <button
            type="button"
            class="reset-btn"
            title={`Margin をデフォルト値 (${defaultMarginSummary}px) へ戻す`}
            onclick={() => editor.resetSelectedMarginToDefault()}
          >
            デフォルトに戻す
          </button>
        </div>
        <div class="spacing-grid">
          <label>
            <span>上</span>
            <input
              type="number"
              min="0"
              value={style.margin.top}
              oninput={(e) => updateMargin('top', e)}
            />
          </label>
          <label>
            <span>右</span>
            <input
              type="number"
              min="0"
              value={style.margin.right}
              oninput={(e) => updateMargin('right', e)}
            />
          </label>
          <label>
            <span>下</span>
            <input
              type="number"
              min="0"
              value={style.margin.bottom}
              oninput={(e) => updateMargin('bottom', e)}
            />
          </label>
          <label>
            <span>左</span>
            <input
              type="number"
              min="0"
              value={style.margin.left}
              oninput={(e) => updateMargin('left', e)}
            />
          </label>
        </div>
      </section>

      <!-- Box Model: Padding -->
      <section class="group">
        <div class="section-head">
          <h3>Padding (px)</h3>
          <button
            type="button"
            class="reset-btn"
            title={`Padding をデフォルト値 (${defaultPaddingSummary}px) へ戻す`}
            onclick={() => editor.resetSelectedPaddingToDefault()}
          >
            デフォルトに戻す
          </button>
        </div>
        <div class="spacing-grid">
          <label>
            <span>上</span>
            <input
              type="number"
              min="0"
              value={style.padding.top}
              oninput={(e) => updatePadding('top', e)}
            />
          </label>
          <label>
            <span>右</span>
            <input
              type="number"
              min="0"
              value={style.padding.right}
              oninput={(e) => updatePadding('right', e)}
            />
          </label>
          <label>
            <span>下</span>
            <input
              type="number"
              min="0"
              value={style.padding.bottom}
              oninput={(e) => updatePadding('bottom', e)}
            />
          </label>
          <label>
            <span>左</span>
            <input
              type="number"
              min="0"
              value={style.padding.left}
              oninput={(e) => updatePadding('left', e)}
            />
          </label>
        </div>
      </section>

      <!-- Border & Radius (with independent borderAlpha) -->
      <section class="group">
        <div class="section-head">
          <h3>枠線・角丸</h3>
          <button
            type="button"
            class="reset-btn"
            title="枠線・角丸を現在のデフォルト設定へ戻す"
            onclick={() => editor.resetSelectedBorderToDefault()}
          >
            デフォルトに戻す
          </button>
        </div>

        <div class="field-row">
          <label class="field-grow">
            <span>幅 (px)</span>
            <input
              type="number"
              min="0"
              max="32"
              value={style.borderWidth}
              oninput={(e) =>
                editor.updateSelectedStyle({ borderWidth: Math.max(0, parseNumber(e, 0)) })}
            />
          </label>
          <label class="field-grow">
            <span>スタイル</span>
            <select
              value={style.borderStyle}
              onchange={(e) =>
                editor.updateSelectedStyle({
                  borderStyle: (e.currentTarget as HTMLSelectElement).value as BorderStyle,
                })}
            >
              {#each BORDER_STYLE_OPTIONS as opt (opt.value)}
                <option value={opt.value}>{opt.label}</option>
              {/each}
            </select>
          </label>
          <label class="color-field">
            <span>色</span>
            <input
              type="color"
              value={style.borderColor}
              oninput={(e) =>
                editor.updateSelectedStyle({
                  borderColor: (e.currentTarget as HTMLInputElement).value,
                })}
            />
          </label>
        </div>

        <label class="field-col">
          <div class="field-label-line">
            <span>枠線アルファ (Alpha)</span>
            <span class="mono-val">{borderAlphaPct}%</span>
          </div>
          <div class="flex-row">
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={borderAlphaPct}
              onpointerdown={beginRangeDrag}
              onpointerup={endRangeDrag}
              onpointercancel={endRangeDrag}
              oninput={(e) => updateBorderAlphaPct(parseNumber(e, 100), true)}
            />
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              class="small-num"
              value={borderAlphaPct}
              oninput={(e) => updateBorderAlphaPct(parseNumber(e, 100))}
            />
          </div>
        </label>

        <div class="field-col">
          <div class="field-label-line">
            <span>角丸 (Border Radius, px)</span>
            <button
              type="button"
              class="reset-btn"
              title={`角丸をデフォルト値 (${defaults.borderRadius}px) へ戻す`}
              onclick={() => editor.resetSelectedBorderRadiusToDefault()}
            >
              デフォルトに戻す
            </button>
          </div>
          <div class="flex-row">
            <input
              type="range"
              min="0"
              max="80"
              step="1"
              value={Math.min(80, style.borderRadius)}
              onpointerdown={beginRangeDrag}
              onpointerup={endRangeDrag}
              onpointercancel={endRangeDrag}
              oninput={(e) =>
                applySelectedStyleFromInput({ borderRadius: Math.max(0, parseNumber(e, 0)) }, true)}
            />
            <input
              type="number"
              min="0"
              max="360"
              step="1"
              class="small-num"
              value={style.borderRadius}
              oninput={(e) =>
                editor.updateSelectedStyle({ borderRadius: Math.max(0, parseNumber(e, 0)) })}
            />
          </div>
        </div>
      </section>

      <!-- Background (with independent backgroundAlpha) & FlexGrow -->
      <section class="group">
        <div class="section-head">
          <h3>背景・比率</h3>
          <button
            type="button"
            class="reset-btn"
            title="背景色・背景アルファを現在のデフォルト設定へ戻す"
            onclick={() => editor.resetSelectedBackgroundToDefault()}
          >
            背景を戻す
          </button>
        </div>

        <div class="field-row">
          <label class="color-field">
            <span>背景色</span>
            <input
              type="color"
              value={bgPickerHex}
              oninput={(e) =>
                editor.updateSelectedStyle({
                  backgroundColor: (e.currentTarget as HTMLInputElement).value,
                  backgroundAlpha: style.backgroundAlpha <= 0 ? 1 : style.backgroundAlpha,
                })}
            />
          </label>
          <label class="field-grow">
            <div class="field-label-line">
              <span>背景アルファ (Alpha)</span>
              <span class="mono-val">{bgAlphaPct}%</span>
            </div>
            <div class="flex-row">
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={bgAlphaPct}
                onpointerdown={beginRangeDrag}
                onpointerup={endRangeDrag}
                onpointercancel={endRangeDrag}
                oninput={(e) => updateBackgroundAlphaPct(parseNumber(e, 100), true)}
              />
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                class="small-num"
                value={bgAlphaPct}
                oninput={(e) => updateBackgroundAlphaPct(parseNumber(e, 100))}
              />
            </div>
          </label>
        </div>

        <div class="field-col">
          <div class="field-label-line">
            <span>Flex Grow (サイズ比率)</span>
            <button
              type="button"
              class="reset-btn"
              title={`Flex Grow をデフォルト値 (${defaults.flexGrow}) へ戻す`}
              onclick={() => editor.resetSelectedFlexGrowToDefault()}
            >
              デフォルトに戻す
            </button>
          </div>
          <div class="flex-row">
            <input
              type="range"
              min="0.5"
              max="6"
              step="0.1"
              value={Math.min(6, style.flexGrow)}
              onpointerdown={beginRangeDrag}
              onpointerup={endRangeDrag}
              onpointercancel={endRangeDrag}
              oninput={(e) =>
                applySelectedStyleFromInput({ flexGrow: Math.max(0.1, parseNumber(e, 1)) }, true)}
            />
            <input
              type="number"
              min="0.1"
              max="20"
              step="0.1"
              class="small-num"
              value={style.flexGrow}
              oninput={(e) =>
                editor.updateSelectedStyle({ flexGrow: Math.max(0.1, parseNumber(e, 1)) })}
            />
          </div>
        </div>
      </section>

      <!-- Typography -->
      <section class="group">
        <div class="section-head">
          <h3>テキスト装飾</h3>
          <button
            type="button"
            class="reset-btn"
            title="テキスト装飾を現在のデフォルト設定へ戻す"
            onclick={() => editor.resetSelectedTextStyleToDefault()}
          >
            デフォルトに戻す
          </button>
        </div>

        <label class="field-col">
          <span>フォント</span>
          <select
            value={textStyle.fontFamily}
            onchange={(e) =>
              editor.updateSelectedTextStyle({
                fontFamily: (e.currentTarget as HTMLSelectElement).value,
              })}
          >
            {#each FONT_OPTIONS as opt (opt.value)}
              <option value={opt.value}>{opt.label}</option>
            {/each}
          </select>
        </label>

        <div class="field-row">
          <label class="field-grow">
            <span>サイズ (px)</span>
            <input
              type="number"
              min="8"
              max="160"
              value={textStyle.fontSize}
              oninput={(e) =>
                editor.updateSelectedTextStyle({ fontSize: Math.max(8, parseNumber(e, 24)) })}
            />
          </label>
          <label class="color-field">
            <span>文字色</span>
            <input
              type="color"
              value={textStyle.color}
              oninput={(e) =>
                editor.updateSelectedTextStyle({
                  color: (e.currentTarget as HTMLInputElement).value,
                })}
            />
          </label>
        </div>

        <div class="field-row">
          <div class="btn-group">
            <button
              type="button"
              class="style-toggle"
              class:is-on={textStyle.bold}
              title="太字"
              onclick={() => editor.updateSelectedTextStyle({ bold: !textStyle.bold })}
            >
              <strong>B</strong>
            </button>
            <button
              type="button"
              class="style-toggle"
              class:is-on={textStyle.italic}
              title="斜体"
              onclick={() => editor.updateSelectedTextStyle({ italic: !textStyle.italic })}
            >
              <em>I</em>
            </button>
          </div>

          <div class="btn-group align-group">
            <button
              type="button"
              class="style-toggle"
              class:is-on={textStyle.textAlign === 'left'}
              onclick={() => setTextAlign('left')}
            >
              左
            </button>
            <button
              type="button"
              class="style-toggle"
              class:is-on={textStyle.textAlign === 'center'}
              onclick={() => setTextAlign('center')}
            >
              中央
            </button>
            <button
              type="button"
              class="style-toggle"
              class:is-on={textStyle.textAlign === 'right'}
              onclick={() => setTextAlign('right')}
            >
              右
            </button>
          </div>
        </div>
      </section>
    {:else if activeTab === 'tree'}
      <!-- Container Tree Outliner -->
      <section class="group tree-panel" aria-label="木構造ビューア">
        <div class="section-head">
          <h3>コンテナ木構造 (Outliner)</h3>
          <button
            type="button"
            class="reset-btn accent-inline-swap"
            disabled={!editor.canSwapSelected}
            title="Ctrl+クリックで2要素を選択して入れ替え (Alt+S)"
            onclick={() => editor.swapSelectedContainers()}
          >
            2要素を入替
          </button>
        </div>

        <p class="hint-text">
          クリックで選択 / Ctrl+クリックで複数選択 / ドラッグ＆ドロップで要素入れ替え
        </p>

        <div class="tree-outliner" role="tree" aria-label="コンテナ木構造">
          <TreeOutlinerNode
            {editor}
            node={editor.activeSlide.root}
            depth={0}
            isRoot={true}
            {draggingNodeId}
            onDragStartNode={(id) => (draggingNodeId = id)}
            onDragEndNode={() => (draggingNodeId = null)}
          />
        </div>
      </section>
    {:else}
      <!-- Full-Property Default Styles Tab -->
      <section class="defaults-full-panel" aria-label="新規コンテナのデフォルト設定">
        <div class="defaults-banner">
          <div>
            <span class="defaults-kicker">DEFAULT CONTAINER STYLE</span>
            <h3>新規コンテナのデフォルト設定</h3>
          </div>
          <button
            type="button"
            class="reset-btn"
            title="全デフォルト設定をアプリの初期値へ戻す"
            onclick={() => editor.resetDefaultsToFactory()}
          >
            初期値に戻す
          </button>
        </div>
        <p class="hint-text">
          新規生成される全コンテナと各「デフォルトに戻す」ボタンの基準値（JSON 保存対象）
        </p>

        <!-- Default Margin -->
        <section class="group">
          <div class="defaults-row-label">
            <span class="swatch-dot margin-dot" aria-hidden="true"></span>
            <h3>デフォルト Margin (px)</h3>
          </div>
          <div class="spacing-grid">
            <label>
              <span>上</span>
              <input
                type="number"
                min="0"
                aria-label="デフォルト Margin 上"
                value={defaults.margin.top}
                oninput={(e) => updateDefaultMargin('top', e)}
              />
            </label>
            <label>
              <span>右</span>
              <input
                type="number"
                min="0"
                aria-label="デフォルト Margin 右"
                value={defaults.margin.right}
                oninput={(e) => updateDefaultMargin('right', e)}
              />
            </label>
            <label>
              <span>下</span>
              <input
                type="number"
                min="0"
                aria-label="デフォルト Margin 下"
                value={defaults.margin.bottom}
                oninput={(e) => updateDefaultMargin('bottom', e)}
              />
            </label>
            <label>
              <span>左</span>
              <input
                type="number"
                min="0"
                aria-label="デフォルト Margin 左"
                value={defaults.margin.left}
                oninput={(e) => updateDefaultMargin('left', e)}
              />
            </label>
          </div>
        </section>

        <!-- Default Padding -->
        <section class="group">
          <div class="defaults-row-label">
            <span class="swatch-dot padding-dot" aria-hidden="true"></span>
            <h3>デフォルト Padding (px)</h3>
          </div>
          <div class="spacing-grid">
            <label>
              <span>上</span>
              <input
                type="number"
                min="0"
                aria-label="デフォルト Padding 上"
                value={defaults.padding.top}
                oninput={(e) => updateDefaultPadding('top', e)}
              />
            </label>
            <label>
              <span>右</span>
              <input
                type="number"
                min="0"
                aria-label="デフォルト Padding 右"
                value={defaults.padding.right}
                oninput={(e) => updateDefaultPadding('right', e)}
              />
            </label>
            <label>
              <span>下</span>
              <input
                type="number"
                min="0"
                aria-label="デフォルト Padding 下"
                value={defaults.padding.bottom}
                oninput={(e) => updateDefaultPadding('bottom', e)}
              />
            </label>
            <label>
              <span>左</span>
              <input
                type="number"
                min="0"
                aria-label="デフォルト Padding 左"
                value={defaults.padding.left}
                oninput={(e) => updateDefaultPadding('left', e)}
              />
            </label>
          </div>
        </section>

        <!-- Default Border & Radius -->
        <section class="group">
          <h3>デフォルト 枠線・角丸</h3>
          <div class="field-row">
            <label class="field-grow">
              <span>幅 (px)</span>
              <input
                type="number"
                min="0"
                max="32"
                aria-label="デフォルト枠線幅"
                value={defaults.borderWidth}
                oninput={(e) =>
                  editor.updateDefaults({ borderWidth: Math.max(0, parseNumber(e, 1)) })}
              />
            </label>
            <label class="field-grow">
              <span>スタイル</span>
              <select
                aria-label="デフォルト枠線スタイル"
                value={defaults.borderStyle}
                onchange={(e) =>
                  editor.updateDefaults({
                    borderStyle: (e.currentTarget as HTMLSelectElement).value as BorderStyle,
                  })}
              >
                {#each BORDER_STYLE_OPTIONS as opt (opt.value)}
                  <option value={opt.value}>{opt.label}</option>
                {/each}
              </select>
            </label>
            <label class="color-field">
              <span>色</span>
              <input
                type="color"
                aria-label="デフォルト枠線色"
                value={defaults.borderColor}
                oninput={(e) =>
                  editor.updateDefaults({
                    borderColor: (e.currentTarget as HTMLInputElement).value,
                  })}
              />
            </label>
          </div>

          <label class="field-col">
            <div class="field-label-line">
              <span>枠線アルファ</span>
              <span class="mono-val">{defBorderAlphaPct}%</span>
            </div>
            <div class="flex-row">
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={defBorderAlphaPct}
                oninput={(e) => updateDefaultBorderAlphaPct(parseNumber(e, 100))}
              />
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                class="small-num"
                aria-label="デフォルト枠線アルファ"
                value={defBorderAlphaPct}
                oninput={(e) => updateDefaultBorderAlphaPct(parseNumber(e, 100))}
              />
            </div>
          </label>

          <label class="field-col">
            <div class="field-label-line">
              <span>角丸 (px)</span>
              <span class="mono-val">{defaults.borderRadius}px</span>
            </div>
            <div class="flex-row">
              <input
                type="range"
                min="0"
                max="80"
                step="1"
                value={Math.min(80, defaults.borderRadius)}
                oninput={(e) =>
                  editor.updateDefaults({ borderRadius: Math.max(0, parseNumber(e, 0)) })}
              />
              <input
                type="number"
                min="0"
                max="360"
                step="1"
                class="small-num"
                aria-label="デフォルト角丸"
                value={defaults.borderRadius}
                oninput={(e) =>
                  editor.updateDefaults({ borderRadius: Math.max(0, parseNumber(e, 0)) })}
              />
            </div>
          </label>
        </section>

        <!-- Default Background & FlexGrow -->
        <section class="group">
          <h3>デフォルト 背景・比率</h3>
          <div class="field-row">
            <label class="color-field">
              <span>背景色</span>
              <input
                type="color"
                aria-label="デフォルト背景色"
                value={defBgPickerHex}
                oninput={(e) =>
                  editor.updateDefaults({
                    backgroundColor: (e.currentTarget as HTMLInputElement).value,
                    backgroundAlpha: defaults.backgroundAlpha <= 0 ? 1 : defaults.backgroundAlpha,
                  })}
              />
            </label>
            <label class="field-grow">
              <div class="field-label-line">
                <span>背景アルファ</span>
                <span class="mono-val">{defBgAlphaPct}%</span>
              </div>
              <div class="flex-row">
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={defBgAlphaPct}
                  oninput={(e) => updateDefaultBgAlphaPct(parseNumber(e, 100))}
                />
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  class="small-num"
                  aria-label="デフォルト背景アルファ"
                  value={defBgAlphaPct}
                  oninput={(e) => updateDefaultBgAlphaPct(parseNumber(e, 100))}
                />
              </div>
            </label>
          </div>

          <label class="field-col">
            <div class="field-label-line">
              <span>Flex Grow (比率)</span>
              <span class="mono-val">{defaults.flexGrow}</span>
            </div>
            <div class="flex-row">
              <input
                type="range"
                min="0.5"
                max="6"
                step="0.1"
                value={Math.min(6, defaults.flexGrow)}
                oninput={(e) =>
                  editor.updateDefaults({ flexGrow: Math.max(0.1, parseNumber(e, 1)) })}
              />
              <input
                type="number"
                min="0.1"
                max="20"
                step="0.1"
                class="small-num"
                aria-label="デフォルト Flex Grow"
                value={defaults.flexGrow}
                oninput={(e) =>
                  editor.updateDefaults({ flexGrow: Math.max(0.1, parseNumber(e, 1)) })}
              />
            </div>
          </label>
        </section>

        <!-- Default Typography -->
        <section class="group">
          <h3>デフォルト テキスト装飾</h3>
          <label class="field-col">
            <span>フォント</span>
            <select
              aria-label="デフォルトフォント"
              value={defaults.text.fontFamily}
              onchange={(e) =>
                editor.updateDefaults({
                  text: { fontFamily: (e.currentTarget as HTMLSelectElement).value },
                })}
            >
              {#each FONT_OPTIONS as opt (opt.value)}
                <option value={opt.value}>{opt.label}</option>
              {/each}
            </select>
          </label>

          <div class="field-row">
            <label class="field-grow">
              <span>サイズ (px)</span>
              <input
                type="number"
                min="8"
                max="160"
                aria-label="デフォルトフォントサイズ"
                value={defaults.text.fontSize}
                oninput={(e) =>
                  editor.updateDefaults({
                    text: { fontSize: Math.max(8, parseNumber(e, 28)) },
                  })}
              />
            </label>
            <label class="color-field">
              <span>文字色</span>
              <input
                type="color"
                aria-label="デフォルト文字色"
                value={defaults.text.color}
                oninput={(e) =>
                  editor.updateDefaults({
                    text: { color: (e.currentTarget as HTMLInputElement).value },
                  })}
              />
            </label>
          </div>

          <div class="field-row">
            <div class="btn-group">
              <button
                type="button"
                class="style-toggle"
                class:is-on={defaults.text.bold}
                aria-label="デフォルト太字"
                onclick={() => editor.updateDefaults({ text: { bold: !defaults.text.bold } })}
              >
                <strong>B</strong>
              </button>
              <button
                type="button"
                class="style-toggle"
                class:is-on={defaults.text.italic}
                aria-label="デフォルト斜体"
                onclick={() => editor.updateDefaults({ text: { italic: !defaults.text.italic } })}
              >
                <em>I</em>
              </button>
            </div>

            <div class="btn-group align-group">
              <button
                type="button"
                class="style-toggle"
                class:is-on={defaults.text.textAlign === 'left'}
                onclick={() => editor.updateDefaults({ text: { textAlign: 'left' } })}
              >
                左
              </button>
              <button
                type="button"
                class="style-toggle"
                class:is-on={defaults.text.textAlign === 'center'}
                onclick={() => editor.updateDefaults({ text: { textAlign: 'center' } })}
              >
                中央
              </button>
              <button
                type="button"
                class="style-toggle"
                class:is-on={defaults.text.textAlign === 'right'}
                onclick={() => editor.updateDefaults({ text: { textAlign: 'right' } })}
              >
                右
              </button>
            </div>
          </div>
        </section>
      </section>
    {/if}
  </div>
</aside>

<style>
  .inspector-pane {
    width: 312px;
    flex-shrink: 0;
    background: #f4f4f5;
    border-left: 1px solid #d4d4d8;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .pane-header {
    height: 42px;
    padding: 0 14px;
    border-bottom: 1px solid #e4e4e7;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-shrink: 0;
  }

  .pane-header h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    color: #27272a;
  }

  .node-badge {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 9999px;
    background: #e4e4e7;
    color: #27272a;
    border: 1px solid #d4d4d8;
    font-weight: 600;
  }

  .node-badge.is-multi {
    background: #18181b;
    color: #fafafa;
    border-color: #18181b;
  }

  .inspector-tabs {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
    padding: 6px 10px;
    background: #fafafa;
    border-bottom: 1px solid #d4d4d8;
    flex-shrink: 0;
  }

  .tab-btn {
    background: transparent;
    border: 1px solid transparent;
    color: #52525b;
    font-size: 11px;
    font-weight: 600;
    padding: 6px 4px;
    border-radius: 5px;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 0.12s ease, color 0.12s ease;
  }

  .tab-btn:hover {
    color: #18181b;
    background: #e4e4e7;
  }

  .tab-btn.is-active {
    background: #18181b;
    border-color: #18181b;
    color: #fafafa;
  }

  .inspector-body {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 12px 14px 28px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .quick-action-bar {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .swap-primary-btn {
    width: 100%;
    background: #18181b;
    border: 1px solid #18181b;
    color: #fafafa;
    font-size: 12px;
    font-weight: 600;
    padding: 7px 10px;
    border-radius: 5px;
    cursor: pointer;
  }

  .swap-primary-btn:hover {
    background: #27272a;
  }

  .reset-all-btn {
    width: 100%;
    background: #ffffff;
    border: 1px solid #d4d4d8;
    color: #27272a;
    font-size: 11px;
    font-weight: 600;
    padding: 6px 8px;
    border-radius: 5px;
    cursor: pointer;
  }

  .reset-all-btn:hover {
    background: #e4e4e7;
    color: #18181b;
    border-color: #a1a1aa;
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-bottom: 13px;
    border-bottom: 1px solid #e4e4e7;
  }

  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .group h3 {
    margin: 0;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #52525b;
  }

  .reset-btn {
    background: #ffffff;
    border: 1px solid #d4d4d8;
    color: #52525b;
    font-size: 10px;
    padding: 2px 6px;
    border-radius: 4px;
    cursor: pointer;
    white-space: nowrap;
  }

  .reset-btn:hover:not(:disabled) {
    background: #e4e4e7;
    color: #18181b;
    border-color: #a1a1aa;
  }

  .reset-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .reset-btn.accent-inline-swap:not(:disabled) {
    background: #18181b;
    border-color: #18181b;
    color: #fafafa;
  }

  .defaults-full-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .defaults-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    background: #ffffff;
    border: 1px solid #d4d4d8;
    border-radius: 6px;
  }

  .defaults-kicker {
    display: block;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #71717a;
  }

  .defaults-banner h3 {
    margin: 1px 0 0;
    font-size: 12px;
    font-weight: 700;
    color: #18181b;
  }

  .defaults-row-label {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .swatch-dot {
    width: 8px;
    height: 8px;
    border-radius: 9999px;
    flex-shrink: 0;
  }

  .margin-dot {
    background: #27272a;
  }

  .padding-dot {
    background: #71717a;
  }

  .hint-text {
    margin: 0;
    font-size: 10px;
    color: #71717a;
    line-height: 1.4;
  }

  .tree-panel {
    border-bottom: none;
    padding-bottom: 0;
  }

  .tree-outliner {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px;
    background: #ffffff;
    border: 1px solid #d4d4d8;
    border-radius: 6px;
  }

  .dir-grid {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 6px;
    align-items: center;
  }

  .dir-btn {
    background: #ffffff;
    border: 1px solid #d4d4d8;
    color: #18181b;
    font-size: 12px;
    font-weight: 600;
    padding: 6px 4px;
    border-radius: 5px;
    cursor: pointer;
  }

  .dir-btn:hover {
    background: #18181b;
    border-color: #18181b;
    color: #fafafa;
  }

  .dir-center {
    text-align: center;
    font-size: 10px;
    color: #71717a;
    font-weight: 700;
  }

  .spacing-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 11px;
    color: #3f3f46;
  }

  input[type='number'],
  select {
    width: 100%;
    background: #ffffff;
    border: 1px solid #d4d4d8;
    border-radius: 5px;
    color: #18181b;
    padding: 5px 6px;
    font-size: 12px;
  }

  input[type='number']:focus,
  select:focus {
    outline: none;
    border-color: #18181b;
  }

  input[type='range'] {
    accent-color: #18181b;
  }

  input[type='color'] {
    width: 40px;
    height: 30px;
    border: 1px solid #d4d4d8;
    border-radius: 5px;
    background: #ffffff;
    padding: 2px;
    cursor: pointer;
  }

  .field-row {
    display: flex;
    gap: 8px;
    align-items: flex-end;
  }

  .field-grow {
    flex: 1 1 auto;
    min-width: 0;
  }

  .field-col {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 11px;
    color: #3f3f46;
  }

  .field-label-line {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
  }

  .mono-val {
    font-family: monospace;
    color: #27272a;
  }

  .flex-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .flex-row input[type='range'] {
    flex: 1 1 auto;
    min-width: 0;
  }

  .small-num {
    width: 58px !important;
    flex-shrink: 0;
  }

  .style-toggle {
    background: #ffffff;
    border: 1px solid #d4d4d8;
    color: #3f3f46;
    border-radius: 5px;
    padding: 5px 10px;
    font-size: 12px;
    cursor: pointer;
  }

  .style-toggle:hover {
    background: #e4e4e7;
    color: #18181b;
  }

  .style-toggle.is-on {
    background: #18181b;
    border-color: #18181b;
    color: #fafafa;
  }

  .btn-group {
    display: flex;
    gap: 4px;
  }

  .align-group {
    flex: 1 1 auto;
    justify-content: flex-end;
  }

  .sr-only-file-input {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .image-status-badge {
    font-size: 10px;
    font-weight: 600;
    padding: 1px 7px;
    border-radius: 9999px;
    background: #e4e4e7;
    color: #18181b;
    border: 1px solid #d4d4d8;
  }

  .img-action-btn {
    flex: 1 1 0;
    background: #ffffff;
    border: 1px solid #d4d4d8;
    color: #18181b;
    font-size: 12px;
    font-weight: 600;
    padding: 6px 8px;
    border-radius: 5px;
    cursor: pointer;
    white-space: nowrap;
  }

  .img-action-btn.primary {
    background: #18181b;
    border-color: #18181b;
    color: #fafafa;
  }

  .img-action-btn.primary:hover {
    background: #27272a;
  }

  .img-action-btn.danger:hover:not(:disabled) {
    background: #fee2e2;
    border-color: #fca5a5;
    color: #991b1b;
  }

  .img-action-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .fit-group {
    width: 100%;
  }

  .fit-btn {
    flex: 1 1 0;
    text-align: center;
  }
</style>
