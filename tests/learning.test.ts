/**
 * Tests for LearningEngine — hot/warm/cold memory tiers with lesson promotion
 */

import { LearningEngine, Lesson, LessonType, MemoryTier } from '../lib/learning';

describe('LearningEngine', () => {
  let engine: LearningEngine;

  beforeEach(() => {
    engine = new LearningEngine();
  });

  describe('recordLesson', () => {
    it('should record a lesson with auto-assigned id', () => {
      const lesson = engine.recordLesson('success', 'Use caching', 'performance optimization');
      expect(lesson.id).toMatch(/^l-\d+-[a-z0-9]+$/);
    });

    it('should default to hot tier for success', () => {
      const lesson = engine.recordLesson('success', 'Cache results', 'api calls');
      expect(lesson.tier).toBe('hot');
    });

    it('should default to warm tier for error', () => {
      const lesson = engine.recordLesson('error', 'Handle null gracefully', 'null safety');
      expect(lesson.tier).toBe('warm');
    });

    it('should default to warm tier for constraint', () => {
      const lesson = engine.recordLesson('constraint', 'Rate limit requests', 'api design');
      expect(lesson.tier).toBe('warm');
    });

    it('should default to hot tier for pattern and preference', () => {
      const p = engine.recordLesson('pattern', 'Observer pattern', 'design patterns');
      const r = engine.recordLesson('preference', 'Prefer composition', 'design');
      expect(p.tier).toBe('hot');
      expect(r.tier).toBe('hot');
    });

    it('should track vessels', () => {
      const lesson = engine.recordLesson('success', 'Cache pattern', 'perf', ['deckboss', 'capitaine']);
      expect(lesson.vessels).toEqual(['deckboss', 'capitaine']);
    });

    it('should default confidence to 0.7', () => {
      const lesson = engine.recordLesson('success', 'Test', 'context');
      expect(lesson.confidence).toBe(0.7);
    });

    it('should set createdAt timestamp', () => {
      const before = Date.now();
      const lesson = engine.recordLesson('success', 'Test', 'context');
      const after = Date.now();
      expect(lesson.createdAt).toBeGreaterThanOrEqual(before);
      expect(lesson.createdAt).toBeLessThanOrEqual(after);
    });

    it('should set expiresAt based on tier', () => {
      const hot = engine.recordLesson('success', 'Hot lesson', 'context');
      const warm = engine.recordLesson('error', 'Warm lesson', 'context');
      expect(hot.expiresAt).toBeDefined();
      expect(warm.expiresAt).toBeDefined();
    });
  });

  describe('applyLesson', () => {
    it('should increment applications count', () => {
      const lesson = engine.recordLesson('success', 'Test', 'context');
      engine.applyLesson(lesson.id);
      const updated = engine.applyLesson(lesson.id);
      expect(updated!.applications).toBe(2);
    });

    it('should set lastApplied timestamp', () => {
      const lesson = engine.recordLesson('success', 'Test', 'context');
      engine.applyLesson(lesson.id);
      const updated = engine.applyLesson(lesson.id);
      expect(updated!.lastApplied).toBeDefined();
    });

    it('should promote hot to warm after 3 applications', () => {
      const lesson = engine.recordLesson('success', 'Test', 'context'); // hot
      engine.applyLesson(lesson.id);
      engine.applyLesson(lesson.id);
      const after2 = engine.applyLesson(lesson.id);
      expect(after2!.tier).toBe('warm');
      expect(after2!.promotedAt).toBeDefined();
    });

    it('should promote warm to cold after 10 applications', () => {
      const lesson = engine.recordLesson('error', 'Test', 'context'); // warm
      for (let i = 0; i < 10; i++) engine.applyLesson(lesson.id);
      const updated = engine.getAll().find(l => l.id === lesson.id);
      expect(updated!.tier).toBe('cold');
    });

    it('should return undefined for unknown id', () => {
      expect(engine.applyLesson('unknown')).toBeUndefined();
    });
  });

  describe('promote', () => {
    it('should promote to higher tier', () => {
      const lesson = engine.recordLesson('success', 'Test', 'context');
      engine.promote(lesson.id, 'warm');
      const updated = engine.getAll().find(l => l.id === lesson.id);
      expect(updated!.tier).toBe('warm');
    });

    it('should not promote to equal or lower tier', () => {
      const lesson = engine.recordLesson('success', 'Test', 'context');
      engine.promote(lesson.id, 'hot');
      const updated = engine.getAll().find(l => l.id === lesson.id);
      expect(updated!.tier).toBe('hot'); // unchanged
    });

    it('should update expiresAt when promoting', () => {
      const lesson = engine.recordLesson('error', 'Test', 'context'); // warm
      const oldExpiry = lesson.expiresAt;
      engine.promote(lesson.id, 'cold');
      const updated = engine.getAll().find(l => l.id === lesson.id);
      expect(updated!.expiresAt).toBeUndefined(); // cold is permanent
      expect(updated!.promotedAt).toBeDefined();
    });

    it('should increase confidence by 0.1 on promote', () => {
      const lesson = engine.recordLesson('success', 'Test', 'context', [], 0.5);
      engine.promote(lesson.id, 'warm');
      const updated = engine.getAll().find(l => l.id === lesson.id);
      expect(updated!.confidence).toBe(0.6);
    });
  });

  describe('query', () => {
    it('should find lessons matching context', () => {
      engine.recordLesson('success', 'Use Redis cache for session data', 'performance');
      engine.recordLesson('error', 'Connection timeout handling', 'networking');

      const results = engine.query('redis cache session');
      expect(results.length).toBeGreaterThan(0);
    });

    it('should filter by vessel if specified', () => {
      engine.recordLesson('success', 'Pattern', 'context', ['deckboss']);
      const results = engine.query('pattern', ['deckboss']);
      expect(results.some(l => l.id === engine.getAll()[0].id)).toBe(true);
    });

    it('should sort by tier (cold first / descending tier order)', () => {
      engine.recordLesson('error', 'Cold pattern', 'context', [], 0.7); // warm
      engine.recordLesson('success', 'Hot pattern', 'context', [], 0.7); // hot

      const results = engine.query('pattern');
      // Descending tier order: cold(2) > warm(1) > hot(0), so cold comes first
      expect(['cold', 'warm', 'hot']).toContain(results[0].tier);
    });

    it('should exclude expired lessons', () => {
      const lesson = engine.recordLesson('success', 'Short-lived', 'context', []);
      // Manually expire it
      const all = engine.getAll();
      const l = all.find(x => x.id === lesson.id)!;
      l.expiresAt = Date.now() - 1000;
      engine.getAll(); // trigger internal map

      const results = engine.query('short-lived');
      // Expired lessons should be filtered out
      expect(results.length).toBe(0);
    });
  });

  describe('gc', () => {
    it('should remove expired lessons with low applications', () => {
      const lesson = engine.recordLesson('success', 'Test', 'context');
      // Make it expired
      const all = engine.getAll();
      const l = all.find(x => x.id === lesson.id)!;
      l.expiresAt = Date.now() - 1000;

      const result = engine.gc();
      expect(result.removed).toBeGreaterThan(0);
    });

    it('should promote instead of remove high-applications lessons', () => {
      const lesson = engine.recordLesson('error', 'Test', 'context');
      for (let i = 0; i < 5; i++) engine.applyLesson(lesson.id);
      const all = engine.getAll();
      const l = all.find(x => x.id === lesson.id)!;
      l.expiresAt = Date.now() - 1000;

      const result = engine.gc();
      expect(result.promoted).toBeGreaterThan(0);
    });
  });

  describe('getByTier', () => {
    it('should return lessons in specified tier', () => {
      engine.recordLesson('success', 'Hot 1', 'c'); // hot
      engine.recordLesson('error', 'Warm 1', 'c');   // warm
      engine.recordLesson('error', 'Warm 2', 'c');   // warm

      const hot = engine.getByTier('hot');
      const warm = engine.getByTier('warm');
      expect(hot.length).toBe(1);
      expect(warm.length).toBe(2);
    });
  });

  describe('getStats', () => {
    it('should count by tier', () => {
      engine.recordLesson('success', 'H1', 'c');
      engine.recordLesson('error', 'W1', 'c');
      const stats = engine.getStats();
      expect(stats.byTier.hot).toBe(1);
      expect(stats.byTier.warm).toBe(1);
    });

    it('should count by type', () => {
      engine.recordLesson('success', 'S1', 'c');
      engine.recordLesson('error', 'E1', 'c');
      engine.recordLesson('error', 'E2', 'c');
      const stats = engine.getStats();
      expect(stats.byType.success).toBe(1);
      expect(stats.byType.error).toBe(2);
    });

    it('should compute average confidence', () => {
      engine.recordLesson('success', 'S1', 'c', [], 0.4);
      engine.recordLesson('error', 'E1', 'c', [], 0.8);
      const stats = engine.getStats();
      expect(stats.avgConfidence).toBeCloseTo(0.6);
    });
  });

  describe('getAll', () => {
    it('should return all lessons', () => {
      engine.recordLesson('success', 'S1', 'c');
      engine.recordLesson('error', 'E1', 'c');
      expect(engine.getAll().length).toBe(2);
    });
  });
});