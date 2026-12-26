// The head's face, drawn on a canvas and wrapped around the sphere as a texture.
// It gets more worried with each wrong guess.

export type Mood = 'happy' | 'calm' | 'uneasy' | 'worried' | 'scared' | 'panic' | 'dead'

export const FACE_WIDTH = 1024
export const FACE_HEIGHT = 512

// three.js maps u = 0.25 of an equirectangular texture to the sphere's +z side,
// which is the side that faces the camera, so the face is centred there.
const CX = FACE_WIDTH * 0.25
const CY = FACE_HEIGHT * 0.5
const EYE_DX = 52
const EYE_Y = CY - 22
const MOUTH_Y = CY + 58

/** Mood for a round in progress, by number of wrong guesses (1 to 6). */
export function moodForWrong(wrong: number): Mood {
  const moods: Mood[] = ['calm', 'calm', 'uneasy', 'worried', 'scared', 'panic', 'dead']
  return moods[Math.min(Math.max(wrong, 0), 6)] ?? 'calm'
}

/** Draw the whole texture: a flat `skin` colour with the `ink` features on it. */
export function drawFace(ctx: CanvasRenderingContext2D, mood: Mood, skin: string, ink: string): void {
  ctx.fillStyle = skin
  ctx.fillRect(0, 0, FACE_WIDTH, FACE_HEIGHT)
  ctx.strokeStyle = ink
  ctx.fillStyle = ink
  ctx.lineWidth = 9
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const eyes = (draw: (x: number, side: -1 | 1) => void) => {
    draw(CX - EYE_DX, -1)
    draw(CX + EYE_DX, 1)
  }
  const dot = (x: number, y: number, r: number) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const ring = (x: number, r: number, pupil: number) => {
    ctx.beginPath()
    ctx.arc(x, EYE_Y, r, 0, Math.PI * 2)
    ctx.stroke()
    dot(x, EYE_Y, pupil)
  }
  /** Eyebrow: a positive `tilt` raises the inner end (worried); negative lowers it (angry). */
  const brow = (x: number, side: -1 | 1, lift: number, tilt: number) => {
    const y = EYE_Y - lift
    ctx.beginPath()
    ctx.moveTo(x + 24 * side, y + tilt * 0.2) // outer end
    ctx.lineTo(x - 24 * side, y - tilt) // inner end, towards the nose
    ctx.stroke()
  }
  const mouthCurve = (halfWidth: number, bend: number) => {
    ctx.beginPath()
    ctx.moveTo(CX - halfWidth, MOUTH_Y)
    ctx.quadraticCurveTo(CX, MOUTH_Y + bend, CX + halfWidth, MOUTH_Y)
    ctx.stroke()
  }
  const openMouth = (rx: number, ry: number) => {
    ctx.beginPath()
    ctx.ellipse(CX, MOUTH_Y + ry * 0.4, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  switch (mood) {
    case 'happy':
      // ^ ^ eyes and a big smile.
      eyes((x) => {
        ctx.beginPath()
        ctx.arc(x, EYE_Y + 10, 20, Math.PI * 1.1, Math.PI * 1.9)
        ctx.stroke()
      })
      mouthCurve(52, 70)
      break
    case 'calm':
      eyes((x) => dot(x, EYE_Y, 10))
      mouthCurve(34, 24)
      break
    case 'uneasy':
      eyes((x, s) => {
        dot(x, EYE_Y, 11)
        brow(x, s, 36, 6)
      })
      mouthCurve(30, 0)
      break
    case 'worried':
      eyes((x, s) => {
        dot(x, EYE_Y, 13)
        brow(x, s, 40, 14)
      })
      mouthCurve(34, -26)
      break
    case 'scared':
      eyes((x, s) => {
        ring(x, 22, 8)
        brow(x, s, 48, 18)
      })
      openMouth(20, 24)
      break
    case 'panic':
      eyes((x, s) => {
        ring(x, 28, 5)
        brow(x, s, 58, 22)
      })
      openMouth(30, 40)
      // A sweat drop.
      ctx.beginPath()
      ctx.moveTo(CX + 112, EYE_Y - 40)
      ctx.quadraticCurveTo(CX + 134, EYE_Y - 4, CX + 112, EYE_Y + 8)
      ctx.quadraticCurveTo(CX + 90, EYE_Y - 4, CX + 112, EYE_Y - 40)
      ctx.fill()
      break
    case 'dead':
      // X eyes and a limp mouth.
      eyes((x) => {
        ctx.beginPath()
        ctx.moveTo(x - 18, EYE_Y - 18)
        ctx.lineTo(x + 18, EYE_Y + 18)
        ctx.moveTo(x + 18, EYE_Y - 18)
        ctx.lineTo(x - 18, EYE_Y + 18)
        ctx.stroke()
      })
      ctx.beginPath()
      ctx.moveTo(CX - 36, MOUTH_Y + 6)
      ctx.lineTo(CX - 18, MOUTH_Y - 4)
      ctx.lineTo(CX, MOUTH_Y + 6)
      ctx.lineTo(CX + 18, MOUTH_Y - 4)
      ctx.lineTo(CX + 36, MOUTH_Y + 6)
      ctx.stroke()
      break
  }
}
