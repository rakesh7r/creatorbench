import {
  DEVICE_HARDWARE_SPECS,
  mat4Multiply,
  mat4RotateX,
  mat4Translate,
  type DeviceModelId,
  type Mat4,
} from "@/lib/device-mockup-3d-video";

/**
 * Interleaved vertex layout (9 floats per vertex):
 * [px, py, pz, nx, ny, nz, u, v, materialId]
 *
 * Material IDs:
 * 0 = Brushed metallic chassis
 * 1 = Chamfered metallic bevel highlight
 * 2 = Glossy obsidian glass bezel
 * 3 = Live emissive screen texture (UV mapped 0..1)
 * 4 = Matte dark recess (keyboard well, keycaps, rear camera glass)
 * 5 = Precision metallic accent (side buttons, camera rings, hinge)
 */
export const VERTEX_STRIDE_FLOATS = 9;

export interface DeviceMeshData {
  /** Interleaved float buffer with 9 floats per vertex. */
  vertices: Float32Array;
  vertexCount: number;
  /** Screen corner radius in normalized UV space (0..0.25) for shader clipping. */
  screenCornerRadiusUv: number;
  /** World-space bottom Y coordinate (used to ground the floor shadow). */
  bottomY: number;
  /** Normalized bounding footprint radius on XZ plane. */
  footprintRadius: number;
}

class MeshAccumulator {
  private data: number[] = [];

  pushVertex(
    px: number,
    py: number,
    pz: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    matId: number,
  ): void {
    this.data.push(px, py, pz, nx, ny, nz, u, v, matId);
  }

  pushTri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    n: [number, number, number],
    matId: number,
    uvA: [number, number] = [0, 0],
    uvB: [number, number] = [1, 0],
    uvC: [number, number] = [1, 1],
  ): void {
    this.pushVertex(a[0], a[1], a[2], n[0], n[1], n[2], uvA[0], uvA[1], matId);
    this.pushVertex(b[0], b[1], b[2], n[0], n[1], n[2], uvB[0], uvB[1], matId);
    this.pushVertex(c[0], c[1], c[2], n[0], n[1], n[2], uvC[0], uvC[1], matId);
  }

  pushQuad(
    bl: [number, number, number],
    br: [number, number, number],
    tr: [number, number, number],
    tl: [number, number, number],
    n: [number, number, number],
    matId: number,
    uvs: [[number, number], [number, number], [number, number], [number, number]] = [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ],
  ): void {
    this.pushTri(bl, br, tr, n, matId, uvs[0], uvs[1], uvs[2]);
    this.pushTri(bl, tr, tl, n, matId, uvs[0], uvs[2], uvs[3]);
  }

  appendBox(
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    matId: number,
    topMatId = matId,
  ): void {
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const y0 = cy - h / 2;
    const y1 = cy + h / 2;
    const z0 = cz - d / 2;
    const z1 = cz + d / 2;

    // Front (+Z)
    this.pushQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], matId);
    // Back (-Z)
    this.pushQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], matId);
    // Top (+Y)
    this.pushQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], topMatId);
    // Bottom (-Y)
    this.pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], matId);
    // Right (+X)
    this.pushQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], matId);
    // Left (-X)
    this.pushQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], matId);
  }

  /**
   * Builds an extruded rounded-rectangle slab along the Z axis centered at (cx, cy, cz)
   * with chamfered front/back metallic bevel rings for realistic studio rim reflections.
   */
  appendRoundedSlab(opts: {
    cx: number;
    cy: number;
    cz: number;
    width: number;
    height: number;
    depth: number;
    radius: number;
    bevel: number;
    cornerSegments?: number;
    frontMat: number;
    backMat: number;
    sideMat: number;
    bevelMat: number;
  }): void {
    const {
      cx,
      cy,
      cz,
      width,
      height,
      depth,
      bevel,
      frontMat,
      backMat,
      sideMat,
      bevelMat,
    } = opts;
    const segs = opts.cornerSegments ?? 8;
    const r = Math.min(opts.radius, width * 0.45, height * 0.45);
    const b = Math.min(bevel, depth * 0.3, r * 0.45);
    const halfD = depth / 2;

    const outerPts = buildRoundedRectContour(width, height, r, segs);
    const innerPts = buildRoundedRectContour(
      Math.max(0.02, width - b * 2),
      Math.max(0.02, height - b * 2),
      Math.max(0.005, r - b),
      segs,
    );

    const n = outerPts.length;
    const zFront = cz + halfD;
    const zFrontBevel = cz + halfD - b;
    const zBackBevel = cz - halfD + b;
    const zBack = cz - halfD;

    // Front face fan
    for (let i = 0; i < n; i += 1) {
      const p0 = innerPts[i];
      const p1 = innerPts[(i + 1) % n];
      this.pushTri(
        [cx, cy, zFront],
        [cx + p0.x, cy + p0.y, zFront],
        [cx + p1.x, cy + p1.y, zFront],
        [0, 0, 1],
        frontMat,
      );
    }

    // Back face fan (reversed winding)
    for (let i = 0; i < n; i += 1) {
      const p0 = innerPts[i];
      const p1 = innerPts[(i + 1) % n];
      this.pushTri(
        [cx, cy, zBack],
        [cx + p1.x, cy + p1.y, zBack],
        [cx + p0.x, cy + p0.y, zBack],
        [0, 0, -1],
        backMat,
      );
    }

    const invSqrt2 = 0.70710678;

    for (let i = 0; i < n; i += 1) {
      const next = (i + 1) % n;
      const o0 = outerPts[i];
      const o1 = outerPts[next];
      const in0 = innerPts[i];
      const in1 = innerPts[next];

      // Front chamfer bevel ring
      const fn0x = o0.nx * invSqrt2;
      const fn0y = o0.ny * invSqrt2;
      const fn1x = o1.nx * invSqrt2;
      const fn1y = o1.ny * invSqrt2;
      this.pushSmoothQuad(
        [cx + o0.x, cy + o0.y, zFrontBevel, fn0x, fn0y, invSqrt2],
        [cx + o1.x, cy + o1.y, zFrontBevel, fn1x, fn1y, invSqrt2],
        [cx + in1.x, cy + in1.y, zFront, fn1x, fn1y, invSqrt2],
        [cx + in0.x, cy + in0.y, zFront, fn0x, fn0y, invSqrt2],
        bevelMat,
      );

      // Side metallic extrusion band
      this.pushSmoothQuad(
        [cx + o0.x, cy + o0.y, zBackBevel, o0.nx, o0.ny, 0],
        [cx + o1.x, cy + o1.y, zBackBevel, o1.nx, o1.ny, 0],
        [cx + o1.x, cy + o1.y, zFrontBevel, o1.nx, o1.ny, 0],
        [cx + o0.x, cy + o0.y, zFrontBevel, o0.nx, o0.ny, 0],
        sideMat,
      );

      // Back chamfer bevel ring
      this.pushSmoothQuad(
        [cx + in0.x, cy + in0.y, zBack, fn0x, fn0y, -invSqrt2],
        [cx + in1.x, cy + in1.y, zBack, fn1x, fn1y, -invSqrt2],
        [cx + o1.x, cy + o1.y, zBackBevel, fn1x, fn1y, -invSqrt2],
        [cx + o0.x, cy + o0.y, zBackBevel, fn0x, fn0y, -invSqrt2],
        bevelMat,
      );
    }
  }

  /**
   * Builds a small Z-aligned cylinder (used for rear camera rings & lenses).
   */
  appendCylinderZ(
    cx: number,
    cy: number,
    zFront: number,
    zBack: number,
    radius: number,
    matSide: number,
    matCap: number,
    segments = 20,
  ): void {
    const zMin = Math.min(zFront, zBack);
    const zMax = Math.max(zFront, zBack);
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);
      const x0 = cx + c0 * radius;
      const y0 = cy + s0 * radius;
      const x1 = cx + c1 * radius;
      const y1 = cy + s1 * radius;

      // Side
      this.pushSmoothQuad(
        [x0, y0, zMin, c0, s0, 0],
        [x1, y1, zMin, c1, s1, 0],
        [x1, y1, zMax, c1, s1, 0],
        [x0, y0, zMax, c0, s0, 0],
        matSide,
      );
      // Cap (-Z facing for rear camera lenses)
      this.pushTri(
        [cx, cy, zMin],
        [x1, y1, zMin],
        [x0, y0, zMin],
        [0, 0, -1],
        matCap,
      );
    }
  }

  appendScreenQuad(
    cx: number,
    cy: number,
    z: number,
    w: number,
    h: number,
  ): void {
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const y0 = cy - h / 2;
    const y1 = cy + h / 2;
    this.pushQuad(
      [x0, y0, z],
      [x1, y0, z],
      [x1, y1, z],
      [x0, y1, z],
      [0, 0, 1],
      3,
      [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ],
    );
  }

  private pushSmoothQuad(
    v0: [number, number, number, number, number, number],
    v1: [number, number, number, number, number, number],
    v2: [number, number, number, number, number, number],
    v3: [number, number, number, number, number, number],
    matId: number,
  ): void {
    this.pushVertex(v0[0], v0[1], v0[2], v0[3], v0[4], v0[5], 0, 0, matId);
    this.pushVertex(v1[0], v1[1], v1[2], v1[3], v1[4], v1[5], 1, 0, matId);
    this.pushVertex(v2[0], v2[1], v2[2], v2[3], v2[4], v2[5], 1, 1, matId);

    this.pushVertex(v0[0], v0[1], v0[2], v0[3], v0[4], v0[5], 0, 0, matId);
    this.pushVertex(v2[0], v2[1], v2[2], v2[3], v2[4], v2[5], 1, 1, matId);
    this.pushVertex(v3[0], v3[1], v3[2], v3[3], v3[4], v3[5], 0, 1, matId);
  }

  appendTransformed(other: MeshAccumulator, matrix: Mat4): void {
    const src = other.data;
    for (let i = 0; i < src.length; i += VERTEX_STRIDE_FLOATS) {
      const px = src[i];
      const py = src[i + 1];
      const pz = src[i + 2];
      const nx = src[i + 3];
      const ny = src[i + 4];
      const nz = src[i + 5];
      const u = src[i + 6];
      const v = src[i + 7];
      const matId = src[i + 8];

      const tx = matrix[0] * px + matrix[4] * py + matrix[8] * pz + matrix[12];
      const ty = matrix[1] * px + matrix[5] * py + matrix[9] * pz + matrix[13];
      const tz = matrix[2] * px + matrix[6] * py + matrix[10] * pz + matrix[14];

      let tnx = matrix[0] * nx + matrix[4] * ny + matrix[8] * nz;
      let tny = matrix[1] * nx + matrix[5] * ny + matrix[9] * nz;
      let tnz = matrix[2] * nx + matrix[6] * ny + matrix[10] * nz;
      const len = Math.hypot(tnx, tny, tnz) || 1;
      tnx /= len;
      tny /= len;
      tnz /= len;

      this.pushVertex(tx, ty, tz, tnx, tny, tnz, u, v, matId);
    }
  }

  toFloat32Array(): Float32Array {
    return new Float32Array(this.data);
  }

  get vertexCount(): number {
    return this.data.length / VERTEX_STRIDE_FLOATS;
  }
}

interface ContourPoint {
  x: number;
  y: number;
  nx: number;
  ny: number;
}

function buildRoundedRectContour(
  width: number,
  height: number,
  radius: number,
  cornerSegments: number,
): ContourPoint[] {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const corners = [
    { cx: hw - r, cy: hh - r, start: 0, end: Math.PI * 0.5 },
    { cx: -hw + r, cy: hh - r, start: Math.PI * 0.5, end: Math.PI },
    { cx: -hw + r, cy: -hh + r, start: Math.PI, end: Math.PI * 1.5 },
    { cx: hw - r, cy: -hh + r, start: Math.PI * 1.5, end: Math.PI * 2 },
  ];

  const points: ContourPoint[] = [];
  for (const corner of corners) {
    for (let s = 0; s <= cornerSegments; s += 1) {
      const angle = corner.start + ((corner.end - corner.start) * s) / cornerSegments;
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      points.push({
        x: corner.cx + nx * r,
        y: corner.cy + ny * r,
        nx,
        ny,
      });
    }
  }
  return points;
}

/* -------------------------------------------------------------------------- */
/*                           Device Model Builders                            */
/* -------------------------------------------------------------------------- */

function buildIphone16ProMesh(): DeviceMeshData {
  const spec = DEVICE_HARDWARE_SPECS["iphone-16-pro"];
  const { width, height, depth } = spec;
  const acc = new MeshAccumulator();

  // Main extruded titanium chassis with chamfered edges
  acc.appendRoundedSlab({
    cx: 0,
    cy: 0,
    cz: 0,
    width,
    height,
    depth,
    radius: 0.16,
    bevel: 0.016,
    cornerSegments: 10,
    frontMat: 2,
    backMat: 0,
    sideMat: 0,
    bevelMat: 1,
  });

  // Slightly inset glossy glass front surround
  const bezelInset = 0.016;
  acc.appendRoundedSlab({
    cx: 0,
    cy: 0,
    cz: depth * 0.5 - 0.002,
    width: width - bezelInset * 2,
    height: height - bezelInset * 2,
    depth: 0.01,
    radius: 0.146,
    bevel: 0.002,
    cornerSegments: 8,
    frontMat: 2,
    backMat: 2,
    sideMat: 2,
    bevelMat: 2,
  });

  // Active OLED screen plane
  const screenW = width - 0.072;
  const screenH = height - 0.076;
  acc.appendScreenQuad(0, 0, depth * 0.5 + 0.0045, screenW, screenH);

  // Side hardware buttons (machined metallic accents)
  // Power button (right)
  acc.appendBox(width / 2 + 0.008, 0.22, 0, 0.018, 0.24, 0.038, 5, 1);
  // Camera Control capacitive button (lower right)
  acc.appendBox(width / 2 + 0.005, -0.34, 0, 0.012, 0.17, 0.034, 5, 1);
  // Action button (upper left)
  acc.appendBox(-width / 2 - 0.008, 0.48, 0, 0.018, 0.085, 0.036, 5, 1);
  // Volume Up & Down (left)
  acc.appendBox(-width / 2 - 0.008, 0.27, 0, 0.018, 0.155, 0.036, 5, 1);
  acc.appendBox(-width / 2 - 0.008, 0.07, 0, 0.018, 0.155, 0.036, 5, 1);

  // Rear Pro triple-camera plateau (looks crisp during 360° Dramatic Spin-In)
  const plateauW = 0.42;
  const plateauH = 0.44;
  const plateauX = 0.18;
  const plateauY = height / 2 - 0.30;
  acc.appendRoundedSlab({
    cx: plateauX,
    cy: plateauY,
    cz: -depth / 2 - 0.012,
    width: plateauW,
    height: plateauH,
    depth: 0.028,
    radius: 0.095,
    bevel: 0.006,
    cornerSegments: 6,
    frontMat: 4,
    backMat: 4,
    sideMat: 1,
    bevelMat: 1,
  });

  // 3 Machined camera rings on back
  const lenses: Array<[number, number]> = [
    [plateauX + 0.095, plateauY + 0.1],
    [plateauX + 0.095, plateauY - 0.1],
    [plateauX - 0.09, plateauY],
  ];
  for (const [lx, ly] of lenses) {
    acc.appendCylinderZ(
      lx,
      ly,
      -depth / 2 - 0.02,
      -depth / 2 - 0.045,
      0.078,
      5,
      2,
      18,
    );
  }

  return {
    vertices: acc.toFloat32Array(),
    vertexCount: acc.vertexCount,
    screenCornerRadiusUv: 0.115,
    bottomY: -height / 2,
    footprintRadius: width * 0.65,
  };
}

function buildMacbookProMesh(): DeviceMeshData {
  const acc = new MeshAccumulator();
  const baseW = 2.34;
  const baseD = 1.54;
  const baseH = 0.068;
  const deckY = -0.58;

  // Unibody metallic base deck (rounded slab rotated flat on XZ plane)
  const baseLocal = new MeshAccumulator();
  baseLocal.appendRoundedSlab({
    cx: 0,
    cy: 0,
    cz: 0,
    width: baseW,
    height: baseD,
    depth: baseH,
    radius: 0.09,
    bevel: 0.012,
    cornerSegments: 8,
    frontMat: 0,
    backMat: 0,
    sideMat: 0,
    bevelMat: 1,
  });
  const baseMat = mat4Multiply(
    mat4Translate(0, deckY, 0.14),
    mat4RotateX(90),
  );
  acc.appendTransformed(baseLocal, baseMat);

  // Recessed dark keyboard well on top of base deck
  const deckTopY = deckY + baseH / 2 + 0.002;
  const kbW = baseW * 0.80;
  const kbD = baseD * 0.42;
  const kbZ = -0.10;
  acc.appendBox(0, deckTopY + 0.001, kbZ, kbW, 0.006, kbD, 4, 4);

  // Subtle sculpted keyboard rows (6 rows × 14 cols crisp keycap relief)
  const rows = 5;
  const cols = 13;
  const rowGap = kbD / (rows + 0.45);
  const colGap = kbW / (cols + 0.45);
  const keyW = colGap * 0.80;
  const keyD = rowGap * 0.76;
  for (let r = 0; r < rows; r += 1) {
    const kz = kbZ - kbD / 2 + rowGap * (r + 0.72);
    for (let c = 0; c < cols; c += 1) {
      // Spacebar merges center keys on bottom row
      if (r === rows - 1 && c >= 4 && c <= 8) {
        if (c === 6) {
          acc.appendBox(0, deckTopY + 0.006, kz, colGap * 4.7, 0.008, keyD, 2, 2);
        }
        continue;
      }
      const kx = -kbW / 2 + colGap * (c + 0.72);
      acc.appendBox(kx, deckTopY + 0.006, kz, keyW, 0.008, keyD, 2, 2);
    }
  }

  // Force Touch trackpad recess
  acc.appendBox(0, deckTopY + 0.002, 0.49, baseW * 0.34, 0.004, baseD * 0.27, 5, 5);
  // Front thumb-scoop lip accent
  acc.appendBox(0, deckTopY - 0.008, 0.14 + baseD / 2 - 0.004, 0.34, 0.016, 0.02, 4, 4);

  // Dark anodized display hinge cylinder bar
  const hingeZ = 0.14 - baseD / 2 + 0.055;
  const hingeY = deckTopY + 0.015;
  acc.appendBox(0, hingeY, hingeZ, baseW * 0.74, 0.04, 0.06, 4, 4);

  // Angled Display Lid (built in local XY space with bottom edge at y=0, then hinged back ~14°)
  const lidW = baseW - 0.02;
  const lidH = 1.46;
  const lidD = 0.044;
  const lidLocal = new MeshAccumulator();
  lidLocal.appendRoundedSlab({
    cx: 0,
    cy: lidH / 2,
    cz: 0,
    width: lidW,
    height: lidH,
    depth: lidD,
    radius: 0.068,
    bevel: 0.009,
    cornerSegments: 8,
    frontMat: 2,
    backMat: 0,
    sideMat: 0,
    bevelMat: 1,
  });

  // Active Liquid Retina XDR display screen
  const screenW = lidW - 0.095;
  const screenH = lidH - 0.115;
  lidLocal.appendScreenQuad(0, lidH / 2 + 0.012, lidD / 2 + 0.0035, screenW, screenH);

  // Camera notch cutout at top center of screen
  lidLocal.appendBox(
    0,
    lidH / 2 + 0.012 + screenH / 2 - 0.022,
    lidD / 2 + 0.0055,
    0.26,
    0.046,
    0.004,
    2,
    2,
  );

  // Hinge the display open (~102° from deck, i.e., tilted -12° backward from vertical)
  const lidMat = mat4Multiply(
    mat4Translate(0, hingeY + 0.01, hingeZ - 0.01),
    mat4RotateX(-12),
  );
  acc.appendTransformed(lidLocal, lidMat);

  return {
    vertices: acc.toFloat32Array(),
    vertexCount: acc.vertexCount,
    screenCornerRadiusUv: 0.018,
    bottomY: deckY - baseH / 2,
    footprintRadius: 1.28,
  };
}

function buildIpadProMesh(): DeviceMeshData {
  const spec = DEVICE_HARDWARE_SPECS["ipad-pro"];
  const { width, height, depth } = spec;
  const acc = new MeshAccumulator();

  // Ultra-thin machined pro chassis
  acc.appendRoundedSlab({
    cx: 0,
    cy: 0,
    cz: 0,
    width,
    height,
    depth,
    radius: 0.11,
    bevel: 0.012,
    cornerSegments: 10,
    frontMat: 2,
    backMat: 0,
    sideMat: 0,
    bevelMat: 1,
  });

  // Edge-to-edge ProMotion screen
  const screenW = width - 0.12;
  const screenH = height - 0.12;
  acc.appendScreenQuad(0, 0, depth / 2 + 0.0038, screenW, screenH);

  // Top-right landscape hardware buttons
  acc.appendBox(width * 0.34, height / 2 + 0.006, 0, 0.11, 0.012, 0.028, 5, 1);
  acc.appendBox(width * 0.21, height / 2 + 0.006, 0, 0.11, 0.012, 0.028, 5, 1);
  acc.appendBox(width / 2 + 0.006, height * 0.32, 0, 0.012, 0.11, 0.028, 5, 1);

  // Rear Pro camera module
  acc.appendRoundedSlab({
    cx: width / 2 - 0.2,
    cy: height / 2 - 0.2,
    cz: -depth / 2 - 0.009,
    width: 0.23,
    height: 0.23,
    depth: 0.022,
    radius: 0.055,
    bevel: 0.004,
    cornerSegments: 6,
    frontMat: 4,
    backMat: 4,
    sideMat: 1,
    bevelMat: 1,
  });
  acc.appendCylinderZ(
    width / 2 - 0.15,
    height / 2 - 0.15,
    -depth / 2 - 0.014,
    -depth / 2 - 0.034,
    0.052,
    5,
    2,
    16,
  );

  return {
    vertices: acc.toFloat32Array(),
    vertexCount: acc.vertexCount,
    screenCornerRadiusUv: 0.045,
    bottomY: -height / 2,
    footprintRadius: 1.05,
  };
}

function buildMacosBrowserMesh(): DeviceMeshData {
  const spec = DEVICE_HARDWARE_SPECS["macos-browser"];
  const { width, height, depth } = spec;
  const acc = new MeshAccumulator();

  // Floating 3D frosted aluminum/glass window slab
  acc.appendRoundedSlab({
    cx: 0,
    cy: 0,
    cz: 0,
    width,
    height,
    depth,
    radius: 0.085,
    bevel: 0.013,
    cornerSegments: 10,
    frontMat: 2,
    backMat: 0,
    sideMat: 0,
    bevelMat: 1,
  });

  // Full-bleed crisp browser surface (titlebar + traffic lights + viewport composited at retina DPI)
  const screenW = width - 0.026;
  const screenH = height - 0.026;
  acc.appendScreenQuad(0, 0, depth / 2 + 0.0038, screenW, screenH);

  return {
    vertices: acc.toFloat32Array(),
    vertexCount: acc.vertexCount,
    screenCornerRadiusUv: 0.044,
    bottomY: -height / 2,
    footprintRadius: 1.12,
  };
}

const MESH_CACHE = new Map<DeviceModelId, DeviceMeshData>();

export function getDeviceMesh(device: DeviceModelId): DeviceMeshData {
  const cached = MESH_CACHE.get(device);
  if (cached) return cached;

  let mesh: DeviceMeshData;
  switch (device) {
    case "iphone-16-pro":
      mesh = buildIphone16ProMesh();
      break;
    case "macbook-pro":
      mesh = buildMacbookProMesh();
      break;
    case "ipad-pro":
      mesh = buildIpadProMesh();
      break;
    case "macos-browser":
    default:
      mesh = buildMacosBrowserMesh();
      break;
  }

  MESH_CACHE.set(device, mesh);
  return mesh;
}
