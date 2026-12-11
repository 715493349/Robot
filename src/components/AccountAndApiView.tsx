import { useState } from 'react';
import { UserCheck, LogOut, LogIn, Smartphone, Copy, Check, Terminal } from 'lucide-react';
import type { AuditLogRecord, OperatorUser, RobotModelId } from '../types/unitree';

interface AccountAndApiViewProps {
  user: OperatorUser | null;
  robotId: RobotModelId;
  auditLogs: AuditLogRecord[];
  onOpenAuth: () => void;
  onLogout: () => Promise<void>;
}

const FLUTTER_CLIENT_SNIPPET = `// pubspec.yaml 依赖: http: ^1.2.2, flutter_3d_controller: ^2.1.0
import 'dart:convert';
import 'package:http/http.dart' as http;

class UnitreeApiClient {
  final String baseUrl; // 如 https://your-host.run.app
  String? _bearerToken;

  UnitreeApiClient(this.baseUrl);

  Future<void> login(String username, String password) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'username': username, 'password': password}),
    );
    if (res.statusCode != 200) throw Exception('登录失败: \${res.body}');
    _bearerToken = jsonDecode(res.body)['token'] as String;
  }

  Future<Map<String, dynamic>> fetchRobot(String robotId) async {
    final res = await http.get(Uri.parse('$baseUrl/api/robots/$robotId'));
    return jsonDecode(res.body)['robot'] as Map<String, dynamic>;
  }

  Future<void> sendPosture(String robotId, String posture) async {
    await http.post(
      Uri.parse('$baseUrl/api/robots/$robotId/command'),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $_bearerToken',
      },
      body: jsonEncode({'posture': posture}),
    );
  }
}`;

export function AccountAndApiView({
  user,
  robotId,
  auditLogs,
  onOpenAuth,
  onLogout,
}: AccountAndApiViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(FLUTTER_CLIENT_SNIPPET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-10 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Operator Session Card */}
        <section className="lg:col-span-5 rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-100 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-sky-400" />
              操作员账号与会话状态
            </h2>
          </div>

          {user ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#0A0D12] border border-white/8 p-4 space-y-2">
                <div className="text-base font-semibold text-slate-100">{user.displayName}</div>
                <div className="text-xs text-slate-400 font-mono-tabular">
                  <span>@{user.username}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{user.role === 'admin' ? '系统管理员' : '认证操作员'}</span>
                </div>
                <div className="text-[11px] text-slate-500 font-mono-tabular">
                  注册时间: {new Date(user.createdAt).toLocaleString('zh-CN')}
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[44px] rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>退出当前操作员登录</span>
              </button>
            </div>
          ) : (
            <div className="rounded-xl bg-[#0A0D12] border border-white/8 p-5 space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed">
                当前处于只读数字孪生检视模式。登录或注册操作员账号后，所有步态指令、关节零位标定、自主巡检任务与诊断日志均会持久化写入后端数据库。
              </p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="w-full min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>登录 / 注册操作员账号</span>
              </button>
            </div>
          )}

          {/* Android & iOS Adaptation Checklist */}
          <div className="pt-3 border-t border-white/8 space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
              <Smartphone className="w-4 h-4 text-sky-400" />
              <span>Android & iOS 跨端适配规格</span>
            </div>
            <div className="divide-y divide-white/8 rounded-xl bg-[#0A0D12] border border-white/8 text-xs">
              <div className="px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-slate-400">iOS 安全区与手势</span>
                <span className="text-slate-200 font-mono-tabular">SafeArea + 1指旋转/双指缩放</span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-slate-400">Android 触控热区</span>
                <span className="text-slate-200 font-mono-tabular">≥ 44×44 dp 拇指热区底栏</span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-slate-400">前后端分离协议</span>
                <span className="text-slate-200 font-mono-tabular">REST JSON + Bearer Token</span>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Flutter Client SDK & Real Audit Logs */}
        <section className="lg:col-span-7 space-y-6">
          {/* Real Audit Logs */}
          <div className="rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-100">实时控制指令审计日志</h3>
              <span className="font-mono-tabular text-xs text-slate-400">{robotId}</span>
            </div>

            {!user ? (
              <div className="rounded-xl bg-[#0A0D12] border border-white/8 p-5 text-center text-xs text-slate-400">
                请先登录操作员账号以查看真实控制审计流水。
              </div>
            ) : auditLogs.length === 0 ? (
              <div className="rounded-xl bg-[#0A0D12] border border-white/8 p-5 text-center text-xs text-slate-500">
                暂无操作日志，下发姿态或关节校准指令后将实时记录在此。
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-white/6 rounded-xl bg-[#0A0D12] border border-white/8">
                {auditLogs.map((log) => (
                  <div key={log.id} className="px-4 py-2.5 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="text-slate-200 font-medium truncate">{log.detail}</div>
                      <div className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                        {log.action} · 操作员 @{log.operatorName}
                      </div>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                      {new Date(log.createdAt).toLocaleTimeString('zh-CN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Flutter Multi-Platform Integration Reference */}
          <div className="rounded-2xl bg-[#111620] border border-white/8 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-slate-100 flex items-center gap-2">
                <Terminal className="w-4 h-4 text-sky-400" />
                Flutter (Android / iOS) 客户端对接代码
              </h3>
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[38px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '已复制' : '复制 Dart 代码'}</span>
              </button>
            </div>
            <p className="text-xs text-slate-400">
              当前后端 REST API 已完整解耦，Flutter iOS/Android 客户端可直接通过以下 Dart 服务对接同一套真实数据库：
            </p>
            <pre className="rounded-xl bg-[#0A0D12] border border-white/8 p-4 overflow-x-auto text-[11px] leading-relaxed font-mono-tabular text-sky-200">
              <code>{FLUTTER_CLIENT_SNIPPET}</code>
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
