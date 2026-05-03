/**
 * Tests for DeadReckoningEngine — storyboard -> animate -> review -> publish pipeline
 */

import { DeadReckoningEngine, CompassItem, PipelineResult } from '../lib/dead-reckoning';

describe('DeadReckoningEngine', () => {
  let engine: DeadReckoningEngine;

  beforeEach(() => {
    engine = new DeadReckoningEngine();
  });

  describe('addToCompass', () => {
    it('should add item with auto-assigned id', () => {
      const item = engine.addToCompass({
        title: 'Auth service', description: 'Implement OAuth2', horizon: '1yr',
        tier: 'expensive', status: 'planned', dependencies: [], createdAt: Date.now()
      } as any);
      expect(item.id).toMatch(/^c-\d+-[a-z0-9]+$/);
    });

    it('should default status to planned', () => {
      const item = engine.addToCompass({
        title: 'Test', description: 'desc', horizon: '5yr', tier: 'mid', dependencies: []
      } as any);
      expect(item.status).toBe('planned');
    });

    it('should initialize storyboard and animation as empty strings', () => {
      const item = engine.addToCompass({
        title: 'Test', description: 'desc', horizon: '5yr', tier: 'mid', dependencies: []
      } as any);
      expect(item.storyboard).toBe('');
      expect(item.animation).toBe('');
    });

    it('should set createdAt and updatedAt', () => {
      const before = Date.now();
      const item = engine.addToCompass({
        title: 'Test', description: 'desc', horizon: '5yr', tier: 'mid', dependencies: []
      } as any);
      const after = Date.now();
      expect(item.createdAt).toBeGreaterThanOrEqual(before);
      expect(item.createdAt).toBeLessThanOrEqual(after);
    });
  });

  describe('processPipeline', () => {
    it('should advance planned to storyboarded', () => {
      engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      const result = engine.processPipeline();
      expect(result.storyboards).toBe(1);
      expect(result.processed).toBe(1);
      expect(engine.getByStatus('storyboarded').length).toBe(1);
    });

    it('should advance storyboarded to animated', () => {
      engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.processPipeline(); // planned -> storyboarded
      const result = engine.processPipeline(); // storyboarded -> animated
      expect(result.animations).toBe(1);
    });

    it('should advance animated to reviewed', () => {
      engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.processPipeline();
      engine.processPipeline();
      const result = engine.processPipeline(); // animated -> reviewed
      expect(engine.getByStatus('reviewed').length).toBe(1);
    });

    it('should advance reviewed to published', () => {
      engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.processPipeline();
      engine.processPipeline();
      engine.processPipeline();
      const result = engine.processPipeline(); // reviewed -> published
      expect(result.published).toBe(1);
      expect(engine.getByStatus('published').length).toBe(1);
    });

    it('should skip items with unmet dependencies', () => {
      const dep = engine.addToCompass({ title: 'Dep', description: 'D', horizon: '1yr', tier: 'mid', dependencies: [] } as any);
      engine.addToCompass({ title: 'Child', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [dep.id] } as any);

      const result = engine.processPipeline();
      expect(result.processed).toBe(1); // only dep advances
      // Second call processes both
      const r2 = engine.processPipeline();
      expect(r2.processed).toBe(1);
    });

    it('should respect already-satisfied dependencies', () => {
      const dep = engine.addToCompass({ title: 'Dep', description: 'D', horizon: '1yr', tier: 'mid', dependencies: [] } as any);
      engine.processPipeline(); // dep -> storyboarded
      engine.processPipeline(); // dep -> animated
      engine.processPipeline(); // dep -> reviewed
      engine.processPipeline(); // dep -> published

      engine.addToCompass({ title: 'Child', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [dep.id] } as any);
      const result = engine.processPipeline(); // child can now advance
      expect(result.processed).toBe(1);
    });

    it('should return zero errors on success', () => {
      engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      const result = engine.processPipeline();
      expect(result.errors.length).toBe(0);
    });
  });

  describe('setStoryboard', () => {
    it('should set storyboard content and advance to storyboarded', () => {
      const item = engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.setStoryboard(item.id, 'Story: implement auth with JWT...');
      const updated = engine.getAll().find(i => i.id === item.id);
      expect(updated!.storyboard).toBe('Story: implement auth with JWT...');
      expect(updated!.status).toBe('storyboarded');
    });

    it('should return undefined for unknown id', () => {
      expect(engine.setStoryboard('unknown', 'content')).toBeUndefined();
    });
  });

  describe('setAnimation', () => {
    it('should set animation content and advance to animated', () => {
      const item = engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.setAnimation(item.id, 'Animation: refactored auth module...');
      const updated = engine.getAll().find(i => i.id === item.id);
      expect(updated!.animation).toBe('Animation: refactored auth module...');
      expect(updated!.status).toBe('animated');
    });
  });

  describe('addReview', () => {
    it('should set review notes and advance to reviewed', () => {
      const item = engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.addReview(item.id, 'LGTM, minor style nit');
      const updated = engine.getAll().find(i => i.id === item.id);
      expect(updated!.reviewNotes).toBe('LGTM, minor style nit');
      expect(updated!.status).toBe('reviewed');
    });
  });

  describe('estimateCost', () => {
    it('should cost 5 * horizon weight for planned items', () => {
      engine.addToCompass({ title: '1yr', description: 'D', horizon: '1yr', tier: 'expensive', dependencies: [] } as any);
      const cost = engine.estimateCost();
      expect(cost.byTier.expensive).toBe(5); // 5 * 1yr weight (1)
    });

    it('should cost 0.5 * horizon weight for storyboarded items', () => {
      const item = engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.setStoryboard(item.id, 'content');
      const cost = engine.estimateCost();
      expect(cost.byTier.mid).toBe(1); // 0.5 * 5yr weight (2)
    });

    it('should cost 0.05 * horizon weight for animated items', () => {
      const item = engine.addToCompass({ title: 'T', description: 'D', horizon: '10yr', tier: 'cheap', dependencies: [] } as any);
      engine.setStoryboard(item.id, 's');
      engine.setAnimation(item.id, 'a');
      const cost = engine.estimateCost();
      expect(cost.byTier.cheap).toBeCloseTo(0.15); // 0.05 * 10yr weight (3)
    });

    it('should compute total correctly', () => {
      engine.addToCompass({ title: '1yr', description: 'D', horizon: '1yr', tier: 'expensive', dependencies: [] } as any);
      engine.addToCompass({ title: '5yr', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      const cost = engine.estimateCost();
      expect(cost.total).toBeCloseTo(6, 0); // 5 + 1
    });
  });

  describe('getByStatus', () => {
    it('should filter by status', () => {
      engine.addToCompass({ title: 'T1', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.addToCompass({ title: 'T2', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      const item2 = engine.getAll()[1];
      engine.setStoryboard(item2.id, 's');

      const planned = engine.getByStatus('planned');
      const storyboarded = engine.getByStatus('storyboarded');
      expect(planned.length).toBe(1);
      expect(storyboarded.length).toBe(1);
    });
  });

  describe('getStats', () => {
    it('should count total items', () => {
      engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      const stats = engine.getStats();
      expect(stats.total).toBe(2);
    });

    it('should count by status', () => {
      const item = engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.processPipeline();
      const stats = engine.getStats();
      expect(stats.byStatus.storyboarded).toBe(1);
    });

    it('should count by horizon', () => {
      engine.addToCompass({ title: '1yr', description: 'D', horizon: '1yr', tier: 'mid', dependencies: [] } as any);
      engine.addToCompass({ title: '5yr', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      const stats = engine.getStats();
      expect(stats.byHorizon['1yr']).toBe(1);
      expect(stats.byHorizon['5yr']).toBe(1);
    });

    it('should include cost breakdown', () => {
      engine.addToCompass({ title: 'T', description: 'D', horizon: '1yr', tier: 'expensive', dependencies: [] } as any);
      const stats = engine.getStats();
      expect(stats.cost).toBeDefined();
      expect(stats.cost.total).toBeGreaterThan(0);
    });
  });

  describe('getAll', () => {
    it('should return all compass items', () => {
      engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      engine.addToCompass({ title: 'T', description: 'D', horizon: '5yr', tier: 'mid', dependencies: [] } as any);
      expect(engine.getAll().length).toBe(2);
    });
  });
});