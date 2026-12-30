import React, { useState } from 'react';
import {
  X,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  Eye,
  EyeOff,
  ClipboardPaste,
  ShieldCheck,
  Bot,
} from 'lucide-react';
import { getAiConfig, saveAiConfig, testAiConnection } from '../utils/aiClient';

export default function AiSettingsModal({ isOpen, onClose }) {
  const initialConfig = getAiConfig();
  const initialModel =
    initialConfig.provider === 'deepseek'
      ? initialConfig.model || 'deepseek-chat'
      : initialConfig.model === 'gemini-3.8-pro'
        ? 'gemini-2.5-pro'
        : ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'].includes(initialConfig.model)
          ? initialConfig.model
          : 'gemini-2.5-flash';

  const [provider, setProvider] = useState(initialConfig.provider || 'gemini');
  const [apiKey, setApiKey] = useState(initialConfig.apiKey || '');
  const [model, setModel] = useState(initialModel);
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleProviderChange = (newProvider) => {
    setProvider(newProvider);
    if (newProvider === 'gemini') {
      setModel('gemini-2.5-flash');
    } else {
      setModel('deepseek-chat');
    }
    setTestResult(null);
  };

  const handlePasteKey = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setApiKey(text.trim());
      }
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleTestConnection = async () => {
    if (!apiKey.trim()) {
      setTestResult({ success: false, message: 'Vui lòng nhập API Key trước khi kiểm tra.' });
      return;
    }
    setIsTesting(true);
    setTestResult(null);

    const res = await testAiConnection({
      provider,
      apiKey: apiKey.trim(),
      model,
    });

    setIsTesting(false);
    setTestResult(res);
  };

  const handleSave = () => {
    saveAiConfig({
      provider,
      apiKey: apiKey.trim(),
      model,
    });
    setSavedSuccess(true);
    setTimeout(() => {
      onClose();
    }, 650);
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-fadeIn"
    >
      <div
        className="jpd-card w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[var(--kb-green)] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="jpd-serif text-base sm:text-lg font-bold">Cài đặt Trợ lý AI</h2>
              <p className="text-xs text-white/80">Dịch thuật &amp; Phân tích tiếng Nhật theo nhu cầu</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/15 text-white/80 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          <div className="space-y-2">
            <label className="font-bold text-[var(--kb-text)] text-xs uppercase tracking-wider block">
              1. Chọn Nhà cung cấp AI
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleProviderChange('gemini')}
                className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                  provider === 'gemini'
                    ? 'border-[var(--kb-green)] bg-[var(--kb-green-soft)]'
                    : 'border-[var(--kb-border-strong)] bg-[var(--kb-surface)] hover:border-[var(--kb-green)]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-[var(--kb-text)] text-sm">Google Gemini</span>
                  {provider === 'gemini' && (
                    <CheckCircle2 className="w-4 h-4 text-[var(--kb-green)]" />
                  )}
                </div>
                <span className="text-[11px] text-[var(--kb-muted)]">
                  Mặc định: gemini-2.5-flash (Nhanh &amp; Miễn phí)
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleProviderChange('deepseek')}
                className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                  provider === 'deepseek'
                    ? 'border-[var(--kb-green)] bg-[var(--kb-green-soft)]'
                    : 'border-[var(--kb-border-strong)] bg-[var(--kb-surface)] hover:border-[var(--kb-green)]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-[var(--kb-text)] text-sm">DeepSeek</span>
                  {provider === 'deepseek' && (
                    <CheckCircle2 className="w-4 h-4 text-[var(--kb-green)]" />
                  )}
                </div>
                <span className="text-[11px] text-[var(--kb-muted)]">
                  Model: deepseek-chat (Thông minh &amp; Tiết kiệm)
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-[var(--kb-text)] text-xs block">
              Mã Model (Khuyến nghị mặc định)
            </label>
            {provider === 'gemini' ? (
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[var(--kb-bg)] text-[var(--kb-text)] border border-[var(--kb-border-strong)] rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-[var(--kb-green)]"
              >
                <option value="gemini-2.5-flash">gemini-2.5-flash (Khuyên dùng — Nhanh, chuẩn nhất)</option>
                <option value="gemini-2.5-pro">gemini-2.5-pro (Phân tích sâu, chính xác cao)</option>
                <option value="gemini-2.0-flash">gemini-2.0-flash (Dự phòng ổn định)</option>
              </select>
            ) : (
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="deepseek-chat"
                className="w-full px-3.5 py-2.5 bg-[var(--kb-bg)] text-[var(--kb-text)] border border-[var(--kb-border-strong)] rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-[var(--kb-green)]"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-bold text-[var(--kb-text)] text-xs uppercase tracking-wider">
                2. API Key ({provider === 'gemini' ? 'Gemini' : 'DeepSeek'})
              </label>
              <button
                type="button"
                onClick={handlePasteKey}
                className="text-[11px] text-[var(--kb-green)] hover:underline font-semibold flex items-center gap-1"
              >
                <ClipboardPaste className="w-3 h-3" />
                <span>Dán từ bộ nhớ tạm</span>
              </button>
            </div>

            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  setTestResult(null);
                }}
                placeholder={provider === 'gemini' ? 'AIzaSy...' : 'sk-...'}
                className="w-full pl-3.5 pr-11 py-2.5 bg-[var(--kb-bg)] text-[var(--kb-text)] border border-[var(--kb-border-strong)] rounded-xl text-xs sm:text-sm font-mono focus:outline-none focus:border-[var(--kb-green)]"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="p-1.5 text-[var(--kb-subtle)] hover:text-[var(--kb-text)] absolute right-2 top-1/2 -translate-y-1/2"
                title={showKey ? 'Ẩn Key' : 'Hiện Key'}
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="pt-1 flex items-center justify-between text-[11px] text-[var(--kb-muted)]">
              <span className="flex items-center gap-1 text-[var(--kb-green)] font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Lưu cục bộ trên trình duyệt máy bạn</span>
              </span>
              {provider === 'gemini' ? (
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--kb-green)] hover:underline flex items-center gap-1 font-semibold"
                >
                  <span>Lấy Gemini Key miễn phí</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <a
                  href="https://platform.deepseek.com/api_keys"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--kb-green)] hover:underline flex items-center gap-1 font-semibold"
                >
                  <span>Lấy DeepSeek Key</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          {testResult && (
            <div
              className={`p-3.5 rounded-2xl border text-xs leading-relaxed flex items-start gap-2.5 animate-fadeIn ${
                testResult.success
                  ? 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)]'
                  : 'bg-[var(--kb-err-bg)] border-[#d9847b] text-[var(--kb-err-text)]'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <p className="font-bold">
                  {testResult.success ? 'Kiểm tra thành công!' : 'Kiểm tra thất bại'}
                </p>
                <p>{testResult.message}</p>
              </div>
            </div>
          )}

          {savedSuccess && (
            <div className="p-3 bg-[var(--kb-ok-bg)] border border-[var(--kb-ok-border)] text-[var(--kb-ok-text)] text-xs font-bold rounded-2xl flex items-center justify-center gap-2 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4" />
              <span>Đã lưu cài đặt AI thành công!</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[var(--kb-bg)] border-t border-[var(--kb-border)] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={isTesting || !apiKey.trim()}
            onClick={handleTestConnection}
            className="jpd-btn-outline px-4 py-2 text-xs inline-flex items-center gap-2"
          >
            {isTesting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--kb-green)]" />
                <span>Đang kết nối...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-[#bc5452]" />
                <span>Kiểm tra kết nối</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="jpd-btn-outline px-4 py-2 text-xs">
              Đóng
            </button>
            <button type="button" onClick={handleSave} className="jpd-btn-primary px-5 py-2 text-xs">
              Lưu cài đặt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
