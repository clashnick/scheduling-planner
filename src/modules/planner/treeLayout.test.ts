import { task } from '../../../core/planner/fixtures';
import { NODE_W, layoutTree } from './treeLayout';

const t = (id: string, start: string, kids: ReturnType<typeof task>[] = []) => task({ id, start, end: start, tasks: kids });

describe('layoutTree', () => {
  const tree = [t('a', '2026-03-01', [t('a1', '2026-03-01'), t('a2', '2026-03-02')]), t('b', '2026-03-03')];
  const L = layoutTree(tree);
  const at = (id: string | null) => L.nodes.find((n) => (n.task?.id ?? null) === id)!;

  it('puts leaves side by side without overlap', () => {
    const leaves = L.nodes.filter((n) => !n.children.length).sort((p, q) => p.x - q.x);
    leaves.slice(1).forEach((n, i) => expect(n.x - leaves[i]!.x).toBeGreaterThanOrEqual(NODE_W));
  });
  it('centres a parent over its children', () => {
    expect(at('a').x).toBe((at('a1').x + at('a2').x) / 2);
    expect(at(null).x).toBe((at('a').x + at('b').x) / 2);
  });
  it('stacks depths downwards and links every child', () => {
    expect(at(null).y).toBeLessThan(at('a').y);
    expect(at('a').y).toBeLessThan(at('a1').y);
    expect(L.edges).toHaveLength(4);
  });
  it('handles a goal with no tasks', () => {
    const e = layoutTree([]);
    expect(e.nodes).toHaveLength(1);
    expect(e.width).toBe(NODE_W);
  });
});
