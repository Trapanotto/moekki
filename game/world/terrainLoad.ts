import WorkerThread from './terrainWorker.ts?worker&inline'
import { snowfield, type Snowfield } from './snowfield.ts'
export function terrainLoad() {
  return new Promise<Snowfield>((resolve, reject) => {
    const worker = new WorkerThread()
    const timer = setTimeout(() => {
      worker.terminate()
      reject(new Error('Geländeberechnung dauert zu lange'))
    }, 30000)
    worker.onmessage = (e: MessageEvent<Snowfield>) => {
      clearTimeout(timer)
      worker.terminate()
      resolve(e.data)
    }
    worker.onerror = (e) => {
      e.preventDefault()
      clearTimeout(timer)
      worker.terminate()
      reject(new Error(e.message))
    }
  }).catch(() => snowfield())
}
