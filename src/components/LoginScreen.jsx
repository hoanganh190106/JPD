import React, { useState } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  ShieldCheck,
  Sun,
  Moon,
  AlertCircle,
} from 'lucide-react';
import { loginUser, registerUser } from '../utils/auth';
import { SakuraLogo } from './kanji-bloom/SakuraArt';

export default function LoginScreen({ onLoginSuccess, isDark, onToggleTheme }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'login') {
      const res = loginUser(username, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onLoginSuccess(res.user);
      return;
    }

    if (password !== confirmPassword) {
      setError('Mật khẩu nhập lại không khớp.');
      return;
    }

    const res = registerUser(username, password, displayName);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onLoginSuccess(res.user);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 relative">
      {onToggleTheme && (
        <button
          type="button"
          onClick={onToggleTheme}
          className="fixed top-4 right-4 p-2.5 rounded-xl bg-[var(--kb-surface)] text-[var(--kb-text)] border border-[var(--kb-border)] shadow-xs hover:border-[var(--kb-green)] transition-all"
          title={isDark ? 'Chuyển sang giao diện Giấy Washi Sáng' : 'Chuyển sang giao diện Rừng Tối'}
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>
      )}

      <div className="w-full max-w-md jpd-card shadow-xl overflow-hidden animate-fadeIn">
        {/* Top Washi Sakura Banner */}
        <div
          className="px-6 pt-7 pb-6 border-b border-[var(--kb-border)] text-center space-y-2.5"
          style={{ background: 'var(--kb-sage)' }}
        >
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--kb-surface)] border border-[var(--kb-border)] flex items-center justify-center shadow-xs">
            <SakuraLogo size={34} />
          </div>
          <div>
            <h1 className="jpd-serif text-2xl font-bold tracking-tight text-[var(--kb-text)]">
              JPD <span className="italic font-normal text-[#bc5452]">Nihongo</span>
            </h1>
            <p className="text-xs text-[var(--kb-muted)] mt-1">
              Từ vựng &amp; Kanji JLPT N5–N3 · Lặp lại ngắt quãng SRS · Trợ lý AI
            </p>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="px-6 pt-5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--kb-bg)] rounded-2xl border border-[var(--kb-border)] text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl transition-all ${
                mode === 'login'
                  ? 'bg-[var(--kb-surface)] text-[var(--kb-green)] shadow-2xs border border-[var(--kb-border)]'
                  : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Đăng nhập</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl transition-all ${
                mode === 'register'
                  ? 'bg-[var(--kb-surface)] text-[var(--kb-green)] shadow-2xs border border-[var(--kb-border)]'
                  : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Tạo tài khoản</span>
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-2xl bg-[var(--kb-err-bg)] border border-[#d9847b] text-[var(--kb-err-text)] text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[var(--kb-text)]">Tài khoản</label>
            <div className="relative">
              <User className="w-4 h-4 text-[var(--kb-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nhập tên tài khoản..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--kb-bg)] border border-[var(--kb-border-strong)] text-sm text-[var(--kb-text)] placeholder:text-[var(--kb-subtle)] focus:outline-none focus:border-[var(--kb-green)]"
                required
              />
            </div>
          </div>

          {mode === 'register' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[var(--kb-text)]">
                Tên hiển thị (tùy chọn)
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ví dụ: Hoàng Anh"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--kb-bg)] border border-[var(--kb-border-strong)] text-sm text-[var(--kb-text)] placeholder:text-[var(--kb-subtle)] focus:outline-none focus:border-[var(--kb-green)]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[var(--kb-text)]">Mật khẩu</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--kb-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[var(--kb-bg)] border border-[var(--kb-border-strong)] text-sm text-[var(--kb-text)] placeholder:text-[var(--kb-subtle)] focus:outline-none focus:border-[var(--kb-green)]"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="p-1.5 text-[var(--kb-subtle)] hover:text-[var(--kb-text)] absolute right-2 top-1/2 -translate-y-1/2"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[var(--kb-text)]">
                Nhập lại mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--kb-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--kb-bg)] border border-[var(--kb-border-strong)] text-sm text-[var(--kb-text)] placeholder:text-[var(--kb-subtle)] focus:outline-none focus:border-[var(--kb-green)]"
                  required
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 jpd-btn-primary text-sm flex items-center justify-center gap-2"
          >
            {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            <span>
              {mode === 'login' ? 'Đăng nhập vào phòng học' : 'Tạo tài khoản & Bắt đầu học'}
            </span>
          </button>

          <div className="pt-2 border-t border-[var(--kb-border)] flex items-start gap-2 text-[11px] text-[var(--kb-muted)]">
            <ShieldCheck className="w-4 h-4 text-[var(--kb-green)] shrink-0 mt-0.5" />
            <span>
              Tiến độ học từ vựng, lịch SRS, vườn Sakura và chuỗi ngày học được lưu bền vững theo riêng từng tài khoản.
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
