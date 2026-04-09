export class NormalCalculator {
  static recompute(vertices: Float32Array, indices: Uint32Array): Float32Array {
    const out = new Float32Array(vertices.length);

    for (let i = 0; i < indices.length; i += 3) {
      const ia = indices[i] * 3;
      const ib = indices[i + 1] * 3;
      const ic = indices[i + 2] * 3;

      const ax = vertices[ia];
      const ay = vertices[ia + 1];
      const az = vertices[ia + 2];

      const bx = vertices[ib];
      const by = vertices[ib + 1];
      const bz = vertices[ib + 2];

      const cx = vertices[ic];
      const cy = vertices[ic + 1];
      const cz = vertices[ic + 2];

      const ux = bx - ax;
      const uy = by - ay;
      const uz = bz - az;
      const vx = cx - ax;
      const vy = cy - ay;
      const vz = cz - az;

      // Normal de cara (normalizada antes de acumular).
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const faceLen = Math.hypot(nx, ny, nz);
      if (faceLen > 1e-8) {
        nx /= faceLen;
        ny /= faceLen;
        nz /= faceLen;
      } else {
        nx = 0;
        ny = 0;
        nz = 1;
      }

      // Acumular para normal de vertice
      out[ia] += nx;
      out[ia + 1] += ny;
      out[ia + 2] += nz;

      out[ib] += nx;
      out[ib + 1] += ny;
      out[ib + 2] += nz;

      out[ic] += nx;
      out[ic + 1] += ny;
      out[ic + 2] += nz;
    }

    for (let i = 0; i < out.length; i += 3) {
      const x = out[i];
      const y = out[i + 1];
      const z = out[i + 2];
      const len = Math.hypot(x, y, z);
      if (len > 1e-8) {
        out[i] = x / len;
        out[i + 1] = y / len;
        out[i + 2] = z / len;
      } else {
        out[i] = 0;
        out[i + 1] = 0;
        out[i + 2] = 1;
      }
    }

    return out;
  }
}
