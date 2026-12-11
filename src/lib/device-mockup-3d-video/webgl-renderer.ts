import {
  DEVICE_FINISH_SPECS,
  DEVICE_HARDWARE_SPECS,
  buildDeviceModelMatrix,
  computeViewProjectionMatrix,
  evaluateOverlayAnimation,
  getMeshBackdropById,
  mat4Multiply,
  mat4Upper3x3,
  projectPoint3D,
  resolveOverlayTextTone,
  type BackdropMode,
  type CameraPose,
  type DeviceFinishId,
  type DeviceModelId,
  type LaunchOverlayConfig,
  type ScreenFitMode,
} from "@/lib/device-mockup-3d-video";
import {
  renderScreenTextureCanvas,
  type ScreenMediaSource,
} from "@/lib/device-mockup-3d-video/demo-screen";
import {
  VERTEX_STRIDE_FLOATS,
  getDeviceMesh,
} from "@/lib/device-mockup-3d-video/mesh-builder";

export interface StudioRenderFrameParams {
  device: DeviceModelId;
  finish: DeviceFinishId;
  pose: CameraPose;
  timeSec: number;
  durationSec: number;
  backdropMode: BackdropMode;
  meshBackdropId: string;
  solidColor: string;
  backdropImage: HTMLImageElement | ImageBitmap | null;
  bgBlur: number;
  bgDim: number;
  shadowSoftness: number;
  sheenIntensity: number;
  filmGrain: number;
  screenFit: ScreenFitMode;
  browserUrl: string;
  screenMedia: ScreenMediaSource | null;
  overlay: LaunchOverlayConfig;
}

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in float aMaterial;

uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat3 uNormalMat;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out float vMaterial;

void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorldPos = world.xyz;
  vNormal = normalize(uNormalMat * aNormal);
  vUv = aUv;
  vMaterial = aMaterial;
  gl_Position = uViewProj * world;
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in float vMaterial;

uniform sampler2D uScreenTex;
uniform vec3 uChassisColor;
uniform vec3 uBevelColor;
uniform vec3 uBezelColor;
uniform vec3 uAccentColor;
uniform float uMetalness;
uniform float uLightSweep;
uniform float uSheenIntensity;
uniform float uScreenCornerRadius;
uniform vec3 uCameraPos;

out vec4 fragColor;

float roundedBoxSdf(vec2 uv, float radius) {
  vec2 p = abs(uv - 0.5) - (0.5 - radius);
  return length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - radius;
}

vec3 computeStudioMetal(vec3 baseCol, vec3 N, vec3 V, float roughSpec, float rimBoost) {
  vec3 keyDir = normalize(vec3(0.55 + uLightSweep * 0.22, 0.72, 0.88));
  vec3 fillDir = normalize(vec3(-0.70, 0.30, 0.55));
  vec3 topRimDir = normalize(vec3(0.05, 0.94, -0.35));

  float keyDiff = max(dot(N, keyDir), 0.0);
  float fillDiff = max(dot(N, fillDir), 0.0);
  float rimDiff = max(dot(N, topRimDir), 0.0);

  vec3 Hkey = normalize(keyDir + V);
  vec3 Hfill = normalize(fillDir + V);
  vec3 Hrim = normalize(topRimDir + V);

  float specKey = pow(max(dot(N, Hkey), 0.0), roughSpec);
  float specFill = pow(max(dot(N, Hfill), 0.0), roughSpec * 0.65);
  float specRim = pow(max(dot(N, Hrim), 0.0), roughSpec * 0.8);

  float ndotv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 3.0);

  // Subtle brushed directional sheen along vertical/horizontal titanium grain
  float brushed = 0.96 + 0.04 * sin((vWorldPos.x * 110.0 + vWorldPos.y * 28.0));

  vec3 ambient = baseCol * 0.24;
  vec3 diffuse = baseCol * (keyDiff * 0.78 + fillDiff * 0.30 + rimDiff * 0.22) * brushed;
  vec3 specTint = mix(vec3(1.0), baseCol * 1.25 + vec3(0.22), uMetalness * 0.55);
  vec3 specular = specTint * (specKey * 0.92 + specFill * 0.34 + specRim * 0.48);
  vec3 fresnelGlow = uBevelColor * fresnel * (0.34 + rimBoost * 0.42);

  return ambient + diffuse + specular + fresnelGlow;
}

void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) {
    N = -N;
  }
  vec3 V = normalize(uCameraPos - vWorldPos);
  int matId = int(floor(vMaterial + 0.5));

  vec3 col = vec3(0.1);

  if (matId == 3) {
    // Emissive OLED / Liquid Retina screen with rounded corner mask + dynamic glass reflection sheen
    vec3 screenCol = texture(uScreenTex, vUv).rgb;
    float cornerDist = roundedBoxSdf(vUv, uScreenCornerRadius);
    float mask = 1.0 - smoothstep(-0.0035, 0.0025, cornerDist);

    // Subtle dark obsidian bezel behind rounded screen corners
    vec3 bezelLit = computeStudioMetal(uBezelColor, N, V, 58.0, 0.2);

    // Sweeping softbox glass reflection across screen surface
    float diag = (vUv.x * 0.78 + (1.0 - vUv.y) * 0.62) - 0.72;
    float sweepCenter = uLightSweep * 0.48;
    float primarySheen = exp(-pow((diag - sweepCenter) * 4.4, 2.0));
    float secondarySheen = exp(-pow((diag - (sweepCenter - 0.24)) * 9.5, 2.0)) * 0.45;
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float glassFresnel = pow(1.0 - ndotv, 2.6) * 0.22;

    float sheen = (primarySheen * 0.24 + secondarySheen * 0.16 + glassFresnel) * uSheenIntensity;
    vec3 litScreen = screenCol + vec3(0.98, 0.97, 1.0) * sheen;

    col = mix(bezelLit, litScreen, mask);
  } else if (matId == 1) {
    // Machined chamfered metallic bevel highlight
    col = computeStudioMetal(uBevelColor, N, V, 92.0, 0.85);
  } else if (matId == 2) {
    // Glossy obsidian glass bezel
    vec3 glass = computeStudioMetal(uBezelColor, N, V, 76.0, 0.35);
    float diag = (vWorldPos.x * 0.4 + vWorldPos.y * 0.35) - uLightSweep * 0.5;
    float streak = exp(-pow(diag * 3.8, 2.0)) * 0.12 * uSheenIntensity;
    col = glass + vec3(streak);
  } else if (matId == 4) {
    // Matte dark keyboard well / camera plateau
    col = computeStudioMetal(uBezelColor * 0.9, N, V, 26.0, 0.1);
  } else if (matId == 5) {
    // Machined buttons / trackpad rim / camera rings
    col = computeStudioMetal(uAccentColor, N, V, 84.0, 0.6);
  } else {
    // Brushed titanium / aluminum chassis
    col = computeStudioMetal(uChassisColor, N, V, 46.0, 0.4);
  }

  // Gentle ACES-like highlight roll-off so bright specular highlights stay silky
  col = col / (col + vec3(0.18)) * 1.16;
  col = clamp(col, 0.0, 1.0);

  fragColor = vec4(col, 1.0);
}
`;

interface GlMeshGpu {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  vertexCount: number;
  screenCornerRadiusUv: number;
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Failed to allocate WebGL shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || "Shader compilation error";
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vsSource: string,
  fsSource: string,
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error("Failed to create WebGL program");
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || "Program link error";
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  return prog;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

/**
 * Self-contained 3D Studio Renderer:
 * Uses WebGL2 for crisp hardware-accelerated 3D device rendering, and seamlessly
 * falls back to a projected 2.5D Canvas renderer if WebGL2 is unavailable.
 */
export class Studio3DRenderer {
  private glCanvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private screenTex: WebGLTexture | null = null;
  private screenCanvas: HTMLCanvasElement;
  private grainCanvas: HTMLCanvasElement;
  private meshMap = new Map<DeviceModelId, GlMeshGpu>();
  private maxAniso = 1;
  private anisoExt: EXT_texture_filter_anisotropic | null = null;
  private disposed = false;

  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  constructor() {
    this.glCanvas = document.createElement("canvas");
    this.screenCanvas = document.createElement("canvas");
    this.grainCanvas = this.createFilmGrainTile();
    this.initWebGL2();
  }

  get isWebGL2Active(): boolean {
    return this.gl !== null && this.program !== null;
  }

  private createFilmGrainTile(): HTMLCanvasElement {
    const tile = document.createElement("canvas");
    tile.width = 128;
    tile.height = 128;
    const ctx = tile.getContext("2d");
    if (!ctx) return tile;
    const img = ctx.createImageData(128, 128);
    // Deterministic pseudo-random LCG for subtle organic studio grain
    let seed = 0x51a7c3;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = (seed >>> 24) & 0xff;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return tile;
  }

  private initWebGL2(): void {
    try {
      const gl = this.glCanvas.getContext("webgl2", {
        alpha: true,
        antialias: true,
        depth: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance",
      });
      if (!gl) return;

      const program = createProgram(gl, VERTEX_SHADER_SRC, FRAGMENT_SHADER_SRC);
      const tex = gl.createTexture();
      if (!tex) {
        gl.deleteProgram(program);
        return;
      }

      const aniso =
        gl.getExtension("EXT_texture_filter_anisotropic") ||
        gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
      if (aniso) {
        this.anisoExt = aniso;
        this.maxAniso = Math.min(
          8,
          gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1,
        );
      }

      this.gl = gl;
      this.program = program;
      this.screenTex = tex;

      this.uniforms = {
        uModel: gl.getUniformLocation(program, "uModel"),
        uViewProj: gl.getUniformLocation(program, "uViewProj"),
        uNormalMat: gl.getUniformLocation(program, "uNormalMat"),
        uScreenTex: gl.getUniformLocation(program, "uScreenTex"),
        uChassisColor: gl.getUniformLocation(program, "uChassisColor"),
        uBevelColor: gl.getUniformLocation(program, "uBevelColor"),
        uBezelColor: gl.getUniformLocation(program, "uBezelColor"),
        uAccentColor: gl.getUniformLocation(program, "uAccentColor"),
        uMetalness: gl.getUniformLocation(program, "uMetalness"),
        uLightSweep: gl.getUniformLocation(program, "uLightSweep"),
        uSheenIntensity: gl.getUniformLocation(program, "uSheenIntensity"),
        uScreenCornerRadius: gl.getUniformLocation(program, "uScreenCornerRadius"),
        uCameraPos: gl.getUniformLocation(program, "uCameraPos"),
      };
    } catch {
      this.gl = null;
      this.program = null;
    }
  }

  private ensureGpuMesh(device: DeviceModelId): GlMeshGpu | null {
    const gl = this.gl;
    if (!gl) return null;
    const existing = this.meshMap.get(device);
    if (existing) return existing;

    const mesh = getDeviceMesh(device);
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) return null;

    const strideBytes = VERTEX_STRIDE_FLOATS * Float32Array.BYTES_PER_ELEMENT;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);

    // Position (3)
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, strideBytes, 0);
    // Normal (3)
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, strideBytes, 3 * 4);
    // UV (2)
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, strideBytes, 6 * 4);
    // Material ID (1)
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, strideBytes, 8 * 4);

    gl.bindVertexArray(null);

    const gpu: GlMeshGpu = {
      vao,
      vbo,
      vertexCount: mesh.vertexCount,
      screenCornerRadiusUv: mesh.screenCornerRadiusUv,
    };
    this.meshMap.set(device, gpu);
    return gpu;
  }

  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    params: StudioRenderFrameParams,
  ): void {
    ctx.clearRect(0, 0, width, height);

    if (params.backdropMode === "transparent") {
      return;
    }

    if (params.backdropMode === "solid") {
      ctx.fillStyle = params.solidColor;
      ctx.fillRect(0, 0, width, height);
      // Subtle studio vignette for depth
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        Math.min(width, height) * 0.15,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78,
      );
      vig.addColorStop(0, "rgba(255, 255, 255, 0.03)");
      vig.addColorStop(1, "rgba(0, 0, 0, 0.24)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
      return;
    }

    if (params.backdropMode === "image" && params.backdropImage) {
      const img = params.backdropImage;
      const iw = "naturalWidth" in img ? img.naturalWidth : img.width;
      const ih = "naturalHeight" in img ? img.naturalHeight : img.height;
      if (iw > 0 && ih > 0) {
        const bleed = params.bgBlur * 2.4;
        const targetW = width + bleed * 2;
        const targetH = height + bleed * 2;
        const scale = Math.max(targetW / iw, targetH / ih);
        const drawW = iw * scale;
        const drawH = ih * scale;
        const dx = (width - drawW) / 2;
        const dy = (height - drawH) / 2;
        ctx.save();
        if (params.bgBlur > 0) {
          ctx.filter = `blur(${params.bgBlur}px)`;
        }
        ctx.drawImage(img, dx, dy, drawW, drawH);
        ctx.restore();
      }
      if (params.bgDim > 0) {
        ctx.fillStyle = `rgba(10, 9, 8, ${params.bgDim})`;
        ctx.fillRect(0, 0, width, height);
      }
      return;
    }

    // Curated Studio Mesh Gradient
    const meshBg = getMeshBackdropById(params.meshBackdropId);
    ctx.fillStyle = meshBg.baseHex;
    ctx.fillRect(0, 0, width, height);

    const maxDim = Math.max(width, height);
    const drift = Math.sin(params.timeSec * 0.55) * 0.025;
    for (let i = 0; i < meshBg.orbs.length; i += 1) {
      const orb = meshBg.orbs[i];
      const ox = (orb.x + (i % 2 === 0 ? drift : -drift)) * width;
      const oy = (orb.y + (i % 2 === 0 ? -drift * 0.7 : drift * 0.7)) * height;
      const r = orb.radius * maxDim;
      const grad = ctx.createRadialGradient(ox, oy, r * 0.04, ox, oy, r);
      grad.addColorStop(0, orb.color);
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private drawGroundedShadow(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    params: StudioRenderFrameParams,
    extraYOffset: number,
    baseScale: number,
  ): void {
    if (params.shadowSoftness <= 0.01) return;

    const mesh = getDeviceMesh(params.device);
    const model = buildDeviceModelMatrix(params.pose, extraYOffset, baseScale);
    const viewProj = computeViewProjectionMatrix(width, height, 34, 5.4);
    const mvp = mat4Multiply(viewProj, model);

    // Project floor center just underneath the device's lowest point
    const shadowAnchor = projectPoint3D(
      [0, mesh.bottomY - 0.16, 0],
      mvp,
      width,
      height,
    );
    const shadowRight = projectPoint3D(
      [mesh.footprintRadius * 0.92, mesh.bottomY - 0.16, 0],
      mvp,
      width,
      height,
    );

    const rx = Math.max(
      width * 0.08,
      Math.hypot(shadowRight.x - shadowAnchor.x, shadowRight.y - shadowAnchor.y) *
        (1.05 + params.shadowSoftness * 0.42),
    );
    const ry = rx * (0.19 + params.shadowSoftness * 0.09);

    // Shadow lifts slightly when device floats higher
    const liftFactor = Math.max(0.35, 1 - Math.max(0, params.pose.posY) * 1.4);
    const shiftX = -params.pose.lightSweep * rx * 0.1;
    const cx = shadowAnchor.x + shiftX;
    const cy = Math.min(height * 0.95, shadowAnchor.y + ry * 0.35);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);

    // Broad ambient softbox shadow
    const ambientAlpha = 0.32 * params.shadowSoftness * liftFactor;
    const outer = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
    outer.addColorStop(0, `rgba(0, 0, 0, ${ambientAlpha.toFixed(3)})`);
    outer.addColorStop(0.55, `rgba(0, 0, 0, ${(ambientAlpha * 0.42).toFixed(3)})`);
    outer.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();

    // Tighter grounded contact shadow
    const contactR = rx * 0.56;
    const contactAlpha = 0.38 * params.shadowSoftness * liftFactor;
    const inner = ctx.createRadialGradient(0, 0, contactR * 0.04, 0, 0, contactR);
    inner.addColorStop(0, `rgba(0, 0, 0, ${contactAlpha.toFixed(3)})`);
    inner.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(0, 0, contactR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private renderWebGLDevice(
    width: number,
    height: number,
    params: StudioRenderFrameParams,
    extraYOffset: number,
    baseScale: number,
  ): boolean {
    const gl = this.gl;
    const prog = this.program;
    const tex = this.screenTex;
    if (!gl || !prog || !tex) return false;
    if (gl.isContextLost()) return false;

    const gpuMesh = this.ensureGpuMesh(params.device);
    if (!gpuMesh) return false;

    if (this.glCanvas.width !== width || this.glCanvas.height !== height) {
      this.glCanvas.width = width;
      this.glCanvas.height = height;
    }

    gl.viewport(0, 0, width, height);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Upload crisp live screen texture
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (this.anisoExt && this.maxAniso > 1) {
      gl.texParameterf(
        gl.TEXTURE_2D,
        this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT,
        this.maxAniso,
      );
    }
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.screenCanvas,
    );
    gl.generateMipmap(gl.TEXTURE_2D);

    const aspect = Math.max(0.1, width / Math.max(1, height));
    const cameraZ = aspect < 0.85 ? 5.4 / Math.max(0.58, aspect * 1.05) : 5.4;
    const viewProj = computeViewProjectionMatrix(width, height, 34, 5.4);
    const model = buildDeviceModelMatrix(params.pose, extraYOffset, baseScale);
    const normalMat = mat4Upper3x3(model);
    const finish = DEVICE_FINISH_SPECS[params.finish];

    gl.useProgram(prog);
    gl.uniformMatrix4fv(this.uniforms.uModel, false, model);
    gl.uniformMatrix4fv(this.uniforms.uViewProj, false, viewProj);
    gl.uniformMatrix3fv(this.uniforms.uNormalMat, false, normalMat);
    gl.uniform1i(this.uniforms.uScreenTex, 0);
    gl.uniform3fv(this.uniforms.uChassisColor, finish.chassisRgb);
    gl.uniform3fv(this.uniforms.uBevelColor, finish.bevelRgb);
    gl.uniform3fv(this.uniforms.uBezelColor, finish.bezelRgb);
    gl.uniform3fv(this.uniforms.uAccentColor, finish.accentRgb);
    gl.uniform1f(this.uniforms.uMetalness, finish.metalness);
    gl.uniform1f(this.uniforms.uLightSweep, params.pose.lightSweep);
    gl.uniform1f(this.uniforms.uSheenIntensity, params.sheenIntensity);
    gl.uniform1f(this.uniforms.uScreenCornerRadius, gpuMesh.screenCornerRadiusUv);
    gl.uniform3f(this.uniforms.uCameraPos, 0, 0, cameraZ);

    gl.bindVertexArray(gpuMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, gpuMesh.vertexCount);
    gl.bindVertexArray(null);
    return true;
  }

  /**
   * Crisp 2.5D projected canvas fallback when WebGL2 is unavailable.
   */
  private renderFallback2DDevice(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    params: StudioRenderFrameParams,
    extraYOffset: number,
    baseScale: number,
  ): void {
    const spec = DEVICE_HARDWARE_SPECS[params.device];
    const finish = DEVICE_FINISH_SPECS[params.finish];
    const model = buildDeviceModelMatrix(params.pose, extraYOffset, baseScale);
    const viewProj = computeViewProjectionMatrix(width, height, 34, 5.4);
    const mvp = mat4Multiply(viewProj, model);

    const hw = spec.width / 2;
    const hh = spec.height / 2;
    const hd = Math.min(0.14, spec.depth) / 2;

    const cornersFront = [
      projectPoint3D([-hw, hh, hd], mvp, width, height),
      projectPoint3D([hw, hh, hd], mvp, width, height),
      projectPoint3D([hw, -hh, hd], mvp, width, height),
      projectPoint3D([-hw, -hh, hd], mvp, width, height),
    ];
    const cornersBack = [
      projectPoint3D([-hw, hh, -hd], mvp, width, height),
      projectPoint3D([hw, hh, -hd], mvp, width, height),
      projectPoint3D([hw, -hh, -hd], mvp, width, height),
      projectPoint3D([-hw, -hh, -hd], mvp, width, height),
    ];

    const rgbCss = (rgb: [number, number, number]) =>
      `rgb(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)})`;

    // Extruded metallic sides
    ctx.save();
    for (let i = 0; i < 4; i += 1) {
      const next = (i + 1) % 4;
      ctx.beginPath();
      ctx.moveTo(cornersBack[i].x, cornersBack[i].y);
      ctx.lineTo(cornersBack[next].x, cornersBack[next].y);
      ctx.lineTo(cornersFront[next].x, cornersFront[next].y);
      ctx.lineTo(cornersFront[i].x, cornersFront[i].y);
      ctx.closePath();
      ctx.fillStyle = rgbCss(finish.chassisRgb);
      ctx.fill();
      ctx.strokeStyle = rgbCss(finish.bevelRgb);
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Front obsidian chassis polygon
    ctx.beginPath();
    ctx.moveTo(cornersFront[0].x, cornersFront[0].y);
    for (let i = 1; i < 4; i += 1) {
      ctx.lineTo(cornersFront[i].x, cornersFront[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = rgbCss(finish.bezelRgb);
    ctx.fill();
    ctx.strokeStyle = rgbCss(finish.bevelRgb);
    ctx.lineWidth = 3;
    ctx.stroke();

    // Affine-mapped screen inside front quad
    const p0 = cornersFront[0];
    const p1 = cornersFront[1];
    const p3 = cornersFront[3];
    const inset = 0.045;
    const sx0 = p0.x + (p1.x - p0.x) * inset + (p3.x - p0.x) * inset;
    const sy0 = p0.y + (p1.y - p0.y) * inset + (p3.y - p0.y) * inset;
    const ux = (p1.x - p0.x) * (1 - inset * 2);
    const uy = (p1.y - p0.y) * (1 - inset * 2);
    const vx = (p3.x - p0.x) * (1 - inset * 2);
    const vy = (p3.y - p0.y) * (1 - inset * 2);

    ctx.save();
    ctx.transform(
      ux / this.screenCanvas.width,
      uy / this.screenCanvas.width,
      vx / this.screenCanvas.height,
      vy / this.screenCanvas.height,
      sx0,
      sy0,
    );
    ctx.drawImage(this.screenCanvas, 0, 0);
    ctx.restore();
    ctx.restore();
  }

  private drawLaunchOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    params: StudioRenderFrameParams,
  ): void {
    const { overlay } = params;
    if (!overlay.enabled) return;
    const kicker = overlay.kicker.trim();
    const headline = overlay.headline.trim();
    const subtitle = overlay.subtitle.trim();
    if (!kicker && !headline && !subtitle) return;

    const anim = evaluateOverlayAnimation(
      params.timeSec,
      params.durationSec,
      overlay.revealDelaySec,
    );
    if (anim.opacity <= 0.004) return;

    const tone = resolveOverlayTextTone(
      overlay.tone,
      params.backdropMode,
      params.meshBackdropId,
      params.solidColor,
    );
    const isLightText = tone === "light";
    const primary = isLightText ? "#FAF6F1" : "#151210";
    const secondary = isLightText
      ? "rgba(250, 246, 241, 0.74)"
      : "rgba(21, 18, 16, 0.68)";
    const pillBg = isLightText
      ? "rgba(250, 246, 241, 0.11)"
      : "rgba(21, 18, 16, 0.08)";
    const pillBorder = isLightText
      ? "rgba(250, 246, 241, 0.22)"
      : "rgba(21, 18, 16, 0.16)";
    const pillText = isLightText ? "#F3B28C" : "#B65326";

    const minSide = Math.min(width, height);
    const kickerSize = Math.max(13, Math.round(minSide * 0.0175));
    const titleSize = Math.max(24, Math.round(minSide * 0.056));
    const subSize = Math.max(15, Math.round(minSide * 0.0235));
    const maxTextW = width * 0.82;
    const slidePx = anim.translateYNorm * minSide * 0.036;

    ctx.save();
    ctx.globalAlpha = anim.opacity;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    // Measure block height so bottom positioning sits flush & balanced
    ctx.font = `700 ${titleSize}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
    const titleLines = headline ? wrapText(ctx, headline, maxTextW, 2) : [];
    ctx.font = `500 ${subSize}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
    const subLines = subtitle ? wrapText(ctx, subtitle, maxTextW * 0.88, 2) : [];

    const pillH = kicker ? Math.round(kickerSize * 2.15) : 0;
    const titleLH = Math.round(titleSize * 1.12);
    const subLH = Math.round(subSize * 1.38);
    const totalH =
      (pillH ? pillH + Math.round(minSide * 0.016) : 0) +
      titleLines.length * titleLH +
      (subLines.length ? Math.round(minSide * 0.012) + subLines.length * subLH : 0);

    let cursorY =
      overlay.position === "top"
        ? Math.round(height * 0.062) + slidePx
        : Math.round(height * 0.935 - totalH) + slidePx;

    if (kicker) {
      ctx.save();
      ctx.font = `600 ${kickerSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const textW = ctx.measureText(kicker).width;
      const pillW = textW + kickerSize * 2.1;
      const cx = width / 2;
      const cy = cursorY + pillH / 2;
      ctx.translate(cx, cy);
      ctx.scale(anim.pillScale, anim.pillScale);
      drawRoundedRectPath(ctx, -pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
      ctx.fillStyle = pillBg;
      ctx.fill();
      ctx.strokeStyle = pillBorder;
      ctx.lineWidth = Math.max(1.2, minSide * 0.0014);
      ctx.stroke();

      ctx.fillStyle = pillText;
      ctx.textBaseline = "middle";
      ctx.fillText(kicker, 0, 1);
      ctx.restore();
      cursorY += pillH + Math.round(minSide * 0.016);
    }

    if (titleLines.length) {
      ctx.font = `700 ${titleSize}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      ctx.fillStyle = primary;
      if (isLightText) {
        ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
        ctx.shadowBlur = Math.round(minSide * 0.018);
      }
      for (const line of titleLines) {
        ctx.fillText(line, width / 2, cursorY);
        cursorY += titleLH;
      }
      ctx.shadowBlur = 0;
    }

    if (subLines.length) {
      cursorY += Math.round(minSide * 0.01);
      ctx.font = `500 ${subSize}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      ctx.fillStyle = secondary;
      for (const line of subLines) {
        ctx.fillText(line, width / 2, cursorY);
        cursorY += subLH;
      }
    }

    ctx.restore();
  }

  private drawFilmGrain(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    params: StudioRenderFrameParams,
  ): void {
    if (params.filmGrain <= 0.01 || params.backdropMode === "transparent") {
      return;
    }
    const pattern = ctx.createPattern(this.grainCanvas, "repeat");
    if (!pattern) return;
    ctx.save();
    ctx.globalAlpha = params.filmGrain * 0.085;
    ctx.globalCompositeOperation = "overlay";
    const jitterX = Math.floor((params.timeSec * 29) % 128);
    const jitterY = Math.floor((params.timeSec * 47) % 128);
    ctx.translate(-jitterX, -jitterY);
    ctx.fillStyle = pattern;
    ctx.fillRect(jitterX, jitterY, width + 128, height + 128);
    ctx.restore();
  }

  /**
   * Renders a full studio frame onto the target 2D canvas.
   */
  renderFrame(
    targetCanvas: HTMLCanvasElement,
    params: StudioRenderFrameParams,
  ): void {
    if (this.disposed) return;
    const width = targetCanvas.width;
    const height = targetCanvas.height;
    if (width <= 0 || height <= 0) return;

    const ctx = targetCanvas.getContext("2d");
    if (!ctx) return;

    // 1. Update high-DPI screen texture (live image, video frame, or animated demo UI)
    renderScreenTextureCanvas(this.screenCanvas, {
      device: params.device,
      finish: params.finish,
      screenFit: params.screenFit,
      browserUrl: params.browserUrl,
      timeSec: params.timeSec,
      media: params.screenMedia,
    });

    // Compute balanced device framing when Launch Title Overlay is enabled
    const hasOverlayText =
      params.overlay.enabled &&
      Boolean(
        params.overlay.kicker.trim() ||
          params.overlay.headline.trim() ||
          params.overlay.subtitle.trim(),
      );
    const extraYOffset = hasOverlayText
      ? params.overlay.position === "top"
        ? -0.26
        : 0.24
      : 0;
    const baseScale = hasOverlayText ? 0.87 : 1.0;

    // 2. Backdrop layer
    this.drawBackdrop(ctx, width, height, params);

    // 3. Grounded studio floor shadow
    this.drawGroundedShadow(ctx, width, height, params, extraYOffset, baseScale);

    // 4. 3D Hardware model (WebGL2 primary, crisp 2.5D fallback)
    const renderedGl = this.renderWebGLDevice(
      width,
      height,
      params,
      extraYOffset,
      baseScale,
    );
    if (renderedGl) {
      ctx.drawImage(this.glCanvas, 0, 0, width, height);
    } else {
      this.renderFallback2DDevice(
        ctx,
        width,
        height,
        params,
        extraYOffset,
        baseScale,
      );
    }

    // 5. Launch Title Overlay
    this.drawLaunchOverlay(ctx, width, height, params);

    // 6. Subtle Studio Film Grain
    this.drawFilmGrain(ctx, width, height, params);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    const gl = this.gl;
    if (gl) {
      for (const gpu of this.meshMap.values()) {
        gl.deleteVertexArray(gpu.vao);
        gl.deleteBuffer(gpu.vbo);
      }
      this.meshMap.clear();
      if (this.screenTex) gl.deleteTexture(this.screenTex);
      if (this.program) gl.deleteProgram(this.program);
      const loseExt = gl.getExtension("WEBGL_lose_context");
      loseExt?.loseContext();
    }
    this.gl = null;
    this.program = null;
    this.screenTex = null;
  }
}
