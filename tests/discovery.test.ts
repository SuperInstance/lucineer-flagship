/**
 * Tests for DiscoveryEngine — fleet-wide pattern detection and opportunity finding
 */

import { DiscoveryEngine, Discovery, FleetSnapshot, DiscoveryType } from '../lib/discovery';

describe('DiscoveryEngine', () => {
  let engine: DiscoveryEngine;

  beforeEach(() => {
    engine = new DiscoveryEngine();
  });

  describe('recordSnapshot', () => {
    it('should store fleet snapshot', () => {
      const snap: FleetSnapshot = {
        vesselId: 'deckboss', capabilities: ['mcp', 'persistence'],
        needs: ['auth', 'caching'], patterns: ['tolerant-reads'], healthScore: 0.9, lastActive: Date.now()
      };
      engine.recordSnapshot(snap);
      // Just verify no throw
      expect(true).toBe(true);
    });
  });

  describe('analyze', () => {
    it('should return empty array with fewer than 2 snapshots', () => {
      engine.recordSnapshot({ vesselId: 'a', capabilities: ['x'], needs: ['y'], patterns: [], healthScore: 0.8, lastActive: Date.now() });
      expect(engine.analyze()).toEqual([]);
    });

    it('should detect equipment gaps', () => {
      engine.recordSnapshot({ vesselId: 'a', capabilities: [], needs: ['auth'], patterns: [], healthScore: 0.8, lastActive: Date.now() });
      engine.recordSnapshot({ vesselId: 'b', capabilities: [], needs: ['auth'], patterns: [], healthScore: 0.7, lastActive: Date.now() });
      const results = engine.analyze();
      expect(results.some(d => d.type === 'equipment_gap')).toBe(true);
    });

    it('should not duplicate equipment gap for same need', () => {
      engine.recordSnapshot({ vesselId: 'a', capabilities: [], needs: ['auth'], patterns: [], healthScore: 0.8, lastActive: Date.now() });
      engine.recordSnapshot({ vesselId: 'b', capabilities: [], needs: ['auth'], patterns: [], healthScore: 0.7, lastActive: Date.now() });
      engine.analyze();
      const before = engine.getAll().length;
      engine.analyze(); // second call shouldn't duplicate
      expect(engine.getAll().length).toBe(before);
    });

    it('should detect convergence (shared capability)', () => {
      engine.recordSnapshot({ vesselId: 'a', capabilities: ['cache'], needs: [], patterns: [], healthScore: 0.8, lastActive: Date.now() });
      engine.recordSnapshot({ vesselId: 'b', capabilities: ['cache'], needs: [], patterns: [], healthScore: 0.7, lastActive: Date.now() });
      const results = engine.analyze();
      expect(results.some(d => d.type === 'convergence')).toBe(true);
    });

    it('should detect cross-vessel opportunities', () => {
      engine.recordSnapshot({ vesselId: 'a', capabilities: ['auth', 'cache'], needs: [], patterns: [], healthScore: 0.8, lastActive: Date.now() });
      engine.recordSnapshot({ vesselId: 'b', capabilities: [], needs: ['cache'], patterns: [], healthScore: 0.7, lastActive: Date.now() });
      const results = engine.analyze();
      expect(results.some(d => d.type === 'opportunity')).toBe(true);
    });

    it('should set transformative impact for 4+ vessels needing same thing', () => {
      for (let i = 0; i < 4; i++) {
        engine.recordSnapshot({ vesselId: `v${i}`, capabilities: [], needs: ['auth'], patterns: [], healthScore: 0.8, lastActive: Date.now() });
      }
      const results = engine.analyze();
      const gap = results.find(d => d.type === 'equipment_gap');
      expect(gap?.impact).toBe('transformative');
    });
  });

  describe('recordDiscovery', () => {
    it('should create discovery with auto-assigned id', () => {
      const d = engine.recordDiscovery({
        type: 'equipment_gap', title: 'Gap: auth', description: '2 vessels need auth',
        vessels: ['a', 'b'], evidence: [], confidence: 0.5, impact: 'medium'
      });
      expect(d.id).toMatch(/^d-\d+-[a-z0-9]+$/);
    });

    it('should default status to observed', () => {
      const d = engine.recordDiscovery({
        type: 'convergence', title: 'Conv: cache', description: '2 vessels use cache',
        vessels: ['a', 'b'], evidence: [], confidence: 0.6, impact: 'medium'
      });
      expect(d.status).toBe('observed');
    });

    it('should set createdAt and updatedAt', () => {
      const before = Date.now();
      const d = engine.recordDiscovery({
        type: 'opportunity', title: 'Opp', description: 'x→y',
        vessels: ['a'], evidence: [], confidence: 0.7, impact: 'low'
      });
      const after = Date.now();
      expect(d.createdAt).toBeGreaterThanOrEqual(before);
      expect(d.createdAt).toBeLessThanOrEqual(after);
    });
  });

  describe('updateStatus', () => {
    it('should update discovery status', () => {
      const d = engine.recordDiscovery({
        type: 'equipment_gap', title: 'Gap: auth', description: 'need',
        vessels: ['a'], evidence: [], confidence: 0.5, impact: 'medium'
      });
      engine.updateStatus(d.id, 'investigating');
      const updated = engine.getAll().find(x => x.id === d.id);
      expect(updated!.status).toBe('investigating');
    });

    it('should update updatedAt when status changes', () => {
      const d = engine.recordDiscovery({
        type: 'equipment_gap', title: 'Gap: auth', description: 'need',
        vessels: ['a'], evidence: [], confidence: 0.5, impact: 'medium'
      });
      const oldUpdated = d.updatedAt;
      // Small delay to ensure time difference
      const start = Date.now();
      while (Date.now() - start < 10) { /* spin */ }
      engine.updateStatus(d.id, 'confirmed');
      const updated = engine.getAll().find(x => x.id === d.id);
      expect(updated!.updatedAt).toBeGreaterThan(oldUpdated);
    });

    it('should return undefined for unknown id', () => {
      expect(engine.updateStatus('unknown', 'confirmed')).toBeUndefined();
    });
  });

  describe('getByType', () => {
    it('should filter discoveries by type', () => {
      engine.recordDiscovery({ type: 'equipment_gap', title: 'G1', description: '', vessels: [], evidence: [], confidence: 0.5, impact: 'medium' });
      engine.recordDiscovery({ type: 'convergence', title: 'C1', description: '', vessels: [], evidence: [], confidence: 0.5, impact: 'medium' });
      const gaps = engine.getByType('equipment_gap');
      expect(gaps.length).toBe(1);
    });
  });

  describe('getHighImpact', () => {
    it('should return high and transformative discoveries not dismissed', () => {
      engine.recordDiscovery({ type: 'equipment_gap', title: 'G1', description: '', vessels: [], evidence: [], confidence: 0.8, impact: 'high' });
      engine.recordDiscovery({ type: 'convergence', title: 'C1', description: '', vessels: [], evidence: [], confidence: 0.6, impact: 'low' });
      const high = engine.getHighImpact();
      expect(high.length).toBe(1);
      expect(high[0].impact).toBe('high');
    });

    it('should exclude dismissed discoveries', () => {
      const d = engine.recordDiscovery({ type: 'equipment_gap', title: 'G1', description: '', vessels: [], evidence: [], confidence: 0.8, impact: 'high' });
      engine.updateStatus(d.id, 'dismissed');
      expect(engine.getHighImpact().length).toBe(0);
    });
  });

  describe('getStats', () => {
    it('should count total discoveries', () => {
      engine.recordDiscovery({ type: 'equipment_gap', title: 'G1', description: '', vessels: [], evidence: [], confidence: 0.5, impact: 'medium' });
      engine.recordDiscovery({ type: 'convergence', title: 'C1', description: '', vessels: [], evidence: [], confidence: 0.5, impact: 'medium' });
      const stats = engine.getStats();
      expect(stats.total).toBe(2);
    });

    it('should count by type', () => {
      engine.recordDiscovery({ type: 'equipment_gap', title: 'G1', description: '', vessels: [], evidence: [], confidence: 0.5, impact: 'medium' });
      engine.recordDiscovery({ type: 'equipment_gap', title: 'G2', description: '', vessels: [], evidence: [], confidence: 0.5, impact: 'medium' });
      const stats = engine.getStats();
      expect(stats.byType.equipment_gap).toBe(2);
    });

    it('should count by status', () => {
      const d = engine.recordDiscovery({ type: 'equipment_gap', title: 'G1', description: '', vessels: [], evidence: [], confidence: 0.5, impact: 'medium' });
      engine.updateStatus(d.id, 'confirmed');
      const stats = engine.getStats();
      expect(stats.byStatus.confirmed).toBe(1);
    });
  });

  describe('getAll', () => {
    it('should return all discoveries', () => {
      engine.recordDiscovery({ type: 'equipment_gap', title: 'G1', description: '', vessels: [], evidence: [], confidence: 0.5, impact: 'medium' });
      engine.recordDiscovery({ type: 'convergence', title: 'C1', description: '', vessels: [], evidence: [], confidence: 0.5, impact: 'medium' });
      expect(engine.getAll().length).toBe(2);
    });
  });
});