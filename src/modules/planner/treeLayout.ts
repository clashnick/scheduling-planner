export type LayoutNode<T> = { item: T; x: number; y: number; depth: number; children: LayoutNode<T>[] };
export type Layout<T> = { nodes: LayoutNode<T>[]; edges: [LayoutNode<T>, LayoutNode<T>][]; width: number; height: number };

export const NODE_W = 120;
export const NODE_H = 64;
const GAP_X = 14;
const GAP_Y = 44;

/**
 * Top-down tree layout for any tree of `{ children }`. Leaves sit side by side in
 * order; every parent is centred over its children. x/y are top-left corners.
 */
export function layoutTree<T extends { children: T[] }>(root: T): Layout<T> {
  let nextLeafX = 0;
  const nodes: LayoutNode<T>[] = [];
  const edges: [LayoutNode<T>, LayoutNode<T>][] = [];

  const place = (item: T, depth: number): LayoutNode<T> => {
    const children = item.children.map((k) => place(k, depth + 1));
    let x: number;
    if (children.length) {
      x = (children[0]!.x + children[children.length - 1]!.x) / 2;
    } else {
      x = nextLeafX;
      nextLeafX += NODE_W + GAP_X;
    }
    const node: LayoutNode<T> = { item, x, y: depth * (NODE_H + GAP_Y), depth, children };
    nodes.push(node);
    for (const c of children) edges.push([node, c]);
    return node;
  };

  place(root, 0);
  const width = Math.max(NODE_W, nextLeafX - GAP_X);
  const maxDepth = nodes.reduce((m, n) => Math.max(m, n.depth), 0);
  return { nodes, edges, width, height: (maxDepth + 1) * NODE_H + maxDepth * GAP_Y };
}
