import { useState, type FormEvent } from 'react';
import { Play, Pause, CheckCircle2, Trash2, Plus, Navigation, Compass, Activity } from 'lucide-react';
import type { MissionRecord, RobotModelId, RobotUnit } from '../types/unitree';

interface MissionsViewProps {
  robot: RobotUnit;
  missions: MissionRecord[];
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onSelectGait: (gaitMode: string, posture?: RobotUnit['posture']) => Promise<void>;
  onCreateMission: (payload: {
    robotId: RobotModelId;
    title: string;
    missionType: MissionRecord['missionType'];
    waypointsCount: number;
    distanceM: number;
  }) => Promise<void>;
  onUpdateMission: (missionId: string, status: MissionRecord['status']) => Promise<void>;
  onDeleteMission: (missionId: string) => Promise<void>;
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

export function MissionsView({
  robot,
  missions,
  isAuthenticated,
  onRequireAuth,
  onSelectGait,
  onCreateMission,
  onUpdateMission,
  onDeleteMission,
}: MissionsViewProps) {
  const [title, setTitle] = useState('');
  const [missionType, setMissionType] = useState<MissionRecord['missionType']>('patrol');
  const [waypointsCount, setWaypointsCount] = useState(8);
  const [distanceM, setDistanceM] = useState(120);
  const [submitting, setSubmitting] = useState(false);

  const robotMissions = missions.filter((m) => m.robotId === robot.id);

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
        {/* Left: Gait Mode Presets */}
        <section className="lg:col-span-5 rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-4">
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

        {/* Right: Autonomous Waypoint Missions */}
        <section className="lg:col-span-7 rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-5">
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
      </div>
    </div>
  );
}
