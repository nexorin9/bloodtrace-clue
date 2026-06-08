/// <reference types="jest" />

/**
 * Golang 引擎调用封装测试
 * BloodTrace-Clue
 */

import * as childProcess from 'child_process';
import { GolangEngine } from './golang';
import { NodeType } from './types';

// Mock child_process module
jest.mock('child_process', () => ({
  spawn: jest.fn(),
}));

describe('GolangEngine', () => {
  let mockSpawn: jest.Mock;

  beforeEach(() => {
    mockSpawn = jest.fn();
    (childProcess.spawn as jest.Mock) = mockSpawn;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should use default executable path', () => {
      const engine = new GolangEngine();
      expect(engine).toBeDefined();
    });

    it('should accept custom executable path', () => {
      const engine = new GolangEngine({
        executablePath: 'custom/path/engine.exe',
      });
      expect(engine).toBeDefined();
    });

    it('should accept custom timeout', () => {
      const engine = new GolangEngine({
        timeout: 60000,
      });
      expect(engine).toBeDefined();
    });
  });

  describe('runAttribution', () => {
    it('should successfully parse valid Golang output', async () => {
      const mockChild = {
        stdin: { write: jest.fn(), end: jest.fn() },
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockChild);

      // Setup stdout data event
      const stdoutCallbacks: Array<(data: Buffer) => void> = [];
      mockChild.stdout.on.mockImplementation((event: string, callback: (data: Buffer) => void) => {
        if (event === 'data') {
          stdoutCallbacks.push(callback);
        }
        return mockChild.stdout;
      });

      // Setup close event
      const closeCallbacks: Array<(code: number) => void> = [];
      mockChild.on.mockImplementation((event: string, callback: (code: number) => void) => {
        if (event === 'close') {
          closeCallbacks.push(callback);
        }
        return mockChild;
      });

      const engine = new GolangEngine();
      const inputJson = JSON.stringify({
        graph: { nodes: [], edges: [] },
        target_bag: 'BT-20260608-001',
      });

      // Start the promise
      const resultPromise = engine.runAttribution(inputJson);

      // Simulate stdout data
      const goResult = {
        bag_id: 'BT-20260608-001',
        break_node_id: 'transport-001',
        break_node_name: '运输车辆-A',
        break_time: '2026-06-08T10:30:00Z',
        break_temperature: 12.3,
        duration_minutes: 45,
        affected_range: 'In Transit',
      };

      // Simulate successful completion
      stdoutCallbacks.forEach(cb => cb(Buffer.from(JSON.stringify(goResult))));
      closeCallbacks.forEach(cb => cb(0));

      const result = await resultPromise;

      expect(result.bloodBagId).toBe('BT-20260608-001');
      expect(result.breakNodeId).toBe('transport-001');
      expect(result.breakNodeName).toBe('运输车辆-A');
      expect(result.breakTemperature).toBe(12.3);
      expect(result.duration).toBe(45);
      expect(result.breakNodeType).toBe(NodeType.TRANSPORT);
    });

    it('should handle error response from Golang engine', async () => {
      const mockChild = {
        stdin: { write: jest.fn(), end: jest.fn() },
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockChild);

      const stdoutCallbacks: Array<(data: Buffer) => void> = [];
      mockChild.stdout.on.mockImplementation((event: string, callback: (data: Buffer) => void) => {
        if (event === 'data') {
          stdoutCallbacks.push(callback);
        }
        return mockChild.stdout;
      });

      const closeCallbacks: Array<(code: number) => void> = [];
      mockChild.on.mockImplementation((event: string, callback: (code: number) => void) => {
        if (event === 'close') {
          closeCallbacks.push(callback);
        }
        return mockChild;
      });

      const engine = new GolangEngine();
      const inputJson = JSON.stringify({
        graph: { nodes: [], edges: [] },
        target_bag: 'BT-INVALID',
      });

      const resultPromise = engine.runAttribution(inputJson);

      // Simulate error response
      const errorResponse = {
        error: 'Blood bag not found',
        bag_id: 'BT-INVALID',
      };

      stdoutCallbacks.forEach(cb => cb(Buffer.from(JSON.stringify(errorResponse))));
      closeCallbacks.forEach(cb => cb(0));

      await expect(resultPromise).rejects.toThrow(
        'Golang engine error for BT-INVALID: Blood bag not found'
      );
    });

    it('should handle non-zero exit code with stderr', async () => {
      const mockChild = {
        stdin: { write: jest.fn(), end: jest.fn() },
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockChild);

      const stderrCallbacks: Array<(data: Buffer) => void> = [];
      mockChild.stderr.on.mockImplementation((event: string, callback: (data: Buffer) => void) => {
        if (event === 'data') {
          stderrCallbacks.push(callback);
        }
        return mockChild.stderr;
      });

      const closeCallbacks: Array<(code: number) => void> = [];
      mockChild.on.mockImplementation((event: string, callback: (code: number) => void) => {
        if (event === 'close') {
          closeCallbacks.push(callback);
        }
        return mockChild;
      });

      const engine = new GolangEngine();
      const resultPromise = engine.runAttribution('{}');

      stderrCallbacks.forEach(cb => cb(Buffer.from('Invalid JSON input')));
      closeCallbacks.forEach(cb => cb(1));

      await expect(resultPromise).rejects.toThrow(
        'Golang engine exited with code 1: Invalid JSON input'
      );
    });

    it('should handle timeout', async () => {
      const mockChild = {
        stdin: { write: jest.fn(), end: jest.fn() },
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockChild);

      mockChild.on.mockImplementation((_event: string, _callback: (code: number) => void) => {
        return mockChild;
      });

      const engine = new GolangEngine({ timeout: 100 }); // 100ms timeout for test
      const resultPromise = engine.runAttribution('{}');

      // Don't trigger close event, let it timeout
      // The actual timeout is handled by setTimeout in the implementation
      // For unit test, we just verify the method exists and doesn't throw immediately
      await expect(resultPromise).rejects.toThrow();
    });
  });

  describe('runAttributionBatch', () => {
    it('should handle single result without array wrapper', async () => {
      const mockChild = {
        stdin: { write: jest.fn(), end: jest.fn() },
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockChild);

      const stdoutCallbacks: Array<(data: Buffer) => void> = [];
      mockChild.stdout.on.mockImplementation((event: string, callback: (data: Buffer) => void) => {
        if (event === 'data') {
          stdoutCallbacks.push(callback);
        }
        return mockChild.stdout;
      });

      const closeCallbacks: Array<(code: number) => void> = [];
      mockChild.on.mockImplementation((event: string, callback: (code: number) => void) => {
        if (event === 'close') {
          closeCallbacks.push(callback);
        }
        return mockChild;
      });

      const engine = new GolangEngine();
      const resultPromise = engine.runAttributionBatch('{}');

      const singleResult = {
        bag_id: 'BT-001',
        break_node_id: 'node-1',
        break_node_name: 'Test Node',
        break_time: '2026-06-08T10:00:00Z',
        break_temperature: 10.0,
        duration_minutes: 30,
        affected_range: 'Ward',
      };

      stdoutCallbacks.forEach(cb => cb(Buffer.from(JSON.stringify(singleResult))));
      closeCallbacks.forEach(cb => cb(0));

      const results = await resultPromise;
      expect(results).toHaveLength(1);
      expect(results[0].bloodBagId).toBe('BT-001');
    });

    it('should handle empty array response', async () => {
      const mockChild = {
        stdin: { write: jest.fn(), end: jest.fn() },
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockChild);

      const stdoutCallbacks: Array<(data: Buffer) => void> = [];
      mockChild.stdout.on.mockImplementation((event: string, callback: (data: Buffer) => void) => {
        if (event === 'data') {
          stdoutCallbacks.push(callback);
        }
        return mockChild.stdout;
      });

      const closeCallbacks: Array<(code: number) => void> = [];
      mockChild.on.mockImplementation((event: string, callback: (code: number) => void) => {
        if (event === 'close') {
          closeCallbacks.push(callback);
        }
        return mockChild;
      });

      const engine = new GolangEngine();
      const resultPromise = engine.runAttributionBatch('{}');

      stdoutCallbacks.forEach(cb => cb(Buffer.from('[]')));
      closeCallbacks.forEach(cb => cb(0));

      const results = await resultPromise;
      expect(results).toHaveLength(0);
    });
  });

  describe('checkHealth', () => {
    it('should return true when engine responds', async () => {
      const mockChild = {
        stdin: { write: jest.fn(), end: jest.fn() },
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockChild);

      const stdoutCallbacks: Array<(data: Buffer) => void> = [];
      mockChild.stdout.on.mockImplementation((event: string, callback: (data: Buffer) => void) => {
        if (event === 'data') {
          stdoutCallbacks.push(callback);
        }
        return mockChild.stdout;
      });

      const closeCallbacks: Array<(code: number) => void> = [];
      mockChild.on.mockImplementation((event: string, callback: (code: number) => void) => {
        if (event === 'close') {
          closeCallbacks.push(callback);
        }
        return mockChild;
      });

      const engine = new GolangEngine();
      const resultPromise = engine.checkHealth();

      // Health check sends TEST-HEALTH-CHECK which triggers error response
      // but the engine still responds (even with error)
      const errorResponse = {
        error: 'Blood bag not found',
        bag_id: 'TEST-HEALTH-CHECK',
      };
      stdoutCallbacks.forEach(cb => cb(Buffer.from(JSON.stringify(errorResponse))));
      closeCallbacks.forEach(cb => cb(0));

      // checkHealth returns true even if error response, because engine responded
      const result = await resultPromise;
      expect(result).toBe(true);
    });

    it('should return false when engine fails to respond', async () => {
      const mockChild = {
        stdin: { write: jest.fn(), end: jest.fn() },
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockChild);

      mockChild.on.mockImplementation((event: string, callback: (err: Error) => void) => {
        if (event === 'error') {
          callback(new Error('ENOENT'));
        }
        return mockChild;
      });

      const engine = new GolangEngine();
      const result = await engine.checkHealth();
      expect(result).toBe(false);
    });
  });

  describe('node type inference', () => {
    it('should infer blood_bank node type', async () => {
      const mockChild = {
        stdin: { write: jest.fn(), end: jest.fn() },
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockChild);

      const stdoutCallbacks: Array<(data: Buffer) => void> = [];
      mockChild.stdout.on.mockImplementation((event: string, callback: (data: Buffer) => void) => {
        if (event === 'data') {
          stdoutCallbacks.push(callback);
        }
        return mockChild.stdout;
      });

      const closeCallbacks: Array<(code: number) => void> = [];
      mockChild.on.mockImplementation((event: string, callback: (code: number) => void) => {
        if (event === 'close') {
          closeCallbacks.push(callback);
        }
        return mockChild;
      });

      const engine = new GolangEngine();
      const resultPromise = engine.runAttribution('{}');

      const goResult = {
        bag_id: 'BT-001',
        break_node_id: 'blood_bank_main',
        break_node_name: '中心血库',
        break_time: '2026-06-08T10:00:00Z',
        break_temperature: 12.0,
        duration_minutes: 60,
        affected_range: 'Blood Bank - Entire Batch',
      };

      stdoutCallbacks.forEach(cb => cb(Buffer.from(JSON.stringify(goResult))));
      closeCallbacks.forEach(cb => cb(0));

      const result = await resultPromise;
      expect(result.breakNodeType).toBe(NodeType.BLOOD_BANK);
    });

    it('should infer ward node type', async () => {
      const mockChild = {
        stdin: { write: jest.fn(), end: jest.fn() },
        stdout: { on: jest.fn() },
        stderr: { on: jest.fn() },
        on: jest.fn(),
        kill: jest.fn(),
      };

      mockSpawn.mockReturnValue(mockChild);

      const stdoutCallbacks: Array<(data: Buffer) => void> = [];
      mockChild.stdout.on.mockImplementation((event: string, callback: (data: Buffer) => void) => {
        if (event === 'data') {
          stdoutCallbacks.push(callback);
        }
        return mockChild.stdout;
      });

      const closeCallbacks: Array<(code: number) => void> = [];
      mockChild.on.mockImplementation((event: string, callback: (code: number) => void) => {
        if (event === 'close') {
          closeCallbacks.push(callback);
        }
        return mockChild;
      });

      const engine = new GolangEngine();
      const resultPromise = engine.runAttribution('{}');

      const goResult = {
        bag_id: 'BT-001',
        break_node_id: 'ward_301',
        break_node_name: '内科病房-301',
        break_time: '2026-06-08T10:00:00Z',
        break_temperature: 10.5,
        duration_minutes: 30,
        affected_range: 'Ward - Single Patient',
      };

      stdoutCallbacks.forEach(cb => cb(Buffer.from(JSON.stringify(goResult))));
      closeCallbacks.forEach(cb => cb(0));

      const result = await resultPromise;
      expect(result.breakNodeType).toBe(NodeType.WARD);
    });
  });
});
