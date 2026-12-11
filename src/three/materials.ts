import * as THREE from 'three';

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createFloorGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Soft milky sky-cream base
  ctx.fillStyle = '#F2F6FF';
  ctx.fillRect(0, 0, size, size);

  // Dreamy pastel radial glow in center
  const rad = ctx.createRadialGradient(size / 2, size / 2, 30, size / 2, size / 2, size * 0.48);
  rad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  rad.addColorStop(0.45, 'rgba(224, 238, 255, 0.65)');
  rad.addColorStop(0.8, 'rgba(237, 233, 254, 0.25)');
  rad.addColorStop(1, 'rgba(242, 246, 255, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Delicate architectural grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Soft pastel orbital rings
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.42)';
  ctx.lineWidth = 2;
  [145, 275, 415].forEach((radius) => {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
    ctx.stroke();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy || 1);
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(100, 116, 139, 0.28)');
  grad.addColorStop(0.55, 'rgba(148, 163, 184, 0.12)');
  grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface VaultMaterialLibrary {
  porcelainBase: THREE.MeshPhysicalMaterial;
  pastelSkyBase: THREE.MeshPhysicalMaterial;
  cloudPuffWhite: THREE.MeshStandardMaterial;
  cloudPuffMist: THREE.MeshStandardMaterial;
  pastelCorePearl: THREE.MeshStandardMaterial;
  lavenderHalo: THREE.MeshStandardMaterial;
  skyHalo: THREE.MeshStandardMaterial;
  glassVault: THREE.MeshPhysicalMaterial;
  fiberConduit: THREE.MeshStandardMaterial;
  packetGlow: THREE.MeshBasicMaterial;
  formatDocs: Record<'PDF' | 'DOCX' | 'XLSX' | 'JPG', THREE.MeshStandardMaterial>;
  shadowTex: THREE.CanvasTexture;
  dispose: () => void;
}

export function createMaterialLibrary(isSoftwareGl: boolean): VaultMaterialLibrary {
  const porcelainBase = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.04,
    roughness: 0.36,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
  });

  const pastelSkyBase = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    metalness: 0.06,
    roughness: 0.32,
    clearcoat: 0.5,
    clearcoatRoughness: 0.25,
  });

  const cloudPuffWhite = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.68,
    metalness: 0.02,
  });

  const cloudPuffMist = new THREE.MeshStandardMaterial({
    color: 0xeaf2ff,
    roughness: 0.65,
    metalness: 0.02,
  });

  const pastelCorePearl = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    emissive: 0x60a5fa,
    emissiveIntensity: 0.42,
    metalness: 0.18,
    roughness: 0.22,
  });

  const lavenderHalo = new THREE.MeshStandardMaterial({
    color: 0xc4b5fd,
    emissive: 0xa78bfa,
    emissiveIntensity: 0.28,
    metalness: 0.2,
    roughness: 0.25,
  });

  const skyHalo = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    emissive: 0x60a5fa,
    emissiveIntensity: 0.3,
    metalness: 0.2,
    roughness: 0.25,
  });

  const glassVault = new THREE.MeshPhysicalMaterial({
    color: 0xf8fbff,
    metalness: 0.02,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.82,
    transparent: true,
    opacity: isSoftwareGl ? 0.36 : 0.88,
    ior: 1.44,
    thickness: 0.45,
    clearcoat: 0.9,
    depthWrite: false,
  });

  const fiberConduit = new THREE.MeshStandardMaterial({
    color: 0xbfdbfe,
    emissive: 0x93c5fd,
    emissiveIntensity: 0.22,
    metalness: 0.12,
    roughness: 0.38,
  });

  const packetGlow = new THREE.MeshBasicMaterial({
    color: 0x60a5fa,
  });

  // Soft pastel document tile colors per file format
  const formatDocs: Record<'PDF' | 'DOCX' | 'XLSX' | 'JPG', THREE.MeshStandardMaterial> = {
    PDF: new THREE.MeshStandardMaterial({color: 0xfda4af, roughness: 0.38, metalness: 0.05}), // Pastel Coral Rose
    DOCX: new THREE.MeshStandardMaterial({color: 0x93c5fd, roughness: 0.38, metalness: 0.05}), // Pastel Sky Blue
    XLSX: new THREE.MeshStandardMaterial({color: 0x6ee7b7, roughness: 0.38, metalness: 0.05}), // Pastel Mint
    JPG: new THREE.MeshStandardMaterial({color: 0xfde047, roughness: 0.42, metalness: 0.05}), // Pastel Buttercream
  };

  const shadowTex = createContactShadowTexture();

  return {
    porcelainBase,
    pastelSkyBase,
    cloudPuffWhite,
    cloudPuffMist,
    pastelCorePearl,
    lavenderHalo,
    skyHalo,
    glassVault,
    fiberConduit,
    packetGlow,
    formatDocs,
    shadowTex,
    dispose: () => {
      porcelainBase.dispose();
      pastelSkyBase.dispose();
      cloudPuffWhite.dispose();
      cloudPuffMist.dispose();
      pastelCorePearl.dispose();
      lavenderHalo.dispose();
      skyHalo.dispose();
      glassVault.dispose();
      fiberConduit.dispose();
      packetGlow.dispose();
      Object.values(formatDocs).forEach((m) => m.dispose());
      shadowTex.dispose();
    },
  };
}
