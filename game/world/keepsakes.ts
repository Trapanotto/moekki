import {
  CircleGeometry,
  Group,
  PlaneGeometry,
  SurfaceMaterial,
  TorusGeometry,
  type Scene,
} from '../engine/index.ts'
import { homes, clamp, type Grounds, type Point } from '../grounds.ts'
import { Batch, painted, sequence, half, type Palette } from './kit.ts'
import { enamelMug } from './cottage.ts'

const x = 5.92,
  y = homes.cabin.floor,
  z = 2.362
export const drawerTarget: Point = [x - 0.354, y + 0.611, z - 0.306]
export const drawerTargetOpen: Point = [drawerTarget[0], drawerTarget[1], drawerTarget[2] - 0.377]
export const cupboardTarget: Point = [x + 0.312, y + 0.434, z - 0.306]
export const cupboardTargetOpen: Point = [x + 0.692, y + 0.434, z - 0.682]

// A silvered print made from the game's own lake view. The same encoded
// image is present in the standalone edition and needs no second request.
function winterPrint() {
  const photo = document.getElementById('arrival') as HTMLImageElement | null
  const draw = (c: CanvasRenderingContext2D) => {
    c.fillStyle = '#e4d6b8'
    c.fillRect(0, 0, 512, 384)
    if (photo?.naturalWidth) {
      c.save()
      c.filter = 'sepia(0.68) saturate(0.54) contrast(0.86)'
      c.drawImage(photo, 21, 19, 470, 293)
      c.restore()
    }
    const rand = sequence(768)
    for (let i = 0; i < 4300; i++) {
      c.fillStyle = i % 3 ? '#37291225' : '#f7e5c531'
      c.fillRect(rand() * 512, rand() * 384, 1 + rand(), 1.2)
    }
    c.fillStyle = '#3b3025'
    c.font = 'italic 35px Georgia'
    c.fillText('Inari, jouluna 1986', 56, 360)
  }
  const map = painted(512, 384, draw)
  if (photo && !photo.complete)
    photo.addEventListener(
      'load',
      () => {
        draw((map.image as HTMLCanvasElement).getContext('2d')!)
        map.needsUpdate = true
      },
      { once: true },
    )
  map.anisotropy = 8
  return new SurfaceMaterial({ map, roughness: 0.46, emissive: '#271e13' })
}

function tableTop(b: Batch, p: Palette) {
  const print = painted(768, 864, (c) => {
    c.scale(1.5, 1.5)
    c.fillStyle = '#d6c4a3'
    c.fillRect(0, 0, 512, 576)
    c.fillStyle = '#36312e'
    c.font = 'bold 58px Georgia'
    c.textAlign = 'center'
    c.fillText('INARIN SANOMAT', 256, 68, 468)
    c.fillRect(20, 83, 472, 3)
    c.font = 'italic 20px Georgia'
    c.fillText('Perjantai  ·  12. joulukuuta 1986', 256, 113)
    c.fillRect(20, 129, 472, 2)
    c.font = 'bold 41px Georgia'
    c.fillText('Ensimmäiset revontulet', 256, 181, 465)
    const stories = [
      [
        'Järven rannalla',
        'Lumi lakkasi satamasta vähän ennen iltakuutta. Pilvien välistä näkyi ensin vain tähti tai kaksi. Sitten metsä mustui ja vihreä kaari syttyi saaren ylle.',
        'Laiturin päässä odotti kolme lasta villasukat jalassa. Kukaan ei malttanut lähteä sisään, vaikka kahvi ja lämpimät pullat olivat jo pöydässä.',
      ],
      [
        'Kaarna kutsuu',
        'Lauantaina hiihdetään yhdessä vaaran yli Kaarnan tuvalle. Lähtö on aamulla kello kymmenen kyläkoulun pihasta. Omat eväät ja kuppi mukaan.',
        'Tuvan puuvaja on täytetty talvea varten. Lähtiessä voi pilkkoa muutaman halon valmiiksi seuraavalle kulkijalle. Paluumatka kulkee laavun kautta.',
      ],
      [
        'Kylän joulu',
        'Vanhan koulun joulujuhla alkaa sunnuntaina kello neljä. Oppilaat ovat tehneet salin ikkunoihin pieniä paperitähtiä. Ohjelmassa on lauluja ja lasten oma näytelmä.',
        'Juhlan jälkeen kokoonnutaan pihalle katsomaan, kun kuusen kynttilät sytytetään ensimmäisen kerran. Tervetuloa koko perheen voimin!',
      ],
    ]
    c.textAlign = 'left'
    for (const [column, [title, ...paragraphs]] of stories.entries()) {
      const x = 23 + column * 161
      c.font = 'bold 16px Georgia'
      c.fillText(title, x, 209, 145)
      c.font = '11.4px Georgia'
      let y = 229
      for (const paragraph of paragraphs) {
        let line = ''
        for (const word of paragraph.split(' ')) {
          const next = line ? line + ' ' + word : word
          if (c.measureText(next).width < 142) line = next
          else {
            c.fillText(line, x, y)
            y += 14
            line = word
          }
        }
        c.fillText(line, x, y)
        y += 22
      }
    }
    c.fillRect(20, 523, 472, 1)
    c.font = 'italic 15px Georgia'
    c.fillText('Inari   −14 °C     ·     Ivalo   −12 °C     ·     Saariselkä   −16 °C', 29, 547, 452)
    const crease = c.createLinearGradient(0, 270, 0, 307)
    crease.addColorStop(0, '#49261300')
    crease.addColorStop(0.391, '#49261339')
    crease.addColorStop(0.45, '#fff4cc79')
    crease.addColorStop(1, '#fff4cc00')
    c.fillStyle = crease
    c.fillRect(0, 269, 512, 39)
  })
  print.anisotropy = 6
  for (let j = 0; j < 3; j++)
    b.board(
      j % 2 ? p.linen : p.pine,
      0.437,
      0.77 + 0.004 * j,
      0.062,
      0.303,
      0.004,
      0.339,
      0.001,
      0.231 - 0.037 * j,
    )
  b.add(
    new PlaneGeometry(0.302, 0.338),
    new SurfaceMaterial({ map: print }),
    0.437,
    0.781,
    0.062,
    -half,
    0.157,
  )
  // Brass reading glasses folded across the weather column.
  const lens = new SurfaceMaterial({
    color: '#ccd7d9',
    roughness: 0.109,
    metalness: 0.39,
    transparent: true,
    opacity: 0.159,
    depthWrite: false,
  })
  for (const sign of [-1, 1]) {
    b.add(new CircleGeometry(0.033, 28), lens, 0.444 + sign * 0.041, 0.791, 0.123, -half)
    b.add(new TorusGeometry(0.033, 0.0016, 5, 30), p.brass, 0.444 + sign * 0.041, 0.791, 0.123, half)
    b.stick(p.brass, [0.444 + sign * 0.074, 0.791, 0.123], [0.444 - sign * 0.051, 0.784, 0.075], 0.0018)
  }
  b.stick(p.brass, [0.433, 0.791, 0.123], [0.455, 0.791, 0.123], 0.002)
  const pages = [p.moss, p.fabric, p.blue, p.rail, p.linenDark]
  b.board(p.smoked, -0.743, 0.857, -0.019, 0.039, 0.18, 0.225)
  for (const [i, binding] of pages.entries()) {
    const u = -0.696 + 0.061 * i,
      h = 0.252 - 0.035 * Math.cos(i * 17)
    b.board(p.linen, u, 0.77 + h * 0.5, -0.017, 0.05, h - 0.01, 0.178, 0.003)
    for (const sign of [-1, 1]) b.box(binding, u + sign * 0.026, 0.77 + h * 0.5, -0.011, 0.005, h, 0.201)
    b.board(binding, u, 0.77 + h * 0.5, 0.081, 0.057, h, 0.019, 0.006)
    for (const y of [0.806, 0.817, 0.75 + h]) b.box(p.brass, u, y, 0.092, 0.045, 0.003, 0.001)
  }
  b.board(p.dark, -0.391, 0.854, -0.019, 0.036, 0.176, 0.22)
  // A small copper oil can and a tobacco-coloured jar of candles.
  b.turn(
    p.brass,
    -0.22,
    0.766,
    0.029,
    [
      [0, 0],
      [0.047, 0.001],
      [0.056, 0.011],
      [0.056, 0.068],
      [0.042, 0.083],
      [0.032, 0.089],
      [0, 0.089],
    ],
    28,
  )
  b.pole(p.graphite, -0.22, 0.869, 0.029, 0.016, 0.036)
  b.stick(p.brass, [-0.22, 0.888, 0.029], [-0.178, 0.994, 0.029], 0.009, 0.002, 12)
  b.turn(
    p.blue,
    0.023,
    0.768,
    -0.046,
    [
      [0, 0],
      [0.057, 0.004],
      [0.071, 0.024],
      [0.072, 0.118],
      [0.068, 0.139],
      [0.06, 0.135],
      [0.06, 0.056],
      [0, 0.056],
    ],
    32,
  )
  for (let k = 0; k < 6; k++) {
    const px = 0.023 + 0.036 * Math.sin(k * 1.04),
      pz = -0.046 + 0.036 * Math.cos(k * 1.04)
    const h = 0.132 + 0.031 * Math.cos(k * 1.5)
    b.pole(p.linen, px, 0.835 + h * 0.5, pz, 0.014, h, 0, 0, 0.013, 16)
    b.pole(p.smoked, px, 0.839 + h, pz, 0.0014, 0.011)
  }
}

function boots(parent: Group, p: Palette) {
  const b = new Batch()
  const leather = new SurfaceMaterial({
    color: '#643927',
    roughness: 0.59,
    bumpMap: p.smoked.map,
    bumpScale: 0.0017,
  })
  for (const sign of [-1, 1]) {
    b.oval(p.black, 0, 0.027, 0.033, 0.077, 0.026, 0.164, 18)
    b.oval(leather, 0, 0.069, 0.037, 0.077, 0.061, 0.152, 16)
    for (let i = 0; i < 11; i++) b.box(p.graphite, 0, 0.012, -0.079 + 0.023 * i, 0.119, 0.018, 0.014)
    b.turn(
      leather,
      0,
      0,
      -0.037,
      [
        [0.064, 0.05],
        [0.072, 0.116],
        [0.065, 0.151],
        [0.073, 0.163],
        [0.067, 0.173],
        [0.081, 0.274],
        [0.086, 0.288],
        [0.077, 0.306],
        [0.071, 0.301],
        [0.07, 0.249],
        [0, 0.244],
      ],
      24,
    )
    b.pole(p.black, 0, 0.254, -0.037, 0.068, 0.005, 0, 0, 0.068, 28)
    for (const h of [0.272, 0.285, 0.298])
      b.add(new TorusGeometry(0.081, 0.009, 6, 32), p.linen, 0, h, -0.037, half)
    for (let j = 0; j < 6; j++) {
      const py = 0.124 + j * 0.026,
        pz = 0.036 + 0.008 * Math.cos(j * 0.9)
      for (const s of [-1, 1]) {
        b.oval(p.brass, s * 0.029, py, pz, 0.006, 0.006, 0.006, 7)
        b.stick(p.linen, [s * 0.028, py, pz], [-s * 0.029, py + 0.024, pz - 0.003], 0.0026)
      }
    }
    const boot = b.finish(parent)
    boot.position.set(1.54 + sign * 0.109, 0.54, 2.41 - sign * 0.04)
    boot.rotation.y = Math.PI + 0.081 - sign * 0.155
  }
}

export function keepsakes(scene: Scene, p: Palette, grounds: Grounds) {
  const cabinet = new Group()
  scene.add(cabinet)
  cabinet.position.set(x, y, z)
  cabinet.rotation.y = Math.PI
  grounds.add(x, z, 1.698, 0.532)
  const b = new Batch()
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) b.board(p.smoked, side * 0.76, 0.074, end * 0.192, 0.096, 0.148, 0.091, 0.008)
    b.board(p.smoked, side * 0.812, 0.402, 0, 0.044, 0.652, 0.49)
    b.board(p.rail, side * 0.806, 0.416, 0.244, 0.061, 0.628, 0.03)
  }
  b.board(p.rail, 0, 0.111, 0, 1.666, 0.074, 0.502)
  b.board(p.dark, 0, 0.405, -0.23, 1.594, 0.567, 0.03)
  b.board(p.smoked, -0.081, 0.411, 0, 0.044, 0.564, 0.479)
  b.board(p.smoked, -0.445, 0.409, 0, 0.691, 0.025, 0.461)
  b.board(p.dark, 0.362, 0.519, 0, 0.849, 0.026, 0.49)
  b.board(p.smoked, 0, 0.735, 0, 1.697, 0.064, 0.538, 0.012)
  tableTop(b, p)
  boots(scene, p)
  grounds.add(1.54, 2.37, 0.402, 0.345)
  for (const h of [0.23, 0.415]) {
    b.board(p.rail, 0.36, h, 0.245, 0.84, 0.17, 0.048)
    b.board(p.smokedLight, 0.36, h, 0.27, 0.797, 0.133, 0.011)
    for (const u of [0.102, 0.609]) {
      b.pole(p.brass, u, h, 0.285, 0.01, 0.027, half)
      b.oval(p.brass, u, h, 0.302, 0.023, 0.021, 0.015, 12)
    }
  }
  // Seasonal crockery and folded linen sit behind the hinged door.
  for (let i = 0; i < 4; i++)
    b.board(
      i === 2 ? p.fabric : p.linen,
      -0.452,
      0.183 + i * 0.055,
      -0.023,
      0.502,
      0.054,
      0.309,
      0.017,
      (i - 2) * 0.029,
    )
  for (const [i, shell] of [p.blue, p.enamel, p.fabric].entries())
    enamelMug(b, p, -0.684 + i * 0.206, 0.424, 0.035, shell, false)
  b.finish(cabinet)
  const latch = -0.757
  b.board(p.rail, 0.315, 0, 0, 0.653, 0.536, 0.043, 0.008)
  b.board(p.pine, 0.315, 0, 0.022, 0.512, 0.422, 0.012, 0.004)
  for (let i = 0; i < 5; i++)
    b.board(i % 2 ? p.rail : p.dark, 0.112 + i * 0.102, 0, 0.032, 0.097, 0.398, 0.01)
  b.pole(p.brass, 0.564, 0.021, 0.046, 0.012, 0.044, half)
  b.oval(p.brass, 0.564, 0.021, 0.071, 0.022, 0.024, 0.016, 16)
  for (const h of [-0.177, 0.177]) b.pole(p.brass, 0.006, h, 0.018, 0.012, 0.086)
  const door = b.finish(cabinet, false)
  door.position.set(latch, 0.416, 0.249)
  b.board(p.smoked, 0.359, 0.612, 0.251, 0.824, 0.164, 0.038)
  b.board(p.ash, 0.359, 0.612, 0.275, 0.791, 0.131, 0.01)
  b.board(p.ash, 0.359, 0.539, 0.019, 0.802, 0.016, 0.422)
  for (const s of [-1, 1]) {
    b.board(p.pine, 0.359 + s * 0.389, 0.601, 0.026, 0.023, 0.13, 0.414)
    const u = 0.359 + s * 0.251
    b.pole(p.brass, u, 0.612, 0.293, 0.011, 0.025, half)
    b.oval(p.brass, u, 0.611, 0.307, 0.024, 0.023, 0.017)
  }
  b.board(p.pine, 0.359, 0.6, -0.178, 0.784, 0.125, 0.026)
  for (let i = 0; i < 4; i++)
    b.board(p.linen, 0.407, 0.549 + 0.004 * i, 0.013, 0.39, 0.004, 0.23, 0.001, 0.035 * i - 0.08)
  b.add(new PlaneGeometry(0.298, 0.224), winterPrint(), 0.417, 0.574, 0.019, -half, -0.091)
  b.add(new TorusGeometry(0.034, 0.004, 8, 28), p.brass, 0.104, 0.555, 0.131, half)
  b.stick(p.brass, [0.13, 0.556, 0.131], [0.243, 0.556, 0.131], 0.006)
  b.board(p.brass, 0.229, 0.555, 0.145, 0.018, 0.009, 0.024, 0.002)
  const drawer = b.finish(cabinet, false)
  cabinet.traverse((node) => {
    node.layers.set(1)
    node.layers.enable(3)
  })
  let open = -1,
    extended = -1,
    swing = 0,
    speed = 0
  const drawerGrip: Point = [0, 0, 0],
    cupboardGrip: Point = [0, 0, 0]
  const grips = { drawer: drawerGrip, cupboard: cupboardGrip }
  return {
    update(dt: number, drawerOpen: boolean, cupboardOpen: boolean) {
      if (open < 0) {
        open = Number(cupboardOpen)
        extended = Number(drawerOpen)
      }
      // Inertia at the hinges and a softer stop at the end of the rails.
      // Substeps make lever trajectories independent of frame rate.
      for (let t = dt; t > 0; t -= 1 / 120) {
        const h = Math.min(t, 1 / 120)
        swing += ((Number(cupboardOpen) - open) * 239 - 25 * swing) * h
        speed += ((Number(drawerOpen) - extended) * 375 - 29 * speed) * h
        open = clamp(open + swing * h, 0, 1.006)
        extended = clamp(extended + speed * h, 0, 1.005)
      }
      drawer.position.z = 0.377 * extended
      const angle = (door.rotation.y = -1.49 * open)
      drawerGrip[0] = x - 0.61
      drawerGrip[1] = y + 0.611
      drawerGrip[2] = z - 0.307 - drawer.position.z
      cupboardGrip[0] = x - latch - 0.564 * Math.cos(angle) - 0.071 * Math.sin(angle)
      cupboardGrip[1] = y + 0.437
      cupboardGrip[2] = z - 0.249 + 0.564 * Math.sin(angle) - 0.071 * Math.cos(angle)
      return grips
    },
  }
}
