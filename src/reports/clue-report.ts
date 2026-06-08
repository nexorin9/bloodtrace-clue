/**
 * 线索链报告生成器
 * 输出线索链报告，包含每张线索卡的编号、节点、状态、温度、建议排查动作
 * BloodTrace-Clue 核心组件
 */

import { ClueCard, TemperatureStatus } from '../engine/types';
import { Formatters, OutputFormat } from './formatters';

/**
 * 线索链报告生成器
 * 将线索链卡片输出为可打印的报告
 */
export class ClueReportGenerator {
  private format: OutputFormat;

  constructor(format: OutputFormat = 'markdown') {
    this.format = format;
  }

  /**
   * 生成线索链报告
   * @param clues 线索卡片数组
   * @param bloodBagId 血袋编号
   * @returns 格式化的报告文本
   */
  generateClueReport(clues: ClueCard[], bloodBagId: string): string {
    const lines: string[] = [];

    // 报告头
    lines.push(Formatters.title(`输血冷链线索链报告 - ${bloodBagId}`, this.format));
    lines.push(Formatters.blankLine());

    // 基本信息
    lines.push(Formatters.subtitle('基本信息', this.format));
    lines.push(Formatters.keyValue('血袋编号', bloodBagId, this.format));
    lines.push(Formatters.keyValue('线索卡总数', clues.length, this.format));
    lines.push(Formatters.blankLine());

    // 统计信息
    lines.push(Formatters.subtitle('温度统计', this.format));
    const normalCount = clues.filter(c => c.status === TemperatureStatus.NORMAL).length;
    const abnormalCount = clues.filter(c => c.status !== TemperatureStatus.NORMAL).length;
    lines.push(Formatters.keyValue('正常节点', normalCount, this.format));
    lines.push(Formatters.keyValue('异常节点', abnormalCount, this.format));

    // 查找断裂点
    const breakClue = clues.find(c => c.status !== TemperatureStatus.NORMAL);
    if (breakClue) {
      lines.push(Formatters.blankLine());
      lines.push(Formatters.subtitle('断裂点信息', this.format));
      lines.push(Formatters.keyValue('断裂节点', breakClue.nodeName, this.format));
      lines.push(
        Formatters.keyValue('断裂温度', Formatters.temperature(breakClue.temperature), this.format)
      );
      lines.push(Formatters.keyValue('责任方', breakClue.responsibleParty, this.format));
    }

    lines.push(Formatters.divider(this.format));
    lines.push(Formatters.blankLine());

    // 线索卡详情
    lines.push(Formatters.title('线索卡详情', this.format));
    lines.push(Formatters.blankLine());

    if (clues.length === 0) {
      lines.push('无有效线索数据');
      return lines.join('\n');
    }

    // 表格头
    lines.push(
      Formatters.tableHeader(
        ['序号', '节点名称', '节点类型', '温度', '状态', '时间', '持续时长', '责任方'],
        this.format
      )
    );

    // 线索卡表格行
    for (const clue of clues) {
      lines.push(
        Formatters.tableRow(
          [
            `#${clue.cardNumber}`,
            clue.nodeName,
            Formatters.nodeTypeLabel(clue.nodeType),
            Formatters.temperature(clue.temperature),
            Formatters.temperatureStatusLabel(clue.status),
            Formatters.timestamp(clue.timestamp),
            clue.duration !== undefined ? Formatters.duration(clue.duration) : '-',
            clue.responsibleParty || '-',
          ],
          this.format
        )
      );
    }

    lines.push(Formatters.blankLine());
    lines.push(Formatters.divider(this.format));
    lines.push(Formatters.blankLine());

    // 排查建议
    lines.push(Formatters.title('分步排查建议', this.format));
    lines.push(Formatters.blankLine());

    for (const clue of clues) {
      const verifiedMark = clue.verified ? '✅ ' : '⬜ ';
      lines.push(
        Formatters.subtitle(
          `${verifiedMark}线索卡 #${clue.cardNumber}：${clue.nodeName}`,
          this.format
        )
      );
      lines.push(
        Formatters.listItem(`节点类型：${Formatters.nodeTypeLabel(clue.nodeType)}`, this.format)
      );
      lines.push(
        Formatters.listItem(
          `温度状态：${Formatters.temperatureStatusLabel(clue.status)}（${Formatters.temperature(clue.temperature)}）`,
          this.format
        )
      );
      lines.push(
        Formatters.listItem(`记录时间：${Formatters.timestamp(clue.timestamp)}`, this.format)
      );
      if (clue.duration !== undefined) {
        lines.push(
          Formatters.listItem(`持续时长：${Formatters.duration(clue.duration)}`, this.format)
        );
      }
      lines.push(Formatters.listItem(`建议排查：${clue.suggestion}`, this.format));
      if (clue.narrative) {
        lines.push(Formatters.listItem(`AI推理旁白：${clue.narrative}`, this.format));
      }
      lines.push(Formatters.blankLine());
    }

    return lines.join('\n');
  }

  /**
   * 生成线索链摘要
   * @param clues 线索卡片数组
   * @param bloodBagId 血袋编号
   * @returns 简短摘要文本
   */
  generateClueSummary(clues: ClueCard[], bloodBagId: string): string {
    if (clues.length === 0) {
      return `【${bloodBagId}】无有效线索`;
    }

    const normalCount = clues.filter(c => c.status === TemperatureStatus.NORMAL).length;
    const abnormalCount = clues.filter(c => c.status !== TemperatureStatus.NORMAL).length;
    const breakClue = clues.find(c => c.status !== TemperatureStatus.NORMAL);

    let summary = `【${bloodBagId}】共${clues.length}张线索卡`;
    if (breakClue) {
      summary += `，断裂点：「${breakClue.nodeName}」（${Formatters.temperature(breakClue.temperature)}）`;
    }
    summary += `，正常${normalCount}个${abnormalCount > 0 ? `，异常${abnormalCount}个` : ''}`;

    return summary;
  }
}
