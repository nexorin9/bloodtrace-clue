/**
 * 传导链遍历算法
 * 从末端（患者）倒推最早断裂节点
 */

import { ColdChainGraph } from './graph';
import { TemperatureStatus } from './types';

/**
 * 冷链传导链遍历器
 * 从后向前追溯：从患者端倒推到血库端
 */
export class ChainTracer {
  private graph: ColdChainGraph;

  constructor(graph: ColdChainGraph) {
    this.graph = graph;
  }

  /**
   * 从患者端倒推到血库端
   * 返回完整的传导路径（从血库到患者）
   */
  traceBackFromPatient(patientNodeId: string): {
    path: string[]; // 节点ID序列，从血库到患者
    breakNodeId: string | null;
    breakEdgeId: string | null;
  } {
    const patientNode = this.graph.getNode(patientNodeId);

    if (!patientNode) {
      return { path: [], breakNodeId: null, breakEdgeId: null };
    }

    // BFS 从患者往回找血库源头
    const visited = new Set<string>();
    const queue: Array<{ nodeId: string; path: string[] }> = [
      { nodeId: patientNodeId, path: [patientNodeId] },
    ];
    visited.add(patientNodeId);

    let longestPath: string[] = [patientNodeId];
    let breakNodeId: string | null = null;
    let breakEdgeId: string | null = null;

    while (queue.length > 0) {
      const { nodeId, path } = queue.shift()!;
      const allEdges = this.graph.getAllEdges();

      // 遍历所有以该节点为终点的反向边（即流入该节点的数据）
      for (const edge of allEdges) {
        if (edge.targetNodeId === nodeId && !visited.has(edge.sourceNodeId)) {
          visited.add(edge.sourceNodeId);
          const newPath = [edge.sourceNodeId, ...path];

          if (newPath.length > longestPath.length) {
            longestPath = newPath;
          }

          // 如果这条边有温度异常，记录为断裂点
          if (edge.status !== TemperatureStatus.NORMAL && !breakNodeId) {
            breakNodeId = edge.sourceNodeId;
            breakEdgeId = edge.id;
          }

          queue.push({ nodeId: edge.sourceNodeId, path: newPath });
        }
      }
    }

    // 反转路径：从血库到患者
    longestPath = longestPath.reverse();
    return { path: longestPath, breakNodeId, breakEdgeId };
  }

  /**
   * 获取所有血袋的传导链
   */
  traceAllBloodBags(): Map<
    string,
    {
      path: string[];
      breakNodeId: string | null;
      breakEdgeId: string | null;
    }
  > {
    const result = new Map<
      string,
      {
        path: string[];
        breakNodeId: string | null;
        breakEdgeId: string | null;
      }
    >();

    const allEdges = this.graph.getAllEdges();
    const bloodBagIds = new Set<string>();
    allEdges.forEach(e => bloodBagIds.add(e.bloodBagId));

    // 对每条血袋的路径构建
    for (const bloodBagId of bloodBagIds) {
      const bagEdges = allEdges.filter(e => e.bloodBagId === bloodBagId);
      if (bagEdges.length === 0) continue;

      // 构建该血袋的节点集合
      const nodeIds = new Set<string>();
      bagEdges.forEach(e => {
        nodeIds.add(e.sourceNodeId);
        nodeIds.add(e.targetNodeId);
      });

      // 拓扑排序找源头和末端
      const inDegree = new Map<string, number>();
      nodeIds.forEach(id => inDegree.set(id, 0));
      bagEdges.forEach(e => {
        inDegree.set(e.sourceNodeId, inDegree.get(e.sourceNodeId) ?? 0);
        inDegree.set(e.targetNodeId, (inDegree.get(e.targetNodeId) ?? 0) + 1);
      });

      // 源头：入度为0的节点
      let sourceId: string | null = null;
      for (const [id, degree] of inDegree) {
        if (degree === 0) {
          sourceId = id;
          break;
        }
      }

      // 末端：出度为0的节点（患者）
      let terminalId: string | null = null;
      for (const nodeId of nodeIds) {
        const outgoing = bagEdges.filter(e => e.sourceNodeId === nodeId);
        if (outgoing.length === 0) {
          terminalId = nodeId;
          break;
        }
      }

      if (sourceId && terminalId) {
        const traced = this.traceBackFromPatient(terminalId);
        result.set(bloodBagId, traced);
      }
    }

    return result;
  }

  /**
   * 找到第一个温度超限的节点（从患者往回追溯）
   */
  findFirstBreakpointFromPatient(patientNodeId: string): {
    nodeId: string;
    edgeId: string;
    temperature: number;
    timestamp: Date;
  } | null {
    const allEdges = this.graph.getAllEdges();
    const bagEdges = allEdges.filter(e => {
      return e.targetNodeId === patientNodeId;
    });

    // 按时间倒序，找最新一条异常边
    const abnormalEdges = bagEdges
      .filter(e => e.status !== TemperatureStatus.NORMAL)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

    if (abnormalEdges.length === 0) return null;

    const latestAbnormal = abnormalEdges[0];
    return {
      nodeId: latestAbnormal.sourceNodeId,
      edgeId: latestAbnormal.id,
      temperature: latestAbnormal.temperature,
      timestamp: latestAbnormal.timestamp,
    };
  }
}
