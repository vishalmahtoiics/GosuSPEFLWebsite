import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const googleSheetWebhook = env.GOOGLE_SHEET_WEBHOOK_URL || env.VITE_GOOGLE_SHEET_WEBHOOK_URL

  return {
    plugins: [
      react(),
      {
        name: 'register-api-dev',
        configureServer(server) {
          server.middlewares.use('/api/register', (req, res) => {
            if (req.method === 'POST') {
              let body = ''
              req.on('data', chunk => { body += chunk })
              req.on('end', async () => {
                try {
                  const data = JSON.parse(body)
                  const record = {
                    ...data,
                    timestamp: data.timestamp || new Date().toISOString(),
                    source: data.source || 'Website Waitlist (Dev)',
                  }

                  // 1. Forward to Google Sheets if configured
                  let googleSheetSynced = false
                  if (googleSheetWebhook) {
                    try {
                      const sheetRes = await fetch(googleSheetWebhook, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(record),
                        redirect: 'follow',
                      })
                      if (sheetRes.ok) googleSheetSynced = true
                    } catch (sheetErr) {
                      console.error('[dev] Google Sheet webhook error:', sheetErr)
                    }
                  }

                  // 2. Local fallback in data/registrations.json
                  const dataDir = path.join(process.cwd(), 'data')
                  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })
                  const filePath = path.join(dataDir, 'registrations.json')
                  let list = []
                  if (fs.existsSync(filePath)) {
                    try { list = JSON.parse(fs.readFileSync(filePath, 'utf8')) } catch { list = [] }
                  }
                  list.push({ ...record, googleSheetSynced })
                  fs.writeFileSync(filePath, JSON.stringify(list, null, 2), 'utf8')

                  res.writeHead(200, { 'Content-Type': 'application/json' })
                  res.end(JSON.stringify({
                    success: true,
                    googleSheetSynced,
                    message: googleSheetSynced ? 'Recorded in Google Sheet and local file' : 'Recorded locally'
                  }))
                } catch {
                  res.writeHead(400, { 'Content-Type': 'application/json' })
                  res.end(JSON.stringify({ error: 'Invalid JSON' }))
                }
              })
            } else {
              res.writeHead(405)
              res.end()
            }
          })
        }
      }
    ],
  }
})
