export function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src.trim());
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader error: ' + gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Program error: ' + gl.getProgramInfoLog(p));
  const cache = new Map<string, WebGLUniformLocation | null>();
  const u = (name: string) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
    return cache.get(name)!;
  };
  return { p, u };
}
export type Program = ReturnType<typeof program>;

const INSTANCE_FLOATS = 11;

/** One shape drawn many times with a single draw call. Instance data is refilled each frame. */
export class Batch {
  count = 0;
  private data = new Float32Array(INSTANCE_FLOATS * 16);
  private vao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;
  private ibo: WebGLBuffer;
  private dirty = true;
  readonly vertices: number;

  constructor(private gl: WebGL2RenderingContext, mesh: ArrayLike<number>) {
    this.vertices = mesh.length / 10;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 3], [2, 4, 6]].forEach(([loc, size, off]) => {
      gl.enableVertexAttribArray(loc!);
      gl.vertexAttribPointer(loc!, size!, gl.FLOAT, false, 40, off! * 4);
    });
    this.ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ibo);
    [[3, 4, 0], [4, 4, 4], [5, 3, 8]].forEach(([loc, size, off]) => {
      gl.enableVertexAttribArray(loc!);
      gl.vertexAttribPointer(loc!, size!, gl.FLOAT, false, INSTANCE_FLOATS * 4, off! * 4);
      gl.vertexAttribDivisor(loc!, 1);
    });
    gl.bindVertexArray(null);
  }
  clear(): void { this.count = 0; this.dirty = true; }
  add(x: number, y: number, z: number, heading = 0, scale = 1, height = 1, tint: readonly number[] = [1, 1, 1], flash = 0, roll = 0): void {
    if ((this.count + 1) * INSTANCE_FLOATS > this.data.length) {
      const next = new Float32Array(this.data.length * 2); next.set(this.data); this.data = next;
    }
    this.data.set([x, y, z, heading, scale, height, flash, roll, tint[0]!, tint[1]!, tint[2]!], this.count++ * INSTANCE_FLOATS);
    this.dirty = true;
  }
  draw(): number {
    if (!this.count) return 0;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    if (this.dirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ibo);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.count * INSTANCE_FLOATS), gl.DYNAMIC_DRAW);
      this.dirty = false;
    }
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.vertices, this.count);
    return 1;
  }
  dispose(): void { this.gl.deleteBuffer(this.vbo); this.gl.deleteBuffer(this.ibo); this.gl.deleteVertexArray(this.vao); }
}
