import { AlertCircle, CheckCircle2, Loader2, Mic, MicOff } from 'lucide-react';
import {
  VOICE_ACCENT_OPTIONS,
  type VoiceInsertMode,
  type VoiceRecognitionStatus,
} from '../hooks/useVoiceRecognition';

interface VoiceMicButtonProps {
  status: VoiceRecognitionStatus;
  isSupported: boolean;
  onToggle: () => void;
}

export function VoiceMicButton({
  status,
  isSupported,
  onToggle,
}: VoiceMicButtonProps) {
  const isListening = status === 'listening';
  const isProcessing = status === 'processing' || status === 'requesting';
  const isError = status === 'error';

  return (
    <button
      type="button"
      onClick={onToggle}
      title="Click to enter your research topic using voice."
      aria-label="Click to enter your research topic using voice."
      aria-pressed={isListening}
      className={`relative inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer ${
        isListening
          ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
          : isProcessing
            ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-300'
            : isError || !isSupported
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60'
              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-900 dark:hover:text-blue-300'
      }`}
    >
      {isListening && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-lg border-2 border-red-400/70 animate-ping pointer-events-none"
        />
      )}
      {isProcessing ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : !isSupported ? (
        <MicOff className="w-4 h-4" />
      ) : (
        <Mic className={`w-4 h-4 ${isListening ? 'animate-pulse' : ''}`} />
      )}
    </button>
  );
}

interface VoiceStatusBarProps {
  status: VoiceRecognitionStatus;
  isSupported: boolean;
  errorMessage: string | null;
  accent: string;
  onChangeAccent: (code: string) => void;
  hasExistingText: boolean;
  insertMode: VoiceInsertMode;
  onChangeInsertMode: (mode: VoiceInsertMode) => void;
}

export function VoiceStatusBar({
  status,
  isSupported,
  errorMessage,
  accent,
  onChangeAccent,
  hasExistingText,
  insertMode,
  onChangeInsertMode,
}: VoiceStatusBarProps) {
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2 min-w-0">
          {status === 'listening' && (
            <span className="inline-flex items-center gap-1.5 font-medium text-red-700 dark:text-red-400">
              <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
              Listening... speak your research topic (click mic to stop)
            </span>
          )}
          {(status === 'processing' || status === 'requesting') && (
            <span className="inline-flex items-center gap-1.5 font-medium text-blue-900 dark:text-blue-400">
              <Loader2 className="w-3 h-3 animate-spin" />
              Processing speech to text...
            </span>
          )}
          {status === 'completed' && (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Voice text added — review or edit above before continuing.
            </span>
          )}
          {status === 'idle' && isSupported && (
            <span>Voice input ready — click the microphone icon to dictate.</span>
          )}
          {status === 'idle' && !isSupported && (
            <span className="text-amber-700 dark:text-amber-400">
              Browser speech recognition is unavailable here; type your topic manually.
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasExistingText && isSupported && (
            <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
              <button
                type="button"
                onClick={() => onChangeInsertMode('append')}
                className={`px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                  insertMode === 'append'
                    ? 'bg-blue-900 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                }`}
                title="Append voice transcript after existing text"
              >
                Append
              </button>
              <button
                type="button"
                onClick={() => onChangeInsertMode('replace')}
                className={`px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                  insertMode === 'replace'
                    ? 'bg-blue-900 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                }`}
                title="Replace existing text with voice transcript"
              >
                Replace
              </button>
            </div>
          )}

          {isSupported && (
            <select
              aria-label="Voice recognition English accent"
              disabled={
                status === 'requesting' ||
                status === 'listening' ||
                status === 'processing'
              }
              value={accent}
              onChange={(e) => onChangeAccent(e.target.value)}
              className="px-2 py-0.5 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 disabled:opacity-60"
            >
              {VOICE_ACCENT_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {status === 'error' && errorMessage && (
        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
