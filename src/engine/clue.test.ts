/**
 * 线索链生成器单元测试
 */

/// <reference types="jest" />

import { ColdChainGraph } from './graph';
import { ClueGenerator } from './clue';
import { NodeType, TemperatureStatus, ClueCard } from './types';

describe('ClueGenerator', () => {
  let graph: ColdChainGraph;
  let clueGenerator: ClueGenerator;

  beforeEach(() => {
    graph = new ColdChainGraph();
  });

  describe('generateClueChain', () => {
    it('应返回空的线索链当没有边时', () => {
      clueGenerator = new ClueGenerator(graph);
      const clues = clueGenerator.generateClueChain('BB001');
      expect(clues).toEqual([]);
    });

    it('应正确生成线索链（正常温度）', () => {
      // 构建：血库 -> 运输 -> 病房 -> 患者
      graph.addNode({
        id: 'bloodbank-1',
        name: '血库-A区',
        type: NodeType.BLOOD_BANK,
        responsibleParty: '输血科',
      });
      graph.addNode({
        id: 'transport-1',
        name: '运输车-01',
        type: NodeType.TRANSPORT,
        responsibleParty: '物流公司',
      });
      graph.addNode({
        id: 'ward-301',
        name: '内科病房-301',
        type: NodeType.WARD,
        responsibleParty: '内科病房护理站',
      });
      graph.addNode({
        id: 'patient-001',
        name: '患者-张三',
        type: NodeType.PATIENT,
        metadata: { patientId: 'P001' },
      });

      graph.addEdge({
        id: 'edge-1',
        sourceNodeId: 'bloodbank-1',
        targetNodeId: 'transport-1',
        bloodBagId: 'BB001',
        temperature: 4,
        timestamp: new Date('2026-06-08T08:00:00'),
        duration: 30,
        status: TemperatureStatus.NORMAL,
      });
      graph.addEdge({
        id: 'edge-2',
        sourceNodeId: 'transport-1',
        targetNodeId: 'ward-301',
        bloodBagId: 'BB001',
        temperature: 5,
        timestamp: new Date('2026-06-08T10:00:00'),
        duration: 60,
        status: TemperatureStatus.NORMAL,
      });
      graph.addEdge({
        id: 'edge-3',
        sourceNodeId: 'ward-301',
        targetNodeId: 'patient-001',
        bloodBagId: 'BB001',
        temperature: 6,
        timestamp: new Date('2026-06-08T12:00:00'),
        duration: 120,
        status: TemperatureStatus.NORMAL,
      });

      clueGenerator = new ClueGenerator(graph);
      const clues = clueGenerator.generateClueChain('BB001');

      expect(clues).toHaveLength(4);
      expect(clues[0].nodeName).toBe('血库-A区');
      expect(clues[0].nodeType).toBe(NodeType.BLOOD_BANK);
      expect(clues[0].status).toBe(TemperatureStatus.NORMAL);
      expect(clues[0].cardNumber).toBe(1);

      expect(clues[1].nodeName).toBe('运输车-01');
      expect(clues[1].cardNumber).toBe(2);

      expect(clues[2].nodeName).toBe('内科病房-301');
      expect(clues[2].cardNumber).toBe(3);

      expect(clues[3].nodeName).toBe('患者-张三');
      expect(clues[3].cardNumber).toBe(4);
    });

    it('应正确标记断裂点', () => {
      // 构建：血库 -> 运输(超温) -> 病房 -> 患者
      graph.addNode({
        id: 'bloodbank-1',
        name: '血库-A区',
        type: NodeType.BLOOD_BANK,
        responsibleParty: '输血科',
      });
      graph.addNode({
        id: 'transport-1',
        name: '运输车-01',
        type: NodeType.TRANSPORT,
        responsibleParty: '物流公司',
      });
      graph.addNode({
        id: 'ward-301',
        name: '内科病房-301',
        type: NodeType.WARD,
        responsibleParty: '内科病房护理站',
      });
      graph.addNode({
        id: 'patient-001',
        name: '患者-张三',
        type: NodeType.PATIENT,
        metadata: { patientId: 'P001' },
      });

      graph.addEdge({
        id: 'edge-1',
        sourceNodeId: 'bloodbank-1',
        targetNodeId: 'transport-1',
        bloodBagId: 'BB001',
        temperature: 4,
        timestamp: new Date('2026-06-08T08:00:00'),
        duration: 30,
        status: TemperatureStatus.NORMAL,
      });
      graph.addEdge({
        id: 'edge-2',
        sourceNodeId: 'transport-1',
        targetNodeId: 'ward-301',
        bloodBagId: 'BB001',
        temperature: 12,
        timestamp: new Date('2026-06-08T10:00:00'),
        duration: 60,
        status: TemperatureStatus.HIGH,
      });
      graph.addEdge({
        id: 'edge-3',
        sourceNodeId: 'ward-301',
        targetNodeId: 'patient-001',
        bloodBagId: 'BB001',
        temperature: 6,
        timestamp: new Date('2026-06-08T12:00:00'),
        duration: 120,
        status: TemperatureStatus.NORMAL,
      });

      clueGenerator = new ClueGenerator(graph);
      const clues = clueGenerator.generateClueChain('BB001');

      expect(clues).toHaveLength(4);

      // 运输节点应该是断裂点
      const transportClue = clues.find(c => c.nodeName === '运输车-01');
      expect(transportClue).toBeDefined();
      expect(transportClue!.status).toBe(TemperatureStatus.HIGH);
      expect(transportClue!.temperature).toBe(12);
      expect(transportClue!.suggestion).toContain('超温');
      expect(transportClue!.suggestion).toContain('物流公司');
    });

    it('应处理不存在的血袋编号', () => {
      graph.addNode({ id: 'bloodbank-1', name: '血库-A区', type: NodeType.BLOOD_BANK });
      graph.addNode({ id: 'transport-1', name: '运输车-01', type: NodeType.TRANSPORT });
      graph.addEdge({
        id: 'edge-1',
        sourceNodeId: 'bloodbank-1',
        targetNodeId: 'transport-1',
        bloodBagId: 'BB001',
        temperature: 4,
        timestamp: new Date(),
        duration: 30,
        status: TemperatureStatus.NORMAL,
      });

      clueGenerator = new ClueGenerator(graph);
      const clues = clueGenerator.generateClueChain('BB999');
      expect(clues).toEqual([]);
    });
  });

  describe('generateClueChainFromBreak', () => {
    it('应从断裂节点生成线索链', () => {
      graph.addNode({
        id: 'bloodbank-1',
        name: '血库-A区',
        type: NodeType.BLOOD_BANK,
        responsibleParty: '输血科',
      });
      graph.addNode({
        id: 'transport-1',
        name: '运输车-01',
        type: NodeType.TRANSPORT,
        responsibleParty: '物流公司',
      });
      graph.addNode({
        id: 'ward-301',
        name: '内科病房-301',
        type: NodeType.WARD,
        responsibleParty: '内科病房护理站',
      });
      graph.addNode({
        id: 'patient-001',
        name: '患者-张三',
        type: NodeType.PATIENT,
        metadata: { patientId: 'P001' },
      });

      graph.addEdge({
        id: 'edge-1',
        sourceNodeId: 'bloodbank-1',
        targetNodeId: 'transport-1',
        bloodBagId: 'BB001',
        temperature: 4,
        timestamp: new Date('2026-06-08T08:00:00'),
        duration: 30,
        status: TemperatureStatus.NORMAL,
      });
      graph.addEdge({
        id: 'edge-2',
        sourceNodeId: 'transport-1',
        targetNodeId: 'ward-301',
        bloodBagId: 'BB001',
        temperature: 12,
        timestamp: new Date('2026-06-08T10:00:00'),
        duration: 60,
        status: TemperatureStatus.HIGH,
      });
      graph.addEdge({
        id: 'edge-3',
        sourceNodeId: 'ward-301',
        targetNodeId: 'patient-001',
        bloodBagId: 'BB001',
        temperature: 6,
        timestamp: new Date('2026-06-08T12:00:00'),
        duration: 120,
        status: TemperatureStatus.NORMAL,
      });

      const breakEdge = graph.getAllEdges().find(e => e.status === TemperatureStatus.HIGH)!;
      clueGenerator = new ClueGenerator(graph);
      const clues = clueGenerator.generateClueChainFromBreak('transport-1', breakEdge, 'BB001');

      expect(clues).toHaveLength(3);
      expect(clues[0].nodeName).toBe('运输车-01');
      expect(clues[0].status).toBe(TemperatureStatus.HIGH);
      expect(clues[0].suggestion).toContain('断裂点');
    });
  });

  describe('markVerified', () => {
    it('应正确标记线索卡为已核实', () => {
      graph.addNode({ id: 'bloodbank-1', name: '血库-A区', type: NodeType.BLOOD_BANK });
      graph.addNode({ id: 'transport-1', name: '运输车-01', type: NodeType.TRANSPORT });
      graph.addEdge({
        id: 'edge-1',
        sourceNodeId: 'bloodbank-1',
        targetNodeId: 'transport-1',
        bloodBagId: 'BB001',
        temperature: 4,
        timestamp: new Date(),
        duration: 30,
        status: TemperatureStatus.NORMAL,
      });

      clueGenerator = new ClueGenerator(graph);
      const clues = clueGenerator.generateClueChain('BB001');

      expect(clues[0].verified).toBe(false);

      const updatedClues = clueGenerator.markVerified(clues, 1, 'normal');
      expect(updatedClues[0].verified).toBe(true);
      expect(updatedClues[0].verifiedResult).toBe('normal');

      // 原始数组不应被修改
      expect(clues[0].verified).toBe(false);
    });
  });

  describe('formatClueChainSummary', () => {
    it('应生成正确的摘要文本', () => {
      const clues: ClueCard[] = [
        {
          cardNumber: 1,
          nodeId: 'node-1',
          nodeName: '血库',
          nodeType: NodeType.BLOOD_BANK,
          temperature: 4,
          status: TemperatureStatus.NORMAL,
          timestamp: new Date(),
          suggestion: '核实温度记录',
          verified: false,
        },
        {
          cardNumber: 2,
          nodeId: 'node-2',
          nodeName: '运输车',
          nodeType: NodeType.TRANSPORT,
          temperature: 12,
          status: TemperatureStatus.HIGH,
          timestamp: new Date(),
          suggestion: '检查温度设备',
          verified: false,
        },
      ];

      const summary = ClueGenerator.formatClueChainSummary(clues);
      expect(summary).toContain('2 张线索卡');
      expect(summary).toContain('运输车');
      expect(summary).toContain('异常节点 1 个');
    });

    it('应处理空线索链', () => {
      const summary = ClueGenerator.formatClueChainSummary([]);
      expect(summary).toBe('【线索链】无有效线索数据');
    });
  });
});
