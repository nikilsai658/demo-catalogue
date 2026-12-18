interface SpeechOptions {
  lang: string
  onInterim: (text: string) => void
  onFinal: (text: string) => void
  onError: (message: string) => void
  onStatus: (status: string) => void
}

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

export interface SpeechController {
  mode: 'bhashini' | 'browser' | 'vosk' | 'none'

  start: () => Promise<void>
  stop: () => void
  cancel: () => void
}

function getRecognition(lang: string): SpeechRecognitionLike | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
  const Constructor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Constructor) return null
  const recognition = new Constructor()
  recognition.lang = lang
  recognition.continuous = true
  recognition.interimResults = true
  recognition.maxAlternatives = 1
  return recognition
}

async function bufferToBase64(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(binary)
}

async function encodeWav(context: AudioContext, input: AudioBuffer): Promise<ArrayBuffer> {
  const rate = 16000
  const length = Math.max(1, Math.ceil(input.duration * rate))
  const offline = new OfflineAudioContext(1, length, rate)
  const source = offline.createBufferSource()
  source.buffer = input
  source.connect(offline.destination)
  source.start()
  const rendered = await offline.startRendering()
  const samples = rendered.getChannelData(0)
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)
  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }
  writeString(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  void context
  return buffer
}

export function createSpeechController(options: SpeechOptions): SpeechController {
  let recognition: SpeechRecognitionLike | null = null
  let mediaStream: MediaStream | null = null
  let audioContext: AudioContext | null = null
  let chunks: Blob[] = []
  let stopped = false
  let language = options.lang
  let recorderRef: MediaRecorder | null = null
  let voskStop: (() => void) | null = null

  const cleanup = () => {
    recognition = null
    mediaStream?.getTracks().forEach((t) => t.stop())
    mediaStream = null
    void audioContext?.close()
    audioContext = null
    chunks = []
  }

  const startVosk = async () => {
    options.onStatus('Loading offline English model…')
    const { createModel } = await import('vosk-browser')
    const model = await createModel('/models/vosk-model-small-en-us-0.15.tar.gz')
    const recognizer = new model.KaldiRecognizer(16000)
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 }, video: false })
    const context = new AudioContext({ sampleRate: 16000 })
    const source = context.createMediaStreamSource(stream)
    const processor = context.createScriptProcessor(4096, 1, 1)
    let delivered = false
    const teardown = () => {
      processor.onaudioprocess = null
      processor.disconnect()
      source.disconnect()
      void context.close()
      stream.getTracks().forEach((t) => t.stop())
      recognizer.remove()
      voskStop = null
    }
    recognizer.on('result', (message: unknown) => {
      const event = message as { event?: string; result?: { text?: string } }
      if (event.event !== 'result') return
      const text = event.result?.text?.trim()
      if (text && !delivered) {
        delivered = true
        options.onFinal(text)
        voskStop?.()
      }
    })
    recognizer.on('partialresult', (message: unknown) => {
      const event = message as { event?: string; result?: { partial?: string } }
      if (event.event === 'partialresult') options.onInterim(event.result?.partial ?? '')
    })
    processor.onaudioprocess = (event) => recognizer.acceptWaveformFloat(event.inputBuffer.getChannelData(0), 16000)
    source.connect(processor)
    processor.connect(context.destination)
    voskStop = teardown
    options.onStatus('Listening (offline English)…')
  }

  const hasBhashini = async (): Promise<boolean> => {
    try {
      const probe = await fetch('/bhashini-asr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      return probe.status !== 404 && probe.status !== 405
    } catch {
      return false
    }
  }

  const startBhashini = async () => {
    options.onStatus('Connecting to BHASHINI…')
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      video: false,
    })
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : ''
    const recorder = new MediaRecorder(mediaStream, mime ? { mimeType: mime } : undefined)
    chunks = []
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    stopped = false
    recorder.onstop = async () => {
      try {
        options.onStatus('Transcribing with BHASHINI…')
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        audioContext = new AudioContext()
        const decoded = await audioContext.decodeAudioData(await blob.arrayBuffer())
        const wav = await encodeWav(audioContext, decoded)
        const audio = await bufferToBase64(wav)
        const response = await fetch('/bhashini-asr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audio, language }),
        })
        const data = await response.json().catch(() => ({})) as { text?: string; error?: string }
        if (!response.ok || !data.text) throw new Error(data.error ?? 'BHASHINI transcription failed')
        options.onFinal(data.text)
      } catch (error) {
        options.onError(error instanceof Error ? error.message : 'BHASHINI transcription failed')
      } finally {
        cleanup()
      }
    }
    recorderRef = recorder
    recorder.start()
  }

  return {
    mode: 'browser',
    async start() {
      if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
        options.onError('Voice input requires HTTPS or localhost.')
        return
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        options.onError('Microphone access is not supported by this browser.')
        return
      }
      language = options.lang
      stopped = false
      if (await hasBhashini()) {
        this.mode = 'bhashini'
        await startBhashini()
        return
      }
      recognition = getRecognition(language)
      if (!recognition) {
        try {
          this.mode = 'vosk'
          await startVosk()
        } catch {
          this.mode = 'none'
          options.onError('Voice recognition is not available in this browser. Type a command instead.')
        }
        return
      }
      this.mode = 'browser'
      recognition.onresult = (event) => {
        let final = ''
        let interim = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          if (result.isFinal) final += result[0].transcript
          else interim += result[0].transcript
        }
        if (interim) options.onInterim(interim)
        if (final && !stopped) {
          stopped = true
          options.onFinal(final)
          recognition?.stop()
        }
      }
      recognition.onerror = (event) => {
        if (event.error === 'no-speech') return
        if (event.error !== 'aborted') options.onError(`Recognition error: ${event.error}`)
        cleanup()
      }
      recognition.onend = () => {
        if (!stopped) cleanup()
      }
      options.onStatus('Listening…')
      try {
        recognition.start()
      } catch {
        options.onError('Could not start microphone. Please check browser permissions.')
        cleanup()
      }
    },
    stop() {
      stopped = true
      recognition?.stop()
      if (recorderRef && recorderRef.state !== 'inactive') recorderRef.stop()
      voskStop?.()
    },
    cancel() {
      stopped = true
      recognition?.abort()
      voskStop?.()
      cleanup()
    },
  }
}
