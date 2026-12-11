# Unitree Console — 宇树机器人 3D 数字孪生控制终端

基于 **React + Three.js + TypeScript + Express + SQLite** 构建的前后端分离宇树机器人控制终端，默认展示最新一代 **Unitree G1 Edu（人形智能体）** 并支持切换 **Unitree Go2 Pro（四足机器狗）**。界面已适配桌面端、Android 与 iOS 触控手势与安全区，同时提供可直接供 Flutter 原生客户端调用的 REST API。

---

## 1. 项目文件结构说明

```text
.
├── .data/                        # 运行时自动生成，存放 SQLite 持久化数据库文件
│   └── unitree_console.db        # 存放账号、会话、机器人状态、关节参数、任务、诊断与审计日志
├── .env.example                  # 环境变量模板（可配置 PORT、GEMINI_API_KEY、APP_URL）
├── index.html                    # 前端 HTML 入口，配置移动端 viewport、PWA 标签与字体
├── metadata.json                 # 应用元信息（名称、描述与能力声明）
├── package.json                  # 项目依赖与启动/构建/校验脚本
├── server.ts                     # 后端 Express 服务入口（REST API、scrypt 鉴权、SQLite 操作与前端静态/Vite 挂载）
├── tsconfig.json                 # TypeScript 编译与路径别名配置
├── vite.config.ts                # Vite 打包与资源插件配置
└── src/
    ├── main.tsx                  # React 应用挂载入口
    ├── index.css                 # Tailwind CSS v4 全局样式、等宽数字与 iOS/Android 安全区样式
    ├── App.tsx                   # 主应用框架（顶部导航栏、移动端底栏、3D 主控台、状态同步与键盘/摇杆控制）
    ├── types/
    │   └── unitree.ts            # 前后端共用的 TypeScript 数据模型定义
    ├── services/
    │   └── api.ts                # 前端 REST API 请求封装（在内存中管理 Bearer 登录令牌）
    ├── three/
    │   └── unitreeModels.ts      # Three.js 程序化 3D 模型与运动学引擎（G1 人形与 Go2 四足模型、爆炸视图、步态插值）
    └── components/
        ├── RobotViewport3D.tsx   # 360° 3D 视口组件（PBR 光照、3D 激光点云环、射线点击选件、相机视角预设）
        ├── LidarSlamCanvas.tsx   # 实时 2D 激光雷达 SLAM 避障与规划路径画布
        ├── JointInspectorSheet.tsx # 关节与零件参数检视面板（桌面右侧抽屉 / 移动端上滑面板，含角度调试与零位校准）
        ├── MissionsView.tsx      # 步态模式切换、SLAM 雷达、动作编排序列与自主巡检任务页面
        ├── DiagnosticsView.tsx   # 智能电池 BMS 电芯监控、全机关节矩阵、一键自检与 OTA 固件校验页面
        ├── AccountAndApiView.tsx # 操作员登录状态、控制指令审计流水与 Flutter (Android/iOS) 对接代码页
        └── AuthModal.tsx         # 操作员安全登录与注册弹窗
```

---

## 2. 运行环境要求

- **Node.js**：`v22.6.0` 或更高版本（后端直接使用了 Node 22 内置的 `node:sqlite` 模块与原生 TypeScript 类型擦除，无需编译原生 C++ 数据库插件）。
- **包管理器**：`npm`（或 `bun`）。

---

## 3. 前后端启动指南

### 方式 A：开发环境一键启动（推荐）

开发模式下由 `server.ts` 统一拉起 **Express 后端 API** 与 **Vite 前端热更新中间件**，前后端通过同一端口访问，无跨域问题：

```bash
# 1. 安装依赖（首次运行）
npm install

# 2. 启动后端 API + 前端开发服务（默认监听 3000 端口）
npm run dev
```

启动成功后，在浏览器或同一局域网手机端访问：
- 本机访问：`http://localhost:3000`
- 局域网手机访问：`http://<你的电脑局域网IP>:3000`

---

### 方式 B：构建并运行生产模式

生产模式下先由 Vite 将前端打包输出至 `dist/`，再由 Node 直接运行 `server.ts` 提供后端接口并托管前端静态资源：

```bash
# 1. 构建前端静态产物到 dist/
npm run build

# 2. 启动生产服务器（Linux / macOS）
NODE_ENV=production npm start

# Windows PowerShell 启动方式：
# $env:NODE_ENV="production"; node server.ts
```

> 可选环境变量：`PORT=3000`（默认 `3000`）。

---

### 方式 C：前后端完全独立启动（开发调试 / 对接 Flutter 或 Capacitor）

如果您希望后端服务和前端完全拆开运行：

1. **单独启动后端 API 服务**（监听 `3000` 端口）：
   ```bash
   npx tsx server.ts
   ```
2. **单独启动前端或移动端工程**：
   - 如使用 Flutter / Capacitor 打包 Android 或 iOS App，只需将请求基地址指向后端部署地址（如 `https://你的服务器域名`），然后调用 `/api/*` 接口即可。

---

### 代码检查与构建验证

```bash
# TypeScript 类型检查
npm run lint

# Vite 生产打包检查
npm run build
```

---

## 4. 使用说明与功能操作

### 4.1 账号注册与登录退出
- 本系统**无硬编码默认账号密码**。
- 首次使用时点击右上角 **「登录操作台」**（或进入 **「账号与接口」** 页面），在 **「注册新账号」** 中输入用户名（3~32 位字母/数字/下划线）和至少 6 位密码：
  - **首个注册的账号会自动成为系统管理员（`admin`）**，密码经随机盐 + `scrypt` 哈希后存入 `.data/unitree_console.db`。
  - 未登录状态可自由 360° 旋转查看 3D 机器人与硬件规格参数；执行姿态下发、关节角度调试、零位校准、新建任务与全机自检前需先登录。
  - 点击右上角 **「退出」** 或账号页退出按钮，会立即从服务端吊销当前会话令牌。

### 4.2 主页 360° 3D 控制与部件检视
- **机型切换**：左上角可随时切换 **G1 人形（最新代）** 与 **Go2 Pro 四足**。
- **视角操作**：单指/鼠标左键拖拽 360° 旋转，双指捏合/滚轮缩放，右键拖拽平移；支持底部 **360° / 正视 / 侧视 / 俯视** 快速机位切换与自动环绕。
- **零件参数查看与关节调试**：点击 3D 模型任意部位（如头顶 Livox MID-360 雷达、双目视觉、胸甲算力核心、13S/8S 电池包、手臂灵巧手、120 N·m 膝关节或四足 M8010-6 关节），或在底部下拉框选择部件，即可展开真实硬件参数面板，并支持滑动调节关节角度与一键零位校准。
- **姿态、爆炸视图与摇杆**：
  - 底部控制栏支持 **站立 / 趴下 / 小跑 / 爬坡 / 握手 / 伸展 / 急停制动** 以及 **语音状态播报**。
  - 拖动 **结构爆炸** 滑块（0% ~ 100%）可拆解查看内部算力板、电池舱与关节结构；开启 **雷达** 可在 3D 场景中实时渲染 360° 激光点云环。
  - 开启 **摇杆** 按钮或直接按下键盘 `W / A / S / D`（方向键）可实时驱动机器人运动步态。

### 4.3 步态任务、动作编排与硬件诊断
- **步态、SLAM 与任务**：切换地形自适应、楼梯攀爬、双臂协同等真实步态模式；在 **实时激光雷达 SLAM 避障视野** 中开关雷达与主动避障；使用 **动作编排与自动执行序列** 自定义多段姿态与持续秒数并一键在 3D 主控台中自动连贯回放；管理自主巡检 / SLAM 建图任务。
- **硬件与诊断**：查看 8S/13S 电池单体电芯电压与温度均衡、全机关节实时扭矩/温度/故障码矩阵（支持一键跳转到 3D 中定位该部件），并可执行全机总线自检与固件 OTA 版本校验。

---

## 5. 核心后端 REST API 一览

| 接口路径 | 方法 | 鉴权 | 说明 |
| :--- | :--- | :--- | :--- |
| `/api/auth/status` | `GET` | 无 | 查询是否已有注册用户及当前登录状态 |
| `/api/auth/register` | `POST` | 无 | 注册操作员账号（首个账号自动设为 `admin`） |
| `/api/auth/login` | `POST` | 无 | 账号密码登录，返回 `Bearer Token` |
| `/api/auth/logout` | `POST` | Bearer | 退出登录并吊销服务端会话 |
| `/api/robots` | `GET` | 无 | 获取全部机器人列表与实时关节/BMS 参数 |
| `/api/robots/:id` | `GET` | 无 | 获取指定机器人（`g1-edu-01` 或 `go2-pro-01`）详情 |
| `/api/robots/:id/command` | `POST` | Bearer | 下发姿态、步态、雷达、补光灯、爆炸系数或急停指令 |
| `/api/robots/:id/joints/:partKey` | `PATCH` | Bearer | 调试指定关节角度或执行零位校准 |
| `/api/missions` | `GET` | 无 | 获取巡检/建图任务列表 |
| `/api/missions` | `POST` | Bearer | 新建巡检/建图任务 |
| `/api/missions/:missionId` | `PATCH` | Bearer | 更新任务状态（启动/暂停/完成） |
| `/api/missions/:missionId` | `DELETE` | Bearer | 删除指定任务 |
| `/api/sequences` | `GET` | 无 | 获取动作编排序列列表 |
| `/api/sequences` | `POST` | Bearer | 保存自定义多步动作序列 |
| `/api/sequences/:seqId/execute` | `POST` | Bearer | 鉴权校验并记录动作序列执行审计日志 |
| `/api/sequences/:seqId` | `DELETE` | Bearer | 删除指定动作序列 |
| `/api/robots/:id/diagnostics` | `GET` / `POST` | Bearer | 查询历史自检报告 / 触发全机实时自检 |
| `/api/robots/:id/ota-check` | `POST` | Bearer | 校验固件与 SDK2 版本 |
| `/api/robots/:id/logs` | `GET` | Bearer | 获取操作员指令审计流水 |
