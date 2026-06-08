/**
 * BloodTrace-Clue CLI 主入口
 * 输血冷链传导链谜题线索排查台
 */

import { executeTrace, TraceCommandOptions } from './commands/trace';
import { executeAttribution, AttributionCommandOptions } from './commands/attribution';
import { executeInteractive, InteractiveCommandOptions } from './commands/interactive';

/**
 * CLI 配置
 */
interface CLIConfig {
  command: string;
  options: Record<string, string | undefined>;
}

/**
 * 打印使用帮助
 */
function printHelp(): void {
  console.log(`
BloodTrace-Clue 输血冷链传导链谜题线索排查台
================================================

用法:
  bloodtrace <command> [options]

命令:
  trace         生成线索链
  attribution   生成归因单
  interactive   交互式分步排查

示例:
  bloodtrace trace --input data/iot.json --his data/his.json
  bloodtrace attribution --input data/iot.json --his data/his.json --output report.md
  bloodtrace interactive --input data/iot.json --his data/his.json

详细帮助:
  bloodtrace <command> --help
`);
}

/**
 * 打印命令帮助
 */
function printCommandHelp(command: string): void {
  switch (command) {
    case 'trace':
      console.log(`
bloodtrace trace - 生成线索链
================================

用法:
  bloodtrace trace --input <iot-file> --his <his-file> [options]

必需参数:
  --input       IoT 温度数据文件路径 (JSON)
  --his         HIS 输注记录文件路径 (JSON)

可选参数:
  --output      输出报告文件路径 (Markdown)
  --bloodBagId  指定血袋编号（不指定则分析所有）

示例:
  bloodtrace trace --input data/sample_iot.json --his data/sample_his.json
  bloodtrace trace --input data/sample_iot.json --his data/sample_his.json --bloodBagId BT-20260608-001
`);
      break;

    case 'attribution':
      console.log(`
bloodtrace attribution - 生成归因单
=====================================

用法:
  bloodtrace attribution --input <iot-file> --his <his-file> [options]

必需参数:
  --input       IoT 温度数据文件路径 (JSON)
  --his         HIS 输注记录文件路径 (JSON)

可选参数:
  --output      输出报告文件路径 (Markdown)
  --bloodBagId  指定血袋编号（不指定则分析所有）

示例:
  bloodtrace attribution --input data/sample_iot.json --his data/sample_his.json
  bloodtrace attribution --input data/sample_iot.json --his data/sample_his.json --output attribution.md
`);
      break;

    case 'interactive':
      console.log(`
bloodtrace interactive - 交互式分步排查
=========================================

用法:
  bloodtrace interactive --input <iot-file> --his <his-file>

必需参数:
  --input       IoT 温度数据文件路径 (JSON)
  --his         HIS 输注记录文件路径 (JSON)

示例:
  bloodtrace interactive --input data/sample_iot.json --his data/sample_his.json
`);
      break;

    default:
      printHelp();
  }
}

/**
 * 解析命令行参数
 */
function parseArgs(args: string[]): CLIConfig {
  const command = args[0] || '';
  const options: Record<string, string | undefined> = {};

  for (let i = 1; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--help' || arg === '-h') {
      options['help'] = 'true';
    } else if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const nextArg = args[i + 1];
      if (nextArg && !nextArg.startsWith('--')) {
        options[key] = nextArg;
        i++;
      } else {
        options[key] = '';
      }
    }
  }

  return { command, options };
}

/**
 * 主函数
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const { command, options } = parseArgs(args);

  // 显示帮助
  if (options['help'] === 'true' || command === 'help') {
    if (command && command !== 'help') {
      printCommandHelp(command);
    } else {
      printHelp();
    }
    return;
  }

  // 无命令时显示帮助
  if (!command) {
    printHelp();
    return;
  }

  // 执行相应命令
  try {
    switch (command) {
      case 'trace': {
        const input = options['input'];
        const his = options['his'];

        if (!input || !his) {
          console.error('错误: --input 和 --his 是必需参数');
          console.error('运行 "bloodtrace trace --help" 查看详细帮助');
          process.exit(1);
        }

        const traceOptions: TraceCommandOptions = {
          input,
          his,
          output: options['output'],
          bloodBagId: options['bloodBagId'] || undefined,
        };

        await executeTrace(traceOptions);
        break;
      }

      case 'attribution': {
        const input = options['input'];
        const his = options['his'];

        if (!input || !his) {
          console.error('错误: --input 和 --his 是必需参数');
          console.error('运行 "bloodtrace attribution --help" 查看详细帮助');
          process.exit(1);
        }

        const attributionOptions: AttributionCommandOptions = {
          input,
          his,
          output: options['output'],
          bloodBagId: options['bloodBagId'] || undefined,
        };

        await executeAttribution(attributionOptions);
        break;
      }

      case 'interactive': {
        const input = options['input'];
        const his = options['his'];

        if (!input || !his) {
          console.error('错误: --input 和 --his 是必需参数');
          console.error('运行 "bloodtrace interactive --help" 查看详细帮助');
          process.exit(1);
        }

        const interactiveOptions: InteractiveCommandOptions = {
          input,
          his,
        };

        await executeInteractive(interactiveOptions);
        break;
      }

      default:
        console.error(`错误: 未知命令 "${command}"`);
        console.error('运行 "bloodtrace" 查看帮助');
        process.exit(1);
    }
  } catch (error) {
    console.error('执行错误:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

// 执行主函数
main().catch(error => {
  console.error('未处理的错误:', error);
  process.exit(1);
});

export { main, parseArgs, CLIConfig };
