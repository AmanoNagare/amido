<script lang="ts">
  import { SLIDE_HEIGHT_PX, SLIDE_WIDTH_PX } from '../core/constants';
  import type { Deck } from '../core/types';
  import ContainerNode from './ContainerNode.svelte';

  interface Props {
    deck: Deck;
  }

  let { deck }: Props = $props();
</script>

<div class="print-slides-root" aria-hidden="true">
  {#each deck.slides as slide (slide.id)}
    <div
      class="print-slide-page"
      style={`width: ${SLIDE_WIDTH_PX}px; height: ${SLIDE_HEIGHT_PX}px;`}
    >
      <ContainerNode container={slide.root} readOnly={true} isRoot={true} />
    </div>
  {/each}
</div>

<style>
  .print-slides-root {
    display: none;
  }

  @media print {
    .print-slides-root {
      display: block !important;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }

    .print-slide-page {
      display: flex;
      flex-direction: row;
      position: relative;
      overflow: hidden;
      background: #ffffff;
      page-break-after: always;
      break-after: page;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .print-slide-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
  }
</style>
