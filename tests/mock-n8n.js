/** Servidor de prueba que simula el webhook de n8n y guarda el último evento recibido. */
const { createServer } = require('node:http')
const { writeFileSync } = require('node:fs')
const { join } = require('node:path')

const file = join(__dirname, 'mock-n8n-last.json')

createServer((req, res) => {
  let raw = ''
  req.on('data', (chunk) => { raw += chunk })
  req.on('end', () => {
    writeFileSync(file, JSON.stringify({
      headers: req.headers,
      body: (() => { try { return JSON.parse(raw) } catch { return raw } })(),
    }, null, 2))
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end('{"ok":true}')
  })
}).listen(3102, () => console.log('mock-n8n listening on 3102'))
