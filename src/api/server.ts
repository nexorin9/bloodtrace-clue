/**
 * Express 服务器入口
 * BloodTrace-Clue - 输血冷链传导链谜题线索排查台
 */

import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { dataRouter } from './routes/data';
import { traceRouter } from './routes/trace';
import { healthRouter } from './routes/health';
import { errorHandler } from './middleware/errorHandler';
import { DataStore } from './store';

/**
 * 创建并配置 Express 应用
 */
export function createApp(): Application {
  const app = express();

  // 初始化数据存储
  const dataStore = new DataStore();
  app.locals.dataStore = dataStore;

  // 中间件配置
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // 路由配置
  app.use('/api/health', healthRouter);
  app.use('/api/data', dataRouter);
  app.use('/api/trace', traceRouter);

  // 错误处理中间件（必须在最后）
  app.use(errorHandler);

  return app;
}

/**
 * 启动服务器
 */
export function startServer(port: number = 3000): ReturnType<Application['listen']> {
  const app = createApp();
  return app.listen(port, () => {
    console.log(`[BloodTrace-Clue] API 服务已启动，端口: ${port}`);
    console.log(`[BloodTrace-Clue] 健康检查: http://127.0.0.1:${port}/api/health`);
  });
}
