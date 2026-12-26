import { useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function VoiceAskButton({
  onTranscript,
  disabled,
}: {
  onTranscript: (text: string) => void;
  disabled?: boolean;
}) {
  const [listening, setListening] = useState(false);

  const SpeechCtor =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>).SpeechRecognition ??
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
      : null;

  if (!SpeechCtor) {
    return null;
  }

  const handleClick = () => {
    if (listening || disabled) return;
    const recognition = new (SpeechCtor as new () => SpeechRecognitionInstance)();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        onTranscript(transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      title={listening ? 'Listening...' : 'Ask using voice'}
      aria-label={listening ? 'Listening for voice question' : 'Ask using voice'}
      className={`inline-flex items-center justify-center rounded-xl border px-3 py-2.5 text-sm font-semibold transition shrink-0 ${
        listening
          ? 'bg-red-500/20 border-red-400 text-red-200 animate-pulse'
          : 'bg-navy-700 border-navy-600 text-slate-200 hover:bg-navy-600 hover:text-white'
      } disabled:opacity-50`}
    >
      {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
    </button>
  );
}
