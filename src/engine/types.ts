/**
 * 冷链图数据类型定义
 * BloodTrace-Clue 核心数据模型
 */

// 节点类型枚举
export enum NodeType {
  BLOOD_BANK = 'BLOOD_BANK', // 血库节点
  TRANSPORT = 'TRANSPORT', // 运输节点
  WARD = 'WARD', // 病房节点
  PATIENT = 'PATIENT', // 患者节点（末端）
}

// 温度状态
export enum TemperatureStatus {
  NORMAL = 'NORMAL', // 正常（2-8°C）
  HIGH = 'HIGH', // 超温（>8°C）
  LOW = 'LOW', // 低温（<2°C）
  UNKNOWN = 'UNKNOWN', // 未知/无数据
}

// 温度阈值配置
export const TEMPERATURE_THRESHOLDS = {
  MIN_NORMAL: 2, // 最低正常温度（不含）
  MAX_NORMAL: 8, // 最高正常温度（不含）
};

// 冷链节点
export interface ColdChainNode {
  id: string; // 节点唯一标识
  name: string; // 节点名称（如「血库-A区」「内科病房-301」）
  type: NodeType; // 节点类型
  location?: string; // 位置描述
  responsibleParty?: string; // 责任方（如「输血科」「内科病房护理站」）
  metadata?: Record<string, unknown>; // 扩展元数据
}

// 温度记录边
export interface TemperatureEdge {
  id: string; // 边唯一标识
  sourceNodeId: string; // 源节点ID
  targetNodeId: string; // 目标节点ID
  bloodBagId: string; // 血袋编号
  temperature: number; // 温度值（摄氏度）
  timestamp: Date; // 记录时间
  duration: number; // 持续时长（分钟）
  status: TemperatureStatus; // 温度状态
  sensorId?: string; // 传感器ID
}

// 归因结果
export interface AttributionResult {
  bloodBagId: string; // 断裂血袋编号
  breakNodeId: string; // 断裂节点ID
  breakNodeName: string; // 断裂节点名称
  breakNodeType: NodeType; // 断裂节点类型
  breakTime: Date; // 断裂时间
  breakTemperature: number; // 断裂温度
  duration: number; // 超温持续时长（分钟）
  affectedPatients: string[]; // 影响患者ID列表
  responsibleParty?: string; // 责任方
}

// 传导路径
export interface ChainPath {
  nodes: ColdChainNode[]; // 路径节点序列
  edges: TemperatureEdge[]; // 路径边序列
  hasBreak: boolean; // 是否存在断裂
  breakIndex?: number; // 断裂边索引
}

// 节点状态汇总
export interface NodeStatusSummary {
  nodeId: string;
  nodeName: string;
  nodeType: NodeType;
  temperatureRecords: TemperatureEdge[];
  normalCount: number;
  abnormalCount: number;
  latestStatus: TemperatureStatus;
  latestTemperature?: number;
  latestTimestamp?: Date;
  responsibleParty?: string;
}

// LLM 推理旁白
export interface ClueNarrative {
  nodeId: string;
  nodeName: string;
  status: TemperatureStatus;
  temperature: number;
  timestamp: Date;
  reasoningText: string; // LLM 生成的推理旁白
}

// 线索卡片
export interface ClueCard {
  cardNumber: number; // 线索序号
  nodeId: string;
  nodeName: string;
  nodeType: NodeType;
  temperature: number;
  status: TemperatureStatus;
  timestamp: Date;
  duration?: number; // 持续时长
  responsibleParty?: string;
  suggestion: string; // 建议排查动作
  narrative?: string; // LLM 推理旁白（可选）
  verified: boolean; // 用户是否已核实
  verifiedResult?: 'normal' | 'abnormal' | 'unknown';
}
