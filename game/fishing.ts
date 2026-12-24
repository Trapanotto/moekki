export type FishingEvent = 'cast' | 'bite' | 'run' | 'catch' | 'release' | 'miss' | 'snap' | 'slip'
export type Species = 'perch' | 'trout' | 'whitefish'
export type Fishery = 'pier' | 'jetty'

export const species = {
  perch: { noun: 'Ein Barsch', length: 31, range: 7, fight: 0.86 },
  trout: { noun: 'Eine Forelle', length: 36, range: 6, fight: 1.12 },
  whitefish: { noun: 'Eine Maräne', length: 33, range: 5, fight: 0.96 },
} satisfies Record<Species, { noun: string; length: number; range: number; fight: number }>

// Seconds of active play. Only the moment of reeling in matters. A fish that
// slips away leaves the line in the water for another bite.
const duration = {
  idle: Infinity,
  cast: 1.6,
  wait: 4.4,
  bite: 4,
  fight: Infinity,
  lost: 1.8,
  reel: 2.2,
  empty: 1.5,
  // Long enough to look at the fish and decide.
  catch: 18,
  release: 1.6,
  keep: 0.83,
}
type Phase = keyof typeof duration
const labels: Record<Phase, string> = {
  idle: 'R · Angel auswerfen',
  cast: 'Die Schnur fliegt …',
  wait: 'Auf einen Biss warten · R · Einholen',
  bite: 'Biss! R · Anschlagen und halten',
  fight: '',
  lost: '',
  reel: 'Die Schnur spannt sich',
  empty: 'Die Schnur ist leer',
  catch: '',
  release: 'Zurück in den See',
  keep: 'Für die Hütte eingepackt',
}
export const waterContact = 0.9

export class Fishing {
  phase: Phase = 'idle'
  site: Fishery = 'pier'
  kind: Species = 'perch'
  length = species.perch.length
  // R is held. The line only comes in while the crank turns.
  reeling = false
  // Load on the line from slack (0) to breaking (1).
  tension = 0
  // Share of the line still in the water.
  line = 1
  running = false
  private spell = 0
  private slack = 0
  broken = false
  private wait = duration.wait
  private room = true
  private breeze = 0
  private cloud = 0
  private dark = 0
  private random: () => number
  private elapsed = 0
  private wetTime = 0
  private onEvent: (key: FishingEvent) => void
  constructor(onEvent: (key: FishingEvent) => void, random: () => number = Math.random) {
    this.onEvent = onEvent
    this.random = random
  }
  conditions(hour: number, cover: number, wind: number) {
    this.dark = (1 + Math.cos((hour * Math.PI) / 12)) / 2
    this.cloud = Math.max(0, Math.min(1, cover))
    this.breeze = Math.max(0, Math.min(1, wind / 4))
  }
  // Sample the lake once when the float settles. A storm crossing during
  // the wait should never jump the progress clock past a bite.
  private shoal() {
    const east = this.site === 'jetty'
    const perch = (east ? 0.22 : 0.62) * (1 - 0.46 * this.dark)
    const trout = (east ? 0.51 : 0.25) * (1 + 0.48 * this.cloud - 0.21 * this.breeze)
    const whitefish = 0.16 + 0.35 * this.dark + (east ? 0.11 : 0)
    const draw = this.random() * (perch + trout + whitefish)
    this.kind = draw < perch ? 'perch' : draw < perch + trout ? 'trout' : 'whitefish'
    const stock = species[this.kind]
    this.length = stock.length + Math.round((2 * this.random() - 1) * stock.range)
    const weather = 1 + 0.33 * this.breeze + 0.23 * this.dark - 0.11 * this.cloud
    this.wait = (2.2 + duration.wait * this.random()) * weather * (east ? 0.86 : 1)
  }
  get caption() {
    return species[this.kind].noun + (this.site === 'jetty' ? ' am Oststeg' : ' am Hüttensteg')
  }
  get waitTime() {
    return this.wait
  }
  private get phaseTime() {
    return this.phase === 'wait' ? this.wait : duration[this.phase]
  }
  // A long fish of a strong species pulls harder and comes in slower.
  get strength() {
    const { fight, length } = species[this.kind]
    return fight * (0.62 + (0.38 * this.length) / length)
  }
  private struggle(dt: number) {
    const { strength } = this
    this.spell -= dt
    if (this.spell <= 0) {
      this.running = !this.running
      // The last metres in sight of the pier bring one more short run.
      this.spell = this.running ? 0.7 + 0.8 * this.random() : 1.1 + 1.2 * this.random()
      if (this.running) this.onEvent('run')
    }
    const goal = this.reeling ? (this.running ? 1.15 + 0.3 * strength : 0.6) : this.running ? 0.52 * strength : 0.06
    this.tension += (goal - this.tension) * -Math.expm1(-dt * (this.reeling ? (this.running ? 0.85 : 1.3) : 2.7))
    if (this.reeling) this.line -= dt * (this.running ? 0.04 : 0.225 / strength)
    else if (this.running) this.line = Math.min(1, this.line + dt * 0.07 * strength)
    this.slack = this.tension < 0.13 ? this.slack + dt : Math.max(0, this.slack - 0.4 * dt)
    if (this.tension >= 1 || this.slack > 2.2) {
      this.broken = this.tension >= 1
      this.start('lost', this.broken ? 'snap' : 'slip')
    } else if (this.line <= 0) {
      this.running = false
      this.start('reel')
    }
  }
  get active() {
    return this.phase !== 'idle'
  }
  get progress() {
    return this.elapsed / this.phaseTime
  }
  get seconds() {
    return this.elapsed
  }
  // The wake keeps expanding across a bite, even if it goes unanswered.
  get afloat() {
    return this.wetTime
  }
  label() {
    if (this.phase === 'catch') {
      return (
        species[this.kind].noun +
        ' · ' +
        this.length +
        ' cm · R Freilassen' +
        (this.room ? ' · F Mitnehmen' : ' · Vorrat voll')
      )
    }
    if (this.phase === 'fight')
      return this.running
        ? 'Der Fisch zieht! R loslassen'
        : this.tension < 0.2
          ? 'R halten · Die Schnur ist schlaff'
          : 'R halten · Einholen'
    if (this.phase === 'lost') return this.broken ? 'Die Schnur ist gerissen' : 'Der Fisch hat sich gelöst'
    return labels[this.phase]
  }
  keep() {
    if (this.phase !== 'catch' || !this.room) return false
    this.start('keep')
    return true
  }
  private start(phase: Phase, event?: FishingEvent) {
    this.phase = phase
    this.elapsed = 0
    if (event) this.onEvent(event)
  }
  press(site: Fishery = this.site, room = true) {
    switch (this.phase) {
      case 'idle':
        this.site = site
        this.room = room
        return this.start('cast', 'cast')
      case 'wait':
        return this.start('empty', 'miss')
      case 'bite':
        this.tension = 0.34
        this.line = 1
        this.slack = 0
        this.running = false
        this.spell = 0.9 + 0.5 * this.random()
        return this.start('fight')
      case 'catch':
        return this.start('release')
    }
  }
  update(dt: number) {
    while (this.active && dt > 0 && Number.isFinite(dt)) {
      const end = this.phaseTime
      const step = Math.min(dt, end - this.elapsed, this.phase === 'fight' ? 1 / 60 : Infinity)
      const before = this.elapsed
      if (this.phase !== 'cast') this.wetTime += step
      this.elapsed += step
      dt -= step
      if (this.phase === 'release' && before + 1e-9 < waterContact && this.elapsed + 1e-9 >= waterContact)
        this.onEvent('release')
      if (this.phase === 'fight') {
        this.struggle(step)
        continue
      }
      // Avoid a one-tick delay at the boundary after repeated 1/60 steps.
      if (this.elapsed + 1e-9 < end) return
      switch (this.phase) {
        case 'cast':
          this.shoal()
          this.start('wait')
          break
        case 'wait':
          this.start('bite', 'bite')
          break
        case 'bite':
          this.shoal()
          this.start('wait', 'miss')
          break
        case 'reel':
          this.start('catch', 'catch')
          break
        case 'catch':
          this.start('release')
          break
        default:
          this.reset()
      }
    }
  }
  reset() {
    this.wetTime = this.tension = 0
    this.line = 1
    this.running = false
    this.start('idle')
  }
}
