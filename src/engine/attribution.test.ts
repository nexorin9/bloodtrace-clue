/**
 * 归因分析器单元测试
 * BloodTrace-Clue
 */

/// <reference types="jest" />

import { AttributionAnalyzer } from './attribution';
import { ColdChainGraph } from './graph';
import { NodeType, TemperatureStatus, ColdChainNode } from './types';

describe('AttributionAnalyzer', () => {
  let graph: ColdChainGraph;
  let analyzer: AttributionAnalyzer;

  beforeEach(() => {
    graph = new ColdChainGraph();
    analyzer = new AttributionAnalyzer(graph);
  });

  /**
   * 构建测试用冷链图：
   * 血库 -> 运输 -> 病房 -> 患者
   */
  function buildTestGraph(): void {
    const bloodBank: ColdChainNode = {
      id: 'bank-a',
      name: '血库A区',
      type: NodeType.BLOOD_BANK,
      responsibleParty: '输血科',
      metadata: { location: '输血科冷藏库' },
    };

    const transport: ColdChainNode = {
      id: 'transport-001',
      name: '运输车-001',
      type: NodeType.TRANSPORT,
      responsibleParty: '第三方物流',
      metadata: { vehicleId: 'T001' },
    };

    const ward: ColdChainNode = {
      id: 'ward-301',
      name: '内科病房301',
      type: NodeType.WARD,
      responsibleParty: '内科病房护理站',
      metadata: { floor: '3楼' },
    };

    const patient: ColdChainNode = {
      id: 'patient-p001',
      name: '患者-张三',
      type: NodeType.PATIENT,
      metadata: { patientId: 'P001', bed: '301-01' },
    };

    graph.addNodes([bloodBank, transport, ward, patient]);

    // 血库->运输（正常）
    graph.addEdge({
      id: 'edge-1',
      sourceNodeId: 'bank-a',
      targetNodeId: 'transport-001',
      bloodBagId: 'BB001',
      temperature: 4,
      timestamp: new Date('2026-06-08T08:00:00'),
      duration: 0,
      status: TemperatureStatus.NORMAL,
    });

    // 运输->病房（温度异常，超温）
    graph.addEdge({
      id: 'edge-2',
      sourceNodeId: 'transport-001',
      targetNodeId: 'ward-301',
      bloodBagId: 'BB001',
      temperature: 12, // 超温
      timestamp: new Date('2026-06-08T09:30:00'),
      duration: 30,
      status: TemperatureStatus.HIGH,
    });

    // 病房->患者（已被输注，状态正常但时间更早）
    graph.addEdge({
      id: 'edge-3',
      sourceNodeId: 'ward-301',
      targetNodeId: 'patient-p001',
      bloodBagId: 'BB001',
      temperature: 5,
      timestamp: new Date('2026-06-08T10:00:00'),
      duration: 0,
      status: TemperatureStatus.NORMAL,
    });
  }

  test('findFirstBreakpoint 返回正确的归因结果', () => {
    buildTestGraph();

    const result = analyzer.findFirstBreakpoint('BB001');

    expect(result).not.toBeNull();
    expect(result!.bloodBagId).toBe('BB001');
    // 最新的异常边是 edge-2（运输->病房，超温12度）
    expect(result!.breakNodeId).toBe('transport-001');
    expect(result!.breakNodeName).toBe('运输车-001');
    expect(result!.breakNodeType).toBe(NodeType.TRANSPORT);
    expect(result!.breakTemperature).toBe(12);
    expect(result!.duration).toBe(30);
    expect(result!.responsibleParty).toBe('第三方物流');
  });

  test('findFirstBreakpoint 无异常时返回 null', () => {
    //正常温度的图
    const bloodBank: ColdChainNode = {
      id: 'bank-a',
      name: '血库A区',
      type: NodeType.BLOOD_BANK,
    };
    const patient: ColdChainNode = {
      id: 'patient-p001',
      name: '患者-张三',
      type: NodeType.PATIENT,
    };

    graph.addNodes([bloodBank, patient]);
    graph.addEdge({
      id: 'edge-1',
      sourceNodeId: 'bank-a',
      targetNodeId: 'patient-p001',
      bloodBagId: 'BB001',
      temperature: 5,
      timestamp: new Date(),
      duration: 0,
      status: TemperatureStatus.NORMAL,
    });

    const result = analyzer.findFirstBreakpoint('BB001');
    expect(result).toBeNull();
  });

  test('analyzeAll 返回所有血袋的归因结果', () => {
    buildTestGraph();

    const results = analyzer.analyzeAll();

    expect(results.length).toBeGreaterThanOrEqual(1);
    const bb001Result = results.find(r => r.bloodBagId === 'BB001');
    expect(bb001Result).toBeDefined();
    expect(bb001Result!.breakNodeName).toBe('运输车-001');
  });

  test('analyze 方法正常工作', () => {
    buildTestGraph();

    const result = analyzer.analyze('BB001');

    expect(result).not.toBeNull();
    expect(result!.breakNodeName).toBe('运输车-001');
    expect(result!.breakTemperature).toBe(12);
  });

  test('analyze 无效血袋编号返回 null', () => {
    buildTestGraph();

    const result = analyzer.analyze('INVALID_BB');
    expect(result).toBeNull();
  });

  test('formatAttributionSummary 生成正确的摘要文本', () => {
    buildTestGraph();
    const result = analyzer.findFirstBreakpoint('BB001')!;

    const summary = AttributionAnalyzer.formatAttributionSummary(result);

    expect(summary).toContain('BB001');
    expect(summary).toContain('运输车-001');
    expect(summary).toContain('12℃');
    expect(summary).toContain('第三方物流');
  });
});
