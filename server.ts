import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'unitree_console.db');

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS robots (
    id TEXT PRIMARY KEY,
    model TEXT NOT NULL,
    series_name TEXT NOT NULL,
    serial_number TEXT NOT NULL,
    firmware_version TEXT NOT NULL,
    sdk_version TEXT NOT NULL,
    posture TEXT NOT NULL,
    gait_mode TEXT NOT NULL,
    speed_mps REAL NOT NULL,
    battery_soc REAL NOT NULL,
    battery_voltage REAL NOT NULL,
    battery_temp_c REAL NOT NULL,
    battery_cycles INTEGER NOT NULL,
    lidar_active INTEGER NOT NULL,
    obstacle_avoidance INTEGER NOT NULL,
    headlight_brightness INTEGER NOT NULL,
    exploded_factor REAL NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS robot_joints (
    id TEXT PRIMARY KEY,
    robot_id TEXT NOT NULL,
    part_key TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    hardware_model TEXT NOT NULL,
    gear_ratio TEXT NOT NULL,
    max_torque_nm REAL NOT NULL,
    current_angle_deg REAL NOT NULL,
    min_angle_deg REAL NOT NULL,
    max_angle_deg REAL NOT NULL,
    zero_offset_deg REAL NOT NULL,
    torque_nm REAL NOT NULL,
    temp_c REAL NOT NULL,
    voltage_v REAL NOT NULL,
    error_code TEXT NOT NULL,
    specs_json TEXT NOT NULL,
    calibrated_at TEXT NOT NULL,
    FOREIGN KEY (robot_id) REFERENCES robots(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS missions (
    id TEXT PRIMARY KEY,
    robot_id TEXT NOT NULL,
    title TEXT NOT NULL,
    mission_type TEXT NOT NULL,
    waypoints_count INTEGER NOT NULL,
    distance_m REAL NOT NULL,
    status TEXT NOT NULL,
    progress_pct INTEGER NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (robot_id) REFERENCES robots(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    robot_id TEXT NOT NULL,
    operator_name TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS diagnostics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    robot_id TEXT NOT NULL,
    operator_name TEXT NOT NULL,
    overall_status TEXT NOT NULL,
    summary TEXT NOT NULL,
    checks_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS action_sequences (
    id TEXT PRIMARY KEY,
    robot_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    steps_json TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (robot_id) REFERENCES robots(id) ON DELETE CASCADE
  );
`);

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function seedInitialHardwareData(): void {
  const robotCount = db.prepare('SELECT COUNT(*) AS cnt FROM robots').get() as { cnt: number };
  if (robotCount.cnt > 0) return;

  const now = new Date().toISOString();

  const insertRobot = db.prepare(`
    INSERT INTO robots (
      id, model, series_name, serial_number, firmware_version, sdk_version,
      posture, gait_mode, speed_mps, battery_soc, battery_voltage, battery_temp_c,
      battery_cycles, lidar_active, obstacle_avoidance, headlight_brightness,
      exploded_factor, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertRobot.run(
    'go2-pro-01',
    'Unitree Go2 Pro',
    '具身智能四足机器狗',
    'UT-GO2P-2026-0842',
    'v1.1.7-release',
    'Unitree_SDK2_v2.0.4',
    'stand',
    'AI 地形自适应步态',
    0.0,
    87.4,
    29.6,
    31.2,
    42,
    1,
    1,
    65,
    0.0,
    now,
  );

  insertRobot.run(
    'g1-edu-01',
    'Unitree G1 Edu',
    '人形智能体机器人',
    'UT-G1E-2026-0195',
    'v1.3.2-release',
    'Unitree_SDK2_v2.0.4',
    'stand',
    '双足动态平衡步态',
    0.0,
    91.0,
    50.4,
    33.8,
    18,
    1,
    1,
    80,
    0.0,
    now,
  );

  const insertJoint = db.prepare(`
    INSERT INTO robot_joints (
      id, robot_id, part_key, name, category, hardware_model, gear_ratio,
      max_torque_nm, current_angle_deg, min_angle_deg, max_angle_deg,
      zero_offset_deg, torque_nm, temp_c, voltage_v, error_code, specs_json, calibrated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const go2Parts = [
    {
      partKey: 'lidar_l1',
      name: 'Unitree 4D LiDAR L1 激光雷达',
      category: 'sensor',
      hardwareModel: 'Unitree L1 (360°×90°)',
      gearRatio: '无刷扫描转镜',
      maxTorqueNm: 0,
      currentAngleDeg: 0,
      minAngleDeg: -180,
      maxAngleDeg: 180,
      torqueNm: 0,
      tempC: 36.4,
      voltageV: 12.0,
      specs: {
        massKg: '0.23 kg',
        interfaceBus: 'UART / Ethernet UDP',
        dimensions: '75 × 75 × 65 mm',
        highlightNote: '超广角半球形视场角，最小盲区 0.05m，点频 21,600 pts/s',
        detectionRange: '0.05 ~ 30 m (90% 反射率)',
        ambientLight: '抗 100K Lux 强光干扰',
      },
    },
    {
      partKey: 'compute_core',
      name: '主控计算单元 (Jetson Orin / 8核CPU)',
      category: 'compute',
      hardwareModel: 'NVIDIA Jetson Orin NX 16GB',
      gearRatio: '被动风冷+鳍片散热',
      maxTorqueNm: 0,
      currentAngleDeg: 0,
      minAngleDeg: 0,
      maxAngleDeg: 0,
      torqueNm: 0,
      tempC: 44.8,
      voltageV: 19.0,
      specs: {
        massKg: '0.42 kg',
        interfaceBus: 'CycloneDDS / PCIe Gen4',
        dimensions: '110 × 82 × 28 mm',
        highlightNote: '100 TOPS AI 算力，运行强化学习运控模型与实时 SLAM 建图',
        controlFreq: '500 Hz 底层力位混合控制',
        wireless: 'Wi-Fi 6 + BT 5.2 + 4G 模块插槽',
      },
    },
    {
      partKey: 'battery_pack',
      name: '8S 智能动力电池包',
      category: 'power',
      hardwareModel: 'Unitree 8S-8000mAh (可选15000mAh)',
      gearRatio: '智能 BMS 均衡管理',
      maxTorqueNm: 0,
      currentAngleDeg: 0,
      minAngleDeg: 0,
      maxAngleDeg: 0,
      torqueNm: 0,
      tempC: 31.2,
      voltageV: 29.6,
      specs: {
        massKg: '1.65 kg',
        interfaceBus: 'SMBus / CAN-FD',
        dimensions: '215 × 96 × 64 mm',
        highlightNote: '标准续航 1~2 小时，支持快拆更换与过温/过流保护',
        capacity: '230.4 Wh (标准) / 432 Wh (长续航)',
        chargeRate: '支持 33.6V / 3.5A~9A 快充',
      },
    },
    {
      partKey: 'head_camera',
      name: '前视广角相机与补光矩阵',
      category: 'sensor',
      hardwareModel: '120° 超广角 HD 相机 + LED',
      gearRatio: '固定光学模组',
      maxTorqueNm: 0,
      currentAngleDeg: 0,
      minAngleDeg: 0,
      maxAngleDeg: 0,
      torqueNm: 0,
      tempC: 34.1,
      voltageV: 5.0,
      specs: {
        massKg: '0.11 kg',
        interfaceBus: 'MIPI CSI-2 / H.265 图传',
        dimensions: '88 × 32 × 26 mm',
        highlightNote: '支持低延迟图传、人机视觉追踪与夜间 LED 照明',
        resolution: '1920 × 1080 @ 30fps',
        fov: '120° 水平超广角',
      },
    },
    {
      partKey: 'chassis_frame',
      name: '碳纤维与航空铝主躯干壳体',
      category: 'chassis',
      hardwareModel: 'Go2 Monocoque Chassis',
      gearRatio: '整体拓扑优化',
      maxTorqueNm: 0,
      currentAngleDeg: 0,
      minAngleDeg: 0,
      maxAngleDeg: 0,
      torqueNm: 0,
      tempC: 29.5,
      voltageV: 28.8,
      specs: {
        massKg: '3.40 kg (含顶盖扩展轨)',
        interfaceBus: 'XT30 / RS485 外设拓展口',
        dimensions: '700 × 310 × 400 mm (整机站立)',
        highlightNote: '内置 9 轴 IMU、扬声器及 ISS 2.0 无线伴随模块，最大负载 8~10 kg',
        payload: '额定 8 kg / 最大 10 kg',
        protection: '防泼溅密封结构',
      },
    },
  ];

  for (const p of go2Parts) {
    insertJoint.run(
      `go2-pro-01:${p.partKey}`,
      'go2-pro-01',
      p.partKey,
      p.name,
      p.category,
      p.hardwareModel,
      p.gearRatio,
      p.maxTorqueNm,
      p.currentAngleDeg,
      p.minAngleDeg,
      p.maxAngleDeg,
      0,
      p.torqueNm,
      p.tempC,
      p.voltageV,
      '0x00',
      JSON.stringify(p.specs),
      now,
    );
  }

  const legLabels: Array<{ code: string; label: string }> = [
    { code: 'FL', label: '左前腿 (FL)' },
    { code: 'FR', label: '右前腿 (FR)' },
    { code: 'RL', label: '左后腿 (RL)' },
    { code: 'RR', label: '右后腿 (RR)' },
  ];

  for (const leg of legLabels) {
    insertJoint.run(
      `go2-pro-01:${leg.code}_hip`,
      'go2-pro-01',
      `${leg.code}_hip`,
      `${leg.label} 侧摆髋关节`,
      'actuator',
      'Unitree M8010-6 关节电机',
      '6.33 : 1 行星减速',
      45.0,
      0.0,
      -48.0,
      48.0,
      0.0,
      4.2,
      36.8,
      28.8,
      '0x00',
      JSON.stringify({
        massKg: '0.53 kg',
        interfaceBus: 'RS485 (4 Mbps)',
        dimensions: 'Ø92 × 42 mm',
        highlightNote: '宇树自研高扭矩密度准直驱电机，双编码器高精度反馈',
        encoder: '14-bit 磁编码器',
        peakCurrent: '30 A 瞬时峰值',
      }),
      now,
    );

    insertJoint.run(
      `go2-pro-01:${leg.code}_thigh`,
      'go2-pro-01',
      `${leg.code}_thigh`,
      `${leg.label} 大腿俯仰关节`,
      'actuator',
      'Unitree M8010-6 关节电机',
      '6.33 : 1 行星减速',
      45.0,
      42.0,
      -60.0,
      120.0,
      0.0,
      11.6,
      39.2,
      28.8,
      '0x00',
      JSON.stringify({
        massKg: '0.53 kg',
        interfaceBus: 'RS485 (4 Mbps)',
        dimensions: '连杆中心距 213 mm',
        highlightNote: '支撑整机站立与高频奔跑主承重关节，最大转速 21 rad/s',
        encoder: '14-bit 双编码器',
        peakCurrent: '30 A 瞬时峰值',
      }),
      now,
    );

    insertJoint.run(
      `go2-pro-01:${leg.code}_knee`,
      'go2-pro-01',
      `${leg.code}_knee`,
      `${leg.label} 小腿膝关节与足端传感`,
      'actuator',
      'M8010-6 + 同步带传动',
      '6.33 : 1 × 1.35',
      45.0,
      -84.0,
      -154.0,
      -48.0,
      0.0,
      14.8,
      40.1,
      28.8,
      '0x00',
      JSON.stringify({
        massKg: '0.38 kg (含碳纤小腿)',
        interfaceBus: 'RS485 + 足端压力 ADC',
        dimensions: '小腿连杆 213 mm',
        highlightNote: '末端集成高回弹橡胶球形足垫与足端触地力反馈传感器',
        footSensor: '0~180 N 触地力实时采样',
        impactBuffer: '仿生弹性阻尼吸能',
      }),
      now,
    );
  }

  const g1Parts = [
    {
      partKey: 'g1_head_sensor',
      name: '头部 Livox MID-360 与 RealSense 深度模组',
      category: 'sensor',
      hardwareModel: 'Livox MID-360 + Intel D435i',
      gearRatio: '360°×59° 立体扫描',
      maxTorqueNm: 0,
      currentAngleDeg: 0,
      minAngleDeg: -45,
      maxAngleDeg: 45,
      torqueNm: 0,
      tempC: 38.5,
      voltageV: 12.0,
      specs: {
        massKg: '0.36 kg',
        interfaceBus: 'Ethernet / USB 3.2',
        dimensions: 'Ø115 × 128 mm',
        highlightNote: '全向 3D 激光雷达结合双目深度相机，构建高精室内外稠密点云',
        fov: '360° 水平 × 59° 垂直',
        frameRate: '200,000 pts/s',
      },
    },
    {
      partKey: 'g1_torso_compute',
      name: '躯干核心算力与中空走线总成',
      category: 'compute',
      hardwareModel: '8核高性能 CPU + Orin 扩展算力',
      gearRatio: '智能热管理风道',
      maxTorqueNm: 0,
      currentAngleDeg: 0,
      minAngleDeg: 0,
      maxAngleDeg: 0,
      torqueNm: 0,
      tempC: 46.2,
      voltageV: 48.0,
      specs: {
        massKg: '6.80 kg',
        interfaceBus: 'EtherCAT / CAN-FD',
        dimensions: '整机身高 1270 mm / 体重 35 kg',
        highlightNote: '支持 UnifoLM 统一大模型具身推理与模仿学习强化训练',
        dofTotal: '23 ~ 43 自由度',
        endurance: '约 2 小时连续作业',
      },
    },
    {
      partKey: 'g1_battery',
      name: '13S 快拆高倍率智能电池',
      category: 'power',
      hardwareModel: 'Unitree 13S-9000mAh',
      gearRatio: 'BMS 智能均衡',
      maxTorqueNm: 0,
      currentAngleDeg: 0,
      minAngleDeg: 0,
      maxAngleDeg: 0,
      torqueNm: 0,
      tempC: 33.8,
      voltageV: 50.4,
      specs: {
        massKg: '2.95 kg',
        interfaceBus: 'CAN-FD',
        dimensions: '240 × 140 × 82 mm',
        highlightNote: '高压 48V 平台降低关节铜损，支持快速热插拔更换',
        capacity: '453.6 Wh',
        peakDischarge: '60 A 持续输出',
      },
    },
    {
      partKey: 'g1_waist',
      name: '腰部 3-DoF 旋转与俯仰关节',
      category: 'actuator',
      hardwareModel: '中空走线永磁同步电机',
      gearRatio: '10 : 1 行星精密减速',
      maxTorqueNm: 88.0,
      currentAngleDeg: 0,
      minAngleDeg: -150,
      maxAngleDeg: 150,
      torqueNm: 9.4,
      tempC: 37.0,
      voltageV: 48.0,
      specs: {
        massKg: '1.15 kg',
        interfaceBus: 'EtherCAT (1 kHz)',
        dimensions: 'Ø118 × 54 mm',
        highlightNote: '超大腰部扭转工作空间，辅助全身重心动态转移与起身动作',
        encoder: '双 17-bit 绝对值编码器',
        routing: '全内部中空走线',
      },
    },
    {
      partKey: 'g1_arm_left',
      name: '左臂 5-DoF 与 Dex3-1 力控灵巧手',
      category: 'actuator',
      hardwareModel: 'G1 Arm + Dex3-1 三指灵巧手',
      gearRatio: '8 : 1 精密传动',
      maxTorqueNm: 38.0,
      currentAngleDeg: 12,
      minAngleDeg: -165,
      maxAngleDeg: 165,
      torqueNm: 4.5,
      tempC: 35.1,
      voltageV: 48.0,
      specs: {
        massKg: '2.40 kg',
        interfaceBus: 'CAN-FD',
        dimensions: '臂展可达 610 mm',
        highlightNote: '支持力位混合控制与精细物体抓取（可开瓶盖、焊接、抓取易碎物）',
        handPayload: '单臂负载 2~3 kg',
        tactile: '可选触觉传感器阵列',
      },
    },
    {
      partKey: 'g1_arm_right',
      name: '右臂 5-DoF 与 Dex3-1 力控灵巧手',
      category: 'actuator',
      hardwareModel: 'G1 Arm + Dex3-1 三指灵巧手',
      gearRatio: '8 : 1 精密传动',
      maxTorqueNm: 38.0,
      currentAngleDeg: 12,
      minAngleDeg: -165,
      maxAngleDeg: 165,
      torqueNm: 4.3,
      tempC: 35.4,
      voltageV: 48.0,
      specs: {
        massKg: '2.40 kg',
        interfaceBus: 'CAN-FD',
        dimensions: '臂展可达 610 mm',
        highlightNote: '高精度双臂协同操作，适配工业产线分拣与科研遥操作',
        handPayload: '单臂负载 2~3 kg',
        tactile: '可选触觉传感器阵列',
      },
    },
    {
      partKey: 'g1_leg_left',
      name: '左腿 6-DoF 高扭矩膝髋总成',
      category: 'actuator',
      hardwareModel: '120 N·m 大扭矩中空关节模组',
      gearRatio: '12 : 1 行星减速',
      maxTorqueNm: 120.0,
      currentAngleDeg: -14,
      minAngleDeg: -125,
      maxAngleDeg: 35,
      torqueNm: 26.8,
      tempC: 41.2,
      voltageV: 48.0,
      specs: {
        massKg: '4.10 kg',
        interfaceBus: 'EtherCAT (1 kHz)',
        dimensions: '大腿 300 mm / 小腿 300 mm',
        highlightNote: '120 N·m 膝关节峰值扭矩，支持单腿跳跃、抗冲击平衡与自主折叠收纳',
        ankleType: '2-DoF 串联/并联踝关节',
        speed: '2.0 m/s 稳态行走',
      },
    },
    {
      partKey: 'g1_leg_right',
      name: '右腿 6-DoF 高扭矩膝髋总成',
      category: 'actuator',
      hardwareModel: '120 N·m 大扭矩中空关节模组',
      gearRatio: '12 : 1 行星减速',
      maxTorqueNm: 120.0,
      currentAngleDeg: -14,
      minAngleDeg: -125,
      maxAngleDeg: 35,
      torqueNm: 27.1,
      tempC: 41.5,
      voltageV: 48.0,
      specs: {
        massKg: '4.10 kg',
        interfaceBus: 'EtherCAT (1 kHz)',
        dimensions: '大腿 300 mm / 小腿 300 mm',
        highlightNote: '120 N·m 膝关节峰值扭矩，支持楼梯攀爬、急停自平衡与全折叠运输姿态',
        ankleType: '2-DoF 串联/并联踝关节',
        speed: '2.0 m/s 稳态行走',
      },
    },
  ];

  for (const p of g1Parts) {
    insertJoint.run(
      `g1-edu-01:${p.partKey}`,
      'g1-edu-01',
      p.partKey,
      p.name,
      p.category,
      p.hardwareModel,
      p.gearRatio,
      p.maxTorqueNm,
      p.currentAngleDeg,
      p.minAngleDeg,
      p.maxAngleDeg,
      0,
      p.torqueNm,
      p.tempC,
      p.voltageV,
      '0x00',
      JSON.stringify(p.specs),
      now,
    );
  }

  const insertMission = db.prepare(`
    INSERT INTO missions (
      id, robot_id, title, mission_type, waypoints_count, distance_m,
      status, progress_pct, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertMission.run(
    'msn-go2-001',
    'go2-pro-01',
    '研发楼 B2 变配电室例行热成像巡检',
    'inspection',
    12,
    185.0,
    'completed',
    100,
    'system',
    now,
    now,
  );

  insertMission.run(
    'msn-go2-002',
    'go2-pro-01',
    '园区东门至测试场 4D SLAM 自主建图',
    'mapping',
    8,
    120.5,
    'queued',
    0,
    'system',
    now,
    now,
  );

  insertMission.run(
    'msn-g1-001',
    'g1-edu-01',
    '柔性工位料箱抓取与双臂协同搬运',
    'patrol',
    6,
    32.0,
    'paused',
    45,
    'system',
    now,
    now,
  );

  db.prepare(`
    INSERT INTO diagnostics (robot_id, operator_name, overall_status, summary, checks_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    'go2-pro-01',
    'system',
    'healthy',
    '全机 12 个 M8010-6 关节总线、L1 激光雷达与 8S BMS 状态正常',
    JSON.stringify([
      { subsystem: '12× M8010-6 RS485 总线', status: 'pass', metric: '500 Hz / 0 丢包', detail: '全部电机编码器零位校验通过' },
      { subsystem: 'Unitree 4D LiDAR L1', status: 'pass', metric: '21.6k pts/s', detail: '360°×90° 点云流输出稳定' },
      { subsystem: '8S 智能电池 BMS', status: 'pass', metric: '29.6V · 87.4%', detail: '电芯压差 < 0.015V，温度正常' },
      { subsystem: 'IMU 姿态传感器', status: 'pass', metric: 'Pitch 0.1° / Roll 0.0°', detail: '9 轴融合滤波收敛正常' },
    ]),
    now,
  );
}

seedInitialHardwareData();

function seedInitialSequences(): void {
  const seqCount = db.prepare('SELECT COUNT(*) AS cnt FROM action_sequences').get() as { cnt: number };
  if (seqCount.cnt > 0) return;

  const now = new Date().toISOString();
  const insertSeq = db.prepare(`
    INSERT INTO action_sequences (id, robot_id, name, description, steps_json, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertSeq.run(
    'seq-g1-demo-01',
    'g1-edu-01',
    '迎宾交互与全身平衡展示',
    '站立唤醒 → 右臂 Dex3-1 挥手问候 → 太极重心舒展 → 恢复稳态站立',
    JSON.stringify([
      { posture: 'stand', label: '稳态站立准备', durationSec: 2 },
      { posture: 'greet', label: 'Dex3-1 挥手致意', durationSec: 4 },
      { posture: 'stretch', label: '全身协调舒展', durationSec: 4 },
      { posture: 'stand', label: '复位待命姿态', durationSec: 2 },
    ]),
    'system',
    now,
  );

  insertSeq.run(
    'seq-g1-patrol-02',
    'g1-edu-01',
    '动态行走与半蹲储能测试',
    '双足动态行走 → 越障高抬腿 → 深蹲平衡缓冲 → 恢复站立',
    JSON.stringify([
      { posture: 'trot', label: '双足动态行走', durationSec: 4 },
      { posture: 'climb', label: '越障高抬腿步态', durationSec: 3 },
      { posture: 'crouch', label: '120 N·m 膝关节半蹲缓冲', durationSec: 3 },
      { posture: 'stand', label: '起身平衡锁定', durationSec: 2 },
    ]),
    'system',
    now,
  );

  insertSeq.run(
    'seq-go2-patrol-01',
    'go2-pro-01',
    '四足巡检与作揖交互序列',
    'AI 自适应小跑 → 越障爬坡 → 前足作揖交互 → 趴下低功耗待机',
    JSON.stringify([
      { posture: 'trot', label: 'AI 自适应对角小跑', durationSec: 4 },
      { posture: 'climb', label: '越障高步态测试', durationSec: 3 },
      { posture: 'greet', label: '前右腿抬起作揖', durationSec: 3 },
      { posture: 'crouch', label: '卧姿低功耗待命', durationSec: 2 },
    ]),
    'system',
    now,
  );
}

seedInitialSequences();

function buildBmsCells(totalVoltage: number, baseTemp: number, count: number) {
  const perCell = totalVoltage / count;
  const cells = [];
  for (let i = 1; i <= count; i++) {
    const delta = ((i % 3) - 1) * 0.006;
    cells.push({
      index: i,
      voltageV: Number((perCell + delta).toFixed(3)),
      tempC: Number((baseTemp + ((i % 4) - 1.5) * 0.4).toFixed(1)),
    });
  }
  return cells;
}

function getFullRobot(robotId: string) {
  const robot = db.prepare('SELECT * FROM robots WHERE id = ?').get(robotId) as Record<string, unknown> | undefined;
  if (!robot) return null;

  const jointRows = db.prepare('SELECT * FROM robot_joints WHERE robot_id = ? ORDER BY id ASC').all(robotId) as Array<Record<string, unknown>>;
  const cellCount = robotId === 'g1-edu-01' ? 13 : 8;

  return {
    id: String(robot.id),
    model: String(robot.model),
    seriesName: String(robot.series_name),
    serialNumber: String(robot.serial_number),
    firmwareVersion: String(robot.firmware_version),
    sdkVersion: String(robot.sdk_version),
    posture: String(robot.posture),
    gaitMode: String(robot.gait_mode),
    speedMps: Number(robot.speed_mps),
    batterySoc: Number(robot.battery_soc),
    batteryVoltage: Number(robot.battery_voltage),
    batteryTempC: Number(robot.battery_temp_c),
    batteryCycles: Number(robot.battery_cycles),
    lidarActive: Boolean(robot.lidar_active),
    obstacleAvoidance: Boolean(robot.obstacle_avoidance),
    headlightBrightness: Number(robot.headlight_brightness),
    explodedFactor: Number(robot.exploded_factor),
    updatedAt: String(robot.updated_at),
    bmsCells: buildBmsCells(Number(robot.battery_voltage), Number(robot.battery_temp_c), cellCount),
    joints: jointRows.map((j) => ({
      id: String(j.id),
      robotId: String(j.robot_id),
      partKey: String(j.part_key),
      name: String(j.name),
      category: String(j.category),
      hardwareModel: String(j.hardware_model),
      gearRatio: String(j.gear_ratio),
      maxTorqueNm: Number(j.max_torque_nm),
      currentAngleDeg: Number(j.current_angle_deg),
      minAngleDeg: Number(j.min_angle_deg),
      maxAngleDeg: Number(j.max_angle_deg),
      zeroOffsetDeg: Number(j.zero_offset_deg),
      torqueNm: Number(j.torque_nm),
      tempC: Number(j.temp_c),
      voltageV: Number(j.voltage_v),
      errorCode: String(j.error_code),
      specs: JSON.parse(String(j.specs_json)),
      calibratedAt: String(j.calibrated_at),
    })),
  };
}

interface AuthedRequest extends Request {
  authUser?: {
    id: string;
    username: string;
    displayName: string;
    role: 'admin' | 'operator';
    createdAt: string;
  };
  sessionTokenHash?: string;
}

function getAuthenticatedUser(req: Request): {
  user: { id: string; username: string; displayName: string; role: 'admin' | 'operator'; createdAt: string };
  tokenHash: string;
} | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) return null;
  const tokenHash = sha256(rawToken);
  const nowMs = Date.now();
  const row = db
    .prepare(`
      SELECT u.id, u.username, u.display_name, u.role, u.created_at, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;
  if (Number(row.expires_at) < nowMs) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return {
    tokenHash,
    user: {
      id: String(row.id),
      username: String(row.username),
      displayName: String(row.display_name),
      role: row.role === 'admin' ? 'admin' : 'operator',
      createdAt: String(row.created_at),
    },
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const auth = getAuthenticatedUser(req);
  if (!auth) {
    res.status(401).json({ error: '请先登录操作员账号后再执行控制或写入操作' });
    return;
  }
  req.authUser = auth.user;
  req.sessionTokenHash = auth.tokenHash;
  next();
}

function logAudit(robotId: string, operatorName: string, action: string, detail: string): void {
  db.prepare(`
    INSERT INTO audit_logs (robot_id, operator_name, action, detail, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(robotId, operatorName, action, detail, new Date().toISOString());
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Auth routes
  app.get('/api/auth/status', (req: Request, res: Response) => {
    const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
    const auth = getAuthenticatedUser(req);
    res.json({
      hasUsers: countRow.cnt > 0,
      authenticated: Boolean(auth),
      user: auth ? auth.user : null,
    });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { username, displayName, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: '用户名和密码不能为空' });
      return;
    }
    const cleanUser = username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUser)) {
      res.status(400).json({ error: '用户名需为 3~32 位字母、数字或下划线' });
      return;
    }
    if (password.length < 6 || password.length > 100) {
      res.status(400).json({ error: '密码长度需在 6~100 位之间' });
      return;
    }
    const cleanDisplay =
      typeof displayName === 'string' && displayName.trim().length > 0
        ? displayName.trim().slice(0, 40)
        : cleanUser;

    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUser);
    if (existing) {
      res.status(409).json({ error: '该操作员用户名已被注册' });
      return;
    }

    const totalUsers = (db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number }).cnt;
    const role = totalUsers === 0 ? 'admin' : 'operator';
    const userId = `usr_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const pwHash = hashPassword(password);

    db.prepare(`
      INSERT INTO users (id, username, display_name, role, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(userId, cleanUser, cleanDisplay, role, pwHash, now);

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256(rawToken);
    const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 7;

    db.prepare(`
      INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
      VALUES (?, ?, ?, ?)
    `).run(tokenHash, userId, expiresAt, now);

    logAudit('go2-pro-01', cleanUser, 'OPERATOR_REGISTER', `新操作员 ${cleanDisplay} (${role}) 注册并登录`);

    res.status(201).json({
      token: rawToken,
      user: {
        id: userId,
        username: cleanUser,
        displayName: cleanDisplay,
        role,
        createdAt: now,
      },
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: '请输入用户名和密码' });
      return;
    }
    const cleanUser = username.trim().toLowerCase();
    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(cleanUser) as Record<string, unknown> | undefined;
    if (!row || !verifyPassword(password, String(row.password_hash))) {
      res.status(401).json({ error: '用户名或密码错误' });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256(rawToken);
    const now = new Date().toISOString();
    const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 7;

    db.prepare(`
      INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
      VALUES (?, ?, ?, ?)
    `).run(tokenHash, String(row.id), expiresAt, now);

    logAudit('go2-pro-01', cleanUser, 'OPERATOR_LOGIN', `操作员 ${row.display_name} 登录控制终端`);

    res.json({
      token: rawToken,
      user: {
        id: String(row.id),
        username: String(row.username),
        displayName: String(row.display_name),
        role: row.role === 'admin' ? 'admin' : 'operator',
        createdAt: String(row.created_at),
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.sessionTokenHash) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
    }
    if (req.authUser) {
      logAudit('go2-pro-01', req.authUser.username, 'OPERATOR_LOGOUT', `操作员 ${req.authUser.displayName} 安全退出终端`);
    }
    res.json({ ok: true });
  });

  // Public hardware read endpoints (digital twin inspection)
  app.get('/api/robots', (_req: Request, res: Response) => {
    const ids = db.prepare('SELECT id FROM robots ORDER BY id ASC').all() as Array<{ id: string }>;
    const list = ids.map((item) => getFullRobot(item.id)).filter(Boolean);
    res.json({ robots: list });
  });

  app.get('/api/robots/:id', (req: Request, res: Response) => {
    const robot = getFullRobot(req.params.id);
    if (!robot) {
      res.status(404).json({ error: '未找到指定型号的宇树机器人设备' });
      return;
    }
    res.json({ robot });
  });

  app.get('/api/missions', (req: Request, res: Response) => {
    const robotId = typeof req.query.robotId === 'string' ? req.query.robotId : null;
    const rows = (robotId
      ? db.prepare('SELECT * FROM missions WHERE robot_id = ? ORDER BY created_at DESC').all(robotId)
      : db.prepare('SELECT * FROM missions ORDER BY created_at DESC').all()) as Array<Record<string, unknown>>;

    res.json({
      missions: rows.map((m) => ({
        id: m.id,
        robotId: m.robot_id,
        title: m.title,
        missionType: m.mission_type,
        waypointsCount: Number(m.waypoints_count),
        distanceM: Number(m.distance_m),
        status: m.status,
        progressPct: Number(m.progress_pct),
        createdBy: m.created_by,
        createdAt: m.created_at,
        updatedAt: m.updated_at,
      })),
    });
  });

  // Protected Robot Control Commands
  app.post('/api/robots/:id/command', requireAuth, (req: AuthedRequest, res: Response) => {
    const robotId = req.params.id;
    const existing = db.prepare('SELECT * FROM robots WHERE id = ?').get(robotId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: '设备不存在' });
      return;
    }

    const {
      posture,
      gaitMode,
      speedMps,
      lidarActive,
      obstacleAvoidance,
      headlightBrightness,
      explodedFactor,
    } = req.body ?? {};

    const validPostures = ['stand', 'crouch', 'trot', 'climb', 'greet', 'stretch', 'estop'];
    const nextPosture = typeof posture === 'string' && validPostures.includes(posture) ? posture : String(existing.posture);
    const nextGait = typeof gaitMode === 'string' && gaitMode.trim() ? gaitMode.trim().slice(0, 60) : String(existing.gait_mode);
    const nextSpeed =
      typeof speedMps === 'number' && Number.isFinite(speedMps)
        ? Math.max(0, Math.min(5.0, Number(speedMps.toFixed(2))))
        : nextPosture === 'trot'
          ? 1.6
          : nextPosture === 'climb'
            ? 0.9
            : 0.0;
    const nextLidar = typeof lidarActive === 'boolean' ? (lidarActive ? 1 : 0) : Number(existing.lidar_active);
    const nextObs = typeof obstacleAvoidance === 'boolean' ? (obstacleAvoidance ? 1 : 0) : Number(existing.obstacle_avoidance);
    const nextLight =
      typeof headlightBrightness === 'number' && Number.isFinite(headlightBrightness)
        ? Math.max(0, Math.min(100, Math.round(headlightBrightness)))
        : Number(existing.headlight_brightness);
    const nextExploded =
      typeof explodedFactor === 'number' && Number.isFinite(explodedFactor)
        ? Math.max(0, Math.min(1, Number(explodedFactor.toFixed(2))))
        : Number(existing.exploded_factor);

    // Adjust realistic battery load & motor torque snapshot when posture changes
    const loadTorqueBase =
      nextPosture === 'estop'
        ? 0.0
        : nextPosture === 'crouch'
          ? 2.4
          : nextPosture === 'trot'
            ? 18.5
            : nextPosture === 'climb'
              ? 24.2
              : 11.6;

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE robots SET
        posture = ?, gait_mode = ?, speed_mps = ?, lidar_active = ?,
        obstacle_avoidance = ?, headlight_brightness = ?, exploded_factor = ?, updated_at = ?
      WHERE id = ?
    `).run(nextPosture, nextGait, nextSpeed, nextLidar, nextObs, nextLight, nextExploded, now, robotId);

    if (typeof posture === 'string') {
      db.prepare(`
        UPDATE robot_joints
        SET torque_nm = CASE WHEN max_torque_nm > 0 THEN MIN(max_torque_nm, ?) ELSE 0 END
        WHERE robot_id = ?
      `).run(loadTorqueBase, robotId);
    }

    const actions: string[] = [];
    if (typeof posture === 'string') actions.push(`姿态=${nextPosture}`);
    if (typeof gaitMode === 'string') actions.push(`步态=${nextGait}`);
    if (typeof lidarActive === 'boolean') actions.push(`L1雷达=${lidarActive ? '开启' : '关闭'}`);
    if (typeof obstacleAvoidance === 'boolean') actions.push(`自主避障=${obstacleAvoidance ? '开启' : '关闭'}`);
    if (typeof headlightBrightness === 'number') actions.push(`补光灯=${nextLight}%`);
    if (typeof explodedFactor === 'number') actions.push(`爆炸视图=${Math.round(nextExploded * 100)}%`);

    logAudit(
      robotId,
      req.authUser!.username,
      nextPosture === 'estop' ? 'EMERGENCY_STOP' : 'ROBOT_COMMAND',
      actions.join(' · ') || '下发实时控制参数',
    );

    res.json({ robot: getFullRobot(robotId) });
  });

  // Protected Joint Override & Zero Calibration
  app.patch('/api/robots/:id/joints/:partKey', requireAuth, (req: AuthedRequest, res: Response) => {
    const { id: robotId, partKey } = req.params;
    const joint = db
      .prepare('SELECT * FROM robot_joints WHERE robot_id = ? AND part_key = ?')
      .get(robotId, partKey) as Record<string, unknown> | undefined;

    if (!joint) {
      res.status(404).json({ error: '未找到指定的关节或硬件部件' });
      return;
    }

    const { currentAngleDeg, calibrateZero } = req.body ?? {};
    const minAngle = Number(joint.min_angle_deg);
    const maxAngle = Number(joint.max_angle_deg);
    const now = new Date().toISOString();

    let nextAngle = Number(joint.current_angle_deg);
    let nextOffset = Number(joint.zero_offset_deg);
    let nextCalibratedAt = String(joint.calibrated_at);

    if (calibrateZero === true) {
      nextOffset = Number((nextOffset + nextAngle * 0.05).toFixed(2));
      nextAngle = 0;
      nextCalibratedAt = now;
      logAudit(robotId, req.authUser!.username, 'JOINT_CALIBRATE', `${joint.name} (${partKey}) 完成零位校准`);
    } else if (typeof currentAngleDeg === 'number' && Number.isFinite(currentAngleDeg)) {
      nextAngle = Math.max(minAngle, Math.min(maxAngle, Number(currentAngleDeg.toFixed(1))));
      logAudit(robotId, req.authUser!.username, 'JOINT_OVERRIDE', `${joint.name} 目标角度设为 ${nextAngle}°`);
    }

    db.prepare(`
      UPDATE robot_joints
      SET current_angle_deg = ?, zero_offset_deg = ?, calibrated_at = ?
      WHERE robot_id = ? AND part_key = ?
    `).run(nextAngle, nextOffset, nextCalibratedAt, robotId, partKey);

    res.json({ robot: getFullRobot(robotId) });
  });

  // Protected Mission CRUD
  app.post('/api/missions', requireAuth, (req: AuthedRequest, res: Response) => {
    const { robotId, title, missionType, waypointsCount, distanceM } = req.body ?? {};
    if (typeof robotId !== 'string' || typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: '请填写完整的任务名称和目标机器人' });
      return;
    }
    const robotExists = db.prepare('SELECT id FROM robots WHERE id = ?').get(robotId);
    if (!robotExists) {
      res.status(404).json({ error: '目标机器人不存在' });
      return;
    }

    const validTypes = ['patrol', 'inspection', 'docking', 'mapping'];
    const cleanType = typeof missionType === 'string' && validTypes.includes(missionType) ? missionType : 'patrol';
    const wp = typeof waypointsCount === 'number' && Number.isFinite(waypointsCount) ? Math.max(1, Math.min(100, Math.round(waypointsCount))) : 8;
    const dist = typeof distanceM === 'number' && Number.isFinite(distanceM) ? Math.max(5, Math.min(5000, Number(distanceM.toFixed(1)))) : 120;
    const missionId = `msn-${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO missions (
        id, robot_id, title, mission_type, waypoints_count, distance_m,
        status, progress_pct, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(missionId, robotId, title.trim().slice(0, 80), cleanType, wp, dist, 'queued', 0, req.authUser!.username, now, now);

    logAudit(robotId, req.authUser!.username, 'MISSION_CREATE', `新建任务: ${title.trim().slice(0, 80)}`);

    res.status(201).json({
      mission: {
        id: missionId,
        robotId,
        title: title.trim().slice(0, 80),
        missionType: cleanType,
        waypointsCount: wp,
        distanceM: dist,
        status: 'queued',
        progressPct: 0,
        createdBy: req.authUser!.username,
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  app.patch('/api/missions/:missionId', requireAuth, (req: AuthedRequest, res: Response) => {
    const { missionId } = req.params;
    const row = db.prepare('SELECT * FROM missions WHERE id = ?').get(missionId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: '任务不存在' });
      return;
    }

    const { status, progressPct } = req.body ?? {};
    const validStatuses = ['queued', 'running', 'paused', 'completed'];
    const nextStatus = typeof status === 'string' && validStatuses.includes(status) ? status : String(row.status);
    const nextPct =
      nextStatus === 'completed'
        ? 100
        : typeof progressPct === 'number' && Number.isFinite(progressPct)
          ? Math.max(0, Math.min(100, Math.round(progressPct)))
          : nextStatus === 'running' && Number(row.progress_pct) === 0
            ? 25
            : Number(row.progress_pct);

    const now = new Date().toISOString();
    db.prepare('UPDATE missions SET status = ?, progress_pct = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      nextPct,
      now,
      missionId,
    );

    logAudit(String(row.robot_id), req.authUser!.username, 'MISSION_UPDATE', `任务 "${row.title}" 状态变更为 ${nextStatus} (${nextPct}%)`);

    res.json({
      mission: {
        id: row.id,
        robotId: row.robot_id,
        title: row.title,
        missionType: row.mission_type,
        waypointsCount: Number(row.waypoints_count),
        distanceM: Number(row.distance_m),
        status: nextStatus,
        progressPct: nextPct,
        createdBy: row.created_by,
        createdAt: row.created_at,
        updatedAt: now,
      },
    });
  });

  app.delete('/api/missions/:missionId', requireAuth, (req: AuthedRequest, res: Response) => {
    const { missionId } = req.params;
    const row = db.prepare('SELECT * FROM missions WHERE id = ?').get(missionId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: '任务不存在' });
      return;
    }
    db.prepare('DELETE FROM missions WHERE id = ?').run(missionId);
    logAudit(String(row.robot_id), req.authUser!.username, 'MISSION_DELETE', `删除任务 "${row.title}"`);
    res.json({ ok: true });
  });

  // Action Sequences Choreography Routes
  app.get('/api/sequences', (req: Request, res: Response) => {
    const robotId = typeof req.query.robotId === 'string' ? req.query.robotId : null;
    const rows = (robotId
      ? db.prepare('SELECT * FROM action_sequences WHERE robot_id = ? ORDER BY created_at DESC').all(robotId)
      : db.prepare('SELECT * FROM action_sequences ORDER BY created_at DESC').all()) as Array<Record<string, unknown>>;

    res.json({
      sequences: rows.map((s) => ({
        id: String(s.id),
        robotId: String(s.robot_id),
        name: String(s.name),
        description: String(s.description),
        steps: JSON.parse(String(s.steps_json)),
        createdBy: String(s.created_by),
        createdAt: String(s.created_at),
      })),
    });
  });

  app.post('/api/sequences', requireAuth, (req: AuthedRequest, res: Response) => {
    const { robotId, name, description, steps } = req.body ?? {};
    if (typeof robotId !== 'string' || typeof name !== 'string' || !name.trim() || !Array.isArray(steps) || steps.length === 0) {
      res.status(400).json({ error: '请填写完整的动作序列名称并至少包含 1 个动作步骤' });
      return;
    }

    const robotExists = db.prepare('SELECT id FROM robots WHERE id = ?').get(robotId);
    if (!robotExists) {
      res.status(404).json({ error: '目标机器人不存在' });
      return;
    }

    const validPostures = ['stand', 'crouch', 'trot', 'climb', 'greet', 'stretch'];
    const cleanSteps = steps
      .slice(0, 12)
      .map((st: Record<string, unknown>) => ({
        posture: typeof st.posture === 'string' && validPostures.includes(st.posture) ? st.posture : 'stand',
        label: typeof st.label === 'string' && st.label.trim() ? st.label.trim().slice(0, 32) : '动作步骤',
        durationSec:
          typeof st.durationSec === 'number' && Number.isFinite(st.durationSec)
            ? Math.max(1, Math.min(20, Math.round(st.durationSec)))
            : 3,
      }));

    const seqId = `seq-${Date.now().toString(36)}`;
    const cleanName = name.trim().slice(0, 60);
    const cleanDesc =
      typeof description === 'string' && description.trim()
        ? description.trim().slice(0, 140)
        : cleanSteps.map((s) => s.label).join(' → ');
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO action_sequences (id, robot_id, name, description, steps_json, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(seqId, robotId, cleanName, cleanDesc, JSON.stringify(cleanSteps), req.authUser!.username, now);

    logAudit(robotId, req.authUser!.username, 'SEQUENCE_CREATE', `新建动作编排 "${cleanName}" (${cleanSteps.length} 步)`);

    res.status(201).json({
      sequence: {
        id: seqId,
        robotId,
        name: cleanName,
        description: cleanDesc,
        steps: cleanSteps,
        createdBy: req.authUser!.username,
        createdAt: now,
      },
    });
  });

  app.post('/api/sequences/:seqId/execute', requireAuth, (req: AuthedRequest, res: Response) => {
    const row = db.prepare('SELECT * FROM action_sequences WHERE id = ?').get(req.params.seqId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: '未找到指定动作序列' });
      return;
    }
    logAudit(String(row.robot_id), req.authUser!.username, 'SEQUENCE_RUN', `执行动作序列 "${row.name}"`);
    res.json({ ok: true });
  });

  app.delete('/api/sequences/:seqId', requireAuth, (req: AuthedRequest, res: Response) => {
    const row = db.prepare('SELECT * FROM action_sequences WHERE id = ?').get(req.params.seqId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: '未找到指定动作序列' });
      return;
    }
    db.prepare('DELETE FROM action_sequences WHERE id = ?').run(req.params.seqId);
    logAudit(String(row.robot_id), req.authUser!.username, 'SEQUENCE_DELETE', `删除动作序列 "${row.name}"`);
    res.json({ ok: true });
  });

  // Protected Diagnostics & Audit Logs
  app.get('/api/robots/:id/diagnostics', requireAuth, (req: Request, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM diagnostics WHERE robot_id = ? ORDER BY id DESC LIMIT 12')
      .all(req.params.id) as Array<Record<string, unknown>>;

    res.json({
      diagnostics: rows.map((d) => ({
        id: Number(d.id),
        robotId: d.robot_id,
        operatorName: d.operator_name,
        overallStatus: d.overall_status,
        summary: d.summary,
        checks: JSON.parse(String(d.checks_json)),
        createdAt: d.created_at,
      })),
    });
  });

  app.post('/api/robots/:id/diagnostics', requireAuth, (req: AuthedRequest, res: Response) => {
    const robot = getFullRobot(req.params.id);
    if (!robot) {
      res.status(404).json({ error: '机器人设备不存在' });
      return;
    }

    const actuatorJoints = robot.joints.filter((j) => j.category === 'actuator');
    const maxTemp = Math.max(...actuatorJoints.map((j) => j.tempC), 32);
    const hasWarn = robot.batterySoc < 20 || maxTemp > 58 || robot.posture === 'estop';

    const checks = [
      {
        subsystem: `${actuatorJoints.length}× 伺服关节总线`,
        status: maxTemp > 58 ? 'warn' : 'pass',
        metric: `最高温 ${maxTemp.toFixed(1)}°C · 0 故障码`,
        detail: 'RS485 / EtherCAT 实时通信延时 < 1.2ms',
      },
      {
        subsystem: robot.id === 'go2-pro-01' ? 'Unitree 4D LiDAR L1' : 'Livox MID-360 + D435i',
        status: robot.lidarActive ? 'pass' : 'warn',
        metric: robot.lidarActive ? '点云帧率正常 (20 Hz)' : '激光雷达处于待机休眠',
        detail: robot.lidarActive ? '避障走廊构建正常' : '建议开启 L1 雷达以启用自主避障',
      },
      {
        subsystem: '智能电池管理系统 (BMS)',
        status: robot.batterySoc < 20 ? 'warn' : 'pass',
        metric: `${robot.batteryVoltage.toFixed(1)}V · SOC ${robot.batterySoc.toFixed(1)}%`,
        detail: `电芯温升正常 (${robot.batteryTempC.toFixed(1)}°C)，循环 ${robot.batteryCycles} 次`,
      },
      {
        subsystem: '运动学零点与 IMU 标定',
        status: robot.posture === 'estop' ? 'warn' : 'pass',
        metric: robot.posture === 'estop' ? '急停锁止状态' : '9 轴 IMU 收敛正常',
        detail: robot.posture === 'estop' ? '需解除急停后恢复关节力矩使能' : '双编码器零位偏差 < 0.08°',
      },
    ];

    const overallStatus = hasWarn ? 'warning' : 'healthy';
    const summary = hasWarn
      ? '自检完成：检测到需要注意的运行状态项（请查看下方明细）'
      : `自检通过：${robot.model} 全部关节、激光雷达与动力电池运行健康`;

    const now = new Date().toISOString();
    const result = db
      .prepare(`
        INSERT INTO diagnostics (robot_id, operator_name, overall_status, summary, checks_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(robot.id, req.authUser!.username, overallStatus, summary, JSON.stringify(checks), now);

    logAudit(robot.id, req.authUser!.username, 'DIAGNOSTIC_RUN', summary);

    res.status(201).json({
      report: {
        id: Number(result.lastInsertRowid),
        robotId: robot.id,
        operatorName: req.authUser!.username,
        overallStatus,
        summary,
        checks,
        createdAt: now,
      },
    });
  });

  app.post('/api/robots/:id/ota-check', requireAuth, (req: AuthedRequest, res: Response) => {
    const robot = getFullRobot(req.params.id);
    if (!robot) {
      res.status(404).json({ error: '设备不存在' });
      return;
    }
    const now = new Date().toISOString();
    logAudit(robot.id, req.authUser!.username, 'OTA_CHECK', `校验固件版本 ${robot.firmwareVersion} 与 ${robot.sdkVersion} 完整性`);
    res.json({
      upToDate: true,
      currentFirmware: robot.firmwareVersion,
      sdkVersion: robot.sdkVersion,
      checkedAt: now,
      releaseNotes: '已同步 Unitree 官方最新稳定性补丁：优化斜坡防滑足端力控与 L1 点云抗强光滤波。',
    });
  });

  app.get('/api/robots/:id/logs', requireAuth, (req: Request, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM audit_logs WHERE robot_id = ? ORDER BY id DESC LIMIT 30')
      .all(req.params.id) as Array<Record<string, unknown>>;

    res.json({
      logs: rows.map((l) => ({
        id: Number(l.id),
        robotId: l.robot_id,
        operatorName: l.operator_name,
        action: l.action,
        detail: l.detail,
        createdAt: l.created_at,
      })),
    });
  });

  // Serve Vite in development or static dist in production
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(distDir, 'index.html'));

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Unitree Console API & Frontend server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Unitree Console server:', err);
  process.exit(1);
});
