import { painted, sequence, tau } from '../game/world/kit.ts'

// The cuff, pattern and plain stocking stitch share one continuous knit.
// Rows run around the arm. Both sides of each loop pick up light from above.
export function wool() {
  const rnd = sequence(928)
  const map = painted(1024, 1024, (c) => {
    c.fillStyle = '#232e39'
    c.fillRect(0, 0, 1024, 1024)
    c.lineCap = 'round'
    for (let row = -1; row <= 116; row++) {
      for (let col = -1; col <= 96; col++) {
        const dx = Math.abs((col % 16) - 8)
        const y = Math.abs(row - 22)
        const cross = y < 6 && (y === dx || (y < 4 && dx === 0) || (y === 0 && dx < 4))
        const motif = cross || dx + y === 7 || dx + y === 6 || (y === 4 && (dx === 8 || dx === 0))
        const snow = y === 9 || y === 12 || motif || (y === 16 && dx % 4 === 0)
        const berry = y === 10 || y === 11 || (y < 2 && dx > 6)
        const base = snow ? [228, 211, 183] : berry ? [167, 70, 46] : [65, 84, 96]
        const rib = row < 8 ? (col % 2 === 0 ? 0.85 : 0.6) : 1
        const u = (col * 1024) / 96 + 0.36 * Math.sin(row * 0.53 + col)
        const v = (row * 1024) / 115 + rnd() * 0.7
        const tint = rib * (0.88 + rnd() * 0.21)
        for (const sign of [-1, 1]) {
          const start = u + sign * (4.24 + rnd() * 0.61)
          for (let k = 0; k < 3; k++) {
            const shade = tint * (0.47 + k * 0.35)
            c.lineWidth = 6.5 - k * 2.3
            c.strokeStyle = 'rgb(' + base.map((n) => Math.round(shade * n)).join(',') + ')'
            c.beginPath()
            c.moveTo(start, v - 1 - k * 0.5)
            c.bezierCurveTo(start + sign, v + 2, u + sign * 1.7, v + 4, u + sign, v + 8 - k * 0.5)
            c.stroke()
          }
        }
      }
    }
    const image = c.getImageData(0, 0, 1024, 1024)
    for (let i = 0; i < image.data.length; i += 4) {
      const fuzz = 0.84 + 0.32 * rnd()
      for (let j = i; j < i + 3; j++) image.data[j] *= fuzz
    }
    c.putImageData(image, 0, 0)
  })
  return map.image as HTMLCanvasElement
}

// Two-dimensional cutting patterns for the back, palm and finger gussets.
// Seams and holes are in the relief map too, so they follow every bend.
export function hide(finger: boolean) {
  const rnd = sequence(4543)
  const w = finger ? 384 : 1024,
    h = 512
  const map = painted(w, h, (c) => {
    c.fillStyle = '#c28049'
    c.fillRect(0, 0, w, h)
    function panel(outline: string, fill?: string, thread = '#f3c88d') {
      const path = new Path2D(outline)
      c.save()
      if (fill) {
        c.fillStyle = fill
        c.fill(path)
      }
      c.lineJoin = c.lineCap = 'round'
      c.strokeStyle = '#51271146'
      c.lineWidth = 17
      c.stroke(path)
      c.strokeStyle = '#4b2416'
      c.lineWidth = 8
      c.stroke(path)
      c.translate(3, 3)
      c.lineWidth = 4
      c.strokeStyle = '#f8be7a'
      c.stroke(path)
      c.translate(8, 6)
      c.lineWidth = 6
      c.strokeStyle = '#552712'
      c.setLineDash([11, 10])
      c.stroke(path)
      c.strokeStyle = thread
      c.lineWidth = 3.8
      c.setLineDash([10, 11])
      c.stroke(path)
      c.restore()
    }
    // A soft shadow inside a compressed fold and a worn, raised lip. The
    // irregular taper keeps the creases separate from the stitched seams.
    function crease(x: number, y: number, dx: number, dy: number, depth: number) {
      c.save()
      c.translate(x, y)
      c.rotate(Math.atan2(dy, dx))
      const length = Math.hypot(dx, dy)
      for (const [i, shade] of ['#4929162c', '#57261675', '#ffe0b267'].entries()) {
        const fade = c.createLinearGradient(0, 0, length, 0)
        fade.addColorStop(0, '#62301a00')
        fade.addColorStop(0.53, shade)
        fade.addColorStop(1, '#62301a00')
        c.strokeStyle = fade
        c.lineWidth = [13, 4, 3.1][i]
        if (i === 2) c.translate(0, 3)
        c.beginPath()
        c.moveTo(0, 0)
        c.bezierCurveTo(length * 0.37, depth, length * 0.65, depth * 0.29, length, 0)
        c.stroke()
      }
      c.restore()
    }
    if (finger) {
      panel('M15 -10 Q22 205 19 327 Q22 495 100 501 Q181 485 177 327 L175 -10', '#b9733d')
      panel('M212 -10 L210 340 Q219 471 289 485 Q360 469 366 335 L369 -10', '#a95f31')
      for (const y of [177, 194, 204, 316, 329])
        for (const x of [26, 218]) crease(x + rnd() * 27, y, 96 + 36 * rnd(), rnd() * 24 - 12, 22 * rnd())
    } else {
      // Three narrow darts run toward the knuckles. The palm reinforcement
      // borders the thumb web and wraps over the heel of the hand.
      panel('M5 -22 Q73 283 22 560 M506 -22 Q464 236 518 560')
      for (const sign of [-1, 1]) {
        for (let i = 0; i < 7; i++)
          crease(
            253 + sign * (135 + 57 * rnd()),
            149 + i * 29,
            sign * (-96 - 41 * rnd()),
            73 * rnd() - 36,
            22 * rnd() - 11,
          )
        for (let i = 0; i < 3; i++)
          crease(
            267 + sign * (134 + 38 * rnd()),
            342 + i * 16,
            sign * (-83 - 50 * rnd()),
            46 + rnd() * 24,
            19,
          )
      }
      for (let i = 0; i < 4; i++) crease(74 + i * 102, 414, 91, 16 * rnd() - 8, 20)
      for (const x of [182, 254, 326])
        panel('M' + x + ' 148 q' + (x - 254) * 0.58 + ' 122 ' + (x - 254) * 0.26 + ' 233')
      panel('M559 36 C559 184 657 104 694 263 C735 400 873 345 923 211 L957 34 Z', '#a86235')
      panel('M569 421 Q752 342 820 422 T1001 427')
      panel('M-28 52 Q239 97 512 66 T1052 54 L1052 123 Q771 142 512 123 T-28 122 Z', '#734329')
      panel('M113 76 Q87 109 113 136 L310 128 Q352 90 305 76 Z', '#8e512b')
      const brass = c.createRadialGradient(141, 98, 1, 146, 105, 17)
      brass.addColorStop(0, '#ffddb1')
      brass.addColorStop(0.7, '#b88845')
      brass.addColorStop(1, '#46301c')
      c.fillStyle = brass
      c.beginPath()
      c.arc(146, 105, 17, 0, tau)
      c.fill()
    }
    // Contact shading stays inside the crease between the finger stalls
    // and the palm, even when a light is directly under the glove.
    const shade = c.createLinearGradient(0, 0, 0, h)
    shade.addColorStop(0, finger ? '#421d11a0' : '#311912c7')
    shade.addColorStop(0.14, '#371e1100')
    shade.addColorStop(0.78, '#371e1100')
    shade.addColorStop(1, finger ? '#371e1100' : '#381c0fa1')
    c.fillStyle = shade
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < w * 6; i++) {
      c.fillStyle = rnd() > 0.5 ? '#ffdfbd12' : '#54251315'
      c.beginPath()
      c.ellipse(rnd() * w, rnd() * h, 1 + 6 * rnd(), 0.8 + rnd(), 2.8 * rnd(), 0, tau)
      c.fill()
    }
    const image = c.getImageData(0, 0, w, h)
    for (let i = 0; i < image.data.length; i += 4) {
      const v = 0.88 + 0.22 * rnd()
      for (let j = i; j < i + 3; j++) image.data[j] *= v
    }
    c.putImageData(image, 0, 0)
  })
  return map.image as HTMLCanvasElement
}
