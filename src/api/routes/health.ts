/**
 * 健康检查路由
 * GET /api/health - 服务健康状态
 */

import { Router, Request, Response } from 'express';

export const healthRouter = Router();

/**
 * GET /api/health
 * 健康检查接口
 */
healthRouter.get('/', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'BloodTrace-Clue',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});
