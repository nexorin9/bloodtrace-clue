/**
 * 线索链生成器
 * 将冷链断裂路径拆分为 N 个线索卡片
 * BloodTrace-Clue 核心组件
 */

import {
  ClueCard,
  NodeType,
  TemperatureStatus,
  ColdChainNode,
  TemperatureEdge,
} from './types';
import { ColdChainGraph } from './graph';

/**
 * 节点类型中文标签
 */
const NODE_TYPE_LABELS: Record<NodeType, string> = {
  [NodeType.BLOOD_BANK]: '血库',
  [NodeType.TRANSPORT]: '运输',
  [NodeType.WARD]: '病房',
  [NodeType.PATIENT]: '患者',
};

/**
 * 温度状态中文标签
 */
const TEMPERATURE_STATUS_LABELS: Record<TemperatureStatus, string> = {
  [TemperatureStatus.NORMAL]: '正常',
  [TemperatureStatus.HIGH]: '超温',
  [TemperatureStatus.LOW]: '低温',
  [TemperatureStatus.UNKNOWN]: '未知',
};

/**
 * 线索链生成器
 * 将冷链传导链拆分为可分步排查的线索卡片
 */
export class ClueGenerator {
  private graph: ColdChainGraph;

  constructor(graph: ColdChainGraph) {
    this.graph = graph;
  }

  /**
   * 生成线索链卡片
   * @param bloodBagId 血袋编号
   * @returns 线索卡片数组，按从血库到患者的顺序排列
   */
  generateClueChain(bloodBagId: string): ClueCard[] {
    const clues: ClueCard[] = [];
    const allEdges = this.graph.getAllEdges().filter(e => e.bloodBagId === bloodBagId);

    if (allEdges.length === 0) {
      return clues;
    }

    // 构建路径：从源头到末端（按拓扑顺序）
    const pathNodes = this.buildPathSequence(bloodBagId);
    let cardNumber = 1;

    for (let i = 0; i < pathNodes.length; i++) {
      const node = pathNodes[i];
      const outgoingEdges = allEdges.filter(e => e.sourceNodeId === node.id);

      // 取该节点对应的温度记录（如果有）
      const edge = outgoingEdges[0];
      const temperature = edge?.temperature ?? 0;
      const status = edge?.status ?? TemperatureStatus.UNKNOWN;
      const timestamp = edge?.timestamp ?? new Date();
      const duration = edge?.duration ?? 0;

      const clue: ClueCard = {
        cardNumber: cardNumber++,
        nodeId: node.id,
        nodeName: node.name,
        nodeType: node.type,
        temperature,
        status,
        timestamp,
        duration,
        responsibleParty: node.responsibleParty,
        suggestion: this.generateSuggestion(node, status, temperature),
        verified: false,
      };

      clues.push(clue);
    }

    return clues;
  }

  /**
   * 根据断裂信息生成线索链
   * @param breakNodeId 断裂节点ID
   * @param breakEdge 断裂边
   * @param bloodBagId 血袋编号
   */
  generateClueChainFromBreak(
    breakNodeId: string,
    breakEdge: TemperatureEdge,
    bloodBagId: string
  ): ClueCard[] {
    const clues: ClueCard[] = [];
    const allEdges = this.graph.getAllEdges().filter(e => e.bloodBagId === bloodBagId);

    // 构建从断裂节点到末端的路径
    const breakNode = this.graph.getNode(breakNodeId);
    if (!breakNode) {
      return clues;
    }

    const pathNodes = this.buildPathSequenceFromBreak(breakNodeId, bloodBagId);
    let cardNumber = 1;

    for (const node of pathNodes) {
      const outgoingEdges = allEdges.filter(e => e.sourceNodeId === node.id);
      const edge = outgoingEdges[0];
      const temperature = edge?.temperature ?? 0;
      const status = edge?.status ?? TemperatureStatus.UNKNOWN;
      const timestamp = edge?.timestamp ?? new Date();
      const duration = edge?.duration ?? 0;

      const isBreakNode = node.id === breakNodeId;
      const clue: ClueCard = {
        cardNumber: cardNumber++,
        nodeId: node.id,
        nodeName: node.name,
        nodeType: node.type,
        temperature,
        status: isBreakNode ? breakEdge.status : status,
        timestamp: isBreakNode ? breakEdge.timestamp : timestamp,
        duration: isBreakNode ? breakEdge.duration : duration,
        responsibleParty: node.responsibleParty,
        suggestion: isBreakNode
          ? this.generateBreakSuggestion(node, breakEdge.status, breakEdge.temperature)
          : this.generateSuggestion(node, status, temperature),
        verified: false,
      };

      clues.push(clue);
    }

    return clues;
  }

  /**
   * 生成排查建议
   */
  private generateSuggestion(
    node: ColdChainNode,
    status: TemperatureStatus,
    temperature: number
  ): string {
    const nodeTypeLabel = NODE_TYPE_LABELS[node.type];
    const statusLabel = TEMPERATURE_STATUS_LABELS[status];

    if (status === TemperatureStatus.NORMAL) {
      return `核实「${node.name}」(${nodeTypeLabel})的温度记录是否与实际相符，确认时间窗口无异常。`;
    }

    if (status === TemperatureStatus.UNKNOWN) {
      return `检查「${node.name}」(${nodeTypeLabel})的传感器是否正常工作，补充缺失的温度记录。`;
    }

    return `重点检查「${node.name}」(${nodeTypeLabel})的温度监控设备，${statusLabel}至${temperature}°C，需核实责任方${node.responsibleParty ? `（${node.responsibleParty}）` : ''}是否知悉。`;
  }

  /**
   * 生成断裂节点的特殊排查建议
   */
  private generateBreakSuggestion(
    node: ColdChainNode,
    status: TemperatureStatus,
    temperature: number
  ): string {
    const nodeTypeLabel = NODE_TYPE_LABELS[node.type];
    const statusLabel = TEMPERATURE_STATUS_LABELS[status];

    return `[断裂点] 「${node.name}」(${nodeTypeLabel})发生${statusLabel}（${temperature}°C），${node.responsibleParty ? `责任方：${node.responsibleParty}。` : ''}建议立即核查该环节的温度监控记录和操作日志。`;
  }

  /**
   * 构建路径序列（从源头到末端）
   */
  private buildPathSequence(bloodBagId: string): ColdChainNode[] {
    const allEdges = this.graph.getAllEdges().filter(e => e.bloodBagId === bloodBagId);
    if (allEdges.length === 0) return [];

    // 构建入度和出度
    const nodeIds = new Set<string>();
    allEdges.forEach(e => {
      nodeIds.add(e.sourceNodeId);
      nodeIds.add(e.targetNodeId);
    });

    const inDegree = new Map<string, number>();
    const outDegree = new Map<string, number>();
    nodeIds.forEach(id => {
      inDegree.set(id, 0);
      outDegree.set(id, 0);
    });

    allEdges.forEach(e => {
      inDegree.set(e.targetNodeId, (inDegree.get(e.targetNodeId) ?? 0) + 1);
      outDegree.set(e.sourceNodeId, (outDegree.get(e.sourceNodeId) ?? 0) + 1);
    });

    // 源头：入度为0的节点
    let sourceId: string | null = null;
    for (const [id, degree] of inDegree) {
      if (degree === 0) {
        sourceId = id;
        break;
      }
    }

    if (!sourceId) return [];

    // 沿拓扑顺序构建路径
    const path: ColdChainNode[] = [];
    const visited = new Set<string>();
    let currentId: string | null = sourceId;

    while (currentId && !visited.has(currentId)) {
      const node = this.graph.getNode(currentId);
      if (!node) break;
      path.push(node);
      visited.add(currentId);

      // 找下一个节点
      const nextEdges = allEdges.filter(e => e.sourceNodeId === currentId);
      if (nextEdges.length === 0) break;
      currentId = nextEdges[0].targetNodeId;
    }

    return path;
  }

  /**
   * 从断裂节点构建路径序列（从断裂节点到末端）
   */
  private buildPathSequenceFromBreak(breakNodeId: string, bloodBagId: string): ColdChainNode[] {
    const allEdges = this.graph.getAllEdges().filter(e => e.bloodBagId === bloodBagId);
    const breakNode = this.graph.getNode(breakNodeId);
    if (!breakNode) return [];

    const path: ColdChainNode[] = [breakNode];
    const visited = new Set<string>([breakNodeId]);

    // 从断裂节点往后找
    let currentId: string | null = breakNodeId;
    while (currentId) {
      const nextEdges = allEdges.filter(
        e => e.sourceNodeId === currentId && !visited.has(e.targetNodeId)
      );
      if (nextEdges.length === 0) break;
      const nextEdge = nextEdges[0];
      const nextNode = this.graph.getNode(nextEdge.targetNodeId);
      if (!nextNode) break;
      path.push(nextNode);
      visited.add(nextEdge.targetNodeId);
      currentId = nextEdge.targetNodeId;
    }

    return path;
  }

  /**
   * 标记线索卡已核实
   */
  markVerified(
    clues: ClueCard[],
    cardNumber: number,
    result: 'normal' | 'abnormal' | 'unknown'
  ): ClueCard[] {
    return clues.map(clue =>
      clue.cardNumber === cardNumber ? { ...clue, verified: true, verifiedResult: result } : clue
    );
  }

  /**
   * 生成线索链摘要文本
   */
  static formatClueChainSummary(clues: ClueCard[]): string {
    if (clues.length === 0) {
      return '【线索链】无有效线索数据';
    }

    const breakClue = clues.find(c => c.status !== TemperatureStatus.NORMAL);
    const total = clues.length;
    const abnormal = clues.filter(c => c.status !== TemperatureStatus.NORMAL).length;

    let summary = `【线索链】共 ${total} 张线索卡`;
    if (breakClue) {
      summary += `，断裂点位于「${breakClue.nodeName}」`;
    }
    if (abnormal > 0) {
      summary += `，异常节点 ${abnormal} 个`;
    }

    return summary;
  }
}
