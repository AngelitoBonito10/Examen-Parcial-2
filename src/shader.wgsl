// Uniforms buffer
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
@group(0) @binding(1) var textureSampler: sampler;
@group(0) @binding(2) var textureData: texture_2d<f32>;

// Vertex shader input
struct VertexInput {
  @location(0) position: vec3<f32>,
  @location(1) normal: vec3<f32>,
  @location(2) texCoord: vec2<f32>,
};

// Vertex shader output
struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) normal: vec3<f32>,
  @location(1) worldPos: vec3<f32>,
  @location(2) texCoord: vec2<f32>,
  @location(3) gouraudColor: vec3<f32>,
  @location(4) @interpolate(flat) flatWorldPos: vec3<f32>,
};

struct FragmentOutput {
  @location(0) color: vec4<f32>,
  @location(1) normalBuffer: vec4<f32>,
};

fn computePhong(normal: vec3<f32>, worldPos: vec3<f32>, baseColor: vec3<f32>) -> vec3<f32> {
  let lightDir = normalize(uniforms.lightPos - worldPos);
  let viewDir = normalize(uniforms.cameraPos - worldPos);
  let reflectDir = reflect(-lightDir, normal);

  let ambient = uniforms.ka * baseColor;
  let diffuse = uniforms.kd * max(0.0, dot(normal, lightDir)) * baseColor;
  let specular = uniforms.ks * pow(max(0.0, dot(viewDir, reflectDir)), uniforms.shininess) * uniforms.lightColor.rgb;

  return ambient + diffuse + specular;
}

fn computeBlinn(normal: vec3<f32>, worldPos: vec3<f32>, baseColor: vec3<f32>) -> vec3<f32> {
  let lightDir = normalize(uniforms.lightPos - worldPos);
  let viewDir = normalize(uniforms.cameraPos - worldPos);
  let halfDir = normalize(lightDir + viewDir);

  let ambient = uniforms.ka * baseColor;
  let diffuse = uniforms.kd * max(0.0, dot(normal, lightDir)) * baseColor;
  let specular = uniforms.ks * pow(max(0.0, dot(normal, halfDir)), uniforms.shininess) * uniforms.lightColor.rgb;

  return ambient + diffuse + specular;
}

@vertex
fn vs_main(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;

  let worldPos = (uniforms.model * vec4<f32>(input.position, 1.0)).xyz;
  let normal = normalize((uniforms.model * vec4<f32>(input.normal, 0.0)).xyz);
  output.position = uniforms.mvp * vec4<f32>(input.position, 1.0);
  output.worldPos = worldPos;
  output.normal = normal;
  output.texCoord = input.texCoord;
  output.gouraudColor = computePhong(normal, worldPos, uniforms.objectColor.rgb);
  output.flatWorldPos = worldPos;

  return output;
}

@fragment
fn fs_main(input: VertexOutput) -> FragmentOutput {
  let normal = normalize(input.normal);
  let needsTextureSample = uniforms.useTexture > 0u || uniforms.visualizationMode == 3u;
  var texColor = vec3<f32>(1.0, 1.0, 1.0);
  if (needsTextureSample) {
    texColor = textureSample(textureData, textureSampler, input.texCoord).rgb;
  }

  var baseColor = uniforms.objectColor.rgb;
  if (uniforms.useTexture > 0u) {
    baseColor = texColor;
  }

  var activeNormal = normal;
  var shadingWorldPos = input.worldPos;
  var finalColor = computeBlinn(activeNormal, shadingWorldPos, baseColor);

  if (uniforms.shadingMode == 0u) {
    var flatNormal = normalize(cross(dpdx(input.worldPos), dpdy(input.worldPos)));
    let viewDir = normalize(uniforms.cameraPos - input.flatWorldPos);
    if (dot(flatNormal, viewDir) < 0.0) {
      flatNormal = -flatNormal;
    }
    activeNormal = flatNormal;
    shadingWorldPos = input.flatWorldPos;
    finalColor = computePhong(activeNormal, shadingWorldPos, baseColor);
  } else if (uniforms.shadingMode == 1u) {
    // Gouraud: luz calculada en vertice e interpolada.
    finalColor = input.gouraudColor;
    if (uniforms.useTexture > 0u) {
      finalColor *= texColor;
    }
  } else if (uniforms.shadingMode == 2u) {
    // Phong "forward" base; en demo tambien existe pase Phong desde normal buffer real.
    finalColor = computePhong(activeNormal, shadingWorldPos, baseColor);
  }

  if (uniforms.visualizationMode == 1u) {
    finalColor = activeNormal * 0.5 + vec3<f32>(0.5, 0.5, 0.5);
  } else if (uniforms.visualizationMode == 3u) {
    finalColor = texColor;
  }

  var out: FragmentOutput;
  out.color = vec4<f32>(finalColor, 1.0);
  // Buffer real de normales por fragmento en espacio de shading (aqui: world-space).
  out.normalBuffer = vec4<f32>(activeNormal, 1.0);
  return out;
}
