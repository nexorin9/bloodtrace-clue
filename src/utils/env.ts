/**
 * 环境变量工具模块
 * BloodTrace-Clue 配置管理
 */

/**
 * 获取环境变量值
 * @param key 环境变量名
 * @param defaultValue 默认值（可选）
 * @returns 环境变量值或默认值
 */
export function getEnv(key: string, defaultValue?: string): string | undefined {
  return process.env[key] ?? defaultValue;
}

/**
 * 获取必需的环境变量
 * @param key 环境变量名
 * @returns 环境变量值
 * @throws 如果环境变量未设置
 */
export function getRequiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`缺少必需的环境变量: ${key}`);
  }
  return value;
}

/**
 * 获取数值类型环境变量
 * @param key 环境变量名
 * @param defaultValue 默认值
 * @returns 数值
 */
export function getNumberEnv(key: string, defaultValue: number): number {
  const value = process.env[key];
  if (!value) {
    return defaultValue;
  }
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * 获取布尔类型环境变量
 * @param key 环境变量名
 * @param defaultValue 默认值
 * @returns 布尔值
 */
export function getBooleanEnv(key: string, defaultValue: boolean): boolean {
  const value = process.env[key];
  if (!value) {
    return defaultValue;
  }
  return value.toLowerCase() === 'true' || value === '1';
}

// 特定配置项快捷访问

export const CONFIG = {
  // API 配置
  get apiKey(): string {
    return getRequiredEnv('API_KEY');
  },
  get apiBaseUrl(): string {
    return getEnv('API_BASE_URL', 'https://api.anthropic.com') ?? 'https://api.anthropic.com';
  },
  get llmModel(): string {
    return getEnv('LLM_MODEL', 'claude-sonnet-4-20250514') ?? 'claude-sonnet-4-20250514';
  },
  get llmTimeout(): number {
    return getNumberEnv('LLM_TIMEOUT', 30000);
  },

  // 企业微信配置
  get wechatWebhookUrl(): string | undefined {
    return getEnv('WECHAT_WEBHOOK_URL');
  },

  // 服务配置
  get port(): number {
    return getNumberEnv('PORT', 3000);
  },
  get nodeEnv(): string {
    return getEnv('NODE_ENV', 'development') ?? 'development';
  },
};
