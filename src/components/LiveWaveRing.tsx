import { useEffect, useRef } from 'react'

interface LiveWaveRingProps {
  /** Draw while true; any mic stream is released as soon as it turns false. */
  active: boolean
  /** Diameter of the thing the ring wraps (the orb), in CSS px. */
  inner: number
  /** How far the bars may reach beyond the orb, in CSS px. */
  reach?: number
}

const BARS = 56

/** '#f5a524' → 'rgba(245,165,36,a)' (canvas colour stops don't take color-mix). */
function rgba(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const n = m ? parseInt(m[1], 16) : 0xf5a524
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`
}

/** A real mic analyser only with a mouse/trackpad: on phones a second mic stream fights Android speech recognition. */
const finePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Circular waveform around the mic orb: 56 radial bars. Desktop: a Web Audio analyser on the microphone,
 * so the bars follow the student's voice. Touch devices (and when the mic can't be opened): a synthetic
 * travelling sine wave. Purely visual (aria-hidden) and separate from speech recognition.
 */
export default function LiveWaveRing({ active, inner, reach = 34 }: LiveWaveRingProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const size = inner + reach * 2

  useEffect(() => {
    if (!active) return
    let cancelled = false
    let raf = 0
    let stream: MediaStream | null = null
    let ctx: AudioContext | null = null
    const calm = reducedMotion()

    /** Level 0–1 for bar i at time t. Replaced by the analyser when the mic opens. */
    let sample = (i: number, t: number) => {
      const half = i < BARS / 2 ? i : BARS - 1 - i
      return 0.35 + 0.3 * Math.sin(t * 0.004 + half * 0.55) * Math.sin(t * 0.0017 + half * 0.2)
    }
    let level = () => 0.35

    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (finePointer() && !calm && AC && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
        .then((s) => {
          if (cancelled) return s.getTracks().forEach((t) => t.stop())
          stream = s
          ctx = new AC()
          const analyser = ctx.createAnalyser()
          analyser.fftSize = 256
          analyser.smoothingTimeConstant = 0.78
          ctx.createMediaStreamSource(s).connect(analyser)
          const bins = new Uint8Array(analyser.frequencyBinCount)
          // Speech lives in the lower bins: use the first ~60% of the spectrum, mirrored round the circle.
          const usable = Math.floor(bins.length * 0.6)
          let lastRead = -1
          const read = (t: number) => {
            if (t !== lastRead) analyser.getByteFrequencyData(bins)
            lastRead = t
          }
          sample = (i, t) => {
            read(t)
            const half = i < BARS / 2 ? i : BARS - 1 - i
            return bins[Math.floor((half / (BARS / 2)) * usable)] / 255
          }
          level = () => {
            let sum = 0
            for (let i = 0; i < usable; i++) sum += bins[i]
            return sum / usable / 255
          }
        })
        .catch(() => {
          /* keep the synthetic wave */
        })
    }

    const canvas = canvasRef.current
    const g = canvas?.getContext('2d')
    if (!canvas || !g) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = size * dpr
    canvas.height = size * dpr
    g.scale(dpr, dpr)
    const styles = getComputedStyle(document.documentElement)
    const marigold = styles.getPropertyValue('--color-marigold').trim() || '#f5a524'
    const violet = styles.getPropertyValue('--color-violet').trim() || '#a78bfa'
    const c = size / 2
    const r0 = inner / 2 + 6

    const frame = (t: number) => {
      g.clearRect(0, 0, size, size)
      const values = Array.from({ length: BARS }, (_, i) => sample(i, t))
      const lv = level()

      const glow = g.createRadialGradient(c, c, r0 - 6, c, c, r0 + reach)
      glow.addColorStop(0, rgba(marigold, 0.16 + lv * 0.45))
      glow.addColorStop(1, rgba(marigold, 0))
      g.fillStyle = glow
      g.beginPath()
      g.arc(c, c, r0 + reach, 0, Math.PI * 2)
      g.fill()

      const spin = calm ? 0 : t * 0.00015
      g.lineCap = 'round'
      g.lineWidth = 3
      for (let i = 0; i < BARS; i++) {
        const v = Math.max(0, Math.min(1, values[i]))
        const len = 3 + Math.pow(v, 1.4) * (reach - 8)
        const a = (i / BARS) * Math.PI * 2 + spin - Math.PI / 2
        const cos = Math.cos(a)
        const sin = Math.sin(a)
        g.strokeStyle = i % 2 === 0 ? marigold : violet
        g.globalAlpha = 0.45 + v * 0.55
        g.beginPath()
        g.moveTo(c + cos * r0, c + sin * r0)
        g.lineTo(c + cos * (r0 + len), c + sin * (r0 + len))
        g.stroke()
      }
      g.globalAlpha = 1
      if (!calm) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
      void ctx?.close().catch(() => {})
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [active, inner, reach, size])

  if (!active) return null
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <canvas ref={canvasRef} className="absolute" style={{ width: size, height: size }} />
    </span>
  )
}
