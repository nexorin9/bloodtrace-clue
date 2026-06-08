# BloodTrace-Clue — 输血冷链传导链谜题线索排查台

将输血冷链「温度异常→血袋仍被输注」断裂事件建模为谜题线索链。系统从IoT温度数据和HIS输注执行记录中提取矛盾点，输出「线索牌式」分步排查卡片，用户按线索逐步核实，最终生成「冷链传导断裂归因单」。

核心为规则引擎+图关联，LLM仅辅助生成冷链断裂说明文案（**非核心判别链**）。

## 功能特性

- **冷链图建模**：将输血全链路（血库→运输→病房→患者）建模为有向图
- **传导链遍历**：从末端（患者）倒推最早断裂节点
- **线索链生成**：将断裂路径拆分为N个线索卡片，每卡包含状态、温度、责任方、建议动作
- **归因分析**：找到第一个温度超限节点，生成归因单
- **多模式支持**：
  - CLI 模式：命令行输出线索链和归因单
  - API 模式：Express REST API 服务
  - 交互模式：TUI 分步排查界面
- **企业微信告警**（可选）：冷链断裂时推送告警卡片

## 技术栈

- **主服务**：TypeScript / Node.js + Express
- **核心推理引擎**：Golang（可选，编译为独立可执行文件）
- **LLM 辅助**：用于生成推理旁白文案（非核心判别链）

## 依赖

### npm 依赖

| 包名 | 版本 | 说明 |
|------|------|------|
| express | ^5.2.1 | Web 服务框架 |
| cors | ^2.8.6 | CORS 中间件 |
| helmet | ^8.2.0 | 安全中间件 |
| inquirer | ^8.2.7 | 交互式 CLI |

### 开发依赖

| 包名 | 版本 | 说明 |
|------|------|------|
| typescript | ^6.0.3 | TypeScript 编译器 |
| ts-node | ^10.9.2 | TypeScript 执行环境 |
| jest | ^30.4.2 | 单元测试框架 |
| ts-jest | ^29.4.11 | Jest TypeScript 支持 |
| supertest | ^7.2.2 | API 集成测试 |
| eslint | ^10.4.1 | 代码检查 |
| prettier | ^3.8.3 | 代码格式化 |
| @types/* | - | TypeScript 类型定义 |

### Golang 依赖（可选）

| 模块 | 版本 | 说明 |
|------|------|------|
| golang | 1.21+ | 核心推理引擎 |

## 目录结构

```
bloodtrace-clue/
├── src/
│   ├── api/          # Express REST API
│   ├── cli/          # CLI 命令行工具
│   ├── data/         # IoT 和 HIS 数据接入
│   ├── engine/       # 冷链图、归因、线索链核心引擎
│   ├── reports/      # 报告生成
│   ├── notifications/ # 企业微信通知
│   └── utils/        # 工具函数
├── golang/           # Golang 核心推理引擎（可选）
├── data/             # 示例数据
├── README.md
├── .gitignore
├── package.json
└── buymeacoffee.png
```

## 安装指南

```bash
# 克隆项目
git clone <repository-url>
cd bloodtrace-clue

# 安装依赖
npm install

# 构建项目
npm run build
```

## 使用方法

### CLI 模式

```bash
# 生成线索链
npm run cli -- trace --input data/sample_iot.json --his data/sample_his.json

# 生成归因单
npm run cli -- attribution --input data/sample_iot.json --his data/sample_his.json

# 交互模式（分步排查）
npm run cli -- interactive --input data/sample_iot.json --his data/sample_his.json
```

### API 模式

```bash
# 构建项目
npm run build

# 启动服务
npm start

# 开发模式（热重载）
npm run dev
```

### 交互模式

交互模式提供 TUI 分步排查界面，用户按线索逐步核实，最终生成归因单。

## API文档

### 健康检查

**GET** `/api/health`

检查服务是否正常运行。

**响应示例：**
```json
{
  "status": "ok",
  "timestamp": "2026-06-08T10:00:00.000Z"
}
```

### 数据上传

**POST** `/api/data/iot`

上传 IoT 温度数据。

**请求体：**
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

上传 HIS 输注记录。

**请求体：**
```json
[
  {
    "bagId": "BAG001",
    "patientId": "P001",
    "patientName": "张三",
    "bedNo": "001",
    "transfusionStart": "2026-06-08T09:00:00.000Z",
    "transfusionEnd": "2026-06-08T11:00:00.000Z",
    "nurse": "李护士",
    "wardNo": "WARD001"
  }
]
```

### 线索链与归因

**POST** `/api/trace/clue-chain`

生成线索链报告。

**请求体：**
```json
{
  "iotData": [...],
  "hisData": [...]
}
```

**响应示例：**
```json
{
  "clueChain": [
    {
      "clueId": 1,
      "nodeName": "血库出库",
      "nodeStatus": "温度正常",
      "temperature": 4.0,
      "timeWindow": "2026-06-08T06:00:00.000Z - 2026-06-08T07:00:00.000Z",
      "responsibleParty": "血库",
      "suggestedAction": "确认出库记录完整"
    },
    {
      "clueId": 2,
      "nodeName": "运输中转",
      "nodeStatus": "温度异常",
      "temperature": 8.5,
      "timeWindow": "2026-06-08T07:00:00.000Z - 2026-06-08T07:30:00.000Z",
      "responsibleParty": "运输公司",
      "suggestedAction": "检查运输车辆温控设备"
    }
  ],
  "totalClues": 2,
  "generatedAt": "2026-06-08T10:00:00.000Z"
}
```

**POST** `/api/trace/attribution`

生成归因单。

**响应示例：**
```json
{
  "attribution": {
    "bagId": "BAG001",
    "breakpointNode": "运输中转",
    "breakpointTime": "2026-06-08T07:15:00.000Z",
    "breakpointTemperature": 8.5,
    "duration": 15,
    "affectedRange": "该血袋已被输注至患者 P001",
    "suggestedAction": "立即通知主诊医师，密切观察患者情况",
    "responsibleParty": "运输公司"
  },
  "generatedAt": "2026-06-08T10:00:00.000Z"
}
```

## 示例

### 示例1：CLI 生成线索链

```bash
npm run cli -- trace --input data/sample_iot.json --his data/sample_his.json
```

**输出：**
```
===== 输血冷链线索链 =====

线索 #1：血库出库
├节点状态：温度正常（4.0°C）
├ 时间窗口：2026-06-08 06:00 - 07:00
├ 责任方：血库
└ 建议动作：确认出库记录完整

线索 #2：运输中转
├ 节点状态：温度异常（8.5°C）⚠️
├ 时间窗口：2026-06-08 07:00 - 07:30
├ 责任方：运输公司
└ 建议动作：检查运输车辆温控设备

线索 #3：病房接收
├ 节点状态：温度正常（5.0°C）
├ 时间窗口：2026-06-08 07:30 - 08:00
├ 责任方：病房
└ 建议动作：确认接收记录

===== 断裂点定位 =====
最早断裂节点：运输中转（07:15:00，温度8.5°C）
```

### 示例2：API 完整流程

```bash
# 1. 启动服务
npm start &

# 2. 上传 IoT 数据
curl -X POST http://localhost:3000/api/data/iot \
  -H "Content-Type: application/json" \
  -d @data/sample_iot.json

# 3. 上传 HIS 数据
curl -X POST http://localhost:3000/api/data/his \
  -H "Content-Type: application/json" \
  -d @data/sample_his.json

# 4. 生成线索链
curl -X POST http://localhost:3000/api/trace/clue-chain \
  -H "Content-Type: application/json" \
  -d '{"iotData": [], "hisData": []}'

# 5. 生成归因单
curl -X POST http://localhost:3000/api/trace/attribution \
  -H "Content-Type: application/json" \
  -d '{"iotData": [], "hisData": []}'
```

## 配置

环境变量（参考 .env.example）：

```bash
# LLM API 配置（可选，用于生成推理旁白）
API_KEY=your_api_key_here
API_BASE_URL=https://api.example.com/v1

# 企业微信告警配置（可选）
WECHAT_WEBHOOK_URL=https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxx
```

### 配置项说明

| 变量名 | 必填 | 说明 |
|--------|------|------|
| API_KEY | 否 | LLM API 密钥（不填则使用本地规则引擎） |
| API_BASE_URL | 否 | LLM API 地址 |
| WECHAT_WEBHOOK_URL | 否 | 企业微信 Webhook 地址 |

- `API_KEY`：LLM API 密钥
- `API_BASE_URL`：LLM API 地址
- `WECHAT_WEBHOOK_URL`：企业微信 Webhook 地址

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |