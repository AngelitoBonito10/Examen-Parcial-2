
/// <reference types="@webgpu/types" />
import './style.css';
import shaderCode from './shader.wgsl?raw';
import { Camera } from './camera';
import { GeometryGenerator, type Geometry } from './geometries';
import { ObjLoader } from './obj-loader';
import { mat4 } from './math';
import { NormalCalculator } from './normal-calculator';
import { ArcballController } from './arcball-controller';
import { BarycentricRasterizer } from './barycentric-rasterizer';
import { WireframeRenderer } from './wireframe-renderer';
import { TextureMapper } from './texture-mapper';

if (!navigator.gpu) {
  throw new Error('WebGPU not supported');
}

const canvas = document.querySelector('#gfx-main') as HTMLCanvasElement;
if (!canvas) throw new Error('Canvas #gfx-main not found');
const rasterCanvas = document.querySelector('#cpu-raster') as HTMLCanvasElement;
if (!rasterCanvas) throw new Error('Canvas #cpu-raster not found');

const adapter = await navigator.gpu.requestAdapter();
if (!adapter) throw new Error('No GPU adapter found');

const device = await adapter.requestDevice();
const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
if (!context) throw new Error('Could not get WebGPU context');

const format = navigator.gpu.getPreferredCanvasFormat();
let depthTexture: GPUTexture | null = null;
let normalTexture: GPUTexture | null = null;
const normalBufferFormat: GPUTextureFormat = 'rgba16float';
let normalPreviewBindGroup: GPUBindGroup | null = null;
let normalPreviewTextureRef: GPUTexture | null = null;

function resize() {
  canvas.width = Math.max(1, Math.floor(window.innerWidth * devicePixelRatio));
  canvas.height = Math.max(1, Math.floor(window.innerHeight * devicePixelRatio));
  rasterCanvas.width = canvas.width;
  rasterCanvas.height = canvas.height;

  context!.configure({
    device,
    format,
    alphaMode: 'premultiplied',
  });

  depthTexture?.destroy();
  normalTexture?.destroy();
  depthTexture = device.createTexture({
    size: [canvas.width, canvas.height],
    format: 'depth24plus',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST,
  });
  normalTexture = device.createTexture({
    size: [canvas.width, canvas.height],
    format: normalBufferFormat,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  normalPreviewBindGroup = null;
  normalPreviewTextureRef = null;
}

resize();
window.addEventListener('resize', resize);

type ShadingName = 'flat' | 'gouraud' | 'phong' | 'blinn';
type VisualizationName = 'lit' | 'normals' | 'wireframe' | 'texture' | 'normals-buffer' | 'raster-cpu';
type DemoModeName = 'off' | 'normal-buffer' | 'raster-cpu';

enum ShadingMode {
  Flat = 0,
  Gouraud = 1,
  Phong = 2,
  Blinn = 3,
}

enum VisualizationMode {
  Lit = 0,
  Normals = 1,
  Wireframe = 2,
  Texture = 3,
  NormalsBuffer = 4,
  RasterCpu = 5,
}

type ObjectSettings = {
  ka: number;
  kd: number;
  ks: number;
  shininess: number;
  objectColor: [number, number, number, number];
  lightColor: [number, number, number, number];
  lightPos: [number, number, number];
  autoRotate: boolean;
  rotation: number;
  useTexture: boolean;
  sphericalUvMode: boolean;
  shadingMode: ShadingMode;
  visualizationMode: VisualizationMode;
};

type ObjectTransform = {
  tx: number;
  ty: number;
  tz: number;
  rx: number; // radians
  ry: number; // radians
  rz: number; // radians
  sx: number;
  sy: number;
  sz: number;
};

const DEFAULT_OBJECT_SETTINGS: Readonly<ObjectSettings> = {
  ka: 0.5,
  kd: 0.5,
  ks: 0.5,
  shininess: 50,
  objectColor: [0.2, 0.8, 1.0, 1.0],
  lightColor: [1.0, 230 / 255, 179 / 255, 1.0],
  lightPos: [5, 5, 5],
  autoRotate: false,
  rotation: 0,
  useTexture: false,
  sphericalUvMode: false,
  shadingMode: ShadingMode.Blinn,
  visualizationMode: VisualizationMode.Lit,
};

function cloneSettings(seed: Readonly<ObjectSettings> = DEFAULT_OBJECT_SETTINGS): ObjectSettings {
  return {
    ka: seed.ka,
    kd: seed.kd,
    ks: seed.ks,
    shininess: seed.shininess,
    objectColor: [...seed.objectColor],
    lightColor: [...seed.lightColor],
    lightPos: [...seed.lightPos],
    autoRotate: seed.autoRotate,
    rotation: seed.rotation,
    useTexture: seed.useTexture,
    sphericalUvMode: seed.sphericalUvMode,
    shadingMode: seed.shadingMode,
    visualizationMode: seed.visualizationMode,
  };
}
class UniformWriter {
  private readonly raw = new ArrayBuffer(288);
  private readonly f32 = new Float32Array(this.raw);
  private readonly u32 = new Uint32Array(this.raw);

  update(params: {
    mvp: Float32Array;
    model: Float32Array;
    view: Float32Array;
    lightPos: [number, number, number];
    cameraPos: [number, number, number];
    ka: number;
    kd: number;
    ks: number;
    shininess: number;
    objectColor: [number, number, number, number];
    lightColor: [number, number, number, number];
    shadingMode: number;
    useTexture: boolean;
    visualizationMode: number;
  }) {
    this.f32.set(params.mvp, 0);
    this.f32.set(params.model, 16);
    this.f32.set(params.view, 32);

    this.f32[48] = params.lightPos[0];
    this.f32[49] = params.lightPos[1];
    this.f32[50] = params.lightPos[2];
    this.f32[51] = 0;

    this.f32[52] = params.cameraPos[0];
    this.f32[53] = params.cameraPos[1];
    this.f32[54] = params.cameraPos[2];
    this.f32[55] = 0;

    this.f32[56] = params.ka;
    this.f32[57] = params.kd;
    this.f32[58] = params.ks;
    this.f32[59] = params.shininess;

    this.f32[60] = params.objectColor[0];
    this.f32[61] = params.objectColor[1];
    this.f32[62] = params.objectColor[2];
    this.f32[63] = params.objectColor[3];

    this.f32[64] = params.lightColor[0];
    this.f32[65] = params.lightColor[1];
    this.f32[66] = params.lightColor[2];
    this.f32[67] = params.lightColor[3];

    this.u32[68] = params.shadingMode >>> 0;
    this.u32[69] = params.useTexture ? 1 : 0;
    this.u32[70] = params.visualizationMode >>> 0;
    this.u32[71] = 0;
  }

  getRawBuffer(): ArrayBuffer {
    return this.raw;
  }
}

class WireframeIndexBuilder {
  static fromTriangles(indices: Uint32Array): Uint32Array {
    const out: number[] = [];
    const visited = new Set<string>();

    const addEdge = (a: number, b: number) => {
      const i0 = Math.min(a, b);
      const i1 = Math.max(a, b);
      const key = `${i0}_${i1}`;
      if (visited.has(key)) return;
      visited.add(key);
      out.push(i0, i1);
    };

    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i];
      const b = indices[i + 1];
      const c = indices[i + 2];
      addEdge(a, b);
      addEdge(b, c);
      addEdge(c, a);
    }

    return new Uint32Array(out);
  }
}

class GeometryBuffers {
  readonly vertexBuffer: GPUBuffer;
  readonly normalBuffer: GPUBuffer;
  readonly texCoordBuffer: GPUBuffer;
  readonly indexBuffer: GPUBuffer;
  readonly wireframeIndexBuffer: GPUBuffer;
  readonly indexCount: number;
  readonly wireframeIndexCount: number;

  private constructor(
    vertexBuffer: GPUBuffer,
    normalBuffer: GPUBuffer,
    texCoordBuffer: GPUBuffer,
    indexBuffer: GPUBuffer,
    wireframeIndexBuffer: GPUBuffer,
    indexCount: number,
    wireframeIndexCount: number
  ) {
    this.vertexBuffer = vertexBuffer;
    this.normalBuffer = normalBuffer;
    this.texCoordBuffer = texCoordBuffer;
    this.indexBuffer = indexBuffer;
    this.wireframeIndexBuffer = wireframeIndexBuffer;
    this.indexCount = indexCount;
    this.wireframeIndexCount = wireframeIndexCount;
  }

  private static createBuffer(device: GPUDevice, data: Float32Array | Uint32Array, usage: GPUBufferUsageFlags): GPUBuffer {
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage,
      mappedAtCreation: true,
    });

    if (data instanceof Float32Array) {
      new Float32Array(buffer.getMappedRange()).set(data);
    } else {
      new Uint32Array(buffer.getMappedRange()).set(data);
    }
    buffer.unmap();
    return buffer;
  }

  static fromGeometry(device: GPUDevice, geometry: Geometry): GeometryBuffers {
    const wireframeIndices = WireframeIndexBuilder.fromTriangles(geometry.indices);

    return new GeometryBuffers(
      this.createBuffer(device, geometry.vertices, GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST),
      this.createBuffer(device, geometry.normals, GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST),
      this.createBuffer(device, geometry.texCoords, GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST),
      this.createBuffer(device, geometry.indices, GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST),
      this.createBuffer(device, wireframeIndices, GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST),
      geometry.indices.length,
      wireframeIndices.length
    );
  }

  destroy() {
    this.vertexBuffer.destroy();
    this.normalBuffer.destroy();
    this.texCoordBuffer.destroy();
    this.indexBuffer.destroy();
    this.wireframeIndexBuffer.destroy();
  }
}
class TextureMaterial {
  private texture: GPUTexture;
  private bindGroup: GPUBindGroup;

  constructor(
    private readonly device: GPUDevice,
    private readonly pipeline: GPURenderPipeline,
    private readonly uniformBuffer: GPUBuffer,
    private readonly sampler: GPUSampler,
    initialTexture: GPUTexture
  ) {
    this.texture = initialTexture;
    this.bindGroup = this.createBindGroup();
  }

  private createBindGroup(): GPUBindGroup {
    return this.device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.uniformBuffer } },
        { binding: 1, resource: this.sampler },
        { binding: 2, resource: this.texture.createView() },
      ],
    });
  }

  private createTextureFromBitmap(image: ImageBitmap): GPUTexture {
    const tex = this.device.createTexture({
      size: [image.width, image.height, 1],
      format: 'rgba8unorm',
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });

    this.device.queue.copyExternalImageToTexture(
      { source: image },
      { texture: tex },
      [image.width, image.height]
    );

    return tex;
  }

  private async decodeFile(file: File): Promise<ImageBitmap> {
    try {
      return await createImageBitmap(file);
    } catch {
      const objectUrl = URL.createObjectURL(file);
      try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('No se pudo decodificar la imagen seleccionada'));
          img.src = objectUrl;
        });
        return await createImageBitmap(image);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }
  }

  async setTextureFromFile(file: File) {
    const bitmap = await this.decodeFile(file);
    try {
      const nextTexture = this.createTextureFromBitmap(bitmap);
      this.texture.destroy();
      this.texture = nextTexture;
      this.bindGroup = this.createBindGroup();
    } finally {
      bitmap.close();
    }
  }

  getBindGroup(): GPUBindGroup {
    return this.bindGroup;
  }

  getTextureView(): GPUTextureView {
    return this.texture.createView();
  }
}

class SceneObject {
  position: [number, number, number] = [0, 0, 0];
  transform: ObjectTransform = {
    tx: 0,
    ty: 0,
    tz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    sx: 1,
    sy: 1,
    sz: 1,
  };

  constructor(
    readonly id: number,
    readonly name: string,
    readonly geometry: Geometry,
    readonly uniformBuffer: GPUBuffer,
    readonly wireDepthBindGroup: GPUBindGroup,
    readonly wireLineBindGroup: GPUBindGroup,
    readonly buffers: GeometryBuffers,
    readonly material: TextureMaterial,
    readonly settings: ObjectSettings,
    readonly radius: number
  ) {
    this.originalTexCoords = new Float32Array(this.geometry.texCoords);
    this.hasOriginalUv = TextureMapper.hasUsefulUv(this.originalTexCoords);
  }

  private readonly originalTexCoords: Float32Array;
  private readonly hasOriginalUv: boolean;

  update(dt: number) {
    if (this.settings.autoRotate) {
      this.transform.ry += dt;
    }
  }

  getModelMatrix(): Float32Array {
    const baseTranslation = mat4.translation(this.position[0], this.position[1], this.position[2]);
    const localTranslation = mat4.translation(this.transform.tx, this.transform.ty, this.transform.tz);
    const rx = mat4.rotationX(this.transform.rx);
    const ry = mat4.rotationY(this.transform.ry);
    const rz = mat4.rotationZ(this.transform.rz);
    const scale = mat4.scaling(this.transform.sx, this.transform.sy, this.transform.sz);
    const rotation = mat4.multiply(rz, mat4.multiply(ry, rx));
    const local = mat4.multiply(localTranslation, mat4.multiply(rotation, scale));
    return mat4.multiply(baseTranslation, local);
  }

  getWorldCenter(): [number, number, number] {
    return [
      this.position[0] + this.transform.tx,
      this.position[1] + this.transform.ty,
      this.position[2] + this.transform.tz,
    ];
  }

  setSphericalUvMode(enabled: boolean, device: GPUDevice) {
    this.settings.sphericalUvMode = enabled;
    if (enabled) {
      const uv = TextureMapper.spherical(this.geometry.vertices);
      this.geometry.texCoords = uv;
      device.queue.writeBuffer(this.buffers.texCoordBuffer, 0, uv as unknown as ArrayBufferView<ArrayBuffer>);
      return;
    }

    if (!this.hasOriginalUv) return;
    const restored = new Float32Array(this.originalTexCoords);
    this.geometry.texCoords = restored;
    device.queue.writeBuffer(
      this.buffers.texCoordBuffer,
      0,
      restored as unknown as ArrayBufferView<ArrayBuffer>
    );
  }

  destroy() {
    this.uniformBuffer.destroy();
    this.buffers.destroy();
  }
}

class SceneManager {
  private readonly objects: SceneObject[] = [];
  private selectedId: number | null = null;
  private nextId = 1;

  constructor(
    private readonly device: GPUDevice,
    private readonly pipeline: GPURenderPipeline,
    private readonly wireframeRenderer: WireframeRenderer,
    private readonly sampler: GPUSampler
  ) {}

  private createDefaultTexture(): GPUTexture {
    const w = 128;
    const h = 128;
    const data = new Uint8Array(w * h * 4);

    for (let i = 0; i < data.length; i += 4) {
      data[i] = 200;
      data[i + 1] = 200;
      data[i + 2] = 200;
      data[i + 3] = 255;
    }

    const tex = this.device.createTexture({
      size: [w, h, 1],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });

    this.device.queue.writeTexture(
      { texture: tex },
      data,
      { bytesPerRow: w * 4, rowsPerImage: h },
      [w, h, 1]
    );

    return tex;
  }

  private static computeRadius(vertices: Float32Array): number {
    let radius = 0;
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i];
      const y = vertices[i + 1];
      const z = vertices[i + 2];
      const len = Math.hypot(x, y, z);
      if (len > radius) radius = len;
    }
    return Math.max(radius, 0.5);
  }

  private relayout() {
    if (this.objects.length === 0) return;

    const margin = 0.9;
    const xPositions: number[] = [];
    let cursorX = 0;

    for (let i = 0; i < this.objects.length; i++) {
      const currentRadius = Math.max(this.objects[i].radius, 0.5);
      if (i === 0) {
        xPositions.push(0);
      } else {
        const prevRadius = Math.max(this.objects[i - 1].radius, 0.5);
        cursorX += prevRadius + currentRadius + margin;
        xPositions.push(cursorX);
      }
    }

    const centerOffset = (xPositions[0] + xPositions[xPositions.length - 1]) * 0.5;
    for (let i = 0; i < this.objects.length; i++) {
      this.objects[i].position = [xPositions[i] - centerOffset, 0, 0];
    }
  }

  addGeometry(name: string, geometry: Geometry): SceneObject {
    const rebuiltGeometry: Geometry = {
      vertices: geometry.vertices,
      normals: NormalCalculator.recompute(geometry.vertices, geometry.indices),
      texCoords: geometry.texCoords,
      indices: geometry.indices,
      vertexCount: geometry.vertexCount,
    };
    const buffers = GeometryBuffers.fromGeometry(this.device, rebuiltGeometry);
    const uniformBuffer = this.device.createBuffer({
      size: 288,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const wireDepthBindGroup = this.device.createBindGroup({
      layout: this.wireframeRenderer.depthPrepassPipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
    });
    const wireLineBindGroup = this.device.createBindGroup({
      layout: this.wireframeRenderer.linePipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
    });
    const material = new TextureMaterial(
      this.device,
      this.pipeline,
      uniformBuffer,
      this.sampler,
      this.createDefaultTexture()
    );
    const settings = cloneSettings();
    const radius = SceneManager.computeRadius(rebuiltGeometry.vertices);

    const object = new SceneObject(
      this.nextId++,
      name,
      rebuiltGeometry,
      uniformBuffer,
      wireDepthBindGroup,
      wireLineBindGroup,
      buffers,
      material,
      settings,
      radius
    );
    this.objects.push(object);
    this.relayout();
    this.selectedId = object.id;

    return object;
  }
  removeSelected() {
    if (this.selectedId === null) return;
    const index = this.objects.findIndex((obj) => obj.id === this.selectedId);
    if (index === -1) return;

    this.objects[index].destroy();
    this.objects.splice(index, 1);

    this.relayout();
    this.selectedId = this.objects.length > 0 ? this.objects[this.objects.length - 1].id : null;
  }

  clearAndResetWithCube() {
    for (const obj of this.objects) obj.destroy();
    this.objects.length = 0;
    this.selectedId = null;
    this.nextId = 1;
    this.addGeometry('Cube', GeometryGenerator.generateCube());
  }

  getObjects(): SceneObject[] {
    return this.objects;
  }

  listSceneItems(): Array<{ id: number; name: string; selected: boolean }> {
    return this.objects.map((obj) => ({
      id: obj.id,
      name: obj.name,
      selected: obj.id === this.selectedId,
    }));
  }

  selectById(id: number): SceneObject | null {
    const object = this.objects.find((obj) => obj.id === id) ?? null;
    this.selectedId = object ? object.id : null;
    return object;
  }

  clearSelection() {
    this.selectedId = null;
  }

  getSelected(): SceneObject | null {
    if (this.selectedId === null) return null;
    return this.objects.find((obj) => obj.id === this.selectedId) ?? null;
  }

  private static transformPoint(m: Float32Array, v: [number, number, number, number]): [number, number, number, number] {
    return [
      m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12] * v[3],
      m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13] * v[3],
      m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14] * v[3],
      m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15] * v[3],
    ];
  }

  private static projectToClient(
    mvp: Float32Array,
    point: [number, number, number],
    rect: DOMRect
  ): { x: number; y: number; depth: number } | null {
    const clip = SceneManager.transformPoint(mvp, [point[0], point[1], point[2], 1]);
    if (clip[3] <= 0.0001) return null;

    const ndcX = clip[0] / clip[3];
    const ndcY = clip[1] / clip[3];
    const ndcZ = clip[2] / clip[3];

    const x = rect.left + (ndcX * 0.5 + 0.5) * rect.width;
    const y = rect.top + (1 - (ndcY * 0.5 + 0.5)) * rect.height;

    return { x, y, depth: ndcZ };
  }

  pickObject(clientX: number, clientY: number, camera: Camera, canvasEl: HTMLCanvasElement): SceneObject | null {
    if (this.objects.length === 0) return null;

    const rect = canvasEl.getBoundingClientRect();
    const aspect = canvasEl.width / canvasEl.height;
    const proj = mat4.perspective((60 * Math.PI) / 180, aspect, 0.1, 100.0);
    const view = camera.getViewMatrix();

    let best: { obj: SceneObject; depth: number; distance: number } | null = null;

    for (const obj of this.objects) {
      const model = obj.getModelMatrix();
      const vp = mat4.multiply(proj, view);
      const mvp = mat4.multiply(vp, model);

      const center = SceneManager.projectToClient(mvp, [0, 0, 0], rect);
      const edge = SceneManager.projectToClient(mvp, [obj.radius, 0, 0], rect);
      if (!center || !edge) continue;

      const radiusPx = Math.max(16, Math.abs(edge.x - center.x));
      const dx = clientX - center.x;
      const dy = clientY - center.y;
      const distance = Math.hypot(dx, dy);

      if (distance > radiusPx) continue;

      if (!best || center.depth < best.depth || (center.depth === best.depth && distance < best.distance)) {
        best = { obj, depth: center.depth, distance };
      }
    }

    if (best) {
      this.selectedId = best.obj.id;
      return best.obj;
    }

    return null;
  }
}

class UIController {
  private forceSphericalUv = false;

  constructor(
    private readonly scene: SceneManager,
    private readonly onSelectionChanged: (selected: SceneObject | null) => void
  ) {}

  private degToRad(deg: number): number {
    return (deg * Math.PI) / 180;
  }

  private radToDeg(rad: number): number {
    return (rad * 180) / Math.PI;
  }

  private setText(id: string, value: string) {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  }

  private setInputValue(id: string, value: string) {
    const node = document.getElementById(id) as HTMLInputElement | null;
    if (node) node.value = value;
  }

  private setChecked(id: string, checked: boolean) {
    const node = document.getElementById(id) as HTMLInputElement | null;
    if (node) node.checked = checked;
  }

  private toHex(color: [number, number, number, number]): string {
    const r = Math.round(color[0] * 255).toString(16).padStart(2, '0');
    const g = Math.round(color[1] * 255).toString(16).padStart(2, '0');
    const b = Math.round(color[2] * 255).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }

  private selected(): SceneObject | null {
    return this.scene.getSelected();
  }

  renderSceneList() {
    const host = document.getElementById('scene-list');
    if (!host) return;

    const items = this.scene.listSceneItems();
    if (items.length === 0) {
      host.innerHTML = `<div style="font-size:12px;color:#8ea2b8;">Sin objetos en escena</div>`;
      return;
    }

    host.innerHTML = items
      .map((item) => {
        const style = item.selected
          ? 'border-color: rgba(100,200,255,0.9); background: rgba(100,200,255,0.25);'
          : '';
        return `<button style="${style}" onclick="window.selectSceneObject(${item.id})">${item.name}</button>`;
      })
      .join('');
  }

  syncFromSelected() {
    this.renderSceneList();
    const selected = this.selected();
    if (!selected) {
      this.setText('scene-selected', 'Sin selección');
      return;
    }
    this.setText('scene-selected', selected.name);

    const s = selected.settings;
    this.setInputValue('ka-slider', s.ka.toString());
    this.setInputValue('kd-slider', s.kd.toString());
    this.setInputValue('ks-slider', s.ks.toString());
    this.setInputValue('shininess-slider', s.shininess.toString());
    this.setInputValue('object-color', this.toHex(s.objectColor));
    this.setInputValue('light-color', this.toHex(s.lightColor));
    this.setInputValue('light-x-slider', s.lightPos[0].toString());
    this.setInputValue('light-y-slider', s.lightPos[1].toString());
    this.setInputValue('light-z-slider', s.lightPos[2].toString());

    this.setText('ka-value', Number(s.ka.toFixed(2)).toString());
    this.setText('kd-value', Number(s.kd.toFixed(2)).toString());
    this.setText('ks-value', Number(s.ks.toFixed(2)).toString());
    this.setText('shininess-value', s.shininess.toString());
    this.setText('light-x', Number(s.lightPos[0].toFixed(1)).toString());
    this.setText('light-y', Number(s.lightPos[1].toFixed(1)).toString());
    this.setText('light-z', Number(s.lightPos[2].toFixed(1)).toString());

    this.setChecked('auto-rotate', s.autoRotate);
    this.setChecked('use-texture', s.useTexture);
    this.setChecked('spherical-uv-mode', s.sphericalUvMode);

    const t = selected.transform;
    this.setInputValue('tx-slider', selected.position[0].toString());
    this.setInputValue('ty-slider', selected.position[1].toString());
    this.setInputValue('tz-slider', selected.position[2].toString());
    this.setInputValue('rx-slider', this.radToDeg(t.rx).toString());
    this.setInputValue('ry-slider', this.radToDeg(t.ry).toString());
    this.setInputValue('rz-slider', this.radToDeg(t.rz).toString());
    this.setInputValue('sx-slider', t.sx.toString());
    this.setInputValue('sy-slider', t.sy.toString());
    this.setInputValue('sz-slider', t.sz.toString());

    this.setText('tx-value', Number(selected.position[0].toFixed(2)).toString());
    this.setText('ty-value', Number(selected.position[1].toFixed(2)).toString());
    this.setText('tz-value', Number(selected.position[2].toFixed(2)).toString());
    this.setText('rx-value', Number(this.radToDeg(t.rx).toFixed(1)).toString());
    this.setText('ry-value', Number(this.radToDeg(t.ry).toFixed(1)).toString());
    this.setText('rz-value', Number(this.radToDeg(t.rz).toFixed(1)).toString());
    this.setText('sx-value', Number(t.sx.toFixed(2)).toString());
    this.setText('sy-value', Number(t.sy.toFixed(2)).toString());
    this.setText('sz-value', Number(t.sz.toFixed(2)).toString());
  }
  bindWindowApi() {
    (window as any).selectSceneObject = (id: number) => {
      const selected = this.scene.selectById(Number(id));
      this.onSelectionChanged(selected);
      this.syncFromSelected();
    };

    (window as any).deselectScene = () => {
      this.scene.clearSelection();
      this.onSelectionChanged(null);
      this.syncFromSelected();
    };

    (window as any).deleteSelectedSceneObject = () => {
      this.scene.removeSelected();
      this.onSelectionChanged(this.scene.getSelected());
      this.syncFromSelected();
    };

    (window as any).loadCube = () => {
      const created = this.scene.addGeometry('Cube', GeometryGenerator.generateCube());
      this.onSelectionChanged(created);
      this.syncFromSelected();
    };

    (window as any).loadSphere = () => {
      const created = this.scene.addGeometry('Sphere', GeometryGenerator.generateSphere());
      this.onSelectionChanged(created);
      this.syncFromSelected();
    };

    (window as any).loadOBJ = () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.obj';
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;

        try {
          const text = await file.text();
          const geometry = ObjLoader.parse(text, {
            sourceName: file.name,
            forceSphericalUv: this.forceSphericalUv,
          });
          const created = this.scene.addGeometry(file.name, geometry);
          this.onSelectionChanged(created);
          this.syncFromSelected();
          console.log('OBJ loaded:', file.name, geometry.vertexCount, 'indices');
        } catch (error) {
          console.error('Could not load OBJ:', error);
          alert('No se pudo cargar el OBJ. Revisa formato y contenido del archivo.');
        }
      };
      input.click();
    };

    (window as any).removeMesh = () => (window as any).deleteSelectedSceneObject();

    (window as any).setShading = (mode: ShadingName) => {
      const selected = this.selected();
      if (!selected) return;

      if (mode === 'flat') selected.settings.shadingMode = ShadingMode.Flat;
      else if (mode === 'gouraud') selected.settings.shadingMode = ShadingMode.Gouraud;
      else if (mode === 'phong') selected.settings.shadingMode = ShadingMode.Phong;
      else selected.settings.shadingMode = ShadingMode.Blinn;
    };

    (window as any).setViz = (mode: VisualizationName) => {
      const selected = this.selected();
      if (!selected) return;

      if (mode === 'lit') selected.settings.visualizationMode = VisualizationMode.Lit;
      else if (mode === 'normals') selected.settings.visualizationMode = VisualizationMode.Normals;
      else if (mode === 'wireframe') selected.settings.visualizationMode = VisualizationMode.Wireframe;
      else if (mode === 'texture') selected.settings.visualizationMode = VisualizationMode.Texture;
      else if (mode === 'normals-buffer') selected.settings.visualizationMode = VisualizationMode.NormalsBuffer;
      else selected.settings.visualizationMode = VisualizationMode.RasterCpu;
    };

    (window as any).toggleDemoPanel = () => {
      const panel = document.getElementById('demo-options') as HTMLDetailsElement | null;
      if (!panel) return;
      panel.open = !panel.open;
    };

    (window as any).setDemoMode = (mode: DemoModeName) => {
      const selected = this.selected();
      if (!selected) return;

      if (mode === 'normal-buffer') selected.settings.visualizationMode = VisualizationMode.NormalsBuffer;
      else if (mode === 'raster-cpu') selected.settings.visualizationMode = VisualizationMode.RasterCpu;
      else selected.settings.visualizationMode = VisualizationMode.Lit;
    };

    (window as any).updateTx = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.position[0] = parseFloat(value);
      this.setText('tx-value', Number(selected.position[0].toFixed(2)).toString());
    };

    (window as any).updateTy = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.position[1] = parseFloat(value);
      this.setText('ty-value', Number(selected.position[1].toFixed(2)).toString());
    };

    (window as any).updateTz = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.position[2] = parseFloat(value);
      this.setText('tz-value', Number(selected.position[2].toFixed(2)).toString());
    };

    (window as any).updateRx = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      const deg = parseFloat(value);
      selected.transform.rx = this.degToRad(deg);
      this.setText('rx-value', Number(deg.toFixed(1)).toString());
    };

    (window as any).updateRy = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      const deg = parseFloat(value);
      selected.transform.ry = this.degToRad(deg);
      this.setText('ry-value', Number(deg.toFixed(1)).toString());
    };

    (window as any).updateRz = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      const deg = parseFloat(value);
      selected.transform.rz = this.degToRad(deg);
      this.setText('rz-value', Number(deg.toFixed(1)).toString());
    };

    (window as any).updateSx = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.transform.sx = parseFloat(value);
      this.setText('sx-value', Number(selected.transform.sx.toFixed(2)).toString());
    };

    (window as any).updateSy = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.transform.sy = parseFloat(value);
      this.setText('sy-value', Number(selected.transform.sy.toFixed(2)).toString());
    };

    (window as any).updateSz = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.transform.sz = parseFloat(value);
      this.setText('sz-value', Number(selected.transform.sz.toFixed(2)).toString());
    };

    (window as any).updateKa = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.settings.ka = parseFloat(value);
      this.setText('ka-value', value);
    };

    (window as any).updateKd = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.settings.kd = parseFloat(value);
      this.setText('kd-value', value);
    };

    (window as any).updateKs = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.settings.ks = parseFloat(value);
      this.setText('ks-value', value);
    };

    (window as any).updateShininess = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.settings.shininess = parseFloat(value);
      this.setText('shininess-value', value);
    };

    (window as any).updateObjectColor = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      const hex = value.substring(1);
      selected.settings.objectColor[0] = parseInt(hex.slice(0, 2), 16) / 255;
      selected.settings.objectColor[1] = parseInt(hex.slice(2, 4), 16) / 255;
      selected.settings.objectColor[2] = parseInt(hex.slice(4, 6), 16) / 255;
    };

    (window as any).updateLightX = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.settings.lightPos[0] = parseFloat(value);
      this.setText('light-x', value);
    };

    (window as any).updateLightY = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.settings.lightPos[1] = parseFloat(value);
      this.setText('light-y', value);
    };

    (window as any).updateLightZ = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      selected.settings.lightPos[2] = parseFloat(value);
      this.setText('light-z', value);
    };

    (window as any).updateLightColor = (value: string) => {
      const selected = this.selected();
      if (!selected) return;
      const hex = value.substring(1);
      selected.settings.lightColor[0] = parseInt(hex.slice(0, 2), 16) / 255;
      selected.settings.lightColor[1] = parseInt(hex.slice(2, 4), 16) / 255;
      selected.settings.lightColor[2] = parseInt(hex.slice(4, 6), 16) / 255;
    };

    (window as any).toggleAutoRotate = (value: boolean) => {
      const selected = this.selected();
      if (!selected) return;
      selected.settings.autoRotate = value;
    };

    (window as any).toggleTexture = (value: boolean) => {
      const selected = this.selected();
      if (!selected) return;
      selected.settings.useTexture = value;
    };

    (window as any).toggleSphericalUvMode = (value: boolean) => {
      const selected = this.selected();
      if (!selected) return;
      selected.setSphericalUvMode(value, device);
      this.setChecked('spherical-uv-mode', selected.settings.sphericalUvMode);
    };

    (window as any).loadTexture = () => {
      const selected = this.selected();
      if (!selected) return;

      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;

        try {
          await selected.material.setTextureFromFile(file);
        } catch (error) {
          console.error('Could not load texture:', error);
          alert('No se pudo decodificar la textura. Prueba con otro archivo PNG/JPG/WebP.');
        }
      };
      input.click();
    };

    (window as any).toggleSphericalUvDemo = (value: boolean) => {
      this.forceSphericalUv = value;
    };
  }
}

function createUI() {
  const panel = document.getElementById('control-panel') as HTMLDivElement;
  if (!panel) return;

  panel.innerHTML = `
    <div class="panel-section">
      <h3>Mesh</h3>
      <button onclick="window.loadCube()">Cube</button>
      <button onclick="window.loadSphere()">Sphere</button>
      <button onclick="window.loadOBJ()">Load OBJ</button>
      <button onclick="window.removeMesh()" class="btn-danger">Remove</button>
    </div>

    <div class="panel-section">
      <h3>Escena</h3>
      <div id="scene-list"></div>
      <div class="slider-group">
        <label>Seleccionado: <span id="scene-selected">Sin selección</span></label>
      </div>
      <button onclick="window.deselectScene()">Deseleccionar</button>
      <button onclick="window.deleteSelectedSceneObject()" class="btn-danger">Eliminar</button>
    </div>

    <div class="panel-section">
      <h3>Transform</h3>
      <div class="slider-group">
        <label>Posición X: <span id="tx-value">0</span></label>
        <input id="tx-slider" type="range" min="-5" max="5" step="0.01" value="0" onchange="window.updateTx(this.value)">
      </div>
      <div class="slider-group">
        <label>Posición Y: <span id="ty-value">0</span></label>
        <input id="ty-slider" type="range" min="-5" max="5" step="0.01" value="0" onchange="window.updateTy(this.value)">
      </div>
      <div class="slider-group">
        <label>Posición Z: <span id="tz-value">0</span></label>
        <input id="tz-slider" type="range" min="-5" max="5" step="0.01" value="0" onchange="window.updateTz(this.value)">
      </div>
      <div class="slider-group">
        <label>Rotar X (°): <span id="rx-value">0</span></label>
        <input id="rx-slider" type="range" min="-180" max="180" step="1" value="0" onchange="window.updateRx(this.value)">
      </div>
      <div class="slider-group">
        <label>Rotar Y (°): <span id="ry-value">0</span></label>
        <input id="ry-slider" type="range" min="-180" max="180" step="1" value="0" onchange="window.updateRy(this.value)">
      </div>
      <div class="slider-group">
        <label>Rotar Z (°): <span id="rz-value">0</span></label>
        <input id="rz-slider" type="range" min="-180" max="180" step="1" value="0" onchange="window.updateRz(this.value)">
      </div>
      <div class="slider-group">
        <label>Escala X: <span id="sx-value">1</span></label>
        <input id="sx-slider" type="range" min="0.1" max="3" step="0.01" value="1" onchange="window.updateSx(this.value)">
      </div>
      <div class="slider-group">
        <label>Escala Y: <span id="sy-value">1</span></label>
        <input id="sy-slider" type="range" min="0.1" max="3" step="0.01" value="1" onchange="window.updateSy(this.value)">
      </div>
      <div class="slider-group">
        <label>Escala Z: <span id="sz-value">1</span></label>
        <input id="sz-slider" type="range" min="0.1" max="3" step="0.01" value="1" onchange="window.updateSz(this.value)">
      </div>
    </div>

    <div class="panel-section">
      <h3>Shading Model</h3>
      <button onclick="window.setShading('flat')">Flat</button>
      <button onclick="window.setShading('gouraud')">Gouraud</button>
      <button onclick="window.setShading('phong')">Phong</button>
      <button onclick="window.setShading('blinn')">Blinn-Phong</button>
    </div>

    <div class="panel-section">
      <h3>Visualization</h3>
      <button onclick="window.setViz('lit')">Lit (Default)</button>
      <button onclick="window.setViz('normals')">Normals</button>
      <button onclick="window.setViz('wireframe')">Wireframe</button>
      <button onclick="window.setViz('texture')">Texture</button>
    </div>

    <div class="panel-section">
      <h3>Material</h3>
      <div class="slider-group">
        <label>Ambient (Ka): <span id="ka-value">0.5</span></label>
        <input id="ka-slider" type="range" min="0" max="1" step="0.01" value="0.5" onchange="window.updateKa(this.value)">
      </div>
      <div class="slider-group">
        <label>Diffuse (Kd): <span id="kd-value">0.5</span></label>
        <input id="kd-slider" type="range" min="0" max="1" step="0.01" value="0.5" onchange="window.updateKd(this.value)">
      </div>
      <div class="slider-group">
        <label>Specular (Ks): <span id="ks-value">0.5</span></label>
        <input id="ks-slider" type="range" min="0" max="1" step="0.01" value="0.5" onchange="window.updateKs(this.value)">
      </div>
      <div class="slider-group">
        <label>Shininess (n): <span id="shininess-value">50</span></label>
        <input id="shininess-slider" type="range" min="1" max="128" step="1" value="50" onchange="window.updateShininess(this.value)">
      </div>
      <div class="slider-group">
        <label>Object color</label>
        <input id="object-color" type="color" value="#33ccff" onchange="window.updateObjectColor(this.value)">
      </div>
    </div>

    <div class="panel-section">
      <h3>Light</h3>
      <div class="slider-group">
        <label>X: <span id="light-x">5</span></label>
        <input id="light-x-slider" type="range" min="-10" max="10" step="0.1" value="5" onchange="window.updateLightX(this.value)">
      </div>
      <div class="slider-group">
        <label>Y: <span id="light-y">5</span></label>
        <input id="light-y-slider" type="range" min="0" max="10" step="0.1" value="5" onchange="window.updateLightY(this.value)">
      </div>
      <div class="slider-group">
        <label>Z: <span id="light-z">5</span></label>
        <input id="light-z-slider" type="range" min="-10" max="10" step="0.1" value="5" onchange="window.updateLightZ(this.value)">
      </div>
      <div class="slider-group">
        <label>Light color</label>
        <input id="light-color" type="color" value="#ffe6b3" onchange="window.updateLightColor(this.value)">
      </div>
      <div class="checkbox-group">
        <label><input id="auto-rotate" type="checkbox" onchange="window.toggleAutoRotate(this.checked)"> Auto-rotate</label>
      </div>
    </div>

    <div class="panel-section">
      <h3>Texture</h3>
      <button onclick="window.loadTexture()">Load Texture</button>
      <div class="checkbox-group">
        <label><input type="checkbox" id="use-texture" onchange="window.toggleTexture(this.checked)"> Use texture</label>
      </div>
      <div class="checkbox-group">
        <label><input type="checkbox" id="spherical-uv-mode" onchange="window.toggleSphericalUvMode(this.checked)"> Spherical UV (Selected)</label>
      </div>
    </div>
  `;
}

const shader = device.createShaderModule({
  label: 'Graphics Pipeline Shader',
  code: shaderCode,
});
const pipeline = device.createRenderPipeline({
  label: 'Graphics Pipeline',
  layout: 'auto',
  vertex: {
    module: shader,
    entryPoint: 'vs_main',
    buffers: [
      {
        arrayStride: 12,
        attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }],
      },
      {
        arrayStride: 12,
        attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x3' }],
      },
      {
        arrayStride: 8,
        attributes: [{ shaderLocation: 2, offset: 0, format: 'float32x2' }],
      },
    ],
  },
  fragment: {
    module: shader,
    entryPoint: 'fs_main',
    targets: [{ format }, { format: normalBufferFormat }],
  },
  primitive: {
    topology: 'triangle-list',
    cullMode: 'back',
  },
  depthStencil: {
    format: 'depth24plus',
    depthWriteEnabled: true,
    depthCompare: 'less',
  },
});

const wireframeRenderer = new WireframeRenderer(device, format, normalBufferFormat, 'depth24plus');

const normalPreviewShaderCode = `
@group(0) @binding(0) var normalSampler: sampler;
@group(0) @binding(1) var normalTex: texture_2d<f32>;

struct VsOut {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vi: u32) -> VsOut {
  var pos = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -3.0),
    vec2<f32>(-1.0, 1.0),
    vec2<f32>(3.0, 1.0)
  );
  var uv = array<vec2<f32>, 3>(
    vec2<f32>(0.0, 2.0),
    vec2<f32>(0.0, 0.0),
    vec2<f32>(2.0, 0.0)
  );
  var out: VsOut;
  out.position = vec4<f32>(pos[vi], 0.0, 1.0);
  out.uv = uv[vi];
  return out;
}

@fragment
fn fs_main(input: VsOut) -> @location(0) vec4<f32> {
  let n = textureSample(normalTex, normalSampler, input.uv).xyz;
  return vec4<f32>(n * 0.5 + vec3<f32>(0.5), 1.0);
}
`;

const normalPreviewShader = device.createShaderModule({
  label: 'Normal Preview Shader',
  code: normalPreviewShaderCode,
});

const normalPreviewPipeline = device.createRenderPipeline({
  label: 'Normal Preview Pipeline',
  layout: 'auto',
  vertex: {
    module: normalPreviewShader,
    entryPoint: 'vs_main',
  },
  fragment: {
    module: normalPreviewShader,
    entryPoint: 'fs_main',
    targets: [{ format }],
  },
  primitive: {
    topology: 'triangle-list',
  },
});

const deferredFromNormalShaderCode = `
struct Uniforms {
  mvp: mat4x4<f32>,
  model: mat4x4<f32>,
  view: mat4x4<f32>,
  lightPos: vec3<f32>,
  padding1: f32,
  cameraPos: vec3<f32>,
  padding2: f32,
  ka: f32,
  kd: f32,
  ks: f32,
  shininess: f32,
  objectColor: vec4<f32>,
  lightColor: vec4<f32>,
  shadingMode: u32,
  useTexture: u32,
  visualizationMode: u32,
  padding3: u32,
};

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var linearSampler: sampler;
@group(0) @binding(2) var albedoTex: texture_2d<f32>;
@group(0) @binding(3) var normalTex: texture_2d<f32>;

struct VertexInput {
  @location(0) position: vec3<f32>,
  @location(1) texCoord: vec2<f32>,
};

struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) worldPos: vec3<f32>,
  @location(1) texCoord: vec2<f32>,
  @location(2) gouraudColor: vec3<f32>,
};

fn computeLighting(normal: vec3<f32>, worldPos: vec3<f32>, baseColor: vec3<f32>) -> vec3<f32> {
  // Luz colocada arriba de la camara para la parte de rubrica.
  let lightPos = uniforms.cameraPos + vec3<f32>(0.0, 2.0, 0.0);
  let lightDir = normalize(lightPos - worldPos);
  let viewDir = normalize(uniforms.cameraPos - worldPos);
  let reflectDir = reflect(-lightDir, normal);

  let ambient = uniforms.ka * baseColor;
  let diffuse = uniforms.kd * max(dot(normal, lightDir), 0.0) * baseColor;
  let specular = uniforms.ks * pow(max(dot(viewDir, reflectDir), 0.0), uniforms.shininess) * uniforms.lightColor.rgb;
  return ambient + diffuse + specular;
}

@vertex
fn vs_main(input: VertexInput) -> VertexOutput {
  var out: VertexOutput;
  out.position = uniforms.mvp * vec4<f32>(input.position, 1.0);
  out.worldPos = (uniforms.model * vec4<f32>(input.position, 1.0)).xyz;
  out.texCoord = input.texCoord;

  let ndc = out.position.xy / max(out.position.w, 1e-6);
  let uv = vec2<f32>(ndc.x * 0.5 + 0.5, (-ndc.y) * 0.5 + 0.5);
  let sampledNormal = normalize(textureSampleLevel(normalTex, linearSampler, uv, 0.0).xyz);

  var baseColor = uniforms.objectColor.rgb;
  if (uniforms.useTexture > 0u) {
    baseColor = textureSampleLevel(albedoTex, linearSampler, input.texCoord, 0.0).rgb;
  }
  out.gouraudColor = computeLighting(sampledNormal, out.worldPos, baseColor);

  return out;
}

@fragment
fn fs_main(input: VertexOutput) -> @location(0) vec4<f32> {
  let normalDim = textureDimensions(normalTex);
  let uv = input.position.xy / vec2<f32>(f32(normalDim.x), f32(normalDim.y));
  let sampledNormal = normalize(textureSample(normalTex, linearSampler, uv).xyz);

  var baseColor = uniforms.objectColor.rgb;
  if (uniforms.useTexture > 0u) {
    baseColor = textureSample(albedoTex, linearSampler, input.texCoord).rgb;
  }

  // Gouraud y Phong se apoyan en normal buffer real.
  if (uniforms.shadingMode == 1u) {
    return vec4<f32>(input.gouraudColor, 1.0);
  }
  return vec4<f32>(computeLighting(sampledNormal, input.worldPos, baseColor), 1.0);
}
`;

const deferredFromNormalShader = device.createShaderModule({
  label: 'Deferred From Normal Buffer Shader',
  code: deferredFromNormalShaderCode,
});

const deferredFromNormalPipeline = device.createRenderPipeline({
  label: 'Deferred From Normal Buffer Pipeline',
  layout: 'auto',
  vertex: {
    module: deferredFromNormalShader,
    entryPoint: 'vs_main',
    buffers: [
      {
        arrayStride: 12,
        attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }],
      },
      {
        arrayStride: 8,
        attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x2' }],
      },
    ],
  },
  fragment: {
    module: deferredFromNormalShader,
    entryPoint: 'fs_main',
    targets: [{ format }],
  },
  primitive: {
    topology: 'triangle-list',
    cullMode: 'back',
  },
  depthStencil: {
    format: 'depth24plus',
    depthWriteEnabled: false,
    depthCompare: 'less-equal',
  },
});

const sampler = device.createSampler({
  magFilter: 'linear',
  minFilter: 'linear',
});

function getNormalPreviewBindGroup(): GPUBindGroup {
  if (!normalTexture) throw new Error('Normal texture not created');
  if (normalPreviewBindGroup && normalPreviewTextureRef === normalTexture) {
    return normalPreviewBindGroup;
  }

  normalPreviewBindGroup = device.createBindGroup({
    layout: normalPreviewPipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: sampler },
      { binding: 1, resource: normalTexture.createView() },
    ],
  });
  normalPreviewTextureRef = normalTexture;
  return normalPreviewBindGroup;
}

const camera = new Camera();
const arcball = new ArcballController();
const rasterizer = new BarycentricRasterizer(rasterCanvas);
rasterizer.resizeTo(rasterCanvas.width, rasterCanvas.height);
window.addEventListener('resize', () => {
  rasterizer.resizeTo(canvas.width, canvas.height);
});
const uniformWriter = new UniformWriter();
const scene = new SceneManager(device, pipeline, wireframeRenderer, sampler);

function focusArcballOnObject(selected: SceneObject | null) {
  if (!selected) return;
  const center = selected.getWorldCenter();
  camera.target = [center[0], center[1], center[2]];

  // Arcball alrededor de la esfera envolvente del objeto seleccionado.
  const fitDistance = Math.max(1.5, selected.radius * 2.8);
  camera.distance = Math.max(0.1, Math.min(100, fitDistance));
  arcball.applyToCamera(camera);
}

const ui = new UIController(scene, focusArcballOnObject);

createUI();
ui.bindWindowApi();
scene.clearAndResetWithCube();
ui.syncFromSelected();
focusArcballOnObject(scene.getSelected());
arcball.applyToCamera(camera);

let lastX = 0;
let lastY = 0;
let dragging = false;
let dragMode: 'camera' | 'object' = 'camera';

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  const selected = scene.getSelected();
  dragMode = selected ? 'object' : 'camera';
  if (dragMode === 'camera') {
    const rect = canvas.getBoundingClientRect();
    arcball.beginDrag(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
  }
  lastX = e.clientX;
  lastY = e.clientY;
  dragging = false;
});

canvas.addEventListener('mousemove', (e) => {
  if (!(e.buttons & 1)) return;

  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) dragging = true;

  if (dragMode === 'object') {
    const selected = scene.getSelected();
    if (selected) {
      selected.transform.ry += dx * 0.01;
      selected.transform.rx += dy * 0.01;
    }
  } else {
    const rect = canvas.getBoundingClientRect();
    arcball.drag(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
    arcball.applyToCamera(camera);
  }
  lastX = e.clientX;
  lastY = e.clientY;
});

canvas.addEventListener('mouseup', (e) => {
  if (e.button !== 0) return;
  if (!dragging) {
    const picked = scene.pickObject(e.clientX, e.clientY, camera, canvas);
    if (picked) {
      focusArcballOnObject(picked);
      ui.syncFromSelected();
    }
  } else if (dragMode === 'object') {
    ui.syncFromSelected();
  }
  if (dragMode === 'camera') {
    arcball.endDrag();
  }
  dragMode = 'camera';
  dragging = false;
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camera.distance *= e.deltaY > 0 ? 0.9 : 1.1;
  camera.distance = Math.max(0.1, Math.min(100, camera.distance));
  arcball.applyToCamera(camera);
});

let lastTime = performance.now();

function frame(now: number) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;

  const aspect = canvas.width / canvas.height;
  const objects = scene.getObjects();
  const selectedObject = scene.getSelected();
  const nearPlane = 0.1;
  const proj = mat4.perspective((60 * Math.PI) / 180, aspect, nearPlane, 100.0);
  const view = camera.getViewMatrix();
  const vp = mat4.multiply(proj, view);
  const showNormalsBuffer = selectedObject?.settings.visualizationMode === VisualizationMode.NormalsBuffer;
  const showRasterCpu = selectedObject?.settings.visualizationMode === VisualizationMode.RasterCpu;
  const deferredObjects = objects.filter(
    (obj) =>
      obj.settings.visualizationMode === VisualizationMode.Lit &&
      (obj.settings.shadingMode === ShadingMode.Phong || obj.settings.shadingMode === ShadingMode.Gouraud)
  );
  const currentTextureView = context!.getCurrentTexture().createView();

  if (objects.length === 0) {
    rasterCanvas.style.display = 'none';
    rasterizer.clear();
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: currentTextureView,
          clearValue: { r: 0.06, g: 0.08, b: 0.12, a: 1.0 },
          loadOp: 'clear',
          storeOp: 'store',
        },
        {
          view: normalTexture!.createView(),
          clearValue: { r: 0, g: 0, b: 1, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
      depthStencilAttachment: {
        view: depthTexture!.createView(),
        depthClearValue: 1.0,
        depthLoadOp: 'clear',
        depthStoreOp: 'store',
      },
    });
    pass.end();
    device.queue.submit([encoder.finish()]);
    requestAnimationFrame(frame);
    return;
  }

  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: [
      {
        view: currentTextureView,
        clearValue: { r: 0.06, g: 0.08, b: 0.12, a: 1.0 },
        loadOp: 'clear',
        storeOp: 'store',
      },
      {
        view: normalTexture!.createView(),
        clearValue: { r: 0, g: 0, b: 1, a: 1 },
        loadOp: 'clear',
        storeOp: 'store',
      },
    ],
    depthStencilAttachment: {
      view: depthTexture!.createView(),
      depthClearValue: 1.0,
      depthLoadOp: 'clear',
      depthStoreOp: 'store',
    },
  });

  for (const obj of objects) {
    if (obj.settings.visualizationMode === VisualizationMode.RasterCpu) {
      continue;
    }
    obj.update(dt);

    const model = obj.getModelMatrix();
    const mvp = mat4.multiply(vp, model);

    uniformWriter.update({
      mvp,
      model,
      view,
      lightPos: obj.settings.lightPos,
      cameraPos: camera.position,
      ka: obj.settings.ka,
      kd: obj.settings.kd,
      ks: obj.settings.ks,
      shininess: obj.settings.shininess,
      objectColor: obj.settings.objectColor,
      lightColor: obj.settings.lightColor,
      shadingMode: obj.settings.shadingMode,
      useTexture: obj.settings.useTexture,
      visualizationMode: obj.settings.visualizationMode,
    });

    device.queue.writeBuffer(obj.uniformBuffer, 0, uniformWriter.getRawBuffer());

    if (obj.settings.visualizationMode === VisualizationMode.Wireframe) {
      pass.setPipeline(wireframeRenderer.depthPrepassPipeline);
      pass.setBindGroup(0, obj.wireDepthBindGroup);
      pass.setVertexBuffer(0, obj.buffers.vertexBuffer);
      pass.setIndexBuffer(obj.buffers.indexBuffer, 'uint32');
      pass.drawIndexed(obj.buffers.indexCount);

      pass.setPipeline(wireframeRenderer.linePipeline);
      pass.setBindGroup(0, obj.wireLineBindGroup);
      pass.setVertexBuffer(0, obj.buffers.vertexBuffer);
      pass.setIndexBuffer(obj.buffers.wireframeIndexBuffer, 'uint32');
      pass.drawIndexed(obj.buffers.wireframeIndexCount);
    } else {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, obj.material.getBindGroup());
      pass.setVertexBuffer(0, obj.buffers.vertexBuffer);
      pass.setVertexBuffer(1, obj.buffers.normalBuffer);
      pass.setVertexBuffer(2, obj.buffers.texCoordBuffer);
      pass.setIndexBuffer(obj.buffers.indexBuffer, 'uint32');
      pass.drawIndexed(obj.buffers.indexCount);
    }
  }

  pass.end();
  device.queue.submit([encoder.finish()]);

  if (deferredObjects.length > 0) {
    const deferredEncoder = device.createCommandEncoder();
    const deferredPass = deferredEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: currentTextureView,
          loadOp: 'load',
          storeOp: 'store',
        },
      ],
      depthStencilAttachment: {
        view: depthTexture!.createView(),
        depthClearValue: 1.0,
        depthLoadOp: 'load',
        depthStoreOp: 'store',
      },
    });
    deferredPass.setPipeline(deferredFromNormalPipeline);

    for (const obj of deferredObjects) {
      const deferredBindGroup = device.createBindGroup({
        layout: deferredFromNormalPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: obj.uniformBuffer } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: obj.material.getTextureView() },
          { binding: 3, resource: normalTexture!.createView() },
        ],
      });

      deferredPass.setBindGroup(0, deferredBindGroup);
      deferredPass.setVertexBuffer(0, obj.buffers.vertexBuffer);
      deferredPass.setVertexBuffer(1, obj.buffers.texCoordBuffer);
      deferredPass.setIndexBuffer(obj.buffers.indexBuffer, 'uint32');
      deferredPass.drawIndexed(obj.buffers.indexCount);
    }
    deferredPass.end();
    device.queue.submit([deferredEncoder.finish()]);
  }

  if (showNormalsBuffer) {
    const previewEncoder = device.createCommandEncoder();
    const previewPass = previewEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: currentTextureView,
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    previewPass.setPipeline(normalPreviewPipeline);
    previewPass.setBindGroup(0, getNormalPreviewBindGroup());
    previewPass.draw(3);
    previewPass.end();
    device.queue.submit([previewEncoder.finish()]);
  }

  if (showRasterCpu && selectedObject) {
    rasterCanvas.style.display = 'block';
    rasterizer.render({
      geometry: selectedObject.geometry,
      model: selectedObject.getModelMatrix(),
      view,
      proj,
      near: nearPlane,
      color: selectedObject.settings.objectColor,
    });
  } else {
    rasterCanvas.style.display = 'none';
    rasterizer.clear();
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
