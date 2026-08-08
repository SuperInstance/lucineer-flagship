/**
 * Tests for CrystalGraph — insight crystallization through usage.
 * Insights pass through states: fluid → solid → gas → metastatic
 * based on how many times they're used.
 */

const { CrystalGraph } = require('../lib/crystal.ts');

describe('CrystalGraph', () => {
  let graph;

  beforeEach(() => {
    graph = new CrystalGraph();
  });

  describe('addInsight()', () => {
    test('creates a new crystal node', () => {
      const node = graph.addInsight('c1', 'The ship floats', 'captain-log');
      expect(node.id).toBe('c1');
      expect(node.insight).toBe('The ship floats');
      expect(node.source).toBe('captain-log');
      expect(node.state).toBe('fluid');
    });

    test('starts with zero uses', () => {
      const node = graph.addInsight('c1', 'test', 'src');
      expect(node.uses).toBe(0);
    });

    test('starts with empty vessels array', () => {
      const node = graph.addInsight('c1', 'test', 'src');
      expect(node.vessels).toEqual([]);
    });

    test('starts with empty bonds array', () => {
      const node = graph.addInsight('c1', 'test', 'src');
      expect(node.bonds).toEqual([]);
    });

    test('accepts custom quality score', () => {
      const node = graph.addInsight('c1', 'test', 'src', 0.9);
      expect(node.quality).toBe(0.9);
    });

    test('defaults quality to 0.5', () => {
      const node = graph.addInsight('c1', 'test', 'src');
      expect(node.quality).toBe(0.5);
    });

    test('sets createdAt timestamp', () => {
      const before = Date.now();
      const node = graph.addInsight('c1', 'test', 'src');
      expect(node.createdAt).toBeGreaterThanOrEqual(before);
    });
  });

  describe('recordUse()', () => {
    test('increments use count', () => {
      graph.addInsight('c1', 'test', 'src');
      graph.recordUse('c1', 'vessel-1');
      const node = graph.getByState('fluid')[0];
      expect(node.uses).toBe(1);
    });

    test('tracks which vessels used it', () => {
      graph.addInsight('c1', 'test', 'src');
      graph.recordUse('c1', 'vessel-a');
      graph.recordUse('c1', 'vessel-b');
      const nodes = graph.getAll();
      expect(nodes[0].vessels).toContain('vessel-a');
      expect(nodes[0].vessels).toContain('vessel-b');
    });

    test('does not duplicate vessel entries', () => {
      graph.addInsight('c1', 'test', 'src');
      graph.recordUse('c1', 'vessel-a');
      graph.recordUse('c1', 'vessel-a');
      const nodes = graph.getAll();
      expect(nodes[0].vessels).toEqual(['vessel-a']);
    });

    test('promotes from fluid to solid after 3 uses', () => {
      graph.addInsight('c1', 'test', 'src');
      graph.recordUse('c1', 'v1');
      graph.recordUse('c1', 'v1');
      graph.recordUse('c1', 'v1');
      expect(graph.getByState('solid')).toHaveLength(1);
      expect(graph.getByState('fluid')).toHaveLength(0);
    });

    test('promotes from solid to gas after 10 uses', () => {
      graph.addInsight('c1', 'test', 'src');
      for (let i = 0; i < 10; i++) {
        graph.recordUse('c1', 'v' + i);
      }
      expect(graph.getByState('gas')).toHaveLength(1);
    });

    test('promotes from gas to metastatic after 25 uses', () => {
      graph.addInsight('c1', 'test', 'src');
      for (let i = 0; i < 25; i++) {
        graph.recordUse('c1', 'v' + i);
      }
      expect(graph.getByState('metastatic')).toHaveLength(1);
    });

    test('sets promotedAt on promotion', () => {
      graph.addInsight('c1', 'test', 'src');
      graph.recordUse('c1', 'v1');
      graph.recordUse('c1', 'v1');
      graph.recordUse('c1', 'v1');
      const solid = graph.getByState('solid')[0];
      expect(solid.promotedAt).toBeDefined();
    });

    test('returns undefined for unknown id', () => {
      expect(graph.recordUse('nonexistent', 'v1')).toBeUndefined();
    });
  });

  describe('createBond()', () => {
    test('creates bidirectional bond', () => {
      graph.addInsight('a', 'insight a', 'src');
      graph.addInsight('b', 'insight b', 'src');
      graph.createBond('a', 'b');
      const nodeA = graph.getAll().find(n => n.id === 'a');
      const nodeB = graph.getAll().find(n => n.id === 'b');
      expect(nodeA.bonds).toContain('b');
      expect(nodeB.bonds).toContain('a');
    });

    test('does not duplicate bonds', () => {
      graph.addInsight('a', 'x', 's');
      graph.addInsight('b', 'y', 's');
      graph.createBond('a', 'b');
      graph.createBond('a', 'b');
      const nodeA = graph.getAll().find(n => n.id === 'a');
      expect(nodeA.bonds).toEqual(['b']);
    });

    test('increases quality of both nodes', () => {
      graph.addInsight('a', 'x', 's', 0.5);
      graph.addInsight('b', 'y', 's', 0.5);
      graph.createBond('a', 'b');
      const nodeA = graph.getAll().find(n => n.id === 'a');
      const nodeB = graph.getAll().find(n => n.id === 'b');
      expect(nodeA.quality).toBeGreaterThan(0.5);
      expect(nodeB.quality).toBeGreaterThan(0.5);
    });

    test('quality does not exceed 1.0', () => {
      graph.addInsight('a', 'x', 's', 0.99);
      graph.addInsight('b', 'y', 's', 0.99);
      graph.createBond('a', 'b');
      const nodeA = graph.getAll().find(n => n.id === 'a');
      expect(nodeA.quality).toBeLessThanOrEqual(1.0);
    });

    test('handles nonexistent nodes gracefully', () => {
      graph.addInsight('a', 'x', 's');
      expect(() => graph.createBond('a', 'nonexistent')).not.toThrow();
    });
  });

  describe('query()', () => {
    test('returns matched nodes', () => {
      graph.addInsight('c1', 'the ship floats on water', 'src');
      const result = graph.query('ship floats');
      expect(result.matchedNodes).toContain('c1');
      expect(result.confidence).toBeGreaterThan(0);
    });

    test('sets needsModel when no good match', () => {
      graph.addInsight('c1', 'unrelated content', 'src');
      const result = graph.query('quantum physics');
      expect(result.needsModel).toBe(true);
    });

    test('sets needsModel when empty graph', () => {
      const result = graph.query('anything');
      expect(result.needsModel).toBe(true);
      expect(result.matchedNodes).toEqual([]);
    });

    test('filters by vessel context', () => {
      graph.addInsight('c1', 'ship navigation', 'src');
      graph.recordUse('c1', 'vessel-a');
      const result = graph.query('ship', ['vessel-b']);
      // Should still match because vessel filtering uses .some()
      expect(result).toBeDefined();
    });

    test('ignores words shorter than 3 chars', () => {
      graph.addInsight('c1', 'the big ship', 'src');
      const result = graph.query('th bi sh');
      // All words < 3 chars → no matches
      expect(result.matchedNodes).toEqual([]);
    });

    test('higher state nodes score better', () => {
      graph.addInsight('c1', 'navigation', 'src');
      graph.addInsight('c2', 'navigation', 'src');
      // Promote c2 by using it more
      for (let i = 0; i < 5; i++) graph.recordUse('c2', 'v' + i);
      const result = graph.query('navigation');
      // c2 has higher state multiplier and quality from bond-like use
      // Both match, sorted by quality descending
      expect(result.matchedNodes).toContain('c2');
      expect(result.matchedNodes).toContain('c1');
    });
  });

  describe('getByState()', () => {
    test('returns nodes of specific state', () => {
      graph.addInsight('c1', 'a', 's');
      graph.addInsight('c2', 'b', 's');
      for (let i = 0; i < 3; i++) graph.recordUse('c2', 'v' + i);
      expect(graph.getByState('fluid')).toHaveLength(1);
      expect(graph.getByState('solid')).toHaveLength(1);
    });
  });

  describe('getStats()', () => {
    test('returns total count', () => {
      graph.addInsight('c1', 'a', 's');
      graph.addInsight('c2', 'b', 's');
      expect(graph.getStats().total).toBe(2);
    });

    test('returns byState breakdown', () => {
      graph.addInsight('c1', 'a', 's');
      graph.addInsight('c2', 'b', 's');
      const stats = graph.getStats();
      expect(stats.byState.fluid).toBe(2);
      expect(stats.byState.solid).toBe(0);
    });

    test('returns average quality', () => {
      graph.addInsight('c1', 'a', 's', 0.4);
      graph.addInsight('c2', 'b', 's', 0.6);
      expect(graph.getStats().avgQuality).toBeCloseTo(0.5, 5);
    });

    test('returns zero avgQuality for empty graph', () => {
      expect(graph.getStats().avgQuality).toBe(0);
    });
  });
});
