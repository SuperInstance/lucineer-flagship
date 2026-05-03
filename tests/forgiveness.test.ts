/**
 * Tests for ForgivenessEngine — offense tracking and quarantine management
 */

import { ForgivenessEngine, Offense, ForgivenessState } from '../lib/forgiveness';

describe('ForgivenessEngine', () => {
  let engine: ForgivenessEngine;

  beforeEach(() => {
    engine = new ForgivenessEngine();
  });

  describe('recordOffense', () => {
    it('should create offense record for entity', () => {
      const offense: Offense = {
        id: 'o1', entityId: 'agent-1', type: 'crash',
        severity: 0.8, timestamp: Date.now(), context: 'null pointer', resolved: false
      };
      const state = engine.recordOffense(offense);
      expect(state.entityId).toBe('agent-1');
      expect(state.offenseCount).toBe(1);
    });

    it('should accumulate multiple offenses', () => {
      const o1: Offense = { id: 'o1', entityId: 'a', type: 'timeout', severity: 0.5, timestamp: Date.now(), context: '', resolved: false };
      const o2: Offense = { id: 'o2', entityId: 'a', type: 'bad_output', severity: 0.3, timestamp: Date.now(), context: '', resolved: false };
      engine.recordOffense(o1);
      engine.recordOffense(o2);
      const state = engine.computeState('a');
      expect(state.offenseCount).toBe(2);
    });

    it('should increase risk level with multiple offenses', () => {
      for (let i = 0; i < 5; i++) {
        engine.recordOffense({ id: `o${i}`, entityId: 'a', type: 'timeout', severity: 0.4, timestamp: Date.now(), context: '', resolved: false });
      }
      const state = engine.computeState('a');
      expect(['medium', 'high', 'critical']).toContain(state.riskLevel);
    });

    it('should detect chronic instability pattern', () => {
      for (let i = 0; i < 3; i++) {
        engine.recordOffense({ id: `o${i}`, entityId: 'a', type: 'crash', severity: 0.6, timestamp: Date.now(), context: '', resolved: false });
      }
      const state = engine.computeState('a');
      expect(state.pattern).toBe('chronic_instability');
    });

    it('should detect persistent slowdown pattern', () => {
      for (let i = 0; i < 5; i++) {
        engine.recordOffense({ id: `o${i}`, entityId: 'a', type: 'timeout', severity: 0.3, timestamp: Date.now(), context: '', resolved: false });
      }
      const state = engine.computeState('a');
      expect(state.pattern).toBe('persistent_slowdown');
    });

    it('should detect quality degradation pattern', () => {
      for (let i = 0; i < 4; i++) {
        engine.recordOffense({ id: `o${i}`, entityId: 'a', type: 'bad_output', severity: 0.4, timestamp: Date.now(), context: '', resolved: false });
      }
      const state = engine.computeState('a');
      expect(state.pattern).toBe('quality_degradation');
    });

    it('should detect security concern pattern', () => {
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'security', severity: 1.0, timestamp: Date.now(), context: '', resolved: false });
      const state = engine.computeState('a');
      expect(state.pattern).toBe('security_concern');
    });

    it('should quarantine for high severity offenses', () => {
      // security has maxDur of 999999 hours, which triggers quarantine
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'security', severity: 1.0, timestamp: Date.now(), context: '', resolved: false });
      const state = engine.computeState('a');
      expect(state.currentQuarantine).toBe(true);
    });
  });

  describe('resolve', () => {
    it('should mark offense as resolved', () => {
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'timeout', severity: 0.3, timestamp: Date.now(), context: '', resolved: false });
      engine.resolve('o1', 'a');
      const offenses = engine.getOffenses('a');
      expect(offenses[0].resolved).toBe(true);
      expect(offenses[0].resolvedAt).toBeDefined();
    });

    it('should return updated state', () => {
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'timeout', severity: 0.3, timestamp: Date.now(), context: '', resolved: false });
      const state = engine.resolve('o1', 'a');
      expect(state).toBeDefined();
    });

    it('should only resolve matching offense', () => {
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'timeout', severity: 0.3, timestamp: Date.now(), context: '', resolved: false });
      engine.recordOffense({ id: 'o2', entityId: 'a', type: 'crash', severity: 0.6, timestamp: Date.now(), context: '', resolved: false });
      engine.resolve('o1', 'a');
      const offenses = engine.getOffenses('a');
      expect(offenses.find(o => o.id === 'o1')!.resolved).toBe(true);
      expect(offenses.find(o => o.id === 'o2')!.resolved).toBe(false);
    });
  });

  describe('shouldLiftQuarantine', () => {
    it('should return not quarantined for unknown entity', () => {
      const result = engine.shouldLiftQuarantine('unknown');
      expect(result.lift).toBe(false);
      expect(result.reason).toBe('Not quarantined');
    });

    it('should return false when actively quarantined with unresolved offenses', () => {
      for (let i = 0; i < 3; i++) {
        engine.recordOffense({ id: `o${i}`, entityId: 'a', type: 'crash', severity: 0.6, timestamp: Date.now(), context: '', resolved: false });
      }
      const result = engine.shouldLiftQuarantine('a');
      expect(result.lift).toBe(false);
    });

    it('should lift when all offenses resolved', () => {
      for (let i = 0; i < 3; i++) {
        engine.recordOffense({ id: `o${i}`, entityId: 'a', type: 'crash', severity: 0.6, timestamp: Date.now() - 86400000 * 2, context: '', resolved: false });
      }
      // Resolve all offenses properly through the engine
      for (let i = 0; i < 3; i++) {
        engine.resolve(`o${i}`, 'a');
      }
      const result = engine.shouldLiftQuarantine('a');
      expect(result.lift).toBe(true);
      expect(result.reason).toBe('All resolved');
    });
  });

  describe('liftQuarantine', () => {
    it('should clear quarantine flag', () => {
      for (let i = 0; i < 3; i++) {
        engine.recordOffense({ id: `o${i}`, entityId: 'a', type: 'crash', severity: 0.6, timestamp: Date.now(), context: '', resolved: false });
      }
      engine.liftQuarantine('a');
      const state = engine.computeState('a');
      expect(state.currentQuarantine).toBe(false);
    });

    it('should return undefined for unknown entity', () => {
      expect(engine.liftQuarantine('unknown')).toBeUndefined();
    });
  });

  describe('computeState', () => {
    it('should return forgiving severity score', () => {
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'security', severity: 1.0, timestamp: Date.now(), context: '', resolved: false });
      const state = engine.computeState('a');
      expect(state.totalSeverity).toBeGreaterThan(0);
    });

    it('should compute forgiveness score between 0 and 1', () => {
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'timeout', severity: 0.5, timestamp: Date.now(), context: '', resolved: false });
      const state = engine.computeState('a');
      expect(state.forgivenessScore).toBeGreaterThanOrEqual(0);
      expect(state.forgivenessScore).toBeLessThanOrEqual(1);
    });

    it('should improve forgiveness score when offenses are resolved', () => {
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'timeout', severity: 0.5, timestamp: Date.now(), context: '', resolved: false });
      const before = engine.computeState('a').forgivenessScore;
      engine.resolve('o1', 'a');
      const after = engine.computeState('a').forgivenessScore;
      expect(after).toBeGreaterThan(before);
    });

    it('should have correct risk levels at thresholds', () => {
      // critical: forgivingSeverity > 2
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'crash', severity: 1.0, timestamp: Date.now(), context: '', resolved: false });
      engine.recordOffense({ id: 'o2', entityId: 'a', type: 'crash', severity: 1.0, timestamp: Date.now(), context: '', resolved: false });
      engine.recordOffense({ id: 'o3', entityId: 'a', type: 'security', severity: 1.0, timestamp: Date.now(), context: '', resolved: false });
      const state = engine.computeState('a');
      expect(state.riskLevel).toBe('critical');
    });
  });

  describe('getAllStates', () => {
    it('should return empty for no entities', () => {
      expect(engine.getAllStates()).toEqual([]);
    });

    it('should return all tracked entity states', () => {
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'timeout', severity: 0.3, timestamp: Date.now(), context: '', resolved: false });
      engine.recordOffense({ id: 'o2', entityId: 'b', type: 'crash', severity: 0.6, timestamp: Date.now(), context: '', resolved: false });
      const all = engine.getAllStates();
      expect(all.length).toBe(2);
    });
  });

  describe('getOffenses', () => {
    it('should return empty array for unknown entity', () => {
      expect(engine.getOffenses('unknown')).toEqual([]);
    });

    it('should return all offenses for entity', () => {
      engine.recordOffense({ id: 'o1', entityId: 'a', type: 'timeout', severity: 0.3, timestamp: Date.now(), context: '', resolved: false });
      engine.recordOffense({ id: 'o2', entityId: 'a', type: 'crash', severity: 0.5, timestamp: Date.now(), context: '', resolved: false });
      const offenses = engine.getOffenses('a');
      expect(offenses.length).toBe(2);
    });
  });
});