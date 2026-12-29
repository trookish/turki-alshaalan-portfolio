/**
 * Draws a character grid with a single WebGL quad. The CPU only fills a tiny
 * (columns × rows) texture with brightness and tint; the GPU picks the glyphs, so a full-screen
 * ASCII frame costs one draw call however many characters are visible.
 */
const RAMP = ' .`:-=+*ox%#&@'

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`
const FRAG = `precision highp float;
uniform sampler2D grid, atlas;
uniform vec2 res, cells, cell;
uniform float count;
uniform vec3 c0, c1, c2;
void main(){
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 id = floor(px / cell);
  vec4 g = texture2D(grid, (id + 0.5) / cells);
  float level = floor(g.r * (count - 1.0) + 0.5);
  vec2 uv = fract(px / cell);
  float a = texture2D(atlas, vec2((level + uv.x) / count, uv.y)).a;
  vec3 col = g.g < 0.5 ? mix(c0, c1, g.g * 2.0) : mix(c1, c2, g.g * 2.0 - 1.0);
  float alpha = a * g.b;
  gl_FragColor = vec4(col * alpha, alpha);
}`

export type RGB = [number, number, number]

export class AsciiRenderer {
  cols = 1
  rows = 1
  /** RGBA per cell: brightness, tint (0..1 across the palette), opacity, unused. */
  grid: Uint8Array<ArrayBuffer> = new Uint8Array(4)
  private gl: WebGLRenderingContext
  private program: WebGLProgram
  private gridTex: WebGLTexture
  private atlasTex: WebGLTexture
  private u: Record<string, WebGLUniformLocation | null> = {}
  private canvas: HTMLCanvasElement

  static create(canvas: HTMLCanvasElement): AsciiRenderer | null {
    const gl = canvas.getContext('webgl', {
      alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'low-power',
    })
    if (!gl) return null
    try {
      return new AsciiRenderer(canvas, gl)
    } catch {
      return null
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGLRenderingContext) {
    this.canvas = canvas
    this.gl = gl
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
      return s
    }
    const program = gl.createProgram()!
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link')
    this.program = program
    gl.useProgram(program)
    for (const n of ['grid', 'atlas', 'res', 'cells', 'cell', 'count', 'c0', 'c1', 'c2']) this.u[n] = gl.getUniformLocation(program, n)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(program, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    this.gridTex = this.texture(0, gl.NEAREST)
    this.atlasTex = this.texture(1, gl.LINEAR)
    gl.uniform1i(this.u.grid, 0)
    gl.uniform1i(this.u.atlas, 1)
    gl.clearColor(0, 0, 0, 0)
  }

  private texture(unit: number, filter: number) {
    const { gl } = this
    const t = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }

  /** @param cellW CSS width of one character */
  resize(width: number, height: number, cellW: number, dpr: number) {
    const { gl, canvas } = this
    const cw = Math.max(4, Math.round(cellW * dpr))
    const ch = Math.round(cw * 1.8)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    this.cols = Math.ceil(canvas.width / cw)
    this.rows = Math.ceil(canvas.height / ch)
    this.grid = new Uint8Array(this.cols * this.rows * 4)

    const atlas = document.createElement('canvas')
    atlas.width = cw * RAMP.length
    atlas.height = ch
    const c = atlas.getContext('2d')!
    c.font = `600 ${Math.round(ch * 0.86)}px "JetBrains Mono", ui-monospace, Consolas, monospace`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#fff'
    for (let i = 0; i < RAMP.length; i++) {
      c.save()
      c.beginPath()
      c.rect(i * cw, 0, cw, ch)
      c.clip()
      c.fillText(RAMP[i], (i + 0.5) * cw, ch * 0.52)
      c.restore()
    }
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.gridTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.cols, this.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(this.u.res, canvas.width, canvas.height)
    gl.uniform2f(this.u.cells, this.cols, this.rows)
    gl.uniform2f(this.u.cell, cw, ch)
    gl.uniform1f(this.u.count, RAMP.length)
  }

  setPalette(colors: [RGB, RGB, RGB]) {
    colors.forEach((c, i) => this.gl.uniform3f(this.u[`c${i}`], c[0], c[1], c[2]))
  }

  draw() {
    const { gl } = this
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.cols, this.rows, gl.RGBA, gl.UNSIGNED_BYTE, this.grid)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose() {
    const { gl } = this
    gl.deleteTexture(this.gridTex)
    gl.deleteTexture(this.atlasTex)
    gl.deleteProgram(this.program)
  }
}
