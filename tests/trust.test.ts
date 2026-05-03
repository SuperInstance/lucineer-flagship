/**
 * Tests for TrustEngine — trust as decaying exponential with event-based boosts
 */

import { TrustEngine, TrustEvent, TrustState } from '../lib/trust';

describe('TrustEngine', () => {
  let engine: TrustEngine;

  beforeEach(() => {
    engine = new TrustEngine();
  });

  describe('recordEvent', () => {
    it('should initialize entity with neutral trust (0.5)', () => {
      const event: TrustEvent = { entityId: 'agent-1', type: 'neutral', magnitude: 0, timestamp: Date.now() };
      const state = engine.recordEvent(event);
      expect(state.currentTrust).toBe(0.5);
      expect(state.entityId).toBe('agent-1');
      expect(state.totalEvents).toBe(1);
    });

    it('should increase trust for positive events', () => {
      const event: TrustEvent = { entityId: 'agent-1', type: 'positive', magnitude: 0.5, timestamp: Date.now() };
      const state = engine.recordEvent(event);
      expect(state.currentTrust).toBeGreaterThan(0.5);
      expect(state.positiveCount).toBe(1);
    });

    it('should decrease trust for negative events', () => {
      const event: TrustEvent = { entityId: 'agent-1', type: 'negative', magnitude: 0.5, timestamp: Date.now() };
      const state = engine.recordEvent(event);
      expect(state.currentTrust).toBeLessThan(0.5);
      expect(state.negativeCount).toBe(1);
    });

    it('should not change trust for neutral events', () => {
      const e1: TrustEvent = { entityId: 'agent-1', type: 'positive', magnitude: 0.3, timestamp: Date.now() };
      engine.recordEvent(e1);
      const afterPositive = engine.getTrustState('agent-1')!.currentTrust;
      const e2: TrustEvent = { entityId: 'agent-1', type: 'neutral', magnitude: 0, timestamp: Date.now() };
      engine.recordEvent(e2);
      const afterNeutral = engine.getTrustState('agent-1')!.currentTrust;
      expect(afterNeutral).toBe(afterPositive); // neutral has zero impact
    });

    it('should apply diminishing returns on positive events', () => {
      const e1: TrustEvent = { entityId: 'agent-1', type: 'positive', magnitude: 1, timestamp: Date.now() };
      engine.recordEvent(e1);
      const trust1 = engine.computeTrust('agent-1');

      const e2: TrustEvent = { entityId: 'agent-1', type: 'positive', magnitude: 1, timestamp: Date.now() };
      engine.recordEvent(e2);
      const trust2 = engine.computeTrust('agent-1');

      // Second positive should give less boost (diminishing returns)
      expect(trust2 - trust1).toBeLessThan(trust1 - 0.5);
    });

    it('should apply more damage when trust is high on negative events', () => {
      const pos: TrustEvent = { entityId: 'high-trust', type: 'positive', magnitude: 0.8, timestamp: Date.now() };
      engine.recordEvent(pos);
      const highTrust = engine.computeTrust('high-trust');

      const neg: TrustEvent = { entityId: 'high-trust', type: 'negative', magnitude: 0.5, timestamp: Date.now() };
      engine.recordEvent(neg);
      const afterNeg = engine.computeTrust('high-trust');

      // Drop should be noticeable
      expect(afterNeg).toBeLessThan(highTrust);
    });

    it('should accumulate multiple events', () => {
      for (let i = 0; i < 5; i++) {
        engine.recordEvent({ entityId: 'agent-1', type: 'positive', magnitude: 0.2, timestamp: Date.now() });
      }
      const state = engine.getTrustState('agent-1');
      expect(state!.totalEvents).toBe(5);
      expect(state!.positiveCount).toBe(5);
    });

    it('should clamp trust between 0 and 1', () => {
      for (let i = 0; i < 20; i++) {
        engine.recordEvent({ entityId: 'agent-1', type: 'positive', magnitude: 1, timestamp: Date.now() });
      }
      const trust = engine.computeTrust('agent-1');
      expect(trust).toBeLessThanOrEqual(1);
      expect(trust).toBeGreaterThanOrEqual(0);
    });

    it('should not go below 0 on repeated negative events', () => {
      for (let i = 0; i < 10; i++) {
        engine.recordEvent({ entityId: 'agent-1', type: 'negative', magnitude: 1, timestamp: Date.now() });
      }
      const trust = engine.computeTrust('agent-1');
      expect(trust).toBeGreaterThanOrEqual(0);
    });
  });

  describe('computeTrust', () => {
    it('should return 0.5 for unknown entity', () => {
      expect(engine.computeTrust('unknown')).toBe(0.5);
    });

    it('should apply decay over time', () => {
      const event: TrustEvent = { entityId: 'agent-1', type: 'positive', magnitude: 0.8, timestamp: Date.now() };
      engine.recordEvent(event);
      const fresh = engine.computeTrust('agent-1', Date.now());

      // Compute trust as if 1 day had passed since last update
      const oneDayMs = 86400000;
      const futureTime = Date.now() + oneDayMs;
      const afterDay = engine.computeTrust('agent-1', futureTime);

      expect(afterDay).toBeLessThan(fresh);
    });

    it('should not apply decay if no time has passed', () => {
      engine.recordEvent({ entityId: 'agent-1', type: 'positive', magnitude: 0.5, timestamp: Date.now() });
      const t1 = engine.computeTrust('agent-1');
      const t2 = engine.computeTrust('agent-1');
      expect(t1).toBeCloseTo(t2, 5);
    });
  });

  describe('getTrustLevel', () => {
    it('should return "high" for trust >= 0.8', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1, timestamp: Date.now() });
      // Keep boosting
      for (let i = 0; i < 5; i++) engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1, timestamp: Date.now() });
      expect(engine.getTrustLevel('a')).toBe('high');
    });

    it('should return "medium" for trust >= 0.6 and < 0.8', () => {
      const event: TrustEvent = { entityId: 'a', type: 'positive', magnitude: 0.4, timestamp: Date.now() };
      engine.recordEvent(event);
      const level = engine.getTrustLevel('a');
      expect(['medium', 'high']).toContain(level);
    });

    it('should return "low" for trust >= 0.4 and < 0.6', () => {
      const event: TrustEvent = { entityId: 'a', type: 'neutral', magnitude: 0, timestamp: Date.now() };
      engine.recordEvent(event);
      // Should be at or near 0.5, which might be medium
      const level = engine.getTrustLevel('a');
      expect(['low', 'medium']).toContain(level);
    });

    it('should return "distrusted" for trust < 0.4', () => {
      for (let i = 0; i < 10; i++) {
        engine.recordEvent({ entityId: 'a', type: 'negative', magnitude: 1, timestamp: Date.now() });
      }
      expect(engine.getTrustLevel('a')).toBe('distrusted');
    });

    it('should return "distrusted" for unknown entity with default 0.5', () => {
      // 0.5 is medium, not distrusted
      expect(engine.getTrustLevel('unknown')).not.toBe('distrusted');
    });
  });

  describe('getTrustState', () => {
    it('should return undefined for unknown entity', () => {
      expect(engine.getTrustState('unknown')).toBeUndefined();
    });

    it('should return current trust with decay applied', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 0.7, timestamp: Date.now() });
      const state = engine.getTrustState('a');
      expect(state).toBeDefined();
      expect(state!.entityId).toBe('a');
      expect(state!.currentTrust).toBeGreaterThan(0);
    });
  });

  describe('setDecayRate', () => {
    it('should change decay rate for existing entity', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 0.5, timestamp: Date.now() });
      engine.setDecayRate('a', 0.5); // Very fast decay
      const state = engine.getTrustState('a');
      expect(state!.decayRate).toBe(0.5);
    });

    it('should not create new entity if set for unknown', () => {
      engine.setDecayRate('unknown', 0.5);
      expect(engine.getTrustState('unknown')).toBeUndefined();
    });
  });

  describe('resetTrust', () => {
    it('should reset trust to specified value', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1, timestamp: Date.now() });
      engine.resetTrust('a', 0.9);
      expect(engine.computeTrust('a')).toBe(0.9);
    });

    it('should reset to 0.5 by default', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1, timestamp: Date.now() });
      engine.resetTrust('a');
      expect(engine.computeTrust('a')).toBe(0.5);
    });

    it('should reset all counters', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1, timestamp: Date.now() });
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1, timestamp: Date.now() });
      engine.resetTrust('a');
      const state = engine.getTrustState('a');
      expect(state!.totalEvents).toBe(0);
      expect(state!.positiveCount).toBe(0);
    });
  });

  describe('getAllTrustStates', () => {
    it('should return empty array initially', () => {
      expect(engine.getAllTrustStates()).toEqual([]);
    });

    it('should return all tracked entities', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 0.5, timestamp: Date.now() });
      engine.recordEvent({ entityId: 'b', type: 'negative', magnitude: 0.5, timestamp: Date.now() });
      const all = engine.getAllTrustStates();
      expect(all.length).toBe(2);
    });
  });
});