/**
 * interactive 子命令
 * TUI 分步排查交互界面
 */

import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import { ColdChainGraph, ClueGenerator, NodeType, TemperatureStatus, ClueCard } from '../../engine';
import { IoTTemperatureRecord, HISTransfusionRecord } from '../../data';

/**
 * interactive 命令配置
 */
export interface InteractiveCommandOptions {
  input: string; // IoT 数据文件路径
  his: string; // HIS 数据文件路径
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
  return NodeType.PATIENT;
}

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
 * 温度状态中文标签
 */
const TEMPERATURE_STATUS_LABELS: Record<string, string> = {
  [TemperatureStatus.NORMAL]: '正常',
  [TemperatureStatus.HIGH]: '超温',
  [TemperatureStatus.LOW]: '低温',
  [TemperatureStatus.UNKNOWN]: '未知',
};

/**
 * 显示分隔线
 */
function printSeparator(): void {
  console.log('═'.repeat(60));
}

/**
 * 显示标题
 */
function printTitle(title: string): void {
  console.log('');
  console.log(`  ${title}`);
  console.log('');
}

/**
 * 创建 readline 接口
 */
function createReadline(): readline.Interface {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
}

/**
 * 询问用户问题
 */
function askQuestion(rl: readline.Interface, question: string): Promise<string> {
  return new Promise(resolve => {
    rl.question(question, answer => {
      resolve(answer.trim());
    });
  });
}

/**
 * 选择异常节点
 */
async function selectBloodBag(rl: readline.Interface, bloodBagIds: string[]): Promise<string> {
  printTitle('【选择血袋】');

  if (bloodBagIds.length === 1) {
    console.log(`自动选择唯一血袋: ${bloodBagIds[0]}`);
    return bloodBagIds[0];
  }

  console.log('可选血袋:');
  bloodBagIds.forEach((id, index) => {
    console.log(`  ${index + 1}. ${id}`);
  });
  console.log('');

  while (true) {
    const input = await askQuestion(rl, '请输入血袋编号 (或序号): ');
    const trimmed = input.trim();

    // 检查是否是数字序号
    const num = parseInt(trimmed, 10);
    if (!isNaN(num) && num >= 1 && num <= bloodBagIds.length) {
      return bloodBagIds[num - 1];
    }

    // 检查是否是血袋编号
    if (bloodBagIds.includes(trimmed)) {
      return trimmed;
    }

    console.log(`无效输入，请重新选择 (1-${bloodBagIds.length})`);
  }
}

/**
 * 显示线索卡
 */
function displayClueCard(clue: ClueCard, index: number, total: number): void {
  printSeparator();
  console.log(`  线索卡 ${index}/${total}`);
  printSeparator();

  const statusLabel = TEMPERATURE_STATUS_LABELS[clue.status] || clue.status;
  const nodeTypeLabel = NODE_TYPE_LABELS[clue.nodeType] || clue.nodeType;

  console.log('');
  console.log(`  节点名称: ${clue.nodeName}`);
  console.log(`  节点类型: ${nodeTypeLabel}`);
  console.log(`  温度记录: ${clue.temperature}°C`);
  console.log(`  状态: ${statusLabel}`);
  console.log(
    `  时间: ${new Date(clue.timestamp).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`
  );
  if (clue.responsibleParty) {
    console.log(`  责任方: ${clue.responsibleParty}`);
  }
  console.log('');
  console.log(`  排查建议: ${clue.suggestion}`);
  console.log('');
}

/**
 * 验证线索卡
 */
async function verifyClueCard(
  rl: readline.Interface,
  _clue: ClueCard
): Promise<'normal' | 'abnormal' | 'unknown'> {
  printSeparator();
  console.log('');
  console.log('  请核实该节点的实际温度情况:');
  console.log('');
  console.log('  1. 正常 - 温度记录与实际相符');
  console.log('  2. 异常 - 温度超标或记录有误');
  console.log('  3. 未知 - 无法确认');
  console.log('');

  while (true) {
    const input = await askQuestion(rl, '请选择 (1-3): ');
    const num = parseInt(input.trim(), 10);

    if (num === 1) return 'normal';
    if (num === 2) return 'abnormal';
    if (num === 3) return 'unknown';

    console.log('无效输入，请输入 1、2 或 3');
  }
}

/**
 * 显示最终归因单
 */
function displayAttributionResult(
  bloodBagId: string,
  clues: ClueCard[],
  verificationResults: Map<number, 'normal' | 'abnormal' | 'unknown'>
): void {
  printSeparator();
  printTitle('【冷链断裂归因单】');
  printSeparator();

  console.log('');
  console.log(`  血袋编号: ${bloodBagId}`);
  console.log('');

  // 找出异常节点
  const abnormalClues = clues.filter(
    c =>
      c.status !== TemperatureStatus.NORMAL || verificationResults.get(c.cardNumber) === 'abnormal'
  );

  if (abnormalClues.length > 0) {
    const firstAbnormal = abnormalClues[0];
    const nodeTypeLabel = NODE_TYPE_LABELS[firstAbnormal.nodeType] || firstAbnormal.nodeType;

    console.log('  断裂节点:', firstAbnormal.nodeName);
    console.log('  节点类型:', nodeTypeLabel);
    console.log('  断裂温度:', `${firstAbnormal.temperature}°C`);
    console.log(
      '  断裂时间:',
      new Date(firstAbnormal.timestamp).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
    );
    if (firstAbnormal.responsibleParty) {
      console.log('  责任方:', firstAbnormal.responsibleParty);
    }
  } else {
    console.log('  未发现冷链断裂');
  }

  console.log('');
  printSeparator();
  console.log('  核实结果汇总');
  printSeparator();
  console.log('');

  clues.forEach(clue => {
    const result = verificationResults.get(clue.cardNumber) || '未核实';
    const statusEmoji =
      result === 'normal' ? '✓' : result === 'abnormal' ? '⚠' : result === 'unknown' ? '?' : '○';
    console.log(`  ${statusEmoji} 线索卡 #${clue.cardNumber}: ${clue.nodeName} -> ${result}`);
  });

  console.log('');
}

/**
 * 执行 interactive 命令
 */
export async function executeInteractive(options: InteractiveCommandOptions): Promise<void> {
  console.clear();
  printSeparator();
  console.log('  BloodTrace-Clue 输血冷链谜题线索排查台');
  console.log('  交互式分步排查模式');
  printSeparator();

  // 加载数据
  console.log('\n加载数据...');
  const iotRecords = loadJsonFile<IoTTemperatureRecord[]>(options.input);
  const hisRecords = loadJsonFile<HISTransfusionRecord[]>(options.his);

  // 构建冷链图
  console.log('构建冷链传导图...');
  const graph = buildColdChainGraph(iotRecords, hisRecords);
  const edges = graph.getAllEdges();
  const bloodBagIds = [...new Set(edges.map(e => e.bloodBagId))];

  console.log(`  - 加载 ${iotRecords.length} 条 IoT 记录`);
  console.log(`  - 加载 ${hisRecords.length} 条 HIS 记录`);
  console.log(`  - 涉及 ${bloodBagIds.length} 个血袋`);

  // 选择血袋
  const rl = createReadline();
  const bloodBagId = await selectBloodBag(rl, bloodBagIds);

  // 生成线索链
  const clueGen = new ClueGenerator(graph);
  const clues = clueGen.generateClueChain(bloodBagId);

  if (clues.length === 0) {
    console.log('\n错误: 该血袋无线索数据');
    rl.close();
    return;
  }

  console.log(`\n已选择血袋: ${bloodBagId}`);
  console.log(`生成 ${clues.length} 张线索卡`);

  // 分步展示和核实
  const verificationResults = new Map<number, 'normal' | 'abnormal' | 'unknown'>();

  for (let i = 0; i < clues.length; i++) {
    const clue = clues[i];
    console.clear();
    displayClueCard(clue, i + 1, clues.length);

    const result = await verifyClueCard(rl, clue);
    verificationResults.set(clue.cardNumber, result);

    // 显示已核实数量
    console.log(`\n已核实: ${verificationResults.size}/${clues.length}`);
  }

  rl.close();

  // 显示最终归因单
  console.clear();
  displayAttributionResult(bloodBagId, clues, verificationResults);

  // 询问是否保存报告
  console.log('\n排查完成！');
}

export default executeInteractive;
