// Read the renderer's own non-interlaced, 8-bit RGB(A) captures in integration
// tests. No external image tool or desktop capture is needed on CI.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'

function paeth(a, b, c) {
  const x = Math.abs(b - c), y = Math.abs(a - c), z = Math.abs(a + b - 2 * c)
  return x <= y && x <= z ? a : y <= z ? b : c
}

function rows(file, visit) {
  const png = fs.readFileSync(file)
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20)
  const channels = png[25] === 6 ? 4 : 3
  assert.ok(width * height <= 16_777_216 && width > 0 && height > 0)
  assert.ok(png[24] === 8 && [2,6].includes(png[25]) && png[28] === 0)
  const parts = []
  for (let p = 8; p + 12 <= png.length;) {
    const n = png.readUInt32BE(p)
    if (png.toString('ascii', p + 4, p + 8) === 'IDAT') parts.push(png.subarray(p + 8, p + 8 + n))
    p += n + 12
  }
  const stride = width * channels, size = height * (stride + 1)
  const raw = inflateSync(Buffer.concat(parts), {maxOutputLength: size})
  assert.equal(raw.length, size)
  const row = Buffer.alloc(stride)
  const prev = Buffer.alloc(stride)
  let offset = 0
  for (let y = 0; y < height; y++) {
    const filter = raw[offset++]
    assert.ok(filter <= 4)
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? row[i - channels] : 0
      const b = prev[i], c = i >= channels ? prev[i - channels] : 0
      const delta = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b :
        filter === 3 ? (a + b) >> 1 : paeth(a, b, c)
      row[i] = raw[offset++] + delta
    }
    visit(y, row, channels, width, height)
    row.copy(prev)
  }
  return {width, height}
}

export function measureFrame(file, area = [0.2, 0.26, 0.8, 0.7]) {
  let luma = 0, pixels = 0, red = 0, green = 0
  const {width, height} = rows(file, (y, row, channels, width, height) => {
    if (y >= area[1] * height && y < area[3] * height) {
      for (let x = Math.ceil(area[0] * width); x < area[2] * width; x++) {
        const i = channels * x, r = row[i], g = row[i+1], b = row[i+2]
        luma += 0.2126 * r + 0.7152 * g + 0.0722 * b
        if (r > 60 && r > g * 1.8 && r > b * 1.5) red++
        if (g > 60 && g > r * 1.25 && g > b * 1.5) green++
        pixels++
      }
    }
  })
  assert.ok(pixels)
  return {width, height, pixels, red, green, luma: Math.round(luma / pixels * 10) / 10}
}

// Ignore naturally moving pixels (clouds, mobs, water). Only compare pixels
// stable between the two controls bracketing the optimized frame.
export function compareTerrain(before, test, after) {
  function rgb(file) {
    let dst
    const size = rows(file, (y, row, channels, w, h) => {
      dst ??= Buffer.alloc(w * h * 3)
      if (channels === 3) row.copy(dst, y*w*3)
      else for (let x = 0; x < w; x++) {
        const d = (y*w+x)*3, s = x*4
        dst[d] = row[s]
        dst[d+1] = row[s+1]
        dst[d+2] = row[s+2]
      }
    })
    return {dst, size}
  }
  const [a,b,c] = [before,test,after].map(rgb)
  assert.deepEqual(a.size,b.size)
  assert.deepEqual(a.size,c.size)
  let stable = 0, changed = 0
  for (let i=0; i<a.dst.length; i+=3) {
    const delta = other => Math.max(Math.abs(a.dst[i] - other[i]),
      Math.abs(a.dst[i+1] - other[i+1]),Math.abs(a.dst[i+2] - other[i+2]))
    if (delta(c.dst) > 3) continue
    stable++
    if (delta(b.dst) > 22) changed++
  }
  return {stable, changed, total: a.dst.length / 3}
}
