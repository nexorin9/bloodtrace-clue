/**
 * attribution 子命令
 * 生成冷链断裂归因单
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  ColdChainGraph,
  AttributionAnalyzer,
  ClueGenerator,
  NodeType,
  TemperatureStatus,
  AttributionResult,
} from '../../engine';
import { IoTTemperatureRecord, HISTransfusionRecord } from '../../data';

/**
 * attribution 命令配置
 */
export interface AttributionCommandOptions {
  input: string; // IoT 数据文件路径
  his: string; // HIS 数据文件路径
  output?: string; // 输出文件路径（可选）
  bloodBagId?: string; // 指定血袋编号（可选）
}

/**
 * 加载并解析 JSON 文件
 */
function loadJsonFile<T>(filePath: string): T {
  const absolutePath = path.resolve(filePath);
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`文件不存在: ${absolutePath}`);
  }
  const content = fs.readFileSync(absolutePath, 'utf-8');
  try {
    return JSON.parse(content) as T;
  } catch (err) {
    const error = new Error(`JSON 解析失败: ${absolutePath}`);
    error.cause = err;
    throw error;
  }
}

/**
 * 构建冷链图
 */
function buildColdChainGraph(
  iotRecords: IoTTemperatureRecord[],
  hisRecords: HISTransfusionRecord[]
): ColdChainGraph {
  const graph = new ColdChainGraph();

  // 按血袋编号分组处理 IoT 记录
  const iotByBloodBag = new Map<string, IoTTemperatureRecord[]>();
  for (const record of iotRecords) {
    const existing = iotByBloodBag.get(record.bloodBagId) || [];
    existing.push(record);
    iotByBloodBag.set(record.bloodBagId, existing);
  }

  // 按血袋编号分组处理 HIS 记录
  const hisByBloodBag = new Map<string, HISTransfusionRecord[]>();
  for (const record of hisRecords) {
    const existing = hisByBloodBag.get(record.bloodBagId) || [];
    existing.push(record);
    hisByBloodBag.set(record.bloodBagId, existing);
  }

  // 处理每个血袋
  for (const [bloodBagId, records] of iotByBloodBag) {
    // 按时间排序 IoT 记录
    const sortedRecords = [...records].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    // 构建节点和边链
    const nodeIds: string[] = [];

    for (const iot of sortedRecords) {
      const nodeId = iot.nodeId || `node-${iot.bloodBagId}-${iot.sensorId}`;

      // 添加 IoT 节点（如果不存在）
      if (!graph.getNode(nodeId)) {
        const nodeType = inferNodeType(nodeId, iot.location);
        graph.addNode({
          id: nodeId,
          name: iot.location,
          type: nodeType,
          location: iot.location,
          responsibleParty: getResponsibleParty(nodeType, iot.location),
        });
      }
      nodeIds.push(nodeId);

      // 添加边（前一个节点 -> 当前节点）
      if (nodeIds.length > 1) {
        const prevNodeId = nodeIds[nodeIds.length - 2];
        const edgeId = `edge-${bloodBagId}-${prevNodeId}-${nodeId}`;
        try {
          graph.addEdge({
            id: edgeId,
            sourceNodeId: prevNodeId,
            targetNodeId: nodeId,
            bloodBagId: bloodBagId,
            temperature: iot.temperature,
            timestamp: new Date(iot.timestamp),
            duration: 0,
            status: inferTemperatureStatus(iot.temperature),
            sensorId: iot.sensorId,
          });
        } catch {
          // 忽略重复边错误
        }
      }
    }

    // 连接最后一个节点到患者节点
    if (nodeIds.length > 0) {
      const lastNodeId = nodeIds[nodeIds.length - 1];
      const hisRecords = hisByBloodBag.get(bloodBagId) || [];

      for (const his of hisRecords) {
        const patientNodeId = `patient-${his.patientId}`;

        // 添加患者节点（如果不存在）
        if (!graph.getNode(patientNodeId)) {
          graph.addNode({
            id: patientNodeId,
            name: `${his.patientName} (${his.bedNumber})`,
            type: NodeType.PATIENT,
            location: `${his.wardNumber}病房 ${his.bedNumber}`,
            responsibleParty: `${his.wardNumber}病房护理站`,
            metadata: { patientId: his.patientId },
          });
        }

        // 添加边（最后一个节点 -> 患者）
        const edgeId = `edge-${bloodBagId}-${lastNodeId}-${patientNodeId}`;
        try {
          graph.addEdge({
            id: edgeId,
            sourceNodeId: lastNodeId,
            targetNodeId: patientNodeId,
            bloodBagId: bloodBagId,
            temperature: sortedRecords[sortedRecords.length - 1].temperature,
            timestamp: new Date(sortedRecords[sortedRecords.length - 1].timestamp),
            duration: 0,
            status: inferTemperatureStatus(sortedRecords[sortedRecords.length - 1].temperature),
            sensorId: sortedRecords[sortedRecords.length - 1].sensorId,
          });
        } catch {
          // 忽略重复边错误
        }
      }
    }
  }

  return graph;
}

/**
 * 根据节点 ID 和位置推断节点类型
 */
function inferNodeType(nodeId: string, location: string): NodeType {
  const lower = (nodeId + location).toLowerCase();
  if (lower.includes('blood') || lower.includes('bank') || lower.includes('血库')) {
    return NodeType.BLOOD_BANK;
  }
  if (lower.includes('transport') || lower.includes('trans') || lower.includes('运输')) {
    return NodeType.TRANSPORT;
  }
  if (lower.includes('ward') || lower.includes('病房')) {
    return NodeType.WARD;
  }
  if (lower.includes('patient')) {
    return NodeType.PATIENT;
  }
  return NodeType.WARD;
}

/**
 * 获取节点责任方
 */
function getResponsibleParty(nodeType: NodeType, location: string): string {
  switch (nodeType) {
    case NodeType.BLOOD_BANK:
      return '中心血库';
    case NodeType.TRANSPORT:
      return '运输团队';
    case NodeType.WARD: {
      const match = location.match(/(\d+)病房/);
      if (match) {
        return `${match[1]}病房护理站`;
      }
      return '病房护理站';
    }
    case NodeType.PATIENT:
      return '患者';
    default:
      return '未知';
  }
}

/**
 * 根据温度判断状态
 */
function inferTemperatureStatus(temperature: number): TemperatureStatus {
  if (temperature < 2) return TemperatureStatus.LOW;
  if (temperature > 8) return TemperatureStatus.HIGH;
  return TemperatureStatus.NORMAL;
}

/**
 * 节点类型中文标签
 */
const NODE_TYPE_LABELS: Record<string, string> = {
  [NodeType.BLOOD_BANK]: '血库',
  [NodeType.TRANSPORT]: '运输',
  [NodeType.WARD]: '病房',
  [NodeType.PATIENT]: '患者',
};

/**
 * 格式化归因结果
 */
function formatAttributionResult(result: AttributionResult): string {
  const nodeTypeStr = NODE_TYPE_LABELS[result.breakNodeType] || result.breakNodeType;
  const patientsList =
    result.affectedPatients && result.affectedPatients.length > 0
      ? result.affectedPatients.map((p: string) => `    - 患者: ${p}`).join('\n')
      : '    - 无受影响患者记录';

  return `
╔══════════════════════════════════════════════════════════════╗
║                    【冷链断裂归因单】                         ║
╠══════════════════════════════════════════════════════════════╣
║  血袋编号: ${result.bloodBagId}
╠══════════════════════════════════════════════════════════════╣
║  断裂节点: ${result.breakNodeName}
║  节点类型: ${nodeTypeStr}
║  断裂时间: ${new Date(result.breakTime).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}
║  断裂温度: ${result.breakTemperature}°C
║  持续时长: ${result.duration} 分钟
║  责任方:   ${result.responsibleParty || '未知'}
╠══════════════════════════════════════════════════════════════╣
║  影响范围:
${patientsList}
╚══════════════════════════════════════════════════════════════╝`;
}

/**
 * 执行 attribution 命令
 */
export async function executeAttribution(options: AttributionCommandOptions): Promise<void> {
  console.log('【归因分析】');
  console.log('='.repeat(56));

  // 加载数据
  console.log(`\n加载 IoT 数据: ${options.input}`);
  const iotRecords = loadJsonFile<IoTTemperatureRecord[]>(options.input);
  console.log(`  - 共 ${iotRecords.length} 条温度记录`);

  console.log(`\n加载 HIS 数据: ${options.his}`);
  const hisRecords = loadJsonFile<HISTransfusionRecord[]>(options.his);
  console.log(`  - 共 ${hisRecords.length} 条输注记录`);

  // 构建冷链图
  console.log('\n构建冷链传导图...');
  const graph = buildColdChainGraph(iotRecords, hisRecords);

  // 获取所有血袋
  const edges = graph.getAllEdges();
  const bloodBagIds = [...new Set(edges.map(e => e.bloodBagId))];
  console.log(`  - 涉及血袋: ${bloodBagIds.join(', ')}`);

  // 归因分析
  const analyzer = new AttributionAnalyzer(graph);

  if (options.bloodBagId) {
    // 指定血袋
    console.log(`\n【血袋 ${options.bloodBagId} 归因分析】`);
    console.log('-'.repeat(56));

    const result = analyzer.analyze(options.bloodBagId);
    if (result) {
      console.log(formatAttributionResult(result));

      // 生成线索链
      const clueGen = new ClueGenerator(graph);
      const clues = clueGen.generateClueChain(options.bloodBagId);
      const abnormalClues = clues.filter(c => c.status !== TemperatureStatus.NORMAL);

      if (abnormalClues.length > 0) {
        console.log('\n相关异常节点:');
        abnormalClues.forEach(c => {
          console.log(`  - ${c.nodeName}: ${c.temperature}°C (${c.status})`);
        });
      }
    } else {
      console.log('未发现冷链断裂');
    }
  } else {
    // 全部血袋
    console.log('\n【所有血袋归因分析】');
    console.log('-'.repeat(56));

    let hasBreak = false;
    for (const bloodBagId of bloodBagIds) {
      const result = analyzer.analyze(bloodBagId);
      if (result) {
        hasBreak = true;
        console.log(`\n▶ 血袋: ${bloodBagId}`);
        console.log(formatAttributionResult(result));
      }
    }

    if (!hasBreak) {
      console.log('\n✓ 未发现冷链断裂');
    }
  }

  // 输出到文件
  if (options.output) {
    const outputContent = generateMarkdownAttribution(graph, bloodBagIds, options.bloodBagId);
    fs.writeFileSync(path.resolve(options.output), outputContent, 'utf-8');
    console.log(`\n✓ 归因单已保存至: ${options.output}`);
  }
}

/**
 * 生成 Markdown 格式归因单
 */
function generateMarkdownAttribution(
  graph: ColdChainGraph,
  bloodBagIds: string[],
  targetBloodBagId?: string
): string {
  const analyzer = new AttributionAnalyzer(graph);
  const lines: string[] = [
    '# 输血冷链断裂归因单',
    '',
    `生成时间: ${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`,
    '',
  ];

  const bagsToProcess = targetBloodBagId ? [targetBloodBagId] : bloodBagIds;

  for (const bloodBagId of bagsToProcess) {
    const result = analyzer.analyze(bloodBagId);
    if (!result) continue;

    lines.push(`## 血袋: ${bloodBagId}`);
    lines.push('');
    lines.push('| 项目 | 内容 |');
    lines.push('|------|------|');
    lines.push(`| 断裂节点 | ${result.breakNodeName} |`);
    lines.push(`| 节点类型 | ${NODE_TYPE_LABELS[result.breakNodeType] || result.breakNodeType} |`);
    lines.push(
      `| 断裂时间 | ${new Date(result.breakTime).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })} |`
    );
    lines.push(`| 断裂温度 | ${result.breakTemperature}°C |`);
    lines.push(`| 持续时长 | ${result.duration} 分钟 |`);
    lines.push(`| 责任方 | ${result.responsibleParty || '未知'} |`);
    lines.push(`| 影响患者 | ${result.affectedPatients.join(', ') || '无'} |`);
    lines.push('');
  }

  return lines.join('\n');
}

export default executeAttribution;
