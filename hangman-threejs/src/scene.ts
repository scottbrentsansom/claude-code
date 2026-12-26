import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Palette } from './theme'
import { drawFace, moodForWrong, FACE_WIDTH, FACE_HEIGHT, type Mood } from './face'

export type Outcome = 'playing' | 'won' | 'lost'

interface SweatDrop {
  mesh: THREE.Mesh
  material: THREE.MeshStandardMaterial
  /** Which temple it drips from: 1 or -1. */
  side: 1 | -1
  /** Seconds into its cycle; negative until its turn to start. */
  age: number
  /** How far into the cycle this drop starts, so the drops are evenly spaced. */
  stagger: number
}

interface Part {
  object: THREE.Object3D
  /** 'pop' scales the whole object up; 'grow' draws a bar outwards from its pivot. */
  kind: 'pop' | 'grow'
  /** How long the reveal takes. */
  seconds: number
  /** How long to wait after a (re)start before the reveal begins. */
  startDelay: number
  /** Seconds still to wait before the reveal begins. */
  wait: number
  /** 0 = hidden, 1 = fully drawn. */
  progress: number
  shown: boolean
}

const POP_SECONDS = 0.4
const GROW_SECONDS = 0.45
const Y_AXIS = new THREE.Vector3(0, 1, 0)

// The head's size and position inside the figure group, used to place the sweat drops on it.
const HEAD_Y = -0.45
const HEAD_RADIUS = 0.42

// One sweat drop's life: it swells on the temple, slides down the cheek, then falls and fades.
const SWEAT_COLOR = 0x7cc4ff
const SWEAT_GROW = 0.5
const SWEAT_SLIDE = 0.4
const SWEAT_FALL = 0.75
const SWEAT_CYCLE = SWEAT_GROW + SWEAT_SLIDE + SWEAT_FALL
const SWEAT_DROPS = 4
const SWEAT_SIZE = 0.055
const SWEAT_GRAVITY = 2.5
const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Overshoots slightly past 1 before settling, so new body parts "pop" in.
function easeOutBack(t: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

// Fast at the start and gentle at the end, like a pen stroke settling.
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

/** A teardrop, round at the bottom with its point up: about 1 unit wide and 2.6 tall. */
function dropGeometry(): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = []
  const steps = 12
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2 + 0.35)
    profile.push(new THREE.Vector2(Math.max(Math.cos(a), 0), Math.sin(a)))
  }
  profile.push(new THREE.Vector2(0, 2.6))
  return new THREE.LatheGeometry(profile, 16)
}

/**
 * A bar from one point to another, built so it can be "drawn": the returned pivot
 * sits at `from` and points at `to`, and scaling its y from 0 to 1 grows the bar
 * from `from` out to `to`.
 */
function growBar(
  from: THREE.Vector3,
  to: THREE.Vector3,
  geometry: (length: number) => THREE.BufferGeometry,
  material: THREE.Material,
): THREE.Group {
  const dir = to.clone().sub(from)
  const length = dir.length()
  const pivot = new THREE.Group()
  pivot.position.copy(from)
  pivot.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize())
  const mesh = new THREE.Mesh(geometry(length), material)
  mesh.position.y = length / 2
  pivot.add(mesh)
  return pivot
}

/** A rounded bar, used for the body's limbs and the torso, the brace and the rope. */
const capsule = (radius: number) => (length: number) =>
  new THREE.CapsuleGeometry(radius, Math.max(length - 2 * radius, 0.01), 6, 14)

/** A square-ended bar, used for the base, post and beam. */
const plank = (thickness: number, depth: number) => (length: number) =>
  new THREE.BoxGeometry(thickness, length, depth)

/**
 * The 3D gallows and hanged figure. The gallows is drawn piece by piece at the
 * start of each round, and the figure is built from six parts (head, torso, two
 * arms, two legs), each drawn as it is earned by a wrong guess. Drag to orbit.
 */
export class GallowsScene {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100)
  private readonly controls: OrbitControls
  private readonly timer = new THREE.Timer()

  private readonly gallows = new THREE.Group()
  /** Pivots at the bottom of the rope so the whole figure can swing. */
  private readonly figure = new THREE.Group()
  /** The gallows pieces, drawn in order at the start of every round. */
  private readonly gallowsParts: Part[] = []
  /** The six figure parts, one revealed per wrong guess. */
  private readonly parts: Part[] = []
  /** Sweat drops that drip from the head while the round is one wrong guess from lost. */
  private readonly sweat: SweatDrop[] = []
  private sweating = false
  /** True when the player prefers reduced motion: the drops sit still instead of dripping. */
  private sweatStill = false

  private readonly gallowsMaterial = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.05 })
  private readonly bodyMaterial = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 })

  /** The head has its own material because its colour comes from the face texture. */
  private readonly faceCanvas = Object.assign(document.createElement('canvas'), { width: FACE_WIDTH, height: FACE_HEIGHT })
  private readonly faceTexture = new THREE.CanvasTexture(this.faceCanvas)
  private readonly headMaterial = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 })
  private faceKey = ''

  private palette: Palette = { bg: '#000000', fg: '#ffffff', gallows: '#7a5f66', danger: '#e11d48' }
  private wrong = 0
  private outcome: Outcome = 'playing'
  private swing = 0
  private spinSeconds = Infinity
  private frame = 0

  constructor(private readonly container: HTMLElement) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setClearColor(0x000000, 0) // transparent: the page background shows through
    container.appendChild(this.renderer.domElement)

    this.camera.position.set(2.6, 3.3, 8.2)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.target.set(0, 2.65, 0)
    this.controls.enableDamping = true
    this.controls.enablePan = false
    this.controls.enableZoom = false
    this.controls.minPolarAngle = Math.PI * 0.25
    this.controls.maxPolarAngle = Math.PI * 0.55
    this.controls.minAzimuthAngle = -Math.PI * 0.45
    this.controls.maxAzimuthAngle = Math.PI * 0.45
    this.controls.update()

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.8))
    const key = new THREE.DirectionalLight(0xffffff, 2.2)
    key.position.set(5, 8, 6)
    this.scene.add(key)
    const rim = new THREE.DirectionalLight(0xffffff, 0.8)
    rim.position.set(-6, 3, -5)
    this.scene.add(rim)

    this.buildGallows()
    this.buildFigure()
    this.buildSweat()
    this.scene.add(this.gallows)
    this.setColors(this.palette)
    this.drawGallows()

    new ResizeObserver(() => this.resize()).observe(container)
    this.resize()
    this.loop()
  }

  private buildGallows(): void {
    const m = this.gallowsMaterial
    const v = (x: number, y: number) => new THREE.Vector3(x, y, 0)
    // Each piece starts where the one before it ends, so the gallows is drawn as
    // one continuous build: base, post, brace, beam, then the rope.
    const pieces: [THREE.Group, number, number][] = [
      [growBar(v(-2.1, 0.125), v(2.1, 0.125), plank(0.25, 2.4), m), 0, 0.4], // base
      [growBar(v(-1.4, 0), v(-1.4, 5), plank(0.28, 0.28), m), 0.3, 0.45], // post
      [growBar(v(-1.4, 3.7), v(-0.3, 4.9), capsule(0.09), m), 0.65, 0.3], // brace
      [growBar(v(-1.4, 5), v(1.2, 5), plank(0.28, 0.28), m), 0.6, 0.4], // beam
      [growBar(v(0.9, 4.9), v(0.9, 4.2), capsule(0.04), m), 0.95, 0.25], // rope
    ]
    for (const [object, startDelay, seconds] of pieces) {
      object.visible = false
      this.gallows.add(object)
      this.gallowsParts.push({ object, kind: 'grow', seconds, startDelay, wait: 0, progress: 0, shown: true })
    }
    this.gallows.add(this.figure)
    this.figure.position.set(0.9, 4.2, 0)
  }

  private buildFigure(): void {
    const m = this.bodyMaterial
    const v = (x: number, y: number) => new THREE.Vector3(x, y, 0)

    this.faceTexture.colorSpace = THREE.SRGBColorSpace
    this.faceTexture.anisotropy = 4
    this.headMaterial.map = this.faceTexture
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 32), this.headMaterial)
    head.position.set(0, -0.45, 0)

    // The head pops in; every other part is drawn outwards from the joint it hangs from.
    const objects: [THREE.Object3D, 'pop' | 'grow'][] = [
      [head, 'pop'],
      [growBar(v(0, -0.9), v(0, -2.5), capsule(0.15), m), 'grow'], // torso
      [growBar(v(0, -1.2), v(-0.85, -2.0), capsule(0.09), m), 'grow'], // left arm
      [growBar(v(0, -1.2), v(0.85, -2.0), capsule(0.09), m), 'grow'], // right arm
      [growBar(v(0, -2.5), v(-0.55, -3.6), capsule(0.1), m), 'grow'], // left leg
      [growBar(v(0, -2.5), v(0.55, -3.6), capsule(0.1), m), 'grow'], // right leg
    ]
    for (const [object, kind] of objects) {
      object.visible = false
      this.figure.add(object)
      const seconds = kind === 'pop' ? POP_SECONDS : GROW_SECONDS
      this.parts.push({ object, kind, seconds, startDelay: 0, wait: 0, progress: 0, shown: false })
    }
  }

  private buildSweat(): void {
    const geometry = dropGeometry()
    for (let i = 0; i < SWEAT_DROPS; i++) {
      const material = new THREE.MeshStandardMaterial({
        color: SWEAT_COLOR,
        roughness: 0.15,
        metalness: 0,
        emissive: 0x1d5f9a,
        emissiveIntensity: 0.6,
        transparent: true,
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.visible = false
      this.figure.add(mesh)
      // Alternate temples, evenly spaced through the cycle.
      this.sweat.push({ mesh, material, side: i % 2 === 0 ? 1 : -1, age: 0, stagger: (i * SWEAT_CYCLE) / SWEAT_DROPS })
    }
  }

  /** Draw the first `wrong` body parts and hide the rest. */
  setWrong(wrong: number): void {
    // Back to no wrong guesses means a new round: draw the gallows again.
    if (wrong === 0 && this.wrong > 0) this.drawGallows()
    this.wrong = wrong
    this.parts.forEach((part, i) => {
      if (i < wrong) {
        // A new part waits for the gallows to finish, so it never hangs from thin air.
        if (!part.shown) this.reveal(part, this.gallowsRemaining())
      } else {
        part.shown = false
        part.progress = 0
        part.object.visible = false
      }
    })
    this.updateSweating()
    this.applyBodyColor() // the face gets more worried with each wrong guess
  }

  /** A lost round makes the figure swing; a won round spins the gallows once. */
  setOutcome(outcome: Outcome): void {
    if (outcome === 'won' && this.outcome !== 'won') this.spinSeconds = 0
    if (outcome === 'playing') this.spinSeconds = Infinity
    // Leaving a finished round for a new one: draw the gallows again.
    if (outcome === 'playing' && this.outcome !== 'playing') this.drawGallows()
    this.outcome = outcome
    this.updateSweating()
    this.applyBodyColor()
  }

  /** The head sweats while a round is in progress and one more wrong guess would lose it. */
  private updateSweating(): void {
    const sweating = this.outcome === 'playing' && this.parts.length > 0 && this.wrong === this.parts.length - 1
    if (sweating === this.sweating) return
    this.sweating = sweating
    this.sweatStill = sweating && reducedMotion()
    for (const drop of this.sweat) {
      // Wait a moment so the drips begin once the last body part has been drawn.
      drop.age = -(drop.stagger + 0.5)
      if (!sweating) drop.mesh.visible = false
    }
  }

  /** Move every drop along its life: swell on the temple, slide down the cheek, fall and fade. */
  private updateSweat(dt: number): void {
    const x0 = 0.3 // how far out on the cheek the drops run
    const surfaceZ = (y: number): number =>
      Math.sqrt(Math.max(HEAD_RADIUS * HEAD_RADIUS - x0 * x0 - (y - HEAD_Y) ** 2, 0))
    const yTop = HEAD_Y + 0.17
    const yBottom = HEAD_Y - Math.sqrt(HEAD_RADIUS * HEAD_RADIUS - x0 * x0) * 0.97
    const slideSpeed = (2 * (yTop - yBottom)) / SWEAT_SLIDE // speed at the end of the slide

    this.sweat.forEach((drop, i) => {
      if (this.sweatStill) {
        // Reduced motion: one still drop per temple.
        drop.age = SWEAT_GROW
        drop.mesh.visible = i < 2
      } else {
        drop.age += dt
        drop.mesh.visible = drop.age >= 0
      }
      if (!drop.mesh.visible) return

      const cycle = drop.age % SWEAT_CYCLE
      const x = x0 * drop.side
      let y = yTop
      let z = surfaceZ(yTop)
      let scale = 1
      let opacity = 1
      if (cycle < SWEAT_GROW) {
        scale = easeOutCubic(cycle / SWEAT_GROW)
      } else if (cycle < SWEAT_GROW + SWEAT_SLIDE) {
        const s = (cycle - SWEAT_GROW) / SWEAT_SLIDE
        y = yTop + (yBottom - yTop) * s * s // speeds up as it runs down
        z = surfaceZ(y)
      } else {
        const tau = cycle - SWEAT_GROW - SWEAT_SLIDE
        const f = tau / SWEAT_FALL
        y = yBottom - slideSpeed * tau - 0.5 * SWEAT_GRAVITY * tau * tau
        z = surfaceZ(yBottom) + 0.2 * f // drifts towards the camera, clear of the arms
        opacity = 1 - easeInOut(Math.min(Math.max((f - 0.6) / 0.4, 0), 1))
      }
      // Sit just off the head while it is on the head.
      const onHead = cycle < SWEAT_GROW + SWEAT_SLIDE
      const lift = onHead ? 0.015 / HEAD_RADIUS : 0
      drop.mesh.position.set(x + x * lift, y + (y - HEAD_Y) * lift, z + z * lift)
      drop.mesh.scale.setScalar(Math.max(SWEAT_SIZE * scale, 0.0001))
      drop.material.opacity = opacity
    })
  }

  /** Start (or restart) drawing the gallows from nothing. */
  private drawGallows(): void {
    for (const part of this.gallowsParts) this.reveal(part, part.startDelay)
  }

  /** Seconds until the last gallows piece has finished drawing. */
  private gallowsRemaining(): number {
    let remaining = 0
    for (const part of this.gallowsParts) {
      remaining = Math.max(remaining, part.wait + (1 - part.progress) * part.seconds)
    }
    return remaining
  }

  /** Begin drawing a part after `delay` seconds; people who prefer less motion see it at once. */
  private reveal(part: Part, delay: number): void {
    part.shown = true
    if (reducedMotion()) {
      part.wait = 0
      part.progress = 1
      part.object.visible = true
      part.object.scale.setScalar(1)
      return
    }
    part.wait = delay
    part.progress = 0
    part.object.visible = false
  }

  setColors(palette: Palette): void {
    this.palette = palette
    this.gallowsMaterial.color.set(palette.gallows)
    this.applyBodyColor()
  }

  private applyBodyColor(): void {
    const skin = this.outcome === 'lost' ? this.palette.danger : this.palette.fg
    this.bodyMaterial.color.set(skin)
    this.updateFace(skin)
  }

  /** Redraw the face texture, but only when its mood or colours actually changed. */
  private updateFace(skin: string): void {
    const mood: Mood =
      this.outcome === 'won' ? 'happy' : this.outcome === 'lost' ? 'dead' : moodForWrong(this.wrong)
    const key = `${mood}|${skin}|${this.palette.bg}`
    if (key === this.faceKey) return
    this.faceKey = key
    const ctx = this.faceCanvas.getContext('2d')
    if (!ctx) return
    drawFace(ctx, mood, skin, this.palette.bg)
    this.faceTexture.needsUpdate = true
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.container
    if (w === 0 || h === 0) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  /** Move one part along its reveal by `dt` seconds. */
  private advance(part: Part, dt: number): void {
    if (!part.shown || part.progress >= 1) return
    if (part.wait > 0) {
      part.wait -= dt
      return
    }
    part.progress = Math.min(part.progress + dt / part.seconds, 1)
    part.object.visible = true
    if (part.kind === 'pop') {
      part.object.scale.setScalar(Math.max(easeOutBack(part.progress), 0.001))
    } else {
      // Drawn along its length from the pivot; the other axes stay full size.
      part.object.scale.set(1, Math.max(easeOutCubic(part.progress), 0.001), 1)
    }
  }

  private loop = (): void => {
    this.frame = requestAnimationFrame(this.loop)
    this.timer.update()
    const dt = Math.min(this.timer.getDelta(), 0.1)
    const t = this.timer.getElapsed()

    // Draw the gallows and any newly earned body parts.
    for (const part of this.gallowsParts) this.advance(part, dt)
    for (const part of this.parts) this.advance(part, dt)

    // Idle sway, plus one full spin of the gallows when the round is won.
    let spin = 0
    if (this.spinSeconds < 1.4) {
      this.spinSeconds += dt
      spin = easeInOut(Math.min(this.spinSeconds / 1.4, 1)) * Math.PI * 2
    }
    this.gallows.rotation.y = Math.sin(t * 0.5) * 0.1 + spin

    // The figure swings after a loss, and eases back to rest otherwise.
    const swingTarget = this.outcome === 'lost' ? 0.22 : 0
    this.swing += (swingTarget - this.swing) * Math.min(dt * 3, 1)
    this.figure.rotation.z = Math.sin(t * 2.4) * this.swing

    if (this.sweating) this.updateSweat(dt)

    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  dispose(): void {
    cancelAnimationFrame(this.frame)
    this.controls.dispose()
    this.renderer.dispose()
  }
}
