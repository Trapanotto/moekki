// The bright stars over Inari, in the places they really have. The sky turns
// once a day around the pole star, which stands high in the north.
export type Star = readonly [ra: number, dec: number, magnitude: number, warmth: number]
export type Figure = {
  id: string
  name: string
  // What the sky looks like to somebody who grew up here.
  line: string
  stars: Star[]
  // Pairs of stars that are joined by a thread.
  joins: string
}
const latitude = (69 * Math.PI) / 180
// Right ascension in hours, declination in degrees, visual magnitude, and
// colour from blue (0) to orange (1).
export const figures: Figure[] = [
  {
    id: 'otava',
    name: 'Otava · Großer Wagen',
    line: 'Otava heißt auch Lachsnetz.',
    stars: [
      [11.062, 61.75, 1.8, 0.8], [11.031, 56.38, 2.4, 0.2], [11.897, 53.69, 2.4, 0.2], [12.257, 57.03, 3.3, 0.25],
      [12.9, 55.96, 1.8, 0.2], [13.399, 54.93, 2.2, 0.2], [13.792, 49.31, 1.9, 0.05],
    ],
    joins: '01 12 23 30 34 45 56',
  },
  {
    id: 'pole',
    name: 'Pohjantähti · Kleiner Wagen',
    line: 'Der Nagel, an dem der Himmel hängt.',
    stars: [
      [2.53, 89.26, 2, 0.45], [17.537, 86.59, 4.3, 0.2], [16.766, 82.04, 4.2, 0.7], [15.734, 77.79, 4.3, 0.2],
      [16.292, 75.76, 4.9, 0.4], [15.345, 71.83, 3, 0.2], [14.845, 74.16, 2.1, 0.9],
    ],
    joins: '01 12 23 34 45 56 63',
  },
  {
    id: 'cassiopeia',
    name: 'Kassiopeia',
    line: 'Fünf Sterne in einem weiten W.',
    stars: [
      [0.153, 59.15, 2.3, 0.35], [0.675, 56.54, 2.2, 0.8], [0.945, 60.72, 2.2, 0], [1.43, 60.24, 2.7, 0.25], [1.907, 63.67, 3.4, 0.1],
    ],
    joins: '01 12 23 34',
  },
  {
    id: 'orion',
    name: 'Orion · Väinämöisen viikate',
    line: 'Der Gürtel ist die Sense des alten Väinämöinen.',
    stars: [
      [5.919, 7.41, 0.5, 1], [5.419, 6.35, 1.6, 0], [5.533, -0.3, 2.2, 0], [5.604, -1.2, 1.7, 0],
      [5.679, -1.94, 1.8, 0], [5.796, -9.67, 2.1, 0], [5.242, -8.2, 0.1, 0.05], [5.586, 9.93, 3.4, 0],
    ],
    joins: '02 12 23 34 45 26 07 71 04',
  },
  {
    id: 'taurus',
    name: 'Härkä · Stier mit den Plejaden',
    line: 'Seulaset, das kleine Sieb, sitzt auf seinem Rücken.',
    stars: [
      [4.599, 16.51, 0.85, 1], [5.438, 28.61, 1.65, 0.05], [5.627, 21.14, 3, 0.1], [4.33, 15.63, 3.6, 0.7],
      [4.382, 17.54, 3.7, 0.7], [4.477, 19.18, 3.5, 0.7], [3.791, 24.11, 2.9, 0], [3.819, 24.05, 3.6, 0],
      [3.748, 24.11, 3.7, 0], [3.764, 24.37, 3.9, 0], [3.772, 23.95, 4.2, 0], [3.753, 24.47, 4.3, 0],
    ],
    joins: '02 03 34 45 51 46',
  },
  {
    id: 'auriga',
    name: 'Ajomies · Fuhrmann',
    line: 'Capella geht hier das ganze Jahr nicht unter.',
    stars: [
      [5.278, 46, 0.1, 0.65], [5.992, 44.95, 1.9, 0.2], [5.995, 37.21, 2.6, 0.15], [5.438, 28.61, 9, 0], [4.95, 33.17, 2.7, 0.95], [5.033, 43.82, 3, 0.4],
    ],
    joins: '01 12 23 34 45 50',
  },
  {
    id: 'gemini',
    name: 'Kaksoset · Zwillinge',
    line: 'Kastor und Pollux. Einer funkelt wärmer.',
    stars: [
      [7.577, 31.89, 1.6, 0.15], [7.755, 28.03, 1.1, 0.8], [6.732, 25.13, 3, 0.9], [6.383, 22.51, 2.9, 1],
      [6.248, 22.51, 3.3, 1], [7.335, 21.98, 3.5, 0.35], [7.068, 20.57, 3.8, 0.6], [6.629, 16.4, 1.9, 0.15],
    ],
    joins: '01 02 23 34 15 56 67',
  },
  {
    id: 'cygnus',
    name: 'Joutsen · Schwan',
    line: 'Er fliegt die Milchstraße hinab nach Süden.',
    stars: [
      [20.69, 45.28, 1.25, 0.2], [20.371, 40.26, 2.2, 0.55], [20.77, 33.97, 2.5, 0.8], [19.75, 45.13, 2.9, 0.1], [19.512, 27.96, 3.1, 0.8], [19.938, 35.08, 3.9, 0.8],
    ],
    joins: '01 12 13 15 54',
  },
]
// Bright neighbours that carry no name in the game.
export const others: Star[] = [
  [18.616, 38.78, 0, 0.1], [18.835, 33.36, 3.5, 0.1], [18.982, 32.69, 3.2, 0], [3.405, 49.86, 1.8, 0.5], [3.136, 40.96, 2.1, 0.1],
  [3.08, 53.51, 2.9, 0.6], [3.715, 47.79, 3, 0], [3.964, 40.01, 2.9, 0], [3.902, 31.88, 2.8, 0.1], [0.14, 29.09, 2.1, 0],
  [1.162, 35.62, 2.1, 1], [2.065, 42.33, 2.1, 0.9], [23.063, 28.08, 2.4, 1], [23.079, 15.21, 2.5, 0.1], [0.221, 15.18, 2.8, 0],
  [10.14, 11.97, 1.4, 0], [11.818, 14.57, 2.1, 0.1], [10.333, 19.84, 2, 0.8], [11.235, 20.52, 2.6, 0.2], [14.261, 19.18, 0, 0.9],
  [15.578, 26.71, 2.2, 0.1], [19.846, 8.87, 0.8, 0.25], [7.655, 5.22, 0.4, 0.4], [21.31, 62.59, 2.4, 0.3], [23.656, 77.63, 3.2, 0.8],
  [21.478, 70.56, 3.2, 0], [17.943, 51.49, 2.2, 1], [17.507, 52.3, 2.8, 0.7], [2.12, 23.46, 2, 0.85], [12.934, 38.32, 2.9, 0.1],
  [9.53, 63.06, 3.7, 0.3], [8.505, 60.72, 3.4, 0.7], [8.987, 48.04, 3.1, 0.2], [16.4, 61.51, 2.7, 0.8], [14.535, 38.31, 3, 0.2],
]
type XYZ = [number, number, number]
// Unit vector in the frame of the celestial equator.
export function celestial([ra, dec]: Star): XYZ {
  const a = (ra * Math.PI) / 12,
    d = (dec * Math.PI) / 180
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]
}
// Rows of the rotation into the world, where the lake lies north along -z.
// In the week of the solstice the star clock runs six hours ahead.
export function skyTurn(hour: number): [XYZ, XYZ, XYZ] {
  const t = ((hour + 6) * Math.PI) / 12
  const c = Math.cos(t),
    s = Math.sin(t),
    up = Math.sin(latitude),
    flat = Math.cos(latitude)
  return [
    [-s, c, 0],
    [flat * c, flat * s, up],
    [up * c, up * s, -flat],
  ]
}
export const turned = (m: [XYZ, XYZ, XYZ], v: XYZ): XYZ =>
  m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as XYZ
const middle = (f: Figure): XYZ => {
  const sum: XYZ = [0, 0, 0]
  for (const s of f.stars) celestial(s).forEach((v, i) => (sum[i] += v))
  const n = Math.hypot(...sum)
  return sum.map((v) => v / n) as XYZ
}
const centres = figures.map(middle)
// The figure in the middle of the view, if it stands clear of the horizon.
export function gazed(hour: number, yaw: number, pitch: number, reach = 0.17) {
  const look: XYZ = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]
  const m = skyTurn(hour)
  let best = -1,
    nearest = Math.cos(reach)
  centres.forEach((c, i) => {
    const d = turned(m, c)
    const dot = d[0] * look[0] + d[1] * look[1] + d[2] * look[2]
    if (d[1] > 0.2 && dot > nearest) {
      nearest = dot
      best = i
    }
  })
  return best
}
