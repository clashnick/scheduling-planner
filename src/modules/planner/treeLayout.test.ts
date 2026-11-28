import { NODE_W, layoutTree } from './treeLayout';

type N = { id: string; children: N[] };
const n = (id: string, ...children: N[]): N => ({ id, children });

describe('layoutTree', () => {
  const root = n('root', n('a', n('a1'), n('a2')), n('b'));
  const L = layoutTree(root);
  const at = (id: string) => L.nodes.find((x) => x.item.id === id)!;

  it('puts leaves side by side without overlap', () => {
    const leaves = L.nodes.filter((x) => !x.children.length).sort((p, q) => p.x - q.x);
    leaves.slice(1).forEach((x, i) => expect(x.x - leaves[i]!.x).toBeGreaterThanOrEqual(NODE_W));
  });
  it('centres a parent over its children', () => {
    expect(at('a').x).toBe((at('a1').x + at('a2').x) / 2);
    expect(at('root').x).toBe((at('a').x + at('b').x) / 2);
  });
  it('stacks depths downwards and links every child', () => {
    expect(at('root').y).toBeLessThan(at('a').y);
    expect(at('a').y).toBeLessThan(at('a1').y);
    expect(L.edges).toHaveLength(4);
  });
  it('handles a root with no children', () => {
    const e = layoutTree(n('solo'));
    expect(e.nodes).toHaveLength(1);
    expect(e.width).toBe(NODE_W);
  });
});
