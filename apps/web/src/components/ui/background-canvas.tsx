'use client'

import { useEffect, useRef } from 'react'

interface Particle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  size: number
  hue: number
}

const DARK_CANVAS = {
  opacity: 0.75,
  grid: '99,102,241',
  horizontalGridBase: 0.12,
  horizontalGridFade: 0.18,
  verticalGridAlpha: 0.04,
  connectionAlpha: 0.12,
  particleSaturation: 80,
  particleLightness: 70,
  glowAlpha: 0.25,
  dotAlpha: 0.9,
  ringGlowAlpha: 0.04,
  ringAlpha: 0.12,
  ringLineWidth: 1.5,
}

const LIGHT_CANVAS = {
  opacity: 0.95,
  grid: '37,99,235',
  horizontalGridBase: 0.2,
  horizontalGridFade: 0.22,
  verticalGridAlpha: 0.1,
  connectionAlpha: 0.24,
  particleSaturation: 82,
  particleLightness: 44,
  glowAlpha: 0.2,
  dotAlpha: 0.8,
  ringGlowAlpha: 0.08,
  ringAlpha: 0.24,
  ringLineWidth: 1.75,
}

type CanvasTheme = typeof DARK_CANVAS

function getCanvasTheme() {
  return document.documentElement.classList.contains('dark') ? DARK_CANVAS : LIGHT_CANVAS
}

export function BackgroundCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvasNode = canvasRef.current
    if (!canvasNode) return
    const context = canvasNode.getContext('2d')
    if (!context) return

    const canvas: HTMLCanvasElement = canvasNode
    const ctx: CanvasRenderingContext2D = context

    let raf: number
    let w = 0
    let h = 0
    let mouseX = 0
    let mouseY = 0
    let time = 0
    let particles: Particle[] = []

    // ── Resize ────────────────────────────────────────────────────────────────
    function resize() {
      w = canvas.width = canvas.offsetWidth
      h = canvas.height = canvas.offsetHeight
      init()
    }

    // ── Init particles ────────────────────────────────────────────────────────
    function init() {
      const count = Math.floor((w * h) / 14000)
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        z: Math.random() * 900 + 100,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        vz: (Math.random() - 0.5) * 0.6,
        size: Math.random() * 1.5 + 0.4,
        hue: Math.random() < 0.5 ? 240 : Math.random() < 0.5 ? 260 : 195,
      }))
    }

    // ── 3-D projection ────────────────────────────────────────────────────────
    function project(x: number, y: number, z: number) {
      const fov = 600
      const s = fov / (fov + z)
      return { x: (x - w / 2) * s + w / 2, y: (y - h / 2) * s + h / 2, s }
    }

    // ── Draw one frame ────────────────────────────────────────────────────────
    function draw() {
      const theme = getCanvasTheme()
      canvas.style.opacity = String(theme.opacity)
      ctx.clearRect(0, 0, w, h)

      // ── Layer 1: perspective grid ─────────────────────────────────────────
      const gridSize = 60
      const speed = time * 0.25
      ctx.save()
      ctx.strokeStyle = `rgba(${theme.grid},${theme.verticalGridAlpha})`
      ctx.lineWidth = 0.5

      // Horizontal lines with perspective
      for (let row = -2; row < 16; row++) {
        const y = row * gridSize + (speed % gridSize) - gridSize
        const fy = y / h
        const opacity = Math.max(
          0,
          theme.horizontalGridBase - Math.abs(fy - 0.5) * theme.horizontalGridFade
        )
        if (opacity <= 0) continue
        ctx.beginPath()
        ctx.strokeStyle = `rgba(${theme.grid},${opacity})`
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
        ctx.stroke()
      }

      // Vertical lines with perspective vanishing point
      const vp = { x: w / 2, y: h * 0.45 }
      for (let col = -12; col <= 12; col++) {
        const baseX = vp.x + col * (w / 10)
        ctx.beginPath()
        ctx.strokeStyle = `rgba(${theme.grid},${theme.verticalGridAlpha})`
        ctx.moveTo(vp.x + col * 20, vp.y)
        ctx.lineTo(baseX, h * 1.2)
        ctx.stroke()
      }
      ctx.restore()

      // ── Layer 2: particle connections ─────────────────────────────────────
      const sorted = [...particles].sort((a, b) => b.z - a.z)

      for (let i = 0; i < sorted.length; i++) {
        const a = sorted[i]!
        const pa = project(a.x, a.y, a.z)

        for (let j = i + 1; j < sorted.length; j++) {
          const b = sorted[j]!
          const pb = project(b.x, b.y, b.z)
          const dx = pa.x - pb.x
          const dy = pa.y - pb.y
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist > 110) continue

          const alpha = (1 - dist / 110) * theme.connectionAlpha * Math.min(pa.s, pb.s)
          ctx.beginPath()
          ctx.strokeStyle = `hsla(${a.hue},${theme.particleSaturation}%,${theme.particleLightness}%,${alpha})`
          ctx.lineWidth = 0.5
          ctx.moveTo(pa.x, pa.y)
          ctx.lineTo(pb.x, pb.y)
          ctx.stroke()
        }
      }

      // ── Layer 3: particles with glow ──────────────────────────────────────
      for (const p of sorted) {
        const { x, y, s } = project(p.x, p.y, p.z)
        const r = p.size * s
        const alpha = s * theme.dotAlpha

        // Outer glow
        const grd = ctx.createRadialGradient(x, y, 0, x, y, r * 8)
        grd.addColorStop(
          0,
          `hsla(${p.hue},${theme.particleSaturation}%,${theme.particleLightness}%,${alpha * theme.glowAlpha})`
        )
        grd.addColorStop(
          1,
          `hsla(${p.hue},${theme.particleSaturation}%,${theme.particleLightness}%,0)`
        )
        ctx.beginPath()
        ctx.arc(x, y, r * 8, 0, Math.PI * 2)
        ctx.fillStyle = grd
        ctx.fill()

        // Core dot
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fillStyle = `hsla(${p.hue},${theme.particleSaturation}%,${theme.particleLightness}%,${alpha})`
        ctx.fill()
      }

      // ── Layer 4: floating 3-D rings ────────────────────────────────────────
      drawRings(theme)
    }

    function drawRings(theme: CanvasTheme) {
      const rings = [
        { cx: w * 0.15, cy: h * 0.25, rx: 80, ry: 28, hue: 250, speed: 0.4 },
        { cx: w * 0.85, cy: h * 0.6, rx: 60, ry: 20, hue: 200, speed: 0.6 },
        { cx: w * 0.5, cy: h * 0.8, rx: 50, ry: 18, hue: 270, speed: 0.5 },
      ]

      for (const ring of rings) {
        const angle = time * ring.speed * 0.015
        const yOff = Math.sin(time * 0.008 + ring.speed) * 12
        const cx = ring.cx + Math.cos(time * 0.004 + ring.speed) * 20
        const cy = ring.cy + yOff

        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(angle)

        // Ring glow
        ctx.beginPath()
        ctx.ellipse(0, 0, ring.rx + 4, ring.ry + 2, 0, 0, Math.PI * 2)
        ctx.strokeStyle = `hsla(${ring.hue},${theme.particleSaturation}%,${theme.particleLightness}%,${theme.ringGlowAlpha})`
        ctx.lineWidth = 8
        ctx.stroke()

        // Ring itself
        ctx.beginPath()
        ctx.ellipse(0, 0, ring.rx, ring.ry, 0, 0, Math.PI * 2)
        ctx.strokeStyle = `hsla(${ring.hue},${theme.particleSaturation}%,${theme.particleLightness}%,${theme.ringAlpha})`
        ctx.lineWidth = theme.ringLineWidth
        ctx.stroke()

        ctx.restore()
      }
    }

    // ── Update positions ──────────────────────────────────────────────────────
    function update() {
      const mx = (mouseX - w / 2) * 0.00004
      const my = (mouseY - h / 2) * 0.00004

      for (const p of particles) {
        p.x += p.vx + mx
        p.y += p.vy + my
        p.z += p.vz
        if (p.x < 0) p.x = w
        if (p.x > w) p.x = 0
        if (p.y < 0) p.y = h
        if (p.y > h) p.y = 0
        if (p.z < 0) p.z = 1000
        if (p.z > 1000) p.z = 0
      }
      time++
    }

    // ── Loop ──────────────────────────────────────────────────────────────────
    function loop() {
      update()
      draw()
      raf = requestAnimationFrame(loop)
    }

    const onMouse = (e: MouseEvent) => {
      mouseX = e.clientX
      mouseY = e.clientY
    }
    const ro = new ResizeObserver(resize)

    window.addEventListener('mousemove', onMouse)
    ro.observe(canvas)
    resize()
    loop()

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('mousemove', onMouse)
      ro.disconnect()
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full mix-blend-multiply dark:mix-blend-normal"
      style={{ opacity: DARK_CANVAS.opacity, pointerEvents: 'none' }}
    />
  )
}
