import { DECK_SCHEMA_VERSION } from './constants';
import type {
  BorderStyle,
  BoxSpacing,
  Container,
  ContainerStyle,
  Deck,
  FlexDirection,
  ImageFit,
  Slide,
  TextAlign,
  TextStyle,
} from './types';

export interface SerializedDeckEnvelope {
  schemaVersion: number;
  deck: Deck;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNonNegativeNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid "${field}": expected a non-negative finite number.`);
  }
  return value;
}

function assertString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Invalid "${field}": expected a string.`);
  }
  return value;
}

function assertBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`Invalid "${field}": expected a boolean.`);
  }
  return value;
}

function parseSpacing(value: unknown, field: string): BoxSpacing {
  if (!isRecord(value)) {
    throw new Error(`Invalid "${field}": expected a BoxSpacing object.`);
  }
  return {
    top: assertNonNegativeNumber(value.top, `${field}.top`),
    right: assertNonNegativeNumber(value.right, `${field}.right`),
    bottom: assertNonNegativeNumber(value.bottom, `${field}.bottom`),
    left: assertNonNegativeNumber(value.left, `${field}.left`),
  };
}

function parseTextStyle(value: unknown, field: string): TextStyle {
  if (!isRecord(value)) {
    throw new Error(`Invalid "${field}": expected a TextStyle object.`);
  }
  const textAlign = value.textAlign;
  if (textAlign !== 'left' && textAlign !== 'center' && textAlign !== 'right') {
    throw new Error(`Invalid "${field}.textAlign": must be "left", "center", or "right".`);
  }
  const fontSize = assertNonNegativeNumber(value.fontSize, `${field}.fontSize`);
  if (fontSize <= 0) {
    throw new Error(`Invalid "${field}.fontSize": must be > 0.`);
  }
  return {
    fontFamily: assertString(value.fontFamily, `${field}.fontFamily`),
    fontSize,
    color: assertString(value.color, `${field}.color`),
    bold: assertBoolean(value.bold, `${field}.bold`),
    italic: assertBoolean(value.italic, `${field}.italic`),
    textAlign: textAlign as TextAlign,
  };
}

function parseBorderStyle(value: unknown, field: string): BorderStyle {
  if (value === undefined) {
    return 'solid';
  }
  if (value === 'solid' || value === 'dashed' || value === 'dotted' || value === 'none') {
    return value;
  }
  throw new Error(
    `Invalid "${field}": must be "solid", "dashed", "dotted", or "none".`,
  );
}

function parseAlpha(value: unknown, field: string, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`Invalid "${field}": expected a finite number between 0 and 1.`);
  }
  return value;
}

function parseContainerStyle(value: unknown, field: string): ContainerStyle {
  if (!isRecord(value)) {
    throw new Error(`Invalid "${field}": expected a ContainerStyle object.`);
  }
  const flexGrow = assertNonNegativeNumber(value.flexGrow, `${field}.flexGrow`);
  if (flexGrow <= 0) {
    throw new Error(`Invalid "${field}.flexGrow": must be > 0.`);
  }
  const borderStyle = parseBorderStyle(value.borderStyle, `${field}.borderStyle`);
  const borderRadius =
    value.borderRadius === undefined
      ? 0
      : assertNonNegativeNumber(value.borderRadius, `${field}.borderRadius`);
  const backgroundColor = assertString(value.backgroundColor, `${field}.backgroundColor`);
  const defaultBgAlpha =
    backgroundColor.trim().toLowerCase() === 'transparent' ? 0 : 1;
  const backgroundAlpha = parseAlpha(
    value.backgroundAlpha,
    `${field}.backgroundAlpha`,
    defaultBgAlpha,
  );
  const borderAlpha = parseAlpha(value.borderAlpha, `${field}.borderAlpha`, 1);
  return {
    margin: parseSpacing(value.margin, `${field}.margin`),
    padding: parseSpacing(value.padding, `${field}.padding`),
    borderWidth: assertNonNegativeNumber(value.borderWidth, `${field}.borderWidth`),
    borderColor: assertString(value.borderColor, `${field}.borderColor`),
    borderStyle,
    borderRadius,
    borderAlpha,
    backgroundColor,
    backgroundAlpha,
    flexGrow,
    text: parseTextStyle(value.text, `${field}.text`),
  };
}

const IMAGE_DATA_URL_RE = /^data:image\/[a-zA-Z0-9.+-]+(?:;[a-zA-Z0-9=._-]+)*,/i;

function parseImageSrc(value: unknown, field: string): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new Error(`Invalid "${field}": expected a string or null.`);
  }
  if (value.length === 0) {
    return null;
  }
  if (!IMAGE_DATA_URL_RE.test(value.trim())) {
    throw new Error(`Invalid "${field}": expected a valid data:image/... Data URL.`);
  }
  return value;
}

function parseImageFit(value: unknown, field: string): ImageFit {
  if (value === undefined) {
    return 'contain';
  }
  if (value === 'contain' || value === 'cover' || value === 'fill') {
    return value;
  }
  throw new Error(`Invalid "${field}": must be "contain", "cover", or "fill".`);
}

function parseContainer(value: unknown, path: string, seenIds: Set<string>): Container {
  if (!isRecord(value)) {
    throw new Error(`Invalid "${path}": expected a Container object.`);
  }
  const direction = value.direction;
  if (direction !== 'row' && direction !== 'column') {
    throw new Error(`Invalid "${path}.direction": must be "row" or "column".`);
  }
  if (!Array.isArray(value.children)) {
    throw new Error(`Invalid "${path}.children": expected an array.`);
  }

  const id = assertString(value.id, `${path}.id`);
  if (seenIds.has(id)) {
    throw new Error(`Invalid "${path}.id": duplicate container id "${id}" in slide.`);
  }
  seenIds.add(id);

  return {
    id,
    direction: direction as FlexDirection,
    text: assertString(value.text, `${path}.text`),
    imageSrc: parseImageSrc(value.imageSrc, `${path}.imageSrc`),
    imageFit: parseImageFit(value.imageFit, `${path}.imageFit`),
    style: parseContainerStyle(value.style, `${path}.style`),
    children: value.children.map((child, idx) =>
      parseContainer(child, `${path}.children[${idx}]`, seenIds),
    ),
  };
}

function parseSlide(value: unknown, index: number): Slide {
  const path = `slides[${index}]`;
  if (!isRecord(value)) {
    throw new Error(`Invalid "${path}": expected a Slide object.`);
  }
  const seenIds = new Set<string>();
  return {
    id: assertString(value.id, `${path}.id`),
    name: assertString(value.name, `${path}.name`),
    root: parseContainer(value.root, `${path}.root`, seenIds),
  };
}

export function serializeDeck(deck: Deck): string {
  const envelope: SerializedDeckEnvelope = {
    schemaVersion: DECK_SCHEMA_VERSION,
    deck,
  };
  return JSON.stringify(envelope, null, 2);
}

export function deserializeDeck(json: string): Deck {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (err) {
    throw new Error(
      `Failed to parse JSON: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (!isRecord(raw)) {
    throw new Error('Invalid deck file: root JSON value must be an object.');
  }

  if (raw.schemaVersion !== DECK_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported schemaVersion "${String(raw.schemaVersion)}": expected ${DECK_SCHEMA_VERSION}.`,
    );
  }

  if (!isRecord(raw.deck)) {
    throw new Error('Invalid deck file: missing "deck" object.');
  }

  const title = assertString(raw.deck.title, 'deck.title');
  if (!Array.isArray(raw.deck.slides) || raw.deck.slides.length === 0) {
    throw new Error('Invalid deck file: "deck.slides" must contain at least one slide.');
  }

  const slides = raw.deck.slides.map((slide, idx) => parseSlide(slide, idx));
  if (raw.deck.defaults !== undefined) {
    const defaults = parseContainerStyle(raw.deck.defaults, 'deck.defaults');
    return { title, slides, defaults };
  }
  return { title, slides };
}
