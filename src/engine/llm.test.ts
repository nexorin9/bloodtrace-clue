/**
 * LLM 辅助文案模块单元测试
 * BloodTrace-Clue
 */

/// <reference types="jest" />

import { LLMHelper, LLMHelperConfig } from './llm';
import { ClueCard, NodeType, TemperatureStatus } from './types';

// Mock fetch globally for API tests
const mockFetch = jest.fn();
declare const global: { fetch: typeof mockFetch };

describe('LLMHelper', () => {
  const mockConfig: LLMHelperConfig = {
    apiKey: 'test-api-key',
    baseUrl: 'https://api.anthropic.com',
    model: 'test-model',
    timeout: 5000,
  };

  const createMockClueCard = (overrides?: Partial<ClueCard>): ClueCard => ({
    cardNumber: 1,
    nodeId: 'node-001',
    nodeName: '血库-A区',
    nodeType: NodeType.BLOOD_BANK,
    temperature: 6,
    status: TemperatureStatus.NORMAL,
    timestamp: new Date('2026-06-08T10:00:00'),
    duration: 30,
    responsibleParty: '输血科',
    suggestion: '核实温度记录',
    verified: false,
    ...overrides,
  });

  beforeEach(() => {
    mockFetch.mockReset();
    global.fetch = mockFetch;
  });

  describe('constructor', () => {
    it('should create LLMHelper with default values', () => {
      const helper = new LLMHelper({ apiKey: 'key', baseUrl: 'url' });
      expect(helper).toBeInstanceOf(LLMHelper);
    });

    it('should create LLMHelper with custom config', () => {
      const helper = new LLMHelper(mockConfig);
      expect(helper).toBeInstanceOf(LLMHelper);
    });
  });

  describe('generateClueNarrative', () => {
    it('should return narrative when LLM API succeeds', async () => {
      const mockResponse = {
        content: [{ type: 'text', text: '血库A区温度正常，冷链传导正常。' }],
      };
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const helper = new LLMHelper(mockConfig);
      const clue = createMockClueCard();
      const narrative = await helper.generateClueNarrative(clue);

      expect(narrative).toBe('血库A区温度正常，冷链传导正常。');
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should return fallback narrative when LLM API fails', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const helper = new LLMHelper(mockConfig);
      const clue = createMockClueCard({ status: TemperatureStatus.NORMAL });
      const narrative = await helper.generateClueNarrative(clue);

      expect(narrative).toContain('正常');
    });

    it('should return fallback narrative when response is invalid', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ content: [] }),
      });

      const helper = new LLMHelper(mockConfig);
      const clue = createMockClueCard({ status: TemperatureStatus.HIGH, temperature: 12 });
      const narrative = await helper.generateClueNarrative(clue);

      expect(narrative).toContain('超限');
    });

    it('should handle HIGH temperature status correctly', async () => {
      mockFetch.mockRejectedValueOnce(new Error('API error'));

      const helper = new LLMHelper(mockConfig);
      const clue = createMockClueCard({
        status: TemperatureStatus.HIGH,
        temperature: 12,
        duration: 45,
      });
      const narrative = await helper.generateClueNarrative(clue);

      expect(narrative).toContain('偏高');
      expect(narrative).toContain('12');
    });

    it('should handle UNKNOWN temperature status correctly', async () => {
      mockFetch.mockRejectedValueOnce(new Error('API error'));

      const helper = new LLMHelper(mockConfig);
      const clue = createMockClueCard({ status: TemperatureStatus.UNKNOWN });
      const narrative = await helper.generateClueNarrative(clue);

      expect(narrative).toContain('缺失');
      expect(narrative).toContain('传感器');
    });

    it('should handle LOW temperature status correctly', async () => {
      mockFetch.mockRejectedValueOnce(new Error('API error'));

      const helper = new LLMHelper(mockConfig);
      const clue = createMockClueCard({
        status: TemperatureStatus.LOW,
        temperature: 0,
        duration: 20,
      });
      const narrative = await helper.generateClueNarrative(clue);

      expect(narrative).toContain('偏低');
    });

    it('should handle different node types correctly', async () => {
      mockFetch.mockRejectedValueOnce(new Error('API error'));

      const helper = new LLMHelper(mockConfig);

      // Test WARD node
      const wardClue = createMockClueCard({
        nodeType: NodeType.WARD,
        nodeName: '内科病房301',
      });
      const wardNarrative = await helper.generateClueNarrative(wardClue);
      expect(wardNarrative).toContain('病房');

      // Test TRANSPORT node
      mockFetch.mockRejectedValueOnce(new Error('API error'));
      const transportClue = createMockClueCard({
        nodeType: NodeType.TRANSPORT,
        nodeName: '运输车-A',
      });
      const transportNarrative = await helper.generateClueNarrative(transportClue);
      expect(transportNarrative).toContain('运输');
    });
  });

  describe('generateClueChainNarratives', () => {
    it('should add narrative to each clue card', async () => {
      const mockResponse = {
        content: [{ type: 'text', text: '测试旁白' }],
      };
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const helper = new LLMHelper(mockConfig);
      const clues: ClueCard[] = [
        createMockClueCard({ cardNumber: 1, nodeId: 'node-1' }),
        createMockClueCard({ cardNumber: 2, nodeId: 'node-2' }),
      ];

      const results = await helper.generateClueChainNarratives(clues);

      expect(results).toHaveLength(2);
      expect(results[0].narrative).toBe('测试旁白');
      expect(results[1].narrative).toBe('测试旁白');
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('should handle partial failures gracefully', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ content: [{ type: 'text', text: 'Second narrative' }] }),
      });

      const helper = new LLMHelper(mockConfig);
      const clues: ClueCard[] = [
        createMockClueCard({ cardNumber: 1, nodeId: 'node-1', status: TemperatureStatus.NORMAL }),
        createMockClueCard({
          cardNumber: 2,
          nodeId: 'node-2',
          status: TemperatureStatus.HIGH,
          temperature: 10,
        }),
      ];

      const results = await helper.generateClueChainNarratives(clues);

      expect(results).toHaveLength(2);
      expect(results[0].narrative).toBeDefined();
      expect(results[1].narrative).toBe('Second narrative');
    });
  });
});
