import { Vector3, Vector4 } from '../engine/index.ts'
import { inward, type Plan } from '../interiors.ts'
import { sill } from '../village.ts'

// The one room of the village that is open right now. Every shader that has
// to tell indoors from outdoors reads the same two boxes.
const nowhere = [-9000, -9000, 0.01, 0.01] as const
const guestRoom = { value: new Vector4(...nowhere) },
  guestHall = { value: new Vector4(...nowhere) },
  // Floor, height of the room, height of the hall.
  guestLevel = { value: new Vector3(0, 0.01, 0.01) },
  guestLamp = { value: new Vector3(0, -9000, 0) }
export const lodging = {
  uniforms: { guestRoom, guestHall, guestLevel, guestLamp },
  set(plan?: Plan) {
    const boxes = [guestRoom.value, guestHall.value]
    boxes.forEach((b) => b.set(...nowhere))
    if (!plan) return
    const { house: h, rooms, lights } = plan
    const flip = h.turn % 2 === 1
    const s = Math.sin((h.turn * Math.PI) / 2),
      c = Math.cos((h.turn * Math.PI) / 2)
    const place = (u: number, v: number) => [h.x + s * v + c * u, h.z + c * v - s * u]
    rooms.forEach(({ u0, u1, v0, v1 }, i) => {
      const [x, z] = place((u0 + u1) / 2, (v0 + v1) / 2)
      const a = (u1 - u0) / 2,
        b = (v1 - v0) / 2
      boxes[i].set(x, z, flip ? b : a, flip ? a : b)
    })
    guestLevel.value.set(h.y + sill, rooms[0].top, rooms[1]?.top ?? 0.01)
    const [x, z] = place(lights[0][0], lights[0][2])
    guestLamp.value.set(x, h.y + sill + lights[0][1], z)
  },
}
void inward
