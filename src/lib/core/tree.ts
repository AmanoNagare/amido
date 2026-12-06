import {
  cloneContainerStyle,
  createContainerNode,
  createWrapperContainer,
  createZeroSpacing,
  defaultIdGenerator,
} from './factory';
import type {
  Container,
  ContainerStyle,
  ContainerStylePatch,
  Direction,
  FlexDirection,
  IdGenerator,
  ImageFit,
  TextStyle,
} from './types';

export interface CreateContainerResult {
  root: Container;
  createdId: string;
}

export interface DeleteContainerResult {
  root: Container;
  deleted: boolean;
  parentId: string | null;
}

export function directionToAxis(direction: Direction): FlexDirection {
  return direction === 'left' || direction === 'right' ? 'row' : 'column';
}

export function isPrependDirection(direction: Direction): boolean {
  return direction === 'left' || direction === 'top';
}

export function findContainer(root: Container, id: string): Container | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findContainer(child, id);
    if (found) return found;
  }
  return null;
}

export function findParent(root: Container, id: string): Container | null {
  for (const child of root.children) {
    if (child.id === id) return root;
    const found = findParent(child, id);
    if (found) return found;
  }
  return null;
}

export function findPath(root: Container, id: string): Container[] {
  if (root.id === id) return [root];
  for (const child of root.children) {
    const sub = findPath(child, id);
    if (sub.length > 0) {
      return [root, ...sub];
    }
  }
  return [];
}

function splitTargetContainer(
  target: Container,
  direction: Direction,
  isRoot: boolean,
  idGen: IdGenerator,
  newContainerStyle?: Partial<ContainerStyle>,
): { updated: Container; createdId: string } {
  const requestedAxis = directionToAxis(direction);
  const prepend = isPrependDirection(direction);
  const makeNewChild = () =>
    createContainerNode(idGen(), newContainerStyle ? { style: newContainerStyle } : undefined);

  // Case 1: Leaf node (no children yet)
  if (target.children.length === 0) {
    // Subcase 1a: Text- or image-filled leaf -> preserve existing content & visual style in 1st child, create empty 2nd child
    if (target.text.trim().length > 0 || target.imageSrc !== null) {
      const preservedStyle = cloneContainerStyle(target.style);
      preservedStyle.margin = createZeroSpacing();
      preservedStyle.flexGrow = 1;

      const preservedChild: Container = {
        id: idGen(),
        direction: 'column',
        children: [],
        text: target.text,
        imageSrc: target.imageSrc,
        imageFit: target.imageFit,
        style: preservedStyle,
      };

      const createdChild = makeNewChild();
      const nextChildren = prepend
        ? [createdChild, preservedChild]
        : [preservedChild, createdChild];

      const parentStyle = cloneContainerStyle(target.style);
      parentStyle.padding = createZeroSpacing();
      parentStyle.borderWidth = 0;
      parentStyle.borderRadius = 0;
      if (!isRoot) {
        parentStyle.backgroundColor = 'transparent';
        parentStyle.backgroundAlpha = 0;
      }

      return {
        updated: {
          ...target,
          direction: requestedAxis,
          text: '',
          imageSrc: null,
          imageFit: 'contain',
          style: parentStyle,
          children: nextChildren,
        },
        createdId: createdChild.id,
      };
    }

    // Subcase 1b: Empty leaf -> create 1 empty child inside regardless of direction
    const createdChild = makeNewChild();
    return {
      updated: {
        ...target,
        direction: requestedAxis,
        children: [createdChild],
      },
      createdId: createdChild.id,
    };
  }

  // Case 2: Branch node with 1 child -> switch axis cleanly without redundant wrapper
  if (target.children.length === 1) {
    const createdChild = makeNewChild();
    const existingChild = target.children[0];
    const nextChildren = prepend ? [createdChild, existingChild] : [existingChild, createdChild];

    return {
      updated: {
        ...target,
        direction: requestedAxis,
        children: nextChildren,
      },
      createdId: createdChild.id,
    };
  }

  // Case 3: Branch node with 2+ children on same axis -> add parallel child
  if (target.direction === requestedAxis) {
    const createdChild = makeNewChild();
    const nextChildren = prepend
      ? [createdChild, ...target.children]
      : [...target.children, createdChild];

    return {
      updated: {
        ...target,
        children: nextChildren,
      },
      createdId: createdChild.id,
    };
  }

  // Case 4: Branch node with 2+ children on orthogonal axis -> wrap existing children to preserve layout
  const wrapper = createWrapperContainer(idGen(), target.direction, target.children);
  const createdChild = makeNewChild();
  const nextChildren = prepend ? [createdChild, wrapper] : [wrapper, createdChild];

  return {
    updated: {
      ...target,
      direction: requestedAxis,
      children: nextChildren,
    },
    createdId: createdChild.id,
  };
}

export function createContainer(
  root: Container,
  targetId: string,
  direction: Direction,
  idGen: IdGenerator = defaultIdGenerator,
  newContainerStyle?: Partial<ContainerStyle>,
): CreateContainerResult {
  let createdId: string | null = null;

  function visit(node: Container, isRoot: boolean): Container {
    if (node.id === targetId) {
      const split = splitTargetContainer(node, direction, isRoot, idGen, newContainerStyle);
      createdId = split.createdId;
      return split.updated;
    }

    let changed = false;
    const nextChildren = node.children.map((child) => {
      if (createdId !== null) return child;
      const updatedChild = visit(child, false);
      if (updatedChild !== child) {
        changed = true;
      }
      return updatedChild;
    });

    return changed ? { ...node, children: nextChildren } : node;
  }

  const updatedRoot = visit(root, true);
  if (createdId === null) {
    throw new Error(`Target container "${targetId}" was not found.`);
  }

  return {
    root: updatedRoot,
    createdId,
  };
}

function isZeroSpacing(spacing: { top: number; right: number; bottom: number; left: number }): boolean {
  return spacing.top === 0 && spacing.right === 0 && spacing.bottom === 0 && spacing.left === 0;
}

export function isTransparentStructuralWrapper(node: Container): boolean {
  if (node.text.trim().length > 0 || node.imageSrc !== null) return false;
  const s = node.style;
  if (!isZeroSpacing(s.margin) || !isZeroSpacing(s.padding)) return false;
  const hasVisibleBorder = s.borderWidth > 0 && s.borderStyle !== 'none' && s.borderAlpha > 0;
  if (hasVisibleBorder) return false;
  const hasVisibleBg =
    s.backgroundAlpha > 0 && s.backgroundColor.trim().toLowerCase() !== 'transparent';
  if (hasVisibleBg) return false;
  return true;
}

function normalizeStructuralWrappers(node: Container, isRoot: boolean): Container | null {
  let changed = false;
  const normalizedChildren: Container[] = [];

  for (const child of node.children) {
    const normalized = normalizeStructuralWrappers(child, false);
    if (normalized === null) {
      changed = true;
      continue;
    }
    if (normalized !== child) {
      changed = true;
    }
    normalizedChildren.push(normalized);
  }

  const current = changed ? { ...node, children: normalizedChildren } : node;

  if (!isRoot && isTransparentStructuralWrapper(current)) {
    if (current.children.length === 0) {
      return null;
    }
    if (current.children.length === 1) {
      const sole = current.children[0];
      return {
        ...sole,
        style: {
          ...sole.style,
          flexGrow: current.style.flexGrow,
        },
      };
    }
  }

  return current;
}

export function deleteContainer(root: Container, targetId: string): DeleteContainerResult {
  if (root.id === targetId) {
    return { root, deleted: false, parentId: null };
  }

  const ancestorIds = findPath(root, targetId)
    .slice(0, -1)
    .map((n) => n.id);
  let deleted = false;
  let parentId: string | null = null;

  function visit(node: Container): Container {
    if (deleted) return node;

    const index = node.children.findIndex((c) => c.id === targetId);
    if (index !== -1) {
      deleted = true;
      parentId = node.id;
      return {
        ...node,
        children: [...node.children.slice(0, index), ...node.children.slice(index + 1)],
      };
    }

    let changed = false;
    const nextChildren = node.children.map((child) => {
      const updated = visit(child);
      if (updated !== child) changed = true;
      return updated;
    });

    return changed ? { ...node, children: nextChildren } : node;
  }

  const rawRoot = visit(root);
  if (!deleted) {
    return { root, deleted: false, parentId: null };
  }

  const updatedRoot = normalizeStructuralWrappers(rawRoot, true) ?? rawRoot;
  let resolvedParentId: string | null = parentId;
  if (resolvedParentId && !findContainer(updatedRoot, resolvedParentId)) {
    resolvedParentId = null;
    for (let i = ancestorIds.length - 1; i >= 0; i--) {
      if (findContainer(updatedRoot, ancestorIds[i])) {
        resolvedParentId = ancestorIds[i];
        break;
      }
    }
    resolvedParentId = resolvedParentId ?? updatedRoot.id;
  }

  return { root: updatedRoot, deleted: true, parentId: resolvedParentId };
}

function mapContainer(
  root: Container,
  targetId: string,
  updater: (node: Container) => Container,
): Container {
  if (root.id === targetId) {
    return updater(root);
  }
  let changed = false;
  const nextChildren = root.children.map((child) => {
    const updated = mapContainer(child, targetId, updater);
    if (updated !== child) changed = true;
    return updated;
  });
  return changed ? { ...root, children: nextChildren } : root;
}

export function updateContainerText(root: Container, targetId: string, text: string): Container {
  return mapContainer(root, targetId, (node) => ({
    ...node,
    text,
  }));
}

export function setContainerImage(
  root: Container,
  targetId: string,
  imageSrc: string,
  fit?: ImageFit,
): Container {
  return mapContainer(root, targetId, (node) => ({
    ...node,
    imageSrc,
    imageFit: fit ?? node.imageFit ?? 'contain',
  }));
}

export function updateContainerImageFit(
  root: Container,
  targetId: string,
  fit: ImageFit,
): Container {
  return mapContainer(root, targetId, (node) => ({
    ...node,
    imageFit: fit,
  }));
}

export function clearContainerImage(root: Container, targetId: string): Container {
  return mapContainer(root, targetId, (node) => ({
    ...node,
    imageSrc: null,
  }));
}

export interface SwapContainersResult {
  root: Container;
  swapped: boolean;
}

export function canSwapContainers(root: Container, idA: string, idB: string): boolean {
  if (!idA || !idB || idA === idB) return false;
  if (idA === root.id || idB === root.id) return false;
  const nodeA = findContainer(root, idA);
  const nodeB = findContainer(root, idB);
  if (!nodeA || !nodeB) return false;
  // Reject ancestor-descendant pairs to avoid cycles or subtree loss
  if (findContainer(nodeA, idB) !== null || findContainer(nodeB, idA) !== null) {
    return false;
  }
  return true;
}

export function swapContainers(
  root: Container,
  idA: string,
  idB: string,
): SwapContainersResult {
  if (!canSwapContainers(root, idA, idB)) {
    return { root, swapped: false };
  }
  const nodeA = findContainer(root, idA)!;
  const nodeB = findContainer(root, idB)!;

  function visit(node: Container): Container {
    if (node.id === idA) return nodeB;
    if (node.id === idB) return nodeA;

    let changed = false;
    const nextChildren = node.children.map((child) => {
      const updated = visit(child);
      if (updated !== child) changed = true;
      return updated;
    });
    return changed ? { ...node, children: nextChildren } : node;
  }

  return {
    root: visit(root),
    swapped: true,
  };
}

export function getAdjacentSiblingId(
  root: Container,
  targetId: string,
  offset: -1 | 1,
): string | null {
  const parent = findParent(root, targetId);
  if (!parent) return null;
  const index = parent.children.findIndex((c) => c.id === targetId);
  if (index === -1) return null;
  const neighborIndex = index + offset;
  if (neighborIndex < 0 || neighborIndex >= parent.children.length) return null;
  return parent.children[neighborIndex].id;
}

export function findFirstLeaf(root: Container): Container {
  if (root.children.length === 0) return root;
  return findFirstLeaf(root.children[0]);
}

function clampAlpha(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;
}

export function applyStylePatch(
  style: ContainerStyle,
  patch: ContainerStylePatch,
): ContainerStyle {
  return {
    ...style,
    ...(patch.borderWidth !== undefined ? { borderWidth: Math.max(0, patch.borderWidth) } : {}),
    ...(patch.borderColor !== undefined ? { borderColor: patch.borderColor } : {}),
    ...(patch.borderStyle !== undefined ? { borderStyle: patch.borderStyle } : {}),
    ...(patch.borderRadius !== undefined
      ? { borderRadius: Math.max(0, patch.borderRadius) }
      : {}),
    ...(patch.borderAlpha !== undefined ? { borderAlpha: clampAlpha(patch.borderAlpha) } : {}),
    ...(patch.backgroundColor !== undefined ? { backgroundColor: patch.backgroundColor } : {}),
    ...(patch.backgroundAlpha !== undefined
      ? { backgroundAlpha: clampAlpha(patch.backgroundAlpha) }
      : {}),
    ...(patch.flexGrow !== undefined ? { flexGrow: Math.max(0.1, patch.flexGrow) } : {}),
    margin: patch.margin
      ? {
          top: Math.max(0, patch.margin.top ?? style.margin.top),
          right: Math.max(0, patch.margin.right ?? style.margin.right),
          bottom: Math.max(0, patch.margin.bottom ?? style.margin.bottom),
          left: Math.max(0, patch.margin.left ?? style.margin.left),
        }
      : { ...style.margin },
    padding: patch.padding
      ? {
          top: Math.max(0, patch.padding.top ?? style.padding.top),
          right: Math.max(0, patch.padding.right ?? style.padding.right),
          bottom: Math.max(0, patch.padding.bottom ?? style.padding.bottom),
          left: Math.max(0, patch.padding.left ?? style.padding.left),
        }
      : { ...style.padding },
    text: patch.text
      ? {
          ...style.text,
          ...patch.text,
          fontSize: Math.max(6, patch.text.fontSize ?? style.text.fontSize),
        }
      : { ...style.text },
  };
}

function applyStylePatchToNode(node: Container, patch: ContainerStylePatch): Container {
  return {
    ...node,
    style: applyStylePatch(node.style, patch),
  };
}

export function updateContainerStyle(
  root: Container,
  targetId: string,
  patch: ContainerStylePatch,
): Container {
  return mapContainer(root, targetId, (node) => applyStylePatchToNode(node, patch));
}

export function updateContainersStyleBatch(
  root: Container,
  patches: Record<string, ContainerStylePatch>,
): Container {
  function visit(node: Container): Container {
    const patch = patches[node.id];
    const updatedSelf = patch ? applyStylePatchToNode(node, patch) : node;

    let childrenChanged = false;
    const nextChildren = updatedSelf.children.map((child) => {
      const updatedChild = visit(child);
      if (updatedChild !== child) childrenChanged = true;
      return updatedChild;
    });

    if (childrenChanged) {
      return { ...updatedSelf, children: nextChildren };
    }
    return updatedSelf;
  }

  return visit(root);
}

export function updateContainerTextStyle(
  root: Container,
  targetId: string,
  textPatch: Partial<TextStyle>,
): Container {
  return updateContainerStyle(root, targetId, { text: textPatch });
}
