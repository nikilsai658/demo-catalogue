import { useCallback, useEffect, useRef, useState } from 'react'

/* Minimal typings for the Web Speech API (not in TypeScript's DOM lib). */
interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: { transcript: string }
}
interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}
interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike

function getRecognitionCtor(): SpeechRecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone access was blocked. Allow it in your browser settings.',
  'service-not-allowed': 'Microphone access was blocked. Allow it in your browser settings.',
  'no-speech': "Didn't catch that. Try again.",
  'audio-capture': 'No microphone was found.',
  network: 'Voice search needs an internet connection.',
}

/** How long a pause in speech counts as "finished speaking". */
const SILENCE_MS = 1200

interface Options {
  /** Called with the text heard so far while the user is speaking. */
  onInterim?: (text: string) => void
  /** Called once with the final transcript when the user stops speaking. */
  onFinal: (text: string) => void
}

/** Speech-to-text for search boxes, using the browser's built-in recognizer. */
export function useVoiceSearch({ onInterim, onFinal }: Options) {
  const supported = !!getRecognitionCtor()
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const recRef = useRef<SpeechRecognitionLike | null>(null)

  // Keep the latest callbacks without restarting recognition
  const cb = useRef({ onInterim, onFinal })
  useEffect(() => {
    cb.current = { onInterim, onFinal }
  })

  const stop = useCallback(() => recRef.current?.stop(), [])

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor()
    if (!Ctor || recRef.current) return
    const rec = new Ctor()
    rec.lang = document.documentElement.lang || navigator.language || 'en-IN'
    rec.interimResults = true
    rec.continuous = false
    rec.maxAlternatives = 1

    let transcript = ''
    let delivered = false
    let silenceTimer: ReturnType<typeof setTimeout> | undefined

    // Run the search exactly once, with whatever was heard
    const deliver = () => {
      clearTimeout(silenceTimer)
      const text = transcript.trim()
      if (delivered || !text) return
      delivered = true
      cb.current.onFinal(text)
    }

    rec.onresult = (e) => {
      // Rebuild the whole phrase from every result so nothing is lost
      let text = ''
      let isFinal = false
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript
        if (e.results[i].isFinal) isFinal = true
      }
      transcript = text
      cb.current.onInterim?.(text)

      if (isFinal) {
        deliver()
        rec.stop()
        return
      }
      // Some browsers never mark a result final: treat a short pause as "done speaking"
      clearTimeout(silenceTimer)
      silenceTimer = setTimeout(() => rec.stop(), SILENCE_MS)
    }
    rec.onerror = (e) => {
      if (e.error === 'aborted') delivered = true // cancelled: don't search
      else if (!transcript.trim()) setError(ERROR_MESSAGES[e.error] ?? 'Voice search failed. Try again.')
    }
    rec.onend = () => {
      // Listening ended (pause, stop button, or browser timeout): search with what we heard
      deliver()
      recRef.current = null
      setListening(false)
    }

    setError(null)
    recRef.current = rec
    try {
      rec.start()
      setListening(true)
    } catch {
      recRef.current = null
      setError('Voice search could not start. Try again.')
    }
  }, [])

  // Stop listening if the component unmounts mid-recording
  useEffect(() => () => recRef.current?.abort(), [])

  // Auto-hide error messages after a few seconds
  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(null), 4000)
    return () => clearTimeout(t)
  }, [error])

  return { supported, listening, error, start, stop }
}
