import https from 'https';
import { getEnv } from '../utils/env.js';

export interface WeChatAlert {
  bloodBagId: string;
  breakNode: string;
  breakTime: string;
  breakTemperature: number;
  duration: number;
  influenceRange: string;
  suggestedAction: string;
  jumpUrl?: string;
}

export interface WeChatMessage {
  msgtype: string;
  markdown?: {
    content: string;
  };
  text?: {
    content: string;
  };
  news?: {
    articles: Array<{
      title: string;
      description?: string;
      url: string;
      picurl?: string;
    }>;
  };
}

export class WeChatNotifier {
  private webhookUrl: string;
  private enabled: boolean;

  constructor() {
    this.webhookUrl = getEnv('WECHAT_WEBHOOK_URL') || '';
    this.enabled = !!this.webhookUrl && this.webhookUrl.length > 0;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private buildMarkdownAlert(alert: WeChatAlert): string {
    return [
      `## 🔴 输血冷链断裂告警`,
      ``,
      `**血袋编号**: ${alert.bloodBagId}`,
      `**断裂节点**: ${alert.breakNode}`,
      `**断裂时间**: ${alert.breakTime}`,
      `**断裂温度**: ${alert.breakTemperature}°C`,
      `**持续时长**: ${alert.duration} 分钟`,
      `**影响范围**: ${alert.influenceRange}`,
      ``,
      `###建议动作`,
      `${alert.suggestedAction}`,
      ``,
      alert.jumpUrl ? `[👉 查看详情](${alert.jumpUrl})` : '',
    ]
      .filter(line => line !== '')
      .join('\n');
  }

  private async postRequest(
    url: string,
    data: object
  ): Promise<{ success: boolean; response?: object }> {
    return new Promise(resolve => {
      try {
        const urlObj = new URL(url);
        const options = {
          hostname: urlObj.hostname,
          port: 443,
          path: urlObj.pathname + urlObj.search,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
        };

        const req = https.request(options, res => {
          let body = '';
          res.on('data', chunk => {
            body += chunk;
          });
          res.on('end', () => {
            try {
              const parsed = JSON.parse(body);
              resolve({ success: true, response: parsed });
            } catch {
              resolve({ success: false });
            }
          });
        });

        req.on('error', () => {
          resolve({ success: false });
        });

        req.setTimeout(10000, () => {
          req.destroy();
          resolve({ success: false });
        });

        req.write(JSON.stringify(data));
        req.end();
      } catch {
        resolve({ success: false });
      }
    });
  }

  async sendAlert(alert: WeChatAlert): Promise<boolean> {
    if (!this.enabled) {
      console.log('[WeChatNotifier] 企业微信通知未启用，跳过发送');
      return false;
    }

    const message: WeChatMessage = {
      msgtype: 'markdown',
      markdown: {
        content: this.buildMarkdownAlert(alert),
      },
    };

    const result = await this.postRequest(this.webhookUrl, message);
    if (result.success && result.response) {
      const resp = result.response as { errcode?: number };
      if (resp.errcode === 0) {
        console.log('[WeChatNotifier] 告警发送成功');
        return true;
      } else {
        console.error('[WeChatNotifier] 告警发送失败:', result.response);
        return false;
      }
    } else {
      console.error('[WeChatNotifier] 请求失败');
      return false;
    }
  }

  async sendTextMessage(content: string): Promise<boolean> {
    if (!this.enabled) {
      console.log('[WeChatNotifier] 企业微信通知未启用，跳过发送');
      return false;
    }

    const message: WeChatMessage = {
      msgtype: 'text',
      text: {
        content,
      },
    };

    const result = await this.postRequest(this.webhookUrl, message);
    if (result.success && result.response) {
      const resp = result.response as { errcode?: number };
      if (resp.errcode === 0) {
        console.log('[WeChatNotifier] 文本消息发送成功');
        return true;
      } else {
        console.error('[WeChatNotifier] 文本消息发送失败:', result.response);
        return false;
      }
    } else {
      console.error('[WeChatNotifier] 请求失败');
      return false;
    }
  }
}

export const weChatNotifier = new WeChatNotifier();
