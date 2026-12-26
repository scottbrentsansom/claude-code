import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Palette } from './theme'
import { drawFace, moodForWrong, FACE_WIDTH, FACE_HEIGHT, type Mood } from './face'

export type Outcome = 'playing' | 'won' | 'lost'

interface Part {
  object: THREE.Object3D
  /** 0 = hidden, 1 = fully popped in. */
  progress: number
  shown: boolean
}

const POP_SECONDS = 0.4

// Overshoots slightly past 1 before settling, so new body parts "pop" in.
function easeOutBack(t: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

/** A capsule between two points, used for the body's limbs and the torso. */
function limb(from: THREE.Vector3, to: THREE.Vector3, radius: number, material: THREE.Material): THREE.Mesh {
  const dir = to.clone().sub(from)
  const length = dir.length()
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(length - 2 * radius, 0.01), 6, 14), material)
  mesh.position.copy(from).add(to).multiplyScalar(0.5)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  return mesh
}

/**
 * The 3D gallows and hanged figure. The figure is built from six parts (head,
 * torso, two arms, two legs) revealed one per wrong guess. Drag to orbit.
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
  private readonly parts: Part[] = []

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
    this.scene.add(this.gallows)
    this.setColors(this.palette)

    new ResizeObserver(() => this.resize()).observe(container)
    this.resize()
    this.loop()
  }

  private buildGallows(): void {
    const m = this.gallowsMaterial
    const box = (w: number, h: number, d: number, x: number, y: number, z = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
      mesh.position.set(x, y, z)
      this.gallows.add(mesh)
    }
    box(4.2, 0.25, 2.4, 0, 0.125) // base
    box(0.28, 5, 0.28, -1.4, 2.5) // post
    box(2.6, 0.28, 0.28, -0.1, 5.0) // beam
    this.gallows.add(limb(new THREE.Vector3(-1.4, 3.7, 0), new THREE.Vector3(-0.3, 4.9, 0), 0.09, m)) // brace
    this.gallows.add(limb(new THREE.Vector3(0.9, 4.9, 0), new THREE.Vector3(0.9, 4.2, 0), 0.04, m)) // rope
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

    const objects = [
      head,
      limb(v(0, -0.9), v(0, -2.5), 0.15, m), // torso
      limb(v(0, -1.2), v(-0.85, -2.0), 0.09, m), // left arm
      limb(v(0, -1.2), v(0.85, -2.0), 0.09, m), // right arm
      limb(v(0, -2.5), v(-0.55, -3.6), 0.1, m), // left leg
      limb(v(0, -2.5), v(0.55, -3.6), 0.1, m), // right leg
    ]
    for (const object of objects) {
      object.visible = false
      this.figure.add(object)
      this.parts.push({ object, progress: 0, shown: false })
    }
  }

  /**
   * Reveal the first `wrong` body parts and hide the rest. A used hint (`hintLimb`) counts as one of the
   * wrong guesses but always takes a limb: the right leg (the last part) shows at once and the
   * wrong letters fill in the other parts in order.
   */
  setWrong(wrong: number, hintLimb = false): void {
    this.wrong = wrong
    const letters = wrong - (hintLimb ? 1 : 0)
    this.parts.forEach((part, i) => {
      if (i < letters || (hintLimb && i === this.parts.length - 1)) {
        part.shown = true
      } else {
        part.shown = false
        part.progress = 0
        part.object.visible = false
      }
    })
    this.applyBodyColor() // the face gets more worried with each wrong guess
  }

  /** A lost round makes the figure swing; a won round spins the gallows once. */
  setOutcome(outcome: Outcome): void {
    if (outcome === 'won' && this.outcome !== 'won') this.spinSeconds = 0
    if (outcome === 'playing') this.spinSeconds = Infinity
    this.outcome = outcome
    this.applyBodyColor()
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

  private loop = (): void => {
    this.frame = requestAnimationFrame(this.loop)
    this.timer.update()
    const dt = Math.min(this.timer.getDelta(), 0.1)
    const t = this.timer.getElapsed()

    // Pop newly revealed parts in.
    for (const part of this.parts) {
      if (!part.shown || part.progress >= 1) continue
      part.progress = Math.min(part.progress + dt / POP_SECONDS, 1)
      part.object.visible = true
      part.object.scale.setScalar(Math.max(easeOutBack(part.progress), 0.001))
    }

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

    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  dispose(): void {
    cancelAnimationFrame(this.frame)
    this.controls.dispose()
    this.renderer.dispose()
  }
}
