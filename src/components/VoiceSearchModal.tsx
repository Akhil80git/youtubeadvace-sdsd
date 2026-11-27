import { Loader2, Mic, Music, Search, Square, X } from 'lucide-react';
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

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export function VoiceSearchModal({ onIdentified, onClose }: VoiceSearchModalProps) {
  const [stage, setStage] = useState<CaptureStage>('listening');
  const [statusText, setStatusText] = useState(
    'Play a song from another phone or speak a search...'
  );
  const [subText, setSubText] = useState('Listening to music, humming, or voice');
  const [levels, setLevels] = useState<number[]>(() => Array(14).fill(0.18));
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [matchedInfo, setMatchedInfo] = useState<VoiceIdentifyResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const tickTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const cancelledRef = useRef(false);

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
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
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
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  const fallbackSpeechRecognition = useCallback(
    (reasonNotice?: string) => {
      const win = window as unknown as {
        SpeechRecognition?: SpeechRecognitionCtor;
        webkitSpeechRecognition?: SpeechRecognitionCtor;
      };
      const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!Recognition) {
        setStage('error');
        setErrorMsg(
          reasonNotice || 'Microphone audio capture is unavailable on this browser.'
        );
        return;
      }

      setStage('listening');
      setStatusText('Speak clearly to search...');
      setSubText(reasonNotice || 'Using speech recognition fallback');

      try {
        const recognition = new Recognition();
        recognition.lang = navigator.language || 'en-IN';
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
            setErrorMsg('No speech detected. Try again.');
          }
        };

        recognition.start();
      } catch {
        setStage('error');
        setErrorMsg('Unable to start voice search.');
      }
    },
    [onClose, onIdentified]
  );

  const analyzeRecordedBlob = useCallback(
    async (blob: Blob, mimeType: string) => {
      if (cancelledRef.current) return;
      setStage('analyzing');
      setStatusText('Identifying song or speech...');
      setSubText('Analyzing melody, lyrics, and voice');

      try {
        const audioBase64 = await blobToBase64(blob);
        const result = await safeFetchJson<VoiceIdentifyResponse>('/api/voice-identify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType: mimeType || blob.type || 'audio/webm',
          }),
        });

        if (cancelledRef.current) return;

        if (!result.searchQuery || result.kind === 'unknown') {
          setStage('error');
          setErrorMsg(
            'Could not recognize a clear song or voice. Hold the phone closer and try again.'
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
          result.kind === 'song' ? 'Song recognized · Opening results' : 'Voice understood'
        );

        window.setTimeout(() => {
          if (!cancelledRef.current) {
            onIdentified(result.searchQuery);
            onClose();
          }
        }, 750);
      } catch (err) {
        if (cancelledRef.current) return;
        const msg = err instanceof Error ? err.message : 'Unable to identify audio.';
        if (/GEMINI_API_KEY/i.test(msg)) {
          fallbackSpeechRecognition('Song recognition needs GEMINI_API_KEY; trying speech mode');
          return;
        }
        setStage('error');
        setErrorMsg(msg);
      }
    },
    [fallbackSpeechRecognition, onClose, onIdentified]
  );

  const startCapture = useCallback(async () => {
    cleanupStreams();
    setStage('listening');
    setErrorMsg(null);
    setMatchedInfo(null);
    setSecondsElapsed(0);
    setStatusText('Play a song from another phone or speak...');
    setSubText('Listening for music, singing, or voice');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      fallbackSpeechRecognition();
      return;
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
        return;
      }

      streamRef.current = stream;

      // Live audio level visualizer
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const updateBars = () => {
            if (cancelledRef.current) return;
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
        }
      } catch {
        // Visualizer optional
      }

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        if (tickTimerRef.current) {
          window.clearInterval(tickTimerRef.current);
          tickTimerRef.current = null;
        }
        if (streamRef.current) {
          for (const t of streamRef.current.getTracks()) t.stop();
          streamRef.current = null;
        }
        if (audioCtxRef.current) {
          audioCtxRef.current.close().catch(() => {});
          audioCtxRef.current = null;
        }

        if (cancelledRef.current) return;
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size < 400) {
          setStage('error');
          setErrorMsg('Recording was too short. Tap Try Again.');
          return;
        }
        analyzeRecordedBlob(blob, finalMime);
      };

      recorder.start(250);

      const startedAt = Date.now();
      tickTimerRef.current = window.setInterval(() => {
        setSecondsElapsed(Math.floor((Date.now() - startedAt) / 1000));
      }, 250);

      // Automatically stop and identify after 6 seconds
      autoStopTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 6000);
    } catch (err) {
      if (cancelledRef.current) return;
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setStage('error');
        setErrorMsg('Microphone permission denied. Please allow mic access in your browser.');
      } else {
        fallbackSpeechRecognition();
      }
    }
  }, [analyzeRecordedBlob, cleanupStreams, fallbackSpeechRecognition]);

  useEffect(() => {
    cancelledRef.current = false;
    startCapture();
    return () => {
      cancelledRef.current = true;
      cleanupStreams();
    };
  }, [cleanupStreams, startCapture]);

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
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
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
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E3DD] bg-white p-6 shadow-2xl dark:border-[#27272F] dark:bg-[#141418]"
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

        {/* Center Visualizer / Status */}
        <div className="mt-6 flex flex-col items-center text-center">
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
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </div>

          {/* Live Audio Level Bars */}
          {stage === 'listening' && (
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
              : stage === 'listening'
                ? `${subText} · ${secondsElapsed}s / 6s`
                : subText}
          </p>

          {stage === 'matched' && matchedInfo?.heardText && (
            <p className="mt-2 line-clamp-2 text-xs italic text-[#73716C] dark:text-[#A1A1AA]">
              “{matchedInfo.heardText}”
            </p>
          )}
        </div>

        {/* Bottom Actions */}
        <div className="mt-6 flex items-center gap-2.5">
          {stage === 'listening' && (
            <button
              type="button"
              onClick={handleStopNow}
              disabled={secondsElapsed < 1}
              className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Identify Now</span>
            </button>
          )}

          {stage === 'error' && (
            <button
              type="button"
              onClick={startCapture}
              className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#BE123C]"
            >
              <Mic className="h-4 w-4" />
              <span>Try Again</span>
            </button>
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
