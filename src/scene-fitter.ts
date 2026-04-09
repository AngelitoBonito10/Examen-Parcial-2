const BEACON_CENTER: [number, number, number] = [125, 125, 125];
const BEACON_RADIUS = 125;

const TEAPOT_CENTER: [number, number, number] = [0.217, 1.575, 0];
const TEAPOT_MIN: [number, number, number] = [-3, 0, -2];
const TEAPOT_MAX: [number, number, number] = [3.434, 3.15, 2.0];

export class SceneFitter {
  static fitForModel(vertices: Float32Array, modelName: string) {
    const name = modelName.toLowerCase();

    if (name.includes('beacon')) {
      this.fitBySphere(vertices, BEACON_CENTER, BEACON_RADIUS, 1.1);
      this.ensureStableDemoSize(vertices, 2.0);
      return;
    }

    if (name.includes('teapot')) {
      this.fitByBox(vertices, TEAPOT_MIN, TEAPOT_MAX, TEAPOT_CENTER, 2.0);
      this.ensureStableDemoSize(vertices, 2.0);
      return;
    }

    this.fitByAutoAabb(vertices, 2.0);
  }

  private static ensureStableDemoSize(vertices: Float32Array, targetMaxSize: number) {
    const maxSize = this.measureMaxAabbSize(vertices);

    // Fallback pequeno para demo estable:
    // si el fit fijo deja el modelo muy grande/chico por mismatch de fuente,
    // se corrige con auto-fit AABB para mantener escala comparable con cubo/esfera.
    if (maxSize > targetMaxSize * 1.15 || maxSize < targetMaxSize * 0.35) {
      this.fitByAutoAabb(vertices, targetMaxSize);
    }
  }

  private static measureMaxAabbSize(vertices: Float32Array): number {
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let maxZ = Number.NEGATIVE_INFINITY;

    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i];
      const y = vertices[i + 1];
      const z = vertices[i + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }

    return Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-6);
  }

  private static fitBySphere(
    vertices: Float32Array,
    center: [number, number, number],
    radius: number,
    targetRadius: number
  ) {
    const scale = targetRadius / Math.max(radius, 1e-6);
    for (let i = 0; i < vertices.length; i += 3) {
      vertices[i] = (vertices[i] - center[0]) * scale;
      vertices[i + 1] = (vertices[i + 1] - center[1]) * scale;
      vertices[i + 2] = (vertices[i + 2] - center[2]) * scale;
    }
  }

  private static fitByBox(
    vertices: Float32Array,
    min: [number, number, number],
    max: [number, number, number],
    center: [number, number, number],
    targetMaxSize: number
  ) {
    const sx = max[0] - min[0];
    const sy = max[1] - min[1];
    const sz = max[2] - min[2];
    const maxSize = Math.max(sx, sy, sz, 1e-6);
    const scale = targetMaxSize / maxSize;

    for (let i = 0; i < vertices.length; i += 3) {
      vertices[i] = (vertices[i] - center[0]) * scale;
      vertices[i + 1] = (vertices[i + 1] - center[1]) * scale;
      vertices[i + 2] = (vertices[i + 2] - center[2]) * scale;
    }
  }

  private static fitByAutoAabb(vertices: Float32Array, targetMaxSize: number) {
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let maxZ = Number.NEGATIVE_INFINITY;

    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i];
      const y = vertices[i + 1];
      const z = vertices[i + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const sizeX = maxX - minX;
    const sizeY = maxY - minY;
    const sizeZ = maxZ - minZ;
    const maxSize = Math.max(sizeX, sizeY, sizeZ, 1e-6);
    const scale = targetMaxSize / maxSize;

    for (let i = 0; i < vertices.length; i += 3) {
      vertices[i] = (vertices[i] - cx) * scale;
      vertices[i + 1] = (vertices[i + 1] - cy) * scale;
      vertices[i + 2] = (vertices[i + 2] - cz) * scale;
    }
  }
}
