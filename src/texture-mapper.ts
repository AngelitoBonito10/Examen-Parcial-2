export class TextureMapper {
  static hasUsefulUv(uvs: Float32Array): boolean {
    if (uvs.length === 0) return false;
    let minU = Number.POSITIVE_INFINITY;
    let maxU = Number.NEGATIVE_INFINITY;
    let minV = Number.POSITIVE_INFINITY;
    let maxV = Number.NEGATIVE_INFINITY;

    for (let i = 0; i < uvs.length; i += 2) {
      const u = uvs[i];
      const v = uvs[i + 1];
      if (!Number.isFinite(u) || !Number.isFinite(v)) return false;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    const spreadU = maxU - minU;
    const spreadV = maxV - minV;
    return spreadU > 1e-4 || spreadV > 1e-4;
  }

  static spherical(vertices: Float32Array): Float32Array {
    const out = new Float32Array((vertices.length / 3) * 2);
    for (let i = 0, j = 0; i < vertices.length; i += 3, j += 2) {
      const x = vertices[i];
      const y = vertices[i + 1];
      const z = vertices[i + 2];
      const r = Math.max(1e-8, Math.hypot(x, y, z));

      const nx = x / r;
      const ny = y / r;
      const nz = z / r;

      const u = 0.5 + Math.atan2(nz, nx) / (2 * Math.PI);
      const v = 0.5 - Math.asin(Math.max(-1, Math.min(1, ny))) / Math.PI;

      out[j] = u;
      out[j + 1] = v;
    }
    return out;
  }
}
