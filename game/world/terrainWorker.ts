import { snowfield } from './snowfield.ts'
const data = snowfield()
self.postMessage(data, {
  transfer: [
    data.position.buffer,
    data.normal.buffer,
    data.color.buffer,
    data.uv.buffer,
    data.indices.buffer,
  ],
})
