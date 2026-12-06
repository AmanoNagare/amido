import PptxGenJS from 'pptxgenjs';
import { computeLayoutRects } from './boxModel';
import {
  PPTX_HEIGHT_INCHES,
  PPTX_WIDTH_INCHES,
  PX_PER_INCH,
  SLIDE_HEIGHT_PX,
  SLIDE_WIDTH_PX,
} from './constants';
import type { BorderStyle, Deck, ImageFit, Slide, TextAlign } from './types';

export interface InchRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PptxTextStyleDescriptor {
  fontFace: string;
  fontSizePt: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: TextAlign;
}

export interface PptxElementDescriptor {
  id: string;
  depth: number;
  shapeType: 'rect' | 'roundRect';
  rectRadius?: number;
  shapeRect: InchRect;
  textRect: InchRect;
  imageRect: InchRect;
  fillColor?: string;
  fillTransparency: number;
  borderColor?: string;
  borderTransparency: number;
  borderStyle: BorderStyle;
  borderPt: number;
  text: string;
  textStyle: PptxTextStyleDescriptor;
  imageSrc?: string;
  imageFit?: ImageFit;
}

const POINTS_PER_INCH = 72;

export function pxToInches(px: number): number {
  return px / PX_PER_INCH;
}

export function pxFontToPt(px: number): number {
  const pt = (px / PX_PER_INCH) * POINTS_PER_INCH;
  return Math.max(6, Math.round(pt * 10) / 10);
}

export function normalizePptxColor(cssColor: string): string | undefined {
  const trimmed = cssColor.trim();
  if (!trimmed || trimmed.toLowerCase() === 'transparent') {
    return undefined;
  }
  const hex = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return (hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2]).toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return hex.toUpperCase();
  }
  return undefined;
}

export function alphaToPptxTransparency(alpha: number): number {
  const clamped = Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1;
  return Math.round((1 - clamped) * 100);
}

export function extractPrimaryFontFace(fontFamily: string): string {
  const first = fontFamily.split(',')[0]?.trim() ?? '';
  const unquoted = first.replace(/^["']|["']$/g, '').trim();
  return unquoted || 'Arial';
}

export function buildPptxSlideElements(slide: Slide): PptxElementDescriptor[] {
  const layouts = computeLayoutRects(slide.root, {
    x: 0,
    y: 0,
    width: SLIDE_WIDTH_PX,
    height: SLIDE_HEIGHT_PX,
  });

  const elements: PptxElementDescriptor[] = [];

  for (const layout of layouts) {
    const { container, borderBox, contentBox, depth } = layout;
    if (borderBox.width <= 0 || borderBox.height <= 0) continue;

    const bgAlpha = container.style.backgroundAlpha;
    const fillColor = bgAlpha > 0 ? normalizePptxColor(container.style.backgroundColor) : undefined;
    const fillTransparency = alphaToPptxTransparency(bgAlpha);

    const borderStyle = container.style.borderStyle;
    const borderAlpha = container.style.borderAlpha;
    const hasVisibleBorder =
      container.style.borderWidth > 0 && borderStyle !== 'none' && borderAlpha > 0;
    const borderPt = hasVisibleBorder
      ? Math.max(0.5, (container.style.borderWidth / PX_PER_INCH) * POINTS_PER_INCH)
      : 0;
    const borderColor = borderPt > 0 ? normalizePptxColor(container.style.borderColor) : undefined;
    const borderTransparency = alphaToPptxTransparency(borderAlpha);
    const hasText = container.text.trim().length > 0;
    const hasImage =
      typeof container.imageSrc === 'string' && container.imageSrc.trim().length > 0;

    // Skip invisible structural containers (no background, no border, no text, no image)
    if (!fillColor && !borderColor && !hasText && !hasImage) {
      continue;
    }

    const borderRadiusPx = Math.max(0, container.style.borderRadius);
    const minSidePx = Math.min(borderBox.width, borderBox.height);
    const shapeType: 'rect' | 'roundRect' = borderRadiusPx > 0 ? 'roundRect' : 'rect';
    const rectRadius =
      shapeType === 'roundRect' && minSidePx > 0
        ? Math.min(0.5, borderRadiusPx / minSidePx)
        : undefined;

    const contentInchRect: InchRect = {
      x: pxToInches(contentBox.x),
      y: pxToInches(contentBox.y),
      w: pxToInches(contentBox.width),
      h: pxToInches(contentBox.height),
    };

    elements.push({
      id: container.id,
      depth,
      shapeType,
      rectRadius,
      shapeRect: {
        x: pxToInches(borderBox.x),
        y: pxToInches(borderBox.y),
        w: pxToInches(borderBox.width),
        h: pxToInches(borderBox.height),
      },
      textRect: contentInchRect,
      imageRect: contentInchRect,
      fillColor,
      fillTransparency,
      borderColor,
      borderTransparency,
      borderStyle,
      borderPt,
      text: container.text,
      textStyle: {
        fontFace: extractPrimaryFontFace(container.style.text.fontFamily),
        fontSizePt: pxFontToPt(container.style.text.fontSize),
        color: normalizePptxColor(container.style.text.color) ?? '0F172A',
        bold: container.style.text.bold,
        italic: container.style.text.italic,
        align: container.style.text.textAlign,
      },
      ...(hasImage
        ? {
            imageSrc: container.imageSrc!,
            imageFit: container.imageFit,
          }
        : {}),
    });
  }

  return elements;
}

export function normalizePptxImageData(imageSrc: string): string {
  const trimmed = imageSrc.trim();
  return trimmed.startsWith('data:') ? trimmed.slice(5) : trimmed;
}

export function buildPptxImageOptions(el: PptxElementDescriptor): PptxGenJS.ImageProps {
  const fit = el.imageFit ?? 'contain';
  const base: PptxGenJS.ImageProps = {
    data: normalizePptxImageData(el.imageSrc ?? ''),
    x: el.imageRect.x,
    y: el.imageRect.y,
    w: el.imageRect.w,
    h: el.imageRect.h,
  };

  if (fit === 'contain' || fit === 'cover') {
    base.sizing = {
      type: fit,
      w: el.imageRect.w,
      h: el.imageRect.h,
    };
  }

  return base;
}

export async function generatePptxBytes(deck: Deck): Promise<Uint8Array> {
  const pptx = new PptxGenJS();
  pptx.defineLayout({
    name: 'AMIDO_16x9',
    width: PPTX_WIDTH_INCHES,
    height: PPTX_HEIGHT_INCHES,
  });
  pptx.layout = 'AMIDO_16x9';
  pptx.title = deck.title || 'Amido Presentation';

  for (const slide of deck.slides) {
    const pptSlide = pptx.addSlide();
    const elements = buildPptxSlideElements(slide);

    for (const el of elements) {
      // Draw container box background / border
      if (el.fillColor || el.borderColor) {
        const dashType =
          el.borderStyle === 'dashed'
            ? 'dash'
            : el.borderStyle === 'dotted'
              ? 'sysDot'
              : 'solid';
        const shapeKind =
          el.shapeType === 'roundRect' ? pptx.ShapeType.roundRect : pptx.ShapeType.rect;
        pptSlide.addShape(shapeKind, {
          x: el.shapeRect.x,
          y: el.shapeRect.y,
          w: el.shapeRect.w,
          h: el.shapeRect.h,
          ...(el.rectRadius !== undefined ? { rectRadius: el.rectRadius } : {}),
          fill: el.fillColor
            ? { color: el.fillColor, transparency: el.fillTransparency }
            : { type: 'none' },
          line: el.borderColor
            ? {
                color: el.borderColor,
                pt: el.borderPt,
                dashType,
                transparency: el.borderTransparency,
              }
            : { type: 'none' },
        });
      }

      // Draw embedded image inside padding-inset contentBox
      if (el.imageSrc && el.imageRect.w > 0 && el.imageRect.h > 0) {
        pptSlide.addImage(buildPptxImageOptions(el));
      } else if (el.text.trim().length > 0 && el.textRect.w > 0 && el.textRect.h > 0) {
        // Draw text inside padding-inset contentBox when not in image mode
        pptSlide.addText(el.text, {
          x: el.textRect.x,
          y: el.textRect.y,
          w: el.textRect.w,
          h: el.textRect.h,
          fontFace: el.textStyle.fontFace,
          fontSize: el.textStyle.fontSizePt,
          color: el.textStyle.color,
          bold: el.textStyle.bold,
          italic: el.textStyle.italic,
          align: el.textStyle.align,
          valign: 'top',
          margin: 0,
          wrap: true,
        });
      }
    }
  }

  const output = await pptx.write({ outputType: 'uint8array' });
  if (output instanceof Uint8Array) {
    return output;
  }
  if (output instanceof ArrayBuffer) {
    return new Uint8Array(output);
  }
  throw new Error('Unexpected PPTX output type from pptxgenjs.');
}
