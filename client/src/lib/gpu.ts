export interface GpuInfo {
  webgl: boolean;
  /** True when WebGL runs on a CPU rasteriser (no GPU acceleration): animate nothing. */
  software: boolean;
  lowPower: boolean;
}

let cached: GpuInfo | null = null;

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;

/** Probes WebGL once per page load and classifies the device for 3D quality decisions. */
export function detectGpu(): GpuInfo {
  if (cached) return cached;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowPower =
    window.matchMedia("(max-width: 767px)").matches || (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
  let webgl = false;
  let software = false;
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") || canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (gl) {
      webgl = true;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      software = SOFTWARE_RENDERER.test(renderer);
      gl.getExtension("WEBGL_lose_context")?.loseContext(); // release the probe context immediately
    }
  } catch {
    webgl = false;
  }
  cached = { webgl, software, lowPower: lowPower || software };
  return cached;
}
