/**
 * trace 子命令
 * 根据 IoT 温度数据和 HIS 输注记录生成线索链
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  ColdChainGraph,
  ClueGenerator,
  NodeType,
  TemperatureStatus,
  ClueCard,
} from '../../engine';
import { IoTTemperatureRecord, HISTransfusionRecord } from '../../data';

/**
 * trace 命令配置
 */
export interface TraceCommandOptions {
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
  if (lower.includes('patient') || lower.includes('patient')) {
    return NodeType.PATIENT;
  }
  return NodeType.WARD; // 默认病房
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
      // 尝试从位置提取病房号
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
 * 格式化线索卡为文本
 */
function formatClueCard(card: ClueCard): string {
  const statusLabels: Record<string, string> = {
    [TemperatureStatus.NORMAL]: '✓ 正常',
    [TemperatureStatus.HIGH]: '⚠ 超温',
    [TemperatureStatus.LOW]: '⚠ 低温',
    [TemperatureStatus.UNKNOWN]: '? 未知',
  };
  const statusLabel = statusLabels[card.status] || card.status;

  const nodeTypeLabels: Record<string, string> = {
    [NodeType.BLOOD_BANK]: '血库',
    [NodeType.TRANSPORT]: '运输',
    [NodeType.WARD]: '病房',
    [NodeType.PATIENT]: '患者',
  };
  const nodeTypeLabel = nodeTypeLabels[card.nodeType] || card.nodeType;

  return `
┌─ 线索卡 #${card.cardNumber} ─────────────────────────────
│ 节点: ${card.nodeName} (${nodeTypeLabel})
│ 状态: ${statusLabel}
│ 温度: ${card.temperature}°C
│ 时间: ${new Date(card.timestamp).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}
│ 责任方: ${card.responsibleParty || '未知'}
│ 建议: ${card.suggestion}
└──────────────────────────────────────────────────`;
}

/**
 * 执行 trace 命令
 */
export async function executeTrace(options: TraceCommandOptions): Promise<void> {
  console.log('【线索链生成】');
  console.log('='.repeat(50));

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
  const nodes = graph.getAllNodes();
  const edges = graph.getAllEdges();
  console.log(`  - 节点数: ${nodes.length}`);
  console.log(`  - 边数: ${edges.length}`);

  // 生成线索链
  const bloodBagIds = [...new Set(edges.map(e => e.bloodBagId))];
  console.log(`  - 涉及血袋: ${bloodBagIds.join(', ')}`);

  if (options.bloodBagId) {
    // 指定血袋
    const clueGen = new ClueGenerator(graph);
    const clues = clueGen.generateClueChain(options.bloodBagId);

    console.log(`\n【血袋 ${options.bloodBagId} 的线索链】`);
    console.log('-'.repeat(50));

    if (clues.length === 0) {
      console.log('未找到该血袋的线索数据');
    } else {
      clues.forEach(clue => {
        console.log(formatClueCard(clue));
      });

      // 检查异常
      const abnormalClues = clues.filter(c => c.status !== TemperatureStatus.NORMAL);
      if (abnormalClues.length > 0) {
        console.log('\n⚠️  异常节点:');
        abnormalClues.forEach(c => {
          console.log(`  - ${c.nodeName}: ${c.temperature}°C (${c.status})`);
        });
      } else {
        console.log('\n✓ 未发现温度异常');
      }
    }
  } else {
    // 全部血袋
    console.log('\n【所有血袋线索链】');
    console.log('-'.repeat(50));

    for (const bloodBagId of bloodBagIds) {
      const clueGen = new ClueGenerator(graph);
      const clues = clueGen.generateClueChain(bloodBagId);

      console.log(`\n▶ 血袋: ${bloodBagId}`);
      if (clues.length === 0) {
        console.log('  无线索数据');
      } else {
        clues.forEach(clue => {
          console.log(formatClueCard(clue));
        });
      }
    }
  }

  // 输出到文件
  if (options.output) {
    const outputContent = generateMarkdownReport(graph, bloodBagIds, options.bloodBagId);
    fs.writeFileSync(path.resolve(options.output), outputContent, 'utf-8');
    console.log(`\n✓ 报告已保存至: ${options.output}`);
  }
}

/**
 * 生成 Markdown 格式报告
 */
function generateMarkdownReport(
  graph: ColdChainGraph,
  bloodBagIds: string[],
  targetBloodBagId?: string
): string {
  const clueGen = new ClueGenerator(graph);
  const lines: string[] = [
    '# 输血冷链线索链报告',
    '',
    `生成时间: ${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`,
    '',
  ];

  const bagsToProcess = targetBloodBagId ? [targetBloodBagId] : bloodBagIds;

  for (const bloodBagId of bagsToProcess) {
    const clues = clueGen.generateClueChain(bloodBagId);
    lines.push(`## 血袋: ${bloodBagId}`);
    lines.push('');

    if (clues.length === 0) {
      lines.push('*无线索数据*');
      lines.push('');
      continue;
    }

    clues.forEach(clue => {
      const statusEmoji =
        {
          [TemperatureStatus.NORMAL]: '✅',
          [TemperatureStatus.HIGH]: '⚠️',
          [TemperatureStatus.LOW]: '⚠️',
          [TemperatureStatus.UNKNOWN]: '❓',
        }[clue.status] || '❓';

      lines.push(`### ${statusEmoji} 线索卡 #${clue.cardNumber}`);
      lines.push('');
      lines.push(`- **节点**: ${clue.nodeName}`);
      lines.push(`- **类型**: ${clue.nodeType}`);
      lines.push(`- **温度**: ${clue.temperature}°C`);
      lines.push(`- **状态**: ${clue.status}`);
      lines.push(
        `- **时间**: ${new Date(clue.timestamp).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`
      );
      lines.push(`- **责任方**: ${clue.responsibleParty || '未知'}`);
      lines.push(`- **建议**: ${clue.suggestion}`);
      lines.push('');
    });
  }

  return lines.join('\n');
}

export default executeTrace;
