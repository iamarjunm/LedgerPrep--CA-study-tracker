'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Angry,
  Camera,
  CameraOff,
  CircleDot,
  Fish,
  Maximize2,
  Meh,
  Minimize2,
  PartyPopper,
  Smile,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { playCatVoice, stopCatVoice, type CatVoiceKind } from '@/lib/catVoice';

export type CatMood = 'happy' | 'celebrating' | 'idle' | 'annoyed' | 'angry';

export interface CatAvatar3DProps {
  mood: CatMood;
  message: string;
  todayDeltaPct: number;
  streakDays: number;
  daysSinceLastStudy: number | null;
  celebrationSeq: number;
  onPet?: () => void;
}

type CameraStatus = 'off' | 'starting' | 'active' | 'denied' | 'no-camera';

interface MoodMeta {
  label: string;
  dotClass: string;
  ringLight: number;
  ringDark: number;
  badgeTextClass: string;
  badgeBgClass: string;
}

const MOOD_META: Record<CatMood, MoodMeta> = {
  happy: {
    label: 'Happy',
    dotClass: 'bg-brand',
    ringLight: 0x2a6f4f,
    ringDark: 0x34d399,
    badgeTextClass: 'text-brand',
    badgeBgClass: 'bg-brand-soft',
  },
  celebrating: {
    label: 'Cheer!',
    dotClass: 'bg-brand',
    ringLight: 0x1b4332,
    ringDark: 0x6ee7b7,
    badgeTextClass: 'text-brand',
    badgeBgClass: 'bg-brand-soft',
  },
  idle: {
    label: 'Steady',
    dotClass: 'bg-ink-muted',
    ringLight: 0x8a867c,
    ringDark: 0x78746c,
    badgeTextClass: 'text-ink-secondary',
    badgeBgClass: 'bg-surface-subtle',
  },
  annoyed: {
    label: 'Restless',
    dotClass: 'bg-amber',
    ringLight: 0xb45309,
    ringDark: 0xf59e0b,
    badgeTextClass: 'text-amber',
    badgeBgClass: 'bg-amber-soft',
  },
  angry: {
    label: 'Grumpy',
    dotClass: 'bg-rust',
    ringLight: 0xb42318,
    ringDark: 0xf87171,
    badgeTextClass: 'text-rust',
    badgeBgClass: 'bg-rust-soft',
  },
};

const MOOD_QUIPS: Record<CatMood, readonly string[]> = {
  happy: [
    'Sharp focus today. Keep going.',
    'Warm tea, clean notes, steady pace.',
    'One chapter at a time. Purr-fect.',
  ],
  celebrating: [
    'Slot logged! Little victory hop.',
    'Gold star energy. Proud of you.',
    'Confetti earned. Keep the streak!',
  ],
  idle: [
    'Quiet desk. Ready whenever you are.',
    'Pick one tiny topic to start.',
    'I am watching the clock for you.',
  ],
  annoyed: [
    'Tail twitching. Open one note?',
    'A quick 15-minute slot counts.',
    'Still waiting on today’s pages.',
  ],
  angry: [
    'Hmph. Zero passes won’t pass CA.',
    'Airplane ears engaged. Study now.',
    'Even one revision slot calms me.',
  ],
};

const PREVIEW_MOODS: ReadonlyArray<{
  mood: CatMood;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { mood: 'happy', label: 'Preview happy mood', Icon: Smile },
  { mood: 'idle', label: 'Preview idle mood', Icon: Meh },
  { mood: 'angry', label: 'Preview angry mood', Icon: Angry },
  { mood: 'celebrating', label: 'Preview celebrating mood', Icon: PartyPopper },
];

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  age: number;
  life: number;
  active: boolean;
  baseScale: number;
}

interface PuffParticle {
  mesh: THREE.Mesh;
  side: number;
  phase: number;
}

interface SceneHandles {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  disposables: Array<{ dispose: () => void }>;
  orbitGroup: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  earLeftPivot: THREE.Group;
  earRightPivot: THREE.Group;
  pawLeftPivot: THREE.Group;
  pawRightPivot: THREE.Group;
  tailJoints: THREE.Group[];
  scarfTailPivot: THREE.Group;
  collarTagPivot: THREE.Group;
  pupilLeft: THREE.Group;
  pupilRight: THREE.Group;
  eyelidLeftUpper: THREE.Mesh;
  eyelidRightUpper: THREE.Mesh;
  eyelidLeftLower: THREE.Mesh;
  eyelidRightLower: THREE.Mesh;
  browLeft: THREE.Mesh;
  browRight: THREE.Mesh;
  mouthLeft: THREE.Mesh;
  mouthRight: THREE.Mesh;
  blushLeftMat: THREE.MeshBasicMaterial;
  blushRightMat: THREE.MeshBasicMaterial;
  auraRing: THREE.Mesh;
  auraMat: THREE.MeshBasicMaterial;
  scarfMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
  particles: Particle[];
  puffParticles: PuffParticle[];
  heartParticles: Particle[];
  fishGroup: THREE.Group;
  yarnGroup: THREE.Group;
  partyPalette: number[];
  grumpyPalette: number[];
  triggerBurst: (grumpy: boolean) => void;
  triggerHearts: () => void;
  triggerTreat: () => void;
  triggerCelebration: () => void;
  triggerPet: (isAngry: boolean) => void;
  triggerMotionWave: () => void;
}

interface LiveState {
  mood: CatMood;
  celebrationTimer: number;
  petTimer: number;
  petGrumpy: boolean;
  motionWaveTimer: number;
  pointerX: number;
  pointerY: number;
  motionX: number;
  motionY: number;
  motionIntensity: number;
  motionActive: boolean;
  dragging: boolean;
  dragMoved: boolean;
  dragStartX: number;
  lastPointerX: number;
  orbitYaw: number;
  orbitVel: number;
  lastDragEndTime: number;
  nextBlinkTime: number;
  blinkStart: number;
  blinkDuration: number;
  doubleBlinkQueued: boolean;
  prevFrameGray: Uint8Array | null;
  lastSampleTime: number;
  lastWaveTriggerTime: number;
  isDark: boolean;
  isSpeaking: boolean;
  treatTimer: number;
  toyActive: boolean;
  themeBrandHex: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function createShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, 'rgba(28, 25, 22, 0.34)');
    grad.addColorStop(0.55, 'rgba(28, 25, 22, 0.14)');
    grad.addColorStop(1, 'rgba(28, 25, 22, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlushTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.04,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, 'rgba(239, 165, 154, 0.95)');
    grad.addColorStop(0.55, 'rgba(239, 165, 154, 0.42)');
    grad.addColorStop(1, 'rgba(239, 165, 154, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createKnitTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 64;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (cCtx && bCtx) {
    cCtx.fillStyle = '#1b4332';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#707070';
    bCtx.fillRect(0, 0, size, size);

    for (let x = 0; x < size; x += 8) {
      cCtx.fillStyle = '#153628';
      cCtx.fillRect(x, 0, 3, size);
      cCtx.fillStyle = '#245842';
      cCtx.fillRect(x + 4, 0, 2, size);

      bCtx.fillStyle = '#383838';
      bCtx.fillRect(x, 0, 3, size);
      bCtx.fillStyle = '#d4d4d4';
      bCtx.fillRect(x + 4, 0, 3, size);
    }

    for (let y = 0; y < size; y += 8) {
      cCtx.fillStyle = 'rgba(255, 248, 232, 0.05)';
      cCtx.fillRect(0, y, size, 2);
      bCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      bCtx.fillRect(0, y, size, 2);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(6, 2);

  return { map, bump };
}

function createEarGradientTexture(): THREE.CanvasTexture {
  const w = 16;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0.0, '#f5efe4');
    grad.addColorStop(0.54, '#f5efe4');
    grad.addColorStop(0.72, '#8b7b6c');
    grad.addColorStop(0.86, '#433e38');
    grad.addColorStop(1.0, '#36322d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTailTipTexture(): THREE.CanvasTexture {
  const w = 16;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, '#f5efe4');
    grad.addColorStop(0.38, '#5c5249');
    grad.addColorStop(1, '#3b3732');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildMisoScene(canvas: HTMLCanvasElement, live: LiveState): SceneHandles {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'default',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(31, 210 / 176, 0.1, 30);
  camera.position.set(0, 1.32, 4.55);
  camera.lookAt(0, 0.9, 0);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Warm editorial studio lighting
  const hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xd4cbbd, 1.35);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff4df, 1.55);
  keyLight.position.set(3.2, 4.6, 4.1);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xd9e5ea, 0.58);
  fillLight.position.set(-3.4, 2.2, 2.6);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xeef5ef, 0.78);
  rimLight.position.set(-1.1, 2.9, -3.5);
  scene.add(rimLight);

  // Procedural textures
  const shadowTex = track(createShadowTexture());
  const blushTex = track(createBlushTexture());
  const knitTex = createKnitTextures();
  track(knitTex.map);
  track(knitTex.bump);
  const earGradTex = track(createEarGradientTexture());
  const tailTipTex = track(createTailTipTexture());

  // Materials
  const creamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf5efe4,
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  const lightCreamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfbf7f0,
      roughness: 0.84,
      metalness: 0.01,
    })
  );
  const espressoMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b3732,
      roughness: 0.72,
      metalness: 0.03,
    })
  );
  const earOuterMat = track(
    new THREE.MeshStandardMaterial({
      map: earGradTex,
      roughness: 0.76,
      metalness: 0.02,
    })
  );
  const tailTipMat = track(
    new THREE.MeshStandardMaterial({
      map: tailTipTex,
      roughness: 0.75,
      metalness: 0.02,
    })
  );
  const innerEarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xefbbb1,
      roughness: 0.72,
      metalness: 0.01,
    })
  );
  const noseMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc8d83,
      roughness: 0.42,
      metalness: 0.04,
    })
  );
  const eyeBallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1c1916,
      roughness: 0.08,
      metalness: 0.14,
    })
  );
  const irisHintMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x5c4635,
      transparent: true,
      opacity: 0.65,
    })
  );
  const specularMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const whiskerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4c443d,
      roughness: 0.62,
      metalness: 0.05,
    })
  );
  const mouthMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b3530,
      roughness: 0.65,
      metalness: 0.02,
    })
  );
  const blushLeftMat = track(
    new THREE.MeshBasicMaterial({
      map: blushTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    })
  );
  const blushRightMat = track(
    new THREE.MeshBasicMaterial({
      map: blushTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    })
  );
  const scarfMat = track(
    new THREE.MeshStandardMaterial({
      map: knitTex.map,
      bumpMap: knitTex.bump,
      bumpScale: 0.025,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const scarfStripeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xefe8d9,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc9a453,
      roughness: 0.28,
      metalness: 0.74,
    })
  );
  const puffMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4dbd6,
      emissive: 0xb42318,
      emissiveIntensity: 0.22,
      roughness: 0.75,
      transparent: true,
      opacity: 0.85,
    })
  );

  // Stage contact shadow & mood aura ring
  const shadowGeo = track(new THREE.PlaneGeometry(1.65, 1.35));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.008;
  scene.add(contactShadow);

  const auraGeo = track(new THREE.TorusGeometry(0.84, 0.022, 12, 64));
  const auraMat = track(
    new THREE.MeshBasicMaterial({
      color: live.isDark ? MOOD_META[live.mood].ringDark : MOOD_META[live.mood].ringLight,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  const auraRing = new THREE.Mesh(auraGeo, auraMat);
  auraRing.rotation.x = Math.PI / 2;
  auraRing.position.y = 0.02;
  scene.add(auraRing);

  // Orbit root
  const orbitGroup = new THREE.Group();
  scene.add(orbitGroup);

  const bodyGroup = new THREE.Group();
  orbitGroup.add(bodyGroup);

  // Plump sitting pear-shaped body using LatheGeometry
  const bodyPoints = [
    new THREE.Vector2(0.0, 0.02),
    new THREE.Vector2(0.32, 0.02),
    new THREE.Vector2(0.46, 0.1),
    new THREE.Vector2(0.51, 0.28),
    new THREE.Vector2(0.48, 0.49),
    new THREE.Vector2(0.41, 0.69),
    new THREE.Vector2(0.33, 0.83),
    new THREE.Vector2(0.24, 0.91),
    new THREE.Vector2(0.0, 0.93),
  ];
  const bodyGeo = track(new THREE.LatheGeometry(bodyPoints, 32));
  const bodyMesh = new THREE.Mesh(bodyGeo, creamMat);
  bodyMesh.scale.set(1.04, 1.0, 0.95);
  bodyGroup.add(bodyMesh);

  // Soft cream chest & belly patch
  const bellyGeo = track(new THREE.SphereGeometry(0.34, 24, 18));
  const bellyMesh = new THREE.Mesh(bellyGeo, lightCreamMat);
  bellyMesh.position.set(0, 0.44, 0.22);
  bellyMesh.scale.set(0.92, 1.15, 0.72);
  bodyGroup.add(bellyMesh);

  // Cozy sitting haunches
  const haunchGeo = track(new THREE.SphereGeometry(0.26, 20, 16));
  const haunchLeft = new THREE.Mesh(haunchGeo, creamMat);
  haunchLeft.position.set(-0.31, 0.25, -0.02);
  haunchLeft.scale.set(0.85, 0.95, 1.08);
  bodyGroup.add(haunchLeft);

  const haunchRight = new THREE.Mesh(haunchGeo, creamMat);
  haunchRight.position.set(0.31, 0.25, -0.02);
  haunchRight.scale.set(0.85, 0.95, 1.08);
  bodyGroup.add(haunchRight);

  // Tucked espresso hind paw tips
  const hindPawGeo = track(new THREE.SphereGeometry(0.115, 16, 12));
  const hindLeft = new THREE.Mesh(hindPawGeo, espressoMat);
  hindLeft.position.set(-0.34, 0.09, 0.19);
  hindLeft.scale.set(1.02, 0.65, 1.3);
  bodyGroup.add(hindLeft);

  const hindRight = new THREE.Mesh(hindPawGeo, espressoMat);
  hindRight.position.set(0.34, 0.09, 0.19);
  hindRight.scale.set(1.02, 0.65, 1.3);
  bodyGroup.add(hindRight);

  // Front articulated paws (shoulder pivots for waving & cheering!)
  const legGeo = track(new THREE.CapsuleGeometry(0.115, 0.34, 10, 16));
  const pawMittenGeo = track(new THREE.SphereGeometry(0.125, 18, 14));
  const toeBeanGeo = track(new THREE.SphereGeometry(0.032, 10, 8));

  const createFrontArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.24, 0.61, 0.29);

    const upperLeg = new THREE.Mesh(legGeo, creamMat);
    upperLeg.position.set(0, -0.22, 0.04);
    upperLeg.rotation.x = -0.18;
    pivot.add(upperLeg);

    const mitten = new THREE.Mesh(pawMittenGeo, espressoMat);
    mitten.position.set(0, -0.45, 0.12);
    mitten.scale.set(1.02, 0.72, 1.18);
    pivot.add(mitten);

    // Subtle pink toe beans facing forward/down when lifted to wave
    const mainPad = new THREE.Mesh(toeBeanGeo, innerEarMat);
    mainPad.position.set(0, -0.495, 0.14);
    mainPad.scale.set(1.35, 0.55, 1.15);
    pivot.add(mainPad);

    for (let t = -1; t <= 1; t++) {
      const toe = new THREE.Mesh(toeBeanGeo, innerEarMat);
      toe.position.set(t * 0.042, -0.485, 0.195 - Math.abs(t) * 0.014);
      toe.scale.set(0.68, 0.45, 0.68);
      pivot.add(toe);
    }

    bodyGroup.add(pivot);
    return pivot;
  };

  const pawLeftPivot = createFrontArm(-1);
  const pawRightPivot = createFrontArm(1);

  // Signature Forest-Emerald Knit Scarf
  const scarfMainGeo = track(new THREE.TorusGeometry(0.355, 0.105, 14, 36));
  const scarfMain = new THREE.Mesh(scarfMainGeo, scarfMat);
  scarfMain.position.set(0, 0.85, 0.015);
  scarfMain.rotation.x = Math.PI / 2 + 0.08;
  scarfMain.scale.set(1.06, 0.96, 1.0);
  bodyGroup.add(scarfMain);

  const scarfUpperGeo = track(new THREE.TorusGeometry(0.335, 0.078, 12, 36));
  const scarfUpper = new THREE.Mesh(scarfUpperGeo, scarfMat);
  scarfUpper.position.set(0, 0.92, 0.005);
  scarfUpper.rotation.x = Math.PI / 2 - 0.06;
  scarfUpper.scale.set(1.05, 0.95, 1.0);
  bodyGroup.add(scarfUpper);

  // Soft knot puff on Miso's left side
  const knotGeo = track(new THREE.SphereGeometry(0.115, 16, 12));
  const knot = new THREE.Mesh(knotGeo, scarfMat);
  knot.position.set(0.24, 0.82, 0.31);
  knot.scale.set(1.18, 0.92, 0.85);
  bodyGroup.add(knot);

  // Draping scarf tail
  const scarfTailPivot = new THREE.Group();
  scarfTailPivot.position.set(0.24, 0.8, 0.34);
  bodyGroup.add(scarfTailPivot);

  const tailSegGeo = track(new THREE.BoxGeometry(0.19, 0.18, 0.068));
  const stripeGeo = track(new THREE.BoxGeometry(0.195, 0.032, 0.074));
  const fringeGeo = track(new THREE.CapsuleGeometry(0.015, 0.055, 6, 8));

  const scarfSeg1 = new THREE.Mesh(tailSegGeo, scarfMat);
  scarfSeg1.position.set(0.02, -0.1, 0.03);
  scarfSeg1.rotation.set(-0.18, 0.12, -0.12);
  scarfTailPivot.add(scarfSeg1);

  const scarfSeg2 = new THREE.Mesh(tailSegGeo, scarfMat);
  scarfSeg2.position.set(0.05, -0.24, 0.055);
  scarfSeg2.rotation.set(-0.12, 0.1, -0.16);
  scarfTailPivot.add(scarfSeg2);

  const stripe1 = new THREE.Mesh(stripeGeo, scarfStripeMat);
  stripe1.position.set(0.058, -0.26, 0.06);
  stripe1.rotation.set(-0.12, 0.1, -0.16);
  scarfTailPivot.add(stripe1);

  const stripe2 = new THREE.Mesh(stripeGeo, scarfStripeMat);
  stripe2.position.set(0.068, -0.315, 0.066);
  stripe2.rotation.set(-0.12, 0.1, -0.16);
  scarfTailPivot.add(stripe2);

  for (let f = -1; f <= 1; f++) {
    const fringe = new THREE.Mesh(fringeGeo, scarfStripeMat);
    fringe.position.set(0.08 + f * 0.06, -0.368, 0.072);
    fringe.rotation.z = -0.16;
    scarfTailPivot.add(fringe);
  }

  // Subtle brass collar tag tucked at center front
  const collarTagPivot = new THREE.Group();
  collarTagPivot.position.set(0, 0.78, 0.37);
  bodyGroup.add(collarTagPivot);

  const bailGeo = track(new THREE.TorusGeometry(0.028, 0.008, 8, 16));
  const bail = new THREE.Mesh(bailGeo, brassMat);
  bail.position.set(0, -0.02, 0);
  bail.rotation.y = Math.PI / 2;
  collarTagPivot.add(bail);

  const tagGeo = track(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 20));
  const tagMesh = new THREE.Mesh(tagGeo, brassMat);
  tagMesh.rotation.x = Math.PI / 2;
  tagMesh.position.set(0, -0.088, 0.01);
  collarTagPivot.add(tagMesh);

  // Articulated 5-segment organic curved tail
  const tailJoints: THREE.Group[] = [];
  const tailRoot = new THREE.Group();
  tailRoot.position.set(0, 0.22, -0.39);
  bodyGroup.add(tailRoot);

  let parentTail = tailRoot;
  const tailRadii = [0.105, 0.095, 0.086, 0.078, 0.072];
  const tailLengths = [0.18, 0.18, 0.17, 0.16, 0.14];

  for (let i = 0; i < tailRadii.length; i++) {
    const joint = new THREE.Group();
    if (i === 0) {
      joint.rotation.set(-0.65, 0, 0);
    } else {
      joint.position.set(0, tailLengths[i - 1], 0);
      joint.rotation.set(i < 3 ? 0.22 : 0.14, 0, 0);
    }
    const segGeo = track(
      new THREE.CapsuleGeometry(tailRadii[i], Math.max(0.04, tailLengths[i] - 0.04), 8, 14)
    );
    const segMesh = new THREE.Mesh(segGeo, i === tailRadii.length - 1 ? tailTipMat : creamMat);
    segMesh.position.set(0, tailLengths[i] * 0.5, 0);
    joint.add(segMesh);

    if (i === tailRadii.length - 1) {
      const tipCapGeo = track(new THREE.SphereGeometry(0.078, 14, 12));
      const tipCap = new THREE.Mesh(tipCapGeo, espressoMat);
      tipCap.position.set(0, tailLengths[i] + 0.01, 0);
      tipCap.scale.set(1.0, 1.15, 1.0);
      joint.add(tipCap);
    }

    parentTail.add(joint);
    tailJoints.push(joint);
    parentTail = joint;
  }

  // Head assembly
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.24, 0.02);
  bodyGroup.add(headGroup);

  const headGeo = track(new THREE.SphereGeometry(0.5, 32, 24));
  const headMesh = new THREE.Mesh(headGeo, creamMat);
  headMesh.scale.set(1.16, 0.96, 1.02);
  headGroup.add(headMesh);

  // Subtle plump lower cheeks for Pixar silhouette
  const cheekPuffGeo = track(new THREE.SphereGeometry(0.28, 20, 16));
  const cheekPuffL = new THREE.Mesh(cheekPuffGeo, creamMat);
  cheekPuffL.position.set(-0.34, -0.09, 0.14);
  cheekPuffL.scale.set(1.04, 0.84, 0.86);
  headGroup.add(cheekPuffL);

  const cheekPuffR = new THREE.Mesh(cheekPuffGeo, creamMat);
  cheekPuffR.position.set(0.34, -0.09, 0.14);
  cheekPuffR.scale.set(1.04, 0.84, 0.86);
  headGroup.add(cheekPuffR);

  // Soft cream muzzle pillow (tucked so nose & mouth sit proud and crisp)
  const muzzleGeo = track(new THREE.SphereGeometry(0.145, 18, 14));
  const muzzleL = new THREE.Mesh(muzzleGeo, lightCreamMat);
  muzzleL.position.set(-0.082, -0.145, 0.405);
  muzzleL.scale.set(1.02, 0.8, 0.62);
  headGroup.add(muzzleL);

  const muzzleR = new THREE.Mesh(muzzleGeo, lightCreamMat);
  muzzleR.position.set(0.082, -0.145, 0.405);
  muzzleR.scale.set(1.02, 0.8, 0.62);
  headGroup.add(muzzleR);

  // Cute sculpted rounded ears with gradient espresso tips
  const earProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.21, 0.0),
    new THREE.Vector2(0.205, 0.08),
    new THREE.Vector2(0.175, 0.22),
    new THREE.Vector2(0.125, 0.36),
    new THREE.Vector2(0.068, 0.455),
    new THREE.Vector2(0.02, 0.485),
    new THREE.Vector2(0.0, 0.49),
  ];
  const outerEarGeo = track(new THREE.LatheGeometry(earProfile, 22));
  const innerEarGeo = track(new THREE.ConeGeometry(0.115, 0.31, 16));

  const createEar = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 0.32, 0.02);
    pivot.rotation.set(0.06, side * -0.14, side * -0.26);

    const outer = new THREE.Mesh(outerEarGeo, earOuterMat);
    outer.scale.set(1.0, 1.0, 0.54);
    outer.position.set(0, -0.04, 0);
    pivot.add(outer);

    const inner = new THREE.Mesh(innerEarGeo, innerEarMat);
    inner.position.set(0, 0.16, 0.072);
    inner.scale.set(0.95, 0.92, 0.34);
    pivot.add(inner);

    headGroup.add(pivot);
    return pivot;
  };

  const earLeftPivot = createEar(-1);
  const earRightPivot = createEar(1);

  // Expressive eyes with tracking pupils & cream eyelids
  const eyeBallGeo = track(new THREE.SphereGeometry(0.112, 22, 18));
  const irisGeo = track(new THREE.SphereGeometry(0.072, 16, 12));
  const bigSpecGeo = track(new THREE.SphereGeometry(0.032, 10, 8));
  const smallSpecGeo = track(new THREE.SphereGeometry(0.014, 8, 6));
  const upperLidGeo = track(
    new THREE.SphereGeometry(0.123, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52)
  );
  const lowerLidGeo = track(
    new THREE.SphereGeometry(0.121, 20, 12, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38)
  );

  const createEye = (side: -1 | 1) => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.215, -0.005, 0.435);
    socket.rotation.y = side * 0.22;

    const pupilGroup = new THREE.Group();
    const ball = new THREE.Mesh(eyeBallGeo, eyeBallMat);
    ball.scale.set(0.98, 1.08, 0.78);
    pupilGroup.add(ball);

    const irisHint = new THREE.Mesh(irisGeo, irisHintMat);
    irisHint.position.set(0, -0.038, 0.044);
    irisHint.scale.set(1.02, 0.78, 0.55);
    pupilGroup.add(irisHint);

    const bigSpec = new THREE.Mesh(bigSpecGeo, specularMat);
    bigSpec.position.set(-0.028, 0.036, 0.076);
    bigSpec.scale.set(1.0, 1.0, 0.36);
    pupilGroup.add(bigSpec);

    const smallSpec = new THREE.Mesh(smallSpecGeo, specularMat);
    smallSpec.position.set(0.03, -0.028, 0.077);
    smallSpec.scale.set(1.0, 1.0, 0.36);
    pupilGroup.add(smallSpec);

    socket.add(pupilGroup);

    const upperLid = new THREE.Mesh(upperLidGeo, creamMat);
    upperLid.scale.set(1.04, 1.09, 0.88);
    upperLid.rotation.x = -1.35;
    socket.add(upperLid);

    const lowerLid = new THREE.Mesh(lowerLidGeo, creamMat);
    lowerLid.scale.set(1.03, 1.09, 0.88);
    lowerLid.rotation.x = 0.95;
    socket.add(lowerLid);

    headGroup.add(socket);
    return { pupilGroup, upperLid, lowerLid };
  };

  const leftEye = createEye(-1);
  const rightEye = createEye(1);

  // Expressive sculpted eyebrow pills
  const browGeo = track(new THREE.CapsuleGeometry(0.02, 0.115, 6, 10));
  const browLeft = new THREE.Mesh(browGeo, espressoMat);
  browLeft.position.set(-0.205, 0.155, 0.48);
  browLeft.rotation.z = Math.PI / 2;
  headGroup.add(browLeft);

  const browRight = new THREE.Mesh(browGeo, espressoMat);
  browRight.position.set(0.205, 0.155, 0.48);
  browRight.rotation.z = Math.PI / 2;
  headGroup.add(browRight);

  // Soft radial blush cheeks
  const blushGeo = track(new THREE.PlaneGeometry(0.185, 0.125));
  const blushLeft = new THREE.Mesh(blushGeo, blushLeftMat);
  blushLeft.position.set(-0.34, -0.105, 0.415);
  blushLeft.rotation.y = -0.5;
  headGroup.add(blushLeft);

  const blushRight = new THREE.Mesh(blushGeo, blushRightMat);
  blushRight.position.set(0.34, -0.105, 0.415);
  blushRight.rotation.y = 0.5;
  headGroup.add(blushRight);

  // Cute inverted triangle pink nose
  const noseGeo = track(new THREE.ConeGeometry(0.048, 0.052, 3));
  const nose = new THREE.Mesh(noseGeo, noseMat);
  nose.position.set(0, -0.095, 0.515);
  nose.rotation.set(0.18, Math.PI, Math.PI);
  nose.scale.set(1.16, 0.9, 0.52);
  headGroup.add(nose);

  // Delicate cat smile arcs (`w`)
  const mouthArcGeo = track(new THREE.TorusGeometry(0.044, 0.011, 8, 18, Math.PI));
  const mouthLeft = new THREE.Mesh(mouthArcGeo, mouthMat);
  mouthLeft.position.set(-0.042, -0.15, 0.506);
  mouthLeft.rotation.z = Math.PI;
  headGroup.add(mouthLeft);

  const mouthRight = new THREE.Mesh(mouthArcGeo, mouthMat);
  mouthRight.position.set(0.042, -0.15, 0.506);
  mouthRight.rotation.z = Math.PI;
  headGroup.add(mouthRight);

  // Delicate whiskers (3 per cheek)
  const whiskerGeo = track(new THREE.CylinderGeometry(0.004, 0.009, 0.25, 6));
  for (const side of [-1, 1] as const) {
    const angles = [-0.22, -0.02, 0.18];
    const yOffsets = [-0.085, -0.125, -0.165];
    for (let i = 0; i < 3; i++) {
      const w = new THREE.Mesh(whiskerGeo, whiskerMat);
      w.position.set(side * 0.45, yOffsets[i], 0.34);
      w.rotation.z = side * (Math.PI / 2 + angles[i]);
      w.rotation.y = side * 0.22;
      headGroup.add(w);
    }
  }

  // Subtle impatient steam puffs for `angry` mood
  const puffGeo = track(new THREE.SphereGeometry(0.055, 10, 8));
  const puffParticles: PuffParticle[] = [];
  for (let i = 0; i < 4; i++) {
    const mesh = new THREE.Mesh(puffGeo, puffMat);
    mesh.visible = false;
    headGroup.add(mesh);
    puffParticles.push({
      mesh,
      side: i % 2 === 0 ? -1 : 1,
      phase: i * 0.65,
    });
  }

  // Pre-allocated 24-particle celebration / pet confetti burst pool
  const partyPalette = [0x1b4332, 0x2f855a, 0x34d399, 0xd4a648, 0xf5efe4];
  const grumpyPalette = [0xb42318, 0xd97706, 0xf59e0b, 0xefe5d6];
  const octGeo = track(new THREE.OctahedronGeometry(0.052, 0));
  const cubeGeo = track(new THREE.BoxGeometry(0.068, 0.068, 0.022));
  const partyMats = partyPalette.map((color) =>
    track(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.38,
        metalness: color === 0xd4a648 ? 0.45 : 0.08,
      })
    )
  );
  const grumpyMats = grumpyPalette.map((color) =>
    track(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.46,
        metalness: 0.05,
      })
    )
  );
  const particles: Particle[] = [];

  for (let i = 0; i < 24; i++) {
    const geo = i % 2 === 0 ? octGeo : cubeGeo;
    const mesh = new THREE.Mesh(geo, partyMats[i % partyMats.length]);
    mesh.visible = false;
    scene.add(mesh);
    particles.push({
      mesh,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      age: 0,
      life: 1,
      active: false,
      baseScale: 0.78 + (i % 4) * 0.14,
    });
  }

  const triggerBurst = (grumpy: boolean) => {
    const mats = grumpy ? grumpyMats : partyMats;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const angle = (i / particles.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const speed = (grumpy ? 0.85 : 1.3) + Math.random() * 1.15;
      p.mesh.position.set(
        (Math.random() - 0.5) * 0.25,
        grumpy ? 1.55 + Math.random() * 0.18 : 1.25 + Math.random() * 0.25,
        (Math.random() - 0.5) * 0.25
      );
      p.vx = Math.cos(angle) * speed * 0.88;
      p.vy = (grumpy ? 1.65 : 2.35) + Math.random() * 1.45;
      p.vz = Math.sin(angle) * speed * 0.65;
      p.rx = (Math.random() - 0.5) * 9;
      p.ry = (Math.random() - 0.5) * 9;
      p.age = 0;
      p.life = (grumpy ? 0.72 : 1.15) + Math.random() * 0.35;
      p.active = true;
      p.mesh.material = mats[i % mats.length];
      p.mesh.visible = true;
      p.mesh.scale.setScalar(p.baseScale);
    }
  };

  const triggerCelebration = () => {
    live.celebrationTimer = 2.05;
    triggerBurst(false);
  };

  const triggerPet = (isAngry: boolean) => {
    live.petTimer = isAngry ? 0.65 : 0.72;
    live.petGrumpy = isAngry;
    triggerBurst(isAngry);
  };

  const triggerMotionWave = () => {
    live.motionWaveTimer = 1.05;
  };

  // Floating 3D heart pool (for petting, treats & love!)
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, 0.04);
  heartShape.bezierCurveTo(0, 0.09, -0.09, 0.09, -0.09, 0.02);
  heartShape.bezierCurveTo(-0.09, -0.05, 0, -0.1, 0, -0.13);
  heartShape.bezierCurveTo(0, -0.1, 0.09, -0.05, 0.09, 0.02);
  heartShape.bezierCurveTo(0.09, 0.09, 0, 0.09, 0, 0.04);
  const heartGeo = track(
    new THREE.ExtrudeGeometry(heartShape, { depth: 0.028, bevelEnabled: false })
  );
  heartGeo.center();
  const heartMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xec4899,
      emissiveIntensity: 0.25,
      roughness: 0.4,
    })
  );
  const heartParticles: Particle[] = [];
  for (let i = 0; i < 8; i += 1) {
    const mesh = new THREE.Mesh(heartGeo, heartMat);
    mesh.visible = false;
    scene.add(mesh);
    heartParticles.push({
      mesh,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      age: 0,
      life: 1.3,
      active: false,
      baseScale: 0.9 + Math.random() * 0.4,
    });
  }

  const triggerHearts = () => {
    for (let i = 0; i < heartParticles.length; i += 1) {
      const h = heartParticles[i];
      h.mesh.position.set(
        (Math.random() - 0.5) * 0.65,
        1.45 + Math.random() * 0.2,
        0.25 + Math.random() * 0.15
      );
      h.vx = (Math.random() - 0.5) * 0.45;
      h.vy = 0.65 + Math.random() * 0.45;
      h.vz = (Math.random() - 0.5) * 0.2;
      h.rx = 0;
      h.ry = (Math.random() - 0.5) * 3.5;
      h.age = -i * 0.06;
      h.life = 1.25 + Math.random() * 0.35;
      h.active = true;
      h.mesh.visible = false;
    }
  };

  // Golden 3D fish treat
  const fishGroup = new THREE.Group();
  const fishBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.18,
      roughness: 0.38,
      metalness: 0.18,
    })
  );
  const fishBodyGeo = track(new THREE.SphereGeometry(0.11, 14, 12));
  const fishBody = new THREE.Mesh(fishBodyGeo, fishBodyMat);
  fishBody.scale.set(1.35, 0.72, 0.46);
  const fishTailGeo = track(new THREE.ConeGeometry(0.085, 0.14, 6));
  const fishTail = new THREE.Mesh(fishTailGeo, fishBodyMat);
  fishTail.rotation.z = Math.PI / 2;
  fishTail.position.set(-0.17, 0, 0);
  fishTail.scale.set(1, 1, 0.4);
  fishGroup.add(fishBody, fishTail);
  fishGroup.visible = false;
  scene.add(fishGroup);

  const triggerTreat = () => {
    live.treatTimer = 1.35;
    live.celebrationTimer = Math.max(live.celebrationTimer, 1.0);
    triggerHearts();
  };

  // Playful orbiting 3D yarn ball toy
  const yarnGroup = new THREE.Group();
  const yarnMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      roughness: 0.85,
      metalness: 0.0,
    })
  );
  const yarnGeo = track(new THREE.SphereGeometry(0.145, 16, 14));
  const yarnBall = new THREE.Mesh(yarnGeo, yarnMat);
  const yarnRingGeo = track(new THREE.TorusGeometry(0.146, 0.015, 6, 20));
  const yarnBand1 = new THREE.Mesh(yarnRingGeo, scarfStripeMat);
  yarnBand1.rotation.set(0.6, 0.3, 0);
  const yarnBand2 = new THREE.Mesh(yarnRingGeo, scarfStripeMat);
  yarnBand2.rotation.set(-0.5, 1.1, 0.4);
  yarnGroup.add(yarnBall, yarnBand1, yarnBand2);
  yarnGroup.visible = false;
  scene.add(yarnGroup);

  return {
    renderer,
    scene,
    camera,
    disposables,
    orbitGroup,
    bodyGroup,
    headGroup,
    earLeftPivot,
    earRightPivot,
    pawLeftPivot,
    pawRightPivot,
    tailJoints,
    scarfTailPivot,
    collarTagPivot,
    pupilLeft: leftEye.pupilGroup,
    pupilRight: rightEye.pupilGroup,
    eyelidLeftUpper: leftEye.upperLid,
    eyelidRightUpper: rightEye.upperLid,
    eyelidLeftLower: leftEye.lowerLid,
    eyelidRightLower: rightEye.lowerLid,
    browLeft,
    browRight,
    mouthLeft,
    mouthRight,
    blushLeftMat,
    blushRightMat,
    auraRing,
    auraMat,
    scarfMat,
    contactShadow,
    particles,
    puffParticles,
    heartParticles,
    fishGroup,
    yarnGroup,
    partyPalette,
    grumpyPalette,
    triggerBurst,
    triggerHearts,
    triggerTreat,
    triggerCelebration,
    triggerPet,
    triggerMotionWave,
  };
}

function MisoSvgFallback({ mood, compact = false }: { mood: CatMood; compact?: boolean }) {
  const isAngry = mood === 'angry';
  const isAnnoyed = mood === 'annoyed';
  const isHappy = mood === 'happy' || mood === 'celebrating';
  const ringStroke =
    mood === 'angry'
      ? 'var(--accent-rust)'
      : mood === 'annoyed'
        ? 'var(--accent-amber)'
        : mood === 'idle'
          ? 'var(--ink-muted)'
          : 'var(--brand)';

  return (
    <svg
      viewBox="0 0 120 120"
      className={compact ? 'h-8 w-8' : 'h-28 w-28'}
      role="img"
      aria-label={`Miso the cat feeling ${MOOD_META[mood].label}`}
    >
      <circle
        cx="60"
        cy="60"
        r="52"
        fill="none"
        stroke={ringStroke}
        strokeWidth={compact ? 3.5 : 2.5}
        strokeOpacity="0.45"
      />
      {/* Ears */}
      <path d="M30 48 L24 18 L50 36 Z" fill="#F5EFE4" stroke="#3B3732" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M26 24 L25 19 L34 26 Z" fill="#3B3732" />
      <path d="M90 48 L96 18 L70 36 Z" fill="#F5EFE4" stroke="#3B3732" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M94 24 L95 19 L86 26 Z" fill="#3B3732" />
      {/* Inner ears */}
      <path d="M33 41 L29 25 L43 36 Z" fill="#EFBBB1" />
      <path d="M87 41 L91 25 L77 36 Z" fill="#EFBBB1" />
      {/* Scarf */}
      <ellipse cx="60" cy="88" rx="30" ry="12" fill="#1B4332" />
      <path d="M72 90 L80 109 L68 110 L62 93 Z" fill="#1B4332" />
      <circle cx="60" cy="95" r="4.5" fill="#C9A453" />
      {/* Head */}
      <ellipse cx="60" cy="60" rx="35" ry="29" fill="#F5EFE4" stroke="#3B3732" strokeWidth="2.2" />
      {/* Blush */}
      <ellipse cx="38" cy="66" rx="6.5" ry="3.8" fill="#EFA59A" opacity={isHappy ? 0.78 : 0.45} />
      <ellipse cx="82" cy="66" rx="6.5" ry="3.8" fill="#EFA59A" opacity={isHappy ? 0.78 : 0.45} />
      {/* Eyes */}
      <circle cx="46" cy="58" r="5" fill="#1C1916" />
      <circle cx="44.3" cy="56.2" r="1.7" fill="#FFFFFF" />
      <circle cx="74" cy="58" r="5" fill="#1C1916" />
      <circle cx="72.3" cy="56.2" r="1.7" fill="#FFFFFF" />
      {/* Brows */}
      {isAngry && (
        <>
          <line x1="38" y1="47" x2="53" y2="53" stroke="#3B3732" strokeWidth="3" strokeLinecap="round" />
          <line x1="82" y1="47" x2="67" y2="53" stroke="#3B3732" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {isAnnoyed && (
        <>
          <line x1="39" y1="49" x2="52" y2="52" stroke="#3B3732" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="81" y1="49" x2="68" y2="52" stroke="#3B3732" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {/* Nose */}
      <path d="M56 64 L64 64 L60 69 Z" fill="#DC8D83" />
      {/* Mouth */}
      {isAngry || isAnnoyed ? (
        <path d="M53 75 Q60 70 67 75" fill="none" stroke="#3B3732" strokeWidth="2.2" strokeLinecap="round" />
      ) : (
        <path d="M52 72 Q56 77 60 72 Q64 77 68 72" fill="none" stroke="#3B3732" strokeWidth="2.1" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function CatAvatar3D({
  mood,
  message,
  todayDeltaPct,
  streakDays,
  daysSinceLastStudy,
  celebrationSeq,
  onPet,
}: CatAvatar3DProps) {
  const [desktopMinimized, setDesktopMinimized] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [previewMood, setPreviewMood] = useState<CatMood | null>(null);
  const [quipIndex, setQuipIndex] = useState<number>(-1);
  const [webglFailed, setWebglFailed] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('off');
  const [motionPulse, setMotionPulse] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [toyActive, setToyActive] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const actionMsgTimerRef = useRef<number | null>(null);

  // Reset mood preview & quip cycle cleanly when real study props update
  const [trackedProps, setTrackedProps] = useState({ mood, message, celebrationSeq });
  if (
    trackedProps.mood !== mood ||
    trackedProps.message !== message ||
    trackedProps.celebrationSeq !== celebrationSeq
  ) {
    setTrackedProps({ mood, message, celebrationSeq });
    if (trackedProps.mood !== mood || trackedProps.celebrationSeq !== celebrationSeq) {
      setPreviewMood(null);
    }
    setQuipIndex(-1);
  }

  const effectiveMood: CatMood = previewMood ?? mood;
  const moodMeta = MOOD_META[effectiveMood];
  const quipList = MOOD_QUIPS[effectiveMood];
  const displayedMessage =
    actionMsg ?? (quipIndex >= 0 && quipIndex < quipList.length ? quipList[quipIndex] : message);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sceneRef = useRef<SceneHandles | null>(null);
  const lastCelebrationSeqRef = useRef<number>(celebrationSeq);
  const motionPulseTimeoutRef = useRef<number | null>(null);
  const prevPulseRef = useRef(false);

  const liveRef = useRef<LiveState>({
    mood: effectiveMood,
    celebrationTimer: 0,
    petTimer: 0,
    petGrumpy: false,
    motionWaveTimer: 0,
    pointerX: 0,
    pointerY: 0,
    motionX: 0,
    motionY: 0,
    motionIntensity: 0,
    motionActive: false,
    dragging: false,
    dragMoved: false,
    dragStartX: 0,
    lastPointerX: 0,
    orbitYaw: 0,
    orbitVel: 0,
    lastDragEndTime: -10,
    nextBlinkTime: 2.6,
    blinkStart: -10,
    blinkDuration: 0.14,
    doubleBlinkQueued: false,
    prevFrameGray: null,
    lastSampleTime: 0,
    lastWaveTriggerTime: -10,
    isDark: false,
    isSpeaking: false,
    treatTimer: 0,
    toyActive: false,
    themeBrandHex: '#1b4332',
  });

  const voiceEnabledRef = useRef(voiceEnabled);
  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    if (!voiceEnabled) {
      stopCatVoice();
      liveRef.current.isSpeaking = false;
    }
  }, [voiceEnabled]);

  const speak = (kind: CatVoiceKind) => {
    if (!voiceEnabledRef.current) return;
    liveRef.current.isSpeaking = true;
    setIsSpeaking(true);
    playCatVoice(kind, () => {
      liveRef.current.isSpeaking = false;
      setIsSpeaking(false);
    });
  };

  useEffect(() => {
    return () => {
      stopCatVoice();
      if (actionMsgTimerRef.current !== null) {
        window.clearTimeout(actionMsgTimerRef.current);
      }
    };
  }, []);

  const flashActionMsg = (text: string, ms = 2200) => {
    setActionMsg(text);
    if (actionMsgTimerRef.current !== null) {
      window.clearTimeout(actionMsgTimerRef.current);
    }
    actionMsgTimerRef.current = window.setTimeout(() => {
      setActionMsg(null);
      actionMsgTimerRef.current = null;
    }, ms);
  };

  // Sync effective mood into animation ref
  useEffect(() => {
    liveRef.current.mood = effectiveMood;
  }, [effectiveMood]);

  // Trigger 3D celebration sequence & joyful cat chirp when study activity increments celebrationSeq
  useEffect(() => {
    if (celebrationSeq > lastCelebrationSeqRef.current) {
      lastCelebrationSeqRef.current = celebrationSeq;
      sceneRef.current?.triggerCelebration();
      sceneRef.current?.triggerHearts();
      speak('celebrating');
    } else {
      lastCelebrationSeqRef.current = celebrationSeq;
    }
  }, [celebrationSeq]);

  useEffect(() => {
    liveRef.current.toyActive = toyActive;
  }, [toyActive]);

  // Stop webcam cleanly helper
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    liveRef.current.motionActive = false;
    liveRef.current.motionIntensity = 0;
    liveRef.current.motionX = 0;
    liveRef.current.motionY = 0;
    liveRef.current.prevFrameGray = null;
    prevPulseRef.current = false;
    if (motionPulseTimeoutRef.current !== null) {
      window.clearTimeout(motionPulseTimeoutRef.current);
      motionPulseTimeoutRef.current = null;
    }
    setMotionPulse(false);
    setCameraStatus('off');
  };

  // Start opt-in webcam motion capture
  const handleToggleCamera = async () => {
    if (cameraStatus === 'active' || cameraStatus === 'starting') {
      stopCamera();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('no-camera');
      return;
    }

    setCameraStatus('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 160, height: 120, facingMode: 'user' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {
          // Ignore autoplay edge warnings; frame polling still guards readyState
        });
      }
      liveRef.current.motionActive = true;
      liveRef.current.prevFrameGray = null;
      setCameraStatus('active');
    } catch (err) {
      const domError = err as { name?: string };
      if (
        domError?.name === 'NotAllowedError' ||
        domError?.name === 'PermissionDeniedError'
      ) {
        setCameraStatus('denied');
      } else {
        setCameraStatus('no-camera');
      }
    }
  };

  // Ensure camera tracks stop on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (motionPulseTimeoutRef.current !== null) {
        window.clearTimeout(motionPulseTimeoutRef.current);
      }
    };
  }, []);

  // Re-attach stream if video preview element mounts after status becomes active
  useEffect(() => {
    if (cameraStatus === 'active' && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        void videoRef.current.play().catch(() => {});
      }
    }
  }, [cameraStatus, desktopMinimized, mobileExpanded]);

  // Core Three.js WebGL scene setup, animation loop, resize observer, passive pointer tracking
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const live = liveRef.current;
    live.isDark = document.documentElement.classList.contains('dark');

    let handles: SceneHandles;
    try {
      handles = buildMisoScene(canvas, live);
    } catch {
      queueMicrotask(() => setWebglFailed(true));
      return;
    }
    sceneRef.current = handles;

    // Hidden 64x48 canvas for optical frame-diff motion capture (~20fps)
    const sampleW = 64;
    const sampleH = 48;
    const hiddenCanvas = document.createElement('canvas');
    hiddenCanvas.width = sampleW;
    hiddenCanvas.height = sampleH;
    const hiddenCtx = hiddenCanvas.getContext('2d', { willReadFrequently: true });

    const resizeToContainer = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      handles.renderer.setSize(rect.width, rect.height, false);
      handles.camera.aspect = rect.width / rect.height;
      handles.camera.updateProjectionMatrix();
    };
    resizeToContainer();

    const resizeObserver = new ResizeObserver(resizeToContainer);
    resizeObserver.observe(container);

    // Watch html.dark & data-theme changes so mood aura & scarf tint match all 5 themes
    const readBrandHex = () => {
      const val = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim();
      if (val) live.themeBrandHex = val;
    };
    readBrandHex();
    const themeObserver = new MutationObserver(() => {
      live.isDark = document.documentElement.classList.contains('dark');
      readBrandHex();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });

    // Global gentle cursor tracking (passive)
    const handleWindowPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.45;
        const nx = clamp((e.clientX - cx) / Math.max(window.innerWidth * 0.45, 220), -1, 1);
        const ny = clamp((e.clientY - cy) / Math.max(window.innerHeight * 0.45, 220), -1, 1);
        live.pointerX = nx;
        live.pointerY = ny;
      }
    };
    window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });

    // WebGL context loss fallback
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setWebglFailed(true);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    // Animation loop
    let rafId = 0;
    let lastTime = performance.now();
    const targetColor = new THREE.Color();

    const sampleMotion = (nowMs: number) => {
      if (!live.motionActive || !hiddenCtx) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      if (nowMs - live.lastSampleTime < 50) return;
      live.lastSampleTime = nowMs;

      hiddenCtx.save();
      hiddenCtx.scale(-1, 1);
      hiddenCtx.drawImage(video, -sampleW, 0, sampleW, sampleH);
      hiddenCtx.restore();

      const frame = hiddenCtx.getImageData(0, 0, sampleW, sampleH).data;
      const pixelCount = sampleW * sampleH;
      const curr = new Uint8Array(pixelCount);

      let sumDiff = 0;
      let sumWeight = 0;
      let weightedX = 0;
      let weightedY = 0;
      const prev = live.prevFrameGray;

      for (let i = 0; i < pixelCount; i++) {
        const o = i * 4;
        const lum = (frame[o] * 77 + frame[o + 1] * 150 + frame[o + 2] * 29) >> 8;
        curr[i] = lum;
        if (prev) {
          const diff = Math.abs(lum - prev[i]);
          if (diff > 22) {
            const weight = diff - 22;
            const x = i % sampleW;
            const y = (i / sampleW) | 0;
            sumDiff += diff;
            sumWeight += weight;
            weightedX += ((x / sampleW) * 2 - 1) * weight;
            weightedY += ((y / sampleH) * 2 - 1) * weight;
          }
        }
      }

      live.prevFrameGray = curr;

      if (prev && sumWeight > 600) {
        const normIntensity = clamp(sumDiff / 52000, 0, 1);
        const cx = clamp(weightedX / sumWeight, -1, 1);
        const cy = clamp(weightedY / sumWeight, -1, 1);
        live.motionX = damp(live.motionX, cx, 10, 0.05);
        live.motionY = damp(live.motionY, cy, 10, 0.05);
        live.motionIntensity = damp(live.motionIntensity, normIntensity, 8, 0.05);

        if (!prevPulseRef.current) {
          prevPulseRef.current = true;
          setMotionPulse(true);
        }
        if (motionPulseTimeoutRef.current !== null) {
          window.clearTimeout(motionPulseTimeoutRef.current);
        }
        motionPulseTimeoutRef.current = window.setTimeout(() => {
          prevPulseRef.current = false;
          setMotionPulse(false);
        }, 280);

        const elapsedSec = nowMs / 1000;
        if (normIntensity > 0.24 && elapsedSec - live.lastWaveTriggerTime > 2.2) {
          live.lastWaveTriggerTime = elapsedSec;
          handles.triggerMotionWave();
        }
      } else {
        live.motionIntensity = damp(live.motionIntensity, 0, 4, 0.05);
        live.motionX = damp(live.motionX, 0, 2.5, 0.05);
        live.motionY = damp(live.motionY, 0, 2.5, 0.05);
      }
    };

    const startTime = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const t = (now - startTime) / 1000;

      // Sample webcam motion at ~20fps when enabled
      sampleMotion(now);

      // Update timers
      if (live.celebrationTimer > 0) {
        live.celebrationTimer = Math.max(0, live.celebrationTimer - dt);
      }
      if (live.petTimer > 0) {
        live.petTimer = Math.max(0, live.petTimer - dt);
      }
      if (live.motionWaveTimer > 0) {
        live.motionWaveTimer = Math.max(0, live.motionWaveTimer - dt);
      }
      if (live.treatTimer > 0) {
        live.treatTimer = Math.max(0, live.treatTimer - dt);
      }

      const activeMood = live.mood;
      const isCelebrating = activeMood === 'celebrating' || live.celebrationTimer > 0;
      const isAngry = activeMood === 'angry' && live.celebrationTimer <= 0;
      const isAnnoyed = activeMood === 'annoyed' && live.celebrationTimer <= 0;
      const isHappy = activeMood === 'happy' && !isCelebrating;

      // Orbit drag coasting + soft spring-back after idle
      if (!live.dragging) {
        live.orbitYaw += live.orbitVel * dt;
        live.orbitVel *= Math.exp(-5.2 * dt);
        if (t - live.lastDragEndTime > 1.75) {
          // Wrap to shortest arc toward front facing (0)
          const wrapped = ((live.orbitYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
          live.orbitYaw = damp(wrapped, 0, 3.2, dt);
        }
      }

      // Celebratory 360 spin overlay
      let spinOffset = 0;
      let hopY = 0;
      let squash = 0;

      if (live.celebrationTimer > 0) {
        const p = 1 - live.celebrationTimer / 2.05;
        if (p < 0.72) {
          const spinP = p / 0.72;
          const eased =
            spinP < 0.5 ? 2 * spinP * spinP : 1 - Math.pow(-2 * spinP + 2, 2) / 2;
          spinOffset = eased * Math.PI * 2;
        }
        // Double joyful hop
        const hopWave = Math.sin(p * Math.PI * 2);
        hopY = Math.max(0, hopWave) * 0.34;
        squash = Math.cos(p * Math.PI * 4) * 0.055;
      } else if (activeMood === 'celebrating') {
        hopY = Math.abs(Math.sin(t * 4.9)) * 0.16;
        squash = Math.sin(t * 9.8 - 0.8) * 0.035;
      } else if (isHappy) {
        hopY = (Math.sin(t * 3.1) * 0.5 + 0.5) * 0.042;
        squash = Math.sin(t * 3.1 - 0.7) * 0.016;
      } else if (isAngry) {
        // Impatient puffed little thump hops
        const stomp = Math.max(0, Math.sin(t * 6.4));
        hopY = Math.pow(stomp, 3) * 0.075;
        squash = stomp > 0.7 ? -0.028 : 0.038;
      } else if (isAnnoyed) {
        hopY = Math.sin(t * 2.1) * 0.008;
        squash = Math.sin(t * 2.1) * 0.01;
      } else {
        // calm breathing
        hopY = Math.sin(t * 1.65) * 0.012;
        squash = Math.sin(t * 1.65) * 0.014;
      }

      // Pet interaction overlay
      let petTilt = 0;
      if (live.petTimer > 0) {
        const dur = live.petGrumpy ? 0.65 : 0.72;
        const p = 1 - live.petTimer / dur;
        const decay = 1 - p;
        if (live.petGrumpy) {
          petTilt = Math.sin(p * Math.PI * 6) * 0.24 * decay;
          squash += Math.sin(p * Math.PI * 4) * 0.05 * decay;
        } else {
          hopY += Math.sin(p * Math.PI) * 0.12;
          squash += Math.sin(p * Math.PI * 2) * 0.06 * decay;
          petTilt = Math.sin(p * Math.PI * 2) * 0.12 * decay;
        }
      }

      // Body transform
      handles.orbitGroup.rotation.y = live.orbitYaw + spinOffset;
      handles.bodyGroup.position.y = hopY;
      const bodySX = isAngry ? 1.055 - squash : 1 - squash * 0.65;
      const bodySY = isAngry ? 0.96 + squash : 1 + squash;
      handles.bodyGroup.scale.set(bodySX, bodySY, bodySX);

      // Motion lean from webcam or subtle sway
      const targetBodyLeanZ = live.motionActive
        ? -live.motionX * (0.14 + live.motionIntensity * 0.12)
        : 0;
      handles.bodyGroup.rotation.z = damp(
        handles.bodyGroup.rotation.z,
        targetBodyLeanZ + petTilt * 0.45,
        7,
        dt
      );

      // Contact shadow scales opposite to hop height
      const shadowScale = clamp(1 - hopY * 0.72, 0.58, 1.05);
      handles.contactShadow.scale.setScalar(shadowScale);

      // Head tracking (blend webcam motion smoothly over cursor)
      const trackX = live.motionActive
        ? live.motionX * 0.95 + live.pointerX * 0.25
        : live.pointerX;
      const trackY = live.motionActive
        ? live.motionY * 0.8 + live.pointerY * 0.2
        : live.pointerY;

      let targetHeadYaw = clamp(trackX * 0.42, -0.45, 0.45);
      let targetHeadPitch = clamp(trackY * 0.24, -0.22, 0.28);
      const targetHeadRoll = isHappy
        ? Math.sin(t * 1.55) * 0.065 + trackX * -0.07
        : isCelebrating
          ? Math.sin(t * 4.5) * 0.11
          : isAnnoyed
            ? -0.09
            : isAngry
              ? 0.0
              : Math.sin(t * 0.95) * 0.035;

      if (isAngry) {
        // Rapid agitated head shake bursts
        const burstCycle = t % 2.4;
        if (burstCycle < 0.75) {
          targetHeadYaw += Math.sin(t * 24) * 0.19 * (1 - burstCycle / 0.75);
        } else {
          targetHeadYaw += Math.sin(t * 8.5) * 0.045;
        }
        targetHeadPitch += 0.12;
      } else if (isAnnoyed) {
        const sigh = t % 3.8;
        if (sigh < 0.7) {
          targetHeadYaw += Math.sin(sigh * Math.PI * 2.8) * 0.11;
        }
        targetHeadPitch += 0.06;
      }

      if (live.petTimer > 0 && !live.petGrumpy) {
        targetHeadPitch += 0.16 * Math.sin((1 - live.petTimer / 0.72) * Math.PI);
      }

      if (live.isSpeaking) {
        targetHeadPitch += Math.sin(t * 16) * 0.055;
        targetHeadYaw += Math.sin(t * 9) * 0.04;
      }

      handles.headGroup.rotation.y = damp(handles.headGroup.rotation.y, targetHeadYaw, 8.5, dt);
      handles.headGroup.rotation.x = damp(handles.headGroup.rotation.x, targetHeadPitch, 8.5, dt);
      handles.headGroup.rotation.z = damp(
        handles.headGroup.rotation.z,
        targetHeadRoll + petTilt * 0.65,
        9.5,
        dt
      );
      handles.headGroup.position.y = 1.24 + (isAngry ? -0.035 : isAnnoyed ? -0.02 : 0) + Math.sin(t * 1.65) * 0.008;

      // Pupils track pointer/motion subtly inside sockets
      const pupilTX = clamp(trackX * 0.024, -0.025, 0.025);
      const pupilTY = clamp(-trackY * 0.018, -0.02, 0.02);
      handles.pupilLeft.position.x = damp(handles.pupilLeft.position.x, pupilTX, 12, dt);
      handles.pupilLeft.position.y = damp(handles.pupilLeft.position.y, pupilTY, 12, dt);
      handles.pupilRight.position.x = damp(handles.pupilRight.position.x, pupilTX, 12, dt);
      handles.pupilRight.position.y = damp(handles.pupilRight.position.y, pupilTY, 12, dt);

      // Natural blinking + expressive eyelids
      if (t >= live.nextBlinkTime) {
        live.blinkStart = t;
        live.blinkDuration = 0.145;
        live.doubleBlinkQueued = Math.random() < 0.22;
        live.nextBlinkTime = t + (live.doubleBlinkQueued ? 0.3 : 2.6 + Math.random() * 2.5);
      }
      let blinkAmount = 0;
      const sinceBlink = t - live.blinkStart;
      if (sinceBlink >= 0 && sinceBlink < live.blinkDuration) {
        blinkAmount = Math.sin((sinceBlink / live.blinkDuration) * Math.PI);
      }

      const happySquint =
        isCelebrating || (live.petTimer > 0 && !live.petGrumpy) ? 0.65 : 0;
      const lidBaseUpper = isAngry ? -0.52 : isAnnoyed ? -0.72 : -1.35;
      const upperTargetX = THREE.MathUtils.lerp(lidBaseUpper, 0.55, blinkAmount);
      const lowerTargetX = THREE.MathUtils.lerp(
        0.95 - happySquint * 0.68,
        0.15,
        blinkAmount * 0.9
      );

      handles.eyelidLeftUpper.rotation.x = damp(
        handles.eyelidLeftUpper.rotation.x,
        upperTargetX,
        18,
        dt
      );
      handles.eyelidRightUpper.rotation.x = damp(
        handles.eyelidRightUpper.rotation.x,
        upperTargetX,
        18,
        dt
      );
      handles.eyelidLeftLower.rotation.x = damp(
        handles.eyelidLeftLower.rotation.x,
        lowerTargetX,
        16,
        dt
      );
      handles.eyelidRightLower.rotation.x = damp(
        handles.eyelidRightLower.rotation.x,
        lowerTargetX,
        16,
        dt
      );

      // Eyebrows
      const browY = isAngry ? 0.112 : isAnnoyed ? 0.132 : isCelebrating ? 0.182 : 0.168;
      const browTilt = isAngry ? 0.48 : isAnnoyed ? 0.25 : isCelebrating ? -0.14 : -0.04;
      const browScale = isAngry || isAnnoyed ? 1.08 : 0.62;
      const browOpacityVis = isAngry || isAnnoyed || isCelebrating || isHappy;

      handles.browLeft.visible = browOpacityVis;
      handles.browRight.visible = browOpacityVis;
      handles.browLeft.position.y = damp(handles.browLeft.position.y, browY, 12, dt);
      handles.browRight.position.y = damp(handles.browRight.position.y, browY, 12, dt);
      handles.browLeft.rotation.z = damp(
        handles.browLeft.rotation.z,
        Math.PI / 2 - browTilt,
        14,
        dt
      );
      handles.browRight.rotation.z = damp(
        handles.browRight.rotation.z,
        Math.PI / 2 + browTilt,
        14,
        dt
      );
      handles.browLeft.scale.setScalar(damp(handles.browLeft.scale.x, browScale, 12, dt));
      handles.browRight.scale.setScalar(damp(handles.browRight.scale.x, browScale, 12, dt));

      // Mouth expression (w-smile vs flat vs grumpy frown)
      const mouthFrown = isAngry || isAnnoyed;
      const mouthTargetZ = mouthFrown ? 0 : Math.PI;
      const mouthTargetY = isAngry ? -0.185 : isAnnoyed ? -0.175 : -0.155;
      handles.mouthLeft.rotation.z = damp(handles.mouthLeft.rotation.z, mouthTargetZ, 12, dt);
      handles.mouthRight.rotation.z = damp(handles.mouthRight.rotation.z, mouthTargetZ, 12, dt);
      handles.mouthLeft.position.y = damp(handles.mouthLeft.position.y, mouthTargetY, 12, dt);
      handles.mouthRight.position.y = damp(handles.mouthRight.position.y, mouthTargetY, 12, dt);

      // Blush opacity boost when happy, celebrating, or freshly petted
      const targetBlush =
        isCelebrating || (live.petTimer > 0 && !live.petGrumpy)
          ? 0.9
          : isHappy
            ? 0.68
            : isAngry
              ? 0.24
              : isAnnoyed
                ? 0.32
                : 0.48;
      handles.blushLeftMat.opacity = damp(handles.blushLeftMat.opacity, targetBlush, 6, dt);
      handles.blushRightMat.opacity = damp(handles.blushRightMat.opacity, targetBlush, 6, dt);

      // Ears: perked / airplane-flattened / twitching
      let earTargetZ = 0.26;
      let earTargetX = 0.06;
      if (isAngry) {
        earTargetZ = 1.12;
        earTargetX = -0.34;
      } else if (isAnnoyed) {
        earTargetZ = 0.66;
        earTargetX = -0.12;
      } else if (isCelebrating) {
        earTargetZ = 0.2;
        earTargetX = 0.14;
      } else if (isHappy) {
        earTargetZ = 0.22;
        earTargetX = 0.1;
      }
      const earFlickL = Math.pow(Math.max(0, Math.sin(t * 1.43)), 28) * 0.22;
      const earFlickR =
        isAnnoyed || isAngry ? Math.sin(t * 11) * 0.05 : Math.pow(Math.max(0, Math.sin(t * 0.9 + 1.5)), 34) * 0.2;

      handles.earLeftPivot.rotation.z = damp(
        handles.earLeftPivot.rotation.z,
        earTargetZ + earFlickL,
        12,
        dt
      );
      handles.earRightPivot.rotation.z = damp(
        handles.earRightPivot.rotation.z,
        -(earTargetZ + earFlickR),
        12,
        dt
      );
      handles.earLeftPivot.rotation.x = damp(handles.earLeftPivot.rotation.x, earTargetX, 10, dt);
      handles.earRightPivot.rotation.x = damp(handles.earRightPivot.rotation.x, earTargetX, 10, dt);

      // Front paws waving when celebrating or motion capture spike!
      const isWaving = isCelebrating || live.motionWaveTimer > 0;
      if (isWaving) {
        const waveFreq = isCelebrating ? 11.5 : 13.0;
        handles.pawLeftPivot.rotation.x = damp(handles.pawLeftPivot.rotation.x, -2.45, 11, dt);
        handles.pawLeftPivot.rotation.z = damp(
          handles.pawLeftPivot.rotation.z,
          -0.42 - Math.sin(t * waveFreq) * 0.28,
          14,
          dt
        );
        if (isCelebrating) {
          handles.pawRightPivot.rotation.x = damp(handles.pawRightPivot.rotation.x, -2.45, 11, dt);
          handles.pawRightPivot.rotation.z = damp(
            handles.pawRightPivot.rotation.z,
            0.42 + Math.sin(t * waveFreq + 0.5) * 0.28,
            14,
            dt
          );
        } else {
          handles.pawRightPivot.rotation.x = damp(handles.pawRightPivot.rotation.x, 0, 8, dt);
          handles.pawRightPivot.rotation.z = damp(handles.pawRightPivot.rotation.z, 0, 8, dt);
        }
      } else if (isAngry) {
        handles.pawLeftPivot.rotation.x = damp(
          handles.pawLeftPivot.rotation.x,
          -0.18 + Math.sin(t * 14) * 0.08,
          12,
          dt
        );
        handles.pawRightPivot.rotation.x = damp(
          handles.pawRightPivot.rotation.x,
          -0.18 - Math.sin(t * 14) * 0.08,
          12,
          dt
        );
        handles.pawLeftPivot.rotation.z = damp(handles.pawLeftPivot.rotation.z, 0.14, 10, dt);
        handles.pawRightPivot.rotation.z = damp(handles.pawRightPivot.rotation.z, -0.14, 10, dt);
      } else {
        handles.pawLeftPivot.rotation.x = damp(handles.pawLeftPivot.rotation.x, 0, 8, dt);
        handles.pawRightPivot.rotation.x = damp(handles.pawRightPivot.rotation.x, 0, 8, dt);
        handles.pawLeftPivot.rotation.z = damp(handles.pawLeftPivot.rotation.z, 0, 8, dt);
        handles.pawRightPivot.rotation.z = damp(handles.pawRightPivot.rotation.z, 0, 8, dt);
      }

      // Organic 5-segment tail wave
      const tailFreq = isAngry
        ? 11.2
        : isAnnoyed
          ? 5.6
          : isCelebrating
            ? 7.2
            : isHappy
              ? 3.1
              : 1.85;
      const tailAmp = isAngry
        ? 0.34
        : isAnnoyed
          ? 0.24
          : isCelebrating
            ? 0.28
            : isHappy
              ? 0.19
              : 0.11;

      for (let i = 0; i < handles.tailJoints.length; i++) {
        const joint = handles.tailJoints[i];
        const phase = t * tailFreq - i * 0.58;
        joint.rotation.z = Math.sin(phase) * tailAmp * (0.65 + i * 0.18);
        if (i === 0) {
          joint.rotation.x = damp(
            joint.rotation.x,
            isAngry ? -0.34 : isHappy || isCelebrating ? -0.58 : -0.72,
            8,
            dt
          );
        } else {
          joint.rotation.x = (i < 3 ? 0.2 : 0.14) + Math.cos(phase * 0.7) * 0.05;
        }
      }

      // Subtle secondary motion on scarf tail & brass collar charm
      const bounceDeriv = Math.cos(t * (isCelebrating ? 4.9 : 3.1)) * (isCelebrating ? 0.14 : 0.05);
      handles.scarfTailPivot.rotation.x = damp(
        handles.scarfTailPivot.rotation.x,
        -0.08 + bounceDeriv + (live.orbitVel * -0.025),
        8,
        dt
      );
      handles.scarfTailPivot.rotation.z = damp(
        handles.scarfTailPivot.rotation.z,
        Math.sin(t * 2.1) * 0.055 - live.motionX * 0.09,
        7,
        dt
      );
      handles.collarTagPivot.rotation.z = Math.sin(t * 2.6 + 0.4) * 0.08 - live.motionX * 0.08;
      handles.collarTagPivot.rotation.x = Math.abs(bounceDeriv) * 0.9;

      // Grounded mood aura ring
      const meta = MOOD_META[activeMood];
      targetColor.setHex(live.isDark ? meta.ringDark : meta.ringLight);
      handles.auraMat.color.lerp(targetColor, clamp(dt * 8, 0, 1));
      const ringPulse =
        isAngry
          ? 0.98 + Math.sin(t * 8.0) * 0.045
          : isCelebrating
            ? 1.0 + Math.sin(t * 5.2) * 0.06
            : 0.98 + Math.sin(t * 2.2) * 0.025;
      handles.auraRing.scale.setScalar(ringPulse);
      handles.auraMat.opacity = isAngry
        ? 0.56 + Math.sin(t * 8.0) * 0.16
        : isCelebrating
          ? 0.62
          : isHappy
            ? 0.48
            : isAnnoyed
              ? 0.48
              : 0.28;

      // Subtle angry steam puffs beside Miso's ears
      for (const puff of handles.puffParticles) {
        if (!isAngry) {
          puff.mesh.visible = false;
          continue;
        }
        puff.mesh.visible = true;
        const cycle = ((t * 1.45 + puff.phase) % 1.0);
        puff.mesh.position.set(
          puff.side * (0.48 + cycle * 0.2),
          0.32 + cycle * 0.36,
          0.06
        );
        const s = Math.sin(cycle * Math.PI) * 0.95;
        puff.mesh.scale.setScalar(Math.max(0.01, s));
      }

      // Physics update for confetti/pet burst particles
      for (const p of handles.particles) {
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        p.vy -= 5.8 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.y += p.ry * dt;
        const lifeT = p.age / p.life;
        const scale = p.baseScale * (lifeT > 0.65 ? (1 - lifeT) / 0.35 : 1);
        p.mesh.scale.setScalar(Math.max(0.001, scale));
      }

      // Floating 3D hearts (pet / treat / celebration!)
      for (const h of handles.heartParticles) {
        if (!h.active) continue;
        h.age += dt;
        if (h.age < 0) continue;
        if (h.age >= h.life) {
          h.active = false;
          h.mesh.visible = false;
          continue;
        }
        h.mesh.visible = true;
        h.mesh.position.x += (h.vx + Math.sin(t * 4 + h.age * 5) * 0.14) * dt;
        h.mesh.position.y += h.vy * dt;
        h.mesh.position.z += h.vz * dt;
        h.mesh.rotation.y += h.ry * dt;
        const lifeT = h.age / h.life;
        const pop = lifeT < 0.2 ? lifeT / 0.2 : lifeT > 0.7 ? (1 - lifeT) / 0.3 : 1;
        h.mesh.scale.setScalar(Math.max(0.001, h.baseScale * pop));
      }

      // Golden 3D fish treat arc
      if (live.treatTimer > 0) {
        const p = 1 - live.treatTimer / 1.35;
        if (p < 0.58) {
          const arcT = p / 0.58;
          handles.fishGroup.visible = true;
          handles.fishGroup.position.set(
            THREE.MathUtils.lerp(1.05, 0.0, arcT),
            THREE.MathUtils.lerp(0.6, 1.08, arcT) + Math.sin(arcT * Math.PI) * 0.65,
            THREE.MathUtils.lerp(0.25, 0.42, arcT)
          );
          handles.fishGroup.rotation.z = arcT * Math.PI * 2;
          handles.fishGroup.scale.setScalar(1.0);
        } else {
          // Chomp shrink!
          const chompT = (p - 0.58) / 0.42;
          handles.fishGroup.visible = chompT < 0.75;
          handles.fishGroup.position.set(0, 1.05 + Math.sin(t * 32) * 0.03, 0.4);
          handles.fishGroup.scale.setScalar(Math.max(0.01, 1 - chompT * 1.3));
        }
      } else {
        handles.fishGroup.visible = false;
      }

      // Orbiting 3D yarn ball toy
      if (live.toyActive) {
        handles.yarnGroup.visible = true;
        const orbitA = t * 2.1;
        handles.yarnGroup.position.set(
          Math.cos(orbitA) * 0.92,
          0.34 + Math.abs(Math.sin(t * 4.2)) * 0.24,
          Math.sin(orbitA) * 0.58 + 0.22
        );
        handles.yarnGroup.rotation.x += dt * 4.5;
        handles.yarnGroup.rotation.z += dt * 3.1;
        // Cute alternating paw bats when toy is out
        handles.pawLeftPivot.rotation.x = damp(handles.pawLeftPivot.rotation.x, -0.75 - Math.max(0, Math.sin(t * 5.2)) * 0.85, 10, dt);
        handles.pawRightPivot.rotation.x = damp(handles.pawRightPivot.rotation.x, -0.75 - Math.max(0, -Math.sin(t * 5.2)) * 0.85, 10, dt);
      } else {
        handles.yarnGroup.visible = false;
      }

      // Sync knit scarf tint softly with the active theme's --brand color
      try {
        targetColor.set(live.themeBrandHex || '#1b4332');
        handles.scarfMat.color.lerp(targetColor, clamp(dt * 5, 0, 1));
      } catch {
        // Ignore malformed CSS variable
      }

      if (container.clientWidth > 0 && container.clientHeight > 0) {
        handles.renderer.render(handles.scene, handles.camera);
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      window.removeEventListener('pointermove', handleWindowPointerMove);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      handles.disposables.forEach((d) => d.dispose());
      handles.renderer.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Canvas drag-to-orbit & tap-to-pet handlers
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const live = liveRef.current;
    live.dragging = true;
    live.dragMoved = false;
    live.dragStartX = e.clientX;
    live.lastPointerX = e.clientX;
    live.orbitVel = 0;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const live = liveRef.current;
    if (!live.dragging) return;
    const dx = e.clientX - live.lastPointerX;
    live.lastPointerX = e.clientX;
    if (Math.abs(e.clientX - live.dragStartX) > 6) {
      live.dragMoved = true;
    }
    live.orbitYaw += dx * 0.014;
    live.orbitVel = dx * 0.16;
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const live = liveRef.current;
    if (!live.dragging) return;
    live.dragging = false;
    live.lastDragEndTime = performance.now() / 1000;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (!live.dragMoved) {
      const grumpy = effectiveMood === 'angry';
      sceneRef.current?.triggerPet(grumpy);
      if (!grumpy) sceneRef.current?.triggerHearts();
      onPet?.();
      speak(grumpy ? 'angry' : 'pet');
    }
  };

  const handleFeedTreat = () => {
    sceneRef.current?.triggerTreat();
    flashActionMsg('Mrrp! Nom nom nom~');
    speak('treat');
  };

  const handleToggleToy = () => {
    setToyActive((prev) => {
      const next = !prev;
      if (next) {
        flashActionMsg('Prrrt? Catch the yarn!');
        speak('play');
      } else {
        setActionMsg(null);
      }
      return next;
    });
  };

  const handlePreviewMoodClick = (nextMood: CatMood) => {
    if (previewMood === nextMood) {
      setPreviewMood(null);
      setQuipIndex(-1);
      return;
    }
    setPreviewMood(nextMood);
    setQuipIndex(-1);
    if (nextMood === 'celebrating') {
      sceneRef.current?.triggerCelebration();
      sceneRef.current?.triggerHearts();
    }
    speak(nextMood);
  };

  const handleBubbleClick = () => {
    const nextIdx = quipIndex + 1 >= quipList.length ? -1 : quipIndex + 1;
    setQuipIndex(nextIdx);
    speak(effectiveMood);
  };

  const handleMinimize = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setDesktopMinimized(true);
    } else {
      setMobileExpanded(false);
    }
  };

  const handleExpand = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setDesktopMinimized(false);
    } else {
      setMobileExpanded(true);
    }
  };

  const cardVisibilityClass = `${mobileExpanded ? 'flex' : 'hidden'} ${desktopMinimized ? 'lg:hidden' : 'lg:flex'}`;
  const pillVisibilityClass = `${mobileExpanded ? 'hidden' : 'flex'} ${desktopMinimized ? 'lg:flex' : 'lg:hidden'}`;

  const deltaLabel =
    todayDeltaPct > 0
      ? `+${todayDeltaPct}%`
      : todayDeltaPct < 0
        ? `${todayDeltaPct}%`
        : null;

  const awayTooltip =
    daysSinceLastStudy !== null && daysSinceLastStudy >= 2
      ? `${daysSinceLastStudy}d since last slot`
      : undefined;

  return (
    <>
      {/* Collapsed sleek floating pill / mobile badge */}
      <button
        type="button"
        onClick={handleExpand}
        title={awayTooltip ?? 'Open Miso companion'}
        aria-label={`Open Miso study companion (${moodMeta.label})`}
        className={`${pillVisibilityClass} fixed bottom-16 right-3 z-40 items-center gap-2 rounded-full border border-border bg-surface/95 px-2.5 py-2 text-ink shadow-[var(--shadow-pop)] backdrop-blur-md transition-transform hover:scale-[1.03] active:scale-[0.98] lg:bottom-5 lg:right-5 lg:px-3`}
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-surface-subtle lg:h-6 lg:w-6">
          <MisoSvgFallback mood={effectiveMood} compact />
          <span
            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${moodMeta.dotClass}`}
          />
        </span>
        <span className="hidden items-center gap-1.5 lg:flex">
          <span className="text-xs font-medium tracking-tight text-ink">Miso</span>
          <span className="text-[11px] text-ink-muted">{moodMeta.label}</span>
          <Maximize2 className="h-3 w-3 text-ink-muted" />
        </span>
      </button>

      {/* Free-flowing unboxed 3D Miso stage directly on the page */}
      <aside
        aria-label="Miso 3D study companion"
        className={`${cardVisibilityClass} animate-pop-in pointer-events-none fixed bottom-16 right-2 z-40 w-[232px] flex-col items-center lg:bottom-4 lg:right-4`}
      >
        {/* Soft floating speech pill above Miso's ears */}
        <button
          type="button"
          onClick={handleBubbleClick}
          title={awayTooltip ?? 'Click to hear Miso'}
          className="pointer-events-auto group relative mb-[-8px] max-w-[216px] cursor-pointer rounded-2xl border border-border/80 bg-surface/90 px-3 py-1.5 text-left shadow-sm backdrop-blur-md transition-all hover:border-border-strong hover:bg-surface"
        >
          <div className="mb-0.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${moodMeta.dotClass}`} />
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-secondary">
                Miso
              </span>
              {isSpeaking && (
                <span className="inline-flex h-2.5 items-end gap-[2px]" aria-label="Purring">
                  <span className="animate-eq-bar h-full w-[2px] rounded-full bg-brand" />
                  <span className="animate-eq-bar h-full w-[2px] rounded-full bg-brand [animation-delay:140ms]" />
                  <span className="animate-eq-bar h-full w-[2px] rounded-full bg-brand [animation-delay:280ms]" />
                </span>
              )}
              {streakDays > 0 && (
                <span className="tabular-nums text-[10px] text-ink-muted">· {streakDays}d</span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {cameraStatus === 'active' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-1.5 py-0.5 text-[9px] font-medium text-brand">
                  <span
                    className={`h-1.5 w-1.5 rounded-full bg-brand transition-opacity ${
                      motionPulse ? 'opacity-100' : 'opacity-40'
                    }`}
                  />
                  MoCap
                </span>
              ) : deltaLabel ? (
                <span
                  className={`tabular-nums rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                    todayDeltaPct > 0
                      ? 'bg-brand-soft text-brand'
                      : 'bg-amber-soft text-amber'
                  }`}
                >
                  {deltaLabel}
                </span>
              ) : (
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium ${moodMeta.badgeBgClass} ${moodMeta.badgeTextClass}`}>
                  {moodMeta.label}
                </span>
              )}
            </div>
          </div>
          <p className="line-clamp-2 text-[11px] leading-[1.35] text-ink">
            {displayedMessage}
          </p>
          {/* Little speech tail */}
          <span className="absolute -bottom-[5px] left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b border-r border-border/80 bg-surface/90" />
        </button>

        {/* Transparent borderless 3D stage — Miso floats directly on the page! */}
        <div
          ref={containerRef}
          className="pointer-events-auto relative h-[206px] w-full bg-transparent"
        >
          {webglFailed ? (
            <div
              onClick={() => onPet?.()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPet?.();
                }
              }}
              className="flex h-full w-full cursor-pointer items-center justify-center"
            >
              <MisoSvgFallback mood={effectiveMood} />
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              aria-label="Interactive 3D cat Miso — drag to spin, tap to pet"
              className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
            />
          )}

          {/* Tiny mirrored webcam pip while MoCap is active */}
          <div
            className={`pointer-events-none absolute bottom-3 left-2 z-10 overflow-hidden rounded-lg border border-border bg-surface/90 shadow-sm transition-opacity ${
              cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <video
              ref={videoRef}
              muted
              playsInline
              className="h-[36px] w-[48px] -scale-x-100 object-cover"
            />
            <span
              className={`absolute right-1 top-1 h-2 w-2 rounded-full ring-1 ring-surface transition-transform ${
                motionPulse ? 'scale-125 bg-brand' : 'scale-100 bg-brand/55'
              }`}
            />
          </div>
        </div>

        {/* Frosted micro-pill dock underneath Miso (calm at rest, crisp on hover) */}
        <div className="pointer-events-auto -mt-2 flex items-center gap-0.5 rounded-full border border-border/80 bg-surface/80 px-1.5 py-1 shadow-sm backdrop-blur-md opacity-75 transition-opacity hover:opacity-100">
          {/* Playful Actions: Fish Treat + Yarn Ball Toy */}
          <button
            type="button"
            onClick={handleFeedTreat}
            title="Feed fish treat"
            aria-label="Feed Miso a fish treat"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-amber transition-colors hover:bg-amber-soft"
          >
            <Fish className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleToy}
            title={toyActive ? 'Put yarn ball away' : 'Play with yarn ball'}
            aria-label="Toggle yarn ball toy"
            aria-pressed={toyActive}
            className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors ${
              toyActive
                ? 'bg-rust-soft text-rust'
                : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
            }`}
          >
            <CircleDot className="h-3.5 w-3.5" />
          </button>

          <span className="mx-0.5 h-3.5 w-px bg-border" />

          {/* Mood Preview Icons */}
          {PREVIEW_MOODS.map(({ mood: targetMood, label, Icon }) => {
            const isActive = previewMood === targetMood;
            return (
              <button
                key={targetMood}
                type="button"
                onClick={() => handlePreviewMoodClick(targetMood)}
                title={label}
                aria-label={label}
                aria-pressed={isActive}
                className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors ${
                  isActive
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}

          <span className="mx-0.5 h-3.5 w-px bg-border" />

          {/* Cat Voice + Webcam MoCap + Minimize */}
          <button
            type="button"
            onClick={() => {
              setVoiceEnabled((prev) => {
                if (prev) setIsSpeaking(false);
                return !prev;
              });
            }}
            title={voiceEnabled ? 'Mute cat voice' : 'Unmute cat voice'}
            aria-label={voiceEnabled ? 'Mute cat voice' : 'Unmute cat voice'}
            aria-pressed={voiceEnabled}
            className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors ${
              voiceEnabled
                ? 'bg-brand-soft text-brand'
                : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
            }`}
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleToggleCamera}
            disabled={cameraStatus === 'starting'}
            title={cameraStatus === 'active' ? 'Stop motion capture' : 'Enable webcam motion capture'}
            aria-label={cameraStatus === 'active' ? 'Disable motion capture' : 'Enable motion capture'}
            aria-pressed={cameraStatus === 'active'}
            className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors ${
              cameraStatus === 'active'
                ? 'bg-brand-soft text-brand'
                : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
            } ${cameraStatus === 'starting' ? 'opacity-50' : ''}`}
          >
            {cameraStatus === 'active' ? <Camera className="h-3.5 w-3.5" /> : <CameraOff className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleMinimize}
            title="Tuck Miso away"
            aria-label="Minimize Miso"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
          >
            <Minimize2 className="h-3 w-3" />
          </button>
        </div>
        {(cameraStatus === 'denied' || cameraStatus === 'no-camera') && (
          <span className="mt-1 rounded-full bg-surface/85 px-2 py-0.5 text-[9.5px] font-medium text-ink-muted shadow-xs backdrop-blur-sm">
            {cameraStatus === 'denied' ? 'Camera denied' : 'No camera'}
          </span>
        )}
      </aside>
    </>
  );
}

export default CatAvatar3D;
