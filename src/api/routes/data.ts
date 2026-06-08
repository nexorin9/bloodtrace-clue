/**
 * 数据上传路由
 * POST /api/data/iot - 上传 IoT 温度数据
 * POST /api/data/his - 上传 HIS 输注记录
 * GET  /api/data/status - 获取当前数据状态
 */

import { Router, Request, Response, NextFunction } from 'express';
import { DataStore } from '../store';

export const dataRouter = Router();

/**
 * 获取数据存储实例
 */
function getDataStore(req: Request): DataStore {
  return req.app.locals.dataStore as DataStore;
}

/**
 * POST /api/data/iot
 * 上传 IoT 温度数据
 */
dataRouter.post('/iot', (req: Request, res: Response, next: NextFunction) => {
  try {
    const dataStore = getDataStore(req);
    const { records } = req.body;

    if (!records || !Array.isArray(records)) {
      res.status(400).json({
        success: false,
        error: 'Invalid request: records must be an array',
      });
      return;
    }

    // 验证并标准化数据
    const validatedRecords = records.map((record: Record<string, unknown>) => {
      // 直接使用记录中的字段，构造 IoTTemperatureRecord 格式
      return {
        bloodBagId: String(record.bloodBagId),
        sensorId: String(record.sensorId),
        temperature: Number(record.temperature),
        timestamp: String(record.timestamp),
        location: String(record.location),
        nodeId: record.nodeId ? String(record.nodeId) : undefined,
      };
    });

    // 添加到数据存储
    dataStore.addIoTData(validatedRecords);

    // 重新构建图
    dataStore.buildGraph();

    const stats = dataStore.getStatistics();

    res.json({
      success: true,
      message: `已接收 ${validatedRecords.length} 条 IoT温度记录`,
      total: stats.iotCount,
      bloodBagCount: stats.bloodBagCount,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/data/his
 * 上传 HIS 输注记录
 */
dataRouter.post('/his', (req: Request, res: Response, next: NextFunction) => {
  try {
    const dataStore = getDataStore(req);
    const { records } = req.body;

    if (!records || !Array.isArray(records)) {
      res.status(400).json({
        success: false,
        error: 'Invalid request: records must be an array',
      });
      return;
    }

    // 验证并标准化数据
    const validatedRecords = records.map((record: Record<string, unknown>) => ({
      bloodBagId: String(record.bloodBagId),
      patientId: String(record.patientId),
      patientName: String(record.patientName),
      bedNumber: String(record.bedNumber),
      wardNumber: String(record.wardNumber),
      transfusionStartTime: String(record.transfusionStartTime),
      transfusionEndTime: String(record.transfusionEndTime),
      executingNurse: String(record.executingNurse),
      bloodType: record.bloodType ? String(record.bloodType) : undefined,
      volume: record.volume ? Number(record.volume) : undefined,
    }));

    // 添加到数据存储
    dataStore.addHISData(validatedRecords);

    // 重新构建图
    dataStore.buildGraph();

    const stats = dataStore.getStatistics();

    res.json({
      success: true,
      message: `已接收 ${validatedRecords.length} 条 HIS 输注记录`,
      total: stats.hisCount,
      bloodBagCount: stats.bloodBagCount,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/data/status
 * 获取当前数据状态
 */
dataRouter.get('/status', (req: Request, res: Response, next: NextFunction) => {
  try {
    const dataStore = getDataStore(req);
    const stats = dataStore.getStatistics();

    res.json({
      success: true,
      statistics: stats,
      iotDataSample: stats.iotCount > 0 ? dataStore.getIoTData().slice(0, 2) : [],
      hisDataSample: stats.hisCount > 0 ? dataStore.getHISData().slice(0, 2) : [],
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/data/clear
 * 清空所有数据
 */
dataRouter.delete('/clear', (req: Request, res: Response, next: NextFunction) => {
  try {
    const dataStore = getDataStore(req);
    dataStore.clearAll();

    res.json({
      success: true,
      message: '所有数据已清空',
    });
  } catch (error) {
    next(error);
  }
});
