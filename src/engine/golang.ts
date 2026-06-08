/**
 * Golang 核心推理引擎调用封装
 * BloodTrace-Clue - 通过 child_process 调用 Golang 编写的冷链归因分析引擎
 */

import { spawn } from 'child_process';
import * as path from 'path';
import { AttributionResult, NodeType } from './types';

// Golang 引擎输出结果（字段名与 Go struct 一致）
interface GolangAttributionResult {
  bag_id: string;
  break_node_id: string;
  break_node_name: string;
  break_time: string;
  break_temperature: number;
  duration_minutes: number;
  affected_range: string;
}

// Golang 引擎错误结果
interface GolangErrorResult {
  error: string;
  bag_id: string;
}

// GolangEngine options
export interface GolangEngineOptions {
  executablePath?: string;
  timeout?: number; // milliseconds
}

// GolangEngine class - 调用 Golang 编写的冷链归因分析引擎
export class GolangEngine {
  private executablePath: string;
  private timeout: number;

  constructor(options: GolangEngineOptions = {}) {
    // 默认路径：golang/bloodtrace_engine.exe
    this.executablePath =
      options.executablePath || path.join(__dirname, '..', '..', 'golang', 'bloodtrace_engine.exe');
    this.timeout = options.timeout || 30000; // 默认 30 秒超时
  }

  /**
   * 运行归因分析
   * @param inputJson Golang 引擎期望的输入 JSON 格式
   * @returns AttributionResult 归因结果
   */
  runAttribution(inputJson: string): Promise<AttributionResult> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.executablePath, [], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      let stdout = '';
      let stderr = '';

      // 设置超时
      const timeoutId = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`Golang engine timed out after ${this.timeout}ms`));
      }, this.timeout);

      child.stdout.on('data', data => {
        stdout += data.toString();
      });

      child.stderr.on('data', data => {
        stderr += data.toString();
      });

      child.on('error', err => {
        clearTimeout(timeoutId);
        reject(new Error(`Failed to spawn Golang engine: ${err.message}`));
      });

      child.on('close', code => {
        clearTimeout(timeoutId);

        if (code !== 0 && stderr) {
          reject(new Error(`Golang engine exited with code ${code}: ${stderr}`));
          return;
        }

        try {
          const trimmedOutput = stdout.trim();

          // 检查是否为错误响应
          if (trimmedOutput.startsWith('{"error":')) {
            const errorResult: GolangErrorResult = JSON.parse(trimmedOutput);
            reject(
              new Error(`Golang engine error for ${errorResult.bag_id}: ${errorResult.error}`)
            );
            return;
          }

          // 解析成功结果
          const goResult: GolangAttributionResult = JSON.parse(trimmedOutput);
          const result = this.convertToAttributionResult(goResult);
          resolve(result);
        } catch (err) {
          reject(
            new Error(
              `Failed to parse Golang engine output: ${err instanceof Error ? err.message : String(err)}, stdout: ${stdout}, stderr: ${stderr}`
            )
          );
        }
      });

      // 发送输入数据到 stdin
      child.stdin.write(inputJson);
      child.stdin.end();
    });
  }

  /**
   * 批量运行归因分析
   * @param inputJson 输入 JSON（支持多个 bag_id 逗号分隔）
   * @returns AttributionResult[] 归因结果数组
   */
  runAttributionBatch(inputJson: string): Promise<AttributionResult[]> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.executablePath, [], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      let stdout = '';
      let stderr = '';

      const timeoutId = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`Golang engine timed out after ${this.timeout}ms`));
      }, this.timeout);

      child.stdout.on('data', data => {
        stdout += data.toString();
      });

      child.stderr.on('data', data => {
        stderr += data.toString();
      });

      child.on('error', err => {
        clearTimeout(timeoutId);
        reject(new Error(`Failed to spawn Golang engine: ${err.message}`));
      });

      child.on('close', code => {
        clearTimeout(timeoutId);

        if (code !== 0 && stderr) {
          reject(new Error(`Golang engine exited with code ${code}: ${stderr}`));
          return;
        }

        try {
          const trimmedOutput = stdout.trim();

          // 检查空输出
          if (!trimmedOutput || trimmedOutput === '[]') {
            resolve([]);
            return;
          }

          // 解析结果（可能是单个对象或数组）
          let results: GolangAttributionResult[];
          if (trimmedOutput.startsWith('[')) {
            results = JSON.parse(trimmedOutput);
          } else if (trimmedOutput.startsWith('{"error":')) {
            const errorResult: GolangErrorResult = JSON.parse(trimmedOutput);
            reject(
              new Error(`Golang engine error for ${errorResult.bag_id}: ${errorResult.error}`)
            );
            return;
          } else {
            const singleResult: GolangAttributionResult = JSON.parse(trimmedOutput);
            results = [singleResult];
          }

          const convertedResults = results.map(r => this.convertToAttributionResult(r));
          resolve(convertedResults);
        } catch (err) {
          reject(
            new Error(
              `Failed to parse Golang engine output: ${err instanceof Error ? err.message : String(err)}, stdout: ${stdout}, stderr: ${stderr}`
            )
          );
        }
      });

      child.stdin.write(inputJson);
      child.stdin.end();
    });
  }

  /**
   * 将 Golang 输出转换为 TypeScript AttributionResult
   */
  private convertToAttributionResult(goResult: GolangAttributionResult): AttributionResult {
    // 解析时间戳
    const breakTime = new Date(goResult.break_time);

    // 从 affected_range 推断节点类型
    const nodeType = this.inferNodeType(goResult.break_node_id, goResult.affected_range);

    return {
      bloodBagId: goResult.bag_id,
      breakNodeId: goResult.break_node_id,
      breakNodeName: goResult.break_node_name,
      breakNodeType: nodeType,
      breakTime: breakTime,
      breakTemperature: goResult.break_temperature,
      duration: goResult.duration_minutes,
      affectedPatients: [], // Golang 引擎不返回此字段，需要另外查询
      responsibleParty: undefined, // 可以从节点信息中获取
    };
  }

  /**
   * 从节点ID和影响范围推断节点类型
   */
  private inferNodeType(nodeId: string, affectedRange: string): NodeType {
    if (nodeId.includes('blood_bank') || affectedRange.includes('Blood Bank')) {
      return NodeType.BLOOD_BANK;
    }
    if (nodeId.includes('transport') || affectedRange.includes('In Transit')) {
      return NodeType.TRANSPORT;
    }
    if (nodeId.includes('ward') || affectedRange.includes('Ward')) {
      return NodeType.WARD;
    }
    if (nodeId.includes('patient') || affectedRange.includes('Patient')) {
      return NodeType.PATIENT;
    }
    return NodeType.WARD; // 默认
  }

  /**
   * 检查 Golang 引擎是否可用
   * 健康检查更宽松：只要引擎进程能响应（即使返回错误），就认为引擎可用
   */
  async checkHealth(): Promise<boolean> {
    return new Promise(resolve => {
      try {
        const child = spawn(this.executablePath, [], {
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
        });

        let stdout = '';

        const timeoutId = setTimeout(() => {
          child.kill('SIGTERM');
          resolve(false);
        }, this.timeout);

        child.stdout.on('data', data => {
          stdout += data.toString();
        });

        child.on('error', () => {
          clearTimeout(timeoutId);
          resolve(false);
        });

        child.on('close', () => {
          clearTimeout(timeoutId);
          // 只要引擎有响应（stdout 不为空），就认为健康
          // 即使返回错误响应，也说明引擎在运行
          resolve(stdout.trim().length > 0);
        });

        // 发送测试输入
        const testInput = JSON.stringify({
          graph: { nodes: [], edges: [] },
          target_bag: 'TEST-HEALTH-CHECK',
        });
        child.stdin.write(testInput);
        child.stdin.end();
      } catch {
        resolve(false);
      }
    });
  }
}

/**
 * 从环境变量创建 GolangEngine 实例
 */
export function createGolangEngineFromEnv(): GolangEngine {
  return new GolangEngine();
}

// 导出类引用（用于测试 mock）
export { GolangEngine as GolangEngineClass };
