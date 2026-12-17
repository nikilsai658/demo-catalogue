import { useCallback, useEffect, useRef, useState } from 'react'
import type { Model } from 'vosk-browser'

const SILENCE_MS = 1200
const LOCAL_MODEL_URL = '/models/vosk-model-small-en-us-0.15.tar.gz'
let localModelPromise: Promise<Model> | null = null

interface Options {
  onInterim?: (text: string) => void
  onFinal: (text: string) => void
}

type VoicePhase = 'idle' | 'loading-model' | 'listening'

export function useVoiceSearch({ onInterim, onFinal }: Options) {
  const [phase, setPhase] = useState<VoicePhase>('idle')
  const [error, setError] = useState<string | null>(null)
  const localStopRef = useRef<(() => void) | null>(null)
  const cb = useRef({ onInterim, onFinal })

  useEffect(() => {
    cb.current = { onInterim, onFinal }
  })

  const stop = useCallback(() => {
    localStopRef.current?.()
  }, [])

  const startLocal = useCallback(async () => {
    setPhase('loading-model')
    setError(null)
    try {
      const { createModel } = await import('vosk-browser')
      localModelPromise ??= createModel(LOCAL_MODEL_URL).catch((loadError) => {
        localModelPromise = null
        throw loadError
      })
      const model = await localModelPromise
      const recognizer = new model.KaldiRecognizer(16000)
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
        video: false,
      })
      const context = new AudioContext({ sampleRate: 16000 })
      const source = context.createMediaStreamSource(stream)
      const processor = context.createScriptProcessor(4096, 1, 1)
      let transcript = ''
      let delivered = false
      let silenceTimer: ReturnType<typeof setTimeout> | undefined

      const deliver = (text: string) => {
        clearTimeout(silenceTimer)
        const finalText = text.trim()
        if (delivered || !finalText) return
        delivered = true
        cb.current.onFinal(finalText)
      }

      recognizer.on('partialresult', (message) => {
        if (message.event !== 'partialresult') return
        const partial = message.result.partial?.trim() ?? ''
        if (!partial) return
        transcript = partial
        cb.current.onInterim?.(partial)
        clearTimeout(silenceTimer)
        silenceTimer = setTimeout(() => localStopRef.current?.(), SILENCE_MS)
      })
      recognizer.on('result', (message) => {
        if (message.event !== 'result') return
        const text = message.result.text?.trim() ?? ''
        if (text) {
          transcript = text
          cb.current.onInterim?.(text)
          deliver(text)
        }
      })

      processor.onaudioprocess = (event) => {
        recognizer.acceptWaveformFloat(event.inputBuffer.getChannelData(0), 16000)
      }
      source.connect(processor)
      processor.connect(context.destination)

      const teardown = () => {
        clearTimeout(silenceTimer)
        processor.onaudioprocess = null
        processor.disconnect()
        source.disconnect()
        void context.close()
        stream.getTracks().forEach((track) => track.stop())
        recognizer.remove()
        localStopRef.current = null
        setPhase('idle')
      }
      localStopRef.current = () => {
        clearTimeout(silenceTimer)
        recognizer.retrieveFinalResult()
        silenceTimer = setTimeout(() => {
          deliver(transcript)
          teardown()
        }, 500)
      }
      setPhase('listening')
    } catch (loadError) {
      setPhase('idle')
      setError(loadError instanceof Error
        ? `Offline voice search could not start: ${loadError.message}`
        : 'Offline voice search could not start.')
    }
  }, [])

  const start = useCallback(async () => {
    setError(null)
    if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
      setError('Microphone voice search requires HTTPS or localhost.')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone access is not supported by this browser.')
      return
    }
    await startLocal()
  }, [startLocal])

  useEffect(() => () => {
    localStopRef.current?.()
  }, [])

  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(null), 8000)
    return () => clearTimeout(timer)
  }, [error])

  return {
    supported: true,
    listening: phase !== 'idle',
    loading: phase === 'loading-model',
    phase,
    error,
    start,
    stop,
  }
}
