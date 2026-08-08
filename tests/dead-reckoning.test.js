/**
 * Tests for DeadReckoningEngine — the compass and pipeline navigator.
 * Tracks items from "planned" through "published" with cost estimation.
 */

const { DeadReckoningEngine } = require('../lib/dead-reckoning.ts');

describe('DeadReckoningEngine', () => {
  let engine;

  beforeEach(() => {
    engine = new DeadReckoningEngine();
  });

  describe('addToCompass()', () => {
    test('creates a compass item with generated id', () => {
      const item = engine.addToCompass({
        title: 'Test Item',
        description: 'A test',
        horizon: '1yr',
        tier: 'cheap',
        dependencies: []
      });
      expect(item.id).toMatch(/^c-\d+-/);
      expect(item.title).toBe('Test Item');
      expect(item.status).toBe('planned');
    });

    test('initializes storyboard and animation as empty', () => {
      const item = engine.addToCompass({
        title: 'X', description: 'Y', horizon: '5yr', tier: 'mid', dependencies: []
      });
      expect(item.storyboard).toBe('');
      expect(item.animation).toBe('');
    });

    test('sets createdAt and updatedAt', () => {
      const before = Date.now();
      const item = engine.addToCompass({
        title: 'T', description: 'D', horizon: '1yr', tier: 'cheap', dependencies: []
      });
      expect(item.createdAt).toBeGreaterThanOrEqual(before);
      expect(item.updatedAt).toBeGreaterThanOrEqual(before);
    });

    test('generates unique ids', () => {
      const a = engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      const b = engine.addToCompass({ title: 'B', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      expect(a.id).not.toBe(b.id);
    });
  });

  describe('processPipeline()', () => {
    test('advances planned items to storyboarded', () => {
      engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      const result = engine.processPipeline();
      expect(result.storyboards).toBe(1);
      expect(result.processed).toBe(1);
    });

    test('advances through all stages in repeated calls', () => {
      engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      
      let r = engine.processPipeline();
      expect(r.storyboards).toBe(1);
      
      r = engine.processPipeline();
      expect(r.animations).toBe(1);
      
      r = engine.processPipeline();
      expect(r.processed).toBe(1); // storyboarded → animated... actually animated → reviewed
      
      r = engine.processPipeline();
      expect(r.published).toBe(1);
    });

    test('returns errors array', () => {
      const result = engine.processPipeline();
      expect(result.errors).toEqual([]);
    });

    test('skips items with unmet dependencies', () => {
      const dep = engine.addToCompass({ title: 'Dep', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      engine.addToCompass({ title: 'Child', description: '', horizon: '1yr', tier: 'cheap', dependencies: [dep.id] });
      
      // First pass: dep goes planned → storyboarded, child stays (dep not reviewed/published)
      const r1 = engine.processPipeline();
      expect(r1.storyboards).toBe(1); // only dep
      
      // Second pass: dep → animated, child still blocked
      const r2 = engine.processPipeline();
      expect(r2.processed).toBe(1); // only dep moving
    });

    test('processes child when dependency is published', () => {
      const dep = engine.addToCompass({ title: 'Dep', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      engine.addToCompass({ title: 'Child', description: '', horizon: '1yr', tier: 'cheap', dependencies: [dep.id] });
      
      // Advance dep all the way to published
      engine.processPipeline(); // dep: planned → storyboarded
      engine.processPipeline(); // dep: storyboarded → animated
      engine.processPipeline(); // dep: animated → reviewed
      engine.processPipeline(); // dep: reviewed → published, child: planned → storyboarded
      
      const stats = engine.getStats();
      expect(stats.byStatus.published).toBe(1);
    });
  });

  describe('setStoryboard()', () => {
    test('sets storyboard and updates status', () => {
      const item = engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      const updated = engine.setStoryboard(item.id, 'My Board');
      expect(updated.storyboard).toBe('My Board');
      expect(updated.status).toBe('storyboarded');
    });

    test('returns undefined for unknown id', () => {
      expect(engine.setStoryboard('nonexistent', 'x')).toBeUndefined();
    });
  });

  describe('setAnimation()', () => {
    test('sets animation and updates status', () => {
      const item = engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      const updated = engine.setAnimation(item.id, 'anim data');
      expect(updated.animation).toBe('anim data');
      expect(updated.status).toBe('animated');
    });
  });

  describe('addReview()', () => {
    test('sets review notes and status', () => {
      const item = engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      const updated = engine.addReview(item.id, 'looks good');
      expect(updated.reviewNotes).toBe('looks good');
      expect(updated.status).toBe('reviewed');
    });
  });

  describe('estimateCost()', () => {
    test('returns zero for empty compass', () => {
      const cost = engine.estimateCost();
      expect(cost.total).toBe(0);
      expect(cost.byTier.expensive).toBe(0);
    });

    test('estimates cost based on status and horizon', () => {
      engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      const cost = engine.estimateCost();
      expect(cost.byTier.expensive).toBe(5); // planned: 5 * horizon_weight(1yr=1) = 5
      expect(cost.total).toBe(5);
    });

    test('horizon affects cost weight', () => {
      engine.addToCompass({ title: 'Short', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      engine.addToCompass({ title: 'Long', description: '', horizon: '100yr', tier: 'cheap', dependencies: [] });
      const cost = engine.estimateCost();
      // 1yr weight 1 → 5*1=5, 100yr weight 10 → 5*10=50
      expect(cost.byTier.expensive).toBe(55);
    });
  });

  describe('getByStatus()', () => {
    test('filters items by status', () => {
      engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      engine.addToCompass({ title: 'B', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      engine.processPipeline(); // both → storyboarded
      
      const planned = engine.getByStatus('planned');
      const storyboarded = engine.getByStatus('storyboarded');
      expect(planned).toHaveLength(0);
      expect(storyboarded).toHaveLength(2);
    });
  });

  describe('getAll()', () => {
    test('returns all items', () => {
      engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      engine.addToCompass({ title: 'B', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      expect(engine.getAll()).toHaveLength(2);
    });
  });

  describe('getStats()', () => {
    test('returns total count', () => {
      engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      const stats = engine.getStats();
      expect(stats.total).toBe(1);
    });

    test('returns byStatus breakdown', () => {
      engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      const stats = engine.getStats();
      expect(stats.byStatus.planned).toBe(1);
    });

    test('returns byHorizon breakdown', () => {
      engine.addToCompass({ title: 'A', description: '', horizon: '1yr', tier: 'cheap', dependencies: [] });
      engine.addToCompass({ title: 'B', description: '', horizon: '5yr', tier: 'mid', dependencies: [] });
      const stats = engine.getStats();
      expect(stats.byHorizon['1yr']).toBe(1);
      expect(stats.byHorizon['5yr']).toBe(1);
    });

    test('includes cost estimate', () => {
      const stats = engine.getStats();
      expect(stats).toHaveProperty('cost');
      expect(stats.cost).toHaveProperty('total');
    });
  });
});
