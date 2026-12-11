import { useState, type FormEvent } from 'react';
import {
  Play,
  Pause,
  CheckCircle2,
  Trash2,
  Plus,
  Navigation,
  Compass,
  Activity,
  Radar,
  ShieldCheck,
  ListOrdered,
  X,
} from 'lucide-react';
import { LidarSlamCanvas } from './LidarSlamCanvas';
import type {
  ActionSequenceRecord,
  ActionSequenceStep,
  MissionRecord,
  RobotModelId,
  RobotPosture,
  RobotUnit,
} from '../types/unitree';

interface MissionsViewProps {
  robot: RobotUnit;
  missions: MissionRecord[];
  sequences: ActionSequenceRecord[];
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onSelectGait: (gaitMode: string, posture?: RobotUnit['posture']) => Promise<void>;
  onTogglePerception: (patch: { lidarActive?: boolean; obstacleAvoidance?: boolean }) => Promise<void>;
  onCreateMission: (payload: {
    robotId: RobotModelId;
    title: string;
    missionType: MissionRecord['missionType'];
    waypointsCount: number;
    distanceM: number;
  }) => Promise<void>;
  onUpdateMission: (missionId: string, status: MissionRecord['status']) => Promise<void>;
  onDeleteMission: (missionId: string) => Promise<void>;
  onPlaySequence: (seq: ActionSequenceRecord) => Promise<void>;
  onCreateSequence: (payload: {
    robotId: RobotModelId;
    name: string;
    description?: string;
    steps: ActionSequenceStep[];
  }) => Promise<void>;
  onDeleteSequence: (seqId: string) => Promise<void>;
}

const GAIT_PRESETS: Record<RobotModelId, Array<{ name: string; desc: string; posture: RobotUnit['posture'] }>> = {
  'go2-pro-01': [
    { name: 'AI 地形自适应步态', desc: '强化学习力控，自动适应草地、碎石与湿滑地面', posture: 'trot' },
    { name: '楼梯与 40° 斜坡攀爬', desc: '抬腿高度增强至 16cm，实时足端防滑补偿', posture: 'climb' },
    { name: 'ISS 2.0 无线伴随模式', desc: '自动保持 1.5m 侧后方跟随并实时 4D L1 避障', posture: 'trot' },
    { name: '低功耗卧姿待命 / 回充对接', desc: '降低关节保持电流，准备接入自动充电桩', posture: 'crouch' },
  ],
  'g1-edu-01': [
    { name: '双足动态平衡步态', desc: '1 kHz 全身动力学控制，稳态行走速度 2.0 m/s', posture: 'trot' },
    { name: '抗冲击与斜坡稳姿模式', desc: '120 N·m 膝关节瞬时阻尼吸收地面反作用力', posture: 'climb' },
    { name: '双臂协作灵巧作业模式', desc: '锁定下肢站立重心，释放 Dex3-1 手部操作空间', posture: 'stand' },
    { name: '半蹲收纳准备姿态', desc: '降低全身质心以便运输折叠或能耗休眠', posture: 'crouch' },
  ],
};

const MISSION_TYPE_LABELS: Record<MissionRecord['missionType'], string> = {
  patrol: '自主巡逻',
  inspection: '设备巡检',
  mapping: 'SLAM 建图',
  docking: '自动回充',
};

const STATUS_LABELS: Record<MissionRecord['status'], string> = {
  queued: '待执行',
  running: '执行中',
  paused: '已暂停',
  completed: '已完成',
};

const STEP_POSTURE_OPTIONS: Array<{ posture: RobotPosture; label: string }> = [
  { posture: 'stand', label: '稳态站立' },
  { posture: 'greet', label: '挥手致意' },
  { posture: 'trot', label: '小跑前进' },
  { posture: 'climb', label: '高抬腿爬坡' },
  { posture: 'stretch', label: '舒展伸懒腰' },
  { posture: 'crouch', label: '低姿蹲伏' },
];

export function MissionsView({
  robot,
  missions,
  sequences,
  isAuthenticated,
  onRequireAuth,
  onSelectGait,
  onTogglePerception,
  onCreateMission,
  onUpdateMission,
  onDeleteMission,
  onPlaySequence,
  onCreateSequence,
  onDeleteSequence,
}: MissionsViewProps) {
  const [title, setTitle] = useState('');
  const [missionType, setMissionType] = useState<MissionRecord['missionType']>('patrol');
  const [waypointsCount, setWaypointsCount] = useState(8);
  const [distanceM, setDistanceM] = useState(120);
  const [submitting, setSubmitting] = useState(false);

  // Action Sequence Choreographer state
  const [seqName, setSeqName] = useState('');
  const [seqDesc, setSeqDesc] = useState('');
  const [draftPosture, setDraftPosture] = useState<RobotPosture>('greet');
  const [draftDuration, setDraftDuration] = useState(3);
  const [draftSteps, setDraftSteps] = useState<ActionSequenceStep[]>([
    { posture: 'stand', label: '稳态站立', durationSec: 2 },
    { posture: 'greet', label: '挥手致意', durationSec: 3 },
    { posture: 'stand', label: '稳态站立', durationSec: 2 },
  ]);
  const [savingSeq, setSavingSeq] = useState(false);

  const robotMissions = missions.filter((m) => m.robotId === robot.id);
  const robotSequences = sequences.filter((s) => s.robotId === robot.id);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onCreateMission({
        robotId: robot.id,
        title: title.trim(),
        missionType,
        waypointsCount,
        distanceM,
      });
      setTitle('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddDraftStep = () => {
    const label = STEP_POSTURE_OPTIONS.find((o) => o.posture === draftPosture)?.label ?? draftPosture;
    const clampedSec = Math.max(1, Math.min(15, Number(draftDuration) || 2));
    setDraftSteps((prev) => [...prev, { posture: draftPosture, label, durationSec: clampedSec }]);
  };

  const handleSaveSequence = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!seqName.trim() || draftSteps.length === 0) return;
    setSavingSeq(true);
    try {
      await onCreateSequence({
        robotId: robot.id,
        name: seqName.trim(),
        description: seqDesc.trim() || undefined,
        steps: draftSteps,
      });
      setSeqName('');
      setSeqDesc('');
    } finally {
      setSavingSeq(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-10 space-y-8">
      {/* Header Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#111620] border border-white/8 p-4">
          <div className="text-xs text-slate-400">当前机型与序列号</div>
          <div className="font-display text-lg font-semibold text-slate-100 mt-1">{robot.model}</div>
          <div className="font-mono-tabular text-xs text-slate-500 mt-1">{robot.serialNumber}</div>
        </div>

        <div className="rounded-2xl bg-[#111620] border border-white/8 p-4">
          <div className="text-xs text-slate-400">激活步态算法</div>
          <div className="font-display text-base font-semibold text-sky-400 mt-1 truncate">{robot.gaitMode}</div>
          <div className="font-mono-tabular text-xs text-slate-400 mt-1">
            线速度 {robot.speedMps.toFixed(2)} m/s
          </div>
        </div>

        <div className="rounded-2xl bg-[#111620] border border-white/8 p-4">
          <div className="text-xs text-slate-400">感知与避障状态</div>
          <div className="font-display text-base font-semibold text-slate-100 mt-1">
            {robot.lidarActive ? '3D/4D LiDAR 开启' : '激光雷达休眠'}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            自主避障: {robot.obstacleAvoidance ? '已激活' : '已关闭'}
          </div>
        </div>

        <div className="rounded-2xl bg-[#111620] border border-white/8 p-4">
          <div className="text-xs text-slate-400">动力电池估算续航</div>
          <div className="font-mono-tabular text-lg font-semibold text-slate-100 mt-1">
            {robot.batterySoc.toFixed(1)}% · {Math.round(robot.batterySoc * 1.15)} min
          </div>
          <div className="font-mono-tabular text-xs text-slate-400 mt-1">
            {robot.batteryVoltage.toFixed(1)}V · {robot.batteryTempC.toFixed(1)}°C
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Gait Presets & Real-time SLAM Radar */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-100 flex items-center gap-2">
                <Compass className="w-4 h-4 text-sky-400" />
                运动控制与步态模式
              </h2>
              <span className="text-xs text-slate-400">实时切换</span>
            </div>

            <div className="space-y-2.5">
              {GAIT_PRESETS[robot.id].map((preset) => {
                const active = robot.gaitMode === preset.name;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        onRequireAuth();
                        return;
                      }
                      onSelectGait(preset.name, preset.posture);
                    }}
                    className={`w-full text-left rounded-xl p-3.5 border transition-colors min-h-[56px] ${
                      active
                        ? 'bg-sky-500/12 border-sky-500/40 text-slate-100'
                        : 'bg-[#0A0D12] border-white/8 text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{preset.name}</span>
                      {active && <span className="text-xs font-medium text-sky-400 shrink-0">当前激活</span>}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{preset.desc}</p>
                  </button>
                );
              })}
            </div>

            {/* Attitude Telemetry Bar */}
            <div className="pt-2 border-t border-white/8 space-y-2">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Activity className="w-3.5 h-3.5 text-sky-400" />
                <span>IMU 与足端力矩分布概览</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono-tabular">
                <div className="rounded-lg bg-[#0A0D12] border border-white/6 py-2 px-2">
                  <div className="text-[11px] text-slate-500">俯仰 Pitch</div>
                  <div className="text-xs font-semibold text-slate-200 mt-0.5">
                    {robot.posture === 'stretch' ? '+12.4°' : robot.posture === 'greet' ? '-8.0°' : '+0.2°'}
                  </div>
                </div>
                <div className="rounded-lg bg-[#0A0D12] border border-white/6 py-2 px-2">
                  <div className="text-[11px] text-slate-500">横滚 Roll</div>
                  <div className="text-xs font-semibold text-slate-200 mt-0.5">0.0°</div>
                </div>
                <div className="rounded-lg bg-[#0A0D12] border border-white/6 py-2 px-2">
                  <div className="text-[11px] text-slate-500">控制周期</div>
                  <div className="text-xs font-semibold text-slate-200 mt-0.5">
                    {robot.id === 'go2-pro-01' ? '500 Hz' : '1000 Hz'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Real-time 2D SLAM Radar */}
          <section className="rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-100 flex items-center gap-2">
                <Radar className="w-4 h-4 text-sky-400" />
                实时激光雷达 SLAM 避障视野
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      onRequireAuth();
                      return;
                    }
                    onTogglePerception({ lidarActive: !robot.lidarActive });
                  }}
                  className={`min-h-[36px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                    robot.lidarActive
                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                      : 'bg-[#0A0D12] border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Radar className="w-3.5 h-3.5" />
                  <span>{robot.lidarActive ? '雷达开启' : '雷达休眠'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      onRequireAuth();
                      return;
                    }
                    onTogglePerception({ obstacleAvoidance: !robot.obstacleAvoidance });
                  }}
                  className={`min-h-[36px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                    robot.obstacleAvoidance
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0A0D12] border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{robot.obstacleAvoidance ? '避障激活' : '避障关闭'}</span>
                </button>
              </div>
            </div>

            <LidarSlamCanvas robot={robot} />

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>蓝点: 360° 轮廓点云 · 琥珀点: 识别障碍物 · 绿线: 规划避障路径</span>
              <span className="font-mono-tabular text-slate-300">
                {robot.id === 'g1-edu-01' ? 'Livox MID-360' : 'Unitree 4D L1'}
              </span>
            </div>
          </section>
        </div>

        {/* Right Column: Autonomous Waypoint Missions & Action Sequence Studio */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-100 flex items-center gap-2">
              <Navigation className="w-4 h-4 text-sky-400" />
              自主航点巡检与建图任务
            </h2>
            <span className="font-mono-tabular text-xs text-slate-400">共 {robotMissions.length} 项任务</span>
          </div>

          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl bg-[#0A0D12] border border-white/8 p-3.5">
            <div className="sm:col-span-5">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="输入巡检或建图任务名称..."
                className="w-full h-11 px-3 rounded-xl bg-[#111620] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                value={missionType}
                onChange={(e) => setMissionType(e.target.value as MissionRecord['missionType'])}
                className="w-full h-11 px-3 rounded-xl bg-[#111620] border border-white/10 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value="patrol">自主巡逻</option>
                <option value="inspection">设备巡检</option>
                <option value="mapping">SLAM 建图</option>
                <option value="docking">自动回充</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <input
                type="number"
                min={1}
                max={100}
                value={waypointsCount}
                onChange={(e) => setWaypointsCount(Number(e.target.value))}
                aria-label="航点数量"
                title="航点数量"
                className="w-full h-11 px-3 rounded-xl bg-[#111620] border border-white/10 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>新建</span>
              </button>
            </div>
          </form>

          {robotMissions.length === 0 ? (
            <div className="rounded-xl bg-[#0A0D12] border border-white/8 py-10 text-center text-xs text-slate-500">
              当前设备暂无巡检任务，可在上方创建新任务。
            </div>
          ) : (
            <div className="divide-y divide-white/8 border border-white/8 rounded-xl bg-[#0A0D12]">
              {robotMissions.map((m) => (
                <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-medium text-slate-100 truncate">{m.title}</div>
                    <div className="text-xs text-slate-400 font-mono-tabular">
                      <span>{MISSION_TYPE_LABELS[m.missionType]}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{m.waypointsCount} 个航点</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{m.distanceM} m</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className={m.status === 'running' ? 'text-sky-400' : m.status === 'completed' ? 'text-emerald-400' : 'text-slate-300'}>
                        {STATUS_LABELS[m.status]} ({m.progressPct}%)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {m.status !== 'running' && m.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isAuthenticated) {
                            onRequireAuth();
                            return;
                          }
                          onUpdateMission(m.id, 'running');
                        }}
                        className="min-h-[44px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>启动</span>
                      </button>
                    )}

                    {m.status === 'running' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isAuthenticated) {
                              onRequireAuth();
                              return;
                            }
                            onUpdateMission(m.id, 'paused');
                          }}
                          className="min-h-[44px] px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          <span>暂停</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isAuthenticated) {
                              onRequireAuth();
                              return;
                            }
                            onUpdateMission(m.id, 'completed');
                          }}
                          className="min-h-[44px] px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>完成</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (!isAuthenticated) {
                          onRequireAuth();
                          return;
                        }
                        onDeleteMission(m.id);
                      }}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors"
                      aria-label="删除任务"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          </section>

          {/* Action Sequence Choreographer */}
          <section className="rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-100 flex items-center gap-2">
                <ListOrdered className="w-4 h-4 text-sky-400" />
                动作编排与自动执行序列
              </h2>
              <span className="font-mono-tabular text-xs text-slate-400">已存 {robotSequences.length} 组序列</span>
            </div>

            <form onSubmit={handleSaveSequence} className="rounded-xl bg-[#0A0D12] border border-white/8 p-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={seqName}
                  onChange={(e) => setSeqName(e.target.value)}
                  placeholder="输入动作序列名称 (如：迎宾展示)..."
                  className="w-full h-11 px-3 rounded-xl bg-[#111620] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
                <input
                  type="text"
                  value={seqDesc}
                  onChange={(e) => setSeqDesc(e.target.value)}
                  placeholder="简短说明 (选填)..."
                  className="w-full h-11 px-3 rounded-xl bg-[#111620] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* Add Step Row */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={draftPosture}
                  onChange={(e) => setDraftPosture(e.target.value as RobotPosture)}
                  aria-label="选择动作姿态"
                  className="h-11 px-3 rounded-xl bg-[#111620] border border-white/10 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                >
                  {STEP_POSTURE_OPTIONS.map((opt) => (
                    <option key={opt.posture} value={opt.posture}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={draftDuration}
                    onChange={(e) => setDraftDuration(Number(e.target.value))}
                    aria-label="动作持续秒数"
                    className="w-16 h-11 px-2.5 rounded-xl bg-[#111620] border border-white/10 text-xs font-mono-tabular text-slate-100 text-center focus:outline-none focus:border-sky-500"
                  />
                  <span className="text-xs text-slate-400">秒</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddDraftStep}
                  className="h-11 px-3.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>加入动作节点</span>
                </button>
                <button
                  type="submit"
                  disabled={savingSeq || !seqName.trim() || draftSteps.length === 0}
                  className="h-11 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-semibold text-xs ml-auto transition-colors"
                >
                  {savingSeq ? '保存中...' : '保存动作序列'}
                </button>
              </div>

              {/* Draft Steps Timeline */}
              {draftSteps.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {draftSteps.map((step, idx) => (
                    <div
                      key={`${step.posture}-${idx}`}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111620] border border-white/10 text-xs text-slate-200"
                    >
                      <span className="font-mono-tabular text-sky-400">{idx + 1}.</span>
                      <span>{step.label}</span>
                      <span className="font-mono-tabular text-slate-400">({step.durationSec}s)</span>
                      <button
                        type="button"
                        onClick={() => setDraftSteps((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-500 hover:text-rose-400 ml-0.5"
                        aria-label={`移除第 ${idx + 1} 步`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </form>

            {robotSequences.length === 0 ? (
              <div className="rounded-xl bg-[#0A0D12] border border-white/8 py-8 text-center text-xs text-slate-500">
                当前机型暂无动作序列，可在上方编排并保存。
              </div>
            ) : (
              <div className="divide-y divide-white/8 border border-white/8 rounded-xl bg-[#0A0D12]">
                {robotSequences.map((seq) => {
                  const totalSec = seq.steps.reduce((sum, s) => sum + s.durationSec, 0);
                  return (
                    <div key={seq.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-100 truncate">{seq.name}</span>
                          <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                            {seq.steps.length} 步 · {totalSec}s
                          </span>
                        </div>
                        {seq.description && <p className="text-xs text-slate-400 truncate">{seq.description}</p>}
                        <div className="text-xs text-slate-500 font-mono-tabular truncate">
                          {seq.steps.map((s) => `${s.label}(${s.durationSec}s)`).join(' → ')}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isAuthenticated) {
                              onRequireAuth();
                              return;
                            }
                            onPlaySequence(seq);
                          }}
                          className="min-h-[44px] px-3.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>在 3D 中执行</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isAuthenticated) {
                              onRequireAuth();
                              return;
                            }
                            onDeleteSequence(seq.id);
                          }}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors"
                          aria-label="删除动作序列"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
