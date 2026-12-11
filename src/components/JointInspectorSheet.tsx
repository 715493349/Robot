import { useState, useEffect } from 'react';
import { Crosshair, RotateCcw, X, Cpu, Zap, Activity, ShieldCheck } from 'lucide-react';
import type { RobotJoint } from '../types/unitree';

interface JointInspectorSheetProps {
  joint: RobotJoint | null;
  isAuthenticated: boolean;
  onClose: () => void;
  onUpdateAngle: (partKey: string, angleDeg: number) => Promise<void>;
  onCalibrateZero: (partKey: string) => Promise<void>;
  onRequireAuth: () => void;
}

const SPEC_LABELS: Record<string, string> = {
  massKg: '部件重量',
  interfaceBus: '通信总线',
  dimensions: '结构尺寸',
  detectionRange: '探测距离',
  ambientLight: '环境光耐受',
  controlFreq: '控制频率',
  wireless: '无线模组',
  capacity: '标称能量',
  chargeRate: '充电规格',
  resolution: '图像分辨率',
  fov: '视场角 (FOV)',
  payload: '额定负载',
  protection: '防护特性',
  encoder: '位置编码器',
  peakCurrent: '峰值电流',
  footSensor: '足端力传感',
  impactBuffer: '缓冲机构',
  frameRate: '点云速率',
  dofTotal: '自由度配置',
  endurance: '典型续航',
  peakDischarge: '持续放电',
  routing: '线束设计',
  handPayload: '机械臂负载',
  tactile: '触觉扩展',
  ankleType: '踝关节构型',
  speed: '稳态步速',
};

export function JointInspectorSheet({
  joint,
  isAuthenticated,
  onClose,
  onUpdateAngle,
  onCalibrateZero,
  onRequireAuth,
}: JointInspectorSheetProps) {
  const [draftAngle, setDraftAngle] = useState<number>(joint?.currentAngleDeg ?? 0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (joint) {
      setDraftAngle(joint.currentAngleDeg);
    }
  }, [joint]);

  if (!joint) return null;

  const isActuator = joint.category === 'actuator';
  const hasAngleRange = joint.maxAngleDeg > joint.minAngleDeg;

  const handleCommitAngle = async (val: number) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    try {
      await onUpdateAngle(joint.partKey, val);
    } finally {
      setBusy(false);
    }
  };

  const handleCalibrate = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    try {
      await onCalibrateZero(joint.partKey);
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      aria-label="关节与零件参数检视器"
      className="fixed inset-x-0 bottom-0 z-30 lg:inset-x-auto lg:right-4 lg:top-16 lg:bottom-24 lg:w-92 rounded-t-3xl lg:rounded-2xl bg-[#111620] border border-white/10 shadow-2xl flex flex-col max-h-[72vh] lg:max-h-none"
    >
      <div className="lg:hidden w-10 h-1 rounded-full bg-slate-600 mx-auto mt-2.5 mb-1 shrink-0" />

      <div className="flex items-start justify-between gap-3 px-5 pt-3 pb-3.5 border-b border-white/10 shrink-0">
        <div className="min-w-0">
          <div className="text-xs text-sky-400 font-medium truncate">
            {joint.hardwareModel}
          </div>
          <h3 className="font-display text-base font-semibold text-slate-100 truncate mt-0.5">
            {joint.name}
          </h3>
          <div className="text-xs text-slate-400 mt-0.5">
            <span>代码 {joint.partKey}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>故障码 {joint.errorCode}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors shrink-0"
          aria-label="关闭参数面板"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        <p className="text-xs leading-relaxed text-slate-300">
          {joint.specs.highlightNote}
        </p>

        {/* Live telemetry metrics */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[#0A0D12] border border-white/8 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Activity className="w-3.5 h-3.5 text-sky-400" />
              <span>{isActuator ? '输出扭矩 / 峰值' : '工作温度'}</span>
            </div>
            <div className="font-mono-tabular text-base font-semibold text-slate-100 mt-1">
              {isActuator ? `${joint.torqueNm.toFixed(1)} / ${joint.maxTorqueNm} N·m` : `${joint.tempC.toFixed(1)} °C`}
            </div>
          </div>

          <div className="rounded-xl bg-[#0A0D12] border border-white/8 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>母线电压 · 温升</span>
            </div>
            <div className="font-mono-tabular text-base font-semibold text-slate-100 mt-1">
              {joint.voltageV.toFixed(1)}V · {joint.tempC.toFixed(1)}°C
            </div>
          </div>
        </div>

        {/* Interactive Angle Control for Actuators */}
        {isActuator && hasAngleRange && (
          <div className="rounded-xl bg-[#0A0D12] border border-white/10 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-sky-400" />
                实时关节角度调试
              </span>
              <span className="font-mono-tabular text-sm font-semibold text-sky-400">
                {draftAngle.toFixed(1)}°
              </span>
            </div>

            <input
              type="range"
              min={joint.minAngleDeg}
              max={joint.maxAngleDeg}
              step={0.5}
              value={draftAngle}
              onChange={(e) => setDraftAngle(Number(e.target.value))}
              onMouseUp={() => handleCommitAngle(draftAngle)}
              onTouchEnd={() => handleCommitAngle(draftAngle)}
              className="w-full accent-sky-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
              aria-label="关节目标角度滑块"
            />

            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-500">
              <span>下限 {joint.minAngleDeg}°</span>
              <span>零偏 {joint.zeroOffsetDeg.toFixed(2)}°</span>
              <span>上限 {joint.maxAngleDeg}°</span>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCommitAngle(draftAngle)}
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-medium transition-colors whitespace-nowrap"
              >
                下发角度指令
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleCalibrate}
                className="min-h-[44px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>零位校准</span>
              </button>
            </div>
          </div>
        )}

        {/* Technical Specifications Table */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Cpu className="w-3.5 h-3.5 text-slate-400" />
            <span>真实硬件工程规格</span>
          </div>
          <div className="divide-y divide-white/8 border border-white/8 rounded-xl bg-[#0A0D12]">
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-slate-400">传动 / 架构</span>
              <span className="text-slate-200 font-mono-tabular text-right">{joint.gearRatio}</span>
            </div>
            {Object.entries(joint.specs)
              .filter(([key]) => key !== 'highlightNote')
              .map(([key, val]) => (
                <div key={key} className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-400 shrink-0">{SPEC_LABELS[key] ?? key}</span>
                  <span className="text-slate-200 font-mono-tabular text-right">{val}</span>
                </div>
              ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 pb-2">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>最近校准时间: {new Date(joint.calibratedAt).toLocaleString('zh-CN')}</span>
        </div>
      </div>
    </aside>
  );
}
