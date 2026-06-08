/**
 * 归因单报告生成器
 * 输出冷链断裂归因单，包含断裂血袋编号、断裂节点、断裂时间、断裂温度、责任方、建议动作
 * BloodTrace-Clue 核心组件
 */

import { AttributionResult } from '../engine/types';
import { Formatters, OutputFormat } from './formatters';

/**
 * 归因单报告生成器
 * 将归因分析结果输出为可打印的归因单
 */
export class AttributionReportGenerator {
  private format: OutputFormat;

  constructor(format: OutputFormat = 'markdown') {
    this.format = format;
  }

  /**
   * 生成归因单
   * @param result 归因结果
   * @returns 格式化的归因单文本
   */
  generateAttributionReport(result: AttributionResult): string {
    const lines: string[] = [];

    // 归因单标题
    lines.push(Formatters.title('冷链传导断裂归因单', this.format));
    lines.push(Formatters.blankLine());

    // 基本信息区块
    lines.push(Formatters.subtitle('基本信息', this.format));
    lines.push(
      Formatters.keyValue('归因单编号', `ATTR-${result.bloodBagId}-${Date.now()}`, this.format)
    );
    lines.push(Formatters.keyValue('断裂血袋编号', result.bloodBagId, this.format));
    lines.push(Formatters.keyValue('生成时间', Formatters.timestamp(new Date()), this.format));
    lines.push(Formatters.blankLine());

    // 断裂信息区块
    lines.push(Formatters.subtitle('断裂信息', this.format));
    lines.push(Formatters.keyValue('断裂节点', result.breakNodeName, this.format));
    lines.push(
      Formatters.keyValue(
        '断裂节点类型',
        Formatters.nodeTypeLabel(result.breakNodeType),
        this.format
      )
    );
    lines.push(
      Formatters.keyValue('断裂时间', Formatters.timestamp(result.breakTime), this.format)
    );
    lines.push(
      Formatters.keyValue('断裂温度', Formatters.temperature(result.breakTemperature), this.format)
    );
    lines.push(Formatters.keyValue('持续时长', Formatters.duration(result.duration), this.format));
    lines.push(Formatters.blankLine());

    // 责任方信息
    lines.push(Formatters.subtitle('责任方信息', this.format));
    lines.push(Formatters.keyValue('责任方', result.responsibleParty, this.format));
    lines.push(Formatters.blankLine());

    // 影响范围
    lines.push(Formatters.subtitle('影响范围', this.format));
    lines.push(Formatters.keyValue('影响患者数', result.affectedPatients.length, this.format));
    if (result.affectedPatients.length > 0) {
      lines.push(
        Formatters.listItem(`患者列表：${result.affectedPatients.join('、')}`, this.format)
      );
    } else {
      lines.push(Formatters.listItem('患者列表：暂无', this.format));
    }
    lines.push(Formatters.blankLine());

    lines.push(Formatters.divider(this.format));
    lines.push(Formatters.blankLine());

    // 归因结论
    lines.push(Formatters.subtitle('归因结论', this.format));
    const breakNodeTypeLabel = Formatters.nodeTypeLabel(result.breakNodeType);
    const durationText = Formatters.duration(result.duration);
    const responsiblePartyText = result.responsibleParty
      ? `责任方：${result.responsibleParty}`
      : '责任方待查';

    lines.push(
      this.formatAttributionConclusion(
        result,
        breakNodeTypeLabel,
        durationText,
        responsiblePartyText
      )
    );
    lines.push(Formatters.blankLine());

    lines.push(Formatters.divider(this.format));
    lines.push(Formatters.blankLine());

    // 建议行动
    lines.push(Formatters.subtitle('建议行动', this.format));
    lines.push(Formatters.listItem('立即核查断裂环节的温度监控记录和操作日志', this.format));
    lines.push(Formatters.listItem('联系责任方确认温度异常发生时的具体情况', this.format));
    lines.push(
      Formatters.listItem('评估受污染血袋是否已输注，如已输注需密切观察患者反应', this.format)
    );
    lines.push(Formatters.listItem('填写《输血冷链异常登记表》并上报输血科', this.format));
    lines.push(Formatters.listItem('如患者出现不良反应，立即启动应急预案', this.format));
    lines.push(Formatters.blankLine());

    // 报告注释
    lines.push(Formatters.divider(this.format));
    lines.push(Formatters.blankLine());
    lines.push(Formatters.subtitle('报告说明', this.format));
    lines.push('本归因单基于输血冷链温度监控数据和HIS输注执行记录生成');
    lines.push('归因分析仅作为辅助参考，最终结论需由专业人员结合实际情况判定');
    lines.push(`生成时间：${Formatters.timestamp(new Date())}`);

    return lines.join('\n');
  }

  /**
   * 格式化归因结论
   */
  private formatAttributionConclusion(
    result: AttributionResult,
    breakNodeTypeLabel: string,
    durationText: string,
    responsiblePartyText: string
  ): string {
    const lines: string[] = [];

    if (this.format === 'plain') {
      lines.push(
        `血袋 ${result.bloodBagId} 在「${result.breakNodeName}」（${breakNodeTypeLabel}）环节发生温度异常。`
      );
      lines.push(
        `异常发生时间：${Formatters.timestamp(result.breakTime)}，持续时长：${durationText}。`
      );
      lines.push(`${responsiblePartyText}。`);
    } else {
      lines.push(
        `> **血袋 ${result.bloodBagId}** 在 **「${result.breakNodeName}」**（${breakNodeTypeLabel}）环节发生温度异常。`
      );
      lines.push(`> - 异常温度：${Formatters.temperature(result.breakTemperature)}`);
      lines.push(`> - 发生时间：${Formatters.timestamp(result.breakTime)}`);
      lines.push(`> - 持续时长：${durationText}`);
      lines.push(`> - ${responsiblePartyText}`);
    }

    return lines.join('\n');
  }

  /**
   * 生成归因摘要
   * @param result 归因结果
   * @returns 简短摘要文本
   */
  generateAttributionSummary(result: AttributionResult): string {
    return `【归因单】${result.bloodBagId}：断裂点「${result.breakNodeName}」（${Formatters.temperature(result.breakTemperature)}），${result.responsibleParty || '责任方待查'}`;
  }

  /**
   * 生成批量归因报告
   * @param results 归因结果数组
   * @returns 格式化的批量归因报告
   */
  generateBatchAttributionReport(results: AttributionResult[]): string {
    const lines: string[] = [];

    lines.push(Formatters.title('批量冷链断裂归因报告', this.format));
    lines.push(Formatters.blankLine());

    lines.push(Formatters.keyValue('归因单数量', results.length, this.format));
    lines.push(Formatters.keyValue('生成时间', Formatters.timestamp(new Date()), this.format));
    lines.push(Formatters.blankLine());

    lines.push(Formatters.divider(this.format));
    lines.push(Formatters.blankLine());

    if (results.length === 0) {
      lines.push('无冷链断裂记录');
      return lines.join('\n');
    }

    // 批量归因摘要列表
    lines.push(Formatters.title('归因单列表', this.format));
    lines.push(Formatters.blankLine());

    for (const result of results) {
      lines.push(Formatters.subtitle(`血袋：${result.bloodBagId}`, this.format));
      lines.push(Formatters.listItem(`断裂节点：${result.breakNodeName}`, this.format));
      lines.push(
        Formatters.listItem(
          `断裂温度：${Formatters.temperature(result.breakTemperature)}`,
          this.format
        )
      );
      lines.push(Formatters.listItem(`责任方：${result.responsibleParty || '待查'}`, this.format));
      lines.push(Formatters.listItem(`影响患者：${result.affectedPatients.length}人`, this.format));
      lines.push(Formatters.blankLine());
    }

    return lines.join('\n');
  }
}
