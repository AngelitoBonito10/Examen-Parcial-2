import { Camera } from './camera';

type Vec3 = [number, number, number];
type Quat = [number, number, number, number];

export class ArcballController {
  private rotation: Quat = [0, 0, 0, 1];
  private lastPoint: Vec3 = [0, 0, 1];
  private active = false;

  beginDrag(x: number, y: number, width: number, height: number) {
    this.active = true;
    this.lastPoint = this.projectToSphere(x, y, width, height);
  }

  drag(x: number, y: number, width: number, height: number) {
    if (!this.active) return;
    const current = this.projectToSphere(x, y, width, height);
    const delta = this.quatFromVectors(this.lastPoint, current);
    this.rotation = this.normalizeQuat(this.mulQuat(delta, this.rotation));
    this.lastPoint = current;
  }

  endDrag() {
    this.active = false;
  }

  applyToCamera(camera: Camera) {
    const localEye: Vec3 = [0, 0, camera.distance];
    const rotated = this.rotateVector(localEye, this.rotation);
    camera.position = [
      camera.target[0] + rotated[0],
      camera.target[1] + rotated[1],
      camera.target[2] + rotated[2],
    ];
  }

  private projectToSphere(x: number, y: number, width: number, height: number): Vec3 {
    const nx = (2 * x) / Math.max(1, width) - 1;
    const ny = 1 - (2 * y) / Math.max(1, height);
    const d = nx * nx + ny * ny;

    if (d <= 1) {
      return [nx, ny, Math.sqrt(1 - d)];
    }

    const len = Math.sqrt(d);
    return [nx / len, ny / len, 0];
  }

  private quatFromVectors(a: Vec3, b: Vec3): Quat {
    const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    const cx = a[1] * b[2] - a[2] * b[1];
    const cy = a[2] * b[0] - a[0] * b[2];
    const cz = a[0] * b[1] - a[1] * b[0];

    const q: Quat = [cx, cy, cz, 1 + dot];
    return this.normalizeQuat(q);
  }

  private mulQuat(a: Quat, b: Quat): Quat {
    return [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ];
  }

  private normalizeQuat(q: Quat): Quat {
    const len = Math.hypot(q[0], q[1], q[2], q[3]);
    if (len < 1e-8) return [0, 0, 0, 1];
    return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
  }

  private rotateVector(v: Vec3, q: Quat): Vec3 {
    const qVec: Quat = [v[0], v[1], v[2], 0];
    const inv: Quat = [-q[0], -q[1], -q[2], q[3]];
    const rotated = this.mulQuat(this.mulQuat(q, qVec), inv);
    return [rotated[0], rotated[1], rotated[2]];
  }
}
