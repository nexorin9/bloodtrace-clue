/**
 * API Integration Tests
 * BloodTrace-Clue - 输血冷链传导链谜题线索排查台
 */

/// <reference types="jest" />

import request from 'supertest';
import { createApp } from './server';
import { Application } from 'express';

// Sample IoT data
const sampleIoTData = {
  records: [
    {
      bloodBagId: 'BT-20260608-001',
      sensorId: 'SENSOR-001',
      temperature: 4.2,
      timestamp: '2026-06-08T08:00:00Z',
      location: '中心血库-A区储血冰箱',
      nodeId: 'blood-bank-01',
    },
    {
      bloodBagId: 'BT-20260608-001',
      sensorId: 'SENSOR-002',
      temperature: 6.5,
      timestamp: '2026-06-08T10:30:00Z',
      location: '运输车-01',
      nodeId: 'transport-01',
    },
    {
      bloodBagId: 'BT-20260608-001',
      sensorId: 'SENSOR-003',
      temperature: 5.8,
      timestamp: '2026-06-08T14:00:00Z',
      location: '3号楼病房-301',
      nodeId: 'ward-301',
    },
  ],
};

// Sample HIS data
const sampleHISData = {
  records: [
    {
      bloodBagId: 'BT-20260608-001',
      patientId: 'P001',
      patientName: '张*',
      bedNumber: '301-01',
      wardNumber: '3号楼病房',
      transfusionStartTime: '2026-06-08T14:00:00Z',
      transfusionEndTime: '2026-06-08T16:00:00Z',
      executingNurse: '李*',
      bloodType: 'A',
      volume: 400,
    },
  ],
};

// Sample with temperature anomaly
const sampleIoTWithAnomaly = {
  records: [
    {
      bloodBagId: 'BT-20260608-002',
      sensorId: 'SENSOR-004',
      temperature: 3.9,
      timestamp: '2026-06-08T06:00:00Z',
      location: '中心血库-A区储血冰箱',
      nodeId: 'blood-bank-01',
    },
    {
      bloodBagId: 'BT-20260608-002',
      sensorId: 'SENSOR-005',
      temperature: 12.3,
      timestamp: '2026-06-08T09:00:00Z',
      location: '运输车-02',
      nodeId: 'transport-02',
    },
    {
      bloodBagId: 'BT-20260608-002',
      sensorId: 'SENSOR-006',
      temperature: 11.8,
      timestamp: '2026-06-08T11:30:00Z',
      location: '5号楼病房-501',
      nodeId: 'ward-501',
    },
  ],
};

describe('API Integration Tests', () => {
  let app: Application;

  beforeAll(() => {
    app = createApp();
  });

  beforeEach(() => {
    // Clear data before each test by calling the clear endpoint
  });

  describe('GET /api/health', () => {
    it('should return health status', async () => {
      const response = await request(app).get('/api/health');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('status', 'ok');
      expect(response.body).toHaveProperty('service', 'BloodTrace-Clue');
      expect(response.body).toHaveProperty('version', '1.0.0');
      expect(response.body).toHaveProperty('timestamp');
    });
  });

  describe('POST /api/data/iot', () => {
    it('should upload IoT data successfully', async () => {
      // Clear any existing data first
      await request(app).delete('/api/data/clear');

      const response = await request(app)
        .post('/api/data/iot')
        .send(sampleIoTData)
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('message');
      expect(response.body.message).toContain('3 条 IoT温度记录');
      expect(response.body).toHaveProperty('total', 3);
      expect(response.body).toHaveProperty('bloodBagCount', 1);
    });

    it('should reject invalid request without records', async () => {
      const response = await request(app)
        .post('/api/data/iot')
        .send({})
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error');
    });

    it('should reject non-array records', async () => {
      const response = await request(app)
        .post('/api/data/iot')
        .send({ records: 'not an array' })
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('success', false);
    });

    it('should accumulate IoT data on multiple uploads', async () => {
      // Clear first
      await request(app).delete('/api/data/clear');

      // First upload
      await request(app)
        .post('/api/data/iot')
        .send({ records: [sampleIoTData.records[0]] })
        .set('Content-Type', 'application/json');

      // Second upload
      const response = await request(app)
        .post('/api/data/iot')
        .send({ records: [sampleIoTData.records[1]] })
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(200);
      expect(response.body.total).toBe(2);
    });
  });

  describe('POST /api/data/his', () => {
    it('should upload HIS data successfully', async () => {
      // Clear any existing data first
      await request(app).delete('/api/data/clear');

      const response = await request(app)
        .post('/api/data/his')
        .send(sampleHISData)
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('message');
      expect(response.body.message).toContain('1 条 HIS 输注记录');
      expect(response.body).toHaveProperty('total', 1);
      expect(response.body).toHaveProperty('bloodBagCount', 1);
    });

    it('should reject invalid request without records', async () => {
      const response = await request(app)
        .post('/api/data/his')
        .send({})
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('success', false);
    });

    it('should reject non-array records', async () => {
      const response = await request(app)
        .post('/api/data/his')
        .send({ records: 123 })
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('success', false);
    });
  });

  describe('GET /api/data/status', () => {
    it('should return data status', async () => {
      // Clear and upload some data
      await request(app).delete('/api/data/clear');

      await request(app)
        .post('/api/data/iot')
        .send(sampleIoTData)
        .set('Content-Type', 'application/json');

      const response = await request(app).get('/api/data/status');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('statistics');
      expect(response.body.statistics).toHaveProperty('iotCount', 3);
    });

    it('should return empty statistics when no data', async () => {
      await request(app).delete('/api/data/clear');

      const response = await request(app).get('/api/data/status');

      expect(response.status).toBe(200);
      expect(response.body.statistics.iotCount).toBe(0);
      expect(response.body.statistics.hisCount).toBe(0);
    });
  });

  describe('DELETE /api/data/clear', () => {
    it('should clear all data', async () => {
      // Upload data first
      await request(app)
        .post('/api/data/iot')
        .send(sampleIoTData)
        .set('Content-Type', 'application/json');

      // Clear data
      const response = await request(app).delete('/api/data/clear');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body.message).toContain('已清空');

      // Verify data is cleared
      const statusResponse = await request(app).get('/api/data/status');
      expect(statusResponse.body.statistics.iotCount).toBe(0);
    });
  });

  describe('POST /api/trace/clue-chain', () => {
    beforeEach(async () => {
      // Clear and upload data before each test
      await request(app).delete('/api/data/clear');
      await request(app)
        .post('/api/data/iot')
        .send(sampleIoTData)
        .set('Content-Type', 'application/json');
      await request(app)
        .post('/api/data/his')
        .send(sampleHISData)
        .set('Content-Type', 'application/json');
    });

    it('should generate clue chain for valid blood bag', async () => {
      const response = await request(app)
        .post('/api/trace/clue-chain')
        .send({ bloodBagId: 'BT-20260608-001' })
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('bloodBagId', 'BT-20260608-001');
      expect(response.body).toHaveProperty('clueCount');
      expect(response.body).toHaveProperty('clues');
      expect(Array.isArray(response.body.clues)).toBe(true);
    });

    it('should return 404 for non-existent blood bag', async () => {
      const response = await request(app)
        .post('/api/trace/clue-chain')
        .send({ bloodBagId: 'NON-EXISTENT' })
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('success', false);
    });

    it('should reject request without bloodBagId', async () => {
      const response = await request(app)
        .post('/api/trace/clue-chain')
        .send({})
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('success', false);
      expect(response.body.error).toContain('bloodBagId');
    });

    it('should return clue cards with correct structure', async () => {
      const response = await request(app)
        .post('/api/trace/clue-chain')
        .send({ bloodBagId: 'BT-20260608-001' })
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(200);
      const clues = response.body.clues;
      if (clues.length > 0) {
        const firstClue = clues[0];
        expect(firstClue).toHaveProperty('cardNumber');
        expect(firstClue).toHaveProperty('nodeId');
        expect(firstClue).toHaveProperty('nodeName');
        expect(firstClue).toHaveProperty('nodeType');
        expect(firstClue).toHaveProperty('temperature');
        expect(firstClue).toHaveProperty('status');
        expect(firstClue).toHaveProperty('timestamp');
      }
    });
  });

  describe('POST /api/trace/attribution', () => {
    beforeEach(async () => {
      // Clear and upload data before each test
      await request(app).delete('/api/data/clear');
      await request(app)
        .post('/api/data/iot')
        .send(sampleIoTWithAnomaly)
        .set('Content-Type', 'application/json');
    });

    it('should generate attribution for blood bag with anomaly', async () => {
      const response = await request(app)
        .post('/api/trace/attribution')
        .send({ bloodBagId: 'BT-20260608-002' })
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('bloodBagId', 'BT-20260608-002');
      expect(response.body).toHaveProperty('attribution');
    });

    it('should return 404 for non-existent blood bag', async () => {
      const response = await request(app)
        .post('/api/trace/attribution')
        .send({ bloodBagId: 'NON-EXISTENT' })
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('success', false);
    });

    it('should reject request without bloodBagId', async () => {
      const response = await request(app)
        .post('/api/trace/attribution')
        .send({})
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('success', false);
    });

    it('should return attribution with correct structure', async () => {
      const response = await request(app)
        .post('/api/trace/attribution')
        .send({ bloodBagId: 'BT-20260608-002' })
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(200);
      const attr = response.body.attribution;
      expect(attr).toHaveProperty('bloodBagId');
      expect(attr).toHaveProperty('breakNodeId');
      expect(attr).toHaveProperty('breakNodeName');
      expect(attr).toHaveProperty('breakNodeType');
      expect(attr).toHaveProperty('breakTime');
      expect(attr).toHaveProperty('breakTemperature');
      expect(attr).toHaveProperty('responsibleParty');
    });
  });

  describe('GET /api/trace/graph', () => {
    beforeEach(async () => {
      await request(app).delete('/api/data/clear');
      await request(app)
        .post('/api/data/iot')
        .send(sampleIoTData)
        .set('Content-Type', 'application/json');
      await request(app)
        .post('/api/data/his')
        .send(sampleHISData)
        .set('Content-Type', 'application/json');
    });

    it('should return graph state', async () => {
      const response = await request(app).get('/api/trace/graph');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('nodeCount');
      expect(response.body).toHaveProperty('edgeCount');
      expect(response.body).toHaveProperty('nodes');
      expect(response.body).toHaveProperty('edges');
    });

    it('should return empty graph when no data', async () => {
      await request(app).delete('/api/data/clear');

      const response = await request(app).get('/api/trace/graph');

      expect(response.status).toBe(200);
      expect(response.body.nodeCount).toBe(0);
      expect(response.body.edgeCount).toBe(0);
    });
  });

  describe('GET /api/trace/blood-bags', () => {
    beforeEach(async () => {
      await request(app).delete('/api/data/clear');
    });

    it('should return list of blood bag IDs', async () => {
      await request(app)
        .post('/api/data/iot')
        .send(sampleIoTData)
        .set('Content-Type', 'application/json');

      const response = await request(app).get('/api/trace/blood-bags');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('bloodBagIds');
      expect(Array.isArray(response.body.bloodBagIds)).toBe(true);
      expect(response.body).toHaveProperty('count');
    });

    it('should return empty list when no data', async () => {
      const response = await request(app).get('/api/trace/blood-bags');

      expect(response.status).toBe(200);
      expect(response.body.bloodBagIds).toHaveLength(0);
      expect(response.body.count).toBe(0);
    });
  });

  describe('Error Handler Middleware', () => {
    it('should handle JSON parse errors gracefully', async () => {
      const response = await request(app)
        .post('/api/data/iot')
        .send('{ invalid json }')
        .set('Content-Type', 'application/json');

      // Express's express.json() middleware will reject malformed JSON
      expect(response.status).toBe(400);
    });
  });

  describe('Full Workflow Integration', () => {
    it('should complete full trace workflow', async () => {
      // 1. Clear any existing data
      await request(app).delete('/api/data/clear');

      // 2. Upload IoT data
      const iotResponse = await request(app)
        .post('/api/data/iot')
        .send(sampleIoTData)
        .set('Content-Type', 'application/json');
      expect(iotResponse.status).toBe(200);

      // 3. Upload HIS data
      const hisResponse = await request(app)
        .post('/api/data/his')
        .send(sampleHISData)
        .set('Content-Type', 'application/json');
      expect(hisResponse.status).toBe(200);

      // 4. Check data status
      const statusResponse = await request(app).get('/api/data/status');
      expect(statusResponse.body.statistics.iotCount).toBe(3);
      expect(statusResponse.body.statistics.hisCount).toBe(1);

      // 5. Get blood bag list
      const bloodBagsResponse = await request(app).get('/api/trace/blood-bags');
      expect(bloodBagsResponse.body.bloodBagIds).toContain('BT-20260608-001');

      // 6. Get graph state
      const graphResponse = await request(app).get('/api/trace/graph');
      expect(graphResponse.status).toBe(200);
      expect(graphResponse.body.nodeCount).toBeGreaterThan(0);

      // 7. Generate clue chain
      const clueResponse = await request(app)
        .post('/api/trace/clue-chain')
        .send({ bloodBagId: 'BT-20260608-001' })
        .set('Content-Type', 'application/json');
      expect(clueResponse.status).toBe(200);
      expect(clueResponse.body.success).toBe(true);

      // 8. Generate attribution
      // For BT-20260608-001, all temperatures are normal, so attribution returns null (404)
      const attrResponse = await request(app)
        .post('/api/trace/attribution')
        .send({ bloodBagId: 'BT-20260608-001' })
        .set('Content-Type', 'application/json');
      // No anomaly means no attribution found - API returns 404
      expect(attrResponse.status).toBe(404);
      expect(attrResponse.body.success).toBe(false);
    });
  });
});