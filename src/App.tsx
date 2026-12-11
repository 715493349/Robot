import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Compass,
  Cpu,
  Gamepad2,
  Lightbulb,
  OctagonAlert,
  Radar,
  RotateCw,
  Square,
  User,
  Volume2,
} from 'lucide-react';
import { AccountAndApiView } from './components/AccountAndApiView';
import { AuthModal } from './components/AuthModal';
import { DiagnosticsView } from './components/DiagnosticsView';
import { JointInspectorSheet } from './components/JointInspectorSheet';
import { MissionsView } from './components/MissionsView';
import { RobotViewport3D, type CameraPreset } from './components/RobotViewport3D';
import { api } from './services/api';
import type {
  ActionSequenceRecord,
  AuditLogRecord,
  DiagnosticReport,
  MissionRecord,
  OperatorUser,
  RobotModelId,
  RobotPosture,
  RobotUnit,
  VelocityInput,
} from './types/unitree';

type AppTab = 'twin' | 'missions' | 'diagnostics' | 'account';

const POSTURE_OPTIONS: Array<{ id: RobotPosture; label: string }> = [
  { id: 'stand', label: '站立' },
  { id: 'crouch', label: '趴下' },
  { id: 'trot', label: '小跑' },
  { id: 'climb', label: '爬坡' },
  { id: 'greet', label: '握手' },
  { id: 'stretch', label: '伸展' },
];

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'orbit', label: '360°' },
  { id: 'front', label: '正视' },
  { id: 'side', label: '侧视' },
  { id: 'top', label: '俯视' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('twin');
  const [robots, setRobots] = useState<RobotUnit[]>([]);
  const [activeModelId, setActiveModelId] = useState<RobotModelId>('g1-edu-01');
  const [missions, setMissions] = useState<MissionRecord[]>([]);
  const [sequences, setSequences] = useState<ActionSequenceRecord[]>([]);
  const [playingSeqState, setPlayingSeqState] = useState<{
    seq: ActionSequenceRecord;
    stepIndex: number;
  } | null>(null);
  const [diagnostics, setDiagnostics] = useState<DiagnosticReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  const [hasUsers, setHasUsers] = useState(true);
  const [user, setUser] = useState<OperatorUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [selectedPartKey, setSelectedPartKey] = useState<string | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('orbit');
  const [autoRotate, setAutoRotate] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showJoystick, setShowJoystick] = useState(false);
  const [velocity, setVelocity] = useState<VelocityInput>({ vx: 0, vy: 0, vyaw: 0 });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);

  const joystickRef = useRef<HTMLDivElement | null>(null);
  const joyDraggingRef = useRef(false);
  const seqTimersRef = useRef<number[]>([]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const stopSequencePlayback = useCallback(
    (silent = false) => {
      seqTimersRef.current.forEach((id) => window.clearTimeout(id));
      seqTimersRef.current = [];
      setPlayingSeqState((prev) => {
        if (prev && !silent) {
          showToast(`已停止序列「${prev.seq.name}」`);
        }
        return null;
      });
    },
    [showToast],
  );

  useEffect(() => {
    return () => {
      seqTimersRef.current.forEach((id) => window.clearTimeout(id));
      seqTimersRef.current = [];
    };
  }, []);

  const refreshProtectedData = useCallback(async (robotId: RobotModelId) => {
    if (!api.getToken()) return;
    try {
      const [diagRes, logsRes] = await Promise.all([
        api.getDiagnostics(robotId),
        api.getAuditLogs(robotId),
      ]);
      setDiagnostics(diagRes.diagnostics);
      setAuditLogs(logsRes.logs);
    } catch {
      // Ignore transient auth check error
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [authRes, robotsRes, missionsRes, seqRes] = await Promise.all([
          api.getAuthStatus(),
          api.getRobots(),
          api.getMissions(),
          api.getSequences(),
        ]);
        if (!active) return;
        setHasUsers(authRes.hasUsers);
        setUser(authRes.user);
        setRobots(robotsRes.robots);
        setMissions(missionsRes.missions);
        setSequences(seqRes.sequences);
      } catch (err) {
        if (active) {
          showToast(err instanceof Error ? err.message : '无法连接后端服务');
        }
      } finally {
        if (active) setLoadingInitial(false);
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, [showToast]);

  useEffect(() => {
    if (user) {
      refreshProtectedData(activeModelId);
    } else {
      setDiagnostics([]);
      setAuditLogs([]);
    }
  }, [user, activeModelId, refreshProtectedData]);

  // Keyboard WASD motion control on 3D twin stage
  useEffect(() => {
    if (activeTab !== 'twin') return;
    const keys = new Set<string>();
    const syncKeys = () => {
      const vx = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const vy = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      setVelocity((prev) => (prev.vx === vx && prev.vy === vy ? prev : { ...prev, vx, vy }));
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        keys.add(e.code);
        syncKeys();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (keys.delete(e.code)) syncKeys();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [activeTab]);

  const activeRobot = useMemo(
    () => robots.find((r) => r.id === activeModelId) ?? robots[0] ?? null,
    [robots, activeModelId],
  );

  const selectedJoint = useMemo(
    () => activeRobot?.joints.find((j) => j.partKey === selectedPartKey) ?? null,
    [activeRobot, selectedPartKey],
  );

  const replaceRobot = useCallback((updated: RobotUnit) => {
    setRobots((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  }, []);

  const handleAuthenticated = (token: string, nextUser: OperatorUser) => {
    api.setToken(token);
    setUser(nextUser);
    setHasUsers(true);
    showToast(`欢迎回来，${nextUser.displayName}`);
    refreshProtectedData(activeModelId);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless
    }
    api.setToken(null);
    setUser(null);
    setDiagnostics([]);
    setAuditLogs([]);
    showToast('已安全退出控制终端');
  };

  const sendRobotCommand = useCallback(
    async (cmd: Parameters<typeof api.sendCommand>[1], successLabel?: string, targetRobotId?: RobotModelId) => {
      const targetId = targetRobotId ?? activeRobot?.id;
      if (!targetId) return;
      if (!user) {
        setAuthModalOpen(true);
        showToast('请先登录后下发实时控制指令');
        return;
      }
      if (cmd.posture === 'estop') {
        stopSequencePlayback(true);
      }
      try {
        const res = await api.sendCommand(targetId, cmd);
        replaceRobot(res.robot);
        refreshProtectedData(targetId);
        if (successLabel) showToast(successLabel);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '指令下发失败');
      }
    },
    [activeRobot?.id, user, stopSequencePlayback, replaceRobot, refreshProtectedData, showToast],
  );

  const handlePlaySequence = async (seq: ActionSequenceRecord) => {
    if (!user) {
      setAuthModalOpen(true);
      showToast('请先登录后执行动作序列');
      return;
    }
    if (seq.steps.length === 0) return;

    try {
      await api.executeSequence(seq.id);
      stopSequencePlayback(true);
      setActiveModelId(seq.robotId);
      setSelectedPartKey(null);
      setActiveTab('twin');

      let delayMs = 0;
      const timers: number[] = [];

      seq.steps.forEach((step, idx) => {
        const t = window.setTimeout(() => {
          setPlayingSeqState({ seq, stepIndex: idx });
          void sendRobotCommand(
            { posture: step.posture },
            `动作序列 (${idx + 1}/${seq.steps.length}): ${step.label}`,
            seq.robotId,
          );
        }, delayMs);
        timers.push(t);
        delayMs += Math.max(1, step.durationSec) * 1000;
      });

      const endTimer = window.setTimeout(() => {
        setPlayingSeqState(null);
        seqTimersRef.current = [];
        showToast(`动作序列「${seq.name}」执行完毕`);
      }, delayMs);
      timers.push(endTimer);

      seqTimersRef.current = timers;
      refreshProtectedData(seq.robotId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '动作序列启动失败');
    }
  };

  const handleVoiceBroadcast = () => {
    if (!activeRobot) return;
    const postureLabel =
      POSTURE_OPTIONS.find((p) => p.id === activeRobot.posture)?.label ??
      (activeRobot.posture === 'estop' ? '急停锁止' : activeRobot.posture);
    const modelLabel = activeRobot.id === 'g1-edu-01' ? 'G1 人形智能体' : 'Go2 四足机器狗';
    const text = `宇树${modelLabel}状态正常，当前电量百分之${Math.round(activeRobot.batterySoc)}，处于${postureLabel}模式。`;

    showToast(text);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'zh-CN';
        utterance.rate = 1.05;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Fallback already shown via toast
      }
    }
  };

  const handleUpdateExploded = (factor: number) => {
    if (!activeRobot) return;
    // Update local state immediately for smooth slider dragging
    setRobots((prev) =>
      prev.map((r) => (r.id === activeRobot.id ? { ...r, explodedFactor: factor } : r)),
    );
  };

  const commitExplodedFactor = async (factor: number) => {
    if (!activeRobot || !user) return;
    try {
      const res = await api.sendCommand(activeRobot.id, { explodedFactor: factor });
      replaceRobot(res.robot);
    } catch {
      // Keep smooth local preview
    }
  };

  const handleUpdateJointAngle = async (partKey: string, angleDeg: number) => {
    if (!activeRobot) return;
    const res = await api.updateJoint(activeRobot.id, partKey, { currentAngleDeg: angleDeg });
    replaceRobot(res.robot);
    refreshProtectedData(activeRobot.id);
  };

  const handleCalibrateZero = async (partKey: string) => {
    if (!activeRobot) return;
    const res = await api.updateJoint(activeRobot.id, partKey, { calibrateZero: true });
    replaceRobot(res.robot);
    refreshProtectedData(activeRobot.id);
    showToast(`${partKey} 零位校准已保存`);
  };

  const handleJoystickMove = (clientX: number, clientY: number) => {
    const el = joystickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2 - 14;
    const dx = Math.max(-1, Math.min(1, (clientX - cx) / radius));
    const dy = Math.max(-1, Math.min(1, -(clientY - cy) / radius));
    setVelocity({ vx: Number(dy.toFixed(2)), vy: Number(dx.toFixed(2)), vyaw: 0 });
  };

  return (
    <div className="min-h-screen h-full flex flex-col bg-[#0A0D12] text-slate-100 overflow-hidden">
      {/* Strict 3-Zone Top Bar */}
      <header className="h-14 pt-safe px-4 sm:px-6 border-b border-white/10 bg-[#0A0D12] flex items-center justify-between gap-8 shrink-0 z-40">
        <button
          type="button"
          onClick={() => setActiveTab('twin')}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 text-left"
        >
          Unitree Console
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
          <button
            type="button"
            onClick={() => setActiveTab('twin')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'twin' ? 'text-white border-sky-500' : 'border-transparent hover:text-slate-200'
            }`}
          >
            3D 孪生控制
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('missions')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'missions' ? 'text-white border-sky-500' : 'border-transparent hover:text-slate-200'
            }`}
          >
            步态与任务
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('diagnostics')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'diagnostics' ? 'text-white border-sky-500' : 'border-transparent hover:text-slate-200'
            }`}
          >
            硬件与诊断
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'account' ? 'text-white border-sky-500' : 'border-transparent hover:text-slate-200'
            }`}
          >
            账号与接口
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              退出 ({user.displayName})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              登录操作台
            </button>
          )}
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 relative overflow-y-auto overflow-x-hidden">
        {loadingInitial || !activeRobot ? (
          <div className="h-full flex items-center justify-center text-sm text-slate-400">
            正在同步宇树硬件孪生数据...
          </div>
        ) : activeTab === 'twin' ? (
          <div className="relative w-full h-full min-h-[540px]">
            {/* Full Viewport 3D Scene */}
            <RobotViewport3D
              modelId={activeRobot.id}
              posture={activeRobot.posture}
              explodedFactor={activeRobot.explodedFactor}
              lidarActive={activeRobot.lidarActive}
              headlightBrightness={activeRobot.headlightBrightness}
              joints={activeRobot.joints}
              selectedPartKey={selectedPartKey}
              cameraPreset={cameraPreset}
              autoRotate={autoRotate}
              velocity={velocity}
              onSelectPart={(key) => setSelectedPartKey(key)}
            />

            {/* Minimal Top-Left Unboxed Spec & Model Selector */}
            <div className="pointer-events-none absolute top-4 left-4 right-4 flex flex-wrap items-start justify-between gap-3 z-10">
              <div className="pointer-events-auto space-y-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111620] border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      stopSequencePlayback(true);
                      setActiveModelId('g1-edu-01');
                      setSelectedPartKey(null);
                    }}
                    className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeRobot.id === 'g1-edu-01'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    G1 人形 (最新代)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopSequencePlayback(true);
                      setActiveModelId('go2-pro-01');
                      setSelectedPartKey(null);
                    }}
                    className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeRobot.id === 'go2-pro-01'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Go2 Pro 四足
                  </button>
                </div>

                <div className="text-xs text-slate-300 font-mono-tabular bg-[#0A0D12]/85 px-3 py-1.5 rounded-lg border border-white/8">
                  <span>{activeRobot.model}</span>
                  <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                  <span>电量 {activeRobot.batterySoc.toFixed(1)}%</span>
                  <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                  <span>{activeRobot.batteryVoltage.toFixed(1)}V</span>
                  <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                  <span className={activeRobot.posture === 'estop' ? 'text-rose-400 font-semibold' : 'text-sky-400'}>
                    {activeRobot.posture === 'estop' ? '急停锁止' : activeRobot.gaitMode}
                  </span>
                </div>
              </div>
            </div>

            {/* Optional Virtual Dual-Axis Joystick */}
            {showJoystick && (
              <div className="absolute left-4 bottom-40 md:bottom-32 z-20 flex flex-col items-center gap-1.5">
                <div
                  ref={joystickRef}
                  onPointerDown={(e) => {
                    joyDraggingRef.current = true;
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    handleJoystickMove(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (!joyDraggingRef.current) return;
                    handleJoystickMove(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => {
                    joyDraggingRef.current = false;
                    setVelocity({ vx: 0, vy: 0, vyaw: 0 });
                  }}
                  onPointerCancel={() => {
                    joyDraggingRef.current = false;
                    setVelocity({ vx: 0, vy: 0, vyaw: 0 });
                  }}
                  className="w-28 h-28 rounded-full bg-[#111620] border border-white/15 relative flex items-center justify-center touch-none cursor-grab active:cursor-grabbing shadow-xl"
                >
                  <div
                    className="w-10 h-10 rounded-full bg-sky-500/80 border border-sky-300 shadow-lg pointer-events-none"
                    style={{
                      transform: `translate(${velocity.vy * 36}px, ${-velocity.vx * 36}px)`,
                    }}
                  />
                </div>
                <span className="font-mono-tabular text-[11px] text-slate-400 bg-[#0A0D12]/90 px-2 py-0.5 rounded">
                  vx {velocity.vx.toFixed(1)} · vy {velocity.vy.toFixed(1)}
                </span>
              </div>
            )}

            {/* Collapsible Bottom Control Dock (Zero Center Occlusion) */}
            <div
              className={`fixed md:absolute left-1/2 -translate-x-1/2 z-20 w-[95vw] max-w-[960px] transition-transform duration-200 ${
                dockCollapsed ? 'bottom-18 md:bottom-4 translate-y-[calc(100%-36px)]' : 'bottom-18 md:bottom-4 translate-y-0'
              }`}
            >
              {playingSeqState && (
                <div className="mb-2 mx-auto max-w-md rounded-xl bg-[#111620] border border-sky-500/40 px-3.5 py-2 flex items-center justify-between gap-3 shadow-lg">
                  <div className="min-w-0 text-xs text-slate-200 truncate">
                    <span className="text-sky-400 font-semibold">执行序列:</span>{' '}
                    <span>{playingSeqState.seq.name}</span>
                    <span className="font-mono-tabular text-slate-400 ml-1.5">
                      ({playingSeqState.stepIndex + 1}/{playingSeqState.seq.steps.length} ·{' '}
                      {playingSeqState.seq.steps[playingSeqState.stepIndex]?.label})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => stopSequencePlayback()}
                    className="min-h-[32px] px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-xs font-medium flex items-center gap-1 shrink-0"
                  >
                    <Square className="w-3 h-3" />
                    <span>停止</span>
                  </button>
                </div>
              )}

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setDockCollapsed((v) => !v)}
                  className="h-9 px-4 rounded-t-xl bg-[#111620] border border-b-0 border-white/12 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>{dockCollapsed ? '展开控制面板' : '收起控制面板（纯享 3D）'}</span>
                </button>
              </div>

              <div className="rounded-2xl bg-[#111620] border border-white/12 p-3 sm:p-4 shadow-2xl space-y-3">
                {/* Row 1: Posture & E-Stop */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0A0D12] border border-white/8 shrink-0">
                    {POSTURE_OPTIONS.map((p) => {
                      const active = activeRobot.posture === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => sendRobotCommand({ posture: p.id }, `已切换至 ${p.label} 模式`)}
                          className={`min-h-[40px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            active ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      sendRobotCommand(
                        { posture: activeRobot.posture === 'estop' ? 'stand' : 'estop' },
                        activeRobot.posture === 'estop' ? '已解除急停并恢复站立' : '已触发紧急制动 (E-Stop)',
                      )
                    }
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                      activeRobot.posture === 'estop'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300'
                    }`}
                  >
                    <OctagonAlert className="w-4 h-4" />
                    <span>{activeRobot.posture === 'estop' ? '解除急停' : '急停制动'}</span>
                  </button>

                  {/* Quick Part Dropdown */}
                  <select
                    aria-label="快速定位部件或关节"
                    value={selectedPartKey ?? ''}
                    onChange={(e) => setSelectedPartKey(e.target.value || null)}
                    className="min-h-[44px] px-3 rounded-xl bg-[#0A0D12] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-sky-500 shrink-0"
                  >
                    <option value="">点击模型或选部件检视参数...</option>
                    {activeRobot.joints.map((j) => (
                      <option key={j.partKey} value={j.partKey}>
                        {j.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Row 2: Exploded View + Camera Presets + Hardware Toggles */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/8">
                  <div className="flex items-center gap-2.5 min-w-[200px] flex-1 max-w-xs">
                    <span className="text-xs text-slate-400 whitespace-nowrap">结构爆炸</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={activeRobot.explodedFactor}
                      onChange={(e) => handleUpdateExploded(Number(e.target.value))}
                      onMouseUp={(e) => commitExplodedFactor(Number((e.target as HTMLInputElement).value))}
                      onTouchEnd={(e) => commitExplodedFactor(Number((e.target as HTMLInputElement).value))}
                      className="flex-1 accent-sky-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                      aria-label="3D 爆炸视图分离程度"
                    />
                    <span className="font-mono-tabular text-xs text-slate-300 w-9 text-right">
                      {Math.round(activeRobot.explodedFactor * 100)}%
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#0A0D12] border border-white/8">
                      {CAMERA_OPTIONS.map((cam) => (
                        <button
                          key={cam.id}
                          type="button"
                          onClick={() => setCameraPreset(cam.id)}
                          className={`min-h-[36px] px-2.5 rounded-md text-xs transition-colors whitespace-nowrap ${
                            cameraPreset === cam.id ? 'bg-[#1D2535] text-white font-medium' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {cam.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setAutoRotate((v) => !v)}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        autoRotate
                          ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                          : 'bg-[#0A0D12] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>环绕</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        sendRobotCommand(
                          { lidarActive: !activeRobot.lidarActive },
                          activeRobot.lidarActive ? '已关闭 4D LiDAR 扫描束' : '已开启 4D LiDAR 扫描束',
                        )
                      }
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        activeRobot.lidarActive
                          ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                          : 'bg-[#0A0D12] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Radar className="w-3.5 h-3.5" />
                      <span>雷达</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        sendRobotCommand(
                          { headlightBrightness: activeRobot.headlightBrightness > 0 ? 0 : 85 },
                          activeRobot.headlightBrightness > 0 ? '前照灯已关闭' : '前照灯已开启',
                        )
                      }
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        activeRobot.headlightBrightness > 0
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'bg-[#0A0D12] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>补光</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowJoystick((v) => !v)}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        showJoystick
                          ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                          : 'bg-[#0A0D12] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Gamepad2 className="w-3.5 h-3.5" />
                      <span>摇杆</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleVoiceBroadcast}
                      className="min-h-[40px] px-3 rounded-xl border bg-[#0A0D12] border-white/10 text-slate-300 hover:text-white hover:border-sky-500/40 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>语音</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Part / Joint Inspector Drawer / Mobile Sheet */}
            <JointInspectorSheet
              joint={selectedJoint}
              isAuthenticated={Boolean(user)}
              onClose={() => setSelectedPartKey(null)}
              onUpdateAngle={handleUpdateJointAngle}
              onCalibrateZero={handleCalibrateZero}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          </div>
        ) : activeTab === 'missions' ? (
          <MissionsView
            robot={activeRobot}
            missions={missions}
            sequences={sequences}
            isAuthenticated={Boolean(user)}
            onRequireAuth={() => setAuthModalOpen(true)}
            onSelectGait={(gaitMode, posture) =>
              sendRobotCommand({ gaitMode, posture }, `步态已切换: ${gaitMode}`)
            }
            onTogglePerception={(patch) =>
              sendRobotCommand(
                patch,
                patch.lidarActive !== undefined
                  ? patch.lidarActive
                    ? '激光雷达已激活'
                    : '激光雷达已休眠'
                  : patch.obstacleAvoidance
                    ? '自主避障已开启'
                    : '自主避障已关闭',
              )
            }
            onCreateMission={async (payload) => {
              const res = await api.createMission(payload);
              setMissions((prev) => [res.mission, ...prev]);
              refreshProtectedData(activeRobot.id);
              showToast('巡检任务已保存至服务端');
            }}
            onUpdateMission={async (missionId, status) => {
              const res = await api.updateMission(missionId, { status });
              setMissions((prev) => prev.map((m) => (m.id === missionId ? res.mission : m)));
              refreshProtectedData(activeRobot.id);
            }}
            onDeleteMission={async (missionId) => {
              await api.deleteMission(missionId);
              setMissions((prev) => prev.filter((m) => m.id !== missionId));
              refreshProtectedData(activeRobot.id);
              showToast('任务已删除');
            }}
            onPlaySequence={handlePlaySequence}
            onCreateSequence={async (payload) => {
              const res = await api.createSequence(payload);
              setSequences((prev) => [res.sequence, ...prev]);
              refreshProtectedData(activeRobot.id);
              showToast(`动作序列「${res.sequence.name}」已保存`);
            }}
            onDeleteSequence={async (seqId) => {
              await api.deleteSequence(seqId);
              setSequences((prev) => prev.filter((s) => s.id !== seqId));
              refreshProtectedData(activeRobot.id);
              showToast('动作序列已删除');
            }}
          />
        ) : activeTab === 'diagnostics' ? (
          <DiagnosticsView
            robot={activeRobot}
            diagnostics={diagnostics}
            isAuthenticated={Boolean(user)}
            onRequireAuth={() => setAuthModalOpen(true)}
            onRunDiagnostic={async () => {
              const res = await api.runDiagnostic(activeRobot.id);
              setDiagnostics((prev) => [res.report, ...prev]);
              refreshProtectedData(activeRobot.id);
              showToast('全机硬件自检完成');
            }}
            onCheckOta={async () => {
              const res = await api.checkOta(activeRobot.id);
              refreshProtectedData(activeRobot.id);
              return res;
            }}
            onInspectPartIn3D={(partKey) => {
              setSelectedPartKey(partKey);
              setActiveTab('twin');
            }}
          />
        ) : (
          <AccountAndApiView
            user={user}
            robotId={activeRobot.id}
            auditLogs={auditLogs}
            onOpenAuth={() => setAuthModalOpen(true)}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Android & iOS Thumb Zone) */}
      <nav
        aria-label="移动端底部导航"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 pb-safe bg-[#0D1118] border-t border-white/10 grid grid-cols-4 items-center"
      >
        <button
          type="button"
          onClick={() => setActiveTab('twin')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'twin' ? 'text-sky-400' : 'text-slate-400'
          }`}
        >
          <Box className="w-5 h-5" />
          <span>3D 孪生</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('missions')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'missions' ? 'text-sky-400' : 'text-slate-400'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span>步态任务</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('diagnostics')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'diagnostics' ? 'text-sky-400' : 'text-slate-400'
          }`}
        >
          <Cpu className="w-5 h-5" />
          <span>硬件诊断</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('account')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'account' ? 'text-sky-400' : 'text-slate-400'
          }`}
        >
          <User className="w-5 h-5" />
          <span>账号接口</span>
        </button>
      </nav>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#161E2E] border border-sky-500/40 text-xs font-medium text-sky-100 shadow-2xl whitespace-nowrap"
        >
          {toastMsg}
        </div>
      )}

      {/* Login / Register Modal */}
      <AuthModal
        open={authModalOpen}
        hasUsers={hasUsers}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
