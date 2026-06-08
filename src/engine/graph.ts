/**
 * 冷链图数据结构与算法
 * BloodTrace-Clue 核心图计算引擎
 */

import {
  ColdChainNode,
  TemperatureEdge,
  TemperatureStatus,
  TEMPERATURE_THRESHOLDS,
  ChainPath,
  NodeStatusSummary,
  AttributionResult,
} from './types';

export class ColdChainGraph {
  private nodes: Map<string, ColdChainNode> = new Map();
  private edges: Map<string, TemperatureEdge> = new Map();
  private adjacencyList: Map<string, Array<{ edgeId: string; nodeId: string }>> = new Map();

  /**
   * 添加节点
   */
  addNode(node: ColdChainNode): void {
    if (this.nodes.has(node.id)) {
      throw new Error(`Node with id ${node.id} already exists`);
    }
    this.nodes.set(node.id, node);
    if (!this.adjacencyList.has(node.id)) {
      this.adjacencyList.set(node.id, []);
    }
  }

  /**
   * 批量添加节点
   */
  addNodes(nodes: ColdChainNode[]): void {
    nodes.forEach(node => this.addNode(node));
  }

  /**
   * 添加边
   */
  addEdge(edge: TemperatureEdge): void {
    if (!this.nodes.has(edge.sourceNodeId)) {
      throw new Error(`Source node ${edge.sourceNodeId} does not exist`);
    }
    if (!this.nodes.has(edge.targetNodeId)) {
      throw new Error(`Target node ${edge.targetNodeId} does not exist`);
    }
    if (this.edges.has(edge.id)) {
      throw new Error(`Edge with id ${edge.id} already exists`);
    }
    this.edges.set(edge.id, edge);
    this.adjacencyList.get(edge.sourceNodeId)!.push({ edgeId: edge.id, nodeId: edge.targetNodeId });
  }

  /**
   * 批量添加边
   */
  addEdges(edges: TemperatureEdge[]): void {
    edges.forEach(edge => this.addEdge(edge));
  }

  /**
   * 获取节点
   */
  getNode(id: string): ColdChainNode | undefined {
    return this.nodes.get(id);
  }

  /**
   * 获取所有节点
   */
  getAllNodes(): ColdChainNode[] {
    return Array.from(this.nodes.values());
  }

  /**
   * 获取所有边
   */
  getAllEdges(): TemperatureEdge[] {
    return Array.from(this.edges.values());
  }

  /**
   * 获取节点的出边
   */
  getOutgoingEdges(nodeId: string): TemperatureEdge[] {
    const adj = this.adjacencyList.get(nodeId);
    if (!adj) return [];
    return adj.map(a => this.edges.get(a.edgeId)!).filter(Boolean);
  }

  /**
   * 获取节点的状态汇总
   */
  getNodeStatusSummary(nodeId: string): NodeStatusSummary | null {
    const node = this.nodes.get(nodeId);
    if (!node) return null;

    const temperatureEdges = this.getOutgoingEdges(nodeId);
    const normalCount = temperatureEdges.filter(e => e.status === TemperatureStatus.NORMAL).length;
    const abnormalCount = temperatureEdges.filter(
      e => e.status !== TemperatureStatus.NORMAL
    ).length;

    // 按时间戳排序，取最新
    const sorted = [...temperatureEdges].sort(
      (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
    );
    const latest = sorted[0];

    return {
      nodeId,
      nodeName: node.name,
      nodeType: node.type,
      temperatureRecords: temperatureEdges,
      normalCount,
      abnormalCount,
      latestStatus: latest?.status ?? TemperatureStatus.UNKNOWN,
      latestTemperature: latest?.temperature,
      latestTimestamp: latest?.timestamp,
      responsibleParty: node.responsibleParty,
    };
  }

  /**
   * 获取从源节点到目标节点的路径
   */
  getPath(sourceNodeId: string, targetNodeId: string): ChainPath | null {
    const visited = new Set<string>();
    const nodeStack: ColdChainNode[] = [];
    const edgeStack: TemperatureEdge[] = [];

    const sourceNode = this.nodes.get(sourceNodeId);
    const targetNode = this.nodes.get(targetNodeId);
    if (!sourceNode || !targetNode) return null;

    const dfs = (currentNodeId: string): boolean => {
      if (currentNodeId === targetNodeId) {
        nodeStack.push(this.nodes.get(currentNodeId)!);
        return true;
      }

      visited.add(currentNodeId);
      nodeStack.push(this.nodes.get(currentNodeId)!);

      const adj = this.adjacencyList.get(currentNodeId) ?? [];
      for (const { edgeId, nodeId: nextNodeId } of adj) {
        if (visited.has(nextNodeId)) continue;
        const edge = this.edges.get(edgeId)!;
        edgeStack.push(edge);
        if (dfs(nextNodeId)) {
          return true;
        }
        edgeStack.pop();
      }

      nodeStack.pop();
      return false;
    };

    const found = dfs(sourceNodeId);
    if (!found) return null;

    // 判断是否有断裂（任意一条边状态非NORMAL即为断裂）
    let hasBreak = false;
    let breakIndex = -1;
    for (let i = 0; i < edgeStack.length; i++) {
      if (edgeStack[i].status !== TemperatureStatus.NORMAL) {
        hasBreak = true;
        breakIndex = i;
        break;
      }
    }

    return {
      nodes: nodeStack,
      edges: edgeStack,
      hasBreak,
      breakIndex: breakIndex >= 0 ? breakIndex : undefined,
    };
  }

  /**
   * 找到所有路径中的断裂点
   */
  findBreakpoints(): Array<{ node: ColdChainNode; edge: TemperatureEdge }> {
    const breakpoints: Array<{ node: ColdChainNode; edge: TemperatureEdge }> = [];

    for (const edge of this.edges.values()) {
      if (edge.status !== TemperatureStatus.NORMAL) {
        const node = this.nodes.get(edge.sourceNodeId);
        if (node) {
          breakpoints.push({ node, edge });
        }
      }
    }

    return breakpoints;
  }

  /**
   * 获取断点节点（第一个温度超限的节点）
   * 从后往前遍历：患者 -> 病房 -> 运输 -> 血库
   */
  findFirstBreakpoint(): { node: ColdChainNode; edge: TemperatureEdge } | null {
    // 按时间从晚到早排序所有异常边
    const abnormalEdges = Array.from(this.edges.values())
      .filter(e => e.status !== TemperatureStatus.NORMAL)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

    if (abnormalEdges.length === 0) return null;

    // 取最新的那条异常边
    const latestAbnormal = abnormalEdges[0];
    const node = this.nodes.get(latestAbnormal.sourceNodeId);
    if (!node) return null;

    return { node, edge: latestAbnormal };
  }

  /**
   * 构建归因结果
   */
  buildAttributionResult(
    bloodBagId: string,
    breakResult: { node: ColdChainNode; edge: TemperatureEdge }
  ): AttributionResult {
    // 找到所有以该血袋编号相关的异常边，计算影响患者
    const affectedEdges = Array.from(this.edges.values()).filter(
      e => e.bloodBagId === bloodBagId && e.status !== TemperatureStatus.NORMAL
    );
    const affectedPatientsSet = new Set<string>();
    for (const e of affectedEdges) {
      const targetNode = this.nodes.get(e.targetNodeId);
      if (targetNode?.metadata?.['patientId']) {
        affectedPatientsSet.add(targetNode.metadata['patientId'] as string);
      }
    }

    return {
      bloodBagId,
      breakNodeId: breakResult.node.id,
      breakNodeName: breakResult.node.name,
      breakNodeType: breakResult.node.type,
      breakTime: breakResult.edge.timestamp,
      breakTemperature: breakResult.edge.temperature,
      duration: breakResult.edge.duration,
      affectedPatients: Array.from(affectedPatientsSet),
      responsibleParty: breakResult.node.responsibleParty,
    };
  }

  /**
   * 判断温度是否超限
   */
  static getTemperatureStatus(temperature: number): TemperatureStatus {
    if (
      temperature >= TEMPERATURE_THRESHOLDS.MIN_NORMAL &&
      temperature <= TEMPERATURE_THRESHOLDS.MAX_NORMAL
    ) {
      return TemperatureStatus.NORMAL;
    }
    if (temperature > TEMPERATURE_THRESHOLDS.MAX_NORMAL) {
      return TemperatureStatus.HIGH;
    }
    if (temperature < TEMPERATURE_THRESHOLDS.MIN_NORMAL) {
      return TemperatureStatus.LOW;
    }
    return TemperatureStatus.UNKNOWN;
  }
}
