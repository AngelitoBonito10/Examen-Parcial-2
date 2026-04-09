/**
 * Math library para operaciones 3D
 */

export const mat4 = {
  identity: (): Float32Array => {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  },

  translation: (x: number, y: number, z: number): Float32Array => {
    const m = mat4.identity();
    m[12] = x;
    m[13] = y;
    m[14] = z;
    return m;
  },

  scaling: (x: number, y: number, z: number): Float32Array => {
    const m = mat4.identity();
    m[0] = x;
    m[5] = y;
    m[10] = z;
    return m;
  },

  rotationX: (angle: number): Float32Array => {
    const m = mat4.identity();
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    m[5] = c;
    m[6] = s;
    m[9] = -s;
    m[10] = c;
    return m;
  },

  rotationY: (angle: number): Float32Array => {
    const m = mat4.identity();
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    m[0] = c;
    m[2] = -s;
    m[8] = s;
    m[10] = c;
    return m;
  },

  rotationZ: (angle: number): Float32Array => {
    const m = mat4.identity();
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    m[0] = c;
    m[1] = s;
    m[4] = -s;
    m[5] = c;
    return m;
  },

  multiply: (a: Float32Array, b: Float32Array): Float32Array => {
    const m = new Float32Array(16);
    // Column-major multiplication (compatible with WGSL mat4x4 layout).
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
  },

  perspective: (fov: number, aspect: number, near: number, far: number): Float32Array => {
    const m = new Float32Array(16);
    const f = 1 / Math.tan(fov / 2);
    const nf = 1 / (near - far);

    m[0] = f / aspect;
    m[5] = f;
    m[10] = (far + near) * nf;
    m[11] = -1;
    m[14] = 2 * far * near * nf;

    return m;
  },

  lookAt: (eye: [number, number, number], center: [number, number, number], up: [number, number, number]): Float32Array => {
    const m = new Float32Array(16);
    // Right-handed lookAt (column-major), aligned with WebGPU/WGSL conventions.
    let zx = eye[0] - center[0];
    let zy = eye[1] - center[1];
    let zz = eye[2] - center[2];
    let len = Math.sqrt(zx * zx + zy * zy + zz * zz);
    zx /= len;
    zy /= len;
    zz /= len;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.sqrt(xx * xx + xy * xy + xz * xz);
    xx /= len;
    xy /= len;
    xz /= len;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    m[0] = xx;
    m[1] = yx;
    m[2] = zx;
    m[4] = xy;
    m[5] = yy;
    m[6] = zy;
    m[8] = xz;
    m[9] = yz;
    m[10] = zz;
    m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    m[15] = 1;

    return m;
  },
};

export const vec3 = {
  create: (x: number = 0, y: number = 0, z: number = 0): [number, number, number] => [x, y, z],

  normalize: (v: [number, number, number]): [number, number, number] => {
    const len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    if (len === 0) return [0, 0, 0];
    return [v[0] / len, v[1] / len, v[2] / len];
  },
};
