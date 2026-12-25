import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CHARACTERS, CHARACTER_BY_ID } from '../../../shared/mafiaNight/characters';
import {
  GARDEN_CATALOG_BY_ID,
  GARDEN_JOB_DEFS,
  createDefaultGardenState,
  getPresetGardenItems,
  isValidGardenPlacement,
} from '../../../shared/mafiaNight/gardenCatalog';
import {
  BATHROOM_INTERACTABLES,
  type CircleObstacle,
  COUNCIL_SEATS,
  DEFAULT_BATHROOM_STATE,
  DEFAULT_KITCHEN_STATE,
  DOOR_SPECS,
  INTERACTABLES,
  KITCHEN_INTERACTABLES,
  ROOM_BY_ID,
  getRoomAt,
  resolveCircleAABBCollision,
} from '../../../shared/mafiaNight/mansionLayout';
import { MANSION_BICYCLE_SPAWN } from '../../../shared/mafiaNight/bicyclePath';
import type {
  AnimationState,
  BathroomState,
  BathroomTargetId,
  BicycleSyncState,
  DoorState,
  EliminatedBodyInfo,
  Faction,
  GamePhase,
  GardenLayoutPresetId,
  GardenPlacedItem,
  GardenSavedDesign,
  GardenState,
  GardenTimeOfDay,
  KitchenState,
  KitchenTargetId,
  PublicPlayerState,
  RoomId,
} from '../../../shared/mafiaNight/types';
import { AudioEngine } from './audioEngine';
import { BATHROOM_POSES } from './bathroomBuilder';
import { type BicycleRig, buildCyclistBicycle } from './bicycleBuilder';
import {
  type CharacterRig,
  animateCharacterRig,
  buildCharacterRig,
  setRigIntelHighlight,
} from './characterBuilder';
import { buildLuxuryMansion } from './mansionBuilder';
import { createProceduralTextures } from './textures';

export type EngineCameraMode = 'title' | 'cinematic' | 'gameplay' | 'meeting' | 'elimination';

export type BathroomActivity = 'none' | 'tub' | 'shower';

export interface NearbyPrompt {
  kind: 'interactable' | 'door' | 'player' | 'bicycle' | 'kitchen' | 'bathroom';
  id: string;
  label: string;
  hint: string;
}

export interface RideStatus {
  isRiding: boolean;
  canRide: boolean;
  speedKmh: number;
  riderId: string | null;
  riderName: string | null;
  bikeX: number;
  bikeZ: number;
}

export interface BicycleTouchInput {
  forward?: boolean;
  backward?: boolean;
  left?: boolean;
  right?: boolean;
  brake?: boolean;
  sprint?: boolean;
}

export interface EngineCallbacks {
  onMoveEmit: (x: number, y: number, z: number, yaw: number, anim: AnimationState) => void;
  onNearbyChange: (prompt: NearbyPrompt | null) => void;
  onRoomChange: (roomId: RoomId) => void;
  onPlayerPose?: (x: number, z: number, yaw: number) => void;
  onRideStatusChange?: (status: RideStatus) => void;
  onBicycleMountRequest?: () => void;
  onBicycleDismountRequest?: (x: number, z: number, yaw: number) => void;
  onBicycleControlEmit?: (
    x: number,
    y: number,
    z: number,
    yaw: number,
    speedMps: number,
    steerAngle: number,
    leanAngle: number,
    distance: number
  ) => void;
  onCinematicScene: (sceneIndex: number, caption: string) => void;
  onCinematicDone: () => void;
  onGardenStateChange?: (state: GardenState) => void;
  onGardenEditModeChange?: (active: boolean) => void;
  onGardenSelectionChange?: (itemId: string | null) => void;
  onGardenToolChange?: (tool: 'place' | 'select', catalogId: string | null) => void;
  onGardenPlace?: (catalogId: string, x: number, z: number, rotY: number, scale?: number) => void;
  onGardenUpdate?: (id: string, patch: { x?: number; z?: number; rotY?: number; scale?: number }) => void;
  onGardenRemove?: (id: string) => void;
  onGardenUndo?: () => void;
  onGardenRedo?: () => void;
  onGardenClear?: () => void;
  onGardenHistoryChange?: (canUndo: boolean, canRedo: boolean) => void;
  onGardenSetLighting?: (lighting: GardenTimeOfDay) => void;
  onGardenApplyLayout?: (presetId: GardenLayoutPresetId) => void;
  onGardenSaveDesign?: (name: string) => void;
  onGardenLoadDesign?: (designId: string) => void;
  onGardenJobAccept?: (jobId: string) => void;
  onGardenJobClaim?: (jobId: string) => void;
  onGardenToast?: (title: string, body: string, level?: 'info' | 'warning' | 'urgent') => void;
  onBathroomActivityChange?: (activity: BathroomActivity) => void;
  onBathroomExitRequest?: (targetId: 'bathroom_tub' | 'bathroom_shower') => void;
}

interface ActorState {
  id: string;
  characterId: string;
  name: string;
  rig: CharacterRig;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentYaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  anim: AnimationState;
  seedOffset: number;
  deathProgress: number;
  reportedBody: boolean;
}

export const CINEMATIC_SCENES: Array<{ duration: number; from: [number, number, number]; to: [number, number, number]; lookAt: [number, number, number]; title: string; subtitle: string }> = [
  { duration: 3.6, from: [24, 34, 42], to: [8, 30, 36], lookAt: [0, 0, -2], title: 'BLACKWOOD', subtitle: 'A luxury estate of secrets and silent alliances.' },
  { duration: 3.8, from: [-10, 18, 32], to: [0, 16, 26], lookAt: [0, 0.5, 10], title: 'GRAND ENTRANCE', subtitle: 'Warm marble welcomes ten invited guests.' },
  { duration: 3.8, from: [-18, 22, 18], to: [-16, 18, -6], lookAt: [-16, 0.5, -2], title: 'WEST WING', subtitle: 'Lounge, Library, Study and concealed passages.' },
  { duration: 3.8, from: [18, 22, 18], to: [16, 18, -6], lookAt: [16, 0.5, -4], title: 'EAST WING', subtitle: 'Dining Hall, Kitchen and Luxury Bathroom.' },
  { duration: 3.8, from: [8, 20, -4], to: [-6, 19, -5], lookAt: [0, 0.8, -16], title: 'THE BALLROOM', subtitle: 'Ten seats. Three conflicting interests.' },
  { duration: 3.6, from: [0, 28, 32], to: [0, 22, 24], lookAt: [0, 0.8, 12], title: 'MAFIAnight', subtitle: 'Explore every corridor. Trust nobody.' },
];

export class MansionEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private isConstrainedDevice: boolean;
  private textures: ReturnType<typeof createProceduralTextures>;
  private mansion: ReturnType<typeof buildLuxuryMansion>;
  private audio: AudioEngine;
  private callbacks: EngineCallbacks;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private lastEmitTime = 0;
  private lastBikeEmitTime = 0;

  // Player & Actor tracking
  private selfId: string | null = null;
  private actors = new Map<string, ActorState>();
  private showcaseGroup = new THREE.Group();
  private showcaseRigs: CharacterRig[] = [];
  private bicycle: BicycleRig;
  private bicycleDistance = 0;
  private bicycleParkedPose: {
    x: number;
    y: number;
    z: number;
    yaw: number;
  } = {
    x: MANSION_BICYCLE_SPAWN.x,
    y: MANSION_BICYCLE_SPAWN.y,
    z: MANSION_BICYCLE_SPAWN.z,
    yaw: MANSION_BICYCLE_SPAWN.yaw,
  };
  private bicycleServerSync: {
    mode: 'parked' | 'auto' | 'ridden';
    riderId: string | null;
    riderName: string | null;
    loopProgress: number;
    speedMps: number;
    x: number;
    y: number;
    z: number;
    yaw: number;
    steerAngle: number;
    leanAngle: number;
    distance: number;
    receivedAtPerf: number;
  } | null = null;

  // Interactive riding physics state (inside Blackwood Manor at y = 0)
  private isRidingLocal = false;
  private rideX: number = MANSION_BICYCLE_SPAWN.x;
  private rideY: number = MANSION_BICYCLE_SPAWN.y;
  private rideZ: number = MANSION_BICYCLE_SPAWN.z;
  private rideYaw: number = MANSION_BICYCLE_SPAWN.yaw;
  private rideSpeed = 0;
  private rideSteerAngle = 0;
  private rideLeanAngle = 0;
  private remoteRideCurr: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    steer: number;
    lean: number;
    initialized: boolean;
  } = {
    x: MANSION_BICYCLE_SPAWN.x,
    y: MANSION_BICYCLE_SPAWN.y,
    z: MANSION_BICYCLE_SPAWN.z,
    yaw: MANSION_BICYCLE_SPAWN.yaw,
    steer: 0,
    lean: 0,
    initialized: false,
  };
  private lastRideStatusKey = '';
  private lastRideEmitKmh = -1;

  private localX = 0;
  private localY = 0;
  private localZ = 14.0;
  private localYaw = Math.PI;
  private velX = 0;
  private velZ = 0;
  private localAnim: AnimationState = 'idle';
  private bathroomActivity: BathroomActivity = 'none';
  private closedDoorIds = new Set<string>();
  private missionInteractableIds = new Set<string>();
  private knownFactions = new Map<string, Faction>();
  private currentRoom: RoomId = 'entrance';
  private lastNearbyId: string | null = null;
  private lastPoseEmitTime = 0;

  // Elevated top-down / isometric camera state (mouse & touch orbitable)
  private cameraMode: EngineCameraMode = 'title';
  private camYaw = Math.PI;
  private camPitch = 0.88;
  private camDist = 23.5;
  private camPosCurrent = new THREE.Vector3(0, 34, 38);
  private camLookCurrent = new THREE.Vector3(0, 0, -2);
  private lookSensitivity = 1.0;

  // Cinematic sequence state
  private cinematicIdx = 0;
  private cinematicTimer = 0;
  private lastReportedScene = -1;

  // Input state (multi-touch pointer tracking for simultaneous joystick + camera drag + bicycle buttons)
  private heldKeys = new Set<string>();
  private mobileMove = { x: 0, y: 0, sprint: false };
  private bicycleTouch: Required<BicycleTouchInput> = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    brake: false,
    sprint: false,
  };
  private cameraPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private soloMode = false;
  private resizeObserver: ResizeObserver | null = null;

  // Interactive Garden Makeover system state (starts completely empty)
  private gardenState: GardenState = createDefaultGardenState('blank_lawn');
  private gardenUndoStack: GardenPlacedItem[][] = [];
  private gardenRedoStack: GardenPlacedItem[][] = [];
  private gardenObstacles: CircleObstacle[] = [];
  private gardenEditMode = false;
  private gardenToolMode: 'place' | 'select' = 'place';
  private gardenActiveCatalogId: string | null = 'tree_oak';
  private gardenSelectedItemId: string | null = null;
  private gardenHoveredItemId: string | null = null;
  private gardenPreviewRotY = 0;
  private gardenPreviewScale = 1;
  private gardenCursorX = 0;
  private gardenCursorZ = 22.8;
  private gardenFocusOverride: { x: number; z: number } | null = null;
  private gardenPointerState: {
    id: number;
    startX: number;
    startY: number;
    moved: boolean;
    draggingSelected: boolean;
    isRightButton: boolean;
    dragStartSnapshot: GardenPlacedItem[] | null;
  } | null = null;
  private lastDragUpdateEmitAt = 0;
  private readonly raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();

  // Reusable math scratch (Zero GC in loop)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();

  constructor(container: HTMLElement, audio: AudioEngine, callbacks: EngineCallbacks) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;

    // Detect software WebGL by renderer string only (never UA)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    // Adaptive GPU/mobile capability profile (viewport, coarse pointer, CPU cores, memory)
    this.isConstrainedDevice = (() => {
      if (typeof window === 'undefined') return false;
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      const smallDim = Math.min(window.innerWidth, window.innerHeight) < 768;
      const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
      const lowMem = ((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
      return coarse || smallDim || lowCores || lowMem;
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isConstrainedDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.isConstrainedDevice ? 1.25 : 1.85)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isConstrainedDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.userSelect = 'none';
    this.renderer.domElement.style.setProperty('-webkit-user-select', 'none');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d12);
    this.scene.fog = new THREE.FogExp2(0x0b0d12, 0.0032);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      1.0,
      160
    );

    this.textures = createProceduralTextures(this.renderer, this.isConstrainedDevice);
    this.mansion = buildLuxuryMansion(
      this.textures,
      this.isSoftwareGl,
      this.isConstrainedDevice ? 512 : 1024
    );
    this.scene.add(this.mansion.group);

    this.bicycle = buildCyclistBicycle(
      this.textures.contactShadow,
      this.textures.lightPool,
      this.isSoftwareGl
    );
    this.rideX = MANSION_BICYCLE_SPAWN.x;
    this.rideY = MANSION_BICYCLE_SPAWN.y;
    this.rideZ = MANSION_BICYCLE_SPAWN.z;
    this.rideYaw = MANSION_BICYCLE_SPAWN.yaw;
    this.bicycle.root.position.set(MANSION_BICYCLE_SPAWN.x, MANSION_BICYCLE_SPAWN.y, MANSION_BICYCLE_SPAWN.z);
    this.bicycle.root.rotation.y = MANSION_BICYCLE_SPAWN.yaw;
    this.bicycle.setRiderVisible(false);
    this.bicycle.updateAnimation(0, 0, 0, 0);
    this.scene.add(this.bicycle.root);

    // Initialize default landscaped residential entrance garden immediately (visible on Title & Solo)
    this.syncGardenState(this.gardenState);

    // Populate tasteful Council Room preview characters visible ONLY on title/cinematic preview
    this.scene.add(this.showcaseGroup);
    this.buildTitleShowcaseCharacters();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private buildTitleShowcaseCharacters(): void {
    CHARACTERS.forEach((char, idx) => {
      const seat = COUNCIL_SEATS[idx];
      if (!seat) return;
      const rig = buildCharacterRig(char, char.name, this.textures.contactShadow, false);
      rig.nameSprite.visible = false;
      rig.root.position.set(seat.x, 0, seat.z);
      rig.root.rotation.y = seat.yaw;
      animateCharacterRig(rig, 'sitting', 0, idx * 0.7);
      this.showcaseGroup.add(rig.root);
      this.showcaseRigs.push(rig);
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space' && this.cameraMode === 'gameplay') {
      e.preventDefault();
    }
    this.heldKeys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onVisibilityChange = (): void => {
    this.lastTime = performance.now();
    if (document.hidden) {
      this.onBlur();
    }
  };

  private stopMovement(): void {
    this.velX = 0;
    this.velZ = 0;
    this.localAnim = 'idle';
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (selfActor && selfActor.anim !== 'eliminated' && selfActor.anim !== 'sitting') {
      selfActor.anim = 'idle';
    }
  }

  private clearBicycleTouch(): void {
    this.bicycleTouch = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      brake: false,
      sprint: false,
    };
  }

  private snapCameraToPlayer(): void {
    const room = getRoomAt(this.localX, this.localZ);
    this.currentRoom = room;
    const desiredCamX = this.localX - Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    const desiredCamY = this.localY + 1.2 + Math.sin(this.camPitch) * this.camDist;
    const desiredCamZ = this.localZ - Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    this.camPosCurrent.set(desiredCamX, desiredCamY, desiredCamZ);
    this.camLookCurrent.set(this.localX, this.localY + 0.8, this.localZ);
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);
  }

  private onBlur = (): void => {
    this.heldKeys.clear();
    this.cameraPointerId = null;
    this.gardenPointerState = null;
    this.mobileMove = { x: 0, y: 0, sprint: false };
    this.clearBicycleTouch();
    this.stopMovement();
  };

  private updateRaycasterFromClient(clientX: number, clientY: number): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this._ndc, this.camera);
    return true;
  }

  private snapGardenCoord(val: number): number {
    return Math.round(val * 4) / 4;
  }

  private refreshGardenPreviewVisual(): void {
    if (!this.gardenEditMode || this.gardenToolMode !== 'place' || !this.gardenActiveCatalogId) {
      this.mansion.garden.setPreview(null, 0, 0, 0, false);
      return;
    }
    const valid = isValidGardenPlacement(this.gardenCursorX, this.gardenCursorZ, this.gardenActiveCatalogId).valid;
    this.mansion.garden.setPreview(
      this.gardenActiveCatalogId,
      this.gardenCursorX,
      this.gardenCursorZ,
      this.gardenPreviewRotY,
      valid,
      this.gardenPreviewScale
    );
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.cameraMode !== 'gameplay') return;
    this.audio.ensureStarted();

    // Garden Makeover interactive placement/selection/drag
    if (this.gardenEditMode) {
      if (this.gardenPointerState !== null) return;
      const isRight = e.pointerType === 'mouse' && e.button === 2;
      let draggingSelected = false;

      if (!isRight && this.gardenToolMode === 'select' && this.gardenSelectedItemId && this.updateRaycasterFromClient(e.clientX, e.clientY)) {
        const hits = this.raycaster.intersectObjects(this.mansion.garden.getHitMeshes(), false);
        if (hits.length > 0 && hits[0].object.userData?.gardenItemId === this.gardenSelectedItemId) {
          draggingSelected = true;
        }
      }

      this.gardenPointerState = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
        draggingSelected,
        isRightButton: isRight,
        dragStartSnapshot: draggingSelected ? this.gardenState.items.map((it) => ({ ...it })) : null,
      };
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      try {
        this.renderer.domElement.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore capture fallback
      }
      return;
    }

    if (this.cameraPointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    this.cameraPointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    try {
      this.renderer.domElement.setPointerCapture?.(e.pointerId);
    } catch {
      // Safe fallback when pointer capture isn't supported
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.cameraMode !== 'gameplay') return;

    if (this.gardenEditMode) {
      if (this.gardenPointerState && this.gardenPointerState.id === e.pointerId) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        const totalDist = Math.hypot(e.clientX - this.gardenPointerState.startX, e.clientY - this.gardenPointerState.startY);
        if (totalDist > 9) {
          this.gardenPointerState.moved = true;
        }

        if (this.gardenPointerState.draggingSelected && this.gardenSelectedItemId) {
          if (this.updateRaycasterFromClient(e.clientX, e.clientY)) {
            const gHits = this.raycaster.intersectObject(this.mansion.garden.groundPlane, false);
            if (gHits.length > 0) {
              const p = gHits[0].point;
              const sx = this.snapGardenCoord(p.x);
              const sz = this.snapGardenCoord(p.z);
              const selected = this.gardenState.items.find((it) => it.id === this.gardenSelectedItemId);
              if (selected && isValidGardenPlacement(sx, sz, selected.catalogId).valid) {
                selected.x = sx;
                selected.z = sz;
                this.mansion.garden.syncItems(this.gardenState.items, this.gardenState.lighting);
                this.mansion.garden.setSelectedId(selected.id);
                const nowMs = performance.now();
                if (!this.soloMode && nowMs - this.lastDragUpdateEmitAt > 75) {
                  this.lastDragUpdateEmitAt = nowMs;
                  this.callbacks.onGardenUpdate?.(selected.id, { x: sx, z: sz });
                }
              }
            }
          }
          return;
        }

        if (this.gardenPointerState.moved || this.gardenPointerState.isRightButton) {
          this.panCamera(dx, dy);
          return;
        }
      }

      // Hover preview in desktop/pointer mode
      if (!this.gardenPointerState && this.updateRaycasterFromClient(e.clientX, e.clientY)) {
        if (this.gardenToolMode === 'place' && this.gardenActiveCatalogId) {
          const gHits = this.raycaster.intersectObject(this.mansion.garden.groundPlane, false);
          if (gHits.length > 0) {
            this.gardenCursorX = this.snapGardenCoord(gHits[0].point.x);
            this.gardenCursorZ = this.snapGardenCoord(gHits[0].point.z);
            this.refreshGardenPreviewVisual();
          }
          this.mansion.garden.setHoveredId(null);
        } else if (this.gardenToolMode === 'select') {
          const hits = this.raycaster.intersectObjects(this.mansion.garden.getHitMeshes(), false);
          const nextHover = hits.length > 0 ? String(hits[0].object.userData?.gardenItemId ?? '') || null : null;
          if (nextHover !== this.gardenHoveredItemId) {
            this.gardenHoveredItemId = nextHover;
            this.mansion.garden.setHoveredId(nextHover);
          }
        }
      }
      return;
    }

    if (this.cameraPointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.panCamera(dx, dy);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.gardenPointerState && this.gardenPointerState.id === e.pointerId) {
      const state = this.gardenPointerState;
      this.gardenPointerState = null;
      try {
        if (this.renderer.domElement.hasPointerCapture?.(e.pointerId)) {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release error
      }

      if (state.draggingSelected && this.gardenSelectedItemId) {
        const selected = this.gardenState.items.find((it) => it.id === this.gardenSelectedItemId);
        if (selected) {
          if (this.soloMode) {
            if (state.moved && state.dragStartSnapshot) {
              this.gardenUndoStack.push(state.dragStartSnapshot);
              if (this.gardenUndoStack.length > 40) this.gardenUndoStack.shift();
              this.gardenRedoStack = [];
              this.emitGardenHistory();
            }
            this.syncGardenState(this.gardenState);
            this.saveSoloGardenToStorage();
          } else {
            this.callbacks.onGardenUpdate?.(selected.id, { x: selected.x, z: selected.z });
          }
          this.audio.playGardenPlace();
        }
        return;
      }

      if (!state.moved && !state.isRightButton && this.gardenEditMode && this.updateRaycasterFromClient(e.clientX, e.clientY)) {
        if (this.gardenToolMode === 'select') {
          const hits = this.raycaster.intersectObjects(this.mansion.garden.getHitMeshes(), false);
          if (hits.length > 0) {
            const hitId = String(hits[0].object.userData?.gardenItemId ?? '');
            if (hitId) {
              this.selectGardenItem(hitId);
              return;
            }
          }
          // If an item is already selected and player taps empty lawn in Select mode, move it there
          if (this.gardenSelectedItemId) {
            const gHits = this.raycaster.intersectObject(this.mansion.garden.groundPlane, false);
            if (gHits.length > 0) {
              const sx = this.snapGardenCoord(gHits[0].point.x);
              const sz = this.snapGardenCoord(gHits[0].point.z);
              this.gardenUpdateItem(this.gardenSelectedItemId, { x: sx, z: sz });
              return;
            }
          }
          this.selectGardenItem(null);
        } else if (this.gardenToolMode === 'place' && this.gardenActiveCatalogId) {
          const gHits = this.raycaster.intersectObject(this.mansion.garden.groundPlane, false);
          if (gHits.length > 0) {
            const sx = this.snapGardenCoord(gHits[0].point.x);
            const sz = this.snapGardenCoord(gHits[0].point.z);
            this.gardenCursorX = sx;
            this.gardenCursorZ = sz;
            this.refreshGardenPreviewVisual();
            this.gardenPlaceItem(this.gardenActiveCatalogId, sx, sz, this.gardenPreviewRotY);
          }
        }
      }
      return;
    }

    if (this.cameraPointerId === e.pointerId) {
      this.cameraPointerId = null;
      try {
        if (this.renderer.domElement.hasPointerCapture?.(e.pointerId)) {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if already released
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.cameraMode !== 'gameplay') return;
    this.zoomCamera(e.deltaY);
  };

  panCamera(dx: number, dy: number): void {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    this.camYaw -= dx * 0.0052 * this.lookSensitivity;
    this.camPitch = THREE.MathUtils.clamp(
      this.camPitch + dy * 0.0038 * this.lookSensitivity,
      0.38,
      1.22
    );
  }

  zoomCamera(deltaY: number): void {
    if (!Number.isFinite(deltaY)) return;
    this.camDist = THREE.MathUtils.clamp(this.camDist + deltaY * 0.015, 13.0, 36.0);
  }

  setLookSensitivity(value: number): void {
    this.lookSensitivity = Math.max(0.4, Math.min(2.2, value));
  }

  setMobileInput(x: number, y: number, sprint: boolean): void {
    const safeX = Number.isFinite(x) ? x : 0;
    const safeY = Number.isFinite(y) ? y : 0;
    const len = Math.hypot(safeX, safeY);
    if (len > 1) {
      this.mobileMove = { x: safeX / len, y: safeY / len, sprint: Boolean(sprint) };
    } else {
      this.mobileMove = { x: safeX, y: safeY, sprint: Boolean(sprint) };
    }
  }

  setBicycleTouchInput(patch: BicycleTouchInput): void {
    if (patch.forward !== undefined) this.bicycleTouch.forward = Boolean(patch.forward);
    if (patch.backward !== undefined) this.bicycleTouch.backward = Boolean(patch.backward);
    if (patch.left !== undefined) this.bicycleTouch.left = Boolean(patch.left);
    if (patch.right !== undefined) this.bicycleTouch.right = Boolean(patch.right);
    if (patch.brake !== undefined) this.bicycleTouch.brake = Boolean(patch.brake);
    if (patch.sprint !== undefined) this.bicycleTouch.sprint = Boolean(patch.sprint);
  }

  private getCurrentBicycleWorldPos(): { x: number; z: number; yaw: number } {
    if (this.isRidingLocal) {
      return { x: this.rideX, z: this.rideZ, yaw: this.rideYaw };
    }
    if (!this.soloMode && this.bicycleServerSync) {
      if (this.bicycleServerSync.mode === 'ridden') {
        return {
          x: this.remoteRideCurr.initialized ? this.remoteRideCurr.x : this.bicycleServerSync.x,
          z: this.remoteRideCurr.initialized ? this.remoteRideCurr.z : this.bicycleServerSync.z,
          yaw: this.remoteRideCurr.initialized ? this.remoteRideCurr.yaw : this.bicycleServerSync.yaw,
        };
      }
      return {
        x: this.bicycleServerSync.x,
        z: this.bicycleServerSync.z,
        yaw: this.bicycleServerSync.yaw,
      };
    }
    return {
      x: this.bicycleParkedPose.x,
      z: this.bicycleParkedPose.z,
      yaw: this.bicycleParkedPose.yaw,
    };
  }

  canMountBicycleNow(): boolean {
    if (this.cameraMode !== 'gameplay' || this.isRidingLocal) return false;
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (!selfActor || selfActor.anim === 'eliminated') return false;
    if (
      !this.soloMode &&
      this.bicycleServerSync?.mode === 'ridden' &&
      this.bicycleServerSync.riderId &&
      this.bicycleServerSync.riderId !== this.selfId
    ) {
      return false;
    }
    const bikePos = this.getCurrentBicycleWorldPos();
    const dist = Math.hypot(this.localX - bikePos.x, this.localZ - bikePos.z);
    return dist <= 3.2;
  }

  mountBicycle(): boolean {
    if (!this.canMountBicycleNow()) return false;
    const bikePos = this.getCurrentBicycleWorldPos();
    const resolved = resolveCircleAABBCollision(bikePos.x, bikePos.z, 0.48, this.closedDoorIds, this.gardenObstacles);
    this.isRidingLocal = true;
    this.rideX = resolved.x;
    this.rideY = 0;
    this.rideZ = resolved.z;
    this.rideYaw = bikePos.yaw;
    this.rideSpeed = 0;
    this.rideSteerAngle = 0;
    this.rideLeanAngle = 0;
    this.velX = 0;
    this.velZ = 0;
    this.localX = this.rideX;
    this.localY = 0;
    this.localZ = this.rideZ;
    this.localYaw = this.rideYaw;
    this.bicycle.setRiderVisible(true);
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (selfActor) {
      selfActor.rig.root.visible = false;
    }
    this.audio.ensureStarted();
    this.audio.playInteract();
    if (!this.soloMode) {
      this.callbacks.onBicycleMountRequest?.();
    }
    this.emitRideStatus(true);
    return true;
  }

  dismountBicycle(): boolean {
    if (!this.isRidingLocal) return false;
    this.isRidingLocal = false;
    this.rideSpeed = 0;
    this.rideSteerAngle = 0;
    this.rideLeanAngle = 0;
    this.clearBicycleTouch();

    // Leave the bicycle parked cleanly at its current mansion location
    const parkedBike = resolveCircleAABBCollision(this.rideX, this.rideZ, 0.48, this.closedDoorIds, this.gardenObstacles);
    this.rideX = parkedBike.x;
    this.rideZ = parkedBike.z;
    this.rideY = 0;
    this.bicycleParkedPose = {
      x: parkedBike.x,
      y: 0,
      z: parkedBike.z,
      yaw: this.rideYaw,
    };
    this.bicycle.setRiderVisible(false);
    this.bicycle.setRiderLabel(null);

    // Step player cleanly onto the adjacent floor beside the bicycle (anti-wall-tunneling stepped resolve)
    const dirX = -Math.cos(this.rideYaw);
    const dirZ = Math.sin(this.rideYaw);
    let resolved = resolveCircleAABBCollision(
      parkedBike.x + dirX * 0.45,
      parkedBike.z + dirZ * 0.45,
      0.42,
      this.closedDoorIds,
      this.gardenObstacles
    );
    resolved = resolveCircleAABBCollision(
      resolved.x + dirX * 0.5,
      resolved.z + dirZ * 0.5,
      0.42,
      this.closedDoorIds,
      this.gardenObstacles
    );
    if (Math.hypot(resolved.x - parkedBike.x, resolved.z - parkedBike.z) < 0.45) {
      // Try opposite side if blocked by a wall
      let alt = resolveCircleAABBCollision(
        parkedBike.x - dirX * 0.45,
        parkedBike.z - dirZ * 0.45,
        0.42,
        this.closedDoorIds,
        this.gardenObstacles
      );
      alt = resolveCircleAABBCollision(
        alt.x - dirX * 0.5,
        alt.z - dirZ * 0.5,
        0.42,
        this.closedDoorIds,
        this.gardenObstacles
      );
      if (Math.hypot(alt.x - parkedBike.x, alt.z - parkedBike.z) > Math.hypot(resolved.x - parkedBike.x, resolved.z - parkedBike.z)) {
        resolved = alt;
      }
    }
    this.localX = resolved.x;
    this.localY = 0;
    this.localZ = resolved.z;
    this.localYaw = this.rideYaw;
    this.velX = 0;
    this.velZ = 0;
    this.localAnim = 'idle';

    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (selfActor) {
      selfActor.rig.root.visible = true;
      selfActor.currentX = this.localX;
      selfActor.currentY = 0;
      selfActor.currentZ = this.localZ;
      selfActor.currentYaw = this.localYaw;
      selfActor.anim = 'idle';
    }

    if (!this.soloMode) {
      this.callbacks.onBicycleDismountRequest?.(this.localX, this.localZ, this.localYaw);
      this.callbacks.onMoveEmit(this.localX, 0, this.localZ, this.localYaw, 'idle');
    }
    this.audio.playInteract();
    this.emitRideStatus(true);
    return true;
  }

  toggleBicycleMount(): boolean {
    if (this.isRidingLocal) return this.dismountBicycle();
    return this.mountBicycle();
  }

  private emitRideStatus(force = false): void {
    if (!this.callbacks.onRideStatusChange) return;
    const canRide = this.canMountBicycleNow();
    const speedKmh = this.isRidingLocal ? Math.round(Math.abs(this.rideSpeed) * 3.6) : 0;
    const riderId = this.isRidingLocal
      ? this.selfId
      : this.bicycleServerSync?.mode === 'ridden'
        ? this.bicycleServerSync.riderId
        : null;
    const selfName = this.selfId ? this.actors.get(this.selfId)?.name ?? null : null;
    const riderName = this.isRidingLocal
      ? selfName
      : this.bicycleServerSync?.mode === 'ridden'
        ? this.bicycleServerSync.riderName
        : null;
    const bikePos = this.getCurrentBicycleWorldPos();
    const key = `${this.isRidingLocal ? 1 : 0}|${canRide ? 1 : 0}|${riderId ?? ''}|${Math.round(bikePos.x * 2)},${Math.round(bikePos.z * 2)}`;
    if (force || key !== this.lastRideStatusKey || Math.abs(speedKmh - this.lastRideEmitKmh) >= 1) {
      this.lastRideStatusKey = key;
      this.lastRideEmitKmh = speedKmh;
      this.callbacks.onRideStatusChange({
        isRiding: this.isRidingLocal,
        canRide,
        speedKmh,
        riderId,
        riderName,
        bikeX: bikePos.x,
        bikeZ: bikePos.z,
      });
    }
  }

  setCameraMode(mode: EngineCameraMode): void {
    const prevMode = this.cameraMode;
    this.cameraMode = mode;
    this.showcaseGroup.visible = mode === 'title' || mode === 'cinematic';
    if (mode !== 'gameplay') {
      if (this.isRidingLocal) {
        this.dismountBicycle();
      }
      if (this.gardenEditMode) {
        this.setGardenEditMode(false);
      }
      this.cameraPointerId = null;
      this.gardenPointerState = null;
      this.mobileMove = { x: 0, y: 0, sprint: false };
      this.clearBicycleTouch();
      this.stopMovement();
    } else if (prevMode !== 'gameplay' && this.selfId && this.actors.has(this.selfId)) {
      this.snapCameraToPlayer();
    }
    if (mode === 'cinematic') {
      this.cinematicIdx = 0;
      this.cinematicTimer = 0;
      this.lastReportedScene = -1;
    }
  }

  /** Enter solo architectural walkthrough (zero fake AI players!) */
  enterSoloWalkthrough(characterId: string, playerName: string): void {
    this.soloMode = true;
    this.isRidingLocal = false;
    this.bicycleDistance = 0;
    this.bicycleParkedPose = {
      x: MANSION_BICYCLE_SPAWN.x,
      y: MANSION_BICYCLE_SPAWN.y,
      z: MANSION_BICYCLE_SPAWN.z,
      yaw: MANSION_BICYCLE_SPAWN.yaw,
    };
    this.rideX = MANSION_BICYCLE_SPAWN.x;
    this.rideY = MANSION_BICYCLE_SPAWN.y;
    this.rideZ = MANSION_BICYCLE_SPAWN.z;
    this.rideYaw = MANSION_BICYCLE_SPAWN.yaw;
    this.bicycle.setRiderVisible(false);
    this.bicycle.setRiderLabel(null);
    this.selfId = 'solo_local';
    this.closedDoorIds.clear();
    this.mansion.kitchen.setState({ ...DEFAULT_KITCHEN_STATE });
    this.mansion.bathroom.setState({ ...DEFAULT_BATHROOM_STATE });
    this.setBathroomActivity('none');
    this.loadSoloGardenFromStorage();
    this.heldKeys.clear();
    this.mobileMove = { x: 0, y: 0, sprint: false };
    this.clearBicycleTouch();
    this.cameraPointerId = null;
    this.gardenPointerState = null;
    this.showcaseGroup.visible = false;
    this.clearActors();

    const char = CHARACTER_BY_ID[characterId] ?? CHARACTERS[0];
    const rig = buildCharacterRig(char, playerName || char.name, this.textures.contactShadow, true);
    this.localX = 0;
    this.localY = 0;
    this.localZ = 14.0;
    this.velX = 0;
    this.velZ = 0;
    this.localAnim = 'idle';
    this.localYaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.88;
    this.camDist = 23.5;
    rig.root.position.set(this.localX, 0, this.localZ);
    rig.root.rotation.y = this.localYaw;
    this.scene.add(rig.root);

    this.actors.set(this.selfId, {
      id: this.selfId,
      characterId: char.id,
      name: playerName || char.name,
      rig,
      currentX: this.localX,
      currentY: 0,
      currentZ: this.localZ,
      currentYaw: this.localYaw,
      targetX: this.localX,
      targetY: 0,
      targetZ: this.localZ,
      targetYaw: this.localYaw,
      anim: 'idle',
      seedOffset: 0,
      deathProgress: 0,
      reportedBody: false,
    });
    this.snapCameraToPlayer();
    this.setCameraMode('gameplay');
    this.emitRideStatus(true);
  }

  exitSoloWalkthrough(): void {
    this.soloMode = false;
    this.isRidingLocal = false;
    if (this.gardenEditMode) this.setGardenEditMode(false);
    this.selfId = null;
    this.bicycleServerSync = null;
    this.bicycleDistance = 0;
    this.bicycleParkedPose = {
      x: MANSION_BICYCLE_SPAWN.x,
      y: MANSION_BICYCLE_SPAWN.y,
      z: MANSION_BICYCLE_SPAWN.z,
      yaw: MANSION_BICYCLE_SPAWN.yaw,
    };
    this.heldKeys.clear();
    this.mobileMove = { x: 0, y: 0, sprint: false };
    this.clearBicycleTouch();
    this.cameraPointerId = null;
    this.gardenPointerState = null;
    this.stopMovement();
    this.clearActors();
    this.bicycle.setRiderVisible(false);
    this.bicycle.setRiderLabel(null);
    this.showcaseGroup.visible = true;
    this.setCameraMode('title');
    this.emitRideStatus(true);
  }

  private clearActors(): void {
    for (const a of this.actors.values()) {
      this.scene.remove(a.rig.root);
      a.rig.dispose();
    }
    this.actors.clear();
  }

  syncBicycle(sync?: BicycleSyncState): void {
    if (!sync || !Number.isFinite(sync.x) || !Number.isFinite(sync.z)) return;
    const mode = sync.mode === 'ridden' ? 'ridden' : 'parked';
    const speedMps = Number.isFinite(sync.speedMps) ? sync.speedMps : 0;

    this.bicycleServerSync = {
      mode,
      riderId: sync.riderId ?? null,
      riderName: sync.riderName ?? null,
      loopProgress: Number.isFinite(sync.loopProgress) ? sync.loopProgress : 0,
      speedMps,
      x: sync.x,
      y: Number.isFinite(sync.y) ? sync.y : 0,
      z: sync.z,
      yaw: Number.isFinite(sync.yaw) ? sync.yaw : MANSION_BICYCLE_SPAWN.yaw,
      steerAngle: sync.steerAngle ?? 0,
      leanAngle: sync.leanAngle ?? 0,
      distance: sync.distance ?? this.bicycleDistance,
      receivedAtPerf: performance.now(),
    };

    if (this.selfId && !this.soloMode) {
      if (this.isRidingLocal && mode === 'ridden' && sync.riderId && sync.riderId !== this.selfId) {
        // Another player holds authority over the bicycle; dismount locally
        this.dismountBicycle();
      } else if (!this.isRidingLocal && mode === 'ridden' && sync.riderId === this.selfId) {
        this.isRidingLocal = true;
        this.rideX = sync.x;
        this.rideY = 0;
        this.rideZ = sync.z;
        this.rideYaw = this.bicycleServerSync.yaw;
      }
    }

    if (mode !== 'ridden') {
      this.remoteRideCurr.initialized = false;
      this.bicycleParkedPose = {
        x: sync.x,
        y: 0,
        z: sync.z,
        yaw: this.bicycleServerSync.yaw,
      };
      if (Number.isFinite(sync.distance)) {
        this.bicycleDistance = Number(sync.distance);
      }
    } else if (!this.remoteRideCurr.initialized) {
      this.remoteRideCurr = {
        x: sync.x,
        y: 0,
        z: sync.z,
        yaw: this.bicycleServerSync.yaw,
        steer: sync.steerAngle ?? 0,
        lean: sync.leanAngle ?? 0,
        initialized: true,
      };
      if (Number.isFinite(sync.distance)) {
        this.bicycleDistance = Number(sync.distance);
      }
    }
  }

  syncRoomState(
    selfId: string,
    players: PublicPlayerState[],
    doors: DoorState[],
    phase: GamePhase,
    knownPlayers: Array<{ playerId: string; faction: Faction }>,
    missionInteractableIds: string[],
    bicycle?: BicycleSyncState,
    kitchen?: KitchenState,
    garden?: GardenState,
    bathroom?: BathroomState,
    eliminatedBodies?: EliminatedBodyInfo[]
  ): void {
    this.soloMode = false;
    this.selfId = selfId;
    if (bicycle) this.syncBicycle(bicycle);
    if (kitchen) this.mansion.kitchen.setState(kitchen);
    if (bathroom) this.syncBathroomState(bathroom);
    if (garden) this.syncGardenState(garden);
    this.missionInteractableIds = new Set(missionInteractableIds);
    this.knownFactions = new Map(knownPlayers.map((k) => [k.playerId, k.faction]));
    const bodyMap = new Map((eliminatedBodies ?? []).map((b) => [b.playerId, b]));

    // Update doors & closed-door collision set
    this.mansion.updateDoors(doors);
    this.closedDoorIds = new Set(doors.filter((d) => !d.isOpen || d.locked).map((d) => d.id));

    // Sync camera mode to game phase
    if (phase === 'cinematic_intro') {
      if (this.cameraMode !== 'cinematic') this.setCameraMode('cinematic');
    } else if (phase === 'meeting') {
      this.setCameraMode('meeting');
    } else if (phase === 'playing' || phase === 'role_reveal') {
      this.setCameraMode('gameplay');
    } else if (phase === 'lobby') {
      this.setCameraMode('title');
    }

    const activeIds = new Set(players.map((p) => p.id));
    for (const [id, actor] of this.actors.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(actor.rig.root);
        actor.rig.dispose();
        this.actors.delete(id);
      }
    }

    players.forEach((p, idx) => {
      const isSelf = p.id === selfId;
      let actor = this.actors.get(p.id);
      if (!actor || actor.characterId !== p.characterId) {
        if (actor) {
          this.scene.remove(actor.rig.root);
          actor.rig.dispose();
        }
        const char = CHARACTER_BY_ID[p.characterId] ?? CHARACTERS[idx % CHARACTERS.length];
        const rig = buildCharacterRig(char, p.name, this.textures.contactShadow, isSelf);
        this.scene.add(rig.root);
        actor = {
          id: p.id,
          characterId: char.id,
          name: p.name,
          rig,
          currentX: p.transform.x,
          currentY: p.transform.y,
          currentZ: p.transform.z,
          currentYaw: p.transform.yaw,
          targetX: p.transform.x,
          targetY: p.transform.y,
          targetZ: p.transform.z,
          targetYaw: p.transform.yaw,
          anim: p.status === 'eliminated' ? 'eliminated' : p.transform.anim,
          seedOffset: idx * 0.65,
          deathProgress: p.status === 'eliminated' ? 1 : 0,
          reportedBody: bodyMap.get(p.id)?.reported ?? false,
        };
        this.actors.set(p.id, actor);
        if (isSelf) {
          this.localX = p.transform.x;
          this.localZ = p.transform.z;
          this.localYaw = p.transform.yaw;
          this.velX = 0;
          this.velZ = 0;
          this.localAnim = 'idle';
          if (phase === 'playing' || phase === 'role_reveal') {
            this.snapCameraToPlayer();
          }
        }
      } else if (!isSelf && p.status !== 'eliminated') {
        actor.targetX = p.transform.x;
        actor.targetY = p.transform.y;
        actor.targetZ = p.transform.z;
        actor.targetYaw = p.transform.yaw;
      }

      const bodyInfo = bodyMap.get(p.id);
      if (phase === 'meeting' && p.status !== 'eliminated') {
        const seat = COUNCIL_SEATS[idx % COUNCIL_SEATS.length];
        actor.currentX = seat.x;
        actor.currentZ = seat.z;
        actor.currentYaw = seat.yaw;
        actor.targetX = seat.x;
        actor.targetZ = seat.z;
        actor.targetYaw = seat.yaw;
        actor.anim = 'sitting';
        actor.deathProgress = 0;
        actor.reportedBody = false;
      } else if (p.status === 'eliminated') {
        if (actor.anim !== 'eliminated') {
          // Newly eliminated: trigger natural fall animation from standing pose
          actor.deathProgress = 0;
        }
        actor.anim = 'eliminated';
        actor.reportedBody = bodyInfo?.reported ?? false;
        if (bodyInfo) {
          actor.currentX = bodyInfo.x;
          actor.currentY = bodyInfo.y;
          actor.currentZ = bodyInfo.z;
          actor.currentYaw = bodyInfo.yaw;
          actor.targetX = bodyInfo.x;
          actor.targetY = bodyInfo.y;
          actor.targetZ = bodyInfo.z;
          actor.targetYaw = bodyInfo.yaw;
        }
      } else {
        actor.deathProgress = 0;
        actor.reportedBody = false;
        if (!isSelf) {
          actor.anim = p.transform.anim;
        }
      }

      const knownFaction = this.knownFactions.get(p.id) ?? null;
      if (actor.anim !== 'eliminated') {
        setRigIntelHighlight(actor.rig, knownFaction, isSelf);
      }
    });
  }

  applyRemoteMove(playerId: string, x: number, y: number, z: number, yaw: number, anim: AnimationState): void {
    if (playerId === this.selfId) return;
    const actor = this.actors.get(playerId);
    if (!actor || this.cameraMode === 'meeting') return;
    actor.targetX = x;
    actor.targetY = y;
    actor.targetZ = z;
    actor.targetYaw = yaw;
    actor.anim = anim;
  }

  updateSingleDoor(door: DoorState): void {
    this.mansion.updateDoors([door]);
    if (!door.isOpen || door.locked) this.closedDoorIds.add(door.id);
    else this.closedDoorIds.delete(door.id);
    this.audio.playDoorToggle(door.isOpen);
  }

  toggleLocalDoorInSolo(doorId: string): void {
    if (!this.soloMode) return;
    const visual = this.mansion.doors.get(doorId);
    if (!visual) return;
    const nextOpen = !visual.targetOpen;
    this.updateSingleDoor({ id: doorId, isOpen: nextOpen, locked: false });
  }

  private isKitchenTargetActive(id: KitchenTargetId): boolean {
    const k = this.mansion.kitchen.state;
    switch (id) {
      case 'kitchen_lights':
        return k.lightsOn;
      case 'kitchen_fridge':
        return k.fridgeOpen;
      case 'kitchen_cabinets':
        return k.cabinetsOpen;
      case 'kitchen_tap':
        return k.tapOn;
      case 'kitchen_stove':
        return k.stoveOn;
      case 'kitchen_microwave':
        return k.microwaveOn;
      case 'kitchen_kettle':
        return k.kettleOn;
      case 'kitchen_toaster':
        return k.toasterOn;
      case 'kitchen_dishwasher':
        return k.dishwasherOn;
      case 'kitchen_purifier':
        return k.purifierOn;
    }
  }

  private playKitchenSfx(targetId: KitchenTargetId, active: boolean): void {
    switch (targetId) {
      case 'kitchen_lights':
        this.audio.playKitchenSwitch(active);
        break;
      case 'kitchen_fridge':
        this.audio.playKitchenFridge(active);
        break;
      case 'kitchen_cabinets':
        this.audio.playKitchenCabinet(active);
        break;
      case 'kitchen_tap':
        this.audio.playKitchenWater(active);
        break;
      case 'kitchen_stove':
        this.audio.playKitchenStove(active);
        break;
      case 'kitchen_microwave':
        this.audio.playKitchenAppliance('microwave', active);
        break;
      case 'kitchen_kettle':
        this.audio.playKitchenAppliance('kettle', active);
        break;
      case 'kitchen_toaster':
        this.audio.playKitchenAppliance('toaster', active);
        break;
      case 'kitchen_dishwasher':
        this.audio.playKitchenAppliance('dishwasher', active);
        break;
      case 'kitchen_purifier':
        this.audio.playKitchenAppliance('purifier', active);
        break;
    }
  }

  toggleLocalKitchenInSolo(targetId: KitchenTargetId): boolean {
    const res = this.mansion.kitchen.toggleTarget(targetId);
    this.playKitchenSfx(res.targetId, res.active);
    this.detectNearby();
    return res.active;
  }

  syncKitchenState(kitchen: KitchenState, targetId?: KitchenTargetId, playSfx = false): void {
    this.mansion.kitchen.setState(kitchen);
    if (playSfx && targetId) {
      this.playKitchenSfx(targetId, this.isKitchenTargetActive(targetId));
    }
    this.detectNearby();
  }

  // ==================== INTERACTIVE BATHROOM SYSTEM (SOLO + MULTIPLAYER SYNC) ====================

  private setBathroomActivity(next: BathroomActivity): void {
    if (this.bathroomActivity === next) return;
    this.bathroomActivity = next;
    this.callbacks.onBathroomActivityChange?.(next);
  }

  getBathroomActivity(): BathroomActivity {
    return this.bathroomActivity;
  }

  private applyBathroomPose(next: BathroomActivity): void {
    const prev = this.bathroomActivity;
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (next === 'tub') {
      this.localX = BATHROOM_POSES.tubSit.x;
      this.localY = BATHROOM_POSES.tubSit.y;
      this.localZ = BATHROOM_POSES.tubSit.z;
      this.localYaw = BATHROOM_POSES.tubSit.yaw;
      this.velX = 0;
      this.velZ = 0;
      this.localAnim = 'sitting';
    } else if (next === 'shower') {
      this.localX = BATHROOM_POSES.showerStand.x;
      this.localY = BATHROOM_POSES.showerStand.y;
      this.localZ = BATHROOM_POSES.showerStand.z;
      this.localYaw = BATHROOM_POSES.showerStand.yaw;
      this.velX = 0;
      this.velZ = 0;
      this.localAnim = 'idle';
    } else if (prev === 'tub') {
      const exit = resolveCircleAABBCollision(
        BATHROOM_POSES.tubExit.x,
        BATHROOM_POSES.tubExit.z,
        0.42,
        this.closedDoorIds,
        this.gardenObstacles
      );
      this.localX = exit.x;
      this.localY = 0;
      this.localZ = exit.z;
      this.localYaw = BATHROOM_POSES.tubExit.yaw;
      this.velX = 0;
      this.velZ = 0;
      this.localAnim = 'idle';
    } else if (prev === 'shower') {
      const exit = resolveCircleAABBCollision(
        BATHROOM_POSES.showerExit.x,
        BATHROOM_POSES.showerExit.z,
        0.42,
        this.closedDoorIds,
        this.gardenObstacles
      );
      this.localX = exit.x;
      this.localY = 0;
      this.localZ = exit.z;
      this.localYaw = BATHROOM_POSES.showerExit.yaw;
      this.velX = 0;
      this.velZ = 0;
      this.localAnim = 'idle';
    }

    if (selfActor) {
      selfActor.currentX = this.localX;
      selfActor.currentY = this.localY;
      selfActor.currentZ = this.localZ;
      selfActor.currentYaw = this.localYaw;
      selfActor.anim = this.localAnim;
    }
    this.setBathroomActivity(next);
    if (!this.soloMode) {
      this.callbacks.onMoveEmit(this.localX, this.localY, this.localZ, this.localYaw, this.localAnim);
    }
  }

  private isBathroomTargetActive(id: BathroomTargetId): boolean {
    const b = this.mansion.bathroom.state;
    switch (id) {
      case 'bathroom_lights':
        return b.lightsOn;
      case 'bathroom_tub':
        return Boolean(b.tubOccupantId && b.tubOccupantId === this.selfId);
      case 'bathroom_tub_water':
        return b.tubWaterOn;
      case 'bathroom_shower':
        return Boolean(b.showerOccupantId && b.showerOccupantId === this.selfId);
      case 'bathroom_shower_water':
        return b.showerWaterOn;
      case 'bathroom_sink':
        return b.sinkTapOn;
      case 'bathroom_toilet':
        return false;
    }
  }

  private playBathroomSfx(targetId: BathroomTargetId, active: boolean): void {
    switch (targetId) {
      case 'bathroom_lights':
        this.audio.playBathroomSwitch(active);
        break;
      case 'bathroom_tub_water':
        this.audio.playBathroomWater(active, 'tub');
        break;
      case 'bathroom_shower_water':
        this.audio.playBathroomWater(active, 'shower');
        break;
      case 'bathroom_sink':
        this.audio.playBathroomWater(active, 'sink');
        break;
      case 'bathroom_toilet':
        this.audio.playBathroomFlush();
        break;
      case 'bathroom_tub':
        this.audio.playBathroomWater(active, 'tub');
        break;
      case 'bathroom_shower':
        this.audio.playBathroomWater(active, 'shower');
        break;
    }
  }

  toggleLocalBathroomInSolo(targetId: BathroomTargetId): boolean {
    const res = this.mansion.bathroom.toggleTarget(targetId);
    if (targetId === 'bathroom_tub') {
      if (res.active) {
        this.mansion.bathroom.setState({ tubOccupantId: this.selfId || 'solo_local' });
        this.applyBathroomPose('tub');
      } else {
        this.mansion.bathroom.setState({ tubOccupantId: null });
        this.applyBathroomPose('none');
      }
    } else if (targetId === 'bathroom_shower') {
      if (res.active) {
        this.mansion.bathroom.setState({ showerOccupantId: this.selfId || 'solo_local' });
        this.applyBathroomPose('shower');
      } else {
        this.mansion.bathroom.setState({ showerOccupantId: null });
        this.applyBathroomPose('none');
      }
    }
    this.playBathroomSfx(res.targetId, res.active);
    this.detectNearby();
    return res.active;
  }

  exitBathroomActivity(): void {
    if (this.bathroomActivity === 'none') return;
    const prev = this.bathroomActivity;
    const targetId: BathroomTargetId = prev === 'tub' ? 'bathroom_tub' : 'bathroom_shower';
    if (this.soloMode) {
      if (prev === 'tub') this.mansion.bathroom.setState({ tubOccupantId: null });
      else this.mansion.bathroom.setState({ showerOccupantId: null });
      this.applyBathroomPose('none');
      this.audio.playBathroomWater(false, prev);
      this.detectNearby();
    } else {
      this.applyBathroomPose('none');
      this.callbacks.onBathroomExitRequest?.(targetId);
    }
  }

  syncBathroomState(
    bathroom: BathroomState,
    targetId?: BathroomTargetId,
    _actorId?: string,
    playSfx = false
  ): void {
    this.mansion.bathroom.setState(bathroom);
    const desiredActivity: BathroomActivity =
      this.selfId && bathroom.tubOccupantId === this.selfId
        ? 'tub'
        : this.selfId && bathroom.showerOccupantId === this.selfId
          ? 'shower'
          : 'none';
    if (desiredActivity !== this.bathroomActivity) {
      this.applyBathroomPose(desiredActivity);
    }
    if (playSfx && targetId) {
      const active =
        targetId === 'bathroom_toilet' ? true : this.isBathroomTargetActive(targetId);
      this.playBathroomSfx(targetId, active);
    }
    this.detectNearby();
  }

  // ==================== GARDEN MAKEOVER SYSTEM (SOLO + MULTIPLAYER SYNC) ====================

  private rebuildGardenObstacles(): void {
    const obs: CircleObstacle[] = [];
    for (const item of this.gardenState.items) {
      const spec = GARDEN_CATALOG_BY_ID[item.catalogId];
      if (spec && spec.collisionRadius > 0) {
        obs.push({
          x: item.x,
          z: item.z,
          radius: spec.collisionRadius * (item.scale || 1),
        });
      }
    }
    this.gardenObstacles = obs;
  }

  private emitGardenHistory(): void {
    this.callbacks.onGardenHistoryChange?.(this.gardenUndoStack.length > 0, this.gardenRedoStack.length > 0);
  }

  private pushSoloGardenUndo(): void {
    this.gardenUndoStack.push(this.gardenState.items.map((it) => ({ ...it })));
    if (this.gardenUndoStack.length > 40) {
      this.gardenUndoStack.shift();
    }
    this.gardenRedoStack = [];
    this.emitGardenHistory();
  }

  private saveSoloGardenToStorage(): void {
    if (!this.soloMode) return;
    try {
      localStorage.setItem('orbit_mafia_solo_garden_v2', JSON.stringify(this.gardenState));
    } catch {
      // Ignore storage quota errors
    }
  }

  private loadSoloGardenFromStorage(): void {
    try {
      const raw = localStorage.getItem('orbit_mafia_solo_garden_v2');
      if (raw) {
        const parsed = JSON.parse(raw) as GardenState;
        if (parsed && Array.isArray(parsed.items) && Array.isArray(parsed.jobs)) {
          this.gardenUndoStack = [];
          this.gardenRedoStack = [];
          this.emitGardenHistory();
          this.syncGardenState(parsed);
          return;
        }
      }
    } catch {
      // Fall back to completely empty garden
    }
    this.gardenUndoStack = [];
    this.gardenRedoStack = [];
    this.emitGardenHistory();
    this.syncGardenState(createDefaultGardenState('blank_lawn'));
  }

  private advanceLocalGardenJobs(category: GardenPlacedItem['category']): void {
    for (const jp of this.gardenState.jobs) {
      if (jp.status === 'completed') continue;
      const def = GARDEN_JOB_DEFS.find((d) => d.id === jp.jobId);
      if (!def) continue;
      if (def.categories.length === 0 || def.categories.includes(category)) {
        if (jp.status === 'available') jp.status = 'active';
        jp.currentCount = Math.min(def.targetCount, jp.currentCount + 1);
        if (jp.currentCount >= def.targetCount) {
          jp.status = 'completed';
          jp.completedAt = Date.now();
          this.audio.playMissionComplete();
          this.callbacks.onGardenToast?.(
            'Garden Job Complete!',
            `${def.title} ready to claim (+${def.rewardPoints} pts).`,
            'info'
          );
        }
      }
    }
  }

  syncGardenState(garden: GardenState): void {
    this.gardenState = {
      lighting: garden.lighting,
      layoutPresetId: garden.layoutPresetId,
      activeLayoutName: garden.activeLayoutName,
      items: garden.items.map((i) => ({ ...i })),
      jobs: garden.jobs.map((j) => ({ ...j })),
      points: garden.points ?? 0,
      badges: [...(garden.badges ?? [])],
      savedDesigns: (garden.savedDesigns ?? []).map((d) => ({
        ...d,
        items: d.items.map((it) => ({ ...it })),
      })),
    };
    this.rebuildGardenObstacles();
    this.mansion.garden.syncItems(this.gardenState.items, this.gardenState.lighting);
    this.mansion.setOutdoorLighting(this.gardenState.lighting);
    if (this.gardenSelectedItemId && !this.gardenState.items.some((i) => i.id === this.gardenSelectedItemId)) {
      this.gardenSelectedItemId = null;
      this.mansion.garden.setSelectedId(null);
      this.callbacks.onGardenSelectionChange?.(null);
    }
    this.callbacks.onGardenStateChange?.(this.gardenState);
  }

  getGardenState(): GardenState {
    return this.gardenState;
  }

  isGardenEditMode(): boolean {
    return this.gardenEditMode;
  }

  setGardenEditMode(enabled: boolean): void {
    if (this.gardenEditMode === enabled) return;
    if (enabled && this.isRidingLocal) {
      this.dismountBicycle();
    }
    this.gardenEditMode = enabled;
    this.gardenPointerState = null;
    this.mansion.garden.setEditMode(enabled);
    if (enabled) {
      this.stopMovement();
      this.gardenFocusOverride = this.currentRoom === 'garden' ? null : { x: 0, z: 22.2 };
      if (this.camDist < 22) this.camDist = 24;
      this.refreshGardenPreviewVisual();
    } else {
      this.gardenFocusOverride = null;
      this.gardenSelectedItemId = null;
      this.gardenHoveredItemId = null;
      this.mansion.garden.setPreview(null, 0, 0, 0, false);
      this.mansion.garden.setSelectedId(null);
      this.mansion.garden.setHoveredId(null);
      this.callbacks.onGardenSelectionChange?.(null);
    }
    this.callbacks.onGardenEditModeChange?.(enabled);
    this.detectNearby();
  }

  focusGardenPoint(x: number, z: number): void {
    this.gardenFocusOverride = { x, z };
    this.camDist = Math.max(18, Math.min(27, this.camDist));
  }

  setGardenTool(tool: 'place' | 'select', catalogId?: string | null): void {
    this.gardenToolMode = tool;
    if (catalogId !== undefined) {
      this.gardenActiveCatalogId = catalogId;
    }
    if (tool === 'place') {
      this.gardenSelectedItemId = null;
      this.mansion.garden.setSelectedId(null);
      this.callbacks.onGardenSelectionChange?.(null);
      this.refreshGardenPreviewVisual();
    } else {
      this.mansion.garden.setPreview(null, 0, 0, 0, false);
    }
    this.callbacks.onGardenToolChange?.(this.gardenToolMode, this.gardenActiveCatalogId);
  }

  selectGardenItem(itemId: string | null): void {
    this.gardenSelectedItemId = itemId;
    this.mansion.garden.setSelectedId(itemId);
    this.callbacks.onGardenSelectionChange?.(itemId);
    if (itemId) {
      this.audio.playInteract();
    }
  }

  gardenPlaceItem(catalogId: string, x: number, z: number, rotY = this.gardenPreviewRotY, scale = this.gardenPreviewScale): void {
    const check = isValidGardenPlacement(x, z, catalogId);
    if (!check.valid) {
      this.callbacks.onGardenToast?.('Cannot Place Here', check.reason || 'Choose an open lawn spot.', 'warning');
      return;
    }
    const safeScale = Math.max(0.5, Math.min(1.8, scale));
    this.audio.playGardenPlace();
    if (this.soloMode) {
      const spec = GARDEN_CATALOG_BY_ID[catalogId];
      if (!spec) return;
      this.pushSoloGardenUndo();
      const newItem: GardenPlacedItem = {
        id: `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        catalogId,
        category: spec.category,
        x: Number(x.toFixed(2)),
        z: Number(z.toFixed(2)),
        rotY: Number(rotY.toFixed(3)),
        scale: Number(safeScale.toFixed(2)),
        placedBy: 'Architect',
        updatedAt: Date.now(),
      };
      this.gardenState.items.push(newItem);
      this.advanceLocalGardenJobs(spec.category);
      this.syncGardenState(this.gardenState);
      this.saveSoloGardenToStorage();
    } else {
      this.callbacks.onGardenPlace?.(
        catalogId,
        Number(x.toFixed(2)),
        Number(z.toFixed(2)),
        Number(rotY.toFixed(3)),
        Number(safeScale.toFixed(2))
      );
    }
  }

  gardenUpdateItem(
    itemId: string,
    patch: { x?: number; z?: number; rotY?: number; scale?: number }
  ): void {
    const existing = this.gardenState.items.find((i) => i.id === itemId);
    if (!existing) return;
    if (patch.x !== undefined && patch.z !== undefined) {
      const check = isValidGardenPlacement(patch.x, patch.z, existing.catalogId);
      if (!check.valid) {
        this.callbacks.onGardenToast?.('Invalid Spot', check.reason || 'Keep objects inside the garden.', 'warning');
        return;
      }
    }
    if (this.soloMode) {
      this.pushSoloGardenUndo();
      if (patch.x !== undefined) existing.x = Number(patch.x.toFixed(2));
      if (patch.z !== undefined) existing.z = Number(patch.z.toFixed(2));
      if (patch.rotY !== undefined) existing.rotY = Number(patch.rotY.toFixed(3));
      if (patch.scale !== undefined) existing.scale = Number(Math.max(0.5, Math.min(1.8, patch.scale)).toFixed(2));
      existing.updatedAt = Date.now();
      this.syncGardenState(this.gardenState);
      this.saveSoloGardenToStorage();
    } else {
      this.callbacks.onGardenUpdate?.(itemId, patch);
    }
  }

  getGardenPreviewScale(): number {
    return this.gardenPreviewScale;
  }

  setGardenPreviewOrSelectedScale(nextScale: number): void {
    const safe = Number(Math.max(0.5, Math.min(1.8, nextScale)).toFixed(2));
    if (this.gardenSelectedItemId) {
      this.gardenUpdateItem(this.gardenSelectedItemId, { scale: safe });
    } else {
      this.gardenPreviewScale = safe;
      this.refreshGardenPreviewVisual();
    }
  }

  rotateGardenPreviewOrSelected(deltaRad = Math.PI / 4): void {
    this.audio.playGardenRotate();
    if (this.gardenSelectedItemId) {
      const item = this.gardenState.items.find((i) => i.id === this.gardenSelectedItemId);
      if (item) {
        this.gardenUpdateItem(item.id, { rotY: item.rotY + deltaRad });
        return;
      }
    }
    this.gardenPreviewRotY = (this.gardenPreviewRotY + deltaRad) % (Math.PI * 2);
    this.refreshGardenPreviewVisual();
  }

  deleteGardenSelected(): void {
    if (!this.gardenSelectedItemId) return;
    const id = this.gardenSelectedItemId;
    this.audio.playGardenRemove();
    if (this.soloMode) {
      this.pushSoloGardenUndo();
      this.gardenState.items = this.gardenState.items.filter((i) => i.id !== id);
      this.gardenSelectedItemId = null;
      this.mansion.garden.setSelectedId(null);
      this.callbacks.onGardenSelectionChange?.(null);
      this.syncGardenState(this.gardenState);
      this.saveSoloGardenToStorage();
    } else {
      this.callbacks.onGardenRemove?.(id);
    }
  }

  gardenUndo(): void {
    if (this.soloMode) {
      const prev = this.gardenUndoStack.pop();
      if (!prev) return;
      this.gardenRedoStack.push(this.gardenState.items.map((it) => ({ ...it })));
      this.gardenState.items = prev.map((it) => ({ ...it }));
      this.audio.playGardenRotate();
      this.emitGardenHistory();
      this.syncGardenState(this.gardenState);
      this.saveSoloGardenToStorage();
    } else {
      this.callbacks.onGardenUndo?.();
    }
  }

  gardenRedo(): void {
    if (this.soloMode) {
      const next = this.gardenRedoStack.pop();
      if (!next) return;
      this.gardenUndoStack.push(this.gardenState.items.map((it) => ({ ...it })));
      this.gardenState.items = next.map((it) => ({ ...it }));
      this.audio.playGardenPlace();
      this.emitGardenHistory();
      this.syncGardenState(this.gardenState);
      this.saveSoloGardenToStorage();
    } else {
      this.callbacks.onGardenRedo?.();
    }
  }

  gardenClearAll(): void {
    this.audio.playGardenRemove();
    if (this.soloMode) {
      if (this.gardenState.items.length > 0) {
        this.pushSoloGardenUndo();
      }
      this.gardenState.items = [];
      this.gardenState.layoutPresetId = 'blank_lawn';
      this.gardenState.activeLayoutName = 'Empty Garden Canvas';
      this.gardenSelectedItemId = null;
      this.mansion.garden.setSelectedId(null);
      this.callbacks.onGardenSelectionChange?.(null);
      this.syncGardenState(this.gardenState);
      this.saveSoloGardenToStorage();
      this.callbacks.onGardenToast?.('Garden Cleared', 'You now have a fresh empty lawn.', 'info');
    } else {
      this.callbacks.onGardenClear?.();
    }
  }

  gardenSetLighting(lighting: GardenTimeOfDay): void {
    this.audio.playKitchenSwitch(lighting !== 'night');
    if (this.soloMode) {
      this.gardenState.lighting = lighting;
      this.syncGardenState(this.gardenState);
      this.saveSoloGardenToStorage();
    } else {
      this.callbacks.onGardenSetLighting?.(lighting);
    }
  }

  gardenApplyLayout(presetId: GardenLayoutPresetId): void {
    this.audio.playGardenPlace();
    if (this.soloMode) {
      if (this.gardenState.items.length > 0) {
        this.pushSoloGardenUndo();
      }
      const preset = getPresetGardenItems(presetId);
      this.gardenState.layoutPresetId = presetId;
      this.gardenState.activeLayoutName = preset.name;
      this.gardenState.lighting = preset.lighting;
      this.gardenState.items = preset.items;
      this.gardenSelectedItemId = null;
      this.syncGardenState(this.gardenState);
      this.saveSoloGardenToStorage();
    } else {
      this.callbacks.onGardenApplyLayout?.(presetId);
    }
  }

  gardenSaveDesign(name: string): void {
    const clean = name.trim().slice(0, 32) || `Garden ${this.gardenState.savedDesigns.length + 1}`;
    this.audio.playMissionComplete();
    if (this.soloMode) {
      const saved: GardenSavedDesign = {
        id: `sav_${Date.now().toString(36)}`,
        name: clean,
        savedBy: 'Architect',
        savedAt: Date.now(),
        lighting: this.gardenState.lighting,
        items: this.gardenState.items.map((it) => ({ ...it })),
      };
      this.gardenState.activeLayoutName = clean;
      this.gardenState.savedDesigns = [saved, ...this.gardenState.savedDesigns].slice(0, 12);
      this.syncGardenState(this.gardenState);
      this.saveSoloGardenToStorage();
      this.callbacks.onGardenToast?.('Garden Saved', `"${clean}" saved and will restore automatically.`, 'info');
    } else {
      this.callbacks.onGardenSaveDesign?.(clean);
    }
  }

  gardenLoadDesign(designId: string): void {
    this.audio.playGardenPlace();
    if (this.soloMode) {
      const found = this.gardenState.savedDesigns.find((d) => d.id === designId);
      if (!found) return;
      this.pushSoloGardenUndo();
      this.gardenState.lighting = found.lighting;
      this.gardenState.activeLayoutName = found.name;
      this.gardenState.items = found.items.map((it) => ({ ...it }));
      this.syncGardenState(this.gardenState);
      this.saveSoloGardenToStorage();
      this.callbacks.onGardenToast?.('Design Loaded', `Restored "${found.name}".`, 'info');
    } else {
      this.callbacks.onGardenLoadDesign?.(designId);
    }
  }

  gardenAcceptJob(jobId: string): void {
    const def = GARDEN_JOB_DEFS.find((d) => d.id === jobId);
    if (def) {
      this.focusGardenPoint(def.focusPoint.x, def.focusPoint.z);
    }
    this.audio.playInteract();
    if (this.soloMode) {
      const jp = this.gardenState.jobs.find((j) => j.jobId === jobId);
      if (jp && jp.status === 'available') {
        jp.status = 'active';
        this.syncGardenState(this.gardenState);
        this.saveSoloGardenToStorage();
      }
    } else {
      this.callbacks.onGardenJobAccept?.(jobId);
    }
  }

  gardenClaimJob(jobId: string): void {
    if (this.soloMode) {
      const jp = this.gardenState.jobs.find((j) => j.jobId === jobId);
      const def = GARDEN_JOB_DEFS.find((d) => d.id === jobId);
      if (jp && def && jp.status === 'completed' && !jp.claimed) {
        jp.claimed = true;
        this.gardenState.points += def.rewardPoints;
        if (!this.gardenState.badges.includes(def.badgeTitle)) {
          this.gardenState.badges.push(def.badgeTitle);
        }
        this.audio.playVictory(true);
        this.syncGardenState(this.gardenState);
        this.saveSoloGardenToStorage();
        this.callbacks.onGardenToast?.(
          'Reward Claimed!',
          `+${def.rewardPoints} pts · Unlocked "${def.badgeTitle}" badge.`,
          'info'
        );
      }
    } else {
      this.callbacks.onGardenJobClaim?.(jobId);
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = document.hidden ? 0 : Math.min(rawDt, 0.05);
    this.elapsed += dt;

    this.mansion.animate(this.elapsed, dt);

    if (this.cameraMode === 'title') {
      // Showcase full illuminated obsidian-gold cutaway diorama from dramatic overhead angle
      const phase = this.elapsed * 0.12;
      const sway = Math.sin(phase);
      this._v1.set(sway * 8, 41 + Math.cos(phase * 0.7) * 2.0, 35 + Math.cos(phase) * 2.5);
      this._v2.set(0, 0.0, -1.5);
      this.camPosCurrent.lerp(this._v1, 1 - Math.exp(-2.0 * dt));
      this.camLookCurrent.lerp(this._v2, 1 - Math.exp(-2.0 * dt));
      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camLookCurrent);
    } else if (this.cameraMode === 'cinematic') {
      this.updateCinematic(dt);
    } else if (this.cameraMode === 'meeting') {
      const a = this.elapsed * 0.16;
      this._v1.set(Math.sin(a) * 6.5, 16.5, -5.5 + Math.cos(a) * 2.2);
      this._v2.set(0, 0.6, -16.0);
      this.camPosCurrent.lerp(this._v1, 1 - Math.exp(-3.0 * dt));
      this.camLookCurrent.lerp(this._v2, 1 - Math.exp(-3.0 * dt));
      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camLookCurrent);
    } else {
      this.updateGameplay(dt, now);
    }

    const activeRiderId = this.isRidingLocal
      ? this.selfId
      : this.bicycleServerSync?.mode === 'ridden'
        ? this.bicycleServerSync.riderId
        : null;

    // Animate all character rigs (keep fallen bodies visible, hide standing rig only while riding bicycle)
    this.actors.forEach((actor) => {
      if (actor.anim === 'eliminated') {
        actor.deathProgress = Math.min(1, actor.deathProgress + dt * 1.15);
      } else if (actor.id !== this.selfId) {
        actor.currentX = THREE.MathUtils.damp(actor.currentX, actor.targetX, 10, dt);
        actor.currentY = THREE.MathUtils.damp(actor.currentY, actor.targetY, 10, dt);
        actor.currentZ = THREE.MathUtils.damp(actor.currentZ, actor.targetZ, 10, dt);
        const dyaw = Math.atan2(Math.sin(actor.targetYaw - actor.currentYaw), Math.cos(actor.targetYaw - actor.currentYaw));
        actor.currentYaw += dyaw * Math.min(1, dt * 10);
      }
      actor.rig.root.position.set(actor.currentX, actor.currentY, actor.currentZ);
      actor.rig.root.rotation.y = actor.currentYaw;
      animateCharacterRig(
        actor.rig,
        actor.anim,
        this.elapsed,
        actor.seedOffset,
        actor.deathProgress,
        actor.reportedBody
      );
      if (actor.anim !== 'eliminated') {
        actor.rig.root.visible = !(activeRiderId && actor.id === activeRiderId);
      }
    });

    if (this.showcaseGroup.visible) {
      this.showcaseRigs.forEach((r, idx) => animateCharacterRig(r, 'sitting', this.elapsed, idx * 0.8));
    }

    // Update bicycle transform & cyclist pedaling/steering animation (player-driven OR parked inside mansion)
    if (this.isRidingLocal) {
      const selfName = this.selfId ? this.actors.get(this.selfId)?.name ?? 'You' : 'You';
      this.bicycle.setRiderVisible(true);
      this.bicycle.setRiderLabel(selfName, true);
      this.bicycle.root.position.set(this.rideX, 0, this.rideZ);
      this.bicycle.root.rotation.y = this.rideYaw;
      this.bicycle.updateAnimation(this.bicycleDistance, this.rideSteerAngle, this.rideLeanAngle, this.elapsed);
    } else if (this.bicycleServerSync?.mode === 'ridden' && !this.soloMode) {
      const sync = this.bicycleServerSync;
      this.remoteRideCurr.x = THREE.MathUtils.damp(this.remoteRideCurr.x, sync.x, 12, dt);
      this.remoteRideCurr.y = 0;
      this.remoteRideCurr.z = THREE.MathUtils.damp(this.remoteRideCurr.z, sync.z, 12, dt);
      const dy = Math.atan2(Math.sin(sync.yaw - this.remoteRideCurr.yaw), Math.cos(sync.yaw - this.remoteRideCurr.yaw));
      this.remoteRideCurr.yaw += dy * Math.min(1, dt * 12);
      this.remoteRideCurr.steer = THREE.MathUtils.damp(this.remoteRideCurr.steer, sync.steerAngle, 12, dt);
      this.remoteRideCurr.lean = THREE.MathUtils.damp(this.remoteRideCurr.lean, sync.leanAngle, 12, dt);
      this.bicycleDistance += sync.speedMps * dt;
      if (Math.abs(sync.distance - this.bicycleDistance) > 2.0) {
        this.bicycleDistance = THREE.MathUtils.damp(this.bicycleDistance, sync.distance, 6, dt);
      }
      this.bicycle.setRiderVisible(true);
      this.bicycle.setRiderLabel(sync.riderName, false);
      this.bicycle.root.position.set(this.remoteRideCurr.x, 0, this.remoteRideCurr.z);
      this.bicycle.root.rotation.y = this.remoteRideCurr.yaw;
      this.bicycle.updateAnimation(
        this.bicycleDistance,
        this.remoteRideCurr.steer,
        this.remoteRideCurr.lean,
        this.elapsed
      );
    } else {
      this.bicycle.setRiderVisible(false);
      this.bicycle.setRiderLabel(null);
      const px = this.bicycleParkedPose.x;
      const pz = this.bicycleParkedPose.z;
      const pyaw = this.bicycleParkedPose.yaw;
      this.bicycle.root.position.set(px, 0, pz);
      this.bicycle.root.rotation.y = pyaw;
      this.bicycle.updateAnimation(this.bicycleDistance, 0, 0, this.elapsed);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateCinematic(dt: number): void {
    const s = CINEMATIC_SCENES[this.cinematicIdx];
    if (!s) {
      this.callbacks.onCinematicDone();
      return;
    }
    if (this.lastReportedScene !== this.cinematicIdx) {
      this.lastReportedScene = this.cinematicIdx;
      this.callbacks.onCinematicScene(this.cinematicIdx, `${s.title}|${s.subtitle}`);
    }
    this.cinematicTimer += dt;
    const u = Math.min(1, this.cinematicTimer / s.duration);
    const ease = u * u * (3 - 2 * u);

    this.camera.position.set(
      THREE.MathUtils.lerp(s.from[0], s.to[0], ease),
      THREE.MathUtils.lerp(s.from[1], s.to[1], ease),
      THREE.MathUtils.lerp(s.from[2], s.to[2], ease)
    );
    this.camera.lookAt(s.lookAt[0], s.lookAt[1], s.lookAt[2]);

    if (this.cinematicTimer >= s.duration) {
      this.cinematicTimer = 0;
      this.cinematicIdx += 1;
      if (this.cinematicIdx >= CINEMATIC_SCENES.length) {
        this.callbacks.onCinematicDone();
      }
    }
  }

  private updateGameplay(dt: number, now: number): void {
    const selfActor = this.selfId ? this.actors.get(this.selfId) : undefined;
    if (!selfActor || selfActor.anim === 'eliminated') {
      this.velX = 0;
      this.velZ = 0;
      if (this.isRidingLocal) this.dismountBicycle();
      return;
    }

    if (this.isRidingLocal) {
      this.updateBicycleRidingGameplay(selfActor, dt, now);
    } else {
      this.updateOnFootGameplay(selfActor, dt, now);
    }

    // Room zone change notification
    const room = getRoomAt(this.localX, this.localZ);
    if (room !== this.currentRoom) {
      this.currentRoom = room;
      this.callbacks.onRoomChange(room);
    }

    // Live minimap pose callback (~12 Hz)
    if (this.callbacks.onPlayerPose && now - this.lastPoseEmitTime > 85) {
      this.lastPoseEmitTime = now;
      this.callbacks.onPlayerPose(this.localX, this.localZ, this.localYaw);
    }

    // Smooth camera tracking (glides over garden overview when Garden Makeover mode is focused)
    const camAnchorX = this.gardenEditMode && this.gardenFocusOverride ? this.gardenFocusOverride.x : this.localX;
    const camAnchorY = this.gardenEditMode && this.gardenFocusOverride ? 0 : this.localY;
    const camAnchorZ = this.gardenEditMode && this.gardenFocusOverride ? this.gardenFocusOverride.z : this.localZ;

    const desiredCamX = camAnchorX - Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    const desiredCamY = camAnchorY + 1.2 + Math.sin(this.camPitch) * this.camDist;
    const desiredCamZ = camAnchorZ - Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;

    this._v1.set(desiredCamX, desiredCamY, desiredCamZ);
    this._v2.set(camAnchorX, camAnchorY + 0.85, camAnchorZ);
    this.camPosCurrent.lerp(this._v1, 1 - Math.exp(-9.0 * dt));
    this.camLookCurrent.lerp(this._v2, 1 - Math.exp(-12.0 * dt));
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    this.emitRideStatus();
    this.detectNearby();
  }

  private updateBicycleRidingGameplay(selfActor: ActorState, dt: number, now: number): void {
    // Combine PC (WASD + Arrows + Space + Shift) and Mobile (Joystick + Forward/Backward/Brake/Boost)
    let throttle = 0;
    let steerInput = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') || this.bicycleTouch.forward) throttle += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') || this.bicycleTouch.backward) throttle -= 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft') || this.bicycleTouch.left) steerInput += 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight') || this.bicycleTouch.right) steerInput -= 1;

    if (Math.abs(this.mobileMove.x) > 0.06 || Math.abs(this.mobileMove.y) > 0.06) {
      steerInput -= this.mobileMove.x;
      if (!this.bicycleTouch.forward && !this.bicycleTouch.backward) {
        throttle -= this.mobileMove.y;
      }
    }

    throttle = THREE.MathUtils.clamp(throttle, -1, 1);
    steerInput = THREE.MathUtils.clamp(steerInput, -1, 1);

    const brakeHeld = this.heldKeys.has('Space') || this.bicycleTouch.brake;
    const sprintHeld =
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight') ||
      this.mobileMove.sprint ||
      this.bicycleTouch.sprint;

    if (brakeHeld) {
      this.rideSpeed = THREE.MathUtils.damp(this.rideSpeed, 0, 14, dt);
      if (Math.abs(this.rideSpeed) < 0.08) this.rideSpeed = 0;
    } else if (throttle > 0.04) {
      const targetSpeed = (sprintHeld ? 10.4 : 7.2) * throttle;
      this.rideSpeed = THREE.MathUtils.damp(this.rideSpeed, targetSpeed, 4.8, dt);
    } else if (throttle < -0.04) {
      const targetSpeed = 3.8 * throttle;
      this.rideSpeed = THREE.MathUtils.damp(this.rideSpeed, targetSpeed, 6.2, dt);
    } else {
      this.rideSpeed = THREE.MathUtils.damp(this.rideSpeed, 0, 2.4, dt);
      if (Math.abs(this.rideSpeed) < 0.04) this.rideSpeed = 0;
    }

    const targetSteer = steerInput * 0.48;
    this.rideSteerAngle = THREE.MathUtils.damp(this.rideSteerAngle, targetSteer, 13, dt);

    const speedRatio = Math.min(1, Math.abs(this.rideSpeed) / 3.8);
    const turnAuthority = Math.abs(this.rideSpeed) > 0.15 ? 0.42 + speedRatio * 0.78 : Math.abs(steerInput) * 0.44;
    const dirSign = this.rideSpeed >= -0.05 ? 1 : -1;
    this.rideYaw += this.rideSteerAngle * 3.8 * turnAuthority * dirSign * dt;

    const targetLean = -this.rideSteerAngle * Math.min(1, Math.abs(this.rideSpeed) / 6.5) * 0.52;
    this.rideLeanAngle = THREE.MathUtils.damp(this.rideLeanAngle, targetLean, 10, dt);

    const prevX = this.rideX;
    const prevZ = this.rideZ;
    const stepX = this.rideX + Math.sin(this.rideYaw) * this.rideSpeed * dt;
    const stepZ = this.rideZ + Math.cos(this.rideYaw) * this.rideSpeed * dt;
    const resolved = resolveCircleAABBCollision(stepX, stepZ, 0.48, this.closedDoorIds, this.gardenObstacles);
    this.rideX = resolved.x;
    this.rideY = 0;
    this.rideZ = resolved.z;

    const expectedMove = Math.abs(this.rideSpeed) * dt;
    const movedDist = Math.hypot(this.rideX - prevX, this.rideZ - prevZ);
    if (expectedMove > 0.008 && movedDist < expectedMove * 0.22) {
      // Blocked by a mansion wall, closed door, or furniture — slow down smoothly
      this.rideSpeed *= Math.max(0, 1 - dt * 10);
    }
    this.bicycleDistance += movedDist * (this.rideSpeed >= 0 ? 1 : -1);
    this.bicycleParkedPose = {
      x: this.rideX,
      y: 0,
      z: this.rideZ,
      yaw: this.rideYaw,
    };

    this.localX = this.rideX;
    this.localY = 0;
    this.localZ = this.rideZ;
    this.localYaw = this.rideYaw;
    selfActor.currentX = this.rideX;
    selfActor.currentY = 0;
    selfActor.currentZ = this.rideZ;
    selfActor.currentYaw = this.rideYaw;
    selfActor.anim = 'sitting';

    if (!this.soloMode && now - this.lastBikeEmitTime > 65) {
      this.lastBikeEmitTime = now;
      this.callbacks.onBicycleControlEmit?.(
        this.rideX,
        0,
        this.rideZ,
        this.rideYaw,
        this.rideSpeed,
        this.rideSteerAngle,
        this.rideLeanAngle,
        this.bicycleDistance
      );
      this.callbacks.onMoveEmit(this.rideX, 0, this.rideZ, this.rideYaw, 'sitting');
    }
  }

  private updateOnFootGameplay(selfActor: ActorState, dt: number, now: number): void {
    // Input direction relative to camera yaw (keyboard + analog virtual joystick)
    let fwd = 0;
    let right = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) fwd += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) fwd -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) right += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) right -= 1;
    if (Math.abs(this.mobileMove.x) > 0.04 || Math.abs(this.mobileMove.y) > 0.04) {
      right += this.mobileMove.x;
      fwd -= this.mobileMove.y;
    }

    const sprint = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight') || this.mobileMove.sprint;
    const rawLen = Math.hypot(fwd, right);
    const inputMag = Math.min(1, rawLen);

    if (this.bathroomActivity !== 'none') {
      if (rawLen > 0.25) {
        this.exitBathroomActivity();
      } else {
        this.velX = 0;
        this.velZ = 0;
        this.localAnim = this.bathroomActivity === 'tub' ? 'sitting' : 'idle';
        selfActor.currentX = this.localX;
        selfActor.currentY = this.localY;
        selfActor.currentZ = this.localZ;
        selfActor.currentYaw = this.localYaw;
        selfActor.anim = this.localAnim;
        return;
      }
    }

    if (rawLen > 0.04) {
      const nf = fwd / rawLen;
      const nr = right / rawLen;
      const maxSpeed = (sprint ? 7.6 : 4.9) * inputMag;
      const sin = Math.sin(this.camYaw);
      const cos = Math.cos(this.camYaw);
      const targetVX = (sin * nf - cos * nr) * maxSpeed;
      const targetVZ = (cos * nf + sin * nr) * maxSpeed;

      // Smooth exponential acceleration/steering while controls are active
      this.velX = THREE.MathUtils.damp(this.velX, targetVX, 16, dt);
      this.velZ = THREE.MathUtils.damp(this.velZ, targetVZ, 16, dt);

      const prevX = this.localX;
      const prevZ = this.localZ;
      const resolved = resolveCircleAABBCollision(
        this.localX + this.velX * dt,
        this.localZ + this.velZ * dt,
        0.42,
        this.closedDoorIds,
        this.gardenObstacles
      );
      this.localX = resolved.x;
      this.localZ = resolved.z;

      const actualSpeed = dt > 1e-5 ? Math.hypot(this.localX - prevX, this.localZ - prevZ) / dt : 0;
      const targetYaw = Math.atan2(targetVX, targetVZ);
      const dyaw = Math.atan2(Math.sin(targetYaw - this.localYaw), Math.cos(targetYaw - this.localYaw));
      this.localYaw += dyaw * Math.min(1, dt * 13);

      if (actualSpeed > 0.25) {
        const running = actualSpeed > 5.4;
        this.localAnim = running ? 'running' : 'walking';
        this.audio.playFootstep(running);
      } else {
        // Blocked straight against a wall/closed door — stop running in place
        this.localAnim = 'idle';
      }
    } else {
      // Immediate stop on release — no continued sliding/drift
      this.velX = 0;
      this.velZ = 0;
      this.localAnim = 'idle';
    }

    selfActor.currentX = this.localX;
    selfActor.currentY = this.localY;
    selfActor.currentZ = this.localZ;
    selfActor.currentYaw = this.localYaw;
    selfActor.anim = this.localAnim;

    // Throttled position emit (~12 Hz) for multiplayer sync
    if (!this.soloMode && now - this.lastEmitTime > 85) {
      this.lastEmitTime = now;
      this.callbacks.onMoveEmit(this.localX, this.localY, this.localZ, this.localYaw, this.localAnim);
    }
  }

  private detectNearby(): void {
    if (this.isRidingLocal) {
      const ridePrompt: NearbyPrompt = {
        kind: 'bicycle',
        id: 'road_bicycle',
        label: 'Vintage Bicycle',
        hint: 'Press E to Get Off',
      };
      if (this.lastNearbyId !== 'bicycle:riding') {
        this.lastNearbyId = 'bicycle:riding';
        this.callbacks.onNearbyChange(ridePrompt);
      }
      this.mansion.highlightInteractable(null, this.missionInteractableIds);
      this.mansion.kitchen.setHighlight(null);
      this.mansion.bathroom.setHighlight(null);
      return;
    }

    let best: NearbyPrompt | null = null;
    let bestDist = Infinity;
    let bestKitchenPos: { x: number; z: number } | undefined;
    let bestBathroomPos: { x: number; z: number } | undefined;

    for (const item of INTERACTABLES) {
      const d = Math.hypot(this.localX - item.x, this.localZ - item.z);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
        best = { kind: 'interactable', id: item.id, label: item.label, hint: item.hint };
      }
    }

    for (const kItem of KITCHEN_INTERACTABLES) {
      const d = Math.hypot(this.localX - kItem.x, this.localZ - kItem.z);
      if (d <= kItem.radius && d < bestDist) {
        bestDist = d;
        const active = this.isKitchenTargetActive(kItem.id);
        best = {
          kind: 'kitchen',
          id: kItem.id,
          label: kItem.label,
          hint: active ? kItem.onHint : kItem.offHint,
        };
        bestKitchenPos = { x: kItem.x, z: kItem.z };
        bestBathroomPos = undefined;
      }
    }

    for (const bItem of BATHROOM_INTERACTABLES) {
      const d = Math.hypot(this.localX - bItem.x, this.localZ - bItem.z);
      if (d <= bItem.radius && d < bestDist) {
        bestDist = d;
        const active = this.isBathroomTargetActive(bItem.id);
        best = {
          kind: 'bathroom',
          id: bItem.id,
          label: bItem.label,
          hint: active ? bItem.onHint : bItem.offHint,
        };
        bestBathroomPos = { x: bItem.x, z: bItem.z };
        bestKitchenPos = undefined;
      }
    }

    for (const door of DOOR_SPECS) {
      const d = Math.hypot(this.localX - door.x, this.localZ - door.z);
      if (d <= 2.9 && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'door',
          id: door.id,
          label: door.label,
          hint: this.closedDoorIds.has(door.id) ? 'Open Door' : 'Close Door',
        };
        bestKitchenPos = undefined;
        bestBathroomPos = undefined;
      }
    }

    if (this.canMountBicycleNow()) {
      const bikePos = this.getCurrentBicycleWorldPos();
      const dBike = Math.hypot(this.localX - bikePos.x, this.localZ - bikePos.z);
      if (dBike < bestDist || !best) {
        best = {
          kind: 'bicycle',
          id: 'road_bicycle',
          label: 'Vintage Bicycle',
          hint: 'Press E to Ride Bicycle',
        };
        bestKitchenPos = undefined;
        bestBathroomPos = undefined;
      }
    }

    this.mansion.highlightInteractable(
      best?.kind === 'interactable' ? best.id : null,
      this.missionInteractableIds
    );
    this.mansion.kitchen.setHighlight(
      best?.kind === 'kitchen' ? (best.id as KitchenTargetId) : null,
      bestKitchenPos
    );
    this.mansion.bathroom.setHighlight(
      best?.kind === 'bathroom' ? (best.id as BathroomTargetId) : null,
      bestBathroomPos
    );

    const nextKey = best
      ? best.kind === 'kitchen'
        ? `${best.kind}:${best.id}:${this.isKitchenTargetActive(best.id as KitchenTargetId) ? 1 : 0}`
        : best.kind === 'bathroom'
          ? `${best.kind}:${best.id}:${this.isBathroomTargetActive(best.id as BathroomTargetId) ? 1 : 0}`
          : `${best.kind}:${best.id}`
      : null;
    if (nextKey !== this.lastNearbyId) {
      this.lastNearbyId = nextKey;
      this.callbacks.onNearbyChange(best);
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearActors();
    for (const r of this.showcaseRigs) r.dispose();
    this.bicycle.dispose();
    this.mansion.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
