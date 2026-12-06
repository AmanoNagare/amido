import { describe, expect, test } from 'bun:test';
import { createInitialDeck, createSlide, createZeroSpacing } from '../factory';
import {
  alphaToPptxTransparency,
  buildPptxImageOptions,
  buildPptxSlideElements,
  extractPrimaryFontFace,
  generatePptxBytes,
  normalizePptxColor,
  pxFontToPt,
  pxToInches,
} from '../pptxExporter';
import {
  createContainer,
  setContainerImage,
  updateContainerStyle,
  updateContainerText,
  updateContainerTextStyle,
} from '../tree';
import type { Deck } from '../types';

function makeSeqId(prefix = 'px') {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

describe('PPTX Exporter: Unit & Coordinate Conversions', () => {
  test('converts 1280x720 px coordinates cleanly to 10x5.625 inches', () => {
    expect(pxToInches(1280)).toBe(10);
    expect(pxToInches(720)).toBe(5.625);
    expect(pxToInches(64)).toBe(0.5);
  });

  test('converts canvas font px to proportional PPTX pt', () => {
    expect(pxFontToPt(128)).toBe(72);
    expect(pxFontToPt(32)).toBe(18);
    expect(pxFontToPt(2)).toBeGreaterThanOrEqual(6);
  });

  test('normalizes CSS hex colors and transparent to PPTX format', () => {
    expect(normalizePptxColor('#1e293b')).toBe('1E293B');
    expect(normalizePptxColor('#abc')).toBe('AABBCC');
    expect(normalizePptxColor('transparent')).toBeUndefined();
    expect(normalizePptxColor('')).toBeUndefined();
  });

  test('extracts primary font face from CSS font-family stack', () => {
    expect(extractPrimaryFontFace('"JetBrains Mono", Consolas, monospace')).toBe('JetBrains Mono');
    expect(extractPrimaryFontFace('Inter, Noto Sans JP, sans-serif')).toBe('Inter');
  });

  test('converts alpha (0..1) cleanly to PPTX transparency (0..100)', () => {
    expect(alphaToPptxTransparency(1)).toBe(0);
    expect(alphaToPptxTransparency(0.5)).toBe(50);
    expect(alphaToPptxTransparency(0.25)).toBe(75);
    expect(alphaToPptxTransparency(0)).toBe(100);
  });
});

describe('PPTX Exporter: Layout Projection & Binary Generation', () => {
  test('projects nested containers into PPTX elements with exact inch rects and styles', () => {
    const idGen = makeSeqId();
    const deck = createInitialDeck(idGen);
    let root = deck.slides[0].root;
    root = updateContainerStyle(root, root.id, {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
      backgroundColor: '#ffffff',
    });

    const leftRes = createContainer(root, root.id, 'right', idGen);
    root = leftRes.root;
    const rightRes = createContainer(root, root.id, 'right', idGen);
    root = rightRes.root;

    root = updateContainerStyle(root, leftRes.createdId, {
      margin: createZeroSpacing(),
      padding: { top: 16, right: 16, bottom: 16, left: 16 },
      borderWidth: 2,
      borderColor: '#0284c7',
      borderStyle: 'dashed',
      borderRadius: 32,
      borderAlpha: 0.75,
      backgroundColor: '#e0f2fe',
      backgroundAlpha: 0.6,
      flexGrow: 1,
    });
    root = updateContainerText(root, leftRes.createdId, 'Left Panel');
    root = updateContainerTextStyle(root, leftRes.createdId, {
      fontFamily: 'Georgia, serif',
      fontSize: 32,
      color: '#0c4a6e',
      bold: true,
      italic: true,
      textAlign: 'center',
    });

    root = updateContainerStyle(root, rightRes.createdId, {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
      backgroundColor: 'transparent',
      flexGrow: 1,
    });

    const elements = buildPptxSlideElements({ ...deck.slides[0], root });

    // Root background + Left Panel shape/text; completely invisible empty right panel is skipped
    const leftEl = elements.find((el) => el.id === leftRes.createdId);
    expect(leftEl).toBeDefined();
    expect(leftEl!.shapeRect).toEqual({ x: 0, y: 0, w: 5, h: 5.625 });
    expect(leftEl!.fillColor).toBe('E0F2FE');
    expect(leftEl!.fillTransparency).toBe(40);
    expect(leftEl!.borderColor).toBe('0284C7');
    expect(leftEl!.borderTransparency).toBe(25);
    expect(leftEl!.borderStyle).toBe('dashed');
    expect(leftEl!.borderPt).toBeGreaterThan(0);
    expect(leftEl!.shapeType).toBe('roundRect');
    expect(leftEl!.rectRadius).toBeCloseTo(32 / 640, 4);
    expect(leftEl!.text).toBe('Left Panel');
    expect(leftEl!.textStyle).toEqual({
      fontFace: 'Georgia',
      fontSizePt: 18,
      color: '0C4A6E',
      bold: true,
      italic: true,
      align: 'center',
    });
    // Text box is inset by border (2px) + padding (16px) = 18px = 18/128 in
    expect(leftEl!.textRect.x).toBeCloseTo(18 / 128, 4);
    expect(leftEl!.textRect.y).toBeCloseTo(18 / 128, 4);

    // Transparent borderless empty container should be omitted
    expect(elements.find((el) => el.id === rightRes.createdId)).toBeUndefined();
  });

  test('omits PPTX border when borderStyle is "none" and uses rect when borderRadius is 0', () => {
    const idGen = makeSeqId();
    const deck = createInitialDeck(idGen);
    let root = deck.slides[0].root;
    root = updateContainerStyle(root, root.id, {
      borderWidth: 4,
      borderColor: '#dc2626',
      borderStyle: 'none',
      borderRadius: 0,
      backgroundColor: '#ffffff',
    });

    const elements = buildPptxSlideElements({ ...deck.slides[0], root });
    expect(elements).toHaveLength(1);
    expect(elements[0].shapeType).toBe('rect');
    expect(elements[0].rectRadius).toBeUndefined();
    expect(elements[0].borderColor).toBeUndefined();
    expect(elements[0].borderPt).toBe(0);
  });

  test('generates a valid multi-slide .pptx ZIP binary via pptxgenjs (including roundRect & dashed border)', async () => {
    const idGen = makeSeqId();
    const base = createInitialDeck(idGen);
    let root1 = base.slides[0].root;
    const c1 = createContainer(root1, root1.id, 'right', idGen);
    root1 = updateContainerText(c1.root, c1.createdId, 'Slide 1 Heading');
    root1 = updateContainerStyle(root1, c1.createdId, {
      borderWidth: 3,
      borderStyle: 'dashed',
      borderColor: '#0284c7',
      borderAlpha: 0.8,
      borderRadius: 20,
      backgroundColor: '#e0f2fe',
      backgroundAlpha: 0.5,
    });

    const slide2 = createSlide('Slide 2', idGen);
    slide2.root = updateContainerText(slide2.root, slide2.root.id, 'Slide 2 Body');
    slide2.root = updateContainerStyle(slide2.root, slide2.root.id, {
      borderWidth: 2,
      borderStyle: 'dotted',
      borderColor: '#334155',
      borderRadius: 0,
    });

    const deck: Deck = {
      title: 'Export Verification',
      slides: [{ ...base.slides[0], root: root1 }, slide2],
    };

    const bytes = await generatePptxBytes(deck);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.byteLength).toBeGreaterThan(1000);
    // ZIP magic bytes: PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    // Verify both slide XML entries exist in the ZIP directory
    const ascii = new TextDecoder('latin1').decode(bytes);
    expect(ascii).toContain('ppt/slides/slide1.xml');
    expect(ascii).toContain('ppt/slides/slide2.xml');
  });

  test('projects image containers with padding-inset content rect, sizing options, and embeds real image into PPTX binary', async () => {
    const SAMPLE_PNG =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const idGen = makeSeqId('pimg');
    const base = createInitialDeck(idGen);
    let root = base.slides[0].root;
    root = updateContainerStyle(root, root.id, {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
      backgroundColor: '#ffffff',
    });

    const imgRes = createContainer(root, root.id, 'right', idGen);
    root = imgRes.root;
    // Invisible bg/border/text container with an image MUST still be emitted
    root = updateContainerStyle(root, imgRes.createdId, {
      margin: createZeroSpacing(),
      padding: { top: 32, right: 32, bottom: 32, left: 32 },
      borderWidth: 0,
      backgroundColor: 'transparent',
      backgroundAlpha: 0,
    });
    root = setContainerImage(root, imgRes.createdId, SAMPLE_PNG, 'cover');

    const slide = { ...base.slides[0], root };
    const elements = buildPptxSlideElements(slide);
    const imgEl = elements.find((el) => el.id === imgRes.createdId);
    expect(imgEl).toBeDefined();
    expect(imgEl!.imageSrc).toBe(SAMPLE_PNG);
    expect(imgEl!.imageFit).toBe('cover');
    // Padding 32px = 0.25in inset on all 4 sides of 10 x 5.625 in slide
    expect(imgEl!.imageRect).toEqual({
      x: 0.25,
      y: 0.25,
      w: 9.5,
      h: 5.125,
    });

    const coverOpts = buildPptxImageOptions(imgEl!);
    expect(coverOpts.x).toBe(0.25);
    expect(coverOpts.y).toBe(0.25);
    expect(coverOpts.w).toBe(9.5);
    expect(coverOpts.h).toBe(5.125);
    expect(coverOpts.sizing).toEqual({ type: 'cover', w: 9.5, h: 5.125 });

    const containOpts = buildPptxImageOptions({ ...imgEl!, imageFit: 'contain' });
    expect(containOpts.sizing).toEqual({ type: 'contain', w: 9.5, h: 5.125 });

    const fillOpts = buildPptxImageOptions({ ...imgEl!, imageFit: 'fill' });
    expect(fillOpts.sizing).toBeUndefined();

    // Verify real binary generation embeds image media file inside the PPTX ZIP
    const bytes = await generatePptxBytes({ title: 'Image PPTX', slides: [slide] });
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    const ascii = new TextDecoder('latin1').decode(bytes);
    expect(ascii).toContain('ppt/slides/slide1.xml');
    expect(ascii).toMatch(/ppt\/media\/image[\d-]+\.png/);
  });
});
