import { SLIDE_HEIGHT_PX, SLIDE_WIDTH_PX } from './constants';
import type {
  BoxSide,
  BoxSpacing,
  ComputedNodeLayout,
  Container,
  Rect,
  SpacingSnapshotEntry,
  TextStyle,
} from './types';

function parseHexRgb(cssColor: string): [number, number, number] | null {
  const trimmed = cssColor.trim();
  const hex = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return [
      parseInt(hex[0] + hex[0], 16),
      parseInt(hex[1] + hex[1], 16),
      parseInt(hex[2] + hex[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }
  return null;
}

export function colorWithAlphaToCss(cssColor: string, alpha: number): string {
  const trimmed = cssColor.trim();
  const clampedAlpha = Number.isFinite(alpha)
    ? Math.round(Math.min(1, Math.max(0, alpha)) * 1000) / 1000
    : 1;

  if (!trimmed || trimmed.toLowerCase() === 'transparent' || clampedAlpha <= 0) {
    return 'transparent';
  }
  if (clampedAlpha >= 1) {
    return trimmed;
  }
  const rgb = parseHexRgb(trimmed);
  if (!rgb) {
    return trimmed;
  }
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clampedAlpha})`;
}

export interface ContainerInlineStyleOptions {
  /**
   * When true, `flexGrow` is owned by an outer flex slot wrapper so that
   * this container's `margin` shrinks strictly inside its allocated slot
   * without shifting opposite edges or neighboring siblings.
   */
  managedBySlot?: boolean;
}

export function buildSlotInlineStyle(container: Container): string {
  const flexGrow =
    Number.isFinite(container.style.flexGrow) && container.style.flexGrow > 0
      ? container.style.flexGrow
      : 1;

  return [
    'display: flex',
    'flex-direction: row',
    `flex-grow: ${flexGrow}`,
    'flex-shrink: 1',
    'flex-basis: 0',
    'min-width: 0',
    'min-height: 0',
  ].join('; ');
}

export function buildContainerInlineStyle(
  container: Container,
  options?: ContainerInlineStyleOptions,
): string {
  const {
    margin,
    padding,
    borderWidth,
    borderColor,
    borderStyle,
    borderRadius,
    borderAlpha,
    backgroundColor,
    backgroundAlpha,
    flexGrow,
  } = container.style;

  const resolvedBorderColor = colorWithAlphaToCss(borderColor, borderAlpha);
  const resolvedBgColor = colorWithAlphaToCss(backgroundColor, backgroundAlpha);
  const borderRule =
    borderWidth > 0 && borderStyle !== 'none'
      ? `${borderWidth}px ${borderStyle} ${resolvedBorderColor}`
      : 'none';

  const effectiveFlexGrow = options?.managedBySlot ? 1 : flexGrow;

  return [
    'display: flex',
    `flex-direction: ${container.direction}`,
    `flex-grow: ${effectiveFlexGrow}`,
    'flex-shrink: 1',
    'flex-basis: 0',
    'min-width: 0',
    'min-height: 0',
    `margin: ${margin.top}px ${margin.right}px ${margin.bottom}px ${margin.left}px`,
    `padding: ${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`,
    `border: ${borderRule}`,
    `border-radius: ${Math.max(0, borderRadius)}px`,
    `background-color: ${resolvedBgColor}`,
  ].join('; ');
}

export function buildTextInlineStyle(textStyle: TextStyle): string {
  return [
    `font-family: ${textStyle.fontFamily}`,
    `font-size: ${textStyle.fontSize}px`,
    `color: ${textStyle.color}`,
    `font-weight: ${textStyle.bold ? 700 : 400}`,
    `font-style: ${textStyle.italic ? 'italic' : 'normal'}`,
    `text-align: ${textStyle.textAlign}`,
  ].join('; ');
}

export function computeLayoutRects(
  root: Container,
  stageRect: Rect = { x: 0, y: 0, width: SLIDE_WIDTH_PX, height: SLIDE_HEIGHT_PX },
): ComputedNodeLayout[] {
  const result: ComputedNodeLayout[] = [];

  function visit(node: Container, available: Rect, depth: number): void {
    const { margin, padding, borderWidth, borderStyle } = node.style;
    const effectiveBorder = borderStyle === 'none' ? 0 : borderWidth;

    const borderX = Math.min(available.x + available.width, available.x + margin.left);
    const borderY = Math.min(available.y + available.height, available.y + margin.top);
    const borderWidthPx = Math.max(0, available.width - margin.left - margin.right);
    const borderHeightPx = Math.max(0, available.height - margin.top - margin.bottom);

    const borderBox: Rect = {
      x: borderX,
      y: borderY,
      width: borderWidthPx,
      height: borderHeightPx,
    };

    const insetLeft = effectiveBorder + padding.left;
    const insetRight = effectiveBorder + padding.right;
    const insetTop = effectiveBorder + padding.top;
    const insetBottom = effectiveBorder + padding.bottom;

    const contentBox: Rect = {
      x: Math.min(borderBox.x + borderBox.width, borderBox.x + insetLeft),
      y: Math.min(borderBox.y + borderBox.height, borderBox.y + insetTop),
      width: Math.max(0, borderBox.width - insetLeft - insetRight),
      height: Math.max(0, borderBox.height - insetTop - insetBottom),
    };

    result.push({
      id: node.id,
      container: node,
      borderBox,
      contentBox,
      depth,
    });

    if (node.children.length === 0) return;

    const weights = node.children.map((child) =>
      Number.isFinite(child.style.flexGrow) && child.style.flexGrow > 0 ? child.style.flexGrow : 1,
    );
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);

    let cursor = node.direction === 'row' ? contentBox.x : contentBox.y;

    for (let i = 0; i < node.children.length; i++) {
      const child = node.children[i];
      const share = weights[i] / totalWeight;

      if (node.direction === 'row') {
        const w = contentBox.width * share;
        visit(
          child,
          { x: cursor, y: contentBox.y, width: w, height: contentBox.height },
          depth + 1,
        );
        cursor += w;
      } else {
        const h = contentBox.height * share;
        visit(
          child,
          { x: contentBox.x, y: cursor, width: contentBox.width, height: h },
          depth + 1,
        );
        cursor += h;
      }
    }
  }

  visit(root, stageRect, 0);
  return result;
}

function roundFlex(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeResizedFlexGrowPair(
  growA: number,
  growB: number,
  deltaPx: number,
  parentContentSpanPx: number,
  totalSiblingsFlexGrow?: number,
  minFlexGrow = 0.1,
): [number, number] {
  const safeA = Number.isFinite(growA) && growA > 0 ? growA : 1;
  const safeB = Number.isFinite(growB) && growB > 0 ? growB : 1;
  if (!Number.isFinite(parentContentSpanPx) || parentContentSpanPx <= 0 || !Number.isFinite(deltaPx)) {
    return [safeA, safeB];
  }

  const pairSum = safeA + safeB;
  const safeMin = Math.max(0.05, Math.min(minFlexGrow, pairSum / 2));
  const effectiveTotalFlex =
    totalSiblingsFlexGrow !== undefined &&
    Number.isFinite(totalSiblingsFlexGrow) &&
    totalSiblingsFlexGrow > 0
      ? totalSiblingsFlexGrow
      : pairSum;

  const pxPerFlex = parentContentSpanPx / effectiveTotalFlex;
  if (pxPerFlex <= 0) {
    return [safeA, safeB];
  }

  const rawA = safeA + deltaPx / pxPerFlex;
  const clampedA = Math.min(pairSum - safeMin, Math.max(safeMin, rawA));
  const nextA = roundFlex(clampedA);
  const nextB = roundFlex(Math.max(safeMin, pairSum - nextA));
  return [nextA, nextB];
}

export function computeSpacingDeltaForDrag(side: BoxSide, dx: number, dy: number): number {
  switch (side) {
    case 'top':
      return dy;
    case 'bottom':
      return -dy;
    case 'left':
      return dx;
    case 'right':
      return -dx;
  }
}

export function getOppositeBoxSide(side: BoxSide): BoxSide {
  switch (side) {
    case 'top':
      return 'bottom';
    case 'bottom':
      return 'top';
    case 'left':
      return 'right';
    case 'right':
      return 'left';
  }
}

function clampSpacingValue(base: number, deltaPx: number, maxValue?: number): number {
  const raw = Math.round(base + (Number.isFinite(deltaPx) ? deltaPx : 0));
  const clampedLow = Math.max(0, raw);
  return maxValue !== undefined && Number.isFinite(maxValue)
    ? Math.min(Math.max(0, maxValue), clampedLow)
    : clampedLow;
}

export function adjustBoxSpacing(
  spacing: BoxSpacing,
  side: BoxSide,
  deltaPx: number,
  maxValue?: number,
  mirror = false,
): BoxSpacing {
  const next: BoxSpacing = {
    ...spacing,
    [side]: clampSpacingValue(spacing[side], deltaPx, maxValue),
  };

  if (mirror) {
    const opposite = getOppositeBoxSide(side);
    next[opposite] = clampSpacingValue(spacing[opposite], deltaPx, maxValue);
  }

  return next;
}

export function computeBatchAdjustedSpacing(
  snapshots: ReadonlyArray<SpacingSnapshotEntry>,
  side: BoxSide,
  totalDeltaPx: number,
  options?: { mirror?: boolean; maxValue?: number },
): Record<string, BoxSpacing> {
  const mirror = options?.mirror ?? false;
  const maxValue = options?.maxValue;
  const result: Record<string, BoxSpacing> = {};

  for (const entry of snapshots) {
    result[entry.id] = adjustBoxSpacing(entry.spacing, side, totalDeltaPx, maxValue, mirror);
  }

  return result;
}

export interface SafeSpacingMaxInput {
  slotSpanPx: number;
  initialSidePx: number;
  oppositeSidePx: number;
  mirror: boolean;
  minInnerPx?: number;
}

/**
 * Computes a safe upper bound for interactive margin/padding drag so a container
 * never collapses past zero or overflows across its slot boundary into siblings.
 */
export function computeSafeSpacingMax(input: SafeSpacingMaxInput): number {
  const { slotSpanPx, initialSidePx, oppositeSidePx, mirror, minInnerPx = 24 } = input;
  const safeInitial = Math.max(0, Number.isFinite(initialSidePx) ? initialSidePx : 0);
  if (!Number.isFinite(slotSpanPx) || slotSpanPx <= 0) {
    return safeInitial;
  }
  const safeOpposite = Math.max(0, Number.isFinite(oppositeSidePx) ? oppositeSidePx : 0);
  const safeMinInner = Math.max(0, Number.isFinite(minInnerPx) ? minInnerPx : 0);
  const computed = mirror
    ? Math.max(0, Math.floor((slotSpanPx - safeMinInner) / 2))
    : Math.max(0, Math.floor(slotSpanPx - safeOpposite - safeMinInner));
  return Math.max(safeInitial, computed);
}

export interface SpacingDragSession {
  mode: 'margin' | 'padding';
  side: BoxSide;
  startClientX: number;
  startClientY: number;
  canvasScale: number;
  snapshots: ReadonlyArray<SpacingSnapshotEntry>;
}

export interface SpacingDragEvaluation {
  deltaPx: number;
  spacingById: Record<string, BoxSpacing>;
}

/**
 * Evaluates a margin/padding drag strictly relative to the pointer start coordinate
 * and initial spacing snapshots captured at pointerdown, preventing layout feedback drift.
 */
export function evaluateSpacingDragSession(
  session: SpacingDragSession,
  currentClientX: number,
  currentClientY: number,
  mirror: boolean,
  maxValue?: number,
): SpacingDragEvaluation {
  const safeScale =
    Number.isFinite(session.canvasScale) && session.canvasScale > 0 ? session.canvasScale : 1;
  const dx = (currentClientX - session.startClientX) / safeScale;
  const dy = (currentClientY - session.startClientY) / safeScale;
  const deltaPx = computeSpacingDeltaForDrag(session.side, dx, dy);
  const spacingById = computeBatchAdjustedSpacing(session.snapshots, session.side, deltaPx, {
    mirror,
    maxValue,
  });

  return { deltaPx, spacingById };
}
