import { describe, expect, test } from 'bun:test';
import { DECK_SCHEMA_VERSION } from '../constants';
import { createInitialDeck, createSlide } from '../factory';
import { deserializeDeck, serializeDeck } from '../serializer';
import {
  createContainer,
  setContainerImage,
  updateContainerStyle,
  updateContainerText,
  updateContainerTextStyle,
} from '../tree';
import type { Deck } from '../types';

function makeSeqId(prefix = 'ser') {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

function buildComplexDeck(): Deck {
  const idGen = makeSeqId();
  const deck = createInitialDeck(idGen);
  deck.title = 'Q4 Architecture Review';

  let root1 = deck.slides[0].root;
  const r1 = createContainer(root1, root1.id, 'right', idGen);
  root1 = r1.root;
  const r2 = createContainer(root1, root1.id, 'right', idGen);
  root1 = r2.root;
  const r3 = createContainer(root1, root1.id, 'bottom', idGen); // orthogonal wrap
  root1 = r3.root;

  root1 = updateContainerText(root1, r1.createdId, 'Left Column');
  root1 = updateContainerStyle(root1, r1.createdId, {
    margin: { top: 4, right: 6, bottom: 8, left: 10 },
    padding: { top: 12, right: 14, bottom: 16, left: 18 },
    borderWidth: 2,
    borderColor: '#0284c7',
    borderStyle: 'dashed',
    borderRadius: 12,
    borderAlpha: 0.75,
    backgroundColor: '#e0f2fe',
    backgroundAlpha: 0.5,
    flexGrow: 2,
  });
  root1 = updateContainerTextStyle(root1, r1.createdId, {
    fontFamily: 'Georgia, serif',
    fontSize: 36,
    color: '#0c4a6e',
    bold: true,
    italic: true,
    textAlign: 'center',
  });
  root1 = updateContainerText(root1, r3.createdId, 'Footer Banner');

  const slide2 = createSlide('Slide 2', idGen);
  slide2.root = updateContainerText(slide2.root, slide2.root.id, 'Thank you!');

  return {
    title: deck.title,
    slides: [{ ...deck.slides[0], root: root1 }, slide2],
  };
}

describe('Serializer: Versioned JSON Round-Trip & Validation', () => {
  test('serializes with schemaVersion and round-trips complex nested deck losslessly', () => {
    const deck = buildComplexDeck();
    const json = serializeDeck(deck);
    const parsed = JSON.parse(json) as { schemaVersion: number; deck: Deck };

    expect(parsed.schemaVersion).toBe(DECK_SCHEMA_VERSION);
    expect(deserializeDeck(json)).toEqual(deck);
  });

  test('rejects invalid JSON syntax', () => {
    expect(() => deserializeDeck('{ invalid json')).toThrow(/json/i);
  });

  test('rejects unsupported or missing schemaVersion', () => {
    const deck = buildComplexDeck();
    const badVersion = JSON.stringify({ schemaVersion: 999, deck });
    expect(() => deserializeDeck(badVersion)).toThrow(/schemaVersion/i);
  });

  test('rejects deck with zero slides', () => {
    const emptySlides = JSON.stringify({
      schemaVersion: DECK_SCHEMA_VERSION,
      deck: { title: 'Empty', slides: [] },
    });
    expect(() => deserializeDeck(emptySlides)).toThrow(/slide/i);
  });

  test('rejects corrupted container direction or box model values', () => {
    const deck = buildComplexDeck();
    const raw = JSON.parse(serializeDeck(deck)) as {
      schemaVersion: number;
      deck: { slides: Array<{ root: Record<string, unknown> }> };
    };
    raw.deck.slides[0].root.direction = 'diagonal';
    expect(() => deserializeDeck(JSON.stringify(raw))).toThrow(/direction/i);
  });

  test('rejects corrupted text style properties', () => {
    const deck = buildComplexDeck();
    const raw = JSON.parse(serializeDeck(deck)) as {
      schemaVersion: number;
      deck: { slides: Array<{ root: { style: { text: Record<string, unknown> } } }> };
    };
    raw.deck.slides[0].root.style.text.textAlign = 'justify';
    expect(() => deserializeDeck(JSON.stringify(raw))).toThrow(/textAlign/i);
  });

  test('deserializes legacy JSON missing borderStyle and borderRadius with safe defaults', () => {
    const deck = buildComplexDeck();
    const raw = JSON.parse(serializeDeck(deck)) as {
      schemaVersion: number;
      deck: { slides: Array<{ root: { style: Record<string, unknown>; children: Array<{ style: Record<string, unknown> }> } }> };
    };
    delete raw.deck.slides[0].root.style.borderStyle;
    delete raw.deck.slides[0].root.style.borderRadius;
    delete raw.deck.slides[0].root.style.backgroundAlpha;
    delete raw.deck.slides[0].root.style.borderAlpha;
    delete raw.deck.slides[1].root.style.borderStyle;
    delete raw.deck.slides[1].root.style.borderRadius;
    delete raw.deck.slides[1].root.style.backgroundAlpha;
    delete raw.deck.slides[1].root.style.borderAlpha;
    raw.deck.slides[1].root.style.backgroundColor = 'transparent';

    const restored = deserializeDeck(JSON.stringify(raw));
    expect(restored.slides[0].root.style.borderStyle).toBe('solid');
    expect(restored.slides[0].root.style.borderRadius).toBe(0);
    expect(restored.slides[0].root.style.backgroundAlpha).toBe(1);
    expect(restored.slides[0].root.style.borderAlpha).toBe(1);
    expect(restored.slides[1].root.style.borderStyle).toBe('solid');
    expect(restored.slides[1].root.style.borderRadius).toBe(0);
    expect(restored.slides[1].root.style.backgroundAlpha).toBe(0);
    expect(restored.slides[1].root.style.borderAlpha).toBe(1);
  });

  test('rejects invalid borderStyle, negative borderRadius, or out-of-range alpha values', () => {
    const deck = buildComplexDeck();
    const badStyle = JSON.parse(serializeDeck(deck)) as {
      schemaVersion: number;
      deck: { slides: Array<{ root: { style: Record<string, unknown> } }> };
    };
    badStyle.deck.slides[0].root.style.borderStyle = 'groove';
    expect(() => deserializeDeck(JSON.stringify(badStyle))).toThrow(/borderStyle/i);

    const badRadius = JSON.parse(serializeDeck(deck)) as {
      schemaVersion: number;
      deck: { slides: Array<{ root: { style: Record<string, unknown> } }> };
    };
    badRadius.deck.slides[0].root.style.borderRadius = -5;
    expect(() => deserializeDeck(JSON.stringify(badRadius))).toThrow(/borderRadius/i);

    const badBgAlpha = JSON.parse(serializeDeck(deck)) as {
      schemaVersion: number;
      deck: { slides: Array<{ root: { style: Record<string, unknown> } }> };
    };
    badBgAlpha.deck.slides[0].root.style.backgroundAlpha = 1.5;
    expect(() => deserializeDeck(JSON.stringify(badBgAlpha))).toThrow(/backgroundAlpha/i);

    const badBorderAlpha = JSON.parse(serializeDeck(deck)) as {
      schemaVersion: number;
      deck: { slides: Array<{ root: { style: Record<string, unknown> } }> };
    };
    badBorderAlpha.deck.slides[0].root.style.borderAlpha = -0.1;
    expect(() => deserializeDeck(JSON.stringify(badBorderAlpha))).toThrow(/borderAlpha/i);
  });

  test('round-trips container imageSrc and imageFit losslessly and remains backward-compatible with legacy JSON', () => {
    const SAMPLE_PNG =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const deck = buildComplexDeck();
    const targetId = deck.slides[1].root.id;
    deck.slides[1].root = setContainerImage(deck.slides[1].root, targetId, SAMPLE_PNG, 'cover');

    const json = serializeDeck(deck);
    const restored = deserializeDeck(json);
    expect(restored.slides[1].root.imageSrc).toBe(SAMPLE_PNG);
    expect(restored.slides[1].root.imageFit).toBe('cover');
    expect(restored).toEqual(deck);

    // Legacy JSON without imageSrc/imageFit deserializes safely with defaults (null / 'contain')
    const raw = JSON.parse(json) as {
      schemaVersion: number;
      deck: { slides: Array<{ root: Record<string, unknown> }> };
    };
    delete raw.deck.slides[1].root.imageSrc;
    delete raw.deck.slides[1].root.imageFit;
    const legacyRestored = deserializeDeck(JSON.stringify(raw));
    expect(legacyRestored.slides[1].root.imageSrc).toBeNull();
    expect(legacyRestored.slides[1].root.imageFit).toBe('contain');

    // Invalid imageFit is rejected
    const badFit = JSON.parse(json) as {
      schemaVersion: number;
      deck: { slides: Array<{ root: Record<string, unknown> }> };
    };
    badFit.deck.slides[1].root.imageFit = 'stretch';
    expect(() => deserializeDeck(JSON.stringify(badFit))).toThrow(/imageFit/i);
  });

  test('persists and restores deck-level full default styles in JSON while staying compatible with legacy decks without defaults', () => {
    const deck = buildComplexDeck();
    deck.defaults = {
      margin: { top: 10, right: 10, bottom: 10, left: 10 },
      padding: { top: 20, right: 20, bottom: 20, left: 20 },
      borderWidth: 2,
      borderColor: '#38bdf8',
      borderStyle: 'dashed',
      borderRadius: 12,
      borderAlpha: 0.8,
      backgroundColor: '#0f172a',
      backgroundAlpha: 0.9,
      flexGrow: 1.5,
      text: {
        fontFamily: 'Inter, Noto Sans JP, sans-serif',
        fontSize: 26,
        color: '#f8fafc',
        bold: true,
        italic: false,
        textAlign: 'center',
      },
    };

    const json = serializeDeck(deck);
    const restored = deserializeDeck(json);
    expect(restored.defaults).toEqual(deck.defaults);
    expect(restored).toEqual(deck);

    // Legacy JSON without deck.defaults still parses cleanly
    const raw = JSON.parse(json) as {
      schemaVersion: number;
      deck: Record<string, unknown>;
    };
    delete raw.deck.defaults;
    const legacyRestored = deserializeDeck(JSON.stringify(raw));
    expect(legacyRestored.defaults).toBeUndefined();
  });

  test('rejects unsafe or non-image imageSrc schemes and duplicate container IDs within a slide', () => {
    const deck = buildComplexDeck();
    const baseJson = serializeDeck(deck);

    for (const unsafeSrc of ['javascript:alert(1)', 'https://example.com/pic.png', 'corrupted']) {
      const badImg = JSON.parse(baseJson) as {
        schemaVersion: number;
        deck: { slides: Array<{ root: Record<string, unknown> }> };
      };
      badImg.deck.slides[0].root.imageSrc = unsafeSrc;
      expect(() => deserializeDeck(JSON.stringify(badImg))).toThrow(/imageSrc/i);
    }

    // Duplicate container IDs in the same slide must be rejected
    const dupId = JSON.parse(baseJson) as {
      schemaVersion: number;
      deck: { slides: Array<{ root: { id: string; children: Array<{ id: string }> } }> };
    };
    dupId.deck.slides[0].root.children[0].id = dupId.deck.slides[0].root.id;
    expect(() => deserializeDeck(JSON.stringify(dupId))).toThrow(/duplicate/i);
  });
});
