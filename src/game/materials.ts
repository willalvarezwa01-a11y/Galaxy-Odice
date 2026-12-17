import * as THREE from 'three';
import { PlanetConfig } from './types';

function hexToCss(hex: number, alpha = 1): string {
  const c = new THREE.Color(hex);
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function seededRand(seed: number): () => number {
  let s = Math.floor(seed * 10000) + 1;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function createPlanetSpaceTexture(planet: PlanetConfig, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(planet.terrainSeed * 13);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, hexToCss(planet.spaceSecondaryColor));
  grad.addColorStop(0.5, hexToCss(planet.spaceColor));
  grad.addColorStop(1, hexToCss(planet.spaceSecondaryColor));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (planet.id === 'jupiter' || planet.id === 'saturn' || planet.id === 'uranus' || planet.id === 'neptune') {
    for (let i = 0; i < 28; i++) {
      const y = rand() * 256;
      const h = 3 + rand() * 16;
      ctx.fillStyle = i % 2 === 0 ? hexToCss(planet.spaceSecondaryColor, 0.38) : hexToCss(planet.atmosphereColor, 0.28);
      ctx.fillRect(0, y, 512, h);
    }
    if (planet.id === 'jupiter') {
      ctx.fillStyle = 'rgba(194, 65, 12, 0.9)';
      ctx.beginPath();
      ctx.ellipse(320, 152, 36, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else if (planet.id === 'earth') {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#22c55e';
    for (let i = 0; i < 20; i++) {
      ctx.beginPath();
      ctx.ellipse(rand() * 512, 35 + rand() * 186, 20 + rand() * 48, 12 + rand() * 28, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
    ctx.fillRect(0, 0, 512, 18);
    ctx.fillRect(0, 238, 512, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    for (let i = 0; i < 32; i++) {
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 256, 26 + rand() * 55, 4 + rand() * 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 75; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const r = 4 + rand() * 22;
      ctx.fillStyle = i % 3 === 0 ? hexToCss(planet.spaceSecondaryColor, 0.42) : 'rgba(0, 0, 0, 0.22)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTerrainDetailTexture(planet: PlanetConfig, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(planet.terrainSeed * 31);

  ctx.fillStyle = hexToCss(planet.groundColorA);
  ctx.fillRect(0, 0, 512, 512);

  // Subtle sedimentary strata & organic soil speckles
  for (let i = 0; i < 900; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1.5 + rand() * 11;
    ctx.fillStyle =
      i % 3 === 0
        ? hexToCss(planet.groundColorB, 0.26)
        : i % 3 === 1
        ? hexToCss(planet.rockColor, 0.16)
        : 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTechPanelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);

  // Panel seams
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 248);
  ctx.beginPath();
  ctx.moveTo(128, 4);
  ctx.lineTo(128, 252);
  ctx.moveTo(4, 128);
  ctx.lineTo(252, 128);
  ctx.stroke();

  // Corner rivets
  ctx.fillStyle = '#475569';
  [18, 114, 142, 238].forEach((x) => {
    [18, 114, 142, 238].forEach((y) => {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  // Subtle vent slats
  ctx.fillStyle = '#94a3b8';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(28, 46 + i * 12, 72, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createLandingPadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 512);

  // Radial deck plates
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(256 + Math.cos(a) * 250, 256 + Math.sin(a) * 250);
    ctx.stroke();
  }

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 7;
  ctx.setLineDash([28, 18]);
  ctx.beginPath();
  ctx.arc(256, 256, 178, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(184, 168, 28, 176);
  ctx.fillRect(300, 168, 28, 176);
  ctx.fillRect(184, 242, 144, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createNebulaSkyTexture(primaryHex: number, secondaryHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(42);

  ctx.fillStyle = '#030612';
  ctx.fillRect(0, 0, 512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#02040a');
  grad.addColorStop(0.55, hexToCss(primaryHex, 0.62));
  grad.addColorStop(1, hexToCss(secondaryHex, 0.68));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft nebula clouds
  for (let i = 0; i < 16; i++) {
    const x = rand() * 512;
    const y = 30 + rand() * 140;
    const r = 35 + rand() * 85;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, hexToCss(secondaryHex, 0.24));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Sharp sky stars
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 180; i++) {
    const sz = rand() > 0.85 ? 2 : 1;
    ctx.fillRect(rand() * 512, rand() * 165, sz, sz);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
