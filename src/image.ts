// Screenshots: read their size, shrink them to a 540 px wide JPEG before upload (the server resizes to
// 540 px anyway, and a full-size PNG is most of the round trip), and tell whether two of them differ.
import { PNG } from 'pngjs'
import jpeg from 'jpeg-js'

export const WIDTH = 540

export interface Shot {
    /** base64 JPEG (or the original, if it could not be decoded) */
    image: string
    /** size of the image that is sent */
    width: number
    height: number
    /** width of the original screenshot */
    sourceWidth: number
    /** RGBA pixels of the sent image, for change detection */
    pixels?: Uint8Array
}

/** Width and height of a PNG or JPEG from its base64 data. */
export function imageSize(b64: string): { width: number, height: number } {
    const buf = Buffer.from(b64.slice(0, 64 * 1024), 'base64')
    if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
        return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
    }
    for (let i = 2; i < buf.length - 9;) { // JPEG: walk the markers to a SOFn frame
        const marker = buf[i + 1]
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
            return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) }
        }
        i += 2 + buf.readUInt16BE(i + 2)
    }
    throw new Error('Manina: unreadable screenshot')
}

function decode(b64: string): { width: number, height: number, data: Uint8Array } {
    const buf = Buffer.from(b64, 'base64')
    if (buf.readUInt32BE(0) === 0x89504e47) return PNG.sync.read(buf)
    return jpeg.decode(buf, { useTArray: true, formatAsRGBA: true })
}

/** The screenshot at most WIDTH wide as a JPEG; anything unreadable is sent as it was. */
export function shrink(b64: string): Shot {
    let src: { width: number, height: number, data: Uint8Array }
    try {
        src = decode(b64)
    } catch {
        const size = imageSize(b64)
        return { image: b64, ...size, sourceWidth: size.width }
    }
    if (src.width <= WIDTH) {
        return { image: b64, width: src.width, height: src.height, sourceWidth: src.width, pixels: src.data }
    }
    const w = WIDTH
    const h = Math.round(src.height * WIDTH / src.width)
    const out = Buffer.alloc(w * h * 4)
    const fx = src.width / w
    const fy = src.height / h
    for (let y = 0; y < h; y++) { // box filter
        const y0 = Math.floor(y * fy)
        const y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy))
        for (let x = 0; x < w; x++) {
            const x0 = Math.floor(x * fx)
            const x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx))
            let r = 0, g = 0, b = 0, n = 0
            for (let yy = y0; yy < y1; yy++) {
                let i = (yy * src.width + x0) * 4
                for (let xx = x0; xx < x1; xx++, i += 4) {
                    r += src.data[i]; g += src.data[i + 1]; b += src.data[i + 2]; n++
                }
            }
            const o = (y * w + x) * 4
            out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255
        }
    }
    const image = jpeg.encode({ data: out, width: w, height: h }, 85).data.toString('base64')
    return { image, width: w, height: h, sourceWidth: src.width, pixels: out }
}

/** Whether the screen changed between two shots: more than 0.5 % of pixels moved by more than 24 levels.
 * A clock ticking in the status bar stays under that. Undefined when either could not be decoded. */
export function changed(a?: Shot, b?: Shot): boolean | undefined {
    if (!a?.pixels || !b?.pixels) return undefined
    if (a.width !== b.width || a.height !== b.height) return true
    let diff = 0
    for (let i = 0; i < a.pixels.length; i += 4) {
        const d = Math.abs(a.pixels[i] - b.pixels[i]) + Math.abs(a.pixels[i + 1] - b.pixels[i + 1]) + Math.abs(a.pixels[i + 2] - b.pixels[i + 2])
        if (d > 24) diff++
    }
    return diff > (a.width * a.height) * 0.005
}
