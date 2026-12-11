import { useState } from 'react';
import { BatteryCharging, Cpu, ShieldAlert, CheckCircle2, RefreshCw, ArrowUpRight } from 'lucide-react';
import type { DiagnosticReport, RobotUnit } from '../types/unitree';

interface DiagnosticsViewProps {
  robot: RobotUnit;
  diagnostics: DiagnosticReport[];
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onRunDiagnostic: () => Promise<void>;
  onCheckOta: () => Promise<{
    upToDate: boolean;
    currentFirmware: string;
    sdkVersion: string;
    checkedAt: string;
    releaseNotes: string;
  }>;
  onInspectPartIn3D: (partKey: string) => void;
}

export function DiagnosticsView({
  robot,
  diagnostics,
  isAuthenticated,
  onRequireAuth,
  onRunDiagnostic,
  onCheckOta,
  onInspectPartIn3D,
}: DiagnosticsViewProps) {
  const [runningDiag, setRunningDiag] = useState(false);
  const [checkingOta, setCheckingOta] = useState(false);
  const [otaMessage, setOtaMessage] = useState<string | null>(null);

  const handleRunDiag = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setRunningDiag(true);
    try {
      await onRunDiagnostic();
    } finally {
      setRunningDiag(false);
    }
  };

  const handleOta = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setCheckingOta(true);
    try {
      const res = await onCheckOta();
      setOtaMessage(`${res.currentFirmware} · ${res.releaseNotes}`);
    } finally {
      setCheckingOta(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-10 space-y-6">
      {/* Top Action Bar */}
      <section className="rounded-2xl bg-[#111620] border border-white/8 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            {robot.model} 硬件健康与系统诊断
          </h2>
          <div className="text-xs text-slate-400 font-mono-tabular mt-1">
            <span>固件 {robot.firmwareVersion}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>SDK {robot.sdkVersion}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>循环充电 {robot.batteryCycles} 次</span>
          </div>
          {otaMessage && (
            <p className="text-xs text-sky-400 mt-2">{otaMessage}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={checkingOta}
            onClick={handleOta}
            className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingOta ? 'animate-spin' : ''}`} />
            <span>校验固件 OTA</span>
          </button>

          <button
            type="button"
            disabled={runningDiag}
            onClick={handleRunDiag}
            className="min-h-[44px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>{runningDiag ? '正在扫描总线...' : '执行全机自检'}</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* BMS Cell Matrix */}
        <section className="lg:col-span-5 rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-100 flex items-center gap-2">
              <BatteryCharging className="w-4 h-4 text-sky-400" />
              智能电池电芯均衡 (BMS)
            </h3>
            <span className="font-mono-tabular text-xs text-slate-300">
              {robot.batteryVoltage.toFixed(1)}V · {robot.batterySoc.toFixed(1)}%
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
            {robot.bmsCells.map((cell) => (
              <div
                key={cell.index}
                className="rounded-xl bg-[#0A0D12] border border-white/8 px-3 py-2.5 flex items-center justify-between font-mono-tabular"
              >
                <span className="text-xs text-slate-400">Cell {String(cell.index).padStart(2, '0')}</span>
                <div className="text-right">
                  <div className="text-xs font-semibold text-slate-100">{cell.voltageV.toFixed(3)}V</div>
                  <div className="text-[11px] text-slate-500">{cell.tempC.toFixed(1)}°C</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Diagnostic Reports */}
        <section className="lg:col-span-7 rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-100">实时诊断报告记录</h3>
            {!isAuthenticated && (
              <span className="text-xs text-slate-400">登录后可查看历史并触发新诊断</span>
            )}
          </div>

          {!isAuthenticated ? (
            <div className="rounded-xl bg-[#0A0D12] border border-white/8 p-6 text-center space-y-3">
              <p className="text-xs text-slate-400">诊断历史记录受操作员权限保护，请先登录后查看或执行全机自检。</p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="min-h-[44px] px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors"
              >
                登录操作员账号
              </button>
            </div>
          ) : diagnostics.length === 0 ? (
            <div className="rounded-xl bg-[#0A0D12] border border-white/8 p-6 text-center text-xs text-slate-500">
              暂无历史自检报告，点击右上角“执行全机自检”生成实时报告。
            </div>
          ) : (
            <div className="space-y-3">
              {diagnostics.slice(0, 3).map((rep) => (
                <div key={rep.id} className="rounded-xl bg-[#0A0D12] border border-white/8 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {rep.overallStatus === 'healthy' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                      )}
                      <span className="text-xs font-medium text-slate-100">{rep.summary}</span>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                      {new Date(rep.createdAt).toLocaleTimeString('zh-CN')}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {rep.checks.map((chk) => (
                      <div key={chk.subsystem} className="rounded-lg bg-[#111620] border border-white/6 px-3 py-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-200 font-medium truncate">{chk.subsystem}</span>
                          <span className={`font-mono-tabular shrink-0 ${chk.status === 'pass' ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {chk.status === 'pass' ? '通过' : '注意'}
                          </span>
                        </div>
                        <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">{chk.metric}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Full Joint & Subsystem Matrix */}
      <section className="rounded-2xl bg-[#111620] border border-white/8 overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-slate-100">全机关节与核心部件实时矩阵</h3>
          <span className="font-mono-tabular text-xs text-slate-400">共 {robot.joints.length} 个硬件节点</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/8 text-[11px] text-slate-400 bg-[#0A0D12]">
                <th className="py-3 px-4 font-medium">部件名称</th>
                <th className="py-3 px-4 font-medium">硬件型号</th>
                <th className="py-3 px-4 font-medium">当前角度</th>
                <th className="py-3 px-4 font-medium">实时扭矩</th>
                <th className="py-3 px-4 font-medium">温度 / 电压</th>
                <th className="py-3 px-4 font-medium">故障码</th>
                <th className="py-3 px-4 font-medium text-right">3D 定位</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6 text-xs">
              {robot.joints.map((j) => (
                <tr key={j.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-3 px-4 font-medium text-slate-100 whitespace-nowrap">{j.name}</td>
                  <td className="py-3 px-4 text-slate-400 whitespace-nowrap">{j.hardwareModel}</td>
                  <td className="py-3 px-4 font-mono-tabular text-slate-200 whitespace-nowrap">
                    {j.category === 'actuator' ? `${j.currentAngleDeg.toFixed(1)}°` : '—'}
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-slate-200 whitespace-nowrap">
                    {j.maxTorqueNm > 0 ? `${j.torqueNm.toFixed(1)} / ${j.maxTorqueNm} N·m` : '—'}
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-slate-300 whitespace-nowrap">
                    {j.tempC.toFixed(1)}°C · {j.voltageV.toFixed(1)}V
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-emerald-400 whitespace-nowrap">{j.errorCode}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspectPartIn3D(j.partKey)}
                      className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-sky-500/12 hover:bg-sky-500/20 text-sky-300 text-xs font-medium transition-colors"
                    >
                      <span>在 3D 中查看</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
