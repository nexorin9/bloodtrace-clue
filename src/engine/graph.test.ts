/**
 * 冷链图数据模型单元测试
 */

/// <reference types="jest" />

import { ColdChainGraph } from './graph';
import { NodeType, TemperatureStatus, ColdChainNode, TemperatureEdge } from './types';

describe('ColdChainGraph', () => {
  let graph: ColdChainGraph;

  beforeEach(() => {
    graph = new ColdChainGraph();
  });

  describe('节点操作', () => {
    it('应正确添加单个节点', () => {
      const node: ColdChainNode = {
        id: 'blood-bank-01',
        name: '血库A区',
        type: NodeType.BLOOD_BANK,
        responsibleParty: '输血科',
      };
      graph.addNode(node);
      expect(graph.getNode('blood-bank-01')).toEqual(node);
    });

    it('应正确批量添加节点', () => {
      const nodes: ColdChainNode[] = [
        { id: 'node-1', name: '节点1', type: NodeType.BLOOD_BANK },
        { id: 'node-2', name: '节点2', type: NodeType.WARD },
      ];
      graph.addNodes(nodes);
      expect(graph.getNode('node-1')?.name).toBe('节点1');
      expect(graph.getNode('node-2')?.name).toBe('节点2');
    });

    it('添加重复节点应抛出错误', () => {
      const node: ColdChainNode = { id: 'node-1', name: '节点1', type: NodeType.BLOOD_BANK };
      graph.addNode(node);
      expect(() => graph.addNode(node)).toThrow('already exists');
    });

    it('应返回所有节点', () => {
      graph.addNodes([
        { id: 'n1', name: 'N1', type: NodeType.BLOOD_BANK },
        { id: 'n2', name: 'N2', type: NodeType.WARD },
      ]);
      const allNodes = graph.getAllNodes();
      expect(allNodes).toHaveLength(2);
    });
  });

  describe('边操作', () => {
    beforeEach(() => {
      graph.addNodes([
        { id: 'blood-bank', name: '血库', type: NodeType.BLOOD_BANK },
        { id: 'ward-301', name: '内科病房301', type: NodeType.WARD },
        { id: 'patient-01', name: '患者张三', type: NodeType.PATIENT },
      ]);
    });

    it('应正确添加边', () => {
      const edge: TemperatureEdge = {
        id: 'edge-1',
        sourceNodeId: 'blood-bank',
        targetNodeId: 'ward-301',
        bloodBagId: 'BB-001',
        temperature: 5,
        timestamp: new Date('2026-06-08T08:00:00'),
        duration: 30,
        status: TemperatureStatus.NORMAL,
      };
      graph.addEdge(edge);
      const edges = graph.getAllEdges();
      expect(edges).toHaveLength(1);
      expect(edges[0].bloodBagId).toBe('BB-001');
    });

    it('添加边时源节点不存在应抛出错误', () => {
      const edge: TemperatureEdge = {
        id: 'edge-1',
        sourceNodeId: 'non-existent',
        targetNodeId: 'ward-301',
        bloodBagId: 'BB-001',
        temperature: 5,
        timestamp: new Date(),
        duration: 30,
        status: TemperatureStatus.NORMAL,
      };
      expect(() => graph.addEdge(edge)).toThrow('does not exist');
    });

    it('批量添加边应正确工作', () => {
      const edges: TemperatureEdge[] = [
        {
          id: 'e1',
          sourceNodeId: 'blood-bank',
          targetNodeId: 'ward-301',
          bloodBagId: 'BB-001',
          temperature: 5,
          timestamp: new Date(),
          duration: 30,
          status: TemperatureStatus.NORMAL,
        },
        {
          id: 'e2',
          sourceNodeId: 'ward-301',
          targetNodeId: 'patient-01',
          bloodBagId: 'BB-001',
          temperature: 5,
          timestamp: new Date(),
          duration: 30,
          status: TemperatureStatus.NORMAL,
        },
      ];
      graph.addEdges(edges);
      expect(graph.getAllEdges()).toHaveLength(2);
    });
  });

  describe('getPath', () => {
    beforeEach(() => {
      graph.addNodes([
        { id: 'source', name: '血库', type: NodeType.BLOOD_BANK },
        { id: 'mid', name: '运输', type: NodeType.TRANSPORT },
        { id: 'target', name: '病房', type: NodeType.WARD },
      ]);
      graph.addEdges([
        {
          id: 'e1',
          sourceNodeId: 'source',
          targetNodeId: 'mid',
          bloodBagId: 'BB-001',
          temperature: 5,
          timestamp: new Date('2026-06-08T08:00:00'),
          duration: 60,
          status: TemperatureStatus.NORMAL,
        },
        {
          id: 'e2',
          sourceNodeId: 'mid',
          targetNodeId: 'target',
          bloodBagId: 'BB-001',
          temperature: 12,
          timestamp: new Date('2026-06-08T09:00:00'),
          duration: 0,
          status: TemperatureStatus.HIGH,
        },
      ]);
    });

    it('应找到源到目标的路径', () => {
      const path = graph.getPath('source', 'target');
      expect(path).not.toBeNull();
      expect(path!.nodes).toHaveLength(3);
      expect(path!.edges).toHaveLength(2);
    });

    it('应正确识别路径中的断裂点', () => {
      const path = graph.getPath('source', 'target');
      expect(path!.hasBreak).toBe(true);
      expect(path!.breakIndex).toBe(1);
    });

    it('应正确识别无断裂的路径', () => {
      graph.addNodes([{ id: 'normal-target', name: '正常病房', type: NodeType.WARD }]);
      graph.addEdge({
        id: 'e3',
        sourceNodeId: 'source',
        targetNodeId: 'normal-target',
        bloodBagId: 'BB-002',
        temperature: 6,
        timestamp: new Date(),
        duration: 30,
        status: TemperatureStatus.NORMAL,
      });
      const path = graph.getPath('source', 'normal-target');
      expect(path!.hasBreak).toBe(false);
    });

    it('节点不存在时返回null', () => {
      expect(graph.getPath('non-existent', 'target')).toBeNull();
    });
  });

  describe('findBreakpoints', () => {
    it('应找到所有断裂点', () => {
      graph.addNodes([
        { id: 'n1', name: '血库', type: NodeType.BLOOD_BANK },
        { id: 'n2', name: '运输', type: NodeType.TRANSPORT },
        { id: 'n3', name: '病房', type: NodeType.WARD },
      ]);
      graph.addEdges([
        {
          id: 'e1',
          sourceNodeId: 'n1',
          targetNodeId: 'n2',
          bloodBagId: 'BB-001',
          temperature: 5,
          timestamp: new Date(),
          duration: 30,
          status: TemperatureStatus.NORMAL,
        },
        {
          id: 'e2',
          sourceNodeId: 'n2',
          targetNodeId: 'n3',
          bloodBagId: 'BB-001',
          temperature: 15,
          timestamp: new Date(),
          duration: 0,
          status: TemperatureStatus.HIGH,
        },
      ]);

      const breakpoints = graph.findBreakpoints();
      expect(breakpoints).toHaveLength(1);
      expect(breakpoints[0].node.id).toBe('n2');
      expect(breakpoints[0].edge.id).toBe('e2');
    });

    it('无断裂时返回空数组', () => {
      graph.addNodes([{ id: 'n1', name: '血库', type: NodeType.BLOOD_BANK }]);
      graph.addEdge({
        id: 'e1',
        sourceNodeId: 'n1',
        targetNodeId: 'n1',
        bloodBagId: 'BB-001',
        temperature: 5,
        timestamp: new Date(),
        duration: 30,
        status: TemperatureStatus.NORMAL,
      });
      expect(graph.findBreakpoints()).toHaveLength(0);
    });
  });

  describe('findFirstBreakpoint', () => {
    it('应返回最新的断裂点', () => {
      graph.addNodes([
        { id: 'n1', name: '血库', type: NodeType.BLOOD_BANK },
        { id: 'n2', name: '运输', type: NodeType.TRANSPORT },
      ]);
      graph.addEdges([
        {
          id: 'e1',
          sourceNodeId: 'n1',
          targetNodeId: 'n2',
          bloodBagId: 'BB-001',
          temperature: 5,
          timestamp: new Date('2026-06-08T08:00:00'),
          duration: 30,
          status: TemperatureStatus.NORMAL,
        },
        {
          id: 'e2',
          sourceNodeId: 'n1',
          targetNodeId: 'n2',
          bloodBagId: 'BB-002',
          temperature: 12,
          timestamp: new Date('2026-06-08T10:00:00'),
          duration: 0,
          status: TemperatureStatus.HIGH,
        },
      ]);

      const bp = graph.findFirstBreakpoint();
      expect(bp).not.toBeNull();
      expect(bp!.edge.bloodBagId).toBe('BB-002');
    });

    it('无断裂时返回null', () => {
      graph.addNodes([{ id: 'n1', name: '血库', type: NodeType.BLOOD_BANK }]);
      graph.addEdge({
        id: 'e1',
        sourceNodeId: 'n1',
        targetNodeId: 'n1',
        bloodBagId: 'BB-001',
        temperature: 5,
        timestamp: new Date(),
        duration: 30,
        status: TemperatureStatus.NORMAL,
      });
      expect(graph.findFirstBreakpoint()).toBeNull();
    });
  });

  describe('getTemperatureStatus', () => {
    it('应正确判断正常温度', () => {
      expect(ColdChainGraph.getTemperatureStatus(5)).toBe(TemperatureStatus.NORMAL);
      expect(ColdChainGraph.getTemperatureStatus(2)).toBe(TemperatureStatus.NORMAL);
      expect(ColdChainGraph.getTemperatureStatus(8)).toBe(TemperatureStatus.NORMAL);
    });

    it('应正确判断高温', () => {
      expect(ColdChainGraph.getTemperatureStatus(9)).toBe(TemperatureStatus.HIGH);
      expect(ColdChainGraph.getTemperatureStatus(25)).toBe(TemperatureStatus.HIGH);
    });

    it('应正确判断低温', () => {
      expect(ColdChainGraph.getTemperatureStatus(1)).toBe(TemperatureStatus.LOW);
      expect(ColdChainGraph.getTemperatureStatus(-2)).toBe(TemperatureStatus.LOW);
    });
  });

  describe('getNodeStatusSummary', () => {
    it('应正确汇总节点状态', () => {
      graph.addNodes([
        { id: 'n1', name: '血库', type: NodeType.BLOOD_BANK, responsibleParty: '输血科' },
      ]);
      graph.addEdges([
        {
          id: 'e1',
          sourceNodeId: 'n1',
          targetNodeId: 'n1',
          bloodBagId: 'BB-001',
          temperature: 5,
          timestamp: new Date('2026-06-08T08:00:00'),
          duration: 30,
          status: TemperatureStatus.NORMAL,
        },
        {
          id: 'e2',
          sourceNodeId: 'n1',
          targetNodeId: 'n1',
          bloodBagId: 'BB-002',
          temperature: 12,
          timestamp: new Date('2026-06-08T09:00:00'),
          duration: 0,
          status: TemperatureStatus.HIGH,
        },
      ]);

      const summary = graph.getNodeStatusSummary('n1');
      expect(summary).not.toBeNull();
      expect(summary!.normalCount).toBe(1);
      expect(summary!.abnormalCount).toBe(1);
      expect(summary!.latestStatus).toBe(TemperatureStatus.HIGH);
      expect(summary!.responsibleParty).toBe('输血科');
    });

    it('节点不存在时返回null', () => {
      expect(graph.getNodeStatusSummary('non-existent')).toBeNull();
    });
  });
});
