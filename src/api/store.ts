/**
 * 内存数据存储
 * BloodTrace-Clue API内存存储层
 */

import { IoTTemperatureRecord } from '../data/iot';
import { HISTransfusionRecord } from '../data/his';
import { ColdChainGraph, AttributionAnalyzer, ClueGenerator } from '../engine';
import { NodeType, TemperatureStatus, ColdChainNode, TemperatureEdge } from '../engine/types';

/**
 * 存储的血袋链状数据（用于图构建）
 */
interface BloodBagChain {
  bloodBagId: string;
  nodes: ColdChainNode[];
  edges: TemperatureEdge[];
}

/**
 * 数据存储类
 * 在内存中存储 IoT 和 HIS 数据，并维护冷链图
 */
export class DataStore {
  private iotData: IoTTemperatureRecord[] = [];
  private hisData: HISTransfusionRecord[] = [];
  private bloodBagChains: Map<string, BloodBagChain> = new Map();
  private graph: ColdChainGraph;

  constructor() {
    this.graph = new ColdChainGraph();
  }

  /**
   * 添加 IoT 温度数据
   */
  addIoTData(records: IoTTemperatureRecord[]): void {
    this.iotData.push(...records);
  }

  /**
   * 添加 HIS 输注数据
   */
  addHISData(records: HISTransfusionRecord[]): void {
    this.hisData.push(...records);
  }

  /**
   * 获取所有 IoT 数据
   */
  getIoTData(): IoTTemperatureRecord[] {
    return [...this.iotData];
  }

  /**
   * 获取所有 HIS 数据
   */
  getHISData(): HISTransfusionRecord[] {
    return [...this.hisData];
  }

  /**
   * 清空所有数据
   */
  clearAll(): void {
    this.iotData = [];
    this.hisData = [];
    this.bloodBagChains.clear();
    this.graph = new ColdChainGraph();
  }

  /**
   * 构建冷链图
   * 基于 IoT 数据构建节点和边，建立温度传导链
   */
  buildGraph(): ColdChainGraph {
    this.graph = new ColdChainGraph();

    // 按血袋分组 IoT 数据
    const iotByBloodBag = this.groupIoTByBloodBag();

    // 按血袋分组 HIS 数据
    const hisByBloodBag = this.groupHISByBloodBag();

    // 获取所有涉及的血袋编号
    const allBloodBagIds = new Set<string>([...iotByBloodBag.keys(), ...hisByBloodBag.keys()]);

    // 为每个血袋构建链
    for (const bloodBagId of allBloodBagIds) {
      this.buildBloodBagChain(
        bloodBagId,
        iotByBloodBag.get(bloodBagId) || [],
        hisByBloodBag.get(bloodBagId) || []
      );
    }

    return this.graph;
  }

  /**
   * 获取当前图
   */
  getGraph(): ColdChainGraph {
    return this.graph;
  }

  /**
   * 获取归因分析器
   */
  getAttributionAnalyzer(): AttributionAnalyzer {
    return new AttributionAnalyzer(this.graph);
  }

  /**
   * 获取线索生成器
   */
  getClueGenerator(): ClueGenerator {
    return new ClueGenerator(this.graph);
  }

  /**
   * 获取数据统计
   */
  getStatistics(): {
    iotCount: number;
    hisCount: number;
    bloodBagCount: number;
    nodeCount: number;
    edgeCount: number;
  } {
    return {
      iotCount: this.iotData.length,
      hisCount: this.hisData.length,
      bloodBagCount: this.bloodBagChains.size,
      nodeCount: this.graph.getAllNodes().length,
      edgeCount: this.graph.getAllEdges().length,
    };
  }

  /**
   * 按血袋编号分组 IoT 数据
   */
  private groupIoTByBloodBag(): Map<string, IoTTemperatureRecord[]> {
    const map = new Map<string, IoTTemperatureRecord[]>();
    for (const record of this.iotData) {
      const existing = map.get(record.bloodBagId);
      if (existing) {
        existing.push(record);
      } else {
        map.set(record.bloodBagId, [record]);
      }
    }
    return map;
  }

  /**
   * 按血袋编号分组 HIS 数据
   */
  private groupHISByBloodBag(): Map<string, HISTransfusionRecord[]> {
    const map = new Map<string, HISTransfusionRecord[]>();
    for (const record of this.hisData) {
      const existing = map.get(record.bloodBagId);
      if (existing) {
        existing.push(record);
      } else {
        map.set(record.bloodBagId, [record]);
      }
    }
    return map;
  }

  /**
   * 为单个血袋构建链状结构
   * 节点顺序：血库 -> 运输 -> 病房 -> 患者
   */
  private buildBloodBagChain(
    bloodBagId: string,
    iotRecords: IoTTemperatureRecord[],
    hisRecords: HISTransfusionRecord[]
  ): void {
    if (iotRecords.length === 0 && hisRecords.length === 0) {
      return;
    }

    // 定义节点类型序列
    const nodeTypes: NodeType[] = [
      NodeType.BLOOD_BANK,
      NodeType.TRANSPORT,
      NodeType.WARD,
      NodeType.PATIENT,
    ];

    // 基于 IoT 数据创建节点和边
    // 按时间排序
    const sortedIoT = [...iotRecords].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    // 如果有 HIS 数据，以患者信息作为末端
    let patientNodeId: string | null = null;
    if (hisRecords.length > 0) {
      const firstHis = hisRecords[0];
      patientNodeId = `patient-${firstHis.patientId}`;
      const patientNode: ColdChainNode = {
        id: patientNodeId,
        name: `患者-${firstHis.patientName}`,
        type: NodeType.PATIENT,
        location: `${firstHis.wardNumber}-${firstHis.bedNumber}`,
        responsibleParty: `${firstHis.wardNumber}病房护理站`,
        metadata: {
          patientId: firstHis.patientId,
          bedNumber: firstHis.bedNumber,
          wardNumber: firstHis.wardNumber,
        },
      };
      this.graph.addNode(patientNode);
    }

    // 为每个 IoT 记录创建对应的节点和边
    let prevNodeId: string | null = null;
    const chainNodes: ColdChainNode[] = [];
    const chainEdges: TemperatureEdge[] = [];

    for (let i = 0; i < sortedIoT.length; i++) {
      const iot = sortedIoT[i];
      const nodeType = nodeTypes[Math.min(i, nodeTypes.length - 1)];
      const nodeId = iot.nodeId || `node-${bloodBagId}-${i}`;

      // 创建节点
      const node: ColdChainNode = {
        id: nodeId,
        name: iot.location || `${nodeType}节点-${i}`,
        type: nodeType,
        location: iot.location,
        responsibleParty: this.getResponsibleParty(nodeType, iot.location),
      };

      // 如果节点不存在则添加
      if (!this.graph.getNode(nodeId)) {
        this.graph.addNode(node);
        chainNodes.push(node);
      }

      // 创建边
      const edgeId = `edge-${bloodBagId}-${iot.sensorId}-${iot.timestamp}`;
      const status = this.getTemperatureStatus(iot.temperature);
      const edge: TemperatureEdge = {
        id: edgeId,
        sourceNodeId: prevNodeId || nodeId,
        targetNodeId: nodeId,
        bloodBagId: bloodBagId,
        temperature: iot.temperature,
        timestamp: new Date(iot.timestamp),
        duration: 0,
        status: status,
        sensorId: iot.sensorId,
      };

      // 如果有前一个节点，添加边
      if (prevNodeId) {
        edge.sourceNodeId = prevNodeId;
        if (!this.graph.getNode(prevNodeId)) {
          this.graph.addNode({
            id: prevNodeId,
            name: `节点-${prevNodeId}`,
            type: nodeTypes[Math.max(0, i - 1)],
          });
        }
        this.graph.addEdge(edge);
        chainEdges.push(edge);
      }

      prevNodeId = nodeId;
    }

    // 连接最后一个节点到患者
    if (prevNodeId && patientNodeId) {
      // 创建患者边
      const lastIoT = sortedIoT[sortedIoT.length - 1];
      const status = this.getTemperatureStatus(lastIoT.temperature);
      const patientEdge: TemperatureEdge = {
        id: `edge-${bloodBagId}-patient`,
        sourceNodeId: prevNodeId,
        targetNodeId: patientNodeId,
        bloodBagId: bloodBagId,
        temperature: lastIoT.temperature,
        timestamp: new Date(lastIoT.timestamp),
        duration: 0,
        status: status,
      };
      this.graph.addEdge(patientEdge);
      chainEdges.push(patientEdge);
    }

    // 存储血袋链信息
    this.bloodBagChains.set(bloodBagId, {
      bloodBagId,
      nodes: chainNodes,
      edges: chainEdges,
    });
  }

  /**
   * 获取节点类型对应的责任方
   */
  private getResponsibleParty(nodeType: NodeType, location?: string): string {
    switch (nodeType) {
      case NodeType.BLOOD_BANK:
        return '输血科';
      case NodeType.TRANSPORT:
        return '运输部门';
      case NodeType.WARD:
        return location ? `${location}病房护理站` : '病房护理站';
      case NodeType.PATIENT:
        return '病房护理站';
      default:
        return '未知';
    }
  }

  /**
   * 判断温度状态
   */
  private getTemperatureStatus(temperature: number): TemperatureStatus {
    if (temperature < 2) return TemperatureStatus.LOW;
    if (temperature > 8) return TemperatureStatus.HIGH;
    return TemperatureStatus.NORMAL;
  }
}

export default DataStore;
