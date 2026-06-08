/**
 * LLM 辅助文案生成模块
 * 仅用于生成线索卡的推理旁白，不参与核心判别链
 * BloodTrace-Clue 核心组件
 */

/// <reference types="node" />

import { ClueCard, TemperatureStatus, NodeType } from './types';

export interface LLMHelperConfig {
  apiKey: string;
  baseUrl: string;
  model?: string;
  timeout?: number;
}

/**
 * LLM 辅助类
 * 生成线索卡的推理旁白文案
 */
export class LLMHelper {
  private config: LLMHelperConfig;
  private defaultModel = 'claude-sonnet-4-20250514';

  constructor(config: LLMHelperConfig) {
    this.config = {
      model: 'claude-sonnet-4-20250514',
      timeout: 30000,
      ...config,
    };
  }

  /**
   * 生成线索卡的推理旁白
   * @param clue 线索卡
   * @returns 推理旁白文本
   */
  async generateClueNarrative(clue: ClueCard): Promise<string> {
    const prompt = this.buildNarrativePrompt(clue);

    try {
      const response = await this.callLLM(prompt);
      return response;
    } catch (error) {
      console.error(`LLM 调用失败: ${error}`);
      return this.generateFallbackNarrative(clue);
    }
  }

  /**
   * 批量生成线索卡旁白
   * @param clues 线索卡数组
   * @returns 带旁白的线索卡数组
   */
  async generateClueChainNarratives(clues: ClueCard[]): Promise<ClueCard[]> {
    const results: ClueCard[] = [];

    for (const clue of clues) {
      const narrative = await this.generateClueNarrative(clue);
      results.push({ ...clue, narrative });
    }

    return results;
  }

  /**
   * 构建旁白生成提示词
   */
  private buildNarrativePrompt(clue: ClueCard): string {
    const statusText = this.getStatusText(clue.status);
    const nodeTypeText = this.getNodeTypeText(clue.nodeType);
    const timeStr =
      clue.timestamp instanceof Date
        ? clue.timestamp.toLocaleString('zh-CN')
        : String(clue.timestamp);

    return `你是一名输血科冷链管理人员，需要为以下线索卡生成一段推理旁白。

【线索信息】
- 节点名称：${clue.nodeName}
- 节点类型：${nodeTypeText}
- 当前状态：${statusText}
- 温度：${clue.temperature}°C
- 时间：${timeStr}
- 持续时长：${clue.duration ?? '未知'}分钟
- 责任方：${clue.responsibleParty ?? '未知'}

【要求】
1. 生成一段简洁的推理旁白（100字以内）
2. 用中性、专业的语言描述该节点的温度情况
3. 指出需要注意的异常点（如果有）
4. 不要生成诊断建议或医疗建议

【输出格式】
直接输出旁白文本，不要加引号或标记。`;
  }

  /**
   * 获取状态中文描述
   */
  private getStatusText(status: TemperatureStatus): string {
    switch (status) {
      case TemperatureStatus.NORMAL:
        return '温度正常';
      case TemperatureStatus.HIGH:
        return '温度超限（偏高）';
      case TemperatureStatus.LOW:
        return '温度超限（偏低）';
      case TemperatureStatus.UNKNOWN:
        return '温度未知';
      default:
        return '未知状态';
    }
  }

  /**
   * 获取节点类型中文描述
   */
  private getNodeTypeText(type: NodeType): string {
    switch (type) {
      case NodeType.BLOOD_BANK:
        return '血库';
      case NodeType.TRANSPORT:
        return '运输';
      case NodeType.WARD:
        return '病房';
      case NodeType.PATIENT:
        return '患者';
      default:
        return '未知';
    }
  }

  /**
   * 调用 LLM API
   */
  private async callLLM(prompt: string): Promise<string> {
    const url = `${this.config.baseUrl}/v1/messages`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.config.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: this.config.model ?? this.defaultModel,
        max_tokens: 200,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      }),
      signal:
        AbortSignal.timeout !== undefined
          ? AbortSignal.timeout(this.config.timeout ?? 30000)
          : undefined,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`LLM API 请求失败: ${response.status} - ${errorText}`);
    }

    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };

    // 解析 Anthropic API 响应格式
    if (data.content && Array.isArray(data.content) && data.content.length > 0) {
      const textBlock = data.content.find(block => block.type === 'text');
      if (textBlock && textBlock.text) {
        return textBlock.text.trim();
      }
    }

    throw new Error('LLM 响应格式异常');
  }

  /**
   * 生成备用旁白（当 LLM 调用失败时）
   */
  private generateFallbackNarrative(clue: ClueCard): string {
    const statusText = this.getStatusText(clue.status);

    if (clue.status === TemperatureStatus.NORMAL) {
      return `「${clue.nodeName}」节点温度${statusText}（${clue.temperature}°C），在正常范围内。该环节冷链传导正常，未发现明显异常。`;
    }

    if (clue.status === TemperatureStatus.UNKNOWN) {
      return `「${clue.nodeName}」节点温度数据缺失，无法判断冷链状态。建议检查传感器设备是否正常工作。`;
    }

    return `「${clue.nodeName}」节点温度${statusText}（${clue.temperature}°C），${clue.duration ? `持续${clue.duration}分钟` : ''}。该环节可能存在冷链断裂风险，需重点关注。`;
  }
}

/**
 * 从环境变量创建 LLMHelper 实例
 */
export function createLLMHelperFromEnv(): LLMHelper {
  const apiKey = process.env.API_KEY;
  const baseUrl = process.env.API_BASE_URL || 'https://api.anthropic.com';

  if (!apiKey) {
    throw new Error('缺少环境变量 API_KEY');
  }

  return new LLMHelper({
    apiKey,
    baseUrl,
    model: process.env.LLM_MODEL,
    timeout: process.env.LLM_TIMEOUT ? parseInt(process.env.LLM_TIMEOUT, 10) : undefined,
  });
}
