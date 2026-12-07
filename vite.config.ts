import react from '@vitejs/plugin-react'
import { randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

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

// The React app calls /api/* and Vite forwards those requests to json-server.
export default defineConfig({
  plugins: [react(), imageUpload()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
