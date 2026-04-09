import type { Geometry } from './geometries';
import { TriangleClipper, type Vec3 } from './triangle-clipper';

type Vec4 = [number, number, number, number];

export class BarycentricRasterizer {
  private readonly ctx: CanvasRenderingContext2D;
  private depth: Float32Array = new Float32Array(1);

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo crear contexto 2D para raster manual');
    this.ctx = ctx;
  }

  resizeTo(width: number, height: number) {
    this.canvas.width = Math.max(1, Math.floor(width));
    this.canvas.height = Math.max(1, Math.floor(height));
    this.depth = new Float32Array(this.canvas.width * this.canvas.height);
  }

  render(params: {
    geometry: Geometry;
    model: Float32Array;
    view: Float32Array;
    proj: Float32Array;
    near: number;
    color: [number, number, number, number];
  }) {
    const width = this.canvas.width;
    const height = this.canvas.height;
    if (width <= 0 || height <= 0) return;

    const image = this.ctx.createImageData(width, height);
    this.depth.fill(Number.POSITIVE_INFINITY);

    const mvp = this.mulMat4(params.proj, this.mulMat4(params.view, params.model));
    const viewPos = this.transformToViewPositions(params.geometry.vertices, params.model, params.view);

    for (let i = 0; i < params.geometry.indices.length; i += 3) {
      const ia = params.geometry.indices[i];
      const ib = params.geometry.indices[i + 1];
      const ic = params.geometry.indices[i + 2];

      const triView: Vec3[] = [
        [viewPos[ia * 3], viewPos[ia * 3 + 1], viewPos[ia * 3 + 2]],
        [viewPos[ib * 3], viewPos[ib * 3 + 1], viewPos[ib * 3 + 2]],
        [viewPos[ic * 3], viewPos[ic * 3 + 1], viewPos[ic * 3 + 2]],
      ];

      const clipped = TriangleClipper.clipAgainstNearPlane(triView, params.near);
      if (clipped.length < 3) continue;

      for (let t = 1; t < clipped.length - 1; t++) {
        const a = clipped[0];
        const b = clipped[t];
        const c = clipped[t + 1];
        this.rasterTriangle(image.data, width, height, mvp, a, b, c, params.color);
      }
    }

    this.ctx.putImageData(image, 0, 0);
  }

  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private transformToViewPositions(vertices: Float32Array, model: Float32Array, view: Float32Array): Float32Array {
    const out = new Float32Array(vertices.length);
    const mv = this.mulMat4(view, model);
    for (let i = 0; i < vertices.length; i += 3) {
      const p = this.mulMat4Vec4(mv, [vertices[i], vertices[i + 1], vertices[i + 2], 1]);
      out[i] = p[0];
      out[i + 1] = p[1];
      out[i + 2] = p[2];
    }
    return out;
  }

  private rasterTriangle(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
    mvp: Float32Array,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    color: [number, number, number, number]
  ) {
    const pa = this.project(mvp, a, width, height);
    const pb = this.project(mvp, b, width, height);
    const pc = this.project(mvp, c, width, height);
    if (!pa || !pb || !pc) return;

    const minX = Math.max(0, Math.floor(Math.min(pa.x, pb.x, pc.x)));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(pa.x, pb.x, pc.x)));
    const minY = Math.max(0, Math.floor(Math.min(pa.y, pb.y, pc.y)));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(pa.y, pb.y, pc.y)));

    const denom = (pb.y - pc.y) * (pa.x - pc.x) + (pc.x - pb.x) * (pa.y - pc.y);
    if (Math.abs(denom) < 1e-8) return;

    const r = Math.round(color[0] * 255);
    const g = Math.round(color[1] * 255);
    const bCol = Math.round(color[2] * 255);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;

        const w0 = ((pb.y - pc.y) * (px - pc.x) + (pc.x - pb.x) * (py - pc.y)) / denom;
        const w1 = ((pc.y - pa.y) * (px - pc.x) + (pa.x - pc.x) * (py - pc.y)) / denom;
        const w2 = 1 - w0 - w1;

        if (w0 < 0 || w1 < 0 || w2 < 0) continue;

        const z = w0 * pa.z + w1 * pb.z + w2 * pc.z;
        const idx = y * width + x;
        if (z >= this.depth[idx]) continue;
        this.depth[idx] = z;

        const o = idx * 4;
        pixels[o] = r;
        pixels[o + 1] = g;
        pixels[o + 2] = bCol;
        pixels[o + 3] = 255;
      }
    }
  }

  private project(mvp: Float32Array, p: Vec3, width: number, height: number): { x: number; y: number; z: number } | null {
    const clip = this.mulMat4Vec4(mvp, [p[0], p[1], p[2], 1]);
    if (clip[3] <= 1e-6) return null;

    const ndcX = clip[0] / clip[3];
    const ndcY = clip[1] / clip[3];
    const ndcZ = clip[2] / clip[3];

    const x = (ndcX * 0.5 + 0.5) * width;
    const y = (1 - (ndcY * 0.5 + 0.5)) * height;
    const z = ndcZ * 0.5 + 0.5;

    return { x, y, z };
  }

  private mulMat4Vec4(m: Float32Array, v: Vec4): Vec4 {
    return [
      m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12] * v[3],
      m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13] * v[3],
      m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14] * v[3],
      m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15] * v[3],
    ];
  }

  private mulMat4(a: Float32Array, b: Float32Array): Float32Array {
    const m = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        m[col * 4 + row] =
          a[0 * 4 + row] * b[col * 4 + 0] +
          a[1 * 4 + row] * b[col * 4 + 1] +
          a[2 * 4 + row] * b[col * 4 + 2] +
          a[3 * 4 + row] * b[col * 4 + 3];
      }
    }
    return m;
  }
}
