export class WireframeRenderer {
  readonly depthPrepassPipeline: GPURenderPipeline;
  readonly linePipeline: GPURenderPipeline;

  constructor(
    device: GPUDevice,
    colorFormat: GPUTextureFormat,
    normalBufferFormat: GPUTextureFormat,
    depthFormat: GPUTextureFormat
  ) {
    const depthPrepassShader = device.createShaderModule({
      label: 'Wireframe Depth Prepass Shader',
      code: `
struct U {
  mvp: mat4x4<f32>,
};
@group(0) @binding(0) var<uniform> u: U;

struct In {
  @location(0) position: vec3<f32>,
};

struct Out {
  @builtin(position) position: vec4<f32>,
};

@vertex
fn vs_main(input: In) -> Out {
  var out: Out;
  out.position = u.mvp * vec4<f32>(input.position, 1.0);
  return out;
}

@fragment
fn fs_main() -> @location(0) vec4<f32> {
  return vec4<f32>(0.0);
}
`,
    });

    this.depthPrepassPipeline = device.createRenderPipeline({
      label: 'Wireframe Depth Prepass Pipeline',
      layout: 'auto',
      vertex: {
        module: depthPrepassShader,
        entryPoint: 'vs_main',
        buffers: [
          {
            arrayStride: 12,
            attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }],
          },
        ],
      },
      fragment: {
        module: depthPrepassShader,
        entryPoint: 'fs_main',
        targets: [
          { format: colorFormat, writeMask: 0 },
          { format: normalBufferFormat, writeMask: 0 },
        ],
      },
      primitive: {
        topology: 'triangle-list',
        cullMode: 'back',
      },
      depthStencil: {
        format: depthFormat,
        depthWriteEnabled: true,
        depthCompare: 'less',
      },
    });

    const lineShader = device.createShaderModule({
      label: 'Wireframe Lines Shader',
      code: `
struct U {
  mvp: mat4x4<f32>,
};
@group(0) @binding(0) var<uniform> u: U;

struct In {
  @location(0) position: vec3<f32>,
};

struct Out {
  @builtin(position) position: vec4<f32>,
};

@vertex
fn vs_main(input: In) -> Out {
  var out: Out;
  out.position = u.mvp * vec4<f32>(input.position, 1.0);
  return out;
}

@fragment
fn fs_main() -> @location(0) vec4<f32> {
  return vec4<f32>(0.95, 0.98, 1.0, 1.0);
}
`,
    });

    this.linePipeline = device.createRenderPipeline({
      label: 'Wireframe Lines Pipeline',
      layout: 'auto',
      vertex: {
        module: lineShader,
        entryPoint: 'vs_main',
        buffers: [
          {
            arrayStride: 12,
            attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }],
          },
        ],
      },
      fragment: {
        module: lineShader,
        entryPoint: 'fs_main',
        targets: [
          { format: colorFormat },
          { format: normalBufferFormat, writeMask: 0 },
        ],
      },
      primitive: {
        topology: 'line-list',
      },
      depthStencil: {
        format: depthFormat,
        depthWriteEnabled: false,
        depthCompare: 'less-equal',
      },
    });
  }
}
