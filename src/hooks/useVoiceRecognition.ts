import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceRecognitionStatus =
  | 'idle'
  | 'requesting'
  | 'listening'
  | 'processing'
  | 'completed'
  | 'error';

export type VoiceInsertMode = 'append' | 'replace';

export interface VoiceAccentOption {
  code: string;
  label: string;
}

export const VOICE_ACCENT_OPTIONS: VoiceAccentOption[] = [
  { code: 'en-IN', label: 'English (India)' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'en-AU', label: 'English (AU)' },
];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function mergeVoiceTranscript(
  baseText: string,
  spokenText: string,
  mode: VoiceInsertMode,
  maxLength = 500
): string {
  const cleanedSpoken = spokenText.replace(/\s+/g, ' ').trim();
  if (!cleanedSpoken) {
    return mode === 'replace' ? '' : baseText.slice(0, maxLength);
  }

  if (mode === 'replace' || baseText.trim().length === 0) {
    return cleanedSpoken.slice(0, maxLength);
  }

  const needsSpace = !/\s$/.test(baseText);
  const combined = `${baseText}${needsSpace ? ' ' : ''}${cleanedSpoken}`;
  return combined.slice(0, maxLength);
}

export function mapSpeechErrorMessage(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access denied. Allow microphone access in your browser settings or type your research topic manually.';
    case 'audio-capture':
      return 'No microphone device was detected. Connect a microphone or type your research topic manually.';
    case 'no-speech':
      return 'No speech was detected. Try speaking clearly into your microphone or type your topic manually.';
    case 'network':
      return 'Speech recognition service is unavailable. Starting Gemini voice transcription instead.';
    case 'language-not-supported':
      return 'Selected English accent is unavailable on this browser; switch accent or type manually.';
    default:
      return 'Voice recognition encountered an issue. You can continue typing your research topic manually.';
  }
}

function canRecordAudio(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

function mapMicrophoneError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Microphone access denied. Allow microphone access in your browser settings or type your research topic manually.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone device is available. Connect a microphone or type your research topic manually.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'The microphone is unavailable or already in use. Close other recording apps and try again.';
  }
  return 'Unable to access the microphone. Check your browser permissions and try again.';
}

interface UseVoiceRecognitionOptions {
  value: string;
  onChange: (nextValue: string) => void;
  active: boolean;
  maxLength?: number;
}

export function useVoiceRecognition({
  value,
  onChange,
  active,
  maxLength = 500,
}: UseVoiceRecognitionOptions) {
  const isSupported = Boolean(getSpeechRecognitionCtor()) || canRecordAudio();
  const [status, setStatus] = useState<VoiceRecognitionStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [accent, setAccent] = useState<string>(() => {
    if (typeof navigator !== 'undefined') {
      const lang = navigator.language || '';
      const matched = VOICE_ACCENT_OPTIONS.find(
        (opt) => opt.code.toLowerCase() === lang.toLowerCase()
      );
      if (matched) return matched.code;
    }
    return 'en-IN';
  });
  const [insertMode, setInsertMode] = useState<VoiceInsertMode>('append');
  const [hasCapturedTranscript, setHasCapturedTranscript] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const baseTextRef = useRef<string>('');
  const finalTranscriptRef = useRef<string>('');
  const latestSpokenRef = useRef<string>('');
  const manualStopRef = useRef<boolean>(false);
  const hasErrorRef = useRef<boolean>(false);
  const fallbackRequestedRef = useRef<boolean>(false);
  const discardRecordingRef = useRef<boolean>(false);
  const sessionActiveRef = useRef<boolean>(false);
  const sessionIdRef = useRef<number>(0);
  const valueRef = useRef<string>(value);
  const onChangeRef = useRef(onChange);
  const insertModeRef = useRef<VoiceInsertMode>(insertMode);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    insertModeRef.current = insertMode;
  }, [insertMode]);

  const releaseMediaStream = useCallback(() => {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  }, []);

  const transcribeRecording = useCallback(async (blob: Blob, language: string) => {
    if (discardRecordingRef.current) return;
    sessionActiveRef.current = false;
    releaseMediaStream();

    if (!blob.size) {
      setStatus('error');
      setErrorMessage('No audio was recorded. Try speaking again or enter your topic manually.');
      return;
    }

    setStatus('processing');
    setErrorMessage(null);
    try {
      const formData = new FormData();
      formData.append('audio', blob, 'voice-input.webm');
      formData.append('language', language);
      const response = await fetch('/api/voice/transcribe', {
        method: 'POST',
        body: formData,
      });
      const result = (await response.json()) as { transcript?: string; error?: string };
      if (!response.ok) {
        throw new Error(result.error || 'The voice transcription request failed.');
      }
      const transcript = result.transcript?.trim() || '';
      if (!transcript) {
        setStatus('error');
        setErrorMessage('No speech was detected. Try again or type your research topic manually.');
        return;
      }

      onChangeRef.current(
        mergeVoiceTranscript(baseTextRef.current, transcript, insertModeRef.current, maxLength)
      );
      setHasCapturedTranscript(true);
      setStatus('completed');
    } catch (error) {
      setStatus('error');
      setErrorMessage(
        error instanceof Error
          ? `Voice transcription failed: ${error.message}`
          : 'Voice transcription failed. Check your connection and try again.'
      );
    }
  }, [maxLength, releaseMediaStream]);

  const startMediaRecorderFallback = useCallback(async (sessionId: number) => {
    if (!window.isSecureContext) {
      sessionActiveRef.current = false;
      setStatus('error');
      setErrorMessage('Microphone access requires a secure context. Use localhost or HTTPS.');
      return;
    }
    if (!canRecordAudio()) {
      sessionActiveRef.current = false;
      setStatus('error');
      setErrorMessage(
        'Voice input is not supported in this browser. Try a current version of Chrome or Edge, or type your topic manually.'
      );
      return;
    }

    setStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!sessionActiveRef.current || sessionId !== sessionIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      mediaStreamRef.current = stream;
      const mimeType = [
        'audio/webm;codecs=opus',
        'audio/ogg;codecs=opus',
        'audio/mp4',
        'audio/webm',
      ].find((candidate) => MediaRecorder.isTypeSupported(candidate));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;
      mediaChunksRef.current = [];
      discardRecordingRef.current = false;
      setErrorMessage(null);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) mediaChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        discardRecordingRef.current = true;
        sessionActiveRef.current = false;
        mediaRecorderRef.current = null;
        releaseMediaStream();
        setStatus('error');
        setErrorMessage('The microphone recording failed. Check your microphone and try again.');
      };
      recorder.onstop = () => {
        mediaRecorderRef.current = null;
        releaseMediaStream();
        if (discardRecordingRef.current) return;
        const blob = new Blob(mediaChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        mediaChunksRef.current = [];
        void transcribeRecording(blob, accent);
      };

      recorder.start();
      setStatus('listening');
    } catch (error) {
      sessionActiveRef.current = false;
      releaseMediaStream();
      setStatus('error');
      setErrorMessage(mapMicrophoneError(error));
    }
  }, [accent, releaseMediaStream, transcribeRecording]);

  const stop = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder?.state === 'recording') {
      setStatus('processing');
      try {
        recorder.stop();
      } catch {
        sessionActiveRef.current = false;
        releaseMediaStream();
        setStatus('error');
        setErrorMessage('Unable to stop the microphone recording. Please try again.');
      }
      return;
    }
    if (recorder?.state === 'inactive') return;

    const rec = recognitionRef.current;
    if (!rec) {
      if (sessionActiveRef.current) {
        sessionActiveRef.current = false;
        sessionIdRef.current += 1;
        setStatus('idle');
      }
      return;
    }
    manualStopRef.current = true;
    setStatus((prev) => (prev === 'listening' ? 'processing' : prev));
    try {
      rec.stop();
    } catch {
      recognitionRef.current = null;
      sessionActiveRef.current = false;
      setStatus('idle');
    }
  }, [releaseMediaStream]);

  const abortAndReset = useCallback(() => {
    sessionActiveRef.current = false;
    sessionIdRef.current += 1;
    fallbackRequestedRef.current = false;
    discardRecordingRef.current = true;
    const rec = recognitionRef.current;
    if (rec) {
      manualStopRef.current = true;
      try {
        rec.abort();
      } catch {
        // Ignore abort error if already stopped
      }
      recognitionRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder?.state === 'recording') {
      try {
        recorder.stop();
      } catch {
        mediaRecorderRef.current = null;
      }
    }
    mediaRecorderRef.current = null;
    mediaChunksRef.current = [];
    releaseMediaStream();
    setStatus((prev) =>
      prev === 'requesting' || prev === 'listening' || prev === 'processing'
        ? 'idle'
        : prev
    );
  }, [releaseMediaStream]);

  // Automatically stop microphone when user leaves the input view/step or unmounts
  useEffect(() => {
    if (!active) {
      abortAndReset();
    }
  }, [active, abortAndReset]);

  useEffect(() => {
    return () => {
      abortAndReset();
    };
  }, [abortAndReset]);

  const changeInsertMode = useCallback(
    (nextMode: VoiceInsertMode) => {
      setInsertMode(nextMode);
      insertModeRef.current = nextMode;
      if (
        (status === 'listening' || status === 'processing') &&
        latestSpokenRef.current
      ) {
        onChangeRef.current(
          mergeVoiceTranscript(
            baseTextRef.current,
            latestSpokenRef.current,
            nextMode,
            maxLength
          )
        );
      }
    },
    [maxLength, status]
  );

  const start = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (sessionActiveRef.current) {
      stop();
      return;
    }

    if (!window.isSecureContext) {
      setStatus('error');
      setErrorMessage('Microphone access requires a secure context. Use localhost or HTTPS.');
      return;
    }

    setErrorMessage(null);
    setHasCapturedTranscript(false);
    manualStopRef.current = false;
    hasErrorRef.current = false;
    baseTextRef.current = valueRef.current;
    finalTranscriptRef.current = '';
    latestSpokenRef.current = '';
    fallbackRequestedRef.current = false;
    discardRecordingRef.current = false;
    sessionActiveRef.current = true;
    const sessionId = ++sessionIdRef.current;

    if (!Ctor) {
      void startMediaRecorderFallback(sessionId);
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = accent;

      recognition.onstart = () => {
        setStatus('listening');
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let rebuiltFinal = '';

        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript || '';
          if (result.isFinal) {
            rebuiltFinal += `${rebuiltFinal ? ' ' : ''}${text.trim()}`;
          } else {
            interim += `${interim ? ' ' : ''}${text.trim()}`;
          }
        }

        finalTranscriptRef.current = rebuiltFinal;
        const combinedSpoken = [rebuiltFinal, interim].filter(Boolean).join(' ').trim();
        latestSpokenRef.current = combinedSpoken;

        if (combinedSpoken) {
          setHasCapturedTranscript(true);
          const merged = mergeVoiceTranscript(
            baseTextRef.current,
            combinedSpoken,
            insertModeRef.current,
            maxLength
          );
          onChangeRef.current(merged);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'aborted' && manualStopRef.current) {
          return;
        }
        if (event.error === 'network' && canRecordAudio()) {
          fallbackRequestedRef.current = true;
          setStatus('processing');
          setErrorMessage(null);
          const currentRecognition = recognitionRef.current;
          recognitionRef.current = null;
          try {
            currentRecognition?.abort();
          } catch {
            // The browser may already have stopped recognition after this error.
          }
          void startMediaRecorderFallback(sessionId);
          return;
        }
        hasErrorRef.current = true;
        sessionActiveRef.current = false;
        setStatus('error');
        setErrorMessage(mapSpeechErrorMessage(event.error));
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (fallbackRequestedRef.current) return;
        sessionActiveRef.current = false;
        if (hasErrorRef.current) {
          return;
        }
        if (latestSpokenRef.current.trim().length > 0) {
          setStatus('processing');
          const finalized = mergeVoiceTranscript(
            baseTextRef.current,
            latestSpokenRef.current,
            insertModeRef.current,
            maxLength
          );
          onChangeRef.current(finalized);
          setStatus('completed');
        } else {
          setStatus('idle');
        }
      };

      recognitionRef.current = recognition;
      setStatus('listening');
      recognition.start();
    } catch (err) {
      recognitionRef.current = null;
      sessionActiveRef.current = false;
      setStatus('error');
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(
        msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')
          ? mapSpeechErrorMessage('not-allowed')
          : 'Unable to start voice recognition. You can type your research topic manually.'
      );
    }
  }, [accent, maxLength, startMediaRecorderFallback, stop]);

  const toggle = useCallback(() => {
    if (status === 'listening') {
      stop();
    } else if (status !== 'processing') {
      start();
    }
  }, [start, status, stop]);

  return {
    isSupported,
    status,
    errorMessage,
    accent,
    setAccent,
    insertMode,
    setInsertMode: changeInsertMode,
    hasCapturedTranscript,
    start,
    stop,
    toggle,
  };
}
