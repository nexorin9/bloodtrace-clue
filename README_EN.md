# BloodTrace-Clue — Blood Transfusion Cold Chain Trace Puzzle Investigation Ledger

Models blood transfusion cold chain "temperature anomaly → blood bag still infused" break events as puzzle clue chains. The system extracts contradictions from IoT temperature data and HIS transfusion execution records, outputs "clue card style" step-by-step investigation cards, users verify step by step following the clues, and finally generates a "cold chain conduction break attribution report".

The core is a rule engine + graph correlation, with LLM only assisting to generate cold chain break explanatory text (**non-core decision chain**).

## Features

- **Cold Chain Graph Modeling**: Models the entire blood transfusion chain (blood bank → transport → ward → patient) as a directed graph
- **Conduction Chain Traversal**: Traces backward from the end (patient) to find the earliest break node
- **Clue Chain Generation**: Splits the break path into N clue cards, each containing status, temperature, responsible party, and suggested action
- **Attribution Analysis**: Locates the first temperature exceeded node, generates attribution report
- **Multi-mode Support**:
  - CLI mode: Command line output of clue chain and attribution report
  - API mode: Express REST API service
  - Interactive mode: TUI step-by-step investigation interface
- **Enterprise WeChat Alert** (optional): Push alert card when cold chain breaks

## Tech Stack

- **Main Service**: TypeScript / Node.js + Express
- **Core Reasoning Engine**: Golang (optional, compiled as standalone executable)
- **LLM Assistance**: Used for generating reasoning narrative text (non-core decision chain)

## Dependencies

### npm Dependencies

| Package | Version | Description |
|---------|---------|-------------|
| express | ^5.2.1 | Web service framework |
| cors | ^2.8.6 | CORS middleware |
| helmet | ^8.2.0 | Security middleware |
| inquirer | ^8.2.7 | Interactive CLI |

### Dev Dependencies

| Package | Version | Description |
|---------|---------|-------------|
| typescript | ^6.0.3 | TypeScript compiler |
| ts-node | ^10.9.2 | TypeScript execution environment |
| jest | ^30.4.2 | Unit test framework |
| ts-jest | ^29.4.11 | Jest TypeScript support |
| supertest | ^7.2.2 | API integration testing |
| eslint | ^10.4.1 | Code linting |
| prettier | ^3.8.3 | Code formatting |
| @types/* | - | TypeScript type definitions |

### Golang Dependencies (Optional)

| Module | Version | Description |
|--------|---------|-------------|
| golang | 1.21+ | Core reasoning engine |

## Directory Structure

```
bloodtrace-clue/
├── src/
│   ├── api/          # Express REST API
│   ├── cli/          # CLI command line tool
│   ├── data/         # IoT and HIS data access
│   ├── engine/       # Cold chain graph, attribution, clue chain core engine
│   ├── reports/      # Report generation
│   ├── notifications/ # Enterprise WeChat notifications
│   └── utils/        # Utility functions
├── golang/           # Golang core reasoning engine (optional)
├── data/             # Sample data
├── README.md
├── .gitignore
├── package.json
└── buymeacoffee.png
```

## Installation Guide

```bash
# Clone the project
git clone <repository-url>
cd bloodtrace-clue

# Install dependencies
npm install

# Build the project
npm run build
```

## Usage

### CLI Mode

```bash
# Generate clue chain
npm run cli -- trace --input data/sample_iot.json --his data/sample_his.json

# Generate attribution report
npm run cli -- attribution --input data/sample_iot.json --his data/sample_his.json

# Interactive mode (step-by-step investigation)
npm run cli -- interactive --input data/sample_iot.json --his data/sample_his.json
```

### API Mode

```bash
# Build the project
npm run build

# Start the service
npm start

# Development mode (hot reload)
npm run dev
```

### Interactive Mode

Interactive mode provides TUI step-by-step investigation interface, users verify step by step following the clues, and finally generate an attribution report.

## API Documentation

### Health Check

**GET** `/api/health`

Check if the service is running normally.

**Response Example:**
```json
{
  "status": "ok",
  "timestamp": "2026-06-08T10:00:00.000Z"
}
```

### Data Upload

**POST** `/api/data/iot`

Upload IoT temperature data.

**Request Body:**
```json
[
  {
    "bagId": "BAG001",
    "sensorId": "SENSOR001",
    "temperature": 4.5,
    "timestamp": "2026-06-08T08:00:00.000Z",
    "location": "blood_bank"
  }
]
```

**POST** `/api/data/his`

Upload HIS transfusion records.

**Request Body:**
```json
[
  {
    "bagId": "BAG001",
    "patientId": "P001",
    "patientName": "Zhang San",
    "bedNo": "001",
    "transfusionStart": "2026-06-08T09:00:00.000Z",
    "transfusionEnd": "2026-06-08T11:00:00.000Z",
    "nurse": "Li Nurse",
    "wardNo": "WARD001"
  }
]
```

### Clue Chain and Attribution

**POST** `/api/trace/clue-chain`

Generate clue chain report.

**Request Body:**
```json
{
  "iotData": [...],
  "hisData": [...]
}
```

**Response Example:**
```json
{
  "clueChain": [
    {
      "clueId": 1,
      "nodeName": "Blood Bank Outbound",
      "nodeStatus": "Temperature Normal",
      "temperature": 4.0,
      "timeWindow": "2026-06-08T06:00:00.000Z - 2026-06-08T07:00:00.000Z",
      "responsibleParty": "Blood Bank",
      "suggestedAction": "Confirm outbound records are complete"
    },
    {
      "clueId": 2,
      "nodeName": "Transport Transit",
      "nodeStatus": "Temperature Anomaly",
      "temperature": 8.5,
      "timeWindow": "2026-06-08T07:00:00.000Z - 2026-06-08T07:30:00.000Z",
      "responsibleParty": "Transport Company",
      "suggestedAction": "Check transport vehicle temperature control equipment"
    }
  ],
  "totalClues": 2,
  "generatedAt": "2026-06-08T10:00:00.000Z"
}
```

**POST** `/api/trace/attribution`

Generate attribution report.

**Response Example:**
```json
{
  "attribution": {
    "bagId": "BAG001",
    "breakpointNode": "Transport Transit",
    "breakpointTime": "2026-06-08T07:15:00.000Z",
    "breakpointTemperature": 8.5,
    "duration": 15,
    "affectedRange": "This blood bag has been infused to patient P001",
    "suggestedAction": "Immediately notify attending physician, closely monitor patient condition",
    "responsibleParty": "Transport Company"
  },
  "generatedAt": "2026-06-08T10:00:00.000Z"
}
```

## Examples

### Example 1: CLI Generate Clue Chain

```bash
npm run cli -- trace --input data/sample_iot.json --his data/sample_his.json
```

**Output:**
```
===== Blood Transfusion Cold Chain Clue Chain =====

Clue #1: Blood Bank Outbound
├ Node Status: Temperature Normal (4.0°C)
├ Time Window: 2026-06-08 06:00 - 07:00
├ Responsible Party: Blood Bank
└ Suggested Action: Confirm outbound records complete

Clue #2: Transport Transit
├ Node Status: Temperature Anomaly (8.5°C) ⚠️
├ Time Window: 2026-06-08 07:00 - 07:30
├ Responsible Party: Transport Company
└ Suggested Action: Check transport vehicle temperature control equipment

Clue #3: Ward Reception
├ Node Status: Temperature Normal (5.0°C)
├ Time Window: 2026-06-08 07:30 - 08:00
├ Responsible Party: Ward
└ Suggested Action: Confirm reception records

===== Breakpoint定位 =====
Earliest Break Node: Transport Transit (07:15:00, Temperature 8.5°C)
```

### Example 2: API Complete Flow

```bash
# 1. Start the service
npm start &

# 2. Upload IoT data
curl -X POST http://localhost:3000/api/data/iot \
  -H "Content-Type: application/json" \
  -d @data/sample_iot.json

# 3. Upload HIS data
curl -X POST http://localhost:3000/api/data/his \
  -H "Content-Type: application/json" \
  -d @data/sample_his.json

# 4. Generate clue chain
curl -X POST http://localhost:3000/api/trace/clue-chain \
  -H "Content-Type: application/json" \
  -d '{"iotData": [], "hisData": []}'

# 5. Generate attribution report
curl -X POST http://localhost:3000/api/trace/attribution \
  -H "Content-Type: application/json" \
  -d '{"iotData": [], "hisData": []}'
```

## Configuration

Environment variables (see .env.example):

```bash
# LLM API Configuration (optional, for generating reasoning narrative)
API_KEY=your_api_key_here
API_BASE_URL=https://api.example.com/v1

# Enterprise WeChat Alert Configuration (optional)
WECHAT_WEBHOOK_URL=https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxx
```

### Configuration Options

| Variable Name | Required | Description |
|---------------|----------|-------------|
| API_KEY | No | LLM API key (if not filled, uses local rule engine) |
| API_BASE_URL | No | LLM API address |
| WECHAT_WEBHOOK_URL | No | Enterprise WeChat Webhook address |

- `API_KEY`: LLM API key
- `API_BASE_URL`: LLM API address
- `WECHAT_WEBHOOK_URL`: Enterprise WeChat Webhook address