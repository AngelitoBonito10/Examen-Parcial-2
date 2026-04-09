import { mat4 } from './math';

export class Camera {
  position: [number, number, number] = [0, 0, 3];
  target: [number, number, number] = [0, 0, 0];
  up: [number, number, number] = [0, 1, 0];

  // Ángulos para rotación con mouse
  theta: number = 0;
  phi: number = Math.PI / 4;
  distance: number = 3;

  getViewMatrix(): Float32Array {
    return mat4.lookAt(this.position, this.target, this.up);
  }

  updateFromAngles() {
    this.position = [
      this.distance * Math.sin(this.phi) * Math.sin(this.theta),
      this.distance * Math.cos(this.phi),
      this.distance * Math.sin(this.phi) * Math.cos(this.theta),
    ];
  }

  handleMouseMove(dx: number, dy: number) {
    this.theta += dx * 0.01;
    this.phi += dy * 0.01;
    this.phi = Math.max(0.1, Math.min(Math.PI - 0.1, this.phi));
    this.updateFromAngles();
  }

  handleZoom(delta: number) {
    this.distance *= delta > 0 ? 0.9 : 1.1;
    this.distance = Math.max(0.1, Math.min(100, this.distance));
    this.updateFromAngles();
  }

  reset() {
    this.position = [0, 0, 3];
    this.theta = 0;
    this.phi = Math.PI / 4;
    this.distance = 3;
  }
}
