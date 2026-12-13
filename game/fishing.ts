export type FishingEvent = 'cast' | 'bite' | 'catch' | 'release' | 'miss'
export type Species = 'perch' | 'trout' | 'whitefish'
export type Fishery = 'pier' | 'jetty'

export const species = {
  perch: { noun: 'Ein Barsch', length: 31, range: 7 },
  trout: { noun: 'Eine Forelle', length: 36, range: 6 },
  whitefish: { noun: 'Eine Maräne', length: 33, range: 5 },
} satisfies Record<Species, { noun: string; length: number; range: number }>

// Seconds of active play. Only the moment of reeling in matters. A fish that
// slips away leaves the line in the water for another bite.
const duration = {
  idle: Infinity,
  cast: 1.6,
  wait: 4.4,
  bite: 6,
  reel: 2.2,
  empty: 1.5,
  catch: 3.8,
  release: 1.6,
  keep: 0.83,
}
type Phase = keyof typeof duration
const labels: Record<Phase, string> = {
  idle: 'R · Angel auswerfen',
  cast: 'Die Schnur fliegt …',
  wait: 'Auf einen Biss warten · R · Einholen',
  bite: 'Biss! R · Jetzt einholen',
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
        return this.start('reel')
      case 'catch':
        return this.start('release')
    }
  }
  update(dt: number) {
    while (this.active && dt > 0 && Number.isFinite(dt)) {
      const end = this.phaseTime
      const step = Math.min(dt, end - this.elapsed)
      const before = this.elapsed
      if (this.phase !== 'cast') this.wetTime += step
      this.elapsed += step
      dt -= step
      if (this.phase === 'release' && before + 1e-9 < waterContact && this.elapsed + 1e-9 >= waterContact)
        this.onEvent('release')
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
    this.wetTime = 0
    this.start('idle')
  }
}
