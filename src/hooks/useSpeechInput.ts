import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeechInput(options: {
  onFinalTranscript: (transcript: string) => void;
  onFallback: (message: string) => void;
}) {
  const { onFinalTranscript, onFallback } = options;
  const [isRecording, setIsRecording] = useState(false);
  const [interimText, setInterimText] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalCallbackRef = useRef(onFinalTranscript);
  const fallbackCallbackRef = useRef(onFallback);

  finalCallbackRef.current = onFinalTranscript;
  fallbackCallbackRef.current = onFallback;

  const isSupported = getSpeechRecognitionCtor() !== null;

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
      recognitionRef.current = null;
    }
    setIsRecording(false);
    setInterimText('');
  }, []);

  const startRecording = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      fallbackCallbackRef.current(
        'この画面のマイクが使えないため、キーボードのマイクか文字入力で書いてください。',
      );
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = 'ja-JP';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalSegment = '';
        let interimSegment = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalSegment += text;
          } else {
            interimSegment += text;
          }
        }

        if (finalSegment.trim()) {
          finalCallbackRef.current(finalSegment.trim());
        }
        setInterimText(interimSegment.trim());
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        recognitionRef.current = null;
        setIsRecording(false);
        setInterimText('');

        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          fallbackCallbackRef.current(
            'マイクを使うには「許可」を選んでください。キーボードのマイクや手入力も使えます。',
          );
        } else if (event.error === 'network') {
          fallbackCallbackRef.current(
            '電波が弱いため音声入力を止めました。キーボード入力のまま保存できます。',
          );
        } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
          fallbackCallbackRef.current(
            '音声入力を止めました。続けてキーボードのマイクや文字入力が使えます。',
          );
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsRecording(false);
        setInterimText('');
      };

      recognitionRef.current = recognition;
      setIsRecording(true);
      setInterimText('');
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsRecording(false);
      setInterimText('');
      fallbackCallbackRef.current(
        'マイクを開始できませんでした。キーボードのマイクや文字入力でお試しください。',
      );
    }
  }, []);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  return {
    isSupported,
    isRecording,
    interimText,
    toggleRecording,
    stopRecording,
  };
}
