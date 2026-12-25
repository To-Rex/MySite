/** Hands what the microphone hears to the page, twenty-odd milliseconds at a time (`src/lib/voice.ts`). It runs where sound is made, not on the page. */
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}
declare function registerProcessor(name: string, processor: unknown): void

const AT_ONCE = 1024

registerProcessor(
  'microphone',
  class extends AudioWorkletProcessor {
    private kept = new Float32Array(AT_ONCE)
    private count = 0

    process([input]: Float32Array[][]) {
      const sound = input?.[0]
      if (!sound) return true
      for (const x of sound) {
        this.kept[this.count++] = x
        if (this.count < AT_ONCE) continue
        this.port.postMessage(this.kept, [this.kept.buffer])
        this.kept = new Float32Array(AT_ONCE)
        this.count = 0
      }
      return true
    }
  },
)
