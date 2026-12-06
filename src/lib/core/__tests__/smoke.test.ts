import { describe, expect, test } from 'bun:test';
import {
  PPTX_HEIGHT_INCHES,
  PPTX_WIDTH_INCHES,
  PX_PER_INCH,
  SLIDE_ASPECT_RATIO,
  SLIDE_HEIGHT_PX,
  SLIDE_WIDTH_PX,
} from '../constants';

describe('Slide & Coordinate Constants', () => {
  test('defines exact 16:9 logical slide dimensions', () => {
    expect(SLIDE_WIDTH_PX).toBe(1280);
    expect(SLIDE_HEIGHT_PX).toBe(720);
    expect(SLIDE_ASPECT_RATIO).toBeCloseTo(16 / 9, 6);
  });

  test('maps 1280x720 px cleanly to 10x5.625 inch PPTX layout', () => {
    expect(PPTX_WIDTH_INCHES).toBe(10);
    expect(PPTX_HEIGHT_INCHES).toBe(5.625);
    expect(SLIDE_WIDTH_PX / PX_PER_INCH).toBe(PPTX_WIDTH_INCHES);
    expect(SLIDE_HEIGHT_PX / PX_PER_INCH).toBe(PPTX_HEIGHT_INCHES);
  });
});
