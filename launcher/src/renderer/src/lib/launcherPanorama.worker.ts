// Project only the player's local cube faces. The worker keeps decoding and
// PNG compression away from the launcher's input and animation thread.
export {}

const size = 1024
const side = 960
const height = 810

async function pixels(url: string): Promise<Uint8ClampedArray> {
  const prefix = 'data:image/png;base64,'
  if (!url.startsWith(prefix)) throw new Error('Unsupported panorama data')
  const raw = atob(url.slice(prefix.length))
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i)
  const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), {
    resizeWidth: size, resizeHeight: size, resizeQuality: 'high'
  })
  try {
    const canvas = new OffscreenCanvas(size, size)
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.drawImage(image, 0, 0)
    return ctx.getImageData(0, 0, size, size).data
  } finally { image.close() }
}

// A cylindrical strip wraps exactly once. Bilinear sampling avoids thousands
// of one-pixel drawImage calls, particularly expensive with software rendering.
function project(source: Uint8ClampedArray, out: ImageData, face: number) {
  for (let x = 0; x < side; x++) {
    const angle = ((x + .5) / side - .5) * Math.PI / 2
    const scale = size / Math.cos(angle)
    const u = (Math.tan(angle) + 1) * size / 2 - .5
    const left = Math.floor(u)
    const fx = u - left
    let dest = (face * side + x) * 4
    for (let y = 0; y < height; y++, dest += out.width * 4) {
      const v = size / 2 - .5 + (.65 * (y + .5) / height - .30) * scale
      const top = Math.floor(v)
      const fy = v - top
      const offset = (top * size + left) * 4
      for (let channel = 0; channel < 3; channel++) {
        const a = offset + channel, b = a + size * 4
        const first = source[a] + (source[a + 4] - source[a]) * fx
        const second = source[b] + (source[b + 4] - source[b]) * fx
        out.data[dest + channel] = first + (second - first) * fy
      }
      out.data[dest + 3] = 255
    }
  }
}

self.onmessage = async ({ data: faces }: MessageEvent<string[]>) => {
  try {
    const canvas = new OffscreenCanvas(side * 4, height)
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
    if (!ctx) throw new Error('Canvas unavailable')
    const strip = ctx.createImageData(canvas.width, height)
    // The launcher camera starts facing -Z.
    for (let n = 0; n < 4; n++) project(await pixels(faces[(n + 2) % 4]), strip, n)
    ctx.putImageData(strip, 0, 0)
    const png = await canvas.convertToBlob({ type: 'image/png' })
    const result = await png.arrayBuffer()
    self.postMessage(result, { transfer: [result] })
  } catch { self.postMessage(null) }
}
