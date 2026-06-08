/**
 * 归因分析器
 * 根据冷链图找到第一个温度超限节点，生成归因结果
 * BloodTrace-Clue 核心归因引擎
 */

import { AttributionResult, TemperatureStatus, NodeType } from './types';
import { ColdChainGraph } from './graph';

/**
 * 归因分析器
 * 提供统一的归因分析入口，封装 findFirstBreakpoint 与 buildAttributionResult
 */
export class AttributionAnalyzer {
  private graph: ColdChainGraph;

  constructor(graph: ColdChainGraph) {
    this.graph = graph;
  }

  /**
   * 找到第一个温度超限节点并构建归因结果
   * @param bloodBagId 血袋编号
   * @returns 归因结果，找不到时返回 null
   */
  findFirstBreakpoint(bloodBagId: string): AttributionResult | null {
    const breakResult = this.graph.findFirstBreakpoint();
    if (!breakResult) return null;

    return this.graph.buildAttributionResult(bloodBagId, breakResult);
  }

  /**
   * 对指定血袋进行完整归因分析
   * 返回归因结果，包含断裂节点、断裂时间、影响范围等
   * @param bloodBagId 血袋编号
   * @param patientId 可选的患者ID，用于限定分析范围
   */
  analyze(bloodBagId: string, patientId?: string): AttributionResult | null {
    const allEdges = this.graph.getAllEdges();
    const relevantEdges = allEdges.filter(e => e.bloodBagId === bloodBagId);

    if (relevantEdges.length === 0) return null;

    // 按时间倒序，找最新一条异常边
    const abnormalEdges = relevantEdges
      .filter(e => e.status !== TemperatureStatus.NORMAL)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

    if (abnormalEdges.length === 0) return null;

    const latestAbnormal = abnormalEdges[0];
    const breakNode = this.graph.getNode(latestAbnormal.sourceNodeId);
    if (!breakNode) return null;

    // 计算影响范围（同一血袋经过的所有异常节点）
    const affectedNodesSet = new Set<string>();
    for (const e of abnormalEdges) {
      affectedNodesSet.add(e.sourceNodeId);
    }

    // 计算影响患者（以该血袋为终点的患者节点）
    const affectedPatientsSet = new Set<string>();
    const allNodes = this.graph.getAllNodes();
    for (const node of allNodes) {
      if (patientId && node.metadata?.['patientId'] !== patientId) continue;
      const outgoingEdges = this.graph.getOutgoingEdges(node.id);
      const hasRelevantEdge = outgoingEdges.some(
        e => e.bloodBagId === bloodBagId && e.status !== TemperatureStatus.NORMAL
      );
      if (hasRelevantEdge) {
        if (node.metadata?.['patientId']) {
          affectedPatientsSet.add(node.metadata['patientId'] as string);
        }
      }
    }

    return {
      bloodBagId,
      breakNodeId: breakNode.id,
      breakNodeName: breakNode.name,
      breakNodeType: breakNode.type,
      breakTime: latestAbnormal.timestamp,
      breakTemperature: latestAbnormal.temperature,
      duration: latestAbnormal.duration,
      affectedPatients: Array.from(affectedPatientsSet),
      responsibleParty: breakNode.responsibleParty,
    };
  }

  /**
   * 批量归因分析：对所有血袋进行归因
   * @returns 归因结果列表
   */
  analyzeAll(): AttributionResult[] {
    const allEdges = this.graph.getAllEdges();
    const bloodBagIds = new Set<string>();
    allEdges.forEach(e => bloodBagIds.add(e.bloodBagId));

    const results: AttributionResult[] = [];
    for (const bloodBagId of bloodBagIds) {
      const result = this.analyze(bloodBagId);
      if (result) {
        results.push(result);
      }
    }
    return results;
  }

  /**
   * 获取归因摘要文本（用于日志/报告）
   * @param result 归因结果
   */
  static formatAttributionSummary(result: AttributionResult): string {
    const breakTypeLabel: Record<NodeType, string> = {
      [NodeType.BLOOD_BANK]: '血库',
      [NodeType.TRANSPORT]: '运输',
      [NodeType.WARD]: '病房',
      [NodeType.PATIENT]: '患者',
    };

    const nodeTypeStr = breakTypeLabel[result.breakNodeType] ?? result.breakNodeType;
    const timeStr = result.breakTime.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
    const patientStr =
      result.affectedPatients.length > 0 ? `，影响患者：${result.affectedPatients.join(', ')}` : '';

    return (
      `【冷链断裂归因】血袋 ${result.bloodBagId} ` +
      `在「${result.breakNodeName}」(${nodeTypeStr})发生温度异常。` +
      `断裂时间：${timeStr}，温度：${result.breakTemperature}℃，` +
      `持续：${result.duration}分钟${patientStr}。` +
      (result.responsibleParty ? `责任方：${result.responsibleParty}。` : '')
    );
  }
}
