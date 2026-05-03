/**
 * Tests for CrystalGraph — intelligence crystallization from fluid to solid
 */

import { CrystalGraph, CrystalState, CrystalQuery } from '../lib/crystal';

describe('CrystalGraph', () => {
  let graph: CrystalGraph;

  beforeEach(() => {
    graph = new CrystalGraph();
  });

  describe('addInsight', () => {
    it('should add a node with fluid state by default', () => {
      const node = graph.addInsight('n1', 'Use caching for repeated queries', 'architect');
      expect(node.id).toBe('n1');
      expect(node.state).toBe('fluid');
      expect(node.uses).toBe(0);
      expect(node.quality).toBe(0.5);
    });

    it('should add a node with custom quality', () => {
      const node = graph.addInsight('n2', 'Batch API calls together', 'performance', 0.9);
      expect(node.quality).toBe(0.9);
    });

    it('should track source', () => {
      const node = graph.addInsight('n3', 'Error handling pattern', 'review');
      expect(node.source).toBe('review');
    });

    it('should initialize bonds and vessels as empty arrays', () => {
      const node = graph.addInsight('n4', 'Test pattern', 'debug');
      expect(node.bonds).toEqual([]);
      expect(node.vessels).toEqual([]);
    });
  });

  describe('recordUse', () => {
    it('should increment use count', () => {
      graph.addInsight('n1', 'Cache pattern', 'architect');
      graph.recordUse('n1', 'deckboss');
      const node = graph.getAll().find(n => n.id === 'n1');
      expect(node!.uses).toBe(1);
    });

    it('should track which vessels used the insight', () => {
      graph.addInsight('n1', 'Cache pattern', 'architect');
      graph.recordUse('n1', 'deckboss');
      graph.recordUse('n1', 'capitaine');
      const node = graph.getAll().find(n => n.id === 'n1');
      expect(node!.vessels).toContain('deckboss');
      expect(node!.vessels).toContain('capitaine');
    });

    it('should not duplicate vessel in list', () => {
      graph.addInsight('n1', 'Cache pattern', 'architect');
      graph.recordUse('n1', 'deckboss');
      graph.recordUse('n1', 'deckboss');
      const node = graph.getAll().find(n => n.id === 'n1');
      expect(node!.vessels.length).toBe(1);
    });

    it('should return undefined for unknown node', () => {
      const result = graph.recordUse('unknown', 'deckboss');
      expect(result).toBeUndefined();
    });
  });

  describe('state promotion', () => {
    it('should promote from fluid to solid at 3 uses', () => {
      graph.addInsight('n1', 'Pattern', 'source');
      graph.recordUse('n1', 'v1');
      graph.recordUse('n1', 'v2');
      let node = graph.getAll().find(n => n.id === 'n1');
      expect(node!.state).toBe('fluid');

      graph.recordUse('n1', 'v3');
      node = graph.getAll().find(n => n.id === 'n1');
      expect(node!.state).toBe('solid');
      expect(node!.promotedAt).toBeDefined();
    });

    it('should promote from solid to gas at 10 uses', () => {
      graph.addInsight('n1', 'Pattern', 'source');
      for (let i = 0; i < 10; i++) graph.recordUse('n1', `v${i}`);
      const node = graph.getAll().find(n => n.id === 'n1');
      expect(node!.state).toBe('gas');
    });

    it('should promote from gas to metastatic at 25 uses', () => {
      graph.addInsight('n1', 'Pattern', 'source');
      for (let i = 0; i < 25; i++) graph.recordUse('n1', `v${i}`);
      const node = graph.getAll().find(n => n.id === 'n1');
      expect(node!.state).toBe('metastatic');
    });

    it('should not re-promote downward', () => {
      graph.addInsight('n1', 'Pattern', 'source');
      for (let i = 0; i < 30; i++) graph.recordUse('n1', `v${i}`);
      const node = graph.getAll().find(n => n.id === 'n1');
      expect(node!.state).toBe('metastatic');
    });
  });

  describe('createBond', () => {
    it('should create bidirectional bond', () => {
      graph.addInsight('n1', 'Pattern A', 'source');
      graph.addInsight('n2', 'Pattern B', 'source');
      graph.createBond('n1', 'n2');

      const n1 = graph.getAll().find(n => n.id === 'n1');
      const n2 = graph.getAll().find(n => n.id === 'n2');
      expect(n1!.bonds).toContain('n2');
      expect(n2!.bonds).toContain('n1');
    });

    it('should increase quality of both nodes', () => {
      graph.addInsight('n1', 'Pattern A', 'source', 0.5);
      graph.addInsight('n2', 'Pattern B', 'source', 0.5);
      graph.createBond('n1', 'n2');

      const n1 = graph.getAll().find(n => n.id === 'n1');
      expect(n1!.quality).toBe(0.52);
    });

    it('should not create duplicate bonds', () => {
      graph.addInsight('n1', 'Pattern A', 'source');
      graph.addInsight('n2', 'Pattern B', 'source');
      graph.createBond('n1', 'n2');
      graph.createBond('n1', 'n2');

      const n1 = graph.getAll().find(n => n.id === 'n1');
      expect(n1!.bonds.filter(b => b === 'n2').length).toBe(1);
    });
  });

  describe('query', () => {
    it('should find nodes matching input words', () => {
      graph.addInsight('n1', 'Use Redis cache for session storage', 'architect');
      graph.addInsight('n2', 'Database connection pooling', 'performance');

      const result = graph.query('cache session');
      expect(result.matchedNodes.length).toBeGreaterThan(0);
      expect(result.matchedNodes).toContain('n1');
    });

    it('should set needsModel false when good match found', () => {
      graph.addInsight('n1', 'Use Redis cache for session storage', 'architect');
      const result = graph.query('Redis cache session');
      expect(result.needsModel).toBe(false);
    });

    it('should set needsModel true when no match found', () => {
      graph.addInsight('n1', 'Use Redis cache', 'architect');
      const result = graph.query('quantum blockchain');
      expect(result.needsModel).toBe(true);
    });

    it('should filter by vessel if provided', () => {
      graph.addInsight('n1', 'Pattern for deckboss', 'source');
      graph.recordUse('n1', 'deckboss');
      const result = graph.query('pattern deckboss', ['deckboss']);
      expect(result.matchedNodes).toContain('n1');
    });

    it('should exclude nodes from other vessels', () => {
      graph.addInsight('n1', 'Pattern for deckboss', 'source');
      graph.recordUse('n1', 'deckboss');
      const result = graph.query('pattern deckboss', ['capitaine']);
      expect(result.matchedNodes).not.toContain('n1');
    });

    it('should return confidence score', () => {
      graph.addInsight('n1', 'Use Redis cache', 'source', 0.9);
      const result = graph.query('Redis');
      expect(result.confidence).toBeGreaterThan(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it('should skip words shorter than 3 chars', () => {
      graph.addInsight('n1', 'Use Redis cache', 'source');
      const result = graph.query('re');
      // 're' is too short to match
      expect(result.matchedNodes.length).toBe(0);
    });

    it('should sort by quality descending', () => {
      graph.addInsight('n1', 'Redis cache pattern', 'source', 0.3);
      graph.addInsight('n2', 'Redis cache pattern', 'source', 0.9);
      const result = graph.query('Redis cache');
      expect(result.matchedNodes[0]).toBe('n2');
    });
  });

  describe('getByState', () => {
    it('should return all nodes in a given state', () => {
      graph.addInsight('n1', 'Fluid pattern', 'source');
      graph.addInsight('n2', 'Solid pattern', 'source');
      graph.addInsight('n3', 'Another fluid', 'source');
      graph.recordUse('n2', 'v1');
      graph.recordUse('n2', 'v2');
      graph.recordUse('n2', 'v3');

      const fluid = graph.getByState('fluid');
      const solid = graph.getByState('solid');
      expect(fluid.length).toBe(2);
      expect(solid.length).toBe(1);
    });
  });

  describe('getStats', () => {
    it('should count total nodes', () => {
      graph.addInsight('n1', 'Pattern 1', 'source');
      graph.addInsight('n2', 'Pattern 2', 'source');
      const stats = graph.getStats();
      expect(stats.total).toBe(2);
    });

    it('should count by state', () => {
      graph.addInsight('n1', 'Pattern 1', 'source');
      graph.addInsight('n2', 'Pattern 2', 'source');
      graph.recordUse('n2', 'v1');
      graph.recordUse('n2', 'v2');
      graph.recordUse('n2', 'v3');
      const stats = graph.getStats();
      expect(stats.byState.fluid).toBe(1);
      expect(stats.byState.solid).toBe(1);
    });

    it('should compute average quality', () => {
      graph.addInsight('n1', 'Pattern 1', 'source', 0.4);
      graph.addInsight('n2', 'Pattern 2', 'source', 0.8);
      const stats = graph.getStats();
      expect(stats.avgQuality).toBeCloseTo(0.6);
    });

    it('should handle empty graph', () => {
      const stats = graph.getStats();
      expect(stats.total).toBe(0);
      expect(stats.avgQuality).toBe(0);
    });
  });

  describe('getAll', () => {
    it('should return all nodes', () => {
      graph.addInsight('n1', 'Pattern 1', 'source');
      graph.addInsight('n2', 'Pattern 2', 'source');
      const all = graph.getAll();
      expect(all.length).toBe(2);
    });
  });
});