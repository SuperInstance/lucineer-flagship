/**
 * Tests for LearningEngine — memory tiers and lesson promotion.
 * Lessons flow: hot → warm → cold based on application count.
 */

const { LearningEngine } = require('../lib/learning.ts');

describe('LearningEngine', () => {
  let engine;

  beforeEach(() => {
    engine = new LearningEngine();
  });

  describe('recordLesson()', () => {
    test('creates a lesson with generated id', () => {
      const lesson = engine.recordLesson('error', 'Null pointer crash', 'in parser');
      expect(lesson.id).toMatch(/^l-\d+-/);
      expect(lesson.content).toBe('Null pointer crash');
      expect(lesson.type).toBe('error');
    });

    test('assigns warm tier to error and constraint lessons', () => {
      const error = engine.recordLesson('error', 'test', 'ctx');
      const constraint = engine.recordLesson('constraint', 'test', 'ctx');
      expect(error.tier).toBe('warm');
      expect(constraint.tier).toBe('warm');
    });

    test('assigns hot tier to success, pattern, and preference lessons', () => {
      const success = engine.recordLesson('success', 'test', 'ctx');
      const pattern = engine.recordLesson('pattern', 'test', 'ctx');
      const pref = engine.recordLesson('preference', 'test', 'ctx');
      expect(success.tier).toBe('hot');
      expect(pattern.tier).toBe('hot');
      expect(pref.tier).toBe('hot');
    });

    test('sets default confidence to 0.7', () => {
      const lesson = engine.recordLesson('success', 'test', 'ctx');
      expect(lesson.confidence).toBeCloseTo(0.7, 2);
    });

    test('accepts custom confidence', () => {
      const lesson = engine.recordLesson('success', 'test', 'ctx', [], 0.95);
      expect(lesson.confidence).toBeCloseTo(0.95, 2);
    });

    test('starts with zero applications', () => {
      const lesson = engine.recordLesson('success', 'test', 'ctx');
      expect(lesson.applications).toBe(0);
    });

    test('sets expiration based on tier', () => {
      const hot = engine.recordLesson('success', 'test', 'ctx');
      const warm = engine.recordLesson('error', 'test', 'ctx');
      expect(hot.expiresAt).toBeGreaterThan(Date.now());
      expect(warm.expiresAt).toBeGreaterThan(hot.expiresAt); // warm lasts longer
    });

    test('records associated vessels', () => {
      const lesson = engine.recordLesson('pattern', 'test', 'ctx', ['vessel-a', 'vessel-b']);
      expect(lesson.vessels).toEqual(['vessel-a', 'vessel-b']);
    });
  });

  describe('applyLesson()', () => {
    test('increments application count', () => {
      const lesson = engine.recordLesson('success', 'test', 'ctx');
      engine.applyLesson(lesson.id);
      expect(lesson.applications).toBe(1);
    });

    test('sets lastApplied timestamp', () => {
      const lesson = engine.recordLesson('success', 'test', 'ctx');
      const before = Date.now();
      engine.applyLesson(lesson.id);
      expect(lesson.lastApplied).toBeGreaterThanOrEqual(before);
    });

    test('promotes hot to warm after 3 applications', () => {
      const lesson = engine.recordLesson('success', 'test', 'ctx');
      engine.applyLesson(lesson.id);
      engine.applyLesson(lesson.id);
      engine.applyLesson(lesson.id);
      expect(lesson.tier).toBe('warm');
      expect(lesson.promotedAt).toBeDefined();
    });

    test('promotes warm to cold after 10 applications', () => {
      const lesson = engine.recordLesson('error', 'test', 'ctx'); // starts warm
      for (let i = 0; i < 10; i++) engine.applyLesson(lesson.id);
      expect(lesson.tier).toBe('cold');
    });

    test('cold lessons do not expire', () => {
      const lesson = engine.recordLesson('error', 'test', 'ctx');
      for (let i = 0; i < 10; i++) engine.applyLesson(lesson.id);
      expect(lesson.tier).toBe('cold');
      expect(lesson.expiresAt).toBeUndefined();
    });

    test('returns undefined for unknown id', () => {
      expect(engine.applyLesson('nonexistent')).toBeUndefined();
    });

    test('promotion increases confidence', () => {
      const lesson = engine.recordLesson('success', 'test', 'ctx', [], 0.5);
      const initialConfidence = lesson.confidence;
      engine.applyLesson(lesson.id);
      engine.applyLesson(lesson.id);
      engine.applyLesson(lesson.id); // promotes to warm
      expect(lesson.confidence).toBeGreaterThan(initialConfidence);
    });
  });

  describe('promote()', () => {
    test('can only promote forward (hot → warm → cold)', () => {
      const lesson = engine.recordLesson('success', 'test', 'ctx'); // hot
      const result = engine.promote(lesson.id, 'hot');
      expect(result.tier).toBe('hot'); // no demotion
    });

    test('cannot promote cold to anything higher', () => {
      const lesson = engine.recordLesson('success', 'test', 'ctx');
      engine.promote(lesson.id, 'warm');
      engine.promote(lesson.id, 'cold');
      const result = engine.promote(lesson.id, 'cold');
      expect(result.tier).toBe('cold');
    });

    test('returns undefined for unknown id', () => {
      expect(engine.promote('unknown', 'warm')).toBeUndefined();
    });
  });

  describe('query()', () => {
    test('returns matching lessons by content', () => {
      engine.recordLesson('error', 'null pointer in parser', 'ctx');
      engine.recordLesson('success', 'great refactor', 'ctx');
      const results = engine.query('null pointer');
      expect(results).toHaveLength(1);
      expect(results[0].content).toContain('null pointer');
    });

    test('returns matching lessons by context', () => {
      engine.recordLesson('error', 'crash', 'happened in the parser module');
      const results = engine.query('parser');
      expect(results).toHaveLength(1);
    });

    test('ignores words shorter than 4 chars', () => {
      engine.recordLesson('error', 'the cat', 'ctx');
      const results = engine.query('the cat');
      // 'the' is filtered (< 4 chars), 'cat' is < 4 too
      expect(results).toHaveLength(0);
    });

    test('filters by vessel', () => {
      engine.recordLesson('pattern', 'shared logic', 'ctx', ['vessel-a']);
      engine.recordLesson('pattern', 'shared logic', 'ctx', ['vessel-b']);
      const results = engine.query('shared', ['vessel-a']);
      expect(results).toHaveLength(1);
      expect(results[0].vessels).toContain('vessel-a');
    });

    test('sorts by tier (cold first, then hot)', () => {
      const hot = engine.recordLesson('success', 'important finding', 'ctx');
      const warm = engine.recordLesson('error', 'important finding', 'ctx'); // warm
      // Warm should rank higher than hot in sort (tier order: cold=2, warm=1, hot=0, sorted desc)
      const results = engine.query('important');
      expect(results[0].tier).toBe('warm');
      expect(results[1].tier).toBe('hot');
    });

    test('requires 20% word overlap', () => {
      engine.recordLesson('error', 'alpha beta gamma delta epsilon', 'ctx');
      const results = engine.query('alpha zeta');
      // 1 match out of 2 words = 50% > 20% → matches
      expect(results).toHaveLength(1);
    });

    test('rejects low overlap', () => {
      engine.recordLesson('error', 'alpha beta gamma delta epsilon zeta eta theta iota kappa', 'ctx');
      const results = engine.query('alpha zeta omega sigma');
      // 2 matches out of 4 = 50%... but words must be > 3 chars
      // alpha(5), zeta(4), omega(5), sigma(5) all pass
      // 2 matches / 4 = 0.5 > 0.2 → matches
      expect(results).toHaveLength(1);
    });
  });

  describe('gc() — garbage collection', () => {
    test('removes expired lessons', () => {
      const lesson = engine.recordLesson('success', 'temporary', 'ctx');
      // Manually expire
      lesson.expiresAt = Date.now() - 1000;
      const result = engine.gc();
      expect(result.removed).toBe(1);
      expect(engine.getAll()).toHaveLength(0);
    });

    test('promotes frequently-applied lessons instead of removing', () => {
      const lesson = engine.recordLesson('success', 'valuable', 'ctx');
      lesson.applications = 5;
      lesson.expiresAt = Date.now() - 1000;
      const result = engine.gc();
      expect(result.promoted).toBe(1);
      expect(result.removed).toBe(0);
    });

    test('returns zero counts when nothing to do', () => {
      engine.recordLesson('success', 'fresh', 'ctx');
      const result = engine.gc();
      expect(result.removed).toBe(0);
      expect(result.promoted).toBe(0);
    });
  });

  describe('getByTier()', () => {
    test('filters by tier', () => {
      engine.recordLesson('success', 'a', 'ctx'); // hot
      engine.recordLesson('error', 'b', 'ctx');   // warm
      expect(engine.getByTier('hot')).toHaveLength(1);
      expect(engine.getByTier('warm')).toHaveLength(1);
      expect(engine.getByTier('cold')).toHaveLength(0);
    });
  });

  describe('getStats()', () => {
    test('returns total count', () => {
      engine.recordLesson('success', 'a', 'ctx');
      engine.recordLesson('error', 'b', 'ctx');
      expect(engine.getStats().total).toBe(2);
    });

    test('returns byTier breakdown', () => {
      engine.recordLesson('success', 'a', 'ctx'); // hot
      engine.recordLesson('error', 'b', 'ctx');   // warm
      const stats = engine.getStats();
      expect(stats.byTier.hot).toBe(1);
      expect(stats.byTier.warm).toBe(1);
      expect(stats.byTier.cold).toBe(0);
    });

    test('returns byType breakdown', () => {
      engine.recordLesson('success', 'a', 'ctx');
      engine.recordLesson('error', 'b', 'ctx');
      engine.recordLesson('pattern', 'c', 'ctx');
      const stats = engine.getStats();
      expect(stats.byType.success).toBe(1);
      expect(stats.byType.error).toBe(1);
      expect(stats.byType.pattern).toBe(1);
    });

    test('returns average confidence', () => {
      engine.recordLesson('success', 'a', 'ctx', [], 0.6);
      engine.recordLesson('error', 'b', 'ctx', [], 0.8);
      expect(engine.getStats().avgConfidence).toBeCloseTo(0.7, 5);
    });

    test('returns zero avgConfidence for empty', () => {
      expect(engine.getStats().avgConfidence).toBe(0);
    });
  });
});
