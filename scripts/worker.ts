/** Worker local: procesa la cola Job periódicamente usando el mismo handler de /api/jobs/process. */
import { processJobs } from '../lib/jobs/process'

const interval = Number(process.env.WORKER_INTERVAL_MS || 5000)

async function tick() {
  try {
    await processJobs(20)
  } catch (error) {
    console.error('[worker]', error)
  }
}

console.log(`Worker Conversa CRM iniciado (cada ${interval} ms). Ctrl+C para detener.`)
void tick()
setInterval(tick, interval)
