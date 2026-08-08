/**
 * Tests for HydrationCore — the heartbeat engine of the flagship vessel.
 * 1817 commits, 0 tests. Until now.
 */

const HydrationCore = require('../src/hydration/core.js');

describe('HydrationCore', () => {
  let core;

  beforeEach(() => {
    core = new HydrationCore('.');
    // Suppress console output during tests
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    if (core && core.state.active) {
      core.shutdown();
    }
    jest.restoreAllMocks();
  });

  describe('constructor', () => {
    test('accepts custom repo path', () => {
      const c = new HydrationCore('/tmp/test-repo');
      expect(c.repoPath).toBe('/tmp/test-repo');
    });

    test('defaults repo path to current directory', () => {
      const c = new HydrationCore();
      expect(c.repoPath).toBe('.');
    });

    test('initializes with inactive state', () => {
      expect(core.state.active).toBe(false);
      expect(core.state.cycleCount).toBe(0);
      expect(core.state.lastHydration).toBeNull();
      expect(core.state.memory).toEqual({});
    });

    test('starts with null heartbeat interval', () => {
      expect(core.heartbeatInterval).toBeNull();
    });
  });

  describe('initialize()', () => {
    test('sets active to true on success', async () => {
      const result = await core.initialize();
      expect(result).toBe(true);
      expect(core.state.active).toBe(true);
    });

    test('sets lastHydration timestamp', async () => {
      const before = Date.now();
      await core.initialize();
      const after = Date.now();
      const hydrationTime = core.state.lastHydration.getTime();
      expect(hydrationTime).toBeGreaterThanOrEqual(before);
      expect(hydrationTime).toBeLessThanOrEqual(after);
    });

    test('hydrates memory from history', async () => {
      await core.initialize();
      expect(core.state.memory).toHaveProperty('commits');
      expect(core.state.memory).toHaveProperty('issues');
      expect(core.state.memory).toHaveProperty('prs');
      expect(core.state.memory).toHaveProperty('lastUpdated');
    });

    test('starts heartbeat interval', async () => {
      await core.initialize();
      expect(core.heartbeatInterval).not.toBeNull();
    });
  });

  describe('shutdown()', () => {
    test('clears heartbeat interval', async () => {
      await core.initialize();
      expect(core.heartbeatInterval).not.toBeNull();
      core.shutdown();
      expect(core.heartbeatInterval).toBeNull();
    });

    test('sets active to false', async () => {
      await core.initialize();
      core.shutdown();
      expect(core.state.active).toBe(false);
    });

    test('is safe to call when not initialized', () => {
      expect(() => core.shutdown()).not.toThrow();
    });
  });

  describe('getStatus()', () => {
    test('returns state properties', () => {
      const status = core.getStatus();
      expect(status).toHaveProperty('active');
      expect(status).toHaveProperty('cycleCount');
      expect(status).toHaveProperty('lastHydration');
      expect(status).toHaveProperty('memory');
    });

    test('returns heartbeat status', () => {
      const status = core.getStatus();
      expect(status).toHaveProperty('nextHeartbeat');
      expect(status.nextHeartbeat).toBe('inactive');
    });

    test('shows active heartbeat after initialization', async () => {
      await core.initialize();
      expect(core.getStatus().nextHeartbeat).toBe('active');
    });

    test('calculates uptime from lastHydration', async () => {
      await core.initialize();
      const status = core.getStatus();
      expect(status.uptime).toBeGreaterThanOrEqual(0);
    });

    test('returns zero uptime when never hydrated', () => {
      const status = core.getStatus();
      expect(status.uptime).toBe(0);
    });
  });

  describe('heartbeat()', () => {
    test('increments cycle count', async () => {
      await core.initialize();
      const initialCount = core.state.cycleCount;
      await core.heartbeat();
      expect(core.state.cycleCount).toBe(initialCount + 1);
    });

    test('does not throw on success', async () => {
      await core.initialize();
      await expect(core.heartbeat()).resolves.not.toThrow();
    });
  });

  describe('checkState()', () => {
    test('returns true (placeholder)', async () => {
      const result = await core.checkState();
      expect(result).toBe(true);
    });
  });

  describe('processQueue()', () => {
    test('returns true (placeholder)', async () => {
      const result = await core.processQueue();
      expect(result).toBe(true);
    });
  });

  describe('persistState()', () => {
    test('returns true (placeholder)', async () => {
      const result = await core.persistState();
      expect(result).toBe(true);
    });
  });

  describe('hydrateFromHistory()', () => {
    test('populates memory object', async () => {
      await core.hydrateFromHistory();
      expect(core.state.memory).toHaveProperty('commits', []);
      expect(core.state.memory).toHaveProperty('issues', []);
      expect(core.state.memory).toHaveProperty('prs', []);
    });
  });

  describe('module exports', () => {
    test('exports HydrationCore class', () => {
      expect(typeof HydrationCore).toBe('function');
      expect(typeof HydrationCore.constructor).toBe('function');
    });

    test('can be instantiated', () => {
      const instance = new HydrationCore();
      expect(instance).toBeInstanceOf(HydrationCore);
      expect(instance.repoPath).toBe('.');
    });
  });
});
