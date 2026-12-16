import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Draw the authentic Plaza México diamond quatrefoil flower emblem on a 2D canvas */
function drawPlazaDiamondEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strokeColor = '#0A6E24',
  fillBg = '#FFFFFF'
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);

  const s = radius * 1.32;
  ctx.fillStyle = fillBg;
  ctx.fillRect(-s / 2, -s / 2, s, s);

  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(2, radius * 0.11);
  ctx.strokeRect(-s / 2, -s / 2, s, s);

  const inner = s * 0.8;
  ctx.lineWidth = Math.max(1.5, radius * 0.06);
  ctx.strokeRect(-inner / 2, -inner / 2, inner, inner);

  // 4-petal Mexican floral rosette inside
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = strokeColor;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
    ctx.beginPath();
    ctx.ellipse(0, -radius * 0.34, radius * 0.21, radius * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = fillBg;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = strokeColor;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function createStuccoTexture(baseHex = '#F3EFE6', repeatX = 4, repeatY = 2): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural trowel grain
  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 0.6 + Math.random() * 2.2;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(90,78,62,0.045)';
    ctx.fillRect(x, y, r, r);
  }
  // Faint architectural panel seams
  ctx.strokeStyle = 'rgba(120, 108, 92, 0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 510, 254);
  ctx.strokeRect(1, 256, 510, 254);

  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createFloorTileTexture(repeatX = 14, repeatY = 12): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#EAE4D8';
  ctx.fillRect(0, 0, 512, 512);

  const tiles = 4;
  const step = 512 / tiles;
  for (let gx = 0; gx < tiles; gx++) {
    for (let gy = 0; gy < tiles; gy++) {
      const shade = (gx + gy) % 2 === 0 ? '#EFEAE0' : '#E5DEC9';
      ctx.fillStyle = shade;
      ctx.fillRect(gx * step + 3, gy * step + 3, step - 6, step - 6);

      // Subtle warm travertine veins
      ctx.fillStyle = 'rgba(182, 165, 140, 0.11)';
      ctx.fillRect(gx * step + 10, gy * step + 28 + (gx * 13) % 40, step - 24, 4);
    }
  }
  ctx.strokeStyle = '#CFC6B6';
  ctx.lineWidth = 4;
  for (let i = 0; i <= tiles; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(512, i * step);
    ctx.stroke();
  }
  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createAsphaltTexture(repeatX = 10, repeatY = 6): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#31363B';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const alpha = 0.04 + Math.random() * 0.08;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createWoodSlatsTexture(repeatX = 2, repeatY = 1): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#4A2614';
  ctx.fillRect(0, 0, 512, 512);

  const slats = 24;
  const h = 512 / slats;
  for (let i = 0; i < slats; i++) {
    const y = i * h;
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#D9814C');
    grad.addColorStop(0.55, '#BE6736');
    grad.addColorStop(0.84, '#924822');
    grad.addColorStop(0.86, '#2F180D');
    grad.addColorStop(1, '#261209');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 512, h);
  }
  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createStorefrontWindowTexture(accentHex = '#00AB1A'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);

  // Warm illuminated boutique interior gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#FFF4DF');
  grad.addColorStop(0.45, '#E9DEC8');
  grad.addColorStop(1, '#B3A694');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Interior shelving / display silhouettes
  ctx.fillStyle = 'rgba(40, 44, 48, 0.16)';
  ctx.fillRect(36, 95, 110, 130);
  ctx.fillRect(190, 115, 130, 110);
  ctx.fillRect(364, 90, 110, 135);

  // Warm pendant glow orbs inside shop
  for (const px of [95, 256, 415]) {
    const rg = ctx.createRadialGradient(px, 46, 4, px, 46, 56);
    rg.addColorStop(0, 'rgba(255, 248, 220, 0.95)');
    rg.addColorStop(1, 'rgba(255, 224, 150, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(px - 60, 0, 120, 120);
  }

  // Diagonal architectural glass reflection sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.lineTo(135, 0);
  ctx.lineTo(65, 256);
  ctx.lineTo(-20, 256);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(310, 0);
  ctx.lineTo(365, 0);
  ctx.lineTo(295, 256);
  ctx.lineTo(240, 256);
  ctx.closePath();
  ctx.fill();

  // Dark anodized aluminum glass mullions
  ctx.fillStyle = '#252B2E';
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 242, 512, 14);
  ctx.fillRect(0, 0, 12, 256);
  ctx.fillRect(500, 0, 12, 256);
  ctx.fillRect(168, 0, 8, 256);
  ctx.fillRect(336, 0, 8, 256);

  // Thin brand transom accent strip
  ctx.fillStyle = accentHex;
  ctx.fillRect(12, 12, 488, 10);

  return finalizeTexture(canvas);
}

export interface SignOptions {
  title: string;
  subtitle?: string;
  bg?: string;
  fg?: string;
  accent?: string;
  width?: number;
  height?: number;
  withPlazaEmblem?: boolean;
  style?: 'default' | 'chedraui' | 'cinepolis' | 'carls' | 'hogar' | 'farmacia';
}

export function createSignTexture(opts: SignOptions): THREE.CanvasTexture {
  const w = opts.width ?? 1024;
  const h = opts.height ?? 256;
  const [canvas, ctx] = makeCanvas(w, h);

  if (opts.style === 'chedraui') {
    // Authentic Chedraui Selecto orange/navy on terracotta wood slats!
    const slats = 28;
    const sh = h / slats;
    for (let i = 0; i < slats; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#C86D3A' : '#A95528';
      ctx.fillRect(0, i * sh, w, sh * 0.82);
      ctx.fillStyle = '#3D1D0D';
      ctx.fillRect(0, i * sh + sh * 0.82, w, sh * 0.18);
    }
    // Warm glow behind lettering
    const rg = ctx.createRadialGradient(w * 0.5, h * 0.52, 20, w * 0.5, h * 0.52, w * 0.44);
    rg.addColorStop(0, 'rgba(255, 195, 110, 0.35)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    // "Selecto" script-style upper mark
    ctx.fillStyle = '#FF9A1F';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.font = `italic 700 ${Math.round(h * 0.24)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('Selecto', w * 0.56, h * 0.36);
    ctx.fillText('Selecto', w * 0.56, h * 0.36);

    // Stylized orange cart/family mark left of Selecto
    ctx.fillStyle = '#FF8C1A';
    ctx.beginPath();
    ctx.arc(w * 0.27, h * 0.28, h * 0.06, 0, Math.PI * 2);
    ctx.arc(w * 0.33, h * 0.31, h * 0.048, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(w * 0.24, h * 0.35, w * 0.13, h * 0.08);

    // Bold "CHEDRAUI" navy-blue with crisp white illuminated outline
    ctx.font = `800 ${Math.round(h * 0.28)}px Lexend, Arial, sans-serif`;
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#FFFFFF';
    ctx.strokeText('CHEDRAUI', w * 0.5, h * 0.68);
    ctx.fillStyle = '#154488';
    ctx.fillText('CHEDRAUI', w * 0.5, h * 0.68);
    return finalizeTexture(canvas);
  }

  if (opts.style === 'cinepolis') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#072259');
    grad.addColorStop(0.5, '#0D3C96');
    grad.addColorStop(1, '#072259');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Golden marquee borders
    ctx.fillStyle = '#F6C23E';
    ctx.fillRect(0, 14, w, 10);
    ctx.fillRect(0, h - 24, w, 10);

    // Cinema star circle emblem
    ctx.fillStyle = '#F6C23E';
    ctx.beginPath();
    ctx.arc(w * 0.16, h * 0.5, h * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0D3C96';
    ctx.beginPath();
    ctx.arc(w * 0.16, h * 0.5, h * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F6C23E';
    ctx.font = `800 ${Math.round(h * 0.22)}px Lexend, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', w * 0.16, h * 0.52);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(h * 0.42)}px Lexend, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText('Cinépolis', w * 0.26, h * 0.52);
    return finalizeTexture(canvas);
  }

  if (opts.style === 'carls') {
    ctx.fillStyle = '#191919';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#D9261C';
    ctx.fillRect(0, h - 26, w, 26);

    // Golden star icon
    ctx.fillStyle = '#FFC61A';
    ctx.font = `900 ${Math.round(h * 0.46)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', w * 0.16, h * 0.48);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `italic 800 ${Math.round(h * 0.42)}px Georgia, serif`;
    ctx.textAlign = 'left';
    ctx.fillText("Carl's Jr.", w * 0.26, h * 0.48);
    return finalizeTexture(canvas);
  }

  if (opts.style === 'hogar') {
    ctx.fillStyle = '#F2EFE6';
    ctx.fillRect(0, 0, w, h);

    // Rounded red crest matching real Hogar China / Minutomi photo
    const bw = w * 0.34;
    const bh = h * 0.58;
    const bx = (w - bw) / 2;
    const by = h * 0.08;
    ctx.fillStyle = '#BA1D24';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 24);
    ctx.fill();
    ctx.fillStyle = '#1D2D6E';
    ctx.fillRect(bx, by + bh * 0.72, bw, bh * 0.28);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(h * 0.17)}px Lexend, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOGAR CHINA', w * 0.5, by + bh * 0.42);
    ctx.font = `600 ${Math.round(h * 0.1)}px Lexend, sans-serif`;
    ctx.fillText('★ ★ ★ ★ ★', w * 0.5, by + bh * 0.86);

    ctx.fillStyle = '#B81C24';
    ctx.font = `800 ${Math.round(h * 0.15)}px Lexend, sans-serif`;
    ctx.fillText('MAYOREO Y MENUDEO · BIENVENIDO', w * 0.5, h * 0.84);
    return finalizeTexture(canvas);
  }

  if (opts.style === 'farmacia') {
    ctx.fillStyle = '#0D47A1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#E53935';
    ctx.fillRect(0, h - 24, w, 24);

    // Pink/white cross emblem
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(w * 0.085, h * 0.22, h * 0.16, h * 0.48);
    ctx.fillRect(w * 0.085 - h * 0.16, h * 0.38, h * 0.48, h * 0.16);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(h * 0.25)}px Lexend, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Farmacias Guadalajara', w * 0.2, h * 0.42);
    ctx.fillStyle = '#FFD54F';
    ctx.font = `700 ${Math.round(h * 0.16)}px Lexend, sans-serif`;
    ctx.fillText('SÚPER FARMACIA · ABIERTO 24 HORAS', w * 0.2, h * 0.72);
    return finalizeTexture(canvas);
  }

  // Default refined architectural fascia sign
  const bg = opts.bg ?? '#F7F4EC';
  const fg = opts.fg ?? '#1B241E';
  const accent = opts.accent ?? '#00AB1A';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = accent;
  ctx.fillRect(0, h - 14, w, 14);

  if (opts.withPlazaEmblem) {
    drawPlazaDiamondEmblem(ctx, h * 0.58, h * 0.48, h * 0.34, '#008A16', '#FFFFFF');
    ctx.fillStyle = fg;
    ctx.font = `700 ${Math.round(h * 0.34)}px Lexend, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.title, h * 1.12, opts.subtitle ? h * 0.4 : h * 0.49);
    if (opts.subtitle) {
      ctx.fillStyle = accent;
      ctx.font = `600 ${Math.round(h * 0.15)}px Plus Jakarta Sans, sans-serif`;
      ctx.fillText(opts.subtitle, h * 1.14, h * 0.72);
    }
  } else {
    ctx.fillStyle = fg;
    ctx.font = `800 ${Math.round(h * (opts.subtitle ? 0.34 : 0.42))}px Lexend, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.title, w * 0.5, opts.subtitle ? h * 0.39 : h * 0.48);
    if (opts.subtitle) {
      ctx.fillStyle = accent;
      ctx.font = `600 ${Math.round(h * 0.17)}px Plus Jakarta Sans, sans-serif`;
      ctx.fillText(opts.subtitle, w * 0.5, h * 0.72);
    }
  }

  return finalizeTexture(canvas);
}

/** Monumental vertical Av. México Totem texture */
export function createTotemTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 1280);
  ctx.fillStyle = '#1E2421';
  ctx.fillRect(0, 0, 512, 1280);

  // Warm sand architectural side pillars
  ctx.fillStyle = '#D8C3A5';
  ctx.fillRect(0, 0, 32, 1280);
  ctx.fillRect(480, 0, 32, 1280);

  // Header panel with Plaza México diamond emblem
  ctx.fillStyle = '#F7F4EC';
  ctx.fillRect(36, 36, 440, 290);
  drawPlazaDiamondEmblem(ctx, 256, 130, 68, '#008A16', '#FFFFFF');
  ctx.fillStyle = '#142117';
  ctx.font = '800 44px Lexend, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PLAZA MÉXICO', 256, 245);
  ctx.fillStyle = '#008A16';
  ctx.font = '600 22px Plus Jakarta Sans, sans-serif';
  ctx.fillText('AV. MÉXICO #3300 · GDL', 256, 292);

  // Illuminated anchor tenant plaques
  const tenants = [
    { name: 'CHEDRAUI SELECTO', bg: '#C66634', fg: '#FFFFFF' },
    { name: 'Cinépolis', bg: '#0D3C96', fg: '#F6C23E' },
    { name: 'Farmacias Guadalajara 24H', bg: '#154A9E', fg: '#FFFFFF' },
    { name: 'MARTÍ DEPORTES', bg: '#0B7A75', fg: '#FFFFFF' },
    { name: "Carl's Jr.", bg: '#1B1B1B', fg: '#FFC61A' },
    { name: 'ZARAGOZA · STEREN · ACTINVER', bg: '#2F3834', fg: '#E8DFD1' },
    { name: 'PET FRIENDLY · ESTACIONAMIENTO', bg: '#007B16', fg: '#FFFFFF' },
  ];

  tenants.forEach((t, i) => {
    const y = 356 + i * 124;
    ctx.fillStyle = t.bg;
    ctx.beginPath();
    ctx.roundRect(46, y, 420, 102, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = t.fg;
    ctx.font = `800 ${t.name.length > 22 ? 23 : 32}px Lexend, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.name, 256, y + 52);
  });

  return finalizeTexture(canvas);
}

/** Circular illuminated medallion texture for Hogar China facade */
export function createMedallionTexture(kind: 'home' | 'audio' | 'decor'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#FFFDF9';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2B2E33';
  ctx.lineWidth = 10;
  ctx.stroke();

  if (kind === 'home') {
    const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 110);
    g.addColorStop(0, '#FFF1CC');
    g.addColorStop(1, '#E6B87A');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 128, 106, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8C4D20';
    ctx.font = '700 44px Lexend, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOGAR', 128, 128);
  } else if (kind === 'audio') {
    const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 110);
    g.addColorStop(0, '#E3F2FD');
    g.addColorStop(1, '#90CAF9');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 128, 106, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#163A6B';
    ctx.font = '700 42px Lexend, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GADGETS', 128, 128);
  } else {
    const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 110);
    g.addColorStop(0, '#FCE4EC');
    g.addColorStop(1, '#F48FB1');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 128, 106, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7A1C43';
    ctx.font = '700 42px Lexend, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DECOR', 128, 128);
  }

  return finalizeTexture(canvas);
}

/** Smooth gradient sky dome shader material for Day / Sunset / Night */
export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#3B89DC') },
      uMidColor: { value: new THREE.Color('#9ED0F8') },
      uHorizonColor: { value: new THREE.Color('#EAF4FA') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t1 = smoothstep(-0.04, 0.26, h);
        float t2 = smoothstep(0.22, 0.85, h);
        vec3 col = mix(uHorizonColor, uMidColor, t1);
        col = mix(col, uTopColor, t2);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
