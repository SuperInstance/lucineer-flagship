/**
 * Tests for TrustEngine — exponential decay trust model.
 * Trust starts neutral (0.5), decays over time, boosted/dropped by events.
 */

const { TrustEngine } = require('../lib/trust.ts');

describe('TrustEngine', () => {
  let engine;

  beforeEach(() => {
    engine = new TrustEngine();
  });

  describe('recordEvent() — initial state', () => {
    test('creates new entity with neutral trust (0.5)', () => {
      const state = engine.recordEvent({
        entityId: 'agent-1',
        type: 'neutral',
        magnitude: 0,
        timestamp: Date.now()
      });
      expect(state.currentTrust).toBeCloseTo(0.5, 1);
    });

    test('positive event increases trust', () => {
      const state = engine.recordEvent({
        entityId: 'agent-1',
        type: 'positive',
        magnitude: 0.5,
        timestamp: Date.now()
      });
      expect(state.currentTrust).toBeGreaterThan(0.5);
    });

    test('negative event decreases trust', () => {
      // First set baseline trust higher
      engine.recordEvent({
        entityId: 'agent-1',
        type: 'positive',
        magnitude: 1.0,
        timestamp: Date.now()
      });
      const state = engine.recordEvent({
        entityId: 'agent-1',
        type: 'negative',
        magnitude: 0.8,
        timestamp: Date.now()
      });
      expect(state.currentTrust).toBeLessThan(1.0);
    });

    test('neutral event does not change trust', () => {
      const state = engine.recordEvent({
        entityId: 'agent-1',
        type: 'neutral',
        magnitude: 0.5,
        timestamp: Date.now()
      });
      expect(state.currentTrust).toBeCloseTo(0.5, 5);
    });

    test('counts events correctly', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 0.5, timestamp: Date.now() });
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 0.5, timestamp: Date.now() });
      engine.recordEvent({ entityId: 'a', type: 'negative', magnitude: 0.3, timestamp: Date.now() });
      const state = engine.getTrustState('a');
      expect(state.totalEvents).toBe(3);
      expect(state.positiveCount).toBe(2);
      expect(state.negativeCount).toBe(1);
    });
  });

  describe('diminishing returns', () => {
    test('positive events have diminishing returns at high trust', () => {
      // Get trust high
      for (let i = 0; i < 10; i++) {
        engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1.0, timestamp: Date.now() });
      }
      const beforeState = engine.getTrustState('a');
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1.0, timestamp: Date.now() });
      const afterState = engine.getTrustState('a');
      // Gain should be small when already near 1.0
      const gain = afterState.currentTrust - beforeState.currentTrust;
      expect(gain).toBeLessThan(0.1);
    });

    test('negative events more damaging at high trust', () => {
      // Agent with low trust
      engine.recordEvent({ entityId: 'low', type: 'positive', magnitude: 0.1, timestamp: Date.now() });
      const lowBefore = engine.getTrustState('low').currentTrust;
      engine.recordEvent({ entityId: 'low', type: 'negative', magnitude: 0.5, timestamp: Date.now() });
      const lowAfter = engine.getTrustState('low').currentTrust;
      const lowDamage = lowBefore - lowAfter;

      // Agent with high trust
      engine.recordEvent({ entityId: 'high', type: 'positive', magnitude: 1.0, timestamp: Date.now() });
      engine.recordEvent({ entityId: 'high', type: 'positive', magnitude: 1.0, timestamp: Date.now() });
      engine.recordEvent({ entityId: 'high', type: 'positive', magnitude: 1.0, timestamp: Date.now() });
      const highBefore = engine.getTrustState('high').currentTrust;
      engine.recordEvent({ entityId: 'high', type: 'negative', magnitude: 0.5, timestamp: Date.now() });
      const highAfter = engine.getTrustState('high').currentTrust;
      const highDamage = highBefore - highAfter;

      expect(highDamage).toBeGreaterThan(lowDamage);
    });
  });

  describe('computeTrust()', () => {
    test('returns 0.5 for unknown entity', () => {
      expect(engine.computeTrust('unknown')).toBeCloseTo(0.5, 5);
    });

    test('applies decay over time', () => {
      const now = Date.now();
      const tenDaysAgo = now - 10 * 24 * 60 * 60 * 1000;
      // Record event 10 days ago with high trust
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1.0, timestamp: tenDaysAgo });
      const storedTrust = engine.getTrustState('a').currentTrust;
      // computeTrust at current time should apply additional decay
      // Since the stored value was computed at tenDaysAgo, computing now adds more decay
      // But actually getTrustState also computes current trust with decay
      // The test: computeTrust explicitly at a future time shows further decay
      const futureTime = now + 10 * 24 * 60 * 60 * 1000; // 10 more days
      const decayedTrust = engine.computeTrust('a', futureTime);
      
      expect(decayedTrust).toBeLessThan(storedTrust);
    });

    test('no decay when same timestamp', () => {
      const now = Date.now();
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 0.5, timestamp: now });
      const state = engine.getTrustState('a');
      const computed = engine.computeTrust('a', now);
      expect(computed).toBeCloseTo(state.currentTrust, 5);
    });
  });

  describe('getTrustLevel()', () => {
    test('returns "distrusted" for trust < 0.4', () => {
      engine.resetTrust('a', 0.2);
      expect(engine.getTrustLevel('a')).toBe('distrusted');
    });

    test('returns "low" for trust 0.4-0.6', () => {
      engine.resetTrust('a', 0.5);
      expect(engine.getTrustLevel('a')).toBe('low');
    });

    test('returns "medium" for trust 0.6-0.8', () => {
      engine.resetTrust('a', 0.7);
      expect(engine.getTrustLevel('a')).toBe('medium');
    });

    test('returns "high" for trust >= 0.8', () => {
      engine.resetTrust('a', 0.9);
      expect(engine.getTrustLevel('a')).toBe('high');
    });
  });

  describe('getTrustState()', () => {
    test('returns undefined for unknown entity', () => {
      expect(engine.getTrustState('unknown')).toBeUndefined();
    });

    test('returns full state object', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 0.5, timestamp: Date.now() });
      const state = engine.getTrustState('a');
      expect(state).toHaveProperty('entityId');
      expect(state).toHaveProperty('currentTrust');
      expect(state).toHaveProperty('totalEvents');
      expect(state).toHaveProperty('positiveCount');
      expect(state).toHaveProperty('negativeCount');
      expect(state).toHaveProperty('decayRate');
    });
  });

  describe('setDecayRate()', () => {
    test('updates decay rate for entity', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 0.5, timestamp: Date.now() });
      engine.setDecayRate('a', 0.2);
      const state = engine.getTrustState('a');
      expect(state.decayRate).toBe(0.2);
    });

    test('does not throw for unknown entity', () => {
      expect(() => engine.setDecayRate('unknown', 0.2)).not.toThrow();
    });
  });

  describe('resetTrust()', () => {
    test('resets to neutral trust', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1.0, timestamp: Date.now() });
      engine.resetTrust('a');
      const state = engine.getTrustState('a');
      expect(state.currentTrust).toBeCloseTo(0.5, 5);
      expect(state.totalEvents).toBe(0);
    });

    test('accepts custom initial trust', () => {
      engine.resetTrust('a', 0.9);
      const state = engine.getTrustState('a');
      expect(state.currentTrust).toBeCloseTo(0.9, 5);
    });
  });

  describe('getAllTrustStates()', () => {
    test('returns empty array when no entities tracked', () => {
      expect(engine.getAllTrustStates()).toEqual([]);
    });

    test('returns all tracked entities', () => {
      engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 0.5, timestamp: Date.now() });
      engine.recordEvent({ entityId: 'b', type: 'positive', magnitude: 0.5, timestamp: Date.now() });
      expect(engine.getAllTrustStates()).toHaveLength(2);
    });
  });

  describe('trust bounds', () => {
    test('trust never exceeds 1.0', () => {
      for (let i = 0; i < 100; i++) {
        engine.recordEvent({ entityId: 'a', type: 'positive', magnitude: 1.0, timestamp: Date.now() });
      }
      const state = engine.getTrustState('a');
      expect(state.currentTrust).toBeLessThanOrEqual(1.0);
    });

    test('trust never drops below 0', () => {
      for (let i = 0; i < 100; i++) {
        engine.recordEvent({ entityId: 'a', type: 'negative', magnitude: 1.0, timestamp: Date.now() });
      }
      const state = engine.getTrustState('a');
      expect(state.currentTrust).toBeGreaterThanOrEqual(0);
    });
  });
});
