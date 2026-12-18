import react from '@vitejs/plugin-react'
import { randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { request as httpsRequest } from 'node:https'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'

const MAX_UPLOAD = 5 * 1024 * 1024 // 5 MB (images are already resized in the browser)
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

/**
 * Dev-only endpoint for the admin product form: POST an image body to
 * /upload-image and it is saved to public/products/, returning its URL.
 */
function imageUpload(): Plugin {
  return {
    name: 'product-image-upload',
    configureServer(server) {
      server.middlewares.use('/upload-image', (req, res) => {
        const reply = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
        }
        if (req.method !== 'POST') return reply(405, { error: 'Use POST' })
        const type = (req.headers['content-type'] ?? '').split(';')[0].trim()
        const ext = EXT[type]
        if (!ext) return reply(415, { error: 'Only JPG, PNG, WebP or GIF images are allowed' })

        const chunks: Buffer[] = []
        let size = 0
        let aborted = false
        req.on('data', (c: Buffer) => {
          size += c.length
          if (size > MAX_UPLOAD && !aborted) {
            aborted = true
            reply(413, { error: 'Image is too large (max 5 MB)' })
            req.destroy()
            return
          }
          chunks.push(c)
        })
        req.on('end', () => {
          if (aborted) return
          if (!size) return reply(400, { error: 'Empty upload' })
          try {
            const dir = fileURLToPath(new URL('./public/products', import.meta.url))
            mkdirSync(dir, { recursive: true })
            const file = `upload-${Date.now()}-${randomBytes(3).toString('hex')}.${ext}`
            writeFileSync(resolve(dir, file), Buffer.concat(chunks))
            reply(201, { url: `/products/${file}` })
          } catch {
            reply(500, { error: 'Could not save the image' })
          }
        })
      })
    },
  }
}

/** Dev-only BHASHINI ASR proxy. The inference key stays on the server. */
function bhashiniAsr(): Plugin {
  const env = loadEnv('development', process.cwd(), '')
  const key = env.BHASHINI_API_KEY
  const serviceId = env.BHASHINI_ASR_SERVICE_ID
  return {
    name: 'bhashini-asr',
    configureServer(server) {
      server.middlewares.use('/bhashini-asr', (req, res) => {
        const reply = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
        }
        if (req.method !== 'POST') return reply(405, { error: 'Use POST' })
        if (!key || !serviceId) return reply(503, { error: 'BHASHINI_API_KEY and BHASHINI_ASR_SERVICE_ID are not configured in .env' })
        const chunks: Buffer[] = []
        req.on('data', (c: Buffer) => chunks.push(c))
        req.on('end', () => {
          let body: { audio?: string; language?: string }
          try {
            body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          } catch {
            return reply(400, { error: 'Invalid request' })
          }
          if (!body.audio) return reply(400, { error: 'Audio is required' })
          const language = body.language || 'en'
          const service = env[`BHASHINI_ASR_SERVICE_ID_${language.toUpperCase()}`] || serviceId
          const payload = JSON.stringify({
            pipelineTasks: [{
              taskType: 'asr',
              config: {
                serviceId: service,
                language: { sourceLanguage: language },
                audioFormat: 'wav',
                samplingRate: 16000,
              },
            }],
            inputData: { audio: [{ audioContent: body.audio }] },
          })
          const upstream = httpsRequest('https://dhruva-api.bhashini.gov.in/services/inference/pipeline', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload),
              Authorization: key,
            },
          }, (up) => {
            const data: Buffer[] = []
            up.on('data', (c: Buffer) => data.push(c))
            up.on('end', () => {
              let parsed: { pipelineResponse?: { output?: { source?: string }[] }[]; message?: string }
              try {
                parsed = JSON.parse(Buffer.concat(data).toString('utf8'))
              } catch {
                return reply(502, { error: 'Invalid response from BHASHINI' })
              }
              const text = parsed?.pipelineResponse?.[0]?.output?.[0]?.source
              if (!text) return reply(502, { error: parsed?.message || 'BHASHINI did not return a transcript' })
              reply(200, { text })
            })
          })
          upstream.on('error', () => reply(502, { error: 'Could not reach BHASHINI' }))
          upstream.end(payload)
        })
      })
    },
  }
}

// The React app calls /api/* and Vite forwards those requests to json-server.
export default defineConfig({
  plugins: [react(), imageUpload(), bhashiniAsr()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3500',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
