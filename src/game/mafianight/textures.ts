import * as THREE from 'three';

export interface ProceduralTextures {
  marbleLight: THREE.CanvasTexture;
  marbleDark: THREE.CanvasTexture;
  marbleChecker: THREE.CanvasTexture;
  noirMarble: THREE.CanvasTexture;
  noirGoldBorder: THREE.CanvasTexture;
  walnutWood: THREE.CanvasTexture;
  wallPlaster: THREE.CanvasTexture;
  wallWainscot: THREE.CanvasTexture;
  bulkheadWall: THREE.CanvasTexture;
  deckSteel: THREE.CanvasTexture;
  terrazzo: THREE.CanvasTexture;
  vaultTile: THREE.CanvasTexture;
  carpetBurgundy: THREE.CanvasTexture;
  carpetEmerald: THREE.CanvasTexture;
  slateStone: THREE.CanvasTexture;
  grassLawn: THREE.CanvasTexture;
  stonePath: THREE.CanvasTexture;
  bookshelf: THREE.CanvasTexture;
  paintingA: THREE.CanvasTexture;
  paintingB: THREE.CanvasTexture;
  councilScreen: THREE.CanvasTexture;
  financeScreen: THREE.CanvasTexture;
  opsScreen: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  lightPool: THREE.CanvasTexture;
  circleEmblem: THREE.CanvasTexture;
  persianRug: THREE.CanvasTexture;
  crimsonVelvetRug: THREE.CanvasTexture;
  antiquePersianRug: THREE.CanvasTexture;
  slateSalonRug: THREE.CanvasTexture;
  emeraldRug: THREE.CanvasTexture;
  kitchenTile: THREE.CanvasTexture;
  kitchenMarble: THREE.CanvasTexture;
  kitchenBacksplash: THREE.CanvasTexture;
  createSignTexture: (code: string, title: string, accentHex: string) => THREE.CanvasTexture;
  createRoomLabelTexture: (title: string, accentHex?: string) => THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(
  w: number,
  h: number,
  lowDetail = false
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const scale = lowDetail && w >= 512 ? 0.5 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }
  return [canvas, ctx];
}

function finishTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer,
  lowDetail = false
): ProceduralTextures {
  const maxAniso = lowDetail ? Math.min(2, renderer.capabilities.getMaxAnisotropy()) : renderer.capabilities.getMaxAnisotropy();
  const list: THREE.CanvasTexture[] = [];
  let disposed = false;
  const reg = (t: THREE.CanvasTexture) => {
    list.push(t);
    return t;
  };
  const makeScaledCanvas = (w: number, h: number) => makeCanvas(w, h, lowDetail);

  // 1. Light warm ivory veined marble (cartoon-realistic clarity)
  const [mLightC, ml] = makeScaledCanvas(512, 512);
  ml.fillStyle = '#e7dfd0';
  ml.fillRect(0, 0, 512, 512);
  const rand1 = seededRandom(11);
  for (let i = 0; i < 38; i++) {
    ml.strokeStyle = `rgba(128, 114, 96, ${0.08 + rand1() * 0.14})`;
    ml.lineWidth = 1.5 + rand1() * 3.5;
    ml.beginPath();
    let x = rand1() * 512;
    let y = rand1() * 512;
    ml.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += (rand1() - 0.3) * 90;
      y += (rand1() - 0.5) * 60;
      ml.lineTo(x, y);
    }
    ml.stroke();
  }
  const marbleLight = reg(finishTexture(mLightC, maxAniso, 3, 3));

  // 2. Dark obsidian-slate marble with crisp gold veining
  const [mDarkC, md] = makeScaledCanvas(512, 512);
  md.fillStyle = '#252933';
  md.fillRect(0, 0, 512, 512);
  const rand2 = seededRandom(22);
  for (let i = 0; i < 34; i++) {
    const gold = i % 4 === 0;
    md.strokeStyle = gold
      ? `rgba(222, 180, 96, ${0.18 + rand2() * 0.2})`
      : `rgba(120, 134, 158, ${0.1 + rand2() * 0.14})`;
    md.lineWidth = gold ? 2 : 1.5 + rand2() * 3;
    md.beginPath();
    let x = rand2() * 512;
    let y = rand2() * 512;
    md.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      x += (rand2() - 0.35) * 100;
      y += (rand2() - 0.45) * 70;
      md.lineTo(x, y);
    }
    md.stroke();
  }
  const marbleDark = reg(finishTexture(mDarkC, maxAniso, 3, 3));

  // 3. Cream & ivory luxury marble with obsidian/gold corner cabochons (top-down clarity)
  const [mcC, mc] = makeScaledCanvas(512, 512);
  const sq = 128;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const alt = (row + col) % 2 === 0;
      mc.fillStyle = alt ? '#ebe4d6' : '#dfd7c8';
      mc.fillRect(col * sq, row * sq, sq, sq);
      mc.strokeStyle = 'rgba(148, 128, 92, 0.32)';
      mc.lineWidth = 2;
      mc.strokeRect(col * sq + 2, row * sq + 2, sq - 4, sq - 4);
      // Soft diagonal marble veining
      mc.strokeStyle = 'rgba(118, 108, 94, 0.14)';
      mc.lineWidth = 1.8;
      mc.beginPath();
      mc.moveTo(col * sq + 10, row * sq + sq * (0.2 + rand1() * 0.6));
      mc.bezierCurveTo(
        col * sq + 42, row * sq + rand1() * sq,
        col * sq + 86, row * sq + rand1() * sq,
        col * sq + sq - 10, row * sq + rand1() * sq
      );
      mc.stroke();
    }
  }
  // Obsidian + gold diamond cabochons at tile intersections
  for (let row = 0; row <= 4; row++) {
    for (let col = 0; col <= 4; col++) {
      const cx = col * sq;
      const cy = row * sq;
      mc.fillStyle = '#202634';
      mc.beginPath();
      mc.moveTo(cx, cy - 11);
      mc.lineTo(cx + 11, cy);
      mc.lineTo(cx, cy + 11);
      mc.lineTo(cx - 11, cy);
      mc.closePath();
      mc.fill();
      mc.strokeStyle = '#d4aa58';
      mc.lineWidth = 2;
      mc.stroke();
    }
  }
  const marbleChecker = reg(finishTexture(mcC, maxAniso, 4, 4));

  // 3b. Opulent Obsidian-Espresso Noir Marble with Fine Gold & Cream Veins
  const [nmC, nm] = makeScaledCanvas(512, 512);
  nm.fillStyle = '#1b1d22';
  nm.fillRect(0, 0, 512, 512);
  const randNoir = seededRandom(808);
  // Subtle mottled stone depth
  for (let i = 0; i < 64; i++) {
    const gx = randNoir() * 512;
    const gy = randNoir() * 512;
    const gr = 36 + randNoir() * 88;
    const grad = nm.createRadialGradient(gx, gy, 2, gx, gy, gr);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(46, 48, 56, 0.34)' : 'rgba(14, 15, 19, 0.35)');
    grad.addColorStop(1, 'rgba(27, 29, 34, 0)');
    nm.fillStyle = grad;
    nm.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }
  // Fine dramatic lightning veins
  for (let i = 0; i < 36; i++) {
    const gold = i % 3 === 0;
    nm.strokeStyle = gold
      ? `rgba(218, 178, 102, ${0.14 + randNoir() * 0.24})`
      : `rgba(196, 192, 184, ${0.09 + randNoir() * 0.16})`;
    nm.lineWidth = gold ? 1.2 + randNoir() * 1.4 : 0.8 + randNoir() * 2.1;
    nm.beginPath();
    let x = randNoir() * 512;
    let y = randNoir() * 512;
    nm.moveTo(x, y);
    for (let s = 0; s < 12; s++) {
      x += (randNoir() - 0.3) * 76;
      y += (randNoir() - 0.48) * 62;
      nm.lineTo(x, y);
    }
    nm.stroke();
  }
  // Faint architectural slab grout seams
  nm.strokeStyle = 'rgba(196, 162, 92, 0.08)';
  nm.lineWidth = 2;
  nm.strokeRect(0, 0, 256, 256);
  nm.strokeRect(256, 0, 256, 256);
  nm.strokeRect(0, 256, 256, 256);
  nm.strokeRect(256, 256, 256, 256);
  const noirMarble = reg(finishTexture(nmC, maxAniso, 3, 3));

  // 3c. Transparent Double-Line Gold Geometric Floor Border Overlay
  const [nbC, nb] = makeScaledCanvas(512, 512);
  nb.clearRect(0, 0, 512, 512);
  nb.strokeStyle = 'rgba(216, 176, 98, 0.72)';
  nb.lineWidth = 5;
  nb.strokeRect(18, 18, 476, 476);
  nb.strokeStyle = 'rgba(216, 176, 98, 0.42)';
  nb.lineWidth = 2.5;
  nb.strokeRect(32, 32, 448, 448);
  // Corner Greek-key brackets
  nb.strokeStyle = 'rgba(232, 194, 114, 0.85)';
  nb.lineWidth = 4;
  for (const [cx, cy, sx, sy] of [
    [18, 18, 1, 1],
    [494, 18, -1, 1],
    [18, 494, 1, -1],
    [494, 494, -1, -1],
  ]) {
    nb.strokeRect(cx + (sx > 0 ? 4 : -34), cy + (sy > 0 ? 4 : -34), 30, 30);
  }
  const noirGoldBorder = reg(finishTexture(nbC, maxAniso, 1, 1));
  noirGoldBorder.wrapS = THREE.ClampToEdgeWrapping;
  noirGoldBorder.wrapT = THREE.ClampToEdgeWrapping;

  // 4. Warm golden walnut parquet
  const [wC, w] = makeScaledCanvas(512, 512);
  w.fillStyle = '#5c3c28';
  w.fillRect(0, 0, 512, 512);
  const rand3 = seededRandom(33);
  const plankH = 32;
  for (let row = 0; row < 16; row++) {
    const shade = 78 + Math.floor(rand3() * 24);
    w.fillStyle = `rgb(${shade + 22}, ${shade - 8}, ${shade - 32})`;
    w.fillRect(0, row * plankH, 512, plankH - 2);
    w.fillStyle = 'rgba(255,220,175,0.08)';
    w.fillRect(0, row * plankH, 512, 3);
    for (let g = 0; g < 8; g++) {
      w.strokeStyle = `rgba(38, 22, 12, ${0.12 + rand3() * 0.18})`;
      w.lineWidth = 1.2;
      w.beginPath();
      const gy = row * plankH + rand3() * plankH;
      w.moveTo(0, gy);
      w.lineTo(512, gy + (rand3() - 0.5) * 4);
      w.stroke();
    }
    const split = Math.floor(rand3() * 380) + 64;
    w.fillStyle = '#2d1c12';
    w.fillRect(split, row * plankH, 3, plankH);
  }
  const walnutWood = reg(finishTexture(wC, maxAniso, 3, 3));

  // 5. Clean architectural plaster wall
  const [wpC, wp] = makeScaledCanvas(512, 512);
  const gradW = wp.createLinearGradient(0, 0, 0, 512);
  gradW.addColorStop(0, '#4f525d');
  gradW.addColorStop(0.65, '#3e424d');
  gradW.addColorStop(1, '#2b2e37');
  wp.fillStyle = gradW;
  wp.fillRect(0, 0, 512, 512);
  const rand4 = seededRandom(44);
  for (let i = 0; i < 420; i++) {
    wp.fillStyle = `rgba(255,248,235,${rand4() * 0.03})`;
    wp.fillRect(rand4() * 512, rand4() * 512, 8, 8);
  }
  const wallPlaster = reg(finishTexture(wpC, maxAniso, 2, 1));

  // 6. Luxury wainscoted wall with crisp trim for cartoon-realistic readability
  const [wnC, wn] = makeScaledCanvas(512, 512);
  wn.fillStyle = '#534d47';
  wn.fillRect(0, 0, 512, 512);
  // Subtle cream-taupe upper wall
  wn.fillStyle = '#686159';
  wn.fillRect(0, 28, 512, 276);
  // Lower warm walnut dado paneling
  wn.fillStyle = '#3c2a20';
  wn.fillRect(0, 312, 512, 186);
  // Crisp brass moldings
  wn.fillStyle = '#d4aa58';
  wn.fillRect(0, 304, 512, 10);
  wn.fillRect(0, 496, 512, 16);
  wn.fillRect(0, 0, 512, 16);
  for (let p = 0; p < 4; p++) {
    wn.fillStyle = '#322219';
    wn.fillRect(p * 128 + 18, 336, 92, 138);
    wn.strokeStyle = '#9c7840';
    wn.lineWidth = 4;
    wn.strokeRect(p * 128 + 18, 336, 92, 138);
    wn.strokeStyle = 'rgba(224,186,104,0.38)';
    wn.lineWidth = 2.5;
    wn.strokeRect(p * 128 + 18, 44, 92, 236);
  }
  const wallWainscot = reg(finishTexture(wnC, maxAniso, 2, 1));

  // 7. Spaceship-inspired brushed bulkhead wall paneling (Corridors / Ops)
  const [bhC, bh] = makeScaledCanvas(512, 512);
  bh.fillStyle = '#3a4659';
  bh.fillRect(0, 0, 512, 512);
  // Upper highlight panel
  bh.fillStyle = '#4e5f78';
  bh.fillRect(0, 28, 512, 250);
  // Lower armored bumper skirt
  bh.fillStyle = '#252e3d';
  bh.fillRect(0, 340, 512, 172);
  // Diagonal chamfered trim bar
  bh.fillStyle = '#6d829f';
  bh.fillRect(0, 278, 512, 12);
  bh.fillStyle = '#1f2633';
  bh.fillRect(0, 290, 512, 50);
  // Vertical panel seams + rivets
  for (let p = 0; p < 4; p++) {
    const px = p * 128;
    bh.fillStyle = '#222b38';
    bh.fillRect(px, 0, 5, 512);
    bh.fillStyle = '#7c94b5';
    bh.fillRect(px + 5, 0, 2, 512);
    // Stylized rounded recessed window panel
    bh.fillStyle = '#313d4f';
    bh.beginPath();
    bh.roundRect(px + 20, 62, 88, 178, 10);
    bh.fill();
    bh.strokeStyle = 'rgba(130, 175, 224, 0.35)';
    bh.lineWidth = 3;
    bh.stroke();
    // Rivets
    bh.fillStyle = '#9bb0cc';
    for (const ry of [40, 320, 488]) {
      bh.beginPath();
      bh.arc(px + 18, ry, 4, 0, Math.PI * 2);
      bh.arc(px + 110, ry, 4, 0, Math.PI * 2);
      bh.fill();
    }
  }
  const bulkheadWall = reg(finishTexture(bhC, maxAniso, 2, 1));

  // 8. Spaceship grated steel deck plates (Operations Room / Corridors)
  const [dsC, ds] = makeScaledCanvas(512, 512);
  ds.fillStyle = '#2f3b4d';
  ds.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const x = c * 128;
      const y = r * 128;
      ds.fillStyle = (r + c) % 2 === 0 ? '#3a4960' : '#323f54';
      ds.fillRect(x + 4, y + 4, 120, 120);
      ds.strokeStyle = '#1e2734';
      ds.lineWidth = 4;
      ds.strokeRect(x + 4, y + 4, 120, 120);
      // Grip hash bars
      ds.fillStyle = 'rgba(148,185,222,0.16)';
      for (let t = 0; t < 4; t++) {
        ds.fillRect(x + 22 + t * 24, y + 26, 8, 76);
      }
      // Corner rivets
      ds.fillStyle = '#7e99bd';
      for (const [rx, ry] of [[14, 14], [114, 14], [14, 114], [114, 114]]) {
        ds.beginPath();
        ds.arc(x + rx, y + ry, 3.5, 0, Math.PI * 2);
        ds.fill();
      }
    }
  }
  const deckSteel = reg(finishTexture(dsC, maxAniso, 4, 4));

  // 9. Warm cream-terrazzo dining hall tiles
  const [tzC, tz] = makeScaledCanvas(512, 512);
  tz.fillStyle = '#dfd4c4';
  tz.fillRect(0, 0, 512, 512);
  const randT = seededRandom(77);
  const specks = ['#c48858', '#8a6b52', '#526b62', '#f2e8da', '#b09a7d'];
  for (let i = 0; i < 420; i++) {
    tz.fillStyle = specks[Math.floor(randT() * specks.length)];
    tz.beginPath();
    tz.arc(randT() * 512, randT() * 512, 2 + randT() * 5, 0, Math.PI * 2);
    tz.fill();
  }
  tz.strokeStyle = 'rgba(120,104,88,0.28)';
  tz.lineWidth = 3;
  for (let g = 0; g <= 512; g += 128) {
    tz.beginPath();
    tz.moveTo(g, 0);
    tz.lineTo(g, 512);
    tz.moveTo(0, g);
    tz.lineTo(512, g);
    tz.stroke();
  }
  const terrazzo = reg(finishTexture(tzC, maxAniso, 4, 4));

  // 10. Basement Archive Vault teal-obsidian hexagonal tech tiles
  const [vtC, vt] = makeScaledCanvas(512, 512);
  vt.fillStyle = '#1b2b30';
  vt.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const x = c * 128;
      const y = r * 128;
      vt.fillStyle = (r + c) % 2 === 0 ? '#243a40' : '#1f3339';
      vt.fillRect(x + 6, y + 6, 116, 116);
      vt.strokeStyle = 'rgba(62, 240, 199, 0.25)';
      vt.lineWidth = 3;
      vt.strokeRect(x + 6, y + 6, 116, 116);
      // Inner geometric core diamond
      vt.strokeStyle = 'rgba(62, 240, 199, 0.14)';
      vt.beginPath();
      vt.moveTo(x + 64, y + 26);
      vt.lineTo(x + 102, y + 64);
      vt.lineTo(x + 64, y + 102);
      vt.lineTo(x + 26, y + 64);
      vt.closePath();
      vt.stroke();
    }
  }
  const vaultTile = reg(finishTexture(vtC, maxAniso, 3, 3));

  // 11. Rich burgundy patterned lounge carpet
  const [cbC, cb] = makeScaledCanvas(256, 256);
  cb.fillStyle = '#6c2432';
  cb.fillRect(0, 0, 256, 256);
  cb.strokeStyle = 'rgba(232, 188, 98, 0.34)';
  cb.lineWidth = 2.5;
  for (let i = 0; i < 256; i += 64) {
    for (let j = 0; j < 256; j += 64) {
      cb.strokeRect(i + 8, j + 8, 48, 48);
      cb.beginPath();
      cb.moveTo(i + 32, j + 12);
      cb.lineTo(i + 52, j + 32);
      cb.lineTo(i + 32, j + 52);
      cb.lineTo(i + 12, j + 32);
      cb.closePath();
      cb.stroke();
    }
  }
  const carpetBurgundy = reg(finishTexture(cbC, maxAniso, 4, 4));

  // 12. Lush emerald library carpet
  const [ceC, ce] = makeScaledCanvas(256, 256);
  ce.fillStyle = '#1f5442';
  ce.fillRect(0, 0, 256, 256);
  ce.strokeStyle = 'rgba(226, 186, 102, 0.3)';
  ce.lineWidth = 2.5;
  for (let i = 0; i < 256; i += 64) {
    for (let j = 0; j < 256; j += 64) {
      ce.beginPath();
      ce.arc(i + 32, j + 32, 20, 0, Math.PI * 2);
      ce.stroke();
    }
  }
  const carpetEmerald = reg(finishTexture(ceC, maxAniso, 4, 4));

  // 13. Slate stone (Financial Office)
  const [ssC, ss] = makeScaledCanvas(256, 256);
  ss.fillStyle = '#2d3748';
  ss.fillRect(0, 0, 256, 256);
  ss.strokeStyle = '#1a202c';
  ss.lineWidth = 3;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const off = r % 2 === 0 ? 0 : 32;
      ss.fillStyle = `rgb(${46 + Math.floor(rand4() * 14)}, ${56 + Math.floor(rand4() * 14)}, ${72 + Math.floor(rand4() * 16)})`;
      ss.fillRect((c * 64 + off) % 256, r * 64, 62, 62);
      ss.strokeRect((c * 64 + off) % 256, r * 64, 62, 62);
    }
  }
  const slateStone = reg(finishTexture(ssC, maxAniso, 4, 4));

  // 14. Stylized manicured emerald garden lawn
  const [gC, g] = makeScaledCanvas(256, 256);
  g.fillStyle = '#2d5935';
  g.fillRect(0, 0, 256, 256);
  const rand5 = seededRandom(55);
  for (let i = 0; i < 650; i++) {
    g.fillStyle = rand5() > 0.5 ? 'rgba(88,150,78,0.45)' : 'rgba(28,62,36,0.4)';
    g.fillRect(rand5() * 256, rand5() * 256, 4, 7);
  }
  const grassLawn = reg(finishTexture(gC, maxAniso, 12, 12));

  // 15. Bright limestone deck walkway
  const [spC, sp] = makeScaledCanvas(256, 256);
  sp.fillStyle = '#8b8579';
  sp.fillRect(0, 0, 256, 256);
  sp.strokeStyle = '#5a554c';
  sp.lineWidth = 3;
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      sp.fillStyle = `rgb(${132 + Math.floor(rand5() * 22)}, ${126 + Math.floor(rand5() * 20)}, ${114 + Math.floor(rand5() * 18)})`;
      sp.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  const stonePath = reg(finishTexture(spC, maxAniso, 5, 5));

  // 16. Colorful cartoon-realistic bookshelf spines
  const [bkC, bk] = makeScaledCanvas(512, 512);
  bk.fillStyle = '#281811';
  bk.fillRect(0, 0, 512, 512);
  const palette = ['#9c2d3e', '#26785c', '#2e5d9e', '#b57b32', '#6b3a70', '#3d4c5c', '#99642f'];
  const rand6 = seededRandom(66);
  for (let shelf = 0; shelf < 5; shelf++) {
    const sy = shelf * 102 + 12;
    bk.fillStyle = '#4a2e1d';
    bk.fillRect(0, sy + 78, 512, 14);
    let x = 8;
    while (x < 498) {
      const bw = 12 + Math.floor(rand6() * 16);
      const bh = 58 + Math.floor(rand6() * 18);
      bk.fillStyle = palette[Math.floor(rand6() * palette.length)];
      bk.fillRect(x, sy + 78 - bh, bw, bh);
      if (rand6() > 0.3) {
        bk.fillStyle = 'rgba(240,200,110,0.78)';
        bk.fillRect(x + 2, sy + 78 - bh + 12, bw - 4, 3);
        bk.fillRect(x + 2, sy + 78 - 14, bw - 4, 2);
      }
      x += bw + 2;
    }
  }
  const bookshelf = reg(finishTexture(bkC, maxAniso, 1, 1));

  // 17. Paintings
  const [paC, pa] = makeScaledCanvas(256, 320);
  const gradP = pa.createLinearGradient(0, 0, 256, 320);
  gradP.addColorStop(0, '#1e2c4a');
  gradP.addColorStop(0.5, '#6b2c3b');
  gradP.addColorStop(1, '#e8b95c');
  pa.fillStyle = gradP;
  pa.fillRect(0, 0, 256, 320);
  pa.strokeStyle = 'rgba(255,244,218,0.75)';
  pa.lineWidth = 4;
  pa.beginPath();
  pa.arc(128, 150, 74, 0, Math.PI * 2);
  pa.stroke();
  pa.fillStyle = 'rgba(240,192,98,0.72)';
  pa.beginPath();
  pa.arc(128, 150, 32, 0, Math.PI * 2);
  pa.fill();
  const paintingA = reg(finishTexture(paC, maxAniso, 1, 1));

  const [pbC, pb] = makeScaledCanvas(256, 320);
  const gradP2 = pb.createLinearGradient(0, 0, 256, 320);
  gradP2.addColorStop(0, '#16453a');
  gradP2.addColorStop(0.6, '#233248');
  gradP2.addColorStop(1, '#d4a652');
  pb.fillStyle = gradP2;
  pb.fillRect(0, 0, 256, 320);
  pb.fillStyle = 'rgba(240,196,104,0.6)';
  pb.fillRect(36, 180, 184, 4);
  pb.fillStyle = 'rgba(243,239,230,0.34)';
  for (let i = 0; i < 6; i++) {
    pb.fillRect(42 + i * 30, 90 + (i % 3) * 28, 22, 90 - (i % 3) * 28);
  }
  const paintingB = reg(finishTexture(pbC, maxAniso, 1, 1));

  // 18. Council Room Wall Display (with clean blueprint schematic!)
  const [csC, cs] = makeScaledCanvas(1024, 512);
  cs.fillStyle = '#0d1521';
  cs.fillRect(0, 0, 1024, 512);
  cs.strokeStyle = 'rgba(240,190,98,0.35)';
  cs.lineWidth = 3;
  cs.strokeRect(24, 24, 976, 464);
  cs.strokeStyle = 'rgba(98,178,240,0.16)';
  for (let x = 80; x < 960; x += 64) {
    cs.beginPath();
    cs.moveTo(x, 40);
    cs.lineTo(x, 472);
    cs.stroke();
  }
  for (let y = 64; y < 470; y += 64) {
    cs.beginPath();
    cs.moveTo(40, y);
    cs.lineTo(984, y);
    cs.stroke();
  }
  cs.strokeStyle = '#f0be62';
  cs.lineWidth = 5;
  cs.beginPath();
  cs.arc(512, 228, 118, 0, Math.PI * 2);
  cs.stroke();
  cs.strokeStyle = '#3ef0c7';
  cs.lineWidth = 2.5;
  cs.beginPath();
  cs.arc(512, 228, 86, 0, Math.PI * 2);
  cs.stroke();
  cs.beginPath();
  cs.moveTo(512, 88);
  cs.lineTo(512, 368);
  cs.moveTo(372, 228);
  cs.lineTo(652, 228);
  cs.stroke();
  cs.fillStyle = '#f6d07a';
  cs.font = '600 44px Cinzel, Georgia, serif';
  cs.textAlign = 'center';
  cs.fillText('THE CIRCLE', 512, 416);
  cs.fillStyle = 'rgba(182,222,250,0.8)';
  cs.font = '500 20px sans-serif';
  cs.fillText('BLACKWOOD COUNCIL DECK', 512, 452);
  const councilScreen = reg(finishTexture(csC, maxAniso, 1, 1));

  // 19. Financial monitor texture
  const [fsC, fs] = makeScaledCanvas(512, 256);
  fs.fillStyle = '#0c1824';
  fs.fillRect(0, 0, 512, 256);
  fs.strokeStyle = 'rgba(72, 184, 245, 0.25)';
  for (let i = 0; i < 6; i++) {
    fs.beginPath();
    fs.moveTo(20, 40 + i * 36);
    fs.lineTo(492, 40 + i * 36);
    fs.stroke();
  }
  fs.strokeStyle = '#52f0c0';
  fs.lineWidth = 4;
  fs.beginPath();
  for (let x = 24; x < 488; x += 24) {
    const y = 185 - Math.sin(x * 0.025) * 48 - x * 0.14;
    if (x === 24) fs.moveTo(x, y);
    else fs.lineTo(x, y);
  }
  fs.stroke();
  fs.fillStyle = '#f0be62';
  fs.font = '700 22px monospace';
  fs.fillText('RESERVE LEDGER  +4.82%', 24, 34);
  const financeScreen = reg(finishTexture(fsC, maxAniso, 1, 1));

  // 20. Operations Room security radar wall
  const [osC, os] = makeScaledCanvas(1024, 512);
  os.fillStyle = '#0b1420';
  os.fillRect(0, 0, 1024, 512);
  const rooms = ['GRAND HALL', 'COUNCIL', 'LIBRARY', 'LOUNGE', 'FINANCIAL', 'ARCHIVE'];
  const colors = ['#f0be62', '#f2a65a', '#45c491', '#e67c6e', '#60b6f5', '#3ef0c7'];
  for (let i = 0; i < 6; i++) {
    const cx = (i % 3) * 332 + 20;
    const cy = Math.floor(i / 3) * 240 + 20;
    os.fillStyle = '#132436';
    os.fillRect(cx, cy, 316, 220);
    os.strokeStyle = colors[i];
    os.lineWidth = 3;
    os.strokeRect(cx, cy, 316, 220);
    os.strokeStyle = 'rgba(130,205,245,0.45)';
    os.strokeRect(cx + 42, cy + 54, 232, 130);
    os.beginPath();
    os.arc(cx + 158, cy + 119, 34, 0, Math.PI * 2);
    os.stroke();
    os.fillStyle = colors[i];
    os.font = '700 18px monospace';
    os.fillText(`0${i + 1} · ${rooms[i]}`, cx + 16, cy + 32);
  }
  const opsScreen = reg(finishTexture(osC, maxAniso, 1, 1));

  // 21. Soft radial contact shadow
  const [shC, sh] = makeScaledCanvas(128, 128);
  const sg = sh.createRadialGradient(64, 64, 8, 64, 64, 60);
  sg.addColorStop(0, 'rgba(0,0,0,0.6)');
  sg.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  sh.fillStyle = sg;
  sh.fillRect(0, 0, 128, 128);
  const contactShadow = reg(finishTexture(shC, maxAniso, 1, 1, false));
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 21b. Baked radial warm/cool light pool decal (replaces expensive real-time PointLights)
  const [lpC, lp] = makeScaledCanvas(256, 256);
  const lpg = lp.createRadialGradient(128, 128, 8, 128, 128, 124);
  lpg.addColorStop(0, 'rgba(255,255,255,0.88)');
  lpg.addColorStop(0.35, 'rgba(255,255,255,0.44)');
  lpg.addColorStop(0.7, 'rgba(255,255,255,0.12)');
  lpg.addColorStop(1, 'rgba(255,255,255,0)');
  lp.fillStyle = lpg;
  lp.fillRect(0, 0, 256, 256);
  const lightPool = reg(finishTexture(lpC, maxAniso, 1, 1));
  lightPool.wrapS = THREE.ClampToEdgeWrapping;
  lightPool.wrapT = THREE.ClampToEdgeWrapping;

  // 22. Grand Hall Inlaid Antique Gold 8-Point Compass Rose (transparent, sits directly on obsidian marble)
  const [emC, em] = makeScaledCanvas(512, 512);
  em.clearRect(0, 0, 512, 512);
  // Subtle concentric engraved gold rings
  em.strokeStyle = 'rgba(218, 178, 96, 0.88)';
  em.lineWidth = 7;
  em.beginPath();
  em.arc(256, 256, 224, 0, Math.PI * 2);
  em.stroke();
  em.strokeStyle = 'rgba(218, 178, 96, 0.52)';
  em.lineWidth = 3;
  em.beginPath();
  em.arc(256, 256, 198, 0, Math.PI * 2);
  em.stroke();
  em.beginPath();
  em.arc(256, 256, 146, 0, Math.PI * 2);
  em.stroke();
  // Degree tick marks around outer ring
  em.strokeStyle = 'rgba(226, 190, 112, 0.65)';
  em.lineWidth = 2.5;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const r0 = i % 4 === 0 ? 198 : 208;
    em.beginPath();
    em.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0);
    em.lineTo(256 + Math.cos(a) * 222, 256 + Math.sin(a) * 222);
    em.stroke();
  }
  // Razor-sharp 8-point faceted gold compass star
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 === 0 ? 204 : 148;
    const halfW = i % 2 === 0 ? 0.16 : 0.14;
    em.fillStyle = '#e0b760';
    em.beginPath();
    em.moveTo(256, 256);
    em.lineTo(256 + Math.cos(a) * len, 256 + Math.sin(a) * len);
    em.lineTo(256 + Math.cos(a + halfW) * 44, 256 + Math.sin(a + halfW) * 44);
    em.closePath();
    em.fill();
    em.fillStyle = '#7e5f27';
    em.beginPath();
    em.moveTo(256, 256);
    em.lineTo(256 + Math.cos(a) * len, 256 + Math.sin(a) * len);
    em.lineTo(256 + Math.cos(a - halfW) * 44, 256 + Math.sin(a - halfW) * 44);
    em.closePath();
    em.fill();
  }
  em.fillStyle = '#1b1d22';
  em.beginPath();
  em.arc(256, 256, 24, 0, Math.PI * 2);
  em.fill();
  em.strokeStyle = '#e8c474';
  em.lineWidth = 4;
  em.stroke();
  const circleEmblem = reg(finishTexture(emC, maxAniso, 1, 1));
  circleEmblem.wrapS = THREE.ClampToEdgeWrapping;
  circleEmblem.wrapT = THREE.ClampToEdgeWrapping;

  // 22b. Ornate Burgundy Persian Rug with Gold Border & Medallion
  const [prC, pr] = makeScaledCanvas(512, 384);
  pr.fillStyle = '#6f1f2d';
  pr.fillRect(0, 0, 512, 384);
  pr.strokeStyle = '#d6a856';
  pr.lineWidth = 10;
  pr.strokeRect(18, 18, 476, 348);
  pr.strokeStyle = '#2b1920';
  pr.lineWidth = 18;
  pr.strokeRect(34, 34, 444, 316);
  pr.strokeStyle = '#c89b4f';
  pr.lineWidth = 4;
  pr.strokeRect(48, 48, 416, 288);
  // Subtle corner diamond motifs
  pr.fillStyle = 'rgba(220, 178, 96, 0.34)';
  for (const [rx, ry] of [[80, 80], [432, 80], [80, 304], [432, 304]]) {
    pr.beginPath();
    pr.moveTo(rx, ry - 18);
    pr.lineTo(rx + 18, ry);
    pr.lineTo(rx, ry + 18);
    pr.lineTo(rx - 18, ry);
    pr.closePath();
    pr.fill();
  }
  // Center medallion
  pr.fillStyle = '#4e1622';
  pr.beginPath();
  pr.ellipse(256, 192, 92, 64, 0, 0, Math.PI * 2);
  pr.fill();
  pr.strokeStyle = '#e0b868';
  pr.lineWidth = 4;
  pr.stroke();
  pr.fillStyle = 'rgba(232, 190, 108, 0.45)';
  pr.beginPath();
  pr.ellipse(256, 192, 42, 28, 0, 0, Math.PI * 2);
  pr.fill();
  const persianRug = reg(finishTexture(prC, maxAniso, 1, 1));
  persianRug.wrapS = THREE.ClampToEdgeWrapping;
  persianRug.wrapT = THREE.ClampToEdgeWrapping;

  // 22b2. Opulent Crimson Velvet Ballroom Rug with Double Gold Filigree Border
  const [cvC, cv] = makeScaledCanvas(512, 384);
  const cvGrad = cv.createRadialGradient(256, 192, 40, 256, 192, 290);
  cvGrad.addColorStop(0, '#7c1723');
  cvGrad.addColorStop(0.75, '#5b1019');
  cvGrad.addColorStop(1, '#3d0910');
  cv.fillStyle = cvGrad;
  cv.fillRect(0, 0, 512, 384);
  cv.strokeStyle = '#d9ad58';
  cv.lineWidth = 9;
  cv.strokeRect(16, 16, 480, 352);
  cv.strokeStyle = '#8d6a2d';
  cv.lineWidth = 4;
  cv.strokeRect(30, 30, 452, 324);
  cv.strokeStyle = 'rgba(232, 192, 112, 0.72)';
  cv.lineWidth = 2.5;
  cv.strokeRect(42, 42, 428, 300);
  // Subtle woven diamond motifs & corner rosettes
  cv.fillStyle = 'rgba(220, 180, 96, 0.35)';
  for (const [rx, ry] of [[68, 68], [444, 68], [68, 316], [444, 316]]) {
    cv.beginPath();
    cv.arc(rx, ry, 14, 0, Math.PI * 2);
    cv.fill();
  }
  const crimsonVelvetRug = reg(finishTexture(cvC, maxAniso, 1, 1));
  crimsonVelvetRug.wrapS = THREE.ClampToEdgeWrapping;
  crimsonVelvetRug.wrapT = THREE.ClampToEdgeWrapping;

  // 22b3. Warm Vintage Antique Persian Rug (Gold/Taupe/Espresso for Study & Parlours)
  const [apC, ap] = makeScaledCanvas(512, 384);
  ap.fillStyle = '#5c4b3c';
  ap.fillRect(0, 0, 512, 384);
  const randAp = seededRandom(515);
  for (let i = 0; i < 600; i++) {
    ap.fillStyle = randAp() > 0.5 ? 'rgba(218, 188, 134, 0.14)' : 'rgba(54, 36, 26, 0.22)';
    ap.fillRect(randAp() * 512, randAp() * 384, 8, 8);
  }
  ap.strokeStyle = '#c89e5a';
  ap.lineWidth = 10;
  ap.strokeRect(18, 18, 476, 348);
  ap.strokeStyle = '#2d2118';
  ap.lineWidth = 14;
  ap.strokeRect(36, 36, 440, 312);
  ap.strokeStyle = 'rgba(226, 198, 146, 0.65)';
  ap.lineWidth = 3;
  ap.strokeRect(52, 52, 408, 280);
  ap.fillStyle = 'rgba(42, 31, 24, 0.42)';
  ap.beginPath();
  ap.ellipse(256, 192, 92, 62, 0, 0, Math.PI * 2);
  ap.fill();
  ap.strokeStyle = 'rgba(226, 192, 126, 0.72)';
  ap.lineWidth = 4;
  ap.stroke();
  const antiquePersianRug = reg(finishTexture(apC, maxAniso, 1, 1));
  antiquePersianRug.wrapS = THREE.ClampToEdgeWrapping;
  antiquePersianRug.wrapT = THREE.ClampToEdgeWrapping;

  // 22b4. Deep Slate-Charcoal Salon Rug with Gold Grid Border (Dining/East Parlour)
  const [srC, sr] = makeScaledCanvas(512, 384);
  sr.fillStyle = '#2b303a';
  sr.fillRect(0, 0, 512, 384);
  sr.strokeStyle = 'rgba(204, 168, 96, 0.68)';
  sr.lineWidth = 6;
  sr.strokeRect(18, 18, 476, 348);
  sr.strokeStyle = 'rgba(204, 168, 96, 0.28)';
  sr.lineWidth = 2;
  for (let gx = 64; gx < 480; gx += 64) {
    sr.beginPath();
    sr.moveTo(gx, 36);
    sr.lineTo(gx, 348);
    sr.stroke();
  }
  for (let gy = 64; gy < 350; gy += 64) {
    sr.beginPath();
    sr.moveTo(36, gy);
    sr.lineTo(476, gy);
    sr.stroke();
  }
  const slateSalonRug = reg(finishTexture(srC, maxAniso, 1, 1));
  slateSalonRug.wrapS = THREE.ClampToEdgeWrapping;
  slateSalonRug.wrapT = THREE.ClampToEdgeWrapping;

  // 22c. Ornate Emerald & Gold Library Rug
  const [erC, er] = makeScaledCanvas(512, 384);
  er.fillStyle = '#1d493b';
  er.fillRect(0, 0, 512, 384);
  er.strokeStyle = '#d4a652';
  er.lineWidth = 8;
  er.strokeRect(18, 18, 476, 348);
  er.strokeStyle = '#122f26';
  er.lineWidth = 14;
  er.strokeRect(32, 32, 448, 320);
  er.strokeStyle = 'rgba(220, 184, 104, 0.55)';
  er.lineWidth = 3;
  er.strokeRect(46, 46, 420, 292);
  er.beginPath();
  er.ellipse(256, 192, 86, 58, 0, 0, Math.PI * 2);
  er.stroke();
  const emeraldRug = reg(finishTexture(erC, maxAniso, 1, 1));
  emeraldRug.wrapS = THREE.ClampToEdgeWrapping;
  emeraldRug.wrapT = THREE.ClampToEdgeWrapping;

  // 22d. Bookmatched White & Gold-Veined Marble Kitchen Flooring (from /assets/aistudio/image_8a063ae3.png)
  const [ktC, kt] = makeScaledCanvas(512, 512);
  kt.fillStyle = '#cfccc4';
  kt.fillRect(0, 0, 512, 512);
  const kitchenTile = reg(finishTexture(ktC, maxAniso, 2.5, 2.5));
  const tileImg = new Image();
  tileImg.decoding = 'async';
  tileImg.onload = () => {
    if (disposed) return;
    // Crop out bottom watermark bar cleanly (top 86% contains pure marble)
    const srcW = tileImg.naturalWidth || tileImg.width;
    const srcH = Math.max(1, Math.floor((tileImg.naturalHeight || tileImg.height) * 0.86));
    kt.clearRect(0, 0, 512, 512);
    // Bookmatch top + vertically mirrored bottom half for seamless luxury marble slabs
    kt.drawImage(tileImg, 0, 0, srcW, srcH, 0, 0, 512, 256);
    kt.save();
    kt.translate(0, 512);
    kt.scale(1, -1);
    kt.drawImage(tileImg, 0, 0, srcW, srcH, 0, 0, 512, 256);
    kt.restore();
    // Subtle satin grout hairline between slab halves
    kt.strokeStyle = 'rgba(130, 124, 114, 0.22)';
    kt.lineWidth = 2;
    kt.beginPath();
    kt.moveTo(0, 256);
    kt.lineTo(512, 256);
    kt.stroke();
    kitchenTile.needsUpdate = true;
  };
  tileImg.src = '/assets/aistudio/image_8a063ae3.png';

  // 22e. Veined Carrara Marble Countertop Texture
  const [kmC, km] = makeScaledCanvas(512, 512);
  km.fillStyle = '#f1ede4';
  km.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18; i++) {
    const startY = (i * 29) % 512;
    km.strokeStyle = i % 4 === 0 ? 'rgba(196, 162, 92, 0.34)' : 'rgba(110, 118, 130, 0.22)';
    km.lineWidth = i % 3 === 0 ? 2.4 : 1.1;
    km.beginPath();
    km.moveTo(0, startY);
    km.bezierCurveTo(160, startY + ((i % 5) - 2) * 38, 340, startY + ((i % 3) - 1) * 44, 512, (startY + 64) % 512);
    km.stroke();
  }
  const kitchenMarble = reg(finishTexture(kmC, maxAniso, 2, 1));

  // 22f. Glazed Ceramic Subway Wall Tile Backsplash
  const [kbC, kb] = makeScaledCanvas(512, 256);
  kb.fillStyle = '#474c54';
  kb.fillRect(0, 0, 512, 256);
  const brickW = 128;
  const brickH = 64;
  for (let row = 0; row < 4; row++) {
    const offset = row % 2 === 1 ? brickW * 0.5 : 0;
    for (let col = -1; col < 5; col++) {
      const bx = col * brickW + offset;
      const by = row * brickH;
      const g = kb.createLinearGradient(bx, by, bx, by + brickH);
      g.addColorStop(0, '#f5f2eb');
      g.addColorStop(0.55, '#e8e3d9');
      g.addColorStop(1, '#d8d2c6');
      kb.fillStyle = g;
      kb.fillRect(bx + 2, by + 2, brickW - 4, brickH - 4);
      kb.strokeStyle = 'rgba(255,255,255,0.55)';
      kb.lineWidth = 1;
      kb.strokeRect(bx + 3, by + 3, brickW - 6, brickH - 6);
    }
  }
  const kitchenBacksplash = reg(finishTexture(kbC, maxAniso, 3, 1.5));

  // Helper: crisp glowing overhead sector signplates for effortless navigation
  const createSignTexture = (code: string, title: string, accentHex: string): THREE.CanvasTexture => {
    const [sc, sctx] = makeScaledCanvas(512, 128);
    sctx.fillStyle = '#111824';
    sctx.beginPath();
    sctx.roundRect(6, 6, 500, 116, 16);
    sctx.fill();
    sctx.strokeStyle = accentHex;
    sctx.lineWidth = 6;
    sctx.stroke();

    // Sector code badge block
    sctx.fillStyle = accentHex;
    sctx.beginPath();
    sctx.roundRect(22, 26, 108, 76, 10);
    sctx.fill();
    sctx.fillStyle = '#0e141f';
    sctx.font = '800 32px sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText(code, 76, 65);

    // Room name
    sctx.fillStyle = '#f5f1e6';
    sctx.font = '700 36px sans-serif';
    sctx.textAlign = 'left';
    sctx.fillText(title.toUpperCase().slice(0, 17), 152, 66);

    const tex = new THREE.CanvasTexture(sc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAniso);
    tex.needsUpdate = true;
    list.push(tex);
    return tex;
  };

  // Floating gold-bordered dark room nameplate for top-down visibility
  const createRoomLabelTexture = (title: string, accentHex = '#e0be76'): THREE.CanvasTexture => {
    const [lc, lctx] = makeScaledCanvas(512, 112);
    lctx.clearRect(0, 0, 512, 112);
    lctx.fillStyle = 'rgba(13, 17, 26, 0.88)';
    lctx.beginPath();
    lctx.roundRect(42, 12, 428, 88, 18);
    lctx.fill();
    lctx.strokeStyle = accentHex;
    lctx.lineWidth = 4;
    lctx.stroke();
    lctx.fillStyle = '#f8f2e4';
    lctx.font = '700 40px "Plus Jakarta Sans", system-ui, sans-serif';
    lctx.textAlign = 'center';
    lctx.textBaseline = 'middle';
    lctx.fillText(title.slice(0, 18), 256, 57);
    const tex = new THREE.CanvasTexture(lc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAniso);
    tex.needsUpdate = true;
    list.push(tex);
    return tex;
  };

  return {
    marbleLight,
    marbleDark,
    marbleChecker,
    noirMarble,
    noirGoldBorder,
    walnutWood,
    wallPlaster,
    wallWainscot,
    bulkheadWall,
    deckSteel,
    terrazzo,
    vaultTile,
    carpetBurgundy,
    carpetEmerald,
    slateStone,
    grassLawn,
    stonePath,
    bookshelf,
    paintingA,
    paintingB,
    councilScreen,
    financeScreen,
    opsScreen,
    contactShadow,
    lightPool,
    circleEmblem,
    persianRug,
    crimsonVelvetRug,
    antiquePersianRug,
    slateSalonRug,
    emeraldRug,
    kitchenTile,
    kitchenMarble,
    kitchenBacksplash,
    createSignTexture,
    createRoomLabelTexture,
    dispose: () => {
      disposed = true;
      for (const t of list) t.dispose();
    },
  };
}
