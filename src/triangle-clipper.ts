export type Vec3 = [number, number, number];

export class TriangleClipper {
  private static readonly EPS = 1e-6;

  static clipAgainstNearPlane(triangle: Vec3[], near: number): Vec3[] {
    const inside = (p: Vec3) => p[2] <= -near + this.EPS;
    const polygon = triangle.slice();
    const output: Vec3[] = [];

    const pushUnique = (p: Vec3) => {
      if (output.length === 0) {
        output.push(p);
        return;
      }
      const last = output[output.length - 1];
      const dx = p[0] - last[0];
      const dy = p[1] - last[1];
      const dz = p[2] - last[2];
      if (dx * dx + dy * dy + dz * dz > this.EPS * this.EPS) {
        output.push(p);
      }
    };

    for (let i = 0; i < polygon.length; i++) {
      const current = polygon[i];
      const next = polygon[(i + 1) % polygon.length];
      const currentInside = inside(current);
      const nextInside = inside(next);

      if (currentInside && nextInside) {
        pushUnique(next);
      } else if (currentInside && !nextInside) {
        pushUnique(this.intersectNear(current, next, near));
      } else if (!currentInside && nextInside) {
        pushUnique(this.intersectNear(current, next, near));
        pushUnique(next);
      }
    }

    return output;
  }

  private static intersectNear(a: Vec3, b: Vec3, near: number): Vec3 {
    const planeZ = -near;
    const dz = b[2] - a[2];
    const rawT = Math.abs(dz) < this.EPS ? 0 : (planeZ - a[2]) / dz;
    const t = Math.max(0, Math.min(1, rawT));
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      planeZ,
    ];
  }
}
