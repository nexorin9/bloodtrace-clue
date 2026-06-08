/**
 * 线索链与归因路由
 * POST /api/trace/clue-chain - 生成线索链
 * POST /api/trace/attribution - 生成归因单
 * GET  /api/trace/graph - 获取当前图状态
 */

import { Router, Request, Response, NextFunction } from 'express';
import { DataStore } from '../store';
import { ClueCard } from '../../engine/types';

export const traceRouter = Router();

/**
 * 获取数据存储实例
 */
function getDataStore(req: Request): DataStore {
  return req.app.locals.dataStore as DataStore;
}

/**
 * POST /api/trace/clue-chain
 * 生成线索链
 */
traceRouter.post('/clue-chain', (req: Request, res: Response, next: NextFunction) => {
  try {
    const dataStore = getDataStore(req);
    const { bloodBagId } = req.body;

    if (!bloodBagId) {
      res.status(400).json({
        success: false,
        error: 'bloodBagId is required',
      });
      return;
    }

    // 确保图已构建
    dataStore.buildGraph();

    const clueGenerator = dataStore.getClueGenerator();
    const clues = clueGenerator.generateClueChain(bloodBagId);

    if (clues.length === 0) {
      res.status(404).json({
        success: false,
        error: `No data found for bloodBagId: ${bloodBagId}`,
      });
      return;
    }

    res.json({
      success: true,
      bloodBagId,
      clueCount: clues.length,
      clues: clues.map((clue: ClueCard) => ({
        cardNumber: clue.cardNumber,
        nodeId: clue.nodeId,
        nodeName: clue.nodeName,
        nodeType: clue.nodeType,
        temperature: clue.temperature,
        status: clue.status,
        timestamp: clue.timestamp,
        duration: clue.duration,
        responsibleParty: clue.responsibleParty,
        suggestion: clue.suggestion,
        verified: clue.verified,
      })),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/trace/attribution
 * 生成归因单
 */
traceRouter.post('/attribution', (req: Request, res: Response, next: NextFunction) => {
  try {
    const dataStore = getDataStore(req);
    const { bloodBagId, patientId } = req.body;

    if (!bloodBagId) {
      res.status(400).json({
        success: false,
        error: 'bloodBagId is required',
      });
      return;
    }

    // 确保图已构建
    dataStore.buildGraph();

    const analyzer = dataStore.getAttributionAnalyzer();
    const result = analyzer.analyze(bloodBagId, patientId);

    if (!result) {
      res.status(404).json({
        success: false,
        error: `No attribution found for bloodBagId: ${bloodBagId}`,
      });
      return;
    }

    res.json({
      success: true,
      bloodBagId,
      attribution: {
        bloodBagId: result.bloodBagId,
        breakNodeId: result.breakNodeId,
        breakNodeName: result.breakNodeName,
        breakNodeType: result.breakNodeType,
        breakTime: result.breakTime,
        breakTemperature: result.breakTemperature,
        duration: result.duration,
        affectedPatients: result.affectedPatients,
        responsibleParty: result.responsibleParty,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/trace/graph
 * 获取当前图状态
 */
traceRouter.get('/graph', (req: Request, res: Response, next: NextFunction) => {
  try {
    const dataStore = getDataStore(req);
    const graph = dataStore.getGraph();

    const nodes = graph.getAllNodes();
    const edges = graph.getAllEdges();

    res.json({
      success: true,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      nodes: nodes.map(n => ({
        id: n.id,
        name: n.name,
        type: n.type,
        location: n.location,
        responsibleParty: n.responsibleParty,
      })),
      edges: edges.map(e => ({
        id: e.id,
        sourceNodeId: e.sourceNodeId,
        targetNodeId: e.targetNodeId,
        bloodBagId: e.bloodBagId,
        temperature: e.temperature,
        timestamp: e.timestamp,
        duration: e.duration,
        status: e.status,
        sensorId: e.sensorId,
      })),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/trace/blood-bags
 * 获取所有血袋编号列表
 */
traceRouter.get('/blood-bags', (req: Request, res: Response, next: NextFunction) => {
  try {
    const dataStore = getDataStore(req);
    const iotData = dataStore.getIoTData();
    const hisData = dataStore.getHISData();

    const bloodBagIds = new Set<string>();
    iotData.forEach(r => bloodBagIds.add(r.bloodBagId));
    hisData.forEach(r => bloodBagIds.add(r.bloodBagId));

    res.json({
      success: true,
      bloodBagIds: Array.from(bloodBagIds),
      count: bloodBagIds.size,
    });
  } catch (error) {
    next(error);
  }
});
