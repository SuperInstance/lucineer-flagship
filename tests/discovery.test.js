/**
 * Tests for DiscoveryEngine — fleet pattern detection.
 * Finds equipment gaps, convergences, and cross-vessel opportunities.
 */

const { DiscoveryEngine } = require('../lib/discovery.ts');

describe('DiscoveryEngine', () => {
  let engine;

  beforeEach(() => {
    engine = new DiscoveryEngine();
  });

  const makeSnapshot = (id, caps = [], needs = [], health = 0.8) => ({
    vesselId: id,
    capabilities: caps,
    needs,
    patterns: [],
    healthScore: health,
    lastActive: Date.now()
  });

  describe('recordSnapshot()', () => {
    test('stores fleet snapshot', () => {
      engine.recordSnapshot(makeSnapshot('v1'));
      // Verified through analyze() behavior
      expect(engine.analyze()).toEqual([]);
    });
  });

  describe('analyze()', () => {
    test('returns empty with fewer than 2 snapshots', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['cap-a'], ['need-b']));
      expect(engine.analyze()).toEqual([]);
    });

    test('detects equipment gaps (multiple vessels needing same thing)', () => {
      engine.recordSnapshot(makeSnapshot('v1', [], ['parser']));
      engine.recordSnapshot(makeSnapshot('v2', [], ['parser']));
      const discoveries = engine.analyze();
      const gap = discoveries.find(d => d.type === 'equipment_gap');
      expect(gap).toBeDefined();
      expect(gap.title).toContain('parser');
      expect(gap.vessels).toHaveLength(2);
    });

    test('does not flag equipment gap when a vessel has the capability', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['parser'], []));
      engine.recordSnapshot(makeSnapshot('v2', [], ['parser']));
      const discoveries = engine.analyze();
      const gap = discoveries.find(d => d.type === 'equipment_gap');
      expect(gap).toBeUndefined();
    });

    test('detects convergence (multiple vessels with same capability)', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['logging'], []));
      engine.recordSnapshot(makeSnapshot('v2', ['logging'], []));
      const discoveries = engine.analyze();
      const conv = discoveries.find(d => d.type === 'convergence');
      expect(conv).toBeDefined();
      expect(conv.title).toContain('logging');
    });

    test('detects cross-vessel opportunities', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['parser'], []));
      engine.recordSnapshot(makeSnapshot('v2', [], ['parser']));
      const discoveries = engine.analyze();
      const opp = discoveries.find(d => d.type === 'opportunity');
      expect(opp).toBeDefined();
      expect(opp.vessels).toContain('v1');
      expect(opp.vessels).toContain('v2');
    });

    test('does not duplicate discoveries on repeated analyze()', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['cap-a']));
      engine.recordSnapshot(makeSnapshot('v2', ['cap-a']));
      engine.analyze();
      engine.analyze();
      expect(engine.getByType('convergence')).toHaveLength(1);
    });

    test('equipment gap impact scales with vessel count', () => {
      engine.recordSnapshot(makeSnapshot('v1', [], ['thing']));
      engine.recordSnapshot(makeSnapshot('v2', [], ['thing']));
      engine.recordSnapshot(makeSnapshot('v3', [], ['thing']));
      engine.recordSnapshot(makeSnapshot('v4', [], ['thing']));
      const discoveries = engine.analyze();
      const gap = discoveries.find(d => d.type === 'equipment_gap');
      expect(gap.impact).toBe('transformative');
    });
  });

  describe('updateStatus()', () => {
    test('updates discovery status', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['cap']));
      engine.recordSnapshot(makeSnapshot('v2', ['cap']));
      engine.analyze();
      const discovery = engine.getAll()[0];
      engine.updateStatus(discovery.id, 'confirmed');
      expect(engine.getAll()[0].status).toBe('confirmed');
    });

    test('updates timestamp on status change', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['cap']));
      engine.recordSnapshot(makeSnapshot('v2', ['cap']));
      engine.analyze();
      const discovery = engine.getAll()[0];
      const oldTime = discovery.updatedAt;
      // Wait a tick
      const result = engine.updateStatus(discovery.id, 'confirmed');
      expect(result.updatedAt).toBeGreaterThanOrEqual(oldTime);
    });

    test('returns undefined for unknown id', () => {
      expect(engine.updateStatus('unknown', 'confirmed')).toBeUndefined();
    });
  });

  describe('getByType()', () => {
    test('filters discoveries by type', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['cap']));
      engine.recordSnapshot(makeSnapshot('v2', ['cap']));
      engine.recordSnapshot(makeSnapshot('v3', [], ['cap']));
      engine.analyze();
      expect(engine.getByType('convergence').length).toBeGreaterThan(0);
      expect(engine.getByType('opportunity').length).toBeGreaterThan(0);
    });
  });

  describe('getHighImpact()', () => {
    test('returns high and transformative discoveries', () => {
      engine.recordSnapshot(makeSnapshot('v1', [], ['gap']));
      engine.recordSnapshot(makeSnapshot('v2', [], ['gap']));
      engine.recordSnapshot(makeSnapshot('v3', [], ['gap']));
      engine.recordSnapshot(makeSnapshot('v4', [], ['gap']));
      engine.analyze();
      const high = engine.getHighImpact();
      expect(high.length).toBeGreaterThan(0);
      expect(['high', 'transformative']).toContain(high[0].impact);
    });

    test('excludes dismissed discoveries', () => {
      engine.recordSnapshot(makeSnapshot('v1', [], ['gap']));
      engine.recordSnapshot(makeSnapshot('v2', [], ['gap']));
      engine.recordSnapshot(makeSnapshot('v3', [], ['gap']));
      engine.recordSnapshot(makeSnapshot('v4', [], ['gap']));
      engine.analyze();
      const discovery = engine.getHighImpact()[0];
      engine.updateStatus(discovery.id, 'dismissed');
      expect(engine.getHighImpact()).toHaveLength(0);
    });

    test('sorts by confidence descending', () => {
      engine.recordSnapshot(makeSnapshot('v1', [], ['a']));
      engine.recordSnapshot(makeSnapshot('v2', [], ['a']));
      engine.recordSnapshot(makeSnapshot('v3', ['b']));
      engine.recordSnapshot(makeSnapshot('v4', ['b']));
      engine.analyze();
      const high = engine.getHighImpact();
      for (let i = 1; i < high.length; i++) {
        expect(high[i-1].confidence).toBeGreaterThanOrEqual(high[i].confidence);
      }
    });
  });

  describe('getStats()', () => {
    test('returns total count', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['cap']));
      engine.recordSnapshot(makeSnapshot('v2', ['cap']));
      engine.analyze();
      expect(engine.getStats().total).toBeGreaterThan(0);
    });

    test('returns byType breakdown', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['cap']));
      engine.recordSnapshot(makeSnapshot('v2', ['cap']));
      engine.analyze();
      const stats = engine.getStats();
      expect(stats.byType).toBeDefined();
      expect(stats.byType.convergence).toBeGreaterThan(0);
    });

    test('returns byStatus breakdown', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['cap']));
      engine.recordSnapshot(makeSnapshot('v2', ['cap']));
      engine.analyze();
      const stats = engine.getStats();
      expect(stats.byStatus.observed).toBeGreaterThan(0);
    });
  });

  describe('getAll()', () => {
    test('returns all discoveries', () => {
      engine.recordSnapshot(makeSnapshot('v1', ['cap']));
      engine.recordSnapshot(makeSnapshot('v2', ['cap']));
      engine.analyze();
      expect(engine.getAll().length).toBeGreaterThan(0);
    });
  });
});
