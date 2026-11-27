import { Loader2, Mic, Music, Search, Square, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceIdentifyResponse } from '../types';
import { safeFetchJson } from '../utils/api';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface VoiceSearchModalProps {
  onIdentified: (searchQuery: string) => void;
  onClose: () => void;
}

type CaptureStage = 'listening' | 'analyzing' | 'matched' | 'error';
type CaptureMode = 'song' | 'speak';

const TARGET_SAMPLE_RATE = 16000;
const MAX_CAPTURE_SAMPLES = 128000; // 8 seconds @ 16kHz
const AUTO_CAPTURE_MS = 5500;

function isLikelyMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    navigator.userAgent
  );
}

function hasSpeechRecognitionSupport(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

function downsampleTo16kInt16(input: Float32Array, inputSampleRate: number): Int16Array {
  if (input.length === 0) return new Int16Array(0);
  if (Math.abs(inputSampleRate - TARGET_SAMPLE_RATE) < 1) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const clamped = Math.max(-1, Math.min(1, input[i]));
      out[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    }
    return out;
  }

  const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    const sample = s0 + (s1 - s0) * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
  }
  return out;
}

function pcmChunksToBase64(chunks: Int16Array[], totalSamples: number): string {
  const sampleCount = Math.min(totalSamples, MAX_CAPTURE_SAMPLES);
  if (sampleCount <= 0) return '';

  const merged = new Int16Array(sampleCount);
  let offset = 0;
  for (const chunk of chunks) {
    if (offset >= sampleCount) break;
    const remaining = sampleCount - offset;
    if (chunk.length <= remaining) {
      merged.set(chunk, offset);
      offset += chunk.length;
    } else {
      merged.set(chunk.subarray(0, remaining), offset);
      offset += remaining;
    }
  }

  const bytes = new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
  let binary = '';
  const sliceSize = 8192;
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const slice = bytes.subarray(i, Math.min(i + sliceSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function VoiceSearchModal({ onIdentified, onClose }: VoiceSearchModalProps) {
  const [captureMode, setCaptureMode] = useState<CaptureMode>('song');
  const [stage, setStage] = useState<CaptureStage>('listening');
  const [statusText, setStatusText] = useState(
    'Play a song from another phone or speak...'
  );
  const [subText, setSubText] = useState('Listening to music melody & voice');
  const [heardPreview, setHeardPreview] = useState('');
  const [levels, setLevels] = useState<number[]>(() => Array(14).fill(0.18));
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [matchedInfo, setMatchedInfo] = useState<VoiceIdentifyResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const pcmChunksRef = useRef<Int16Array[]>([]);
  const totalPcmSamplesRef = useRef(0);
  const speechTranscriptRef = useRef('');
  const submittingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const tickTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const cancelledRef = useRef(false);

  const speechSupported = hasSpeechRecognitionSupport();

  const cleanupStreams = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (autoStopTimerRef.current) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (tickTimerRef.current) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  const startSpeakOnlyMode = useCallback(
    (reasonNotice?: string) => {
      cleanupStreams();
      setCaptureMode('speak');
      setHeardPreview('');
      setErrorMsg(null);
      setMatchedInfo(null);
      setSecondsElapsed(0);

      const win = window as unknown as {
        SpeechRecognition?: SpeechRecognitionCtor;
        webkitSpeechRecognition?: SpeechRecognitionCtor;
      };
      const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!Recognition) {
        setStage('error');
        setErrorMsg(
          reasonNotice || 'Speech recognition is unavailable on this browser.'
        );
        return;
      }

      setStage('listening');
      setStatusText('Speak song, artist, or topic...');
      setSubText(reasonNotice || 'Listening for your voice');

      try {
        const recognition = new Recognition();
        recognition.lang = navigator.languages?.[0] || navigator.language || 'en-IN';
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;
        recognitionRef.current = recognition;

        let latestTranscript = '';
        let submitted = false;

        recognition.onresult = (event) => {
          let txt = '';
          let isFinal = false;
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            if (res?.[0]?.transcript) {
              txt += (txt ? ' ' : '') + res[0].transcript;
            }
            if (res?.isFinal) isFinal = true;
          }
          const clean = txt.replace(/\s+/g, ' ').trim();
          if (clean) {
            latestTranscript = clean;
            setStatusText(`“${clean}”`);
            if (isFinal && !submitted) {
              submitted = true;
              onIdentified(clean);
              onClose();
            }
          }
        };

        recognition.onerror = (ev) => {
          if (cancelledRef.current) return;
          setStage('error');
          if (ev?.error === 'not-allowed') {
            setErrorMsg('Microphone permission blocked. Please allow mic access.');
          } else {
            setErrorMsg('Could not hear speech clearly. Tap Try Again.');
          }
        };

        recognition.onend = () => {
          if (cancelledRef.current) return;
          if (latestTranscript && !submitted) {
            submitted = true;
            onIdentified(latestTranscript);
            onClose();
          } else if (!submitted) {
            setStage('error');
            setErrorMsg('No speech detected. Tap Try Again.');
          }
        };

        recognition.start();
      } catch {
        setStage('error');
        setErrorMsg('Unable to start voice search.');
      }
    },
    [cleanupStreams, onClose, onIdentified]
  );

  const submitCapturedAudio = useCallback(async () => {
    if (cancelledRef.current || submittingRef.current) return;
    submittingRef.current = true;

    const capturedChunks = pcmChunksRef.current;
    const capturedCount = totalPcmSamplesRef.current;
    const transcript = speechTranscriptRef.current.trim();

    cleanupStreams();

    const pcm16kBase64 = pcmChunksToBase64(capturedChunks, capturedCount);
    if (pcm16kBase64.length < 100 && transcript.length < 2) {
      setStage('error');
      setErrorMsg('Recording was too short. Hold closer to the sound and try again.');
      return;
    }

    setStage('analyzing');
    setStatusText('Matching song & voice...');
    setSubText('Fingerprinting melody and checking audio');

    try {
      const result = await safeFetchJson<VoiceIdentifyResponse>('/api/voice-identify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pcm16kBase64,
          speechTranscript: transcript,
        }),
      });

      if (cancelledRef.current) return;

      if (!result.searchQuery || result.kind === 'unknown') {
        setStage('error');
        setErrorMsg(
          'No song match found. Hold the speaker closer for Song mode, or tap Speak Search to say the name.'
        );
        return;
      }

      setMatchedInfo(result);
      setStage('matched');
      setStatusText(
        result.title
          ? result.artist
            ? `${result.title} — ${result.artist}`
            : result.title
          : result.searchQuery
      );
      setSubText(
        result.kind === 'song' ? 'Song recognized · Searching YouTube' : 'Voice recognized'
      );

      window.setTimeout(() => {
        if (!cancelledRef.current) {
          onIdentified(result.searchQuery);
          onClose();
        }
      }, 700);
    } catch (err) {
      if (cancelledRef.current) return;
      const msg = err instanceof Error ? err.message : 'Unable to identify audio.';
      setStage('error');
      setErrorMsg(msg);
    }
  }, [cleanupStreams, onClose, onIdentified]);

  const startSongCapture = useCallback(async () => {
    cleanupStreams();
    setCaptureMode('song');
    submittingRef.current = false;
    pcmChunksRef.current = [];
    totalPcmSamplesRef.current = 0;
    speechTranscriptRef.current = '';
    setHeardPreview('');
    setStage('listening');
    setErrorMsg(null);
    setMatchedInfo(null);
    setSecondsElapsed(0);
    setStatusText('Play a song from another phone or speaker...');
    setSubText(
      isLikelyMobileDevice()
        ? 'Listening cleanly to music melody'
        : 'Listening to music melody & voice'
    );

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      !AudioCtx
    ) {
      startSpeakOnlyMode('Music audio capture unavailable here · Switched to voice');
      return;
    }

    // Create & unlock AudioContext synchronously while user gesture is active (vital for iOS/Android)
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {
      ctx = null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: true,
        },
      });
      if (cancelledRef.current) {
        for (const t of stream.getTracks()) t.stop();
        ctx?.close().catch(() => {});
        return;
      }

      streamRef.current = stream;

      if (!ctx) {
        ctx = new AudioCtx();
        audioCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;

      // Capture 16kHz mono signed 16-bit PCM directly for Shazam acoustic fingerprinting
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      const muteGain = ctx.createGain();
      muteGain.gain.value = 0;

      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(ctx.destination);

      const inputSampleRate = ctx.sampleRate || 44100;
      processor.onaudioprocess = (ev) => {
        if (cancelledRef.current || submittingRef.current) return;
        if (totalPcmSamplesRef.current >= MAX_CAPTURE_SAMPLES) return;
        const inputData = ev.inputBuffer.getChannelData(0);
        const resampled = downsampleTo16kInt16(inputData, inputSampleRate);
        if (resampled.length > 0) {
          pcmChunksRef.current.push(resampled);
          totalPcmSamplesRef.current += resampled.length;
        }
      };

      // Live visualizer
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateBars = () => {
        if (cancelledRef.current || submittingRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        const nextBars: number[] = [];
        for (let i = 0; i < 14; i++) {
          const val = dataArray[i] ?? 0;
          nextBars.push(Math.max(0.14, Math.min(1, val / 180)));
        }
        setLevels(nextBars);
        rafRef.current = requestAnimationFrame(updateBars);
      };
      rafRef.current = requestAnimationFrame(updateBars);

      // IMPORTANT FOR MOBILE: On Android/iOS, running SpeechRecognition concurrently with
      // getUserMedia steals or mutes the hardware microphone stream! Only run parallel
      // SpeechRecognition on desktop browsers; mobile uses dedicated "Speak" mode toggle.
      const mobile = isLikelyMobileDevice();
      if (!mobile && speechSupported) {
        const win = window as unknown as {
          SpeechRecognition?: SpeechRecognitionCtor;
          webkitSpeechRecognition?: SpeechRecognitionCtor;
        };
        const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
        if (Recognition) {
          try {
            const recognition = new Recognition();
            recognition.lang = navigator.languages?.[0] || navigator.language || 'en-IN';
            recognition.interimResults = true;
            recognition.continuous = true;
            recognition.maxAlternatives = 1;
            recognitionRef.current = recognition;

            recognition.onresult = (event) => {
              if (cancelledRef.current || submittingRef.current) return;
              let txt = '';
              for (let i = 0; i < event.results.length; i++) {
                const res = event.results[i];
                if (res?.[0]?.transcript) {
                  txt += (txt ? ' ' : '') + res[0].transcript;
                }
              }
              const clean = txt.replace(/\s+/g, ' ').trim();
              if (clean) {
                speechTranscriptRef.current = clean;
                setHeardPreview(clean);
              }
            };

            recognition.onerror = () => {};
            recognition.onend = () => {};
            recognition.start();
          } catch {
            // Optional desktop helper
          }
        }
      }

      const startedAt = Date.now();
      tickTimerRef.current = window.setInterval(() => {
        setSecondsElapsed(Math.min(6, Math.floor((Date.now() - startedAt) / 1000)));
      }, 200);

      // Automatically stop and fingerprint after 5.5 seconds
      autoStopTimerRef.current = window.setTimeout(() => {
        submitCapturedAudio();
      }, AUTO_CAPTURE_MS);
    } catch (err) {
      if (cancelledRef.current) return;
      ctx?.close().catch(() => {});
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setStage('error');
        setErrorMsg('Microphone permission denied. Please allow mic access in your browser.');
      } else {
        startSpeakOnlyMode();
      }
    }
  }, [cleanupStreams, speechSupported, startSpeakOnlyMode, submitCapturedAudio]);

  useEffect(() => {
    cancelledRef.current = false;
    startSongCapture();
    return () => {
      cancelledRef.current = true;
      cleanupStreams();
    };
  }, [cleanupStreams, startSongCapture]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function handleStopNow() {
    if (autoStopTimerRef.current) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (captureMode === 'song' && (audioCtxRef.current || pcmChunksRef.current.length > 0)) {
      submitCapturedAudio();
    } else if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice and Song Search"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E3DD] bg-white p-5 shadow-2xl sm:p-6 dark:border-[#27272F] dark:bg-[#141418]"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Music className="h-4 w-4 text-[#E11D48]" />
            <h2 className="font-display text-base font-bold text-[#111111] dark:text-[#F4F4F6]">
              Voice &amp; Song Search
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice search"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#5C5A55] hover:bg-[#FAF9F7] hover:text-[#111111] dark:text-[#A1A1AA] dark:hover:bg-[#1E1E24] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher: Works cleanly on both Android/iOS mobile & Laptop */}
        {speechSupported && stage !== 'analyzing' && stage !== 'matched' && (
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[#E5E3DD] bg-[#FAF9F7] p-1 dark:border-[#27272F] dark:bg-[#1E1E24]">
            <button
              type="button"
              onClick={() => {
                if (captureMode !== 'song' || stage === 'error') {
                  startSongCapture();
                }
              }}
              className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                captureMode === 'song'
                  ? 'bg-[#E11D48] text-white shadow-xs'
                  : 'text-[#5C5A55] hover:text-[#111111] dark:text-[#A1A1AA] dark:hover:text-white'
              }`}
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Recognize Song</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (captureMode !== 'speak' || stage === 'error') {
                  startSpeakOnlyMode();
                }
              }}
              className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                captureMode === 'speak'
                  ? 'bg-[#E11D48] text-white shadow-xs'
                  : 'text-[#5C5A55] hover:text-[#111111] dark:text-[#A1A1AA] dark:hover:text-white'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              <span>Speak Search</span>
            </button>
          </div>
        )}

        {/* Center Visualizer / Status */}
        <div className="mt-5 flex flex-col items-center text-center">
          <div
            className={`flex h-20 w-20 items-center justify-center rounded-full transition-colors ${
              stage === 'listening'
                ? 'bg-[#E11D48] text-white shadow-lg shadow-[#E11D48]/25'
                : stage === 'analyzing'
                  ? 'bg-[#FFF1F3] text-[#E11D48] dark:bg-[#E11D48]/20'
                  : stage === 'matched'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-[#F2F0EC] text-[#5C5A55] dark:bg-[#1E1E24] dark:text-[#A1A1AA]'
            }`}
          >
            {stage === 'analyzing' ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : stage === 'matched' ? (
              <Search className="h-8 w-8" />
            ) : captureMode === 'song' ? (
              <Volume2 className="h-8 w-8" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </div>

          {/* Live Audio Level Bars */}
          {stage === 'listening' && captureMode === 'song' && (
            <div
              aria-hidden="true"
              className="mt-5 flex h-9 items-center justify-center gap-1"
            >
              {levels.map((lv, idx) => (
                <span
                  key={idx}
                  style={{ transform: `scaleY(${lv})` }}
                  className="h-8 w-1 origin-center rounded-full bg-[#E11D48] transition-transform duration-75"
                />
              ))}
            </div>
          )}

          <p className="mt-4 font-display text-lg font-bold text-[#111111] [text-wrap:balance] dark:text-[#F4F4F6]">
            {stage === 'error' ? 'Could not identify audio' : statusText}
          </p>

          <p className="mt-1.5 text-xs text-[#5C5A55] dark:text-[#A1A1AA]">
            {stage === 'error'
              ? errorMsg
              : stage === 'listening' && captureMode === 'song'
                ? `${subText} · ${secondsElapsed}s / 6s`
                : subText}
          </p>

          {stage === 'listening' && heardPreview && (
            <p className="mt-2 line-clamp-2 text-xs italic text-[#E11D48] dark:text-[#FB7185]">
              “{heardPreview}”
            </p>
          )}

          {stage === 'matched' && matchedInfo?.heardText && (
            <p className="mt-2 line-clamp-2 text-xs italic text-[#73716C] dark:text-[#A1A1AA]">
              “{matchedInfo.heardText}”
            </p>
          )}
        </div>

        {/* Bottom Actions */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {stage === 'listening' && (
            <button
              type="button"
              onClick={handleStopNow}
              disabled={captureMode === 'song' && secondsElapsed < 1}
              className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>{captureMode === 'song' ? 'Identify Now' : 'Search Now'}</span>
            </button>
          )}

          {stage === 'error' && (
            <>
              <button
                type="button"
                onClick={captureMode === 'song' ? startSongCapture : () => startSpeakOnlyMode()}
                className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#BE123C]"
              >
                {captureMode === 'song' ? <Volume2 className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                <span>Try Again</span>
              </button>
              {speechSupported && captureMode === 'song' && (
                <button
                  type="button"
                  onClick={() => startSpeakOnlyMode()}
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E5E3DD] bg-[#FAF9F7] px-3.5 text-sm font-medium text-[#111111] transition-colors hover:border-[#E11D48] hover:text-[#E11D48] dark:border-[#27272F] dark:bg-[#1E1E24] dark:text-[#F4F4F6]"
                >
                  <Mic className="h-4 w-4 text-[#E11D48]" />
                  <span>Speak</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl border border-[#E5E3DD] bg-white px-4 text-sm font-medium text-[#111111] transition-colors hover:border-[#E11D48] dark:border-[#27272F] dark:bg-[#1E1E24] dark:text-[#F4F4F6]"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
