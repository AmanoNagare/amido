<script lang="ts">
  import { onMount } from "svelte";

  type CanvasElement = {
    id: string;
    type: "text" | "shape";
    x: number;
    y: number;
    width: number;
    height: number;
    text: string;
    fill: string;
    color: string;
    fontSize: number;
    bold: boolean;
    radius: number;
  };

  type Slide = {
    id: string;
    name: string;
    background: string;
    elements: CanvasElement[];
  };

  const storageKey = "amido-presentation";
  const starterSlides: Slide[] = [
    {
      id: "slide-1",
      name: "Cover",
      background: "#f4f3ef",
      elements: [
        {
          id: "cover-kicker",
          type: "text",
          x: 74,
          y: 82,
          width: 265,
          height: 34,
          text: "STUDIO NOTES   /   01",
          fill: "transparent",
          color: "#cc6847",
          fontSize: 14,
          bold: true,
          radius: 0,
        },
        {
          id: "cover-title",
          type: "text",
          x: 72,
          y: 148,
          width: 550,
          height: 200,
          text: "Ideas made\ntangible.",
          fill: "transparent",
          color: "#222523",
          fontSize: 68,
          bold: true,
          radius: 0,
        },
        {
          id: "cover-copy",
          type: "text",
          x: 77,
          y: 390,
          width: 410,
          height: 54,
          text: "A little space to shape your next big thing.",
          fill: "transparent",
          color: "#777b75",
          fontSize: 18,
          bold: false,
          radius: 0,
        },
        {
          id: "cover-orbit",
          type: "shape",
          x: 665,
          y: 108,
          width: 225,
          height: 225,
          text: "",
          fill: "#d9e3d6",
          color: "#222523",
          fontSize: 18,
          bold: false,
          radius: 50,
        },
        {
          id: "cover-orbit-small",
          type: "shape",
          x: 749,
          y: 192,
          width: 60,
          height: 60,
          text: "",
          fill: "#cc6847",
          color: "#222523",
          fontSize: 18,
          bold: false,
          radius: 50,
        },
        {
          id: "cover-footer",
          type: "text",
          x: 800,
          y: 476,
          width: 110,
          height: 26,
          text: "AMIDO   © 24",
          fill: "transparent",
          color: "#777b75",
          fontSize: 11,
          bold: true,
          radius: 0,
        },
      ],
    },
    {
      id: "slide-2",
      name: "The idea",
      background: "#f4f3ef",
      elements: [
        {
          id: "idea-label",
          type: "text",
          x: 72,
          y: 68,
          width: 220,
          height: 28,
          text: "01   /   THE IDEA",
          fill: "transparent",
          color: "#cc6847",
          fontSize: 13,
          bold: true,
          radius: 0,
        },
        {
          id: "idea-title",
          type: "text",
          x: 72,
          y: 142,
          width: 650,
          height: 110,
          text: "Make room for\nbetter thinking.",
          fill: "transparent",
          color: "#222523",
          fontSize: 54,
          bold: true,
          radius: 0,
        },
        {
          id: "idea-card",
          type: "shape",
          x: 72,
          y: 330,
          width: 816,
          height: 120,
          text: "",
          fill: "#e5e9e1",
          color: "#222523",
          fontSize: 18,
          bold: false,
          radius: 3,
        },
        {
          id: "idea-copy",
          type: "text",
          x: 106,
          y: 361,
          width: 730,
          height: 62,
          text: "The best ideas need space to grow. Start simple, stay curious, and build with intention.",
          fill: "transparent",
          color: "#4b514c",
          fontSize: 19,
          bold: false,
          radius: 0,
        },
      ],
    },
    {
      id: "slide-3",
      name: "Thank you",
      background: "#28302b",
      elements: [
        {
          id: "thanks-title",
          type: "text",
          x: 76,
          y: 142,
          width: 620,
          height: 175,
          text: "Keep making\nthings matter.",
          fill: "transparent",
          color: "#f4f3ef",
          fontSize: 64,
          bold: true,
          radius: 0,
        },
        {
          id: "thanks-rule",
          type: "shape",
          x: 80,
          y: 355,
          width: 76,
          height: 5,
          text: "",
          fill: "#cc6847",
          color: "#222523",
          fontSize: 18,
          bold: false,
          radius: 1,
        },
        {
          id: "thanks-footer",
          type: "text",
          x: 80,
          y: 393,
          width: 420,
          height: 38,
          text: "AMIDO   /   A CANVAS FOR YOUR IDEAS",
          fill: "transparent",
          color: "#c5cbc4",
          fontSize: 13,
          bold: true,
          radius: 0,
        },
      ],
    },
  ];

  let slides = $state<Slide[]>(structuredClone(starterSlides));
  let activeSlideId = $state("slide-1");
  let selectedElementId = $state<string | null>("cover-title");
  let ready = $state(false);
  let saved = $state(true);
  let saveError = $state(false);
  let zoom = $state(100);
  let inspectorTab = $state<"design" | "arrange">("design");
  let drag: { id: string; x: number; y: number; pointerX: number; pointerY: number } | null =
    $state(null);

  let activeSlide = $derived(slides.find((slide) => slide.id === activeSlideId) ?? slides[0]);
  let selectedElement = $derived(
    activeSlide?.elements.find((element) => element.id === selectedElementId) ?? null,
  );

  onMount(() => {
    try {
      const savedProject = localStorage.getItem(storageKey);
      if (savedProject) {
        const parsed = JSON.parse(savedProject) as Slide[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          slides = parsed;
          activeSlideId = parsed[0].id;
          selectedElementId = null;
        }
      }
    } catch {
      saveError = true;
    }
    ready = true;
  });

  $effect(() => {
    if (!ready) return;
    const project = JSON.stringify(slides);
    saved = false;
    saveError = false;
    const timeout = window.setTimeout(() => {
      try {
        localStorage.setItem(storageKey, project);
        saved = true;
      } catch {
        saveError = true;
      }
    }, 350);
    return () => window.clearTimeout(timeout);
  });

  function updateElement(updates: Partial<CanvasElement>) {
    if (!selectedElement) return;
    Object.assign(selectedElement, updates);
    selectedElement.width = Math.max(20, Math.min(960, selectedElement.width));
    selectedElement.height = Math.max(20, Math.min(540, selectedElement.height));
    selectedElement.x = Math.max(0, Math.min(960 - selectedElement.width, selectedElement.x));
    selectedElement.y = Math.max(0, Math.min(540 - selectedElement.height, selectedElement.y));
  }

  function createId(prefix: string) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  function addElement(type: CanvasElement["type"]) {
    const count = activeSlide.elements.filter((element) => element.type === type).length + 1;
    const element: CanvasElement = {
      id: createId(type),
      type,
      x: 350 + count * 18,
      y: 195 + count * 18,
      width: type === "text" ? 300 : 180,
      height: type === "text" ? 72 : 130,
      text: type === "text" ? "Your text here" : "",
      fill: type === "text" ? "transparent" : "#d9e3d6",
      color: "#222523",
      fontSize: 30,
      bold: type === "text",
      radius: type === "shape" ? 8 : 0,
    };
    activeSlide.elements.push(element);
    selectedElementId = element.id;
  }

  function addSlide() {
    const slide: Slide = {
      id: createId("slide"),
      name: `New slide ${slides.length + 1}`,
      background: "#f4f3ef",
      elements: [],
    };
    slides.push(slide);
    activeSlideId = slide.id;
    selectedElementId = null;
  }

  function deleteSlide(id: string) {
    if (slides.length === 1) return;
    const index = slides.findIndex((slide) => slide.id === id);
    slides = slides.filter((slide) => slide.id !== id);
    if (activeSlideId === id) {
      activeSlideId = slides[Math.max(0, index - 1)].id;
      selectedElementId = null;
    }
  }

  function duplicateElement() {
    if (!selectedElement) return;
    const copy = { ...selectedElement, id: createId(selectedElement.type) };
    copy.x = Math.min(960 - copy.width, copy.x + 24);
    copy.y = Math.min(540 - copy.height, copy.y + 24);
    activeSlide.elements.push(copy);
    selectedElementId = copy.id;
  }

  function deleteSelected() {
    if (!selectedElementId) return;
    activeSlide.elements = activeSlide.elements.filter(
      (element) => element.id !== selectedElementId,
    );
    selectedElementId = null;
  }

  function startDrag(event: PointerEvent, element: CanvasElement) {
    event.preventDefault();
    event.stopPropagation();
    selectedElementId = element.id;
    const canvas = (event.currentTarget as HTMLElement).parentElement;
    const bounds = canvas?.getBoundingClientRect();
    if (!bounds) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = {
      id: element.id,
      x: element.x,
      y: element.y,
      pointerX: event.clientX,
      pointerY: event.clientY,
    };
  }

  function moveElement(event: PointerEvent) {
    if (!drag) return;
    const canvas = event.currentTarget as HTMLElement;
    const bounds = canvas.getBoundingClientRect();
    const element = activeSlide.elements.find((item) => item.id === drag?.id);
    if (!element) return;
    const dx = ((event.clientX - drag.pointerX) / bounds.width) * 960;
    const dy = ((event.clientY - drag.pointerY) / bounds.height) * 540;
    element.x = Math.round(Math.max(0, Math.min(960 - element.width, drag.x + dx)));
    element.y = Math.round(Math.max(0, Math.min(540 - element.height, drag.y + dy)));
  }

  function exportProject() {
    const file = new Blob([JSON.stringify(slides, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "amido-presentation.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleKeydown(event: KeyboardEvent) {
    if ((event.key === "Backspace" || event.key === "Delete") && selectedElementId) {
      const target = event.target as HTMLElement;
      if (target.isContentEditable || ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
      event.preventDefault();
      deleteSelected();
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") {
      event.preventDefault();
      duplicateElement();
    }
  }
</script>

<svelte:head>
  <title>Amido — Presentation editor</title>
  <meta
    name="description"
    content="A calm, box-model-based canvas for shaping your next presentation."
  />
</svelte:head>

<svelte:window onkeydown={handleKeydown} />

<div class="app-shell">
  <header class="topbar">
    <a class="brand" href="/" aria-label="Amido home">
      <span class="brand-mark">a</span>
      <span>amido</span>
    </a>
    <div class="project-name">
      <strong>Untitled presentation</strong>
      <span class:saved class:error={saveError}>
        {saveError ? "Save unavailable" : saved ? "All changes saved" : "Saving…"}
      </span>
    </div>
    <div class="top-actions">
      <button class="share-button" onclick={exportProject} title="Export presentation as JSON">
        <svg viewBox="0 0 20 20" aria-hidden="true"
          ><path d="M10 13V3m0 0L6.5 6.5M10 3l3.5 3.5M4 11v5h12v-5" /></svg
        >
        Export
      </button>
      <button class="avatar" aria-label="Account">A</button>
    </div>
  </header>

  <nav class="toolrail" aria-label="Editor tools">
    <button class="tool-button active" aria-label="Select tool" title="Select">
      <svg viewBox="0 0 24 24" aria-hidden="true"
        ><path d="m6 3 12 10-6 .7-3.1 5.3L6 3Z" /></svg
      >
    </button>
    <span class="tool-divider"></span>
    <button
      class="tool-button"
      aria-label="Add text"
      title="Add text"
      onclick={() => addElement("text")}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"
        ><path d="M4 6V4h16v2M12 4v16m-4 0h8" /></svg
      >
    </button>
    <button
      class="tool-button"
      aria-label="Add shape"
      title="Add shape"
      onclick={() => addElement("shape")}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"
        ><rect x="5" y="5" width="14" height="14" rx="2" /></svg
      >
    </button>
  </nav>

  <aside class="slides-panel">
    <div class="panel-heading">
      <span>Pages</span>
      <button class="icon-button" aria-label="Add slide" title="Add slide" onclick={addSlide}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
      </button>
    </div>
    <div class="slide-list">
      {#each slides as slide, index (slide.id)}
        <div class="slide-row">
          <button
            class:current={slide.id === activeSlideId}
            class="slide-card"
            onclick={() => {
              activeSlideId = slide.id;
              selectedElementId = null;
            }}
            aria-label={`Select slide ${index + 1}: ${slide.name}`}
          >
            <span class="slide-number">{String(index + 1).padStart(2, "0")}</span>
            <span class="slide-preview" style:background={slide.background}>
              {#each slide.elements.slice(0, 5) as element (element.id)}
                {#if element.type === "text"}
                  <span
                    class="preview-text"
                    style:left={`${(element.x / 960) * 100}%`}
                    style:top={`${(element.y / 540) * 100}%`}
                    style:width={`${(element.width / 960) * 100}%`}
                    style:height={`${(element.height / 540) * 100}%`}
                    style:color={element.color}
                    style:font-size={`${Math.max(2, element.fontSize / 8)}px`}
                    style:font-weight={element.bold ? "700" : "400"}>{element.text}</span
                  >
                {:else}
                  <span
                    class="preview-shape"
                    style:left={`${(element.x / 960) * 100}%`}
                    style:top={`${(element.y / 540) * 100}%`}
                    style:width={`${(element.width / 960) * 100}%`}
                    style:height={`${(element.height / 540) * 100}%`}
                    style:background={element.fill}
                    style:border-radius={`${element.radius / 4}px`}
                  ></span>
                {/if}
              {/each}
            </span>
            <span class="slide-name">{slide.name}</span>
          </button>
          {#if slides.length > 1}
            <button
              class="slide-delete"
              aria-label={`Delete ${slide.name}`}
              title="Delete slide"
              onclick={(event) => {
                event.stopPropagation();
                deleteSlide(slide.id);
              }}
            >×</button>
          {/if}
        </div>
      {/each}
    </div>
    <button class="new-slide" onclick={addSlide}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
      New page
    </button>
    <div class="panel-footnote">
      <span class="footnote-dot"></span>
      <span>Saved on this device</span>
    </div>
  </aside>

  <main class="workspace">
    <div class="workspace-toolbar">
      <div class="breadcrumb">
        <span>Presentation</span>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
        <strong>{activeSlide?.name}</strong>
      </div>
      <div class="canvas-actions">
        <span class="canvas-size">16:9</span>
        <span class="toolbar-separator"></span>
        <button
          class="zoom-button"
          aria-label="Zoom out"
          onclick={() => (zoom = Math.max(50, zoom - 10))}>−</button
        >
        <span class="zoom-label">{zoom}%</span>
        <button
          class="zoom-button"
          aria-label="Zoom in"
          onclick={() => (zoom = Math.min(120, zoom + 10))}>+</button
        >
      </div>
    </div>
    <section class="canvas-area" aria-label="Slide canvas">
      <div class="canvas-wrap" style={`width: min(${zoom}%, 960px)`}>
        <div
          class="canvas"
          style:background={activeSlide?.background}
          onpointermove={moveElement}
          onpointerup={() => (drag = null)}
          onpointercancel={() => (drag = null)}
          onpointerdown={() => (selectedElementId = null)}
          role="application"
          aria-label="Presentation slide. Select and drag elements to arrange them."
        >
          {#each activeSlide?.elements ?? [] as element (element.id)}
            <button
              class:chosen={selectedElementId === element.id}
              class="canvas-element"
              class:text-element={element.type === "text"}
              class:shape-element={element.type === "shape"}
              style:left={`${(element.x / 960) * 100}%`}
              style:top={`${(element.y / 540) * 100}%`}
              style:width={`${(element.width / 960) * 100}%`}
              style:height={`${(element.height / 540) * 100}%`}
              style:background={element.type === "shape" ? element.fill : "transparent"}
              style:color={element.color}
              style:font-size={`${element.fontSize}px`}
              style:font-weight={element.bold ? "700" : "400"}
              style:border-radius={`${element.radius}px`}
              aria-label={`${element.type === "text" ? "Text" : "Shape"} element${element.text ? `: ${element.text.replace(/\n/g, " ")}` : ""}`}
              onclick={(event) => {
                event.stopPropagation();
                selectedElementId = element.id;
              }}
              onpointerdown={(event) => startDrag(event, element)}
            >{#if element.type === "text"}{element.text}{/if}</button>
          {/each}
        </div>
      </div>
      <div class="canvas-caption">
        <span><kbd>Click</kbd> an element to edit</span>
        <span><kbd>Drag</kbd> to arrange</span>
        <span><kbd>⌘ D</kbd> to duplicate</span>
      </div>
    </section>
  </main>

  <aside class="inspector">
    <div class="inspector-tabs">
      <button
        class:selected={inspectorTab === "design"}
        class="inspector-tab"
        onclick={() => (inspectorTab = "design")}>Design</button
      >
      <button
        class:selected={inspectorTab === "arrange"}
        class="inspector-tab"
        onclick={() => (inspectorTab = "arrange")}>Arrange</button
      >
    </div>
    {#if selectedElement}
      {#if inspectorTab === "design"}
        <section class="inspector-section">
          <div class="section-title">
            <div>
              <span class="eyebrow">{selectedElement.type === "text" ? "Typography" : "Appearance"}</span>
              <h2>{selectedElement.type === "text" ? "Text" : "Shape"}</h2>
            </div>
            <div class="element-actions">
              <button class="icon-button" aria-label="Duplicate element" title="Duplicate" onclick={duplicateElement}>
                <svg viewBox="0 0 20 20" aria-hidden="true"
                  ><rect x="7" y="4" width="9" height="11" rx="1.5" /><path d="M12 16v1H4V7h1" /></svg
                >
              </button>
              <button class="icon-button danger" aria-label="Delete element" title="Delete" onclick={deleteSelected}>
                <svg viewBox="0 0 20 20" aria-hidden="true"
                  ><path d="M4.5 6h11M8 6V4h4v2m2 0-.6 10H6.6L6 6m2.5 3v4m3-4v4" /></svg
                >
              </button>
            </div>
          </div>
          {#if selectedElement.type === "text"}
            <label class="field-label" for="element-text">Content</label>
            <textarea
              id="element-text"
              rows="3"
              value={selectedElement.text}
              oninput={(event) => updateElement({ text: event.currentTarget.value })}
            ></textarea>
            <div class="field-row">
              <label class="field-label" for="font-size">Size</label>
              <div class="number-field">
                <input
                  id="font-size"
                  type="number"
                  min="8"
                  max="120"
                  value={selectedElement.fontSize}
                  oninput={(event) => updateElement({ fontSize: Number(event.currentTarget.value) || 8 })}
                />
                <span>px</span>
              </div>
            </div>
            <div class="field-row">
              <span class="field-label">Style</span>
              <button
                class:pressed={selectedElement.bold}
                class="format-button"
                aria-pressed={selectedElement.bold}
                onclick={() => updateElement({ bold: !selectedElement.bold })}
              ><strong>B</strong> <span>Bold</span></button>
            </div>
          {/if}
          <div class="field-row color-field">
            <label class="field-label" for="element-color">{selectedElement.type === "text" ? "Text color" : "Fill color"}</label>
            <div class="color-picker">
              <input
                id="element-color"
                type="color"
                value={selectedElement.type === "text" ? selectedElement.color : selectedElement.fill}
                oninput={(event) =>
                  selectedElement.type === "text"
                    ? updateElement({ color: event.currentTarget.value })
                    : updateElement({ fill: event.currentTarget.value })}
              />
              <span>{selectedElement.type === "text" ? selectedElement.color : selectedElement.fill}</span>
            </div>
          </div>
          {#if selectedElement.type === "shape"}
            <div class="field-row">
              <label class="field-label" for="corner-radius">Corners</label>
              <div class="number-field">
                <input
                  id="corner-radius"
                  type="number"
                  min="0"
                  max="100"
                  value={selectedElement.radius}
                  oninput={(event) => updateElement({ radius: Number(event.currentTarget.value) || 0 })}
                />
                <span>px</span>
              </div>
            </div>
          {/if}
        </section>
      {:else}
        <section class="inspector-section">
          <div class="section-title compact">
            <div>
              <span class="eyebrow">Box model</span>
              <h2>Position & size</h2>
            </div>
          </div>
          <div class="box-grid">
            <label>
              <span>X</span>
              <input type="number" min="0" max={960 - selectedElement.width} value={selectedElement.x} oninput={(event) => updateElement({ x: Math.max(0, Number(event.currentTarget.value) || 0) })} />
            </label>
            <label>
              <span>Y</span>
              <input type="number" min="0" max={540 - selectedElement.height} value={selectedElement.y} oninput={(event) => updateElement({ y: Math.max(0, Number(event.currentTarget.value) || 0) })} />
            </label>
            <label>
              <span>W</span>
              <input type="number" min="20" max={960 - selectedElement.x} value={selectedElement.width} oninput={(event) => updateElement({ width: Math.max(20, Number(event.currentTarget.value) || 20) })} />
            </label>
            <label>
              <span>H</span>
              <input type="number" min="20" max={540 - selectedElement.y} value={selectedElement.height} oninput={(event) => updateElement({ height: Math.max(20, Number(event.currentTarget.value) || 20) })} />
            </label>
          </div>
          <p class="helper-text">Measurements are in pixels on a 960 × 540 slide.</p>
        </section>
      {/if}
    {:else}
      {#if inspectorTab === "design"}
        <section class="inspector-section">
          <div class="section-title compact">
            <div>
              <span class="eyebrow">Slide settings</span>
              <h2>Background</h2>
            </div>
          </div>
          <div class="field-row color-field">
            <label class="field-label" for="slide-background">Canvas color</label>
            <div class="color-picker">
              <input
                id="slide-background"
                type="color"
                value={activeSlide?.background ?? "#f4f3ef"}
                oninput={(event) => (activeSlide.background = event.currentTarget.value)}
              />
              <span>{activeSlide?.background}</span>
            </div>
          </div>
        </section>
      {/if}
      <div class="inspector-empty">
        <span class="empty-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v14H5zM8 9h8M8 12h5" /></svg>
        </span>
        <strong>Select an element</strong>
        <span>
          {inspectorTab === "design"
            ? "Choose an object on the canvas to edit its style."
            : "Choose an object on the canvas to edit its box dimensions."}
        </span>
      </div>
    {/if}
    <div class="inspector-footer">
      <span class="shortcut-key">⌫</span>
      <span>Delete selected element</span>
    </div>
  </aside>
</div>

<style>
  :global(*) {
    box-sizing: border-box;
  }

  :global(html),
  :global(body) {
    margin: 0;
    width: 100%;
    min-width: 720px;
    min-height: 100%;
    background: #f7f8f6;
    color: #252a26;
    font-family:
      "Inter", "Avenir Next", Avenir, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    font-size: 13px;
    -webkit-font-smoothing: antialiased;
  }

  :global(button),
  :global(input),
  :global(textarea) {
    font: inherit;
  }

  :global(button) {
    color: inherit;
  }

  .app-shell {
    display: grid;
    width: 100%;
    height: 100vh;
    min-height: 620px;
    grid-template: 62px minmax(0, 1fr) / 58px 214px minmax(420px, 1fr) 270px;
    overflow: hidden;
  }

  .topbar {
    z-index: 3;
    display: flex;
    grid-column: 1 / -1;
    align-items: center;
    border-bottom: 1px solid #e8ebe6;
    background: #fff;
  }

  .brand {
    display: flex;
    width: 272px;
    height: 100%;
    align-items: center;
    gap: 10px;
    padding-left: 20px;
    color: #242a25;
    font-size: 16px;
    font-weight: 750;
    letter-spacing: -0.5px;
    text-decoration: none;
  }

  .brand-mark {
    display: grid;
    width: 27px;
    height: 27px;
    place-items: center;
    border-radius: 9px;
    background: #d3e2d4;
    color: #365b43;
    font-family: Georgia, serif;
    font-size: 20px;
    font-style: italic;
    font-weight: 700;
  }

  .project-name {
    display: flex;
    align-items: center;
    gap: 12px;
    color: #343a35;
  }

  .project-name strong {
    font-size: 13px;
    font-weight: 600;
  }

  .project-name span {
    color: #a0a69f;
    font-size: 11px;
  }

  .project-name span::before {
    display: inline-block;
    width: 5px;
    height: 5px;
    margin: 0 6px 1px 0;
    border-radius: 50%;
    background: #d7a65a;
    content: "";
  }

  .project-name span.saved::before {
    background: #6da57c;
  }

  .project-name span.error {
    color: #b94a3b;
  }

  .project-name span.error::before {
    background: #b94a3b;
  }

  .top-actions {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-left: auto;
    padding: 0 20px;
  }

  .share-button {
    display: flex;
    height: 34px;
    align-items: center;
    gap: 8px;
    padding: 0 13px;
    border: 1px solid #dfe4de;
    border-radius: 7px;
    background: #fff;
    cursor: pointer;
    font-size: 12px;
    font-weight: 600;
    transition: background 120ms ease, border-color 120ms ease;
  }

  .share-button:hover {
    border-color: #bac8bb;
    background: #f7faf6;
  }

  .share-button svg,
  .tool-button svg,
  .icon-button svg,
  .new-slide svg,
  .breadcrumb svg,
  .inspector-empty svg {
    width: 17px;
    height: 17px;
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.7;
  }

  .share-button svg {
    width: 15px;
    height: 15px;
  }

  .avatar {
    width: 29px;
    height: 29px;
    border: 0;
    border-radius: 50%;
    background: #d9e5d8;
    color: #3e6047;
    cursor: pointer;
    font-size: 11px;
    font-weight: 700;
  }

  .toolrail {
    display: flex;
    grid-column: 1;
    grid-row: 2;
    align-items: center;
    flex-direction: column;
    gap: 9px;
    padding-top: 17px;
    border-right: 1px solid #e8ebe6;
    background: #fff;
  }

  .tool-button,
  .icon-button {
    display: grid;
    width: 34px;
    height: 34px;
    place-items: center;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: #68716a;
    cursor: pointer;
    transition: color 120ms ease, background 120ms ease;
  }

  .tool-button:hover,
  .icon-button:hover {
    background: #f0f3ef;
    color: #303b32;
  }

  .tool-button.active {
    background: #e7f0e7;
    color: #467153;
  }

  .tool-divider {
    width: 23px;
    height: 1px;
    margin: 2px 0;
    background: #e8ebe6;
  }

  .slides-panel {
    position: relative;
    display: flex;
    grid-column: 2;
    grid-row: 2;
    flex-direction: column;
    border-right: 1px solid #e8ebe6;
    background: #fff;
  }

  .panel-heading {
    display: flex;
    height: 54px;
    align-items: center;
    justify-content: space-between;
    padding: 0 14px 0 17px;
    color: #353b36;
    font-size: 12px;
    font-weight: 650;
  }

  .panel-heading .icon-button {
    width: 26px;
    height: 26px;
  }

  .panel-heading .icon-button svg {
    width: 15px;
    height: 15px;
  }

  .slide-list {
    display: flex;
    flex-direction: column;
    gap: 13px;
    overflow-y: auto;
    padding: 3px 13px 15px;
  }

  .slide-row {
    position: relative;
  }

  .slide-card {
    display: block;
    width: 100%;
    padding: 4px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    text-align: left;
  }

  .slide-card.current {
    border-color: #8db194;
    background: #f6f9f5;
    box-shadow: 0 0 0 1px #8db194;
  }

  .slide-number {
    display: block;
    margin: 0 0 5px 1px;
    color: #919990;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .slide-preview {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border: 1px solid rgb(45 52 46 / 8%);
    border-radius: 3px;
  }

  .preview-text,
  .preview-shape {
    position: absolute;
    display: block;
    overflow: hidden;
    line-height: 1.05;
    white-space: pre-line;
  }

  .preview-shape {
    opacity: 0.95;
  }

  .slide-name {
    display: block;
    overflow: hidden;
    margin: 6px 1px 0;
    color: #505750;
    font-size: 11px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .slide-delete {
    position: absolute;
    top: 0;
    right: 0;
    z-index: 1;
    display: none;
    width: 21px;
    height: 21px;
    border: 1px solid #e6e9e4;
    border-radius: 6px;
    background: #fff;
    color: #737b73;
    cursor: pointer;
    font-size: 16px;
    line-height: 16px;
  }

  .slide-row:hover .slide-delete,
  .slide-row:focus-within .slide-delete {
    display: block;
  }

  .slide-delete:hover {
    color: #b94a3b;
  }

  .new-slide {
    display: flex;
    height: 35px;
    align-items: center;
    gap: 9px;
    margin: 0 17px;
    padding: 0 7px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #69716a;
    cursor: pointer;
    font-size: 11px;
    text-align: left;
  }

  .new-slide:hover {
    background: #f2f5f1;
    color: #477354;
  }

  .new-slide svg {
    width: 15px;
    height: 15px;
  }

  .panel-footnote {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-top: auto;
    padding: 16px 15px;
    color: #929991;
    font-size: 10px;
  }

  .footnote-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #78a981;
  }

  .workspace {
    display: flex;
    min-width: 0;
    grid-column: 3;
    grid-row: 2;
    flex-direction: column;
    background: #f7f8f6;
  }

  .workspace-toolbar {
    display: flex;
    height: 54px;
    flex: 0 0 54px;
    align-items: center;
    justify-content: space-between;
    padding: 0 21px;
    border-bottom: 1px solid #e9ece8;
  }

  .breadcrumb,
  .canvas-actions {
    display: flex;
    align-items: center;
  }

  .breadcrumb {
    gap: 10px;
    color: #939a92;
    font-size: 11px;
  }

  .breadcrumb svg {
    width: 12px;
    height: 12px;
    color: #b3b9b2;
  }

  .breadcrumb strong {
    color: #4a514b;
    font-weight: 600;
  }

  .canvas-actions {
    gap: 10px;
    color: #687069;
  }

  .canvas-size {
    padding: 4px 7px;
    border-radius: 4px;
    background: #eef0ed;
    color: #7b827a;
    font-size: 10px;
  }

  .toolbar-separator {
    width: 1px;
    height: 17px;
    margin: 0 2px;
    background: #e0e4de;
  }

  .zoom-button {
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: #687069;
    cursor: pointer;
    font-size: 17px;
    line-height: 20px;
  }

  .zoom-button:hover {
    background: #e9ede8;
  }

  .zoom-label {
    min-width: 34px;
    color: #5f665f;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  .canvas-area {
    display: flex;
    min-height: 0;
    flex: 1;
    align-items: center;
    flex-direction: column;
    justify-content: center;
    padding: 36px;
    background-image: radial-gradient(#dfe3dd 0.7px, transparent 0.7px);
    background-position: -5px -5px;
    background-size: 16px 16px;
  }

  .canvas-wrap {
    max-width: 100%;
    flex: 0 0 auto;
    filter: drop-shadow(0 13px 28px rgb(34 42 35 / 11%));
    transition: width 150ms ease;
  }

  .canvas {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    user-select: none;
  }

  .canvas-element {
    position: absolute;
    display: block;
    margin: 0;
    padding: 0;
    overflow: hidden;
    border: 1px solid transparent;
    background: transparent;
    cursor: move;
    line-height: 1.12;
    text-align: left;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .canvas-element.text-element {
    display: flex;
    align-items: flex-start;
    flex-direction: column;
    justify-content: flex-start;
  }

  .canvas-element.chosen {
    border: 1px solid #58966b;
    outline: 1px solid rgb(88 150 107 / 18%);
    outline-offset: 2px;
  }

  .canvas-element.chosen::after {
    position: absolute;
    right: -4px;
    bottom: -4px;
    width: 7px;
    height: 7px;
    border: 1px solid white;
    border-radius: 2px;
    background: #58966b;
    content: "";
  }

  .canvas-caption {
    display: flex;
    gap: 21px;
    margin-top: 20px;
    color: #989f97;
    font-size: 10px;
  }

  kbd,
  .shortcut-key {
    padding: 2px 4px;
    border: 1px solid #e2e5e0;
    border-radius: 3px;
    background: #fff;
    color: #707870;
    font-family: inherit;
    font-size: 9px;
  }

  .inspector {
    display: flex;
    grid-column: 4;
    grid-row: 2;
    flex-direction: column;
    border-left: 1px solid #e8ebe6;
    background: #fff;
  }

  .inspector-tabs {
    display: flex;
    height: 54px;
    flex: 0 0 54px;
    align-items: stretch;
    gap: 22px;
    padding: 0 18px;
    border-bottom: 1px solid #e9ece8;
  }

  .inspector-tab {
    position: relative;
    padding: 0 1px;
    border: 0;
    background: transparent;
    color: #989e97;
    cursor: pointer;
    font-size: 11px;
  }

  .inspector-tab.selected {
    color: #343b35;
    font-weight: 650;
  }

  .inspector-tab.selected::after {
    position: absolute;
    right: 0;
    bottom: -1px;
    left: 0;
    height: 2px;
    background: #568362;
    content: "";
  }

  .inspector-section {
    padding: 20px 17px 19px;
    border-bottom: 1px solid #edf0ec;
  }

  .section-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 20px;
  }

  .section-title.compact {
    margin-bottom: 19px;
  }

  .eyebrow {
    color: #98a098;
    font-size: 9px;
    font-weight: 650;
    letter-spacing: 0.8px;
    text-transform: uppercase;
  }

  .section-title h2 {
    margin: 4px 0 0;
    color: #343a35;
    font-size: 13px;
    font-weight: 650;
  }

  .element-actions {
    display: flex;
    gap: 3px;
  }

  .element-actions .icon-button {
    width: 27px;
    height: 27px;
  }

  .element-actions .icon-button svg {
    width: 15px;
    height: 15px;
  }

  .icon-button.danger:hover {
    background: #fff0ed;
    color: #b94a3b;
  }

  .field-label {
    display: block;
    margin: 0 0 8px;
    color: #686f68;
    font-size: 10px;
    font-weight: 550;
  }

  textarea {
    display: block;
    width: 100%;
    min-height: 69px;
    resize: vertical;
    padding: 9px 10px;
    border: 1px solid #e1e5df;
    border-radius: 6px;
    outline: 0;
    background: #fff;
    color: #3b423c;
    font-size: 11px;
    line-height: 1.5;
  }

  textarea:focus,
  .number-field:focus-within,
  .box-grid input:focus {
    border-color: #83aa8b;
    box-shadow: 0 0 0 2px rgb(111 157 120 / 12%);
  }

  .field-row {
    display: flex;
    min-height: 33px;
    align-items: center;
    justify-content: space-between;
    margin-top: 14px;
  }

  .field-row .field-label {
    margin: 0;
  }

  .number-field {
    display: flex;
    width: 90px;
    height: 30px;
    align-items: center;
    border: 1px solid #e1e5df;
    border-radius: 5px;
    background: #fff;
  }

  .number-field input {
    width: 100%;
    min-width: 0;
    height: 100%;
    padding: 0 0 0 9px;
    border: 0;
    outline: 0;
    background: transparent;
    color: #4b524c;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  .number-field span {
    padding-right: 8px;
    color: #a2a8a1;
    font-size: 9px;
  }

  .format-button {
    display: flex;
    width: 90px;
    height: 30px;
    align-items: center;
    gap: 8px;
    padding: 0 9px;
    border: 1px solid #e1e5df;
    border-radius: 5px;
    background: #fff;
    color: #666e67;
    cursor: pointer;
    font-size: 10px;
  }

  .format-button strong {
    font-family: Georgia, serif;
    font-size: 13px;
  }

  .format-button.pressed {
    border-color: #c9d9c9;
    background: #f0f6ef;
    color: #467153;
  }

  .color-picker {
    display: flex;
    width: 125px;
    height: 31px;
    align-items: center;
    gap: 8px;
    padding: 0 7px;
    border: 1px solid #e1e5df;
    border-radius: 5px;
    color: #747b74;
    font-size: 9px;
    text-transform: uppercase;
  }

  .color-picker input {
    width: 19px;
    height: 19px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: transparent;
    cursor: pointer;
  }

  .color-picker input::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  .color-picker input::-webkit-color-swatch {
    border: 1px solid rgb(0 0 0 / 10%);
    border-radius: 4px;
  }

  .box-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px 9px;
  }

  .box-grid label {
    display: flex;
    height: 32px;
    align-items: center;
    gap: 8px;
    padding: 0 8px;
    border: 1px solid #e1e5df;
    border-radius: 5px;
    color: #929991;
    font-size: 10px;
  }

  .box-grid input {
    width: 100%;
    min-width: 0;
    padding: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: #4b524c;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
  }

  .helper-text {
    margin: 12px 0 0;
    color: #a1a7a0;
    font-size: 9px;
    line-height: 1.5;
  }

  .inspector-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 9px;
    padding: 34px 25px;
    color: #a0a69f;
    text-align: center;
  }

  .inspector-empty strong {
    color: #69716a;
    font-size: 11px;
    font-weight: 600;
  }

  .inspector-empty > span:last-child {
    font-size: 10px;
    line-height: 1.5;
  }

  .empty-icon {
    display: grid;
    width: 36px;
    height: 36px;
    place-items: center;
    border-radius: 10px;
    background: #f1f5f0;
    color: #72927a;
  }

  .inspector-empty svg {
    width: 19px;
    height: 19px;
  }

  .inspector-footer {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: auto;
    padding: 14px 18px;
    border-top: 1px solid #edf0ec;
    color: #a1a69f;
    font-size: 9px;
  }

  .shortcut-key {
    display: grid;
    min-width: 19px;
    height: 18px;
    place-items: center;
    font-size: 10px;
  }

  @media (max-width: 1050px) {
    .app-shell {
      grid-template-columns: 52px 180px minmax(350px, 1fr) 240px;
    }

    .brand {
      width: 232px;
    }

    .canvas-area {
      padding: 26px 18px;
    }
  }
</style>
