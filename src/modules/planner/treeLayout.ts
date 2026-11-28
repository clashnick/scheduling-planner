import { sortTasks, type Task } from '../../../core/planner';

export type LayoutNode = { task: Task | null; x: number; y: number; depth: number; children: LayoutNode[] };
export type Layout = { nodes: LayoutNode[]; edges: [LayoutNode, LayoutNode][]; width: number; height: number };

export const NODE_W = 120;
export const NODE_H = 64;
const GAP_X = 14;
const GAP_Y = 44;

/**
 * Top-down tree layout. Leaves sit side by side in order; every parent is centred
 * over its children. x/y are the top-left corners. The root (task = null) is the goal.
 */
export function layoutTree(tasks: Task[]): Layout {
  let nextLeafX = 0;
  const nodes: LayoutNode[] = [];
  const edges: [LayoutNode, LayoutNode][] = [];

  const place = (task: Task | null, kids: Task[], depth: number): LayoutNode => {
    const children = sortTasks(kids).map((k) => place(k, k.tasks, depth + 1));
    let x: number;
    if (children.length) {
      x = (children[0]!.x + children[children.length - 1]!.x) / 2;
    } else {
      x = nextLeafX;
      nextLeafX += NODE_W + GAP_X;
    }
    const node: LayoutNode = { task, x, y: depth * (NODE_H + GAP_Y), depth, children };
    nodes.push(node);
    for (const c of children) edges.push([node, c]);
    return node;
  };

  place(null, tasks, 0);
  const width = Math.max(NODE_W, nextLeafX - GAP_X);
  const maxDepth = nodes.reduce((m, n) => Math.max(m, n.depth), 0);
  return { nodes, edges, width, height: (maxDepth + 1) * NODE_H + maxDepth * GAP_Y };
}
