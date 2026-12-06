export type Direction = 'left' | 'right' | 'top' | 'bottom';

export type FlexDirection = 'row' | 'column';

export type TextAlign = 'left' | 'center' | 'right';

export type BorderStyle = 'solid' | 'dashed' | 'dotted' | 'none';

export type ImageFit = 'contain' | 'cover' | 'fill';

export type IdGenerator = () => string;

export interface BoxSpacing {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type BoxSide = keyof BoxSpacing;

export interface TextStyle {
  fontFamily: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  textAlign: TextAlign;
}

export interface ContainerStyle {
  margin: BoxSpacing;
  padding: BoxSpacing;
  borderWidth: number;
  borderColor: string;
  borderStyle: BorderStyle;
  borderRadius: number;
  borderAlpha: number;
  backgroundColor: string;
  backgroundAlpha: number;
  flexGrow: number;
  text: TextStyle;
}

export type ContainerDefaults = ContainerStyle;

export interface SpacingSnapshotEntry {
  id: string;
  spacing: BoxSpacing;
}

export type ContainerStylePatch = Partial<Omit<ContainerStyle, 'margin' | 'padding' | 'text'>> & {
  margin?: Partial<BoxSpacing>;
  padding?: Partial<BoxSpacing>;
  text?: Partial<TextStyle>;
};

export interface Container {
  id: string;
  direction: FlexDirection;
  children: Container[];
  text: string;
  imageSrc: string | null;
  imageFit: ImageFit;
  style: ContainerStyle;
}

export interface Slide {
  id: string;
  name: string;
  root: Container;
}

export interface Deck {
  title: string;
  slides: Slide[];
  defaults?: ContainerDefaults;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ComputedNodeLayout {
  id: string;
  container: Container;
  borderBox: Rect;
  contentBox: Rect;
  depth: number;
}

export interface EditorStateSnapshot {
  deck: Deck;
  activeSlideId: string;
  selectedContainerId: string;
  selectedContainerIds: string[];
  defaults: ContainerDefaults;
  canUndo: boolean;
  canRedo: boolean;
}
