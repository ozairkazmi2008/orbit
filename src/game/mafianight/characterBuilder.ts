import * as THREE from 'three';
import type { CharacterProfile } from '../../../shared/mafiaNight/characters';
import type { AnimationState, Faction } from '../../../shared/mafiaNight/types';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  nameSprite: THREE.Sprite;
  intelRing: THREE.Mesh;
  dispose: () => void;
}

function makeNameSprite(label: string, subtitle?: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 112);

  // Clean dark obsidian plate with subtle gold hairline
  ctx.fillStyle = 'rgba(11, 14, 21, 0.86)';
  ctx.beginPath();
  ctx.roundRect(40, 10, 432, subtitle ? 92 : 74, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(224, 190, 118, 0.72)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8f3e8';
  ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label.slice(0, 20), 256, subtitle ? 50 : 59);

  if (subtitle) {
    ctx.fillStyle = '#f0be62';
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(subtitle.slice(0, 24), 256, 86);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.85, 0.62, 1);
  sprite.renderOrder = 25;
  return sprite;
}

/**
 * Builds a distinctive, composite multi-part 3D human character rig matching Part 5.
 * Grounded at Y=0 with bottom-center pivot so shoes always touch the floor cleanly.
 */
export function buildCharacterRig(
  profile: CharacterProfile,
  displayName: string,
  shadowTex: THREE.Texture,
  isSelf = false
): CharacterRig {
  const a = profile.appearance;
  const disposables: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: a.skinColor, roughness: 0.62, metalness: 0.02 }));
  const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: a.hairColor, roughness: 0.72, metalness: 0.05 }));
  const suitMat = trackMat(new THREE.MeshStandardMaterial({ color: a.suitColor, roughness: 0.58, metalness: 0.08 }));
  const trouserMat = trackMat(new THREE.MeshStandardMaterial({ color: a.trouserOrSkirtColor, roughness: 0.64, metalness: 0.05 }));
  const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: a.shirtColor, roughness: 0.52, metalness: 0.02 }));
  const shoeMat = trackMat(new THREE.MeshPhysicalMaterial({ color: a.shoeColor, roughness: 0.22, metalness: 0.1, clearcoat: 0.7 }));
  const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: a.accentColor, roughness: 0.26, metalness: 0.85 }));
  const eyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x161414, roughness: 0.15, metalness: 0.2 }));

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.scale.set(a.shoulderScale, a.heightScale, a.bodyBuild === 'broad' ? 1.06 : a.bodyBuild === 'slender' ? 0.92 : 1.0);
  root.add(bodyGroup);

  // Soft contact shadow directly on the ground plane
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.55, depthWrite: false })
  );
  const shadowPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.95, 0.95)), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  root.add(shadowPlane);

  // Subtle floor ring (only visible for self highlight or authorized faction intel)
  const intelRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: isSelf ? 0xc9a255 : 0x2e7d63,
      transparent: true,
      opacity: isSelf ? 0.55 : 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const intelRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.46, 0.54, 32)), intelRingMat);
  intelRing.rotation.x = -Math.PI / 2;
  intelRing.position.y = 0.025;
  root.add(intelRing);

  // Legs (hip pivot at Y = 0.86)
  const createLeg = (side: -1 | 1): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, 0.86, 0);

    const legH = 0.76;
    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.088, 0.068, legH, 12)),
      a.isDressOrSkirt ? skinMat : trouserMat
    );
    thigh.position.y = -legH / 2 - 0.02;
    thigh.castShadow = true;
    hip.add(thigh);

    if (!a.isDressOrSkirt) {
      const cuff = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.05, 10)), trouserMat);
      cuff.position.y = -0.77;
      hip.add(cuff);
    }

    // Formal leather shoe
    const shoeBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.075, 0.23)), shoeMat);
    shoeBase.position.set(0, -0.822, 0.055);
    shoeBase.castShadow = true;
    hip.add(shoeBase);

    const shoeToe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 10, 8)), shoeMat);
    shoeToe.scale.set(1.0, 0.65, 1.35);
    shoeToe.position.set(0, -0.822, 0.16);
    hip.add(shoeToe);

    return hip;
  };

  const leftLeg = createLeg(-1);
  const rightLeg = createLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Formal skirt/coat flare for Isabella / Helena
  if (a.isDressOrSkirt) {
    const skirt = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.16, 0.25, 0.56, 16)),
      trouserMat
    );
    skirt.position.y = 0.64;
    skirt.castShadow = true;
    bodyGroup.add(skirt);
    const hemTrim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.245, 0.009, 6, 24)), accentMat);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.position.y = 0.37;
    bodyGroup.add(hemTrim);
  }

  // Pelvis / Waist belt
  const pelvis = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.155, 0.165, 0.2, 12)), suitMat);
  pelvis.position.y = 0.92;
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  const beltBuckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.036, 0.03)), accentMat);
  beltBuckle.position.set(0, 0.92, 0.162);
  bodyGroup.add(beltBuckle);

  // Torso jacket (structured silhouette)
  const torso = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.165, 0.48, 12)), suitMat);
  torso.scale.set(1.08, 1, 0.72);
  torso.position.y = 1.24;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Shirt front V-panel
  const shirtV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.32, 0.05)), shirtMat);
  shirtV.position.set(0, 1.31, 0.135);
  bodyGroup.add(shirtV);

  // Tailored lapels
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.32, 0.03)), suitMat);
    lapel.position.set(side * 0.078, 1.30, 0.145);
    lapel.rotation.z = side * 0.22;
    bodyGroup.add(lapel);
  }

  // Tie or silk scarf
  if (a.tieOrScarfColor) {
    const tieMat = trackMat(new THREE.MeshStandardMaterial({ color: a.tieOrScarfColor, roughness: 0.4, metalness: 0.15 }));
    const tie = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.28, 0.02)), tieMat);
    tie.position.set(0, 1.27, 0.162);
    bodyGroup.add(tie);
  }

  // Gold pocket square / lapel pin
  const pocketPin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.022, 0.02)), accentMat);
  pocketPin.position.set(0.11, 1.33, 0.155);
  bodyGroup.add(pocketPin);

  // Arms (shoulder pivot at Y=1.42)
  const createArm = (side: -1 | 1): THREE.Group => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.265, 1.42, 0);

    const cap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.078, 10, 8)), suitMat);
    shoulder.add(cap);

    const sleeve = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.054, 0.56, 10)), suitMat);
    sleeve.position.y = -0.29;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const cuff = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.05, 0.04, 10)), shirtMat);
    cuff.position.y = -0.58;
    shoulder.add(cuff);

    const hand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.046, 10, 8)), skinMat);
    hand.scale.set(0.85, 1.15, 0.65);
    hand.position.y = -0.63;
    shoulder.add(hand);

    if (side === -1 && a.watchColor) {
      const watchMat = trackMat(new THREE.MeshStandardMaterial({ color: a.watchColor, metalness: 0.9, roughness: 0.2 }));
      const watch = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.053, 0.012, 6, 14)), watchMat);
      watch.rotation.x = Math.PI / 2;
      watch.position.y = -0.55;
      shoulder.add(watch);
    }

    return shoulder;
  };

  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Neck & Head Group
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.058, 0.068, 0.14, 10)), skinMat);
  neck.position.y = 1.52;
  bodyGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);
  bodyGroup.add(headGroup);

  const headMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.132, 18, 16)), skinMat);
  headMesh.scale.set(0.92, 1.08, 0.98);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Subtle nose bridge
  const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.022, 0.062, 6)), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.01, 0.13);
  headGroup.add(nose);

  // Eyes & eyebrows
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.015, 8, 8)), eyeMat);
    eye.position.set(side * 0.044, 0.02, 0.118);
    headGroup.add(eye);
    const brow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.01, 0.015)), hairMat);
    brow.position.set(side * 0.044, 0.048, 0.119);
    headGroup.add(brow);
  }

  // Thin-framed glasses (Adrian Cole)
  if (a.glasses) {
    const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb8b2a6, metalness: 0.9, roughness: 0.2 }));
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.032, 0.005, 6, 16)), frameMat);
      lens.position.set(side * 0.046, 0.02, 0.128);
      headGroup.add(lens);
    }
    const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.006, 0.006)), frameMat);
    bridge.position.set(0, 0.024, 0.13);
    headGroup.add(bridge);
  }

  // Distinctive sculpted hairstyles per character
  const crown = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.138, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)), hairMat);
  crown.scale.set(0.95, 1.04, 1.02);
  crown.position.set(0, 0.025, -0.01);
  headGroup.add(crown);

  switch (a.hairStyle) {
    case 'shoulder_wave': {
      for (const side of [-1, 1]) {
        const wave = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 0.28, 10)), hairMat);
        wave.position.set(side * 0.105, -0.08, -0.02);
        headGroup.add(wave);
      }
      const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.28, 0.09)), hairMat);
      back.position.set(0, -0.08, -0.09);
      headGroup.add(back);
      break;
    }
    case 'updo_chignon': {
      const bun = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 12, 10)), hairMat);
      bun.position.set(0, 0.03, -0.145);
      headGroup.add(bun);
      const pin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 6)), accentMat);
      pin.rotation.z = 0.65;
      pin.position.set(0, 0.035, -0.155);
      headGroup.add(pin);
      break;
    }
    case 'natural_curls': {
      const offsets: Array<[number, number, number, number]> = [
        [-0.09, 0.09, -0.04, 0.068],
        [0.09, 0.09, -0.04, 0.068],
        [0, 0.125, -0.06, 0.074],
        [-0.12, -0.01, -0.04, 0.064],
        [0.12, -0.01, -0.04, 0.064],
        [0, 0.04, -0.12, 0.078],
      ];
      for (const [ox, oy, oz, r] of offsets) {
        const curl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(r, 10, 8)), hairMat);
        curl.position.set(ox, oy, oz);
        headGroup.add(curl);
      }
      break;
    }
    case 'sleek_bob': {
      const bobBack = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.135, 0.145, 0.22, 14, 1, false, Math.PI * 0.25, Math.PI * 1.5)), hairMat);
      bobBack.position.set(0, -0.035, -0.01);
      headGroup.add(bobBack);
      break;
    }
    case 'longer_swept': {
      const swept = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.18, 0.08)), hairMat);
      swept.position.set(0, -0.04, -0.1);
      headGroup.add(swept);
      break;
    }
    case 'relaxed_quiff':
    case 'side_part': {
      const crest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.065, 0.12)), hairMat);
      crest.position.set(a.hairStyle === 'side_part' ? 0.02 : 0, 0.125, 0.055);
      crest.rotation.x = -0.25;
      headGroup.add(crest);
      break;
    }
    default: {
      // short_slick, neat_crop, textured_short
      const top = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.045, 0.16)), hairMat);
      top.position.set(0, 0.12, 0.01);
      headGroup.add(top);
    }
  }

  // Name sprite positioned clearly above head
  const nameSprite = makeNameSprite(displayName, isSelf ? 'You' : undefined);
  nameSprite.position.set(0, 2.42 * a.heightScale, 0);
  root.add(nameSprite);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    nameSprite,
    intelRing,
    dispose: () => {
      for (const d of disposables) d.dispose();
      (nameSprite.material as THREE.SpriteMaterial).map?.dispose();
      nameSprite.material.dispose();
    },
  };
}

export function setRigIntelHighlight(rig: CharacterRig, faction: Faction | null, isSelf: boolean): void {
  const mat = rig.intelRing.material as THREE.MeshBasicMaterial;
  if (isSelf) {
    mat.color.setHex(0xc9a255);
    mat.opacity = 0.52;
  } else if (faction === 'resistance') {
    mat.color.setHex(0xa8394c);
    mat.opacity = 0.72;
  } else if (faction === 'independent') {
    mat.color.setHex(0xc9a255);
    mat.opacity = 0.45;
  } else if (faction === 'circle') {
    mat.color.setHex(0x2e7d63);
    mat.opacity = 0.55;
  } else {
    mat.opacity = 0;
  }
}

export function animateCharacterRig(
  rig: CharacterRig,
  anim: AnimationState,
  time: number,
  seedOffset: number,
  deathProgress = 1,
  reportedBody = false
): void {
  const t = time + seedOffset;
  rig.root.visible = true;

  if (anim === 'eliminated') {
    const clamped = Math.max(0, Math.min(1, deathProgress));
    // Natural gravity-accelerated collapse with gentle settle
    const ease = clamped < 0.7
      ? (clamped / 0.7) * (clamped / 0.7) * 0.92
      : 0.92 + Math.sin(((clamped - 0.7) / 0.3) * Math.PI * 0.5) * 0.08;
    const p = Math.min(1, Math.max(0, ease));

    rig.nameSprite.visible = false;
    rig.bodyGroup.rotation.x = -Math.PI * 0.5 * p;
    rig.bodyGroup.rotation.z = 0.22 * p;
    rig.bodyGroup.position.y = THREE.MathUtils.lerp(0, 0.16, p);
    rig.leftArm.rotation.x = -0.22 * p;
    rig.rightArm.rotation.x = 0.14 * p;
    rig.leftArm.rotation.z = 0.62 * p;
    rig.rightArm.rotation.z = -0.84 * p;
    rig.leftLeg.rotation.x = -0.1 * p;
    rig.rightLeg.rotation.x = 0.07 * p;
    rig.leftLeg.rotation.z = 0.17 * p;
    rig.rightLeg.rotation.z = -0.13 * p;
    rig.headGroup.rotation.x = 0.16 * p;
    rig.headGroup.rotation.y = -0.18 * p;
    rig.headGroup.rotation.z = 0.34 * p;

    const ringMat = rig.intelRing.material as THREE.MeshBasicMaterial;
    if (!reportedBody) {
      ringMat.color.setHex(0xd9485f);
      ringMat.opacity = 0.36 + 0.34 * (0.5 + 0.5 * Math.sin(time * 4.2));
      const pulseScale = 1.5 + 0.2 * Math.sin(time * 4.2);
      rig.intelRing.scale.set(pulseScale, pulseScale, 1);
    } else {
      ringMat.color.setHex(0x6b7280);
      ringMat.opacity = 0.2;
      rig.intelRing.scale.set(1.45, 1.45, 1);
    }
    return;
  }

  rig.nameSprite.visible = true;
  rig.bodyGroup.rotation.x = 0;
  rig.bodyGroup.rotation.z = 0;
  rig.leftLeg.rotation.z = 0;
  rig.rightLeg.rotation.z = 0;
  rig.headGroup.rotation.z = 0;
  rig.intelRing.scale.set(1, 1, 1);

  if (anim === 'sitting') {
    rig.bodyGroup.position.y = -0.34;
    rig.leftLeg.rotation.x = -Math.PI * 0.46;
    rig.rightLeg.rotation.x = -Math.PI * 0.46;
    rig.leftArm.rotation.x = -0.45;
    rig.rightArm.rotation.x = -0.45;
    rig.headGroup.rotation.y = Math.sin(t * 0.9) * 0.14;
    rig.headGroup.rotation.x = Math.sin(t * 1.4) * 0.04;
    return;
  }

  rig.bodyGroup.position.y = 0;

  if (anim === 'walking' || anim === 'running') {
    const freq = anim === 'running' ? 10.5 : 6.6;
    const amp = anim === 'running' ? 0.62 : 0.38;
    const swing = Math.sin(t * freq) * amp;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.72;
    rig.rightArm.rotation.x = swing * 0.72;
    rig.leftArm.rotation.z = 0.06;
    rig.rightArm.rotation.z = -0.06;
    rig.bodyGroup.position.y = Math.abs(Math.cos(t * freq)) * (anim === 'running' ? 0.055 : 0.025);
    rig.headGroup.rotation.x = 0.03;
    rig.headGroup.rotation.y = Math.sin(t * freq * 0.5) * 0.04;
  } else if (anim === 'interacting') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = -0.3;
    rig.rightArm.rotation.x = -0.95 + Math.sin(t * 5.2) * 0.18;
    rig.leftArm.rotation.z = 0.06;
    rig.rightArm.rotation.z = -0.06;
    rig.headGroup.rotation.x = 0.14;
  } else if (anim === 'talking') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = -0.35 + Math.sin(t * 3.8) * 0.2;
    rig.rightArm.rotation.x = -0.45 + Math.cos(t * 4.2) * 0.25;
    rig.leftArm.rotation.z = 0.06;
    rig.rightArm.rotation.z = -0.06;
    rig.headGroup.rotation.y = Math.sin(t * 2.1) * 0.12;
  } else {
    // Natural calm breathing idle
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, 0.18);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, 0.18);
    rig.leftArm.rotation.x = Math.sin(t * 1.4) * 0.035;
    rig.rightArm.rotation.x = -Math.sin(t * 1.4) * 0.035;
    rig.leftArm.rotation.z = 0.06;
    rig.rightArm.rotation.z = -0.06;
    rig.bodyGroup.position.y = Math.sin(t * 1.6) * 0.012;
    rig.headGroup.rotation.y = Math.sin(t * 0.55) * 0.09;
    rig.headGroup.rotation.x = Math.sin(t * 0.9) * 0.02;
  }
}
