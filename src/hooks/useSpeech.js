import { useEffect, useRef, useCallback, useMemo } from 'react';
import { cleanForTTS } from '../utils/japanese';

export function useSpeech(defaultRate = 1.0) {
  const synthRef = useRef(null);
  const selectedVoiceRef = useRef(null);
  const defaultRateRef = useRef(defaultRate);

  useEffect(() => {
    defaultRateRef.current = defaultRate;
  }, [defaultRate]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const synth = window.speechSynthesis;
      synthRef.current = synth;

      const updateVoices = () => {
        const voices = synth.getVoices();
        if (voices.length > 0) {
          // Ưu tiên voice tiếng Nhật chất lượng cao
          const jaVoice = voices.find(
            (v) => v.lang === 'ja-JP' || v.lang === 'ja_JP' || v.lang.startsWith('ja')
          );
          selectedVoiceRef.current = jaVoice || null;
        }
      };

      updateVoices();
      if (synth.onvoiceschanged !== undefined) {
        synth.onvoiceschanged = updateVoices;
      }

      return () => {
        if (synth.onvoiceschanged === updateVoices) {
          synth.onvoiceschanged = null;
        }
      };
    }
  }, []);

  const stop = useCallback(() => {
    if (synthRef.current) {
      synthRef.current.cancel();
    }
  }, []);

  const speak = useCallback((rawText, customRate) => {
    if (!synthRef.current || !rawText) return;

    // Dừng phát âm hiện tại
    synthRef.current.cancel();

    // Làm sạch text (bỏ Hiragana trong ngoặc để tránh lặp âm)
    const cleanedText = cleanForTTS(rawText);
    if (!cleanedText) return;

    const utterance = new SpeechSynthesisUtterance(cleanedText);
    utterance.lang = 'ja-JP';
    utterance.rate = customRate !== undefined ? customRate : defaultRateRef.current;
    utterance.pitch = 1.0;

    if (selectedVoiceRef.current) {
      utterance.voice = selectedVoiceRef.current;
    }

    utterance.onerror = (e) => {
      // Bỏ qua lỗi canceled khi người dùng chuyển nhanh
      if (e.error !== 'canceled') {
        console.warn('SpeechSynthesis error:', e);
      }
    };

    synthRef.current.speak(utterance);
  }, []);

  // Đối tượng ổn định tuyệt đối để tránh re-render toàn cây App mỗi lần phát âm
  return useMemo(() => ({ speak, stop }), [speak, stop]);
}
