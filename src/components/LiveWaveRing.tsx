import { useEffect, useRef, useState } from 'react'

interface LiveWaveRingProps {
  /** Open the mic and draw while true; the stream is released as soon as it turns false. */
  active: boolean
  /** Diameter of the thing the ring wraps (the orb), in CSS px. */
  inner: number
  /** How far the bars may reach beyond the orb, in CSS px. */
  reach?: number
}

/** '#ffb547' → 'rgba(255,181,71,a)' (canvas colour stops don't take color-mix). */
function rgba(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const n = m ? parseInt(m[1], 16) : 0xffb547
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`
}

/**
 * A live audio ring around the mic orb: a Web Audio analyser on the microphone, drawn as radial bars
 * that grow with the student's voice. Purely visual (aria-hidden) and separate from speech recognition,
 * which keeps its own mic stream. Falls back to soft CSS pulse rings if the mic stream can't be opened.
 */
export default function LiveWaveRing({ active, inner, reach = 34 }: LiveWaveRingProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [fallback, setFallback] = useState(false)
  const size = inner + reach * 2

  useEffect(() => {
    if (!active) return
    let cancelled = false
    let raf = 0
    let stream: MediaStream | null = null
    let ctx: AudioContext | null = null

    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC || !navigator.mediaDevices?.getUserMedia) {
      setFallback(true)
      return
    }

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
        setFallback(false)
        draw(analyser, bins)
      })
      .catch(() => {
        if (!cancelled) setFallback(true)
      })

    function draw(analyser: AnalyserNode, bins: Uint8Array<ArrayBuffer>) {
      const canvas = canvasRef.current
      const g = canvas?.getContext('2d')
      if (!canvas || !g) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = size * dpr
      canvas.height = size * dpr
      g.scale(dpr, dpr)
      const styles = getComputedStyle(document.documentElement)
      const marigold = styles.getPropertyValue('--color-marigold').trim() || '#ffb547'
      const violet = styles.getPropertyValue('--color-violet').trim() || '#a996ff'
      const BARS = 72
      const c = size / 2
      const r0 = inner / 2 + 6
      let spin = 0
      // Speech lives in the lower bins: use the first ~60% of the spectrum, mirrored round the circle.
      const usable = Math.floor(bins.length * 0.6)

      const frame = () => {
        analyser.getByteFrequencyData(bins)
        g.clearRect(0, 0, size, size)
        let sum = 0
        for (let i = 0; i < usable; i++) sum += bins[i]
        const level = sum / usable / 255

        // Soft glow that swells with loudness.
        const glow = g.createRadialGradient(c, c, r0 - 6, c, c, r0 + reach)
        glow.addColorStop(0, rgba(marigold, 0.18 + level * 0.5))
        glow.addColorStop(1, rgba(marigold, 0))
        g.fillStyle = glow
        g.beginPath()
        g.arc(c, c, r0 + reach, 0, Math.PI * 2)
        g.fill()

        spin += 0.0025
        g.lineCap = 'round'
        g.lineWidth = 3
        for (let i = 0; i < BARS; i++) {
          const half = i < BARS / 2 ? i : BARS - 1 - i
          const v = bins[Math.floor((half / (BARS / 2)) * usable)] / 255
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
        raf = requestAnimationFrame(frame)
      }
      frame()
    }

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
      void ctx?.close().catch(() => {})
      const g = canvasRef.current?.getContext('2d')
      g?.setTransform(1, 0, 0, 1, 0, 0)
      g?.clearRect(0, 0, canvasRef.current?.width ?? 0, canvasRef.current?.height ?? 0)
    }
  }, [active, inner, reach, size])

  if (!active) return null
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {fallback ? (
        <>
          <span className="soch-pulse absolute rounded-full bg-primary/30" style={{ width: inner, height: inner }} />
          <span className="soch-pulse-late absolute rounded-full bg-primary/20" style={{ width: inner, height: inner }} />
        </>
      ) : (
        <canvas ref={canvasRef} className="absolute" style={{ width: size, height: size }} />
      )}
    </span>
  )
}
