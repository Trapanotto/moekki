export type FishingEvent = 'cast' | 'bite' | 'catch' | 'release' | 'miss'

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
}
type Phase = keyof typeof duration
const labels: Record<Phase, string> = {
  idle: 'R · Angel auswerfen',
  cast: 'Die Schnur fliegt …',
  wait: 'Auf einen Biss warten · R · Einholen',
  bite: 'Biss! R · Jetzt einholen',
  reel: 'Die Schnur spannt sich',
  empty: 'Die Schnur ist leer',
  catch: 'Ein Barsch · R · Freilassen',
  release: 'Zurück in den See',
}
export const waterContact = 0.9

export class Fishing {
  phase: Phase = 'idle'
  private elapsed = 0
  private wetTime = 0
  private onEvent: (key: FishingEvent) => void
  constructor(onEvent: (key: FishingEvent) => void) {
    this.onEvent = onEvent
  }
  get active() {
    return this.phase !== 'idle'
  }
  get progress() {
    return this.elapsed / duration[this.phase]
  }
  get seconds() {
    return this.elapsed
  }
  // The wake keeps expanding across a bite, even if it goes unanswered.
  get afloat() {
    return this.wetTime
  }
  label() {
    return labels[this.phase]
  }
  private start(phase: Phase, event?: FishingEvent) {
    this.phase = phase
    this.elapsed = 0
    if (event) this.onEvent(event)
  }
  press() {
    switch (this.phase) {
      case 'idle':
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
      const end = duration[this.phase]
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
          this.start('wait')
          break
        case 'wait':
          this.start('bite', 'bite')
          break
        case 'bite':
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
