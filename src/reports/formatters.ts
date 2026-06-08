/**
 * 报告格式化工具
 * 将报告输出为 Markdown 或纯文本格式
 * BloodTrace-Clue 核心组件
 */

/**
 * 输出格式类型
 */
export type OutputFormat = 'markdown' | 'plain';

/**
 * 格式化工具类
 */
export class Formatters {
  /**
   * 将字符串转换为标题（添加下划线）
   */
  static title(text: string, format: OutputFormat = 'markdown'): string {
    if (format === 'plain') {
      return `${text}\n${'='.repeat(text.length)}`;
    }
    return `## ${text}`;
  }

  /**
   * 将字符串转换为子标题
   */
  static subtitle(text: string, format: OutputFormat = 'markdown'): string {
    if (format === 'plain') {
      return `${text}\n${'-'.repeat(text.length)}`;
    }
    return `### ${text}`;
  }

  /**
   * 格式化键值对
   */
  static keyValue(
    key: string,
    value: string | number | boolean | undefined | null,
    format: OutputFormat = 'markdown'
  ): string {
    if (value === undefined || value === null) {
      return `${key}：无`;
    }
    if (format === 'plain') {
      return `${key}: ${value}`;
    }
    return (
      `- **${key}**：` +
      (typeof value === 'number' || typeof value === 'boolean' ? value : `\`${value}\``)
    );
  }

  /**
   * 格式化列表项
   */
  static listItem(text: string, format: OutputFormat = 'markdown'): string {
    if (format === 'plain') {
      return `* ${text}`;
    }
    return `- ${text}`;
  }

  /**
   * 格式化代码块
   */
  static codeBlock(
    content: string,
    language: string = '',
    format: OutputFormat = 'markdown'
  ): string {
    if (format === 'plain') {
      return content;
    }
    return `\`\`\`${language}\n${content}\n\`\`\``;
  }

  /**
   * 格式化表格头
   */
  static tableHeader(headers: string[], format: OutputFormat = 'markdown'): string {
    if (format === 'plain') {
      return headers.join(' | ');
    }
    const separator = headers.map(() => '---');
    return `| ${headers.join(' | ')} |\n| ${separator.join(' | ')} |`;
  }

  /**
   * 格式化表格行
   */
  static tableRow(cells: (string | number)[], format: OutputFormat = 'markdown'): string {
    if (format === 'plain') {
      return cells.join(' | ');
    }
    return `| ${cells.join(' | ')} |`;
  }

  /**
   * 格式化分隔线
   */
  static divider(format: OutputFormat = 'markdown'): string {
    if (format === 'plain') {
      return '\n' + '-'.repeat(40) + '\n';
    }
    return '---\n';
  }

  /**
   * 格式化空行
   */
  static blankLine(): string {
    return '';
  }

  /**
   * 格式化温度值
   */
  static temperature(temp: number): string {
    return `${temp}°C`;
  }

  /**
   * 格式化时间戳
   */
  static timestamp(date: Date): string {
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  /**
   * 格式化持续时长
   */
  static duration(minutes: number): string {
    if (minutes < 60) {
      return `${minutes}分钟`;
    }
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (mins === 0) {
      return `${hours}小时`;
    }
    return `${hours}小时${mins}分钟`;
  }

  /**
   * 格式化节点类型标签
   */
  static nodeTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      BLOOD_BANK: '血库',
      TRANSPORT: '运输',
      WARD: '病房',
      PATIENT: '患者',
    };
    return labels[type] || type;
  }

  /**
   * 格式化温度状态标签
   */
  static temperatureStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      NORMAL: '正常',
      HIGH: '超温',
      LOW: '低温',
      UNKNOWN: '未知',
    };
    return labels[status] || status;
  }
}
