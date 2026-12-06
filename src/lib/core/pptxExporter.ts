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

export interface ImageDimensions {
  width: number;
  height: number;
}

function decodeBase64ToBytes(base64: string): Uint8Array | null {
  try {
    const cleaned = base64.replace(/\s+/g, '');
    if (typeof atob === 'function') {
      const bin = atob(cleaned);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes;
    }
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(cleaned, 'base64'));
    }
    return null;
  } catch {
    return null;
  }
}

function parseSvgDimensions(svgText: string): ImageDimensions | null {
  const viewBoxMatch = svgText.match(/viewBox\s*=\s*["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (viewBoxMatch) {
    const w = Number(viewBoxMatch[1]);
    const h = Number(viewBoxMatch[2]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return { width: w, height: h };
    }
  }
  const wMatch = svgText.match(/\bwidth\s*=\s*["']\s*([\d.]+)(?:px)?\s*["']/i);
  const hMatch = svgText.match(/\bheight\s*=\s*["']\s*([\d.]+)(?:px)?\s*["']/i);
  if (wMatch && hMatch) {
    const w = Number(wMatch[1]);
    const h = Number(hMatch[1]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return { width: w, height: h };
    }
  }
  return null;
}

function parseRasterDimensions(bytes: Uint8Array): ImageDimensions | null {
  // PNG: 8-byte signature + IHDR width/height at offset 16..23
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = dv.getUint32(16, false);
    const height = dv.getUint32(20, false);
    if (width > 0 && height > 0) return { width, height };
  }

  // GIF: "GIF8" + little-endian uint16 width/height at offset 6..9
  if (
    bytes.length >= 10 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = dv.getUint16(6, true);
    const height = dv.getUint16(8, true);
    if (width > 0 && height > 0) return { width, height };
  }

  // JPEG: SOI (FF D8) -> scan for SOF0..SOF3 markers
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      offset += 2;
      if (marker === 0xd9 || marker === 0xda) break;
      const segLen = dv.getUint16(offset, false);
      if (segLen < 2 || offset + segLen > bytes.length) break;
      if (marker >= 0xc0 && marker <= 0xc3) {
        const height = dv.getUint16(offset + 3, false);
        const width = dv.getUint16(offset + 5, false);
        if (width > 0 && height > 0) return { width, height };
      }
      offset += segLen;
    }
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 30 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    if (chunk === 'VP8X') {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      if (width > 0 && height > 0) return { width, height };
    } else if (chunk === 'VP8 ' && bytes.length >= 30) {
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const width = dv.getUint16(26, true) & 0x3fff;
      const height = dv.getUint16(28, true) & 0x3fff;
      if (width > 0 && height > 0) return { width, height };
    } else if (chunk === 'VP8L' && bytes.length >= 25) {
      const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      if (width > 0 && height > 0) return { width, height };
    }
  }

  return null;
}

export function extractImageDimensionsFromDataUrl(dataUrl: string): ImageDimensions | null {
  const trimmed = dataUrl.trim();
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) return null;
  const header = trimmed.slice(0, commaIdx).toLowerCase();
  const payload = trimmed.slice(commaIdx + 1);

  if (header.includes('image/svg+xml')) {
    if (header.includes(';base64')) {
      const bytes = decodeBase64ToBytes(payload);
      if (!bytes) return null;
      return parseSvgDimensions(new TextDecoder('utf-8').decode(bytes));
    }
    try {
      return parseSvgDimensions(decodeURIComponent(payload));
    } catch {
      return parseSvgDimensions(payload);
    }
  }

  if (header.includes(';base64')) {
    const bytes = decodeBase64ToBytes(payload);
    if (!bytes) return null;
    return parseRasterDimensions(bytes);
  }

  return null;
}

export function normalizePptxImageData(imageSrc: string): string {
  const trimmed = imageSrc.trim();
  return trimmed.startsWith('data:') ? trimmed.slice(5) : trimmed;
}

export function buildPptxImageOptions(el: PptxElementDescriptor): PptxGenJS.ImageProps {
  const fit = el.imageFit ?? 'contain';
  const imageSrc = el.imageSrc ?? '';
  let naturalW = el.imageRect.w;
  let naturalH = el.imageRect.h;

  if (fit === 'contain' || fit === 'cover') {
    const dims = extractImageDimensionsFromDataUrl(imageSrc);
    if (dims && dims.width > 0 && dims.height > 0) {
      naturalW = el.imageRect.w;
      naturalH = el.imageRect.w * (dims.height / dims.width);
    }
  }

  const base: PptxGenJS.ImageProps = {
    data: normalizePptxImageData(imageSrc),
    x: el.imageRect.x,
    y: el.imageRect.y,
    w: naturalW,
    h: naturalH,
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
