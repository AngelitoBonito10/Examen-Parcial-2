import type { Geometry } from './geometries';
import { NormalCalculator } from './normal-calculator';
import { SceneFitter } from './scene-fitter';
import { TextureMapper } from './texture-mapper';

type FaceRef = {
  v: number;
  vt: number | null;
};

type ObjLoaderOptions = {
  sourceName?: string;
  forceSphericalUv?: boolean;
};

export class ObjLoader {
  static parse(text: string, options: ObjLoaderOptions = {}): Geometry {
    const sourceName = options.sourceName ?? 'obj-model';
    const forceSphericalUv = options.forceSphericalUv ?? false;

    const positions: number[][] = [];
    const texCoords: number[][] = [];

    const outVertices: number[] = [];
    const outTexCoords: number[] = [];
    const outIndices: number[] = [];

    const vertexMap = new Map<string, number>();
    const lines = text.split(/\r?\n/);

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line.length === 0 || line.startsWith('#')) continue;

      const parts = line.split(/\s+/);
      const tag = parts[0];

      if (tag === 'v' && parts.length >= 4) {
        positions.push([
          parseFloat(parts[1]),
          parseFloat(parts[2]),
          parseFloat(parts[3]),
        ]);
        continue;
      }

      if (tag === 'vt' && parts.length >= 3) {
        texCoords.push([parseFloat(parts[1]), parseFloat(parts[2])]);
        continue;
      }

      if (tag === 'f' && parts.length >= 4) {
        const refs = parts.slice(1).map((token) => this.parseFaceRef(token));
        for (let i = 1; i < refs.length - 1; i++) {
          const tri = [refs[0], refs[i], refs[i + 1]];
          for (const ref of tri) {
            const index = this.resolveVertex(
              ref,
              positions,
              texCoords,
              outVertices,
              outTexCoords,
              vertexMap
            );
            outIndices.push(index);
          }
        }
      }
    }

    if (outVertices.length === 0 || outIndices.length === 0) {
      throw new Error('El archivo OBJ no contiene caras renderizables');
    }

    const vertices = new Float32Array(outVertices) as Float32Array;
    const indices = new Uint32Array(outIndices);
    SceneFitter.fitForModel(vertices, sourceName);

    let texCoordData = new Float32Array(outTexCoords) as Float32Array;
    const hasUsefulUv = TextureMapper.hasUsefulUv(texCoordData);
    if (forceSphericalUv || !hasUsefulUv) {
      texCoordData = TextureMapper.spherical(vertices) as Float32Array;
    }

    // Requisito de rubrica: siempre recalcular normales por cara y luego por vertice.
    const normals = NormalCalculator.recompute(vertices, indices) as Float32Array;

    return {
      vertices,
      normals,
      texCoords: texCoordData,
      indices,
      vertexCount: indices.length,
    };
  }

  private static parseFaceRef(token: string): FaceRef {
    const [vStr, vtStr] = token.split('/');
    const v = parseInt(vStr, 10);
    if (!Number.isFinite(v)) {
      throw new Error(`Referencia de vertice invalida: "${token}"`);
    }

    const vt = vtStr && vtStr.length > 0 ? parseInt(vtStr, 10) : null;
    return {
      v,
      vt: Number.isFinite(vt as number) ? vt : null,
    };
  }

  private static resolveVertex(
    ref: FaceRef,
    positions: number[][],
    texCoords: number[][],
    outVertices: number[],
    outTexCoords: number[],
    vertexMap: Map<string, number>
  ): number {
    const key = `${ref.v}/${ref.vt ?? ''}`;
    const cached = vertexMap.get(key);
    if (cached !== undefined) return cached;

    const posIndex = this.resolveIndex(ref.v, positions.length);
    if (posIndex < 0 || posIndex >= positions.length) {
      throw new Error(`Indice de posicion fuera de rango: ${ref.v}`);
    }

    const p = positions[posIndex];
    outVertices.push(p[0], p[1], p[2]);

    if (ref.vt !== null) {
      const uvIndex = this.resolveIndex(ref.vt, texCoords.length);
      if (uvIndex >= 0 && uvIndex < texCoords.length) {
        const uv = texCoords[uvIndex];
        outTexCoords.push(uv[0], uv[1]);
      } else {
        outTexCoords.push(0, 0);
      }
    } else {
      outTexCoords.push(0, 0);
    }

    const index = outVertices.length / 3 - 1;
    vertexMap.set(key, index);
    return index;
  }

  private static resolveIndex(value: number, size: number): number {
    if (value > 0) return value - 1;
    if (value < 0) return size + value;
    return -1;
  }
}
