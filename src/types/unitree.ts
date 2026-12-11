export type RobotModelId = 'go2-pro-01' | 'g1-edu-01';

export type RobotPosture =
  | 'stand'
  | 'crouch'
  | 'trot'
  | 'climb'
  | 'greet'
  | 'stretch'
  | 'estop';

export type PartCategory = 'actuator' | 'sensor' | 'compute' | 'power' | 'chassis';

export interface RobotPartSpecs {
  massKg: string;
  interfaceBus: string;
  dimensions: string;
  highlightNote: string;
  [key: string]: string;
}

export interface RobotJoint {
  id: string;
  robotId: RobotModelId;
  partKey: string;
  name: string;
  category: PartCategory;
  hardwareModel: string;
  gearRatio: string;
  maxTorqueNm: number;
  currentAngleDeg: number;
  minAngleDeg: number;
  maxAngleDeg: number;
  zeroOffsetDeg: number;
  torqueNm: number;
  tempC: number;
  voltageV: number;
  errorCode: string;
  specs: RobotPartSpecs;
  calibratedAt: string;
}

export interface BmsCell {
  index: number;
  voltageV: number;
  tempC: number;
}

export interface RobotUnit {
  id: RobotModelId;
  model: string;
  seriesName: string;
  serialNumber: string;
  firmwareVersion: string;
  sdkVersion: string;
  posture: RobotPosture;
  gaitMode: string;
  speedMps: number;
  batterySoc: number;
  batteryVoltage: number;
  batteryTempC: number;
  batteryCycles: number;
  lidarActive: boolean;
  obstacleAvoidance: boolean;
  headlightBrightness: number;
  explodedFactor: number;
  updatedAt: string;
  bmsCells: BmsCell[];
  joints: RobotJoint[];
}

export interface MissionRecord {
  id: string;
  robotId: RobotModelId;
  title: string;
  missionType: 'patrol' | 'inspection' | 'docking' | 'mapping';
  waypointsCount: number;
  distanceM: number;
  status: 'queued' | 'running' | 'paused' | 'completed';
  progressPct: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: number;
  robotId: RobotModelId;
  operatorName: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface DiagnosticCheckItem {
  subsystem: string;
  status: 'pass' | 'warn';
  metric: string;
  detail: string;
}

export interface DiagnosticReport {
  id: number;
  robotId: RobotModelId;
  operatorName: string;
  overallStatus: 'healthy' | 'warning';
  summary: string;
  checks: DiagnosticCheckItem[];
  createdAt: string;
}

export interface OperatorUser {
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'operator';
  createdAt: string;
}

export interface AuthStatusResponse {
  hasUsers: boolean;
  authenticated: boolean;
  user: OperatorUser | null;
}

export interface VelocityInput {
  vx: number; // -1..1 forward/back
  vy: number; // -1..1 strafe
  vyaw: number; // -1..1 yaw turn
}

export interface ActionSequenceStep {
  posture: RobotPosture;
  label: string;
  durationSec: number;
}

export interface ActionSequenceRecord {
  id: string;
  robotId: RobotModelId;
  name: string;
  description: string;
  steps: ActionSequenceStep[];
  createdBy: string;
  createdAt: string;
}
