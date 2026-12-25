export interface PsdPreview {
  url: string
  width: number
  height: number
  documentWidth: number
  documentHeight: number
  source: "composite" | "thumbnail"
}

export interface PsdPreviewOptions {
  maxSide?: number
}

const MAX_PREVIEW_PIXELS = 40_000_000
const MAX_PLANAR_BYTES = 384 * 1024 * 1024
const MAX_CANVAS_SIDE = 16_384
const MAX_THUMBNAIL_SIDE = 4096

interface PsdHeader {
  version: 1 | 2
  channels: number
  width: number
  height: number
  depth: number
  colorMode: number
}

interface PsdThumbnail {
  format: number
  width: number
  height: number
  widthBytes: number
  bitsPerPixel: number
  dataStart: number
  dataSize: number
}

interface PsdDocument {
  header: PsdHeader
  palette: Uint8Array | null
  thumbnail: PsdThumbnail | null
  bodyOffset: number
}

interface RgbaImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

type ChannelTarget = "r" | "g" | "b" | "gray" | "indexed" | "alpha"

class PsdReader {
  readonly view: DataView
  offset: number

  constructor(
    readonly bytes: Uint8Array,
    offset = 0,
  ) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    this.offset = offset
  }

  private ensure(length: number) {
    if (length < 0 || this.offset + length > this.bytes.length) throw new Error("Unexpected end of PSD file")
  }

  u16(): number {
    this.ensure(2)
    const value = this.view.getUint16(this.offset, false)
    this.offset += 2
    return value
  }

  i16(): number {
    this.ensure(2)
    const value = this.view.getInt16(this.offset, false)
    this.offset += 2
    return value
  }

  u32(): number {
    this.ensure(4)
    const value = this.view.getUint32(this.offset, false)
    this.offset += 4
    return value
  }

  u64(): number {
    this.ensure(8)
    const high = this.view.getUint32(this.offset, false)
    const low = this.view.getUint32(this.offset + 4, false)
    this.offset += 8
    const value = high * 0x1_0000_0000 + low
    if (!Number.isSafeInteger(value)) throw new Error("PSD section is too large")
    return value
  }

  skip(length: number) {
    this.ensure(length)
    this.offset += length
  }

  sub(length: number): Uint8Array {
    this.ensure(length)
    const value = this.bytes.subarray(this.offset, this.offset + length)
    this.offset += length
    return value
  }
}

function readPsdHeader(reader: PsdReader): PsdHeader {
  const signature = reader.sub(4)
  if (signature[0] !== 0x38 || signature[1] !== 0x42 || signature[2] !== 0x50 || signature[3] !== 0x53) {
    throw new Error("Not a PSD file")
  }
  const version = reader.u16()
  if (version !== 1 && version !== 2) throw new Error(`Unsupported PSD version: ${version}`)
  reader.skip(6)
  const channels = reader.u16()
  const height = reader.u32()
  const width = reader.u32()
  const depth = reader.u16()
  const colorMode = reader.u16()
  if (channels < 1 || channels > 56) throw new Error(`Invalid PSD channel count: ${channels}`)
  if (width < 1 || width > 300_000 || height < 1 || height > 300_000) throw new Error(`Invalid PSD dimensions: ${width}x${height}`)
  return { version, channels, width, height, depth, colorMode }
}

function readThumbnailDescriptor(bytes: Uint8Array, view: DataView, offset: number, size: number): PsdThumbnail | null {
  if (size < 28) return null
  const format = view.getUint32(offset, false)
  const width = view.getUint32(offset + 4, false)
  const height = view.getUint32(offset + 8, false)
  const widthBytes = view.getUint32(offset + 12, false)
  const compressedSize = view.getUint32(offset + 20, false)
  const bitsPerPixel = view.getUint16(offset + 24, false)
  if (width < 1 || height < 1 || width > MAX_THUMBNAIL_SIDE || height > MAX_THUMBNAIL_SIDE) return null
  const available = size - 28
  let dataSize: number
  if (format === 1) {
    dataSize = compressedSize > 0 ? Math.min(compressedSize, available) : available
  } else if (format === 0) {
    if (bitsPerPixel !== 24 || widthBytes < width * 3) return null
    const required = widthBytes * height
    if (required > available) return null
    dataSize = required
  } else {
    return null
  }
  if (dataSize < 1 || offset + 28 + dataSize > bytes.length) return null
  return { format, width, height, widthBytes, bitsPerPixel, dataStart: offset + 28, dataSize }
}

function findThumbnail(bytes: Uint8Array, start: number, end: number): PsdThumbnail | null {
  const limit = Math.min(end, bytes.length)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let position = start
  let preferred: PsdThumbnail | null = null
  let fallback: PsdThumbnail | null = null
  while (position + 12 <= limit) {
    if (bytes[position] !== 0x38 || bytes[position + 1] !== 0x42 || bytes[position + 2] !== 0x49 || bytes[position + 3] !== 0x4d) break
    position += 4
    const id = view.getUint16(position, false)
    position += 2
    const nameLength = bytes[position]
    position += 1
    if (position + nameLength > limit) break
    position += nameLength
    if ((1 + nameLength) % 2 !== 0) position += 1
    if (position + 4 > limit) break
    const size = view.getUint32(position, false)
    position += 4
    if (position + size > limit) break
    if ((id === 1036 || id === 1033) && size >= 28) {
      const thumbnail = readThumbnailDescriptor(bytes, view, position, size)
      if (thumbnail) {
        if (id === 1036) preferred = thumbnail
        else if (!fallback) fallback = thumbnail
      }
    }
    position += size
    if (size % 2 === 1) position += 1
  }
  return preferred ?? fallback
}

function parsePsdDocument(bytes: Uint8Array): PsdDocument {
  const reader = new PsdReader(bytes)
  const header = readPsdHeader(reader)
  const colorModeLength = reader.u32()
  const colorModeStart = reader.offset
  reader.skip(colorModeLength)
  let palette: Uint8Array | null = null
  if (header.colorMode === 2) {
    if (colorModeLength < 768) throw new Error("Indexed PSD has no color palette")
    palette = bytes.subarray(colorModeStart, colorModeStart + 768)
  }
  const resourcesLength = reader.u32()
  const resourcesStart = reader.offset
  reader.skip(resourcesLength)
  const thumbnail = findThumbnail(bytes, resourcesStart, resourcesStart + resourcesLength)
  return { header, palette, thumbnail, bodyOffset: reader.offset }
}

export function readPsdDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  try {
    const header = readPsdHeader(new PsdReader(bytes))
    return { width: header.width, height: header.height }
  } catch {
    return null
  }
}

function decodePackBits(source: Uint8Array, target: Uint8Array): number {
  let src = 0
  let dst = 0
  while (src < source.length) {
    const header = (source[src++] << 24) >> 24
    if (header >= 0) {
      const count = header + 1
      if (src + count > source.length || dst + count > target.length) throw new Error("Invalid PSD RLE data")
      target.set(source.subarray(src, src + count), dst)
      src += count
      dst += count
    } else if (header !== -128) {
      const count = 1 - header
      if (src >= source.length || dst + count > target.length) throw new Error("Invalid PSD RLE data")
      target.fill(source[src++], dst, dst + count)
      dst += count
    }
  }
  return dst
}

function writeSampleRow(
  out: Uint8ClampedArray,
  palette: Uint8Array | null,
  width: number,
  rowIndex: number,
  row: Uint8Array,
  target: ChannelTarget,
  depth: 8 | 16,
) {
  const base = rowIndex * width * 4
  const stride = depth === 16 ? 2 : 1
  switch (target) {
    case "r":
      for (let x = 0, src = 0, dst = base; x < width; x++, src += stride, dst += 4) out[dst] = row[src]
      break
    case "g":
      for (let x = 0, src = 0, dst = base; x < width; x++, src += stride, dst += 4) out[dst + 1] = row[src]
      break
    case "b":
      for (let x = 0, src = 0, dst = base; x < width; x++, src += stride, dst += 4) out[dst + 2] = row[src]
      break
    case "alpha":
      for (let x = 0, src = 0, dst = base; x < width; x++, src += stride, dst += 4) out[dst + 3] = row[src]
      break
    case "gray":
      for (let x = 0, src = 0, dst = base; x < width; x++, src += stride, dst += 4) {
        const value = row[src]
        out[dst] = value
        out[dst + 1] = value
        out[dst + 2] = value
      }
      break
    case "indexed":
      if (!palette) throw new Error("Indexed PSD has no color palette")
      for (let x = 0, src = 0, dst = base; x < width; x++, src += stride, dst += 4) {
        const index = row[src]
        out[dst] = palette[index]
        out[dst + 1] = palette[index + 256]
        out[dst + 2] = palette[index + 512]
      }
      break
  }
}

function buildChannelTargets(header: PsdHeader, mergedAlpha: boolean | null): Array<ChannelTarget | null> {
  const targets: Array<ChannelTarget | null> = new Array(header.channels).fill(null)
  const { colorMode, channels } = header
  if (colorMode === 3) {
    if (channels < 3) throw new Error("RGB PSD has fewer than 3 channels")
    targets[0] = "r"
    targets[1] = "g"
    targets[2] = "b"
    if (channels > 3 && mergedAlpha !== false) targets[3] = "alpha"
  } else if (colorMode === 1) {
    targets[0] = "gray"
    if (channels > 1 && mergedAlpha !== false) targets[1] = "alpha"
  } else if (colorMode === 2) {
    targets[0] = "indexed"
    if (channels > 1 && mergedAlpha !== false) targets[1] = "alpha"
  } else {
    throw new Error(`Unsupported PSD color mode: ${colorMode}`)
  }
  return targets
}

function undoPrediction(
  data: Uint8Array,
  channels: number,
  height: number,
  width: number,
  rowBytes: number,
  depth: 8 | 16,
  targets: Array<ChannelTarget | null>,
) {
  const planeBytes = height * rowBytes
  for (let channel = 0; channel < channels; channel++) {
    if (!targets[channel]) continue
    const planeStart = channel * planeBytes
    for (let y = 0; y < height; y++) {
      const rowStart = planeStart + y * rowBytes
      if (depth === 8) {
        for (let i = rowStart + 1; i < rowStart + rowBytes; i++) data[i] = (data[i] + data[i - 1]) & 0xff
      } else {
        for (let x = 1; x < width; x++) {
          const at = rowStart + x * 2
          const previous = (data[at - 2] << 8) | data[at - 1]
          const value = (((data[at] << 8) | data[at + 1]) + previous) & 0xffff
          data[at] = value >>> 8
          data[at + 1] = value & 0xff
        }
      }
    }
  }
}

async function inflateZlib(compressed: Uint8Array, expected: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") throw new Error("ZIP-compressed PSD previews are not supported in this environment")
  const stream = new Blob([compressed as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"))
  const reader = stream.getReader()
  const data = new Uint8Array(expected)
  let offset = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value || value.length === 0) continue
      if (offset + value.length > expected) {
        await reader.cancel()
        throw new Error("PSD ZIP image data is larger than expected")
      }
      data.set(value, offset)
      offset += value.length
    }
  } finally {
    reader.releaseLock()
  }
  if (offset < expected) throw new Error("PSD ZIP image data is truncated")
  return data
}

async function decodeComposite(bytes: Uint8Array, doc: PsdDocument): Promise<RgbaImage> {
  const { header, palette, bodyOffset } = doc
  const { version, channels, width, height, depth, colorMode } = header
  if (depth !== 8 && depth !== 16) throw new Error(`Unsupported PSD bit depth: ${depth}`)
  if (colorMode !== 1 && colorMode !== 2 && colorMode !== 3) throw new Error(`Unsupported PSD color mode: ${colorMode}`)
  const pixels = width * height
  if (pixels > MAX_PREVIEW_PIXELS) throw new Error("PSD preview is too large")

  const psb = version === 2
  const reader = new PsdReader(bytes, bodyOffset)
  const layerMaskLength = psb ? reader.u64() : reader.u32()
  let mergedAlpha: boolean | null = null
  if (layerMaskLength > 0) {
    const layerMaskEnd = reader.offset + layerMaskLength
    if (layerMaskEnd > bytes.length) throw new Error("Invalid PSD layer section")
    try {
      const layerInfoLength = psb ? reader.u64() : reader.u32()
      if (layerInfoLength >= 2 && reader.offset + 2 <= layerMaskEnd) {
        mergedAlpha = reader.i16() < 0
      }
    } catch {
      mergedAlpha = null
    }
    reader.offset = layerMaskEnd
  }

  const compression = reader.u16()
  const dataStart = reader.offset
  const targets = buildChannelTargets(header, mergedAlpha)
  const out = new Uint8ClampedArray(pixels * 4)
  out.fill(255)
  const rowBytes = width * (depth === 16 ? 2 : 1)
  const planeBytes = height * rowBytes

  const scatter = (data: Uint8Array, baseOffset: number) => {
    for (let channel = 0; channel < channels; channel++) {
      const target = targets[channel]
      if (!target) continue
      const channelStart = baseOffset + channel * planeBytes
      for (let y = 0; y < height; y++) {
        const rowStart = channelStart + y * rowBytes
        writeSampleRow(out, palette, width, y, data.subarray(rowStart, rowStart + rowBytes), target, depth)
      }
    }
  }

  if (compression === 0) {
    if (bytes.length - dataStart < channels * planeBytes) throw new Error("Truncated PSD image data")
    scatter(bytes, dataStart)
  } else if (compression === 1) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const countSize = psb ? 4 : 2
    const rowCount = channels * height
    const tableBytes = rowCount * countSize
    if (bytes.length - dataStart < tableBytes) throw new Error("Truncated PSD RLE table")
    const payloadStart = dataStart + tableBytes
    const payloadLength = bytes.length - payloadStart
    let tablePos = dataStart
    let total = 0
    for (let i = 0; i < rowCount; i++) {
      total += countSize === 4 ? view.getUint32(tablePos, false) : view.getUint16(tablePos, false)
      if (total > payloadLength) throw new Error("Truncated PSD RLE data")
      tablePos += countSize
    }
    const scratch = new Uint8Array(rowBytes)
    let countPos = dataStart
    let dataPos = payloadStart
    for (let channel = 0; channel < channels; channel++) {
      const target = targets[channel]
      for (let y = 0; y < height; y++) {
        const rowLength = countSize === 4 ? view.getUint32(countPos, false) : view.getUint16(countPos, false)
        countPos += countSize
        const rowData = bytes.subarray(dataPos, dataPos + rowLength)
        dataPos += rowLength
        if (!target) continue
        const decoded = decodePackBits(rowData, scratch)
        if (decoded !== rowBytes) throw new Error("Invalid PSD RLE row")
        writeSampleRow(out, palette, width, y, scratch, target, depth)
      }
    }
  } else if (compression === 2 || compression === 3) {
    const totalBytes = channels * planeBytes
    if (totalBytes > MAX_PLANAR_BYTES) throw new Error("PSD image data is too large to preview")
    const planar = await inflateZlib(bytes.subarray(dataStart), totalBytes)
    if (compression === 3) undoPrediction(planar, channels, height, width, rowBytes, depth, targets)
    scatter(planar, 0)
  } else {
    throw new Error(`Unsupported PSD compression: ${compression}`)
  }

  return { width, height, data: out }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const { promise, resolve, reject } = Promise.withResolvers<Blob>()
  canvas.toBlob((blob) => {
    if (blob) resolve(blob)
    else reject(new Error("Failed to encode PSD preview"))
  }, "image/png")
  return promise
}

async function toCanvasSource(image: RgbaImage): Promise<CanvasImageSource> {
  const imageData = new ImageData(image.data, image.width, image.height)
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(imageData)
    } catch {
      // Fall back to drawing through a canvas below.
    }
  }
  const canvas = document.createElement("canvas")
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Canvas 2D context is unavailable")
  context.putImageData(imageData, 0, 0)
  return canvas
}

async function encodePng(image: RgbaImage, maxSide?: number): Promise<{ blob: Blob; width: number; height: number }> {
  const requestedLimit = maxSide && maxSide > 0 ? maxSide : Number.POSITIVE_INFINITY
  const limit = Math.min(requestedLimit, MAX_CANVAS_SIDE)
  const longest = Math.max(image.width, image.height)
  const scale = longest > limit ? limit / longest : 1
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Canvas 2D context is unavailable")
  if (width === image.width && height === image.height) {
    context.putImageData(new ImageData(image.data, image.width, image.height), 0, 0)
  } else {
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = "high"
    const source = await toCanvasSource(image)
    try {
      context.drawImage(source, 0, 0, width, height)
    } finally {
      if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) source.close()
    }
  }
  const blob = await canvasToBlob(canvas)
  return { blob, width, height }
}

async function thumbnailBlob(bytes: Uint8Array, thumbnail: PsdThumbnail): Promise<Blob | null> {
  const data = bytes.subarray(thumbnail.dataStart, thumbnail.dataStart + thumbnail.dataSize)
  if (thumbnail.format === 1) {
    return new Blob([data as unknown as BlobPart], { type: "image/jpeg" })
  }
  if (thumbnail.format === 0) {
    const { width, height, widthBytes } = thumbnail
    const pixels = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) {
      let src = y * widthBytes
      let dst = y * width * 4
      for (let x = 0; x < width; x++) {
        pixels[dst] = data[src]
        pixels[dst + 1] = data[src + 1]
        pixels[dst + 2] = data[src + 2]
        pixels[dst + 3] = 255
        src += 3
        dst += 4
      }
    }
    const encoded = await encodePng({ width, height, data: pixels })
    return encoded.blob
  }
  return null
}

export async function extractPsdThumbnailFromResources(resources: Uint8Array): Promise<Blob | null> {
  const thumbnail = findThumbnail(resources, 0, resources.length)
  if (!thumbnail) return null
  return thumbnailBlob(resources, thumbnail)
}

export async function extractPsdThumbnailBlob(bytes: Uint8Array): Promise<Blob | null> {
  try {
    const reader = new PsdReader(bytes)
    readPsdHeader(reader)
    const colorModeLength = reader.u32()
    reader.skip(colorModeLength)
    const resourcesLength = reader.u32()
    if (resourcesLength <= 0) return null
    const resources = reader.sub(resourcesLength)
    return await extractPsdThumbnailFromResources(resources)
  } catch {
    return null
  }
}

export async function decodePsdToPreview(bytes: Uint8Array, options?: PsdPreviewOptions): Promise<PsdPreview> {
  const doc = parsePsdDocument(bytes)
  try {
    const composite = await decodeComposite(bytes, doc)
    const encoded = await encodePng(composite, options?.maxSide)
    return {
      url: URL.createObjectURL(encoded.blob),
      width: encoded.width,
      height: encoded.height,
      documentWidth: doc.header.width,
      documentHeight: doc.header.height,
      source: "composite",
    }
  } catch (compositeError) {
    if (doc.thumbnail) {
      try {
        const blob = await thumbnailBlob(bytes, doc.thumbnail)
        if (blob) {
          return {
            url: URL.createObjectURL(blob),
            width: doc.thumbnail.width,
            height: doc.thumbnail.height,
            documentWidth: doc.header.width,
            documentHeight: doc.header.height,
            source: "thumbnail",
          }
        }
      } catch {
        // Report the composite error below.
      }
    }
    throw compositeError instanceof Error ? compositeError : new Error("Failed to decode PSD")
  }
}
