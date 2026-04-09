/**
 * Geometries.ts
 * Generadores procedurales de geometrías
 */

export interface Geometry {
  vertices: Float32Array;
  normals: Float32Array;
  texCoords: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
}

export class GeometryGenerator {
  /**
   * Genera un cubo
   */
  static generateCube(size: number = 2): Geometry {
    const s = size / 2;
    
    const vertices = new Float32Array([
      // Front (+Z)
      -s, -s,  s,
       s, -s,  s,
       s,  s,  s,
      -s,  s,  s,
      
      // Back (-Z)
       s, -s, -s,
      -s, -s, -s,
      -s,  s, -s,
       s,  s, -s,
      
      // Left (-X)
      -s, -s, -s,
      -s, -s,  s,
      -s,  s,  s,
      -s,  s, -s,
      
      // Right (+X)
       s, -s,  s,
       s, -s, -s,
       s,  s, -s,
       s,  s,  s,
      
      // Top (+Y)
      -s,  s,  s,
       s,  s,  s,
       s,  s, -s,
      -s,  s, -s,
      
      // Bottom (-Y)
      -s, -s, -s,
       s, -s, -s,
       s, -s,  s,
      -s, -s,  s,
    ]);

    const normals = new Float32Array([
      // Front
      0, 0, 1,  0, 0, 1,  0, 0, 1,  0, 0, 1,
      // Back
      0, 0, -1,  0, 0, -1,  0, 0, -1,  0, 0, -1,
      // Left
      -1, 0, 0,  -1, 0, 0,  -1, 0, 0,  -1, 0, 0,
      // Right
      1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,
      // Top
      0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
      // Bottom
      0, -1, 0,  0, -1, 0,  0, -1, 0,  0, -1, 0,
    ]);

    const texCoords = new Float32Array([
      // Front
      0, 1,  1, 1,  1, 0,  0, 0,
      // Back
      0, 1,  1, 1,  1, 0,  0, 0,
      // Left
      0, 1,  1, 1,  1, 0,  0, 0,
      // Right
      0, 1,  1, 1,  1, 0,  0, 0,
      // Top
      0, 1,  1, 1,  1, 0,  0, 0,
      // Bottom
      0, 1,  1, 1,  1, 0,  0, 0,
    ]);

    const indices = new Uint32Array([
      0, 1, 2,  0, 2, 3,
      4, 5, 6,  4, 6, 7,
      8, 9, 10, 8, 10, 11,
      12, 13, 14, 12, 14, 15,
      16, 17, 18, 16, 18, 19,
      20, 21, 22, 20, 22, 23,
    ]);

    return {
      vertices,
      normals,
      texCoords,
      indices,
      vertexCount: indices.length,
    };
  }

  /**
   * Genera una esfera
   */
  static generateSphere(radius: number = 1, widthSegments: number = 32, heightSegments: number = 16): Geometry {
    const vertices: number[] = [];
    const normals: number[] = [];
    const texCoords: number[] = [];
    const indices: number[] = [];

    for (let y = 0; y <= heightSegments; y++) {
      const theta = (y / heightSegments) * Math.PI;
      const sinTheta = Math.sin(theta);
      const cosTheta = Math.cos(theta);

      for (let x = 0; x <= widthSegments; x++) {
        const phi = (x / widthSegments) * 2 * Math.PI;
        const sinPhi = Math.sin(phi);
        const cosPhi = Math.cos(phi);

        const px = radius * sinTheta * cosPhi;
        const py = radius * cosTheta;
        const pz = radius * sinTheta * sinPhi;

        vertices.push(px, py, pz);
        normals.push(sinTheta * cosPhi, cosTheta, sinTheta * sinPhi);
        texCoords.push(x / widthSegments, y / heightSegments);
      }
    }

    for (let y = 0; y < heightSegments; y++) {
      for (let x = 0; x < widthSegments; x++) {
        const a = y * (widthSegments + 1) + x;
        const b = a + widthSegments + 1;

        indices.push(a, b, a + 1);
        indices.push(b, b + 1, a + 1);
      }
    }

    return {
      vertices: new Float32Array(vertices),
      normals: new Float32Array(normals),
      texCoords: new Float32Array(texCoords),
      indices: new Uint32Array(indices),
      vertexCount: indices.length,
    };
  }
}
