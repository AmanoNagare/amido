import type {
  BoxSpacing,
  Container,
  ContainerDefaults,
  ContainerStyle,
  Deck,
  FlexDirection,
  IdGenerator,
  ImageFit,
  Slide,
  TextStyle,
} from './types';

let fallbackCounter = 0;

export function defaultIdGenerator(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  fallbackCounter += 1;
  return `amido-${Date.now().toString(36)}-${fallbackCounter}`;
}

export function createZeroSpacing(): BoxSpacing {
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

export function createUniformSpacing(value: number): BoxSpacing {
  return { top: value, right: value, bottom: value, left: value };
}

export function createDefaultTextStyle(overrides?: Partial<TextStyle>): TextStyle {
  return {
    fontFamily: 'Inter, Noto Sans JP, sans-serif',
    fontSize: 28,
    color: '#0f172a',
    bold: false,
    italic: false,
    textAlign: 'left',
    ...overrides,
  };
}

export function createDefaultContainerDefaults(): ContainerDefaults {
  return createDefaultContainerStyle();
}

export function createDefaultContainerStyle(overrides?: Partial<ContainerStyle>): ContainerStyle {
  const backgroundColor = overrides?.backgroundColor ?? '#f8fafc';
  const defaultBgAlpha =
    backgroundColor.trim().toLowerCase() === 'transparent' ? 0 : 1;
  return {
    margin: overrides?.margin ? { ...overrides.margin } : createUniformSpacing(6),
    padding: overrides?.padding ? { ...overrides.padding } : createUniformSpacing(16),
    borderWidth: overrides?.borderWidth ?? 1,
    borderColor: overrides?.borderColor ?? '#cbd5e1',
    borderStyle: overrides?.borderStyle ?? 'solid',
    borderRadius: overrides?.borderRadius ?? 0,
    borderAlpha: overrides?.borderAlpha ?? 1,
    backgroundColor,
    backgroundAlpha: overrides?.backgroundAlpha ?? defaultBgAlpha,
    flexGrow: overrides?.flexGrow ?? 1,
    text: createDefaultTextStyle(overrides?.text),
  };
}

export function cloneContainerStyle(style: ContainerStyle): ContainerStyle {
  return {
    margin: { ...style.margin },
    padding: { ...style.padding },
    borderWidth: style.borderWidth,
    borderColor: style.borderColor,
    borderStyle: style.borderStyle,
    borderRadius: style.borderRadius,
    borderAlpha: style.borderAlpha,
    backgroundColor: style.backgroundColor,
    backgroundAlpha: style.backgroundAlpha,
    flexGrow: style.flexGrow,
    text: { ...style.text },
  };
}

export function createContainerNode(
  id: string,
  options?: {
    direction?: FlexDirection;
    children?: Container[];
    text?: string;
    imageSrc?: string | null;
    imageFit?: ImageFit;
    style?: Partial<ContainerStyle>;
  },
): Container {
  return {
    id,
    direction: options?.direction ?? 'column',
    children: options?.children ? [...options.children] : [],
    text: options?.text ?? '',
    imageSrc: options?.imageSrc ?? null,
    imageFit: options?.imageFit ?? 'contain',
    style: createDefaultContainerStyle(options?.style),
  };
}

export function createRootContainer(id: string): Container {
  return createContainerNode(id, {
    direction: 'column',
    style: {
      margin: createZeroSpacing(),
      padding: createUniformSpacing(24),
      borderWidth: 0,
      borderColor: '#cbd5e1',
      borderStyle: 'solid',
      borderRadius: 0,
      borderAlpha: 1,
      backgroundColor: '#ffffff',
      backgroundAlpha: 1,
      flexGrow: 1,
      text: createDefaultTextStyle({ fontSize: 36 }),
    },
  });
}

export function createWrapperContainer(
  id: string,
  direction: FlexDirection,
  children: Container[],
): Container {
  return {
    id,
    direction,
    children: [...children],
    text: '',
    imageSrc: null,
    imageFit: 'contain',
    style: {
      margin: createZeroSpacing(),
      padding: createZeroSpacing(),
      borderWidth: 0,
      borderColor: '#cbd5e1',
      borderStyle: 'solid',
      borderRadius: 0,
      borderAlpha: 1,
      backgroundColor: 'transparent',
      backgroundAlpha: 0,
      flexGrow: 1,
      text: createDefaultTextStyle(),
    },
  };
}

export function cloneContainerWithNewIds(
  container: Container,
  idGen: IdGenerator = defaultIdGenerator,
): Container {
  return {
    id: idGen(),
    direction: container.direction,
    text: container.text,
    imageSrc: container.imageSrc,
    imageFit: container.imageFit,
    style: cloneContainerStyle(container.style),
    children: container.children.map((child) => cloneContainerWithNewIds(child, idGen)),
  };
}

export function createSlide(
  name: string,
  idGen: IdGenerator = defaultIdGenerator,
): Slide {
  return {
    id: idGen(),
    name,
    root: createRootContainer(idGen()),
  };
}

export function createInitialDeck(idGen: IdGenerator = defaultIdGenerator): Deck {
  return {
    title: 'Untitled Presentation',
    slides: [createSlide('Slide 1', idGen)],
    defaults: createDefaultContainerDefaults(),
  };
}
