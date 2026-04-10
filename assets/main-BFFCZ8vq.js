(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const i of document.querySelectorAll('link[rel="modulepreload"]'))n(i);new MutationObserver(i=>{for(const o of i)if(o.type==="childList")for(const s of o.addedNodes)s.tagName==="LINK"&&s.rel==="modulepreload"&&n(s)}).observe(document,{childList:!0,subtree:!0});function e(i){const o={};return i.integrity&&(o.integrity=i.integrity),i.referrerPolicy&&(o.referrerPolicy=i.referrerPolicy),i.crossOrigin==="use-credentials"?o.credentials="include":i.crossOrigin==="anonymous"?o.credentials="omit":o.credentials="same-origin",o}function n(i){if(i.ep)return;i.ep=!0;const o=e(i);fetch(i.href,o)}})();const me=`// Uniforms buffer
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
`,w={identity:()=>{const a=new Float32Array(16);return a[0]=a[5]=a[10]=a[15]=1,a},translation:(a,t,e)=>{const n=w.identity();return n[12]=a,n[13]=t,n[14]=e,n},scaling:(a,t,e)=>{const n=w.identity();return n[0]=a,n[5]=t,n[10]=e,n},rotationX:a=>{const t=w.identity(),e=Math.cos(a),n=Math.sin(a);return t[5]=e,t[6]=n,t[9]=-n,t[10]=e,t},rotationY:a=>{const t=w.identity(),e=Math.cos(a),n=Math.sin(a);return t[0]=e,t[2]=-n,t[8]=n,t[10]=e,t},rotationZ:a=>{const t=w.identity(),e=Math.cos(a),n=Math.sin(a);return t[0]=e,t[1]=n,t[4]=-n,t[5]=e,t},multiply:(a,t)=>{const e=new Float32Array(16);for(let n=0;n<4;n++)for(let i=0;i<4;i++)e[n*4+i]=a[0*4+i]*t[n*4+0]+a[1*4+i]*t[n*4+1]+a[2*4+i]*t[n*4+2]+a[3*4+i]*t[n*4+3];return e},perspective:(a,t,e,n)=>{const i=new Float32Array(16),o=1/Math.tan(a/2),s=1/(e-n);return i[0]=o/t,i[5]=o,i[10]=(n+e)*s,i[11]=-1,i[14]=2*n*e*s,i},lookAt:(a,t,e)=>{const n=new Float32Array(16);let i=a[0]-t[0],o=a[1]-t[1],s=a[2]-t[2],r=Math.sqrt(i*i+o*o+s*s);i/=r,o/=r,s/=r;let l=e[1]*s-e[2]*o,c=e[2]*i-e[0]*s,u=e[0]*o-e[1]*i;r=Math.sqrt(l*l+c*c+u*u),l/=r,c/=r,u/=r;const d=o*u-s*c,p=s*l-i*u,x=i*c-o*l;return n[0]=l,n[1]=d,n[2]=i,n[4]=c,n[5]=p,n[6]=o,n[8]=u,n[9]=x,n[10]=s,n[12]=-(l*a[0]+c*a[1]+u*a[2]),n[13]=-(d*a[0]+p*a[1]+x*a[2]),n[14]=-(i*a[0]+o*a[1]+s*a[2]),n[15]=1,n}};class ge{position=[0,0,3];target=[0,0,0];up=[0,1,0];theta=0;phi=Math.PI/4;distance=3;getViewMatrix(){return w.lookAt(this.position,this.target,this.up)}updateFromAngles(){this.position=[this.distance*Math.sin(this.phi)*Math.sin(this.theta),this.distance*Math.cos(this.phi),this.distance*Math.sin(this.phi)*Math.cos(this.theta)]}handleMouseMove(t,e){this.theta+=t*.01,this.phi+=e*.01,this.phi=Math.max(.1,Math.min(Math.PI-.1,this.phi)),this.updateFromAngles()}handleZoom(t){this.distance*=t>0?.9:1.1,this.distance=Math.max(.1,Math.min(100,this.distance)),this.updateFromAngles()}reset(){this.position=[0,0,3],this.theta=0,this.phi=Math.PI/4,this.distance=3}}class W{static generateCube(t=2){const e=t/2,n=new Float32Array([-e,-e,e,e,-e,e,e,e,e,-e,e,e,e,-e,-e,-e,-e,-e,-e,e,-e,e,e,-e,-e,-e,-e,-e,-e,e,-e,e,e,-e,e,-e,e,-e,e,e,-e,-e,e,e,-e,e,e,e,-e,e,e,e,e,e,e,e,-e,-e,e,-e,-e,-e,-e,e,-e,-e,e,-e,e,-e,-e,e]),i=new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1,0,0,-1,0,0,-1,0,0,-1,0,0,-1,-1,0,0,-1,0,0,-1,0,0,-1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,0,1,0,0,1,0,0,1,0,0,1,0,0,-1,0,0,-1,0,0,-1,0,0,-1,0]),o=new Float32Array([0,1,1,1,1,0,0,0,0,1,1,1,1,0,0,0,0,1,1,1,1,0,0,0,0,1,1,1,1,0,0,0,0,1,1,1,1,0,0,0,0,1,1,1,1,0,0,0]),s=new Uint32Array([0,1,2,0,2,3,4,5,6,4,6,7,8,9,10,8,10,11,12,13,14,12,14,15,16,17,18,16,18,19,20,21,22,20,22,23]);return{vertices:n,normals:i,texCoords:o,indices:s,vertexCount:s.length}}static generateSphere(t=1,e=32,n=16){const i=[],o=[],s=[],r=[];for(let l=0;l<=n;l++){const c=l/n*Math.PI,u=Math.sin(c),d=Math.cos(c);for(let p=0;p<=e;p++){const x=p/e*2*Math.PI,f=Math.sin(x),h=Math.cos(x),m=t*u*h,g=t*d,P=t*u*f;i.push(m,g,P),o.push(u*h,d,u*f),s.push(p/e,l/n)}}for(let l=0;l<n;l++)for(let c=0;c<e;c++){const u=l*(e+1)+c,d=u+e+1;r.push(u,d,u+1),r.push(d,d+1,u+1)}return{vertices:new Float32Array(i),normals:new Float32Array(o),texCoords:new Float32Array(s),indices:new Uint32Array(r),vertexCount:r.length}}}class ue{static recompute(t,e){const n=new Float32Array(t.length);for(let i=0;i<e.length;i+=3){const o=e[i]*3,s=e[i+1]*3,r=e[i+2]*3,l=t[o],c=t[o+1],u=t[o+2],d=t[s],p=t[s+1],x=t[s+2],f=t[r],h=t[r+1],m=t[r+2],g=d-l,P=p-c,v=x-u,T=f-l,S=h-c,C=m-u;let z=P*C-v*S,M=v*T-g*C,I=g*S-P*T;const U=Math.hypot(z,M,I);U>1e-8?(z/=U,M/=U,I/=U):(z=0,M=0,I=1),n[o]+=z,n[o+1]+=M,n[o+2]+=I,n[s]+=z,n[s+1]+=M,n[s+2]+=I,n[r]+=z,n[r+1]+=M,n[r+2]+=I}for(let i=0;i<n.length;i+=3){const o=n[i],s=n[i+1],r=n[i+2],l=Math.hypot(o,s,r);l>1e-8?(n[i]=o/l,n[i+1]=s/l,n[i+2]=r/l):(n[i]=0,n[i+1]=0,n[i+2]=1)}return n}}const xe=[125,125,125],ve=125,be=[.217,1.575,0],we=[-3,0,-2],ye=[3.434,3.15,2];class Pe{static fitForModel(t,e){const n=e.toLowerCase();if(n.includes("beacon")){this.fitBySphere(t,xe,ve,1.1),this.ensureStableDemoSize(t,2);return}if(n.includes("teapot")){this.fitByBox(t,we,ye,be,2),this.ensureStableDemoSize(t,2);return}this.fitByAutoAabb(t,2)}static ensureStableDemoSize(t,e){const n=this.measureMaxAabbSize(t);(n>e*1.15||n<e*.35)&&this.fitByAutoAabb(t,e)}static measureMaxAabbSize(t){let e=Number.POSITIVE_INFINITY,n=Number.POSITIVE_INFINITY,i=Number.POSITIVE_INFINITY,o=Number.NEGATIVE_INFINITY,s=Number.NEGATIVE_INFINITY,r=Number.NEGATIVE_INFINITY;for(let l=0;l<t.length;l+=3){const c=t[l],u=t[l+1],d=t[l+2];c<e&&(e=c),u<n&&(n=u),d<i&&(i=d),c>o&&(o=c),u>s&&(s=u),d>r&&(r=d)}return Math.max(o-e,s-n,r-i,1e-6)}static fitBySphere(t,e,n,i){const o=i/Math.max(n,1e-6);for(let s=0;s<t.length;s+=3)t[s]=(t[s]-e[0])*o,t[s+1]=(t[s+1]-e[1])*o,t[s+2]=(t[s+2]-e[2])*o}static fitByBox(t,e,n,i,o){const s=n[0]-e[0],r=n[1]-e[1],l=n[2]-e[2],c=Math.max(s,r,l,1e-6),u=o/c;for(let d=0;d<t.length;d+=3)t[d]=(t[d]-i[0])*u,t[d+1]=(t[d+1]-i[1])*u,t[d+2]=(t[d+2]-i[2])*u}static fitByAutoAabb(t,e){let n=Number.POSITIVE_INFINITY,i=Number.POSITIVE_INFINITY,o=Number.POSITIVE_INFINITY,s=Number.NEGATIVE_INFINITY,r=Number.NEGATIVE_INFINITY,l=Number.NEGATIVE_INFINITY;for(let g=0;g<t.length;g+=3){const P=t[g],v=t[g+1],T=t[g+2];P<n&&(n=P),v<i&&(i=v),T<o&&(o=T),P>s&&(s=P),v>r&&(r=v),T>l&&(l=T)}const c=(n+s)*.5,u=(i+r)*.5,d=(o+l)*.5,p=s-n,x=r-i,f=l-o,h=Math.max(p,x,f,1e-6),m=e/h;for(let g=0;g<t.length;g+=3)t[g]=(t[g]-c)*m,t[g+1]=(t[g+1]-u)*m,t[g+2]=(t[g+2]-d)*m}}class L{static hasUsefulUv(t){if(t.length===0)return!1;let e=Number.POSITIVE_INFINITY,n=Number.NEGATIVE_INFINITY,i=Number.POSITIVE_INFINITY,o=Number.NEGATIVE_INFINITY;for(let l=0;l<t.length;l+=2){const c=t[l],u=t[l+1];if(!Number.isFinite(c)||!Number.isFinite(u))return!1;c<e&&(e=c),c>n&&(n=c),u<i&&(i=u),u>o&&(o=u)}const s=n-e,r=o-i;return s>1e-4||r>1e-4}static spherical(t){const e=new Float32Array(t.length/3*2);for(let n=0,i=0;n<t.length;n+=3,i+=2){const o=t[n],s=t[n+1],r=t[n+2],l=Math.max(1e-8,Math.hypot(o,s,r)),c=o/l,u=s/l,d=r/l,p=.5+Math.atan2(d,c)/(2*Math.PI),x=.5-Math.asin(Math.max(-1,Math.min(1,u)))/Math.PI;e[i]=p,e[i+1]=x}return e}}class Te{static parse(t,e={}){const n=e.sourceName??"obj-model",i=e.forceSphericalUv??!1,o=[],s=[],r=[],l=[],c=[],u=new Map,d=t.split(/\r?\n/);for(const g of d){const P=g.trim();if(P.length===0||P.startsWith("#"))continue;const v=P.split(/\s+/),T=v[0];if(T==="v"&&v.length>=4){o.push([parseFloat(v[1]),parseFloat(v[2]),parseFloat(v[3])]);continue}if(T==="vt"&&v.length>=3){s.push([parseFloat(v[1]),parseFloat(v[2])]);continue}if(T==="f"&&v.length>=4){const S=v.slice(1).map(C=>this.parseFaceRef(C));for(let C=1;C<S.length-1;C++){const z=[S[0],S[C],S[C+1]];for(const M of z){const I=this.resolveVertex(M,o,s,r,l,u);c.push(I)}}}}if(r.length===0||c.length===0)throw new Error("El archivo OBJ no contiene caras renderizables");const p=new Float32Array(r),x=new Uint32Array(c);Pe.fitForModel(p,n);let f=new Float32Array(l);const h=L.hasUsefulUv(f);(i||!h)&&(f=L.spherical(p));const m=ue.recompute(p,x);return{vertices:p,normals:m,texCoords:f,indices:x,vertexCount:x.length}}static parseFaceRef(t){const[e,n]=t.split("/"),i=parseInt(e,10);if(!Number.isFinite(i))throw new Error(`Referencia de vertice invalida: "${t}"`);const o=n&&n.length>0?parseInt(n,10):null;return{v:i,vt:Number.isFinite(o)?o:null}}static resolveVertex(t,e,n,i,o,s){const r=`${t.v}/${t.vt??""}`,l=s.get(r);if(l!==void 0)return l;const c=this.resolveIndex(t.v,e.length);if(c<0||c>=e.length)throw new Error(`Indice de posicion fuera de rango: ${t.v}`);const u=e[c];if(i.push(u[0],u[1],u[2]),t.vt!==null){const p=this.resolveIndex(t.vt,n.length);if(p>=0&&p<n.length){const x=n[p];o.push(x[0],x[1])}else o.push(0,0)}else o.push(0,0);const d=i.length/3-1;return s.set(r,d),d}static resolveIndex(t,e){return t>0?t-1:t<0?e+t:-1}}class Se{rotation=[0,0,0,1];lastPoint=[0,0,1];active=!1;beginDrag(t,e,n,i){this.active=!0,this.lastPoint=this.projectToSphere(t,e,n,i)}drag(t,e,n,i){if(!this.active)return;const o=this.projectToSphere(t,e,n,i),s=this.quatFromVectors(this.lastPoint,o);this.rotation=this.normalizeQuat(this.mulQuat(s,this.rotation)),this.lastPoint=o}endDrag(){this.active=!1}applyToCamera(t){const e=[0,0,t.distance],n=this.rotateVector(e,this.rotation);t.position=[t.target[0]+n[0],t.target[1]+n[1],t.target[2]+n[2]]}projectToSphere(t,e,n,i){const o=2*t/Math.max(1,n)-1,s=1-2*e/Math.max(1,i),r=o*o+s*s;if(r<=1)return[o,s,Math.sqrt(1-r)];const l=Math.sqrt(r);return[o/l,s/l,0]}quatFromVectors(t,e){const n=Math.max(-1,Math.min(1,t[0]*e[0]+t[1]*e[1]+t[2]*e[2])),i=t[1]*e[2]-t[2]*e[1],o=t[2]*e[0]-t[0]*e[2],s=t[0]*e[1]-t[1]*e[0],r=[i,o,s,1+n];return this.normalizeQuat(r)}mulQuat(t,e){return[t[3]*e[0]+t[0]*e[3]+t[1]*e[2]-t[2]*e[1],t[3]*e[1]-t[0]*e[2]+t[1]*e[3]+t[2]*e[0],t[3]*e[2]+t[0]*e[1]-t[1]*e[0]+t[2]*e[3],t[3]*e[3]-t[0]*e[0]-t[1]*e[1]-t[2]*e[2]]}normalizeQuat(t){const e=Math.hypot(t[0],t[1],t[2],t[3]);return e<1e-8?[0,0,0,1]:[t[0]/e,t[1]/e,t[2]/e,t[3]/e]}rotateVector(t,e){const n=[t[0],t[1],t[2],0],i=[-e[0],-e[1],-e[2],e[3]],o=this.mulQuat(this.mulQuat(e,n),i);return[o[0],o[1],o[2]]}}class Ce{static EPS=1e-6;static clipAgainstNearPlane(t,e){const n=r=>r[2]<=-e+this.EPS,i=t.slice(),o=[],s=r=>{if(o.length===0){o.push(r);return}const l=o[o.length-1],c=r[0]-l[0],u=r[1]-l[1],d=r[2]-l[2];c*c+u*u+d*d>this.EPS*this.EPS&&o.push(r)};for(let r=0;r<i.length;r++){const l=i[r],c=i[(r+1)%i.length],u=n(l),d=n(c);u&&d?s(c):u&&!d?s(this.intersectNear(l,c,e)):!u&&d&&(s(this.intersectNear(l,c,e)),s(c))}return o}static intersectNear(t,e,n){const i=-n,o=e[2]-t[2],s=Math.abs(o)<this.EPS?0:(i-t[2])/o,r=Math.max(0,Math.min(1,s));return[t[0]+(e[0]-t[0])*r,t[1]+(e[1]-t[1])*r,i]}}class Me{constructor(t){this.canvas=t;const e=t.getContext("2d");if(!e)throw new Error("No se pudo crear contexto 2D para raster manual");this.ctx=e}ctx;depth=new Float32Array(1);resizeTo(t,e){this.canvas.width=Math.max(1,Math.floor(t)),this.canvas.height=Math.max(1,Math.floor(e)),this.depth=new Float32Array(this.canvas.width*this.canvas.height)}render(t){const e=this.canvas.width,n=this.canvas.height;if(e<=0||n<=0)return;const i=this.ctx.createImageData(e,n);this.depth.fill(Number.POSITIVE_INFINITY);const o=this.mulMat4(t.proj,this.mulMat4(t.view,t.model)),s=this.transformToViewPositions(t.geometry.vertices,t.model,t.view);for(let r=0;r<t.geometry.indices.length;r+=3){const l=t.geometry.indices[r],c=t.geometry.indices[r+1],u=t.geometry.indices[r+2],d=[[s[l*3],s[l*3+1],s[l*3+2]],[s[c*3],s[c*3+1],s[c*3+2]],[s[u*3],s[u*3+1],s[u*3+2]]],p=Ce.clipAgainstNearPlane(d,t.near);if(!(p.length<3))for(let x=1;x<p.length-1;x++){const f=p[0],h=p[x],m=p[x+1];this.rasterTriangle(i.data,e,n,o,f,h,m,t.color)}}this.ctx.putImageData(i,0,0)}clear(){this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height)}transformToViewPositions(t,e,n){const i=new Float32Array(t.length),o=this.mulMat4(n,e);for(let s=0;s<t.length;s+=3){const r=this.mulMat4Vec4(o,[t[s],t[s+1],t[s+2],1]);i[s]=r[0],i[s+1]=r[1],i[s+2]=r[2]}return i}rasterTriangle(t,e,n,i,o,s,r,l){const c=this.project(i,o,e,n),u=this.project(i,s,e,n),d=this.project(i,r,e,n);if(!c||!u||!d)return;const p=Math.max(0,Math.floor(Math.min(c.x,u.x,d.x))),x=Math.min(e-1,Math.ceil(Math.max(c.x,u.x,d.x))),f=Math.max(0,Math.floor(Math.min(c.y,u.y,d.y))),h=Math.min(n-1,Math.ceil(Math.max(c.y,u.y,d.y))),m=(u.y-d.y)*(c.x-d.x)+(d.x-u.x)*(c.y-d.y);if(Math.abs(m)<1e-8)return;const g=Math.round(l[0]*255),P=Math.round(l[1]*255),v=Math.round(l[2]*255);for(let T=f;T<=h;T++)for(let S=p;S<=x;S++){const C=S+.5,z=T+.5,M=((u.y-d.y)*(C-d.x)+(d.x-u.x)*(z-d.y))/m,I=((d.y-c.y)*(C-d.x)+(c.x-d.x)*(z-d.y))/m,U=1-M-I;if(M<0||I<0||U<0)continue;const ie=M*c.z+I*u.z+U*d.z,X=T*e+S;if(ie>=this.depth[X])continue;this.depth[X]=ie;const R=X*4;t[R]=g,t[R+1]=P,t[R+2]=v,t[R+3]=255}}project(t,e,n,i){const o=this.mulMat4Vec4(t,[e[0],e[1],e[2],1]);if(o[3]<=1e-6)return null;const s=o[0]/o[3],r=o[1]/o[3],l=o[2]/o[3],c=(s*.5+.5)*n,u=(1-(r*.5+.5))*i,d=l*.5+.5;return{x:c,y:u,z:d}}mulMat4Vec4(t,e){return[t[0]*e[0]+t[4]*e[1]+t[8]*e[2]+t[12]*e[3],t[1]*e[0]+t[5]*e[1]+t[9]*e[2]+t[13]*e[3],t[2]*e[0]+t[6]*e[1]+t[10]*e[2]+t[14]*e[3],t[3]*e[0]+t[7]*e[1]+t[11]*e[2]+t[15]*e[3]]}mulMat4(t,e){const n=new Float32Array(16);for(let i=0;i<4;i++)for(let o=0;o<4;o++)n[i*4+o]=t[0*4+o]*e[i*4+0]+t[1*4+o]*e[i*4+1]+t[2*4+o]*e[i*4+2]+t[3*4+o]*e[i*4+3];return n}}class Ie{depthPrepassPipeline;linePipeline;constructor(t,e,n,i){const o=t.createShaderModule({label:"Wireframe Depth Prepass Shader",code:`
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
`});this.depthPrepassPipeline=t.createRenderPipeline({label:"Wireframe Depth Prepass Pipeline",layout:"auto",vertex:{module:o,entryPoint:"vs_main",buffers:[{arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:"float32x3"}]}]},fragment:{module:o,entryPoint:"fs_main",targets:[{format:e,writeMask:0},{format:n,writeMask:0}]},primitive:{topology:"triangle-list",cullMode:"back"},depthStencil:{format:i,depthWriteEnabled:!0,depthCompare:"less"}});const s=t.createShaderModule({label:"Wireframe Lines Shader",code:`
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
`});this.linePipeline=t.createRenderPipeline({label:"Wireframe Lines Pipeline",layout:"auto",vertex:{module:s,entryPoint:"vs_main",buffers:[{arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:"float32x3"}]}]},fragment:{module:s,entryPoint:"fs_main",targets:[{format:e},{format:n,writeMask:0}]},primitive:{topology:"line-list"},depthStencil:{format:i,depthWriteEnabled:!1,depthCompare:"less-equal"}})}}if(!navigator.gpu)throw new Error("WebGPU not supported");const y=document.querySelector("#gfx-main");if(!y)throw new Error("Canvas #gfx-main not found");const F=document.querySelector("#cpu-raster");if(!F)throw new Error("Canvas #cpu-raster not found");const de=await navigator.gpu.requestAdapter();if(!de)throw new Error("No GPU adapter found");const b=await de.requestDevice(),J=y.getContext("webgpu");if(!J)throw new Error("Could not get WebGPU context");const D=navigator.gpu.getPreferredCanvasFormat();let j=null,B=null;const Q="rgba16float";let A=null,q=null;function he(){y.width=Math.max(1,Math.floor(window.innerWidth*devicePixelRatio)),y.height=Math.max(1,Math.floor(window.innerHeight*devicePixelRatio)),F.width=y.width,F.height=y.height,J.configure({device:b,format:D,alphaMode:"premultiplied"}),j?.destroy(),B?.destroy(),j=b.createTexture({size:[y.width,y.height],format:"depth24plus",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_DST}),B=b.createTexture({size:[y.width,y.height],format:Q,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}),A=null,q=null}he();window.addEventListener("resize",he);const Ne={ka:.5,kd:.5,ks:.5,shininess:50,objectColor:[.2,.8,1,1],lightColor:[1,230/255,179/255,1],lightPos:[5,5,5],autoRotate:!1,rotation:0,useTexture:!1,sphericalUvMode:!1,shadingMode:3,visualizationMode:0};function ze(a=Ne){return{ka:a.ka,kd:a.kd,ks:a.ks,shininess:a.shininess,objectColor:[...a.objectColor],lightColor:[...a.lightColor],lightPos:[...a.lightPos],autoRotate:a.autoRotate,rotation:a.rotation,useTexture:a.useTexture,sphericalUvMode:a.sphericalUvMode,shadingMode:a.shadingMode,visualizationMode:a.visualizationMode}}class Be{raw=new ArrayBuffer(288);f32=new Float32Array(this.raw);u32=new Uint32Array(this.raw);update(t){this.f32.set(t.mvp,0),this.f32.set(t.model,16),this.f32.set(t.view,32),this.f32[48]=t.lightPos[0],this.f32[49]=t.lightPos[1],this.f32[50]=t.lightPos[2],this.f32[51]=0,this.f32[52]=t.cameraPos[0],this.f32[53]=t.cameraPos[1],this.f32[54]=t.cameraPos[2],this.f32[55]=0,this.f32[56]=t.ka,this.f32[57]=t.kd,this.f32[58]=t.ks,this.f32[59]=t.shininess,this.f32[60]=t.objectColor[0],this.f32[61]=t.objectColor[1],this.f32[62]=t.objectColor[2],this.f32[63]=t.objectColor[3],this.f32[64]=t.lightColor[0],this.f32[65]=t.lightColor[1],this.f32[66]=t.lightColor[2],this.f32[67]=t.lightColor[3],this.u32[68]=t.shadingMode>>>0,this.u32[69]=t.useTexture?1:0,this.u32[70]=t.visualizationMode>>>0,this.u32[71]=0}getRawBuffer(){return this.raw}}class Fe{static fromTriangles(t){const e=[],n=new Set,i=(o,s)=>{const r=Math.min(o,s),l=Math.max(o,s),c=`${r}_${l}`;n.has(c)||(n.add(c),e.push(r,l))};for(let o=0;o<t.length;o+=3){const s=t[o],r=t[o+1],l=t[o+2];i(s,r),i(r,l),i(l,s)}return new Uint32Array(e)}}class ee{vertexBuffer;normalBuffer;texCoordBuffer;indexBuffer;wireframeIndexBuffer;indexCount;wireframeIndexCount;constructor(t,e,n,i,o,s,r){this.vertexBuffer=t,this.normalBuffer=e,this.texCoordBuffer=n,this.indexBuffer=i,this.wireframeIndexBuffer=o,this.indexCount=s,this.wireframeIndexCount=r}static createBuffer(t,e,n){const i=t.createBuffer({size:e.byteLength,usage:n,mappedAtCreation:!0});return e instanceof Float32Array?new Float32Array(i.getMappedRange()).set(e):new Uint32Array(i.getMappedRange()).set(e),i.unmap(),i}static fromGeometry(t,e){const n=Fe.fromTriangles(e.indices);return new ee(this.createBuffer(t,e.vertices,GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST),this.createBuffer(t,e.normals,GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST),this.createBuffer(t,e.texCoords,GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST),this.createBuffer(t,e.indices,GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST),this.createBuffer(t,n,GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST),e.indices.length,n.length)}destroy(){this.vertexBuffer.destroy(),this.normalBuffer.destroy(),this.texCoordBuffer.destroy(),this.indexBuffer.destroy(),this.wireframeIndexBuffer.destroy()}}class Ve{constructor(t,e,n,i,o){this.device=t,this.pipeline=e,this.uniformBuffer=n,this.sampler=i,this.texture=o,this.bindGroup=this.createBindGroup()}texture;bindGroup;createBindGroup(){return this.device.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:this.uniformBuffer}},{binding:1,resource:this.sampler},{binding:2,resource:this.texture.createView()}]})}createTextureFromBitmap(t){const e=this.device.createTexture({size:[t.width,t.height,1],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});return this.device.queue.copyExternalImageToTexture({source:t},{texture:e},[t.width,t.height]),e}async decodeFile(t){try{return await createImageBitmap(t)}catch{const e=URL.createObjectURL(t);try{const n=await new Promise((i,o)=>{const s=new Image;s.onload=()=>i(s),s.onerror=()=>o(new Error("No se pudo decodificar la imagen seleccionada")),s.src=e});return await createImageBitmap(n)}finally{URL.revokeObjectURL(e)}}}async setTextureFromFile(t){const e=await this.decodeFile(t);try{const n=this.createTextureFromBitmap(e);this.texture.destroy(),this.texture=n,this.bindGroup=this.createBindGroup()}finally{e.close()}}getBindGroup(){return this.bindGroup}getTextureView(){return this.texture.createView()}}class Ue{constructor(t,e,n,i,o,s,r,l,c,u){this.id=t,this.name=e,this.geometry=n,this.uniformBuffer=i,this.wireDepthBindGroup=o,this.wireLineBindGroup=s,this.buffers=r,this.material=l,this.settings=c,this.radius=u,this.originalTexCoords=new Float32Array(this.geometry.texCoords),this.hasOriginalUv=L.hasUsefulUv(this.originalTexCoords)}position=[0,0,0];transform={tx:0,ty:0,tz:0,rx:0,ry:0,rz:0,sx:1,sy:1,sz:1};originalTexCoords;hasOriginalUv;update(t){this.settings.autoRotate&&(this.transform.ry+=t)}getModelMatrix(){const t=w.translation(this.position[0],this.position[1],this.position[2]),e=w.translation(this.transform.tx,this.transform.ty,this.transform.tz),n=w.rotationX(this.transform.rx),i=w.rotationY(this.transform.ry),o=w.rotationZ(this.transform.rz),s=w.scaling(this.transform.sx,this.transform.sy,this.transform.sz),r=w.multiply(o,w.multiply(i,n)),l=w.multiply(e,w.multiply(r,s));return w.multiply(t,l)}getWorldCenter(){return[this.position[0]+this.transform.tx,this.position[1]+this.transform.ty,this.position[2]+this.transform.tz]}setSphericalUvMode(t,e){if(this.settings.sphericalUvMode=t,t){const i=L.spherical(this.geometry.vertices);this.geometry.texCoords=i,e.queue.writeBuffer(this.buffers.texCoordBuffer,0,i);return}if(!this.hasOriginalUv)return;const n=new Float32Array(this.originalTexCoords);this.geometry.texCoords=n,e.queue.writeBuffer(this.buffers.texCoordBuffer,0,n)}destroy(){this.uniformBuffer.destroy(),this.buffers.destroy()}}class O{constructor(t,e,n,i){this.device=t,this.pipeline=e,this.wireframeRenderer=n,this.sampler=i}objects=[];selectedId=null;nextId=1;createDefaultTexture(){const n=new Uint8Array(65536);for(let o=0;o<n.length;o+=4)n[o]=200,n[o+1]=200,n[o+2]=200,n[o+3]=255;const i=this.device.createTexture({size:[128,128,1],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});return this.device.queue.writeTexture({texture:i},n,{bytesPerRow:128*4,rowsPerImage:128},[128,128,1]),i}static computeRadius(t){let e=0;for(let n=0;n<t.length;n+=3){const i=t[n],o=t[n+1],s=t[n+2],r=Math.hypot(i,o,s);r>e&&(e=r)}return Math.max(e,.5)}relayout(){if(this.objects.length===0)return;const t=.9,e=[];let n=0;for(let o=0;o<this.objects.length;o++){const s=Math.max(this.objects[o].radius,.5);if(o===0)e.push(0);else{const r=Math.max(this.objects[o-1].radius,.5);n+=r+s+t,e.push(n)}}const i=(e[0]+e[e.length-1])*.5;for(let o=0;o<this.objects.length;o++)this.objects[o].position=[e[o]-i,0,0]}addGeometry(t,e){const n={vertices:e.vertices,normals:ue.recompute(e.vertices,e.indices),texCoords:e.texCoords,indices:e.indices,vertexCount:e.vertexCount},i=ee.fromGeometry(this.device,n),o=this.device.createBuffer({size:288,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),s=this.device.createBindGroup({layout:this.wireframeRenderer.depthPrepassPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:o}}]}),r=this.device.createBindGroup({layout:this.wireframeRenderer.linePipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:o}}]}),l=new Ve(this.device,this.pipeline,o,this.sampler,this.createDefaultTexture()),c=ze(),u=O.computeRadius(n.vertices),d=new Ue(this.nextId++,t,n,o,s,r,i,l,c,u);return this.objects.push(d),this.relayout(),this.selectedId=d.id,d}removeSelected(){if(this.selectedId===null)return;const t=this.objects.findIndex(e=>e.id===this.selectedId);t!==-1&&(this.objects[t].destroy(),this.objects.splice(t,1),this.relayout(),this.selectedId=this.objects.length>0?this.objects[this.objects.length-1].id:null)}clearAndResetWithCube(){for(const t of this.objects)t.destroy();this.objects.length=0,this.selectedId=null,this.nextId=1,this.addGeometry("Cube",W.generateCube())}getObjects(){return this.objects}listSceneItems(){return this.objects.map(t=>({id:t.id,name:t.name,selected:t.id===this.selectedId}))}selectById(t){const e=this.objects.find(n=>n.id===t)??null;return this.selectedId=e?e.id:null,e}clearSelection(){this.selectedId=null}getSelected(){return this.selectedId===null?null:this.objects.find(t=>t.id===this.selectedId)??null}static transformPoint(t,e){return[t[0]*e[0]+t[4]*e[1]+t[8]*e[2]+t[12]*e[3],t[1]*e[0]+t[5]*e[1]+t[9]*e[2]+t[13]*e[3],t[2]*e[0]+t[6]*e[1]+t[10]*e[2]+t[14]*e[3],t[3]*e[0]+t[7]*e[1]+t[11]*e[2]+t[15]*e[3]]}static projectToClient(t,e,n){const i=O.transformPoint(t,[e[0],e[1],e[2],1]);if(i[3]<=1e-4)return null;const o=i[0]/i[3],s=i[1]/i[3],r=i[2]/i[3],l=n.left+(o*.5+.5)*n.width,c=n.top+(1-(s*.5+.5))*n.height;return{x:l,y:c,depth:r}}pickObject(t,e,n,i){if(this.objects.length===0)return null;const o=i.getBoundingClientRect(),s=i.width/i.height,r=w.perspective(60*Math.PI/180,s,.1,100),l=n.getViewMatrix();let c=null;for(const u of this.objects){const d=u.getModelMatrix(),p=w.multiply(r,l),x=w.multiply(p,d),f=O.projectToClient(x,[0,0,0],o),h=O.projectToClient(x,[u.radius,0,0],o);if(!f||!h)continue;const m=Math.max(16,Math.abs(h.x-f.x)),g=t-f.x,P=e-f.y,v=Math.hypot(g,P);v>m||(!c||f.depth<c.depth||f.depth===c.depth&&v<c.distance)&&(c={obj:u,depth:f.depth,distance:v})}return c?(this.selectedId=c.obj.id,c.obj):null}}class Ee{constructor(t,e){this.scene=t,this.onSelectionChanged=e}forceSphericalUv=!1;degToRad(t){return t*Math.PI/180}radToDeg(t){return t*180/Math.PI}setText(t,e){const n=document.getElementById(t);n&&(n.textContent=e)}setInputValue(t,e){const n=document.getElementById(t);n&&(n.value=e)}setChecked(t,e){const n=document.getElementById(t);n&&(n.checked=e)}toHex(t){const e=Math.round(t[0]*255).toString(16).padStart(2,"0"),n=Math.round(t[1]*255).toString(16).padStart(2,"0"),i=Math.round(t[2]*255).toString(16).padStart(2,"0");return`#${e}${n}${i}`}selected(){return this.scene.getSelected()}renderSceneList(){const t=document.getElementById("scene-list");if(!t)return;const e=this.scene.listSceneItems();if(e.length===0){t.innerHTML='<div style="font-size:12px;color:#8ea2b8;">Sin objetos en escena</div>';return}t.innerHTML=e.map(n=>`<button style="${n.selected?"border-color: rgba(100,200,255,0.9); background: rgba(100,200,255,0.25);":""}" onclick="window.selectSceneObject(${n.id})">${n.name}</button>`).join("")}syncFromSelected(){this.renderSceneList();const t=this.selected();if(!t){this.setText("scene-selected","Sin selección");return}this.setText("scene-selected",t.name);const e=t.settings;this.setInputValue("ka-slider",e.ka.toString()),this.setInputValue("kd-slider",e.kd.toString()),this.setInputValue("ks-slider",e.ks.toString()),this.setInputValue("shininess-slider",e.shininess.toString()),this.setInputValue("object-color",this.toHex(e.objectColor)),this.setInputValue("light-color",this.toHex(e.lightColor)),this.setInputValue("light-x-slider",e.lightPos[0].toString()),this.setInputValue("light-y-slider",e.lightPos[1].toString()),this.setInputValue("light-z-slider",e.lightPos[2].toString()),this.setText("ka-value",Number(e.ka.toFixed(2)).toString()),this.setText("kd-value",Number(e.kd.toFixed(2)).toString()),this.setText("ks-value",Number(e.ks.toFixed(2)).toString()),this.setText("shininess-value",e.shininess.toString()),this.setText("light-x",Number(e.lightPos[0].toFixed(1)).toString()),this.setText("light-y",Number(e.lightPos[1].toFixed(1)).toString()),this.setText("light-z",Number(e.lightPos[2].toFixed(1)).toString()),this.setChecked("auto-rotate",e.autoRotate),this.setChecked("use-texture",e.useTexture),this.setChecked("spherical-uv-mode",e.sphericalUvMode);const n=t.transform;this.setInputValue("tx-slider",t.position[0].toString()),this.setInputValue("ty-slider",t.position[1].toString()),this.setInputValue("tz-slider",t.position[2].toString()),this.setInputValue("rx-slider",this.radToDeg(n.rx).toString()),this.setInputValue("ry-slider",this.radToDeg(n.ry).toString()),this.setInputValue("rz-slider",this.radToDeg(n.rz).toString()),this.setInputValue("sx-slider",n.sx.toString()),this.setInputValue("sy-slider",n.sy.toString()),this.setInputValue("sz-slider",n.sz.toString()),this.setText("tx-value",Number(t.position[0].toFixed(2)).toString()),this.setText("ty-value",Number(t.position[1].toFixed(2)).toString()),this.setText("tz-value",Number(t.position[2].toFixed(2)).toString()),this.setText("rx-value",Number(this.radToDeg(n.rx).toFixed(1)).toString()),this.setText("ry-value",Number(this.radToDeg(n.ry).toFixed(1)).toString()),this.setText("rz-value",Number(this.radToDeg(n.rz).toFixed(1)).toString()),this.setText("sx-value",Number(n.sx.toFixed(2)).toString()),this.setText("sy-value",Number(n.sy.toFixed(2)).toString()),this.setText("sz-value",Number(n.sz.toFixed(2)).toString())}bindWindowApi(){window.selectSceneObject=t=>{const e=this.scene.selectById(Number(t));this.onSelectionChanged(e),this.syncFromSelected()},window.deselectScene=()=>{this.scene.clearSelection(),this.onSelectionChanged(null),this.syncFromSelected()},window.deleteSelectedSceneObject=()=>{this.scene.removeSelected(),this.onSelectionChanged(this.scene.getSelected()),this.syncFromSelected()},window.loadCube=()=>{const t=this.scene.addGeometry("Cube",W.generateCube());this.onSelectionChanged(t),this.syncFromSelected()},window.loadSphere=()=>{const t=this.scene.addGeometry("Sphere",W.generateSphere());this.onSelectionChanged(t),this.syncFromSelected()},window.loadOBJ=()=>{const t=document.createElement("input");t.type="file",t.accept=".obj",t.onchange=async e=>{const n=e.target.files?.[0];if(n)try{const i=await n.text(),o=Te.parse(i,{sourceName:n.name,forceSphericalUv:this.forceSphericalUv}),s=this.scene.addGeometry(n.name,o);this.onSelectionChanged(s),this.syncFromSelected(),console.log("OBJ loaded:",n.name,o.vertexCount,"indices")}catch(i){console.error("Could not load OBJ:",i),alert("No se pudo cargar el OBJ. Revisa formato y contenido del archivo.")}},t.click()},window.removeMesh=()=>window.deleteSelectedSceneObject(),window.setShading=t=>{const e=this.selected();e&&(t==="flat"?e.settings.shadingMode=0:t==="gouraud"?e.settings.shadingMode=1:t==="phong"?e.settings.shadingMode=2:e.settings.shadingMode=3)},window.setViz=t=>{const e=this.selected();e&&(t==="lit"?e.settings.visualizationMode=0:t==="normals"?e.settings.visualizationMode=1:t==="wireframe"?e.settings.visualizationMode=2:t==="texture"?e.settings.visualizationMode=3:t==="normals-buffer"?e.settings.visualizationMode=4:e.settings.visualizationMode=5)},window.toggleDemoPanel=()=>{const t=document.getElementById("demo-options");t&&(t.open=!t.open)},window.setDemoMode=t=>{const e=this.selected();e&&(t==="normal-buffer"?e.settings.visualizationMode=4:t==="raster-cpu"?e.settings.visualizationMode=5:e.settings.visualizationMode=0)},window.updateTx=t=>{const e=this.selected();e&&(e.position[0]=parseFloat(t),this.setText("tx-value",Number(e.position[0].toFixed(2)).toString()))},window.updateTy=t=>{const e=this.selected();e&&(e.position[1]=parseFloat(t),this.setText("ty-value",Number(e.position[1].toFixed(2)).toString()))},window.updateTz=t=>{const e=this.selected();e&&(e.position[2]=parseFloat(t),this.setText("tz-value",Number(e.position[2].toFixed(2)).toString()))},window.updateRx=t=>{const e=this.selected();if(!e)return;const n=parseFloat(t);e.transform.rx=this.degToRad(n),this.setText("rx-value",Number(n.toFixed(1)).toString())},window.updateRy=t=>{const e=this.selected();if(!e)return;const n=parseFloat(t);e.transform.ry=this.degToRad(n),this.setText("ry-value",Number(n.toFixed(1)).toString())},window.updateRz=t=>{const e=this.selected();if(!e)return;const n=parseFloat(t);e.transform.rz=this.degToRad(n),this.setText("rz-value",Number(n.toFixed(1)).toString())},window.updateSx=t=>{const e=this.selected();e&&(e.transform.sx=parseFloat(t),this.setText("sx-value",Number(e.transform.sx.toFixed(2)).toString()))},window.updateSy=t=>{const e=this.selected();e&&(e.transform.sy=parseFloat(t),this.setText("sy-value",Number(e.transform.sy.toFixed(2)).toString()))},window.updateSz=t=>{const e=this.selected();e&&(e.transform.sz=parseFloat(t),this.setText("sz-value",Number(e.transform.sz.toFixed(2)).toString()))},window.updateKa=t=>{const e=this.selected();e&&(e.settings.ka=parseFloat(t),this.setText("ka-value",t))},window.updateKd=t=>{const e=this.selected();e&&(e.settings.kd=parseFloat(t),this.setText("kd-value",t))},window.updateKs=t=>{const e=this.selected();e&&(e.settings.ks=parseFloat(t),this.setText("ks-value",t))},window.updateShininess=t=>{const e=this.selected();e&&(e.settings.shininess=parseFloat(t),this.setText("shininess-value",t))},window.updateObjectColor=t=>{const e=this.selected();if(!e)return;const n=t.substring(1);e.settings.objectColor[0]=parseInt(n.slice(0,2),16)/255,e.settings.objectColor[1]=parseInt(n.slice(2,4),16)/255,e.settings.objectColor[2]=parseInt(n.slice(4,6),16)/255},window.updateLightX=t=>{const e=this.selected();e&&(e.settings.lightPos[0]=parseFloat(t),this.setText("light-x",t))},window.updateLightY=t=>{const e=this.selected();e&&(e.settings.lightPos[1]=parseFloat(t),this.setText("light-y",t))},window.updateLightZ=t=>{const e=this.selected();e&&(e.settings.lightPos[2]=parseFloat(t),this.setText("light-z",t))},window.updateLightColor=t=>{const e=this.selected();if(!e)return;const n=t.substring(1);e.settings.lightColor[0]=parseInt(n.slice(0,2),16)/255,e.settings.lightColor[1]=parseInt(n.slice(2,4),16)/255,e.settings.lightColor[2]=parseInt(n.slice(4,6),16)/255},window.toggleAutoRotate=t=>{const e=this.selected();e&&(e.settings.autoRotate=t)},window.toggleTexture=t=>{const e=this.selected();e&&(e.settings.useTexture=t)},window.toggleSphericalUvMode=t=>{const e=this.selected();e&&(e.setSphericalUvMode(t,b),this.setChecked("spherical-uv-mode",e.settings.sphericalUvMode))},window.loadTexture=()=>{const t=this.selected();if(!t)return;const e=document.createElement("input");e.type="file",e.accept="image/*",e.onchange=async n=>{const i=n.target.files?.[0];if(i)try{await t.material.setTextureFromFile(i)}catch(o){console.error("Could not load texture:",o),alert("No se pudo decodificar la textura. Prueba con otro archivo PNG/JPG/WebP.")}},e.click()},window.toggleSphericalUvDemo=t=>{this.forceSphericalUv=t}}}function Oe(){const a=document.getElementById("control-panel");a&&(a.innerHTML=`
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
  `)}const oe=b.createShaderModule({label:"Graphics Pipeline Shader",code:me}),fe=b.createRenderPipeline({label:"Graphics Pipeline",layout:"auto",vertex:{module:oe,entryPoint:"vs_main",buffers:[{arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:"float32x3"}]},{arrayStride:12,attributes:[{shaderLocation:1,offset:0,format:"float32x3"}]},{arrayStride:8,attributes:[{shaderLocation:2,offset:0,format:"float32x2"}]}]},fragment:{module:oe,entryPoint:"fs_main",targets:[{format:D},{format:Q}]},primitive:{topology:"triangle-list",cullMode:"back"},depthStencil:{format:"depth24plus",depthWriteEnabled:!0,depthCompare:"less"}}),Z=new Ie(b,D,Q,"depth24plus"),ke=`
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
`,se=b.createShaderModule({label:"Normal Preview Shader",code:ke}),pe=b.createRenderPipeline({label:"Normal Preview Pipeline",layout:"auto",vertex:{module:se,entryPoint:"vs_main"},fragment:{module:se,entryPoint:"fs_main",targets:[{format:D}]},primitive:{topology:"triangle-list"}}),Ae=`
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
`,re=b.createShaderModule({label:"Deferred From Normal Buffer Shader",code:Ae}),ae=b.createRenderPipeline({label:"Deferred From Normal Buffer Pipeline",layout:"auto",vertex:{module:re,entryPoint:"vs_main",buffers:[{arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:"float32x3"}]},{arrayStride:8,attributes:[{shaderLocation:1,offset:0,format:"float32x2"}]}]},fragment:{module:re,entryPoint:"fs_main",targets:[{format:D}]},primitive:{topology:"triangle-list",cullMode:"back"},depthStencil:{format:"depth24plus",depthWriteEnabled:!1,depthCompare:"less-equal"}}),te=b.createSampler({magFilter:"linear",minFilter:"linear"});function je(){if(!B)throw new Error("Normal texture not created");return A&&q===B||(A=b.createBindGroup({layout:pe.getBindGroupLayout(0),entries:[{binding:0,resource:te},{binding:1,resource:B.createView()}]}),q=B),A}const N=new ge,E=new Se,G=new Me(F);G.resizeTo(F.width,F.height);window.addEventListener("resize",()=>{G.resizeTo(y.width,y.height)});const le=new Be,V=new O(b,fe,Z,te);function ne(a){if(!a)return;const t=a.getWorldCenter();N.target=[t[0],t[1],t[2]];const e=Math.max(1.5,a.radius*2.8);N.distance=Math.max(.1,Math.min(100,e)),E.applyToCamera(N)}const _=new Ee(V,ne);Oe();_.bindWindowApi();V.clearAndResetWithCube();_.syncFromSelected();ne(V.getSelected());E.applyToCamera(N);let $=0,H=0,Y=!1,k="camera";y.addEventListener("mousedown",a=>{if(a.button!==0)return;if(k=V.getSelected()?"object":"camera",k==="camera"){const e=y.getBoundingClientRect();E.beginDrag(a.clientX-e.left,a.clientY-e.top,e.width,e.height)}$=a.clientX,H=a.clientY,Y=!1});y.addEventListener("mousemove",a=>{if(!(a.buttons&1))return;const t=a.clientX-$,e=a.clientY-H;if((Math.abs(t)>1||Math.abs(e)>1)&&(Y=!0),k==="object"){const n=V.getSelected();n&&(n.transform.ry+=t*.01,n.transform.rx+=e*.01)}else{const n=y.getBoundingClientRect();E.drag(a.clientX-n.left,a.clientY-n.top,n.width,n.height),E.applyToCamera(N)}$=a.clientX,H=a.clientY});y.addEventListener("mouseup",a=>{if(a.button===0){if(Y)k==="object"&&_.syncFromSelected();else{const t=V.pickObject(a.clientX,a.clientY,N,y);t&&(ne(t),_.syncFromSelected())}k==="camera"&&E.endDrag(),k="camera",Y=!1}});y.addEventListener("wheel",a=>{a.preventDefault(),N.distance*=a.deltaY>0?.9:1.1,N.distance=Math.max(.1,Math.min(100,N.distance)),E.applyToCamera(N)});let ce=performance.now();function K(a){const t=Math.min(.033,(a-ce)/1e3);ce=a;const e=y.width/y.height,n=V.getObjects(),i=V.getSelected(),o=.1,s=w.perspective(60*Math.PI/180,e,o,100),r=N.getViewMatrix(),l=w.multiply(s,r),c=i?.settings.visualizationMode===4,u=i?.settings.visualizationMode===5,d=n.filter(h=>h.settings.visualizationMode===0&&(h.settings.shadingMode===2||h.settings.shadingMode===1)),p=J.getCurrentTexture().createView();if(n.length===0){F.style.display="none",G.clear();const h=b.createCommandEncoder();h.beginRenderPass({colorAttachments:[{view:p,clearValue:{r:.06,g:.08,b:.12,a:1},loadOp:"clear",storeOp:"store"},{view:B.createView(),clearValue:{r:0,g:0,b:1,a:1},loadOp:"clear",storeOp:"store"}],depthStencilAttachment:{view:j.createView(),depthClearValue:1,depthLoadOp:"clear",depthStoreOp:"store"}}).end(),b.queue.submit([h.finish()]),requestAnimationFrame(K);return}const x=b.createCommandEncoder(),f=x.beginRenderPass({colorAttachments:[{view:p,clearValue:{r:.06,g:.08,b:.12,a:1},loadOp:"clear",storeOp:"store"},{view:B.createView(),clearValue:{r:0,g:0,b:1,a:1},loadOp:"clear",storeOp:"store"}],depthStencilAttachment:{view:j.createView(),depthClearValue:1,depthLoadOp:"clear",depthStoreOp:"store"}});for(const h of n){if(h.settings.visualizationMode===5)continue;h.update(t);const m=h.getModelMatrix(),g=w.multiply(l,m);le.update({mvp:g,model:m,view:r,lightPos:h.settings.lightPos,cameraPos:N.position,ka:h.settings.ka,kd:h.settings.kd,ks:h.settings.ks,shininess:h.settings.shininess,objectColor:h.settings.objectColor,lightColor:h.settings.lightColor,shadingMode:h.settings.shadingMode,useTexture:h.settings.useTexture,visualizationMode:h.settings.visualizationMode}),b.queue.writeBuffer(h.uniformBuffer,0,le.getRawBuffer()),h.settings.visualizationMode===2?(f.setPipeline(Z.depthPrepassPipeline),f.setBindGroup(0,h.wireDepthBindGroup),f.setVertexBuffer(0,h.buffers.vertexBuffer),f.setIndexBuffer(h.buffers.indexBuffer,"uint32"),f.drawIndexed(h.buffers.indexCount),f.setPipeline(Z.linePipeline),f.setBindGroup(0,h.wireLineBindGroup),f.setVertexBuffer(0,h.buffers.vertexBuffer),f.setIndexBuffer(h.buffers.wireframeIndexBuffer,"uint32"),f.drawIndexed(h.buffers.wireframeIndexCount)):(f.setPipeline(fe),f.setBindGroup(0,h.material.getBindGroup()),f.setVertexBuffer(0,h.buffers.vertexBuffer),f.setVertexBuffer(1,h.buffers.normalBuffer),f.setVertexBuffer(2,h.buffers.texCoordBuffer),f.setIndexBuffer(h.buffers.indexBuffer,"uint32"),f.drawIndexed(h.buffers.indexCount))}if(f.end(),b.queue.submit([x.finish()]),d.length>0){const h=b.createCommandEncoder(),m=h.beginRenderPass({colorAttachments:[{view:p,loadOp:"load",storeOp:"store"}],depthStencilAttachment:{view:j.createView(),depthClearValue:1,depthLoadOp:"load",depthStoreOp:"store"}});m.setPipeline(ae);for(const g of d){const P=b.createBindGroup({layout:ae.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:g.uniformBuffer}},{binding:1,resource:te},{binding:2,resource:g.material.getTextureView()},{binding:3,resource:B.createView()}]});m.setBindGroup(0,P),m.setVertexBuffer(0,g.buffers.vertexBuffer),m.setVertexBuffer(1,g.buffers.texCoordBuffer),m.setIndexBuffer(g.buffers.indexBuffer,"uint32"),m.drawIndexed(g.buffers.indexCount)}m.end(),b.queue.submit([h.finish()])}if(c){const h=b.createCommandEncoder(),m=h.beginRenderPass({colorAttachments:[{view:p,clearValue:{r:0,g:0,b:0,a:1},loadOp:"clear",storeOp:"store"}]});m.setPipeline(pe),m.setBindGroup(0,je()),m.draw(3),m.end(),b.queue.submit([h.finish()])}u&&i?(F.style.display="block",G.render({geometry:i.geometry,model:i.getModelMatrix(),view:r,proj:s,near:o,color:i.settings.objectColor})):(F.style.display="none",G.clear()),requestAnimationFrame(K)}requestAnimationFrame(K);
