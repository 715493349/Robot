import { useState, type FormEvent } from 'react';
import { Lock, UserPlus, LogIn, X } from 'lucide-react';
import { api } from '../services/api';
import type { OperatorUser } from '../types/unitree';

interface AuthModalProps {
  open: boolean;
  hasUsers: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: OperatorUser) => void;
}

export function AuthModal({ open, hasUsers, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(hasUsers ? 'login' : 'register');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await api.register({ username, displayName, password });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await api.login({ username, password });
        onAuthenticated(res.token, res.user);
      }
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '认证失败，请检查输入');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#121722] border border-white/10 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                {mode === 'register' ? '注册操作员账号' : '操作员安全登录'}
              </h2>
              <p className="text-xs text-slate-400">
                {!hasUsers && mode === 'register'
                  ? '首次使用将创建管理员账号并加密存储于服务端'
                  : '登录后可执行关节标定、指令下发与任务调度'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-white/5 transition-colors"
            aria-label="关闭登录窗口"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0A0D12] border border-white/10 mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'login' ? 'bg-[#1D2535] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            账号登录
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'register' ? 'bg-[#1D2535] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            注册新账号
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">用户名（字母/数字/下划线）</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={32}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="例如 operator_01"
              className="w-full h-11 px-3.5 rounded-xl bg-[#0A0D12] border border-white/10 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">操作员显示名称</label>
              <input
                type="text"
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="例如 张工 / 实验室控制台"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0A0D12] border border-white/10 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">密码（至少 6 位）</label>
            <input
              type="password"
              required
              minLength={6}
              maxLength={100}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入安全密码"
              className="w-full h-11 px-3.5 rounded-xl bg-[#0A0D12] border border-white/10 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            {mode === 'register' ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            <span>{loading ? '正在验证...' : mode === 'register' ? '创建账号并登录' : '登录控制终端'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
