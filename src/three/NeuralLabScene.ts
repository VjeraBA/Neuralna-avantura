import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface Lab3DNetworkSnapshot {
  inputActivations: number[];
  hiddenActivations: number[];
  outputActivations: number[];
  weightsIH: number[][]; // [hidden][input]
  weightsHO: number[][]; // [output][hidden]
  layerLabels?: [string, string, string];
  isTraining?: boolean;
}

export type LabCameraPreset = 'title' | 'overview' | 'side' | 'top' | 'core';

export interface SelectedNeuronInfo {
  layer: 'input' | 'hidden' | 'output';
  index: number;
  activation: number;
}

// Pre-allocated scratch math helpers (zero GC in render loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _colorPos = new THREE.Color(0x22d3ee);
const _colorNeg = new THREE.Color(0xf43f5e);
const _colorIdle = new THREE.Color(0x334155);
const _colorActive = new THREE.Color(0x22d3ee);
const _colorHidden = new THREE.Color(0x8b5cf6);
const _colorOutput = new THREE.Color(0x10b981);
const _colorTmp = new THREE.Color();
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createFloorGridTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070e22';
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric museum rings
  const cx = size / 2;
  const cy = size / 2;
  for (let r = 48; r < size / 2; r += 44) {
    ctx.strokeStyle = r % 88 === 0 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(139, 92, 246, 0.14)';
    ctx.lineWidth = r % 88 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Orthogonal blueprint ticks
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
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

  // Radial spokes
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.12)';
  for (let a = 0; a < 8; a++) {
    const rad = (a * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * 48, cy + Math.sin(rad) * 48);
    ctx.lineTo(cx + Math.cos(rad) * 240, cy + Math.sin(rad) * 240);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoughnessNoiseTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 140 + Math.floor(nextRand() * 65);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(2, 6, 18, 0.75)');
  grad.addColorStop(0.55, 'rgba(2, 6, 18, 0.35)');
  grad.addColorStop(1, 'rgba(2, 6, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

interface SynapseEntry {
  curve: THREE.CatmullRomCurve3;
  mesh: THREE.Mesh;
  weight: number;
  sourceActivation: number;
  phaseOffset: number;
  fromLayer: 'input' | 'hidden';
  fromIdx: number;
  toIdx: number;
}

interface NeuronEntry {
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  haloRing: THREE.Mesh;
  gyroRing: THREE.Mesh;
  layer: 'input' | 'hidden' | 'output';
  index: number;
  baseY: number;
  activation: number;
  hitMesh: THREE.Mesh;
}

const DEFAULT_SNAPSHOT: Lab3DNetworkSnapshot = {
  inputActivations: [0.72, 0.38],
  hiddenActivations: [0.85, 0.42, 0.68, 0.29],
  outputActivations: [0.79],
  weightsIH: [
    [2.1, -0.8],
    [-1.4, 1.8],
    [1.6, 1.3],
    [-0.9, -1.5],
  ],
  weightsHO: [[2.2, -1.1, 1.5, -0.9]],
};

export class NeuralLabScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private reducedMotion = false;
  private paused = false;
  private disposed = false;

  private frameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private renderBusy = false;
  private renderDirty = false;
  private activeCameraTransition = false;
  private activePreset: LabCameraPreset = 'title';

  private networkGroup: THREE.Group;
  private neuronEntries: NeuronEntry[] = [];
  private synapses: SynapseEntry[] = [];
  private pulseMesh: THREE.InstancedMesh;
  private dustMesh: THREE.InstancedMesh;
  private dustSeeds: { angle: number; radius: number; y: number; speed: number; scale: number }[] = [];
  private hitMeshes: THREE.Mesh[] = [];
  private snapshot: Lab3DNetworkSnapshot = DEFAULT_SNAPSHOT;
  private structureSignature = '';

  // Shared geometries & materials
  private sharedCoreGeo: THREE.IcosahedronGeometry;
  private sharedShellGeo: THREE.SphereGeometry;
  private sharedBezelGeo: THREE.TorusGeometry;
  private sharedGyroGeo: THREE.TorusGeometry;
  private sharedCapGeo: THREE.CylinderGeometry;
  private sharedSocketGeo: THREE.CylinderGeometry;
  private sharedHitGeo: THREE.SphereGeometry;
  private sharedAnodizedMat: THREE.MeshStandardMaterial;
  private sharedTitaniumMat: THREE.MeshStandardMaterial;
  private sharedCeramicMat: THREE.MeshStandardMaterial;
  private sharedShellMat: THREE.MeshPhysicalMaterial;
  private floorTex: THREE.CanvasTexture;
  private roughTex: THREE.CanvasTexture;
  private shadowTex: THREE.CanvasTexture;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private onSelectNeuron?: (info: SelectedNeuronInfo | null) => void;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    options?: {
      onSelectNeuron?: (info: SelectedNeuronInfo | null) => void;
      initialPreset?: LabCameraPreset;
    }
  ) {
    this.container = container;
    this.onSelectNeuron = options?.onSelectNeuron;
    this.activePreset = options?.initialPreset ?? 'title';
    this.isSoftwareGl = detectSoftwareGl();

    // Scene & horizon-matched fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050a18);
    this.scene.fog = new THREE.FogExp2(0x050a18, 0.032);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.applyImmediateCamera(this.activePreset);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'neural-lab-canvas');
    container.appendChild(this.renderer.domElement);

    // Mandatory studio environment map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Studio warm/cool 3-point lighting rig (restrained floor wash)
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x050a18, 0.55);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffedd5, 2.15);
    keyLight.position.set(6, 11, 7);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    const d = 8.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7c3aed, 0.85);
    rimLight.position.set(-7, 5, -7);
    this.scene.add(rimLight);

    const accentFill = new THREE.PointLight(0x22d3ee, 1.35, 16, 2);
    accentFill.position.set(0, 3.2, 4.2);
    this.scene.add(accentFill);

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 20;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.enablePan = false;
    this.controls.target.copy(_targetGoal);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.activeCameraTransition = false;
    });
    this.controls.addEventListener('change', () => {
      if (this.reducedMotion || this.paused) {
        this.requestRender();
      }
    });

    // Shared textures & materials
    this.floorTex = createFloorGridTexture();
    this.floorTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.roughTex = createRoughnessNoiseTexture();
    this.shadowTex = createContactShadowTexture();

    this.sharedCoreGeo = new THREE.IcosahedronGeometry(0.28, 2);
    this.sharedShellGeo = new THREE.SphereGeometry(0.4, 20, 14);
    this.sharedBezelGeo = new THREE.TorusGeometry(0.45, 0.032, 10, 28);
    this.sharedGyroGeo = new THREE.TorusGeometry(0.54, 0.015, 8, 28);
    this.sharedCapGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.11, 12);
    this.sharedSocketGeo = new THREE.CylinderGeometry(0.065, 0.085, 0.14, 10);
    this.sharedHitGeo = new THREE.SphereGeometry(0.55, 8, 8);

    this.sharedAnodizedMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.85,
      roughness: 0.28,
    });
    this.sharedTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.22,
    });
    this.sharedCeramicMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.15,
      roughness: 0.78, // >= 0.25 contrast against metallic bezels
    });
    this.sharedShellMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      metalness: 0.0,
      roughness: 0.08,
      clearcoat: 1.0,
      transmission: this.isSoftwareGl ? 0 : 0.82,
      thickness: 0.9,
      ior: 1.48,
      transparent: true,
      opacity: this.isSoftwareGl ? 0.26 : 0.92,
      depthWrite: false,
    });

    // Build laboratory floor plinth (multi-part grounded pedestal)
    this.buildLabEnvironment();

    // Neural Network root group (elevated clear of plinth surface)
    this.networkGroup = new THREE.Group();
    this.networkGroup.position.set(0, 2.95, 0);
    this.scene.add(this.networkGroup);

    // Instanced signal pulse orbs pool (up to 64 pulses)
    const pulseGeo = new THREE.SphereGeometry(0.08, 10, 8);
    const pulseMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.pulseMesh = new THREE.InstancedMesh(pulseGeo, pulseMat, 64);
    this.pulseMesh.frustumCulled = false;
    this.pulseMesh.count = 0;
    this.networkGroup.add(this.pulseMesh);

    // Ambient floating data dust particles (InstancedMesh, 96 motes)
    const dustGeo = new THREE.OctahedronGeometry(0.032, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    });
    const dustCount = 96;
    this.dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
    this.dustMesh.frustumCulled = false;
    let seed = 9001;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < dustCount; i++) {
      this.dustSeeds.push({
        angle: rand() * Math.PI * 2,
        radius: 3.2 + rand() * 8.5,
        y: 0.4 + rand() * 5.2,
        speed: 0.03 + rand() * 0.07,
        scale: 0.65 + rand() * 0.9,
      });
      _colorTmp.setHex(i % 3 === 0 ? 0x8b5cf6 : i % 3 === 1 ? 0x22d3ee : 0x38bdf8);
      this.dustMesh.setColorAt(i, _colorTmp);
    }
    if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.dustMesh);

    // Initial network structure
    this.updateNetwork(this.snapshot);

    // Events
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private buildLabEnvironment() {
    // Extended dark navy laboratory deck receding cleanly into horizon fog
    const outerFloorGeo = new THREE.CircleGeometry(36, 48);
    const outerFloorMat = new THREE.MeshStandardMaterial({
      color: 0x040814,
      roughness: 0.94,
      metalness: 0.08,
    });
    const outerFloor = new THREE.Mesh(outerFloorGeo, outerFloorMat);
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.02;
    outerFloor.receiveShadow = !this.isSoftwareGl;
    this.scene.add(outerFloor);

    // Stepped museum plinth using LatheGeometry (bottom-center grounded at y = 0)
    const lathePoints = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(5.1, 0),
      new THREE.Vector2(5.1, 0.14),
      new THREE.Vector2(4.75, 0.24),
      new THREE.Vector2(4.35, 0.24),
      new THREE.Vector2(4.2, 0.34),
      new THREE.Vector2(0, 0.34),
    ];
    const plinthGeo = new THREE.LatheGeometry(lathePoints, 48);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x111a30,
      metalness: 0.45,
      roughness: 0.65,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.receiveShadow = !this.isSoftwareGl;
    this.scene.add(plinth);

    // Top blueprint disc with polygonOffset to avoid Z-fighting
    const deckGeo = new THREE.CircleGeometry(4.12, 48);
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.floorTex,
      roughness: 0.45,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = 0.355;
    deck.receiveShadow = !this.isSoftwareGl;
    this.scene.add(deck);

    // Glowing calibration perimeter ring
    const ringGeo = new THREE.TorusGeometry(4.42, 0.032, 10, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.245;
    this.scene.add(ring);

    // Soft radial contact shadow beneath the hovering neural assembly
    const shadowPlaneGeo = new THREE.PlaneGeometry(7.2, 5.4);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.375;
    this.scene.add(shadowPlane);

    // 4 architectural beveled stabilizer fins framing the plinth perimeter
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.85, 0);
    finShape.lineTo(0.45, 0.95);
    finShape.lineTo(0.12, 1.05);
    finShape.lineTo(0, 0.45);
    finShape.closePath();

    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    finGeo.translate(0, 0, -0.07);
    const finMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.8,
      roughness: 0.3,
    });
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(finGeo, finMat);
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      fin.position.set(Math.cos(angle) * 4.55, 0.12, Math.sin(angle) * 4.55);
      fin.rotation.y = -angle;
      fin.castShadow = !this.isSoftwareGl;
      this.scene.add(fin);
    }

    // Distant floating laboratory telemetry arch rings framing horizon depth
    const archGeo = new THREE.TorusGeometry(6.2, 0.035, 8, 64, Math.PI);
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.88,
      roughness: 0.28,
      emissive: 0x1e1b4b,
      emissiveIntensity: 0.6,
    });
    const archBack = new THREE.Mesh(archGeo, archMat);
    archBack.position.set(0, 0.2, -3.6);
    this.scene.add(archBack);
  }

  private createNeuronAssembly(
    layer: 'input' | 'hidden' | 'output',
    index: number,
    position: THREE.Vector3
  ): NeuronEntry {
    const group = new THREE.Group();
    group.position.copy(position);

    const baseTint =
      layer === 'input' ? 0x22d3ee : layer === 'hidden' ? 0x8b5cf6 : 0x10b981;

    // 1. Primary glowing soma core
    const coreMat = new THREE.MeshStandardMaterial({
      color: baseTint,
      emissive: baseTint,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.18,
    });
    const core = new THREE.Mesh(this.sharedCoreGeo, coreMat);
    core.castShadow = !this.isSoftwareGl;
    group.add(core);

    // 2. Optical glass shell dome (secondary read)
    const shell = new THREE.Mesh(this.sharedShellGeo, this.sharedShellMat);
    shell.renderOrder = 2;
    group.add(shell);

    // 3. Machined anodized bezel ring
    const haloRing = new THREE.Mesh(this.sharedBezelGeo, this.sharedAnodizedMat);
    haloRing.rotation.x = Math.PI / 2;
    group.add(haloRing);

    // 4. Tilted titanium gyroscope ring (accent detail)
    const gyroRing = new THREE.Mesh(this.sharedGyroGeo, this.sharedTitaniumMat);
    gyroRing.rotation.set(Math.PI / 3, index * 0.7, 0);
    group.add(gyroRing);

    // 5. Matte ceramic top & bottom sensor caps (contrasting roughness)
    const topCap = new THREE.Mesh(this.sharedCapGeo, this.sharedCeramicMat);
    topCap.position.y = 0.43;
    group.add(topCap);

    const botCap = new THREE.Mesh(this.sharedCapGeo, this.sharedCeramicMat);
    botCap.position.y = -0.43;
    botCap.rotation.z = Math.PI;
    group.add(botCap);

    // 6. Synapse terminal sockets on left/right sides
    if (layer !== 'input') {
      const leftSocket = new THREE.Mesh(this.sharedSocketGeo, this.sharedTitaniumMat);
      leftSocket.rotation.z = Math.PI / 2;
      leftSocket.position.x = -0.44;
      group.add(leftSocket);
    }
    if (layer !== 'output') {
      const rightSocket = new THREE.Mesh(this.sharedSocketGeo, this.sharedTitaniumMat);
      rightSocket.rotation.z = -Math.PI / 2;
      rightSocket.position.x = 0.44;
      group.add(rightSocket);
    }

    // Invisible simplified hit proxy for fast raycasting
    const hitMesh = new THREE.Mesh(
      this.sharedHitGeo,
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.userData = { layer, index };
    group.add(hitMesh);
    this.hitMeshes.push(hitMesh);

    this.networkGroup.add(group);
    return {
      group,
      coreMat,
      haloRing,
      gyroRing,
      layer,
      index,
      baseY: position.y,
      activation: 0.5,
      hitMesh,
    };
  }

  private clearDynamicNetwork() {
    for (const n of this.neuronEntries) {
      n.coreMat.dispose();
      (n.hitMesh.material as THREE.Material).dispose();
      this.networkGroup.remove(n.group);
    }
    this.neuronEntries = [];
    this.hitMeshes = [];

    for (const s of this.synapses) {
      s.mesh.geometry.dispose();
      (s.mesh.material as THREE.Material).dispose();
      this.networkGroup.remove(s.mesh);
    }
    this.synapses = [];
  }

  private rebuildTopology(snap: Lab3DNetworkSnapshot) {
    this.clearDynamicNetwork();

    const nIn = snap.inputActivations.length;
    const nHid = snap.hiddenActivations.length;
    const nOut = snap.outputActivations.length;

    const inputPos: THREE.Vector3[] = [];
    const hiddenPos: THREE.Vector3[] = [];
    const outputPos: THREE.Vector3[] = [];

    const xIn = -2.85;
    const xHid = 0;
    const xOut = 2.85;

    for (let i = 0; i < nIn; i++) {
      const y = (i - (nIn - 1) / 2) * 1.65;
      const z = nIn > 2 ? Math.sin(i * 1.2) * 0.4 : 0;
      const p = new THREE.Vector3(xIn, y, z);
      inputPos.push(p);
      this.neuronEntries.push(this.createNeuronAssembly('input', i, p));
    }

    for (let h = 0; h < nHid; h++) {
      const span = nHid <= 2 ? 1.65 : nHid === 3 ? 1.32 : 1.12;
      const y = (h - (nHid - 1) / 2) * span;
      const z = ((h % 2 === 0 ? 1 : -1) * 0.5) * (nHid > 2 ? 1 : 0.4);
      const p = new THREE.Vector3(xHid, y, z);
      hiddenPos.push(p);
      this.neuronEntries.push(this.createNeuronAssembly('hidden', h, p));
    }

    for (let o = 0; o < nOut; o++) {
      const y = (o - (nOut - 1) / 2) * 1.55;
      const p = new THREE.Vector3(xOut, y, 0);
      outputPos.push(p);
      this.neuronEntries.push(this.createNeuronAssembly('output', o, p));
    }

    // Build curved TubeGeometry synapses between input -> hidden and hidden -> output
    let idxCounter = 0;
    for (let h = 0; h < nHid; h++) {
      for (let i = 0; i < nIn; i++) {
        const w = snap.weightsIH[h]?.[i] ?? 0;
        const start = inputPos[i].clone().add(new THREE.Vector3(0.45, 0, 0));
        const end = hiddenPos[h].clone().add(new THREE.Vector3(-0.45, 0, 0));
        const mid = start.clone().lerp(end, 0.5);
        mid.z += (h - i) * 0.14;
        mid.y += Math.sin(idxCounter) * 0.08;
        const curve = new THREE.CatmullRomCurve3([start, mid, end]);
        const geo = new THREE.TubeGeometry(curve, 16, 0.032, 6, false);
        const mat = new THREE.MeshStandardMaterial({
          color: w >= 0 ? 0x22d3ee : 0xf43f5e,
          emissive: w >= 0 ? 0x0891b2 : 0xbe123c,
          emissiveIntensity: 0.7,
          roughness: 0.35,
          metalness: 0.3,
          transparent: true,
          opacity: 0.78,
        });
        const mesh = new THREE.Mesh(geo, mat);
        this.networkGroup.add(mesh);
        this.synapses.push({
          curve,
          mesh,
          weight: w,
          sourceActivation: snap.inputActivations[i] ?? 0.5,
          phaseOffset: (idxCounter * 0.19) % 1,
          fromLayer: 'input',
          fromIdx: i,
          toIdx: h,
        });
        idxCounter++;
      }
    }

    for (let o = 0; o < nOut; o++) {
      for (let h = 0; h < nHid; h++) {
        const w = snap.weightsHO[o]?.[h] ?? 0;
        const start = hiddenPos[h].clone().add(new THREE.Vector3(0.45, 0, 0));
        const end = outputPos[o].clone().add(new THREE.Vector3(-0.45, 0, 0));
        const mid = start.clone().lerp(end, 0.5);
        mid.z += (h % 2 === 0 ? -0.22 : 0.22);
        const curve = new THREE.CatmullRomCurve3([start, mid, end]);
        const geo = new THREE.TubeGeometry(curve, 16, 0.036, 6, false);
        const mat = new THREE.MeshStandardMaterial({
          color: w >= 0 ? 0x22d3ee : 0xf43f5e,
          emissive: w >= 0 ? 0x0891b2 : 0xbe123c,
          emissiveIntensity: 0.8,
          roughness: 0.35,
          metalness: 0.3,
          transparent: true,
          opacity: 0.85,
        });
        const mesh = new THREE.Mesh(geo, mat);
        this.networkGroup.add(mesh);
        this.synapses.push({
          curve,
          mesh,
          weight: w,
          sourceActivation: snap.hiddenActivations[h] ?? 0.5,
          phaseOffset: (idxCounter * 0.23) % 1,
          fromLayer: 'hidden',
          fromIdx: h,
          toIdx: o,
        });
        idxCounter++;
      }
    }

    this.pulseMesh.count = Math.min(64, this.synapses.length);
  }

  public updateNetwork(next: Lab3DNetworkSnapshot) {
    this.snapshot = next;
    const sig = `${next.inputActivations.length}-${next.hiddenActivations.length}-${next.outputActivations.length}`;
    if (sig !== this.structureSignature) {
      this.structureSignature = sig;
      this.rebuildTopology(next);
    }

    // Update neuron emissive color & intensity based on live activations
    for (const entry of this.neuronEntries) {
      const act =
        entry.layer === 'input'
          ? next.inputActivations[entry.index] ?? 0
          : entry.layer === 'hidden'
          ? next.hiddenActivations[entry.index] ?? 0
          : next.outputActivations[entry.index] ?? 0;
      entry.activation = Math.max(0, Math.min(1, act));

      const base =
        entry.layer === 'input'
          ? _colorActive
          : entry.layer === 'hidden'
          ? _colorHidden
          : _colorOutput;
      _colorTmp.copy(_colorIdle).lerp(base, 0.28 + entry.activation * 0.72);
      entry.coreMat.color.copy(_colorTmp);
      entry.coreMat.emissive.copy(base);
      entry.coreMat.emissiveIntensity = 0.25 + entry.activation * 1.45;
    }

    // Update synapse colors & thickness
    for (const s of this.synapses) {
      const w =
        s.fromLayer === 'input'
          ? next.weightsIH[s.toIdx]?.[s.fromIdx] ?? 0
          : next.weightsHO[s.toIdx]?.[s.fromIdx] ?? 0;
      s.weight = w;
      s.sourceActivation =
        s.fromLayer === 'input'
          ? next.inputActivations[s.fromIdx] ?? 0.5
          : next.hiddenActivations[s.fromIdx] ?? 0.5;

      const mat = s.mesh.material as THREE.MeshStandardMaterial;
      const strength = Math.min(1, Math.abs(w) / 3.5);
      mat.color.copy(w >= 0 ? _colorPos : _colorNeg);
      mat.emissive.copy(w >= 0 ? _colorPos : _colorNeg);
      mat.emissiveIntensity = 0.18 + strength * 0.95;
      mat.opacity = 0.22 + strength * 0.72;
    }

    if (this.reducedMotion || this.paused) {
      this.requestRender();
    }
  }

  private getPresetCoords(preset: LabCameraPreset): { pos: [number, number, number]; target: [number, number, number] } {
    switch (preset) {
      case 'title':
        // Frame neural network clearly right of the title lockup and above the bottom hint line
        return { pos: [1.8, 3.85, 11.4], target: [-2.15, 2.75, 0] };
      case 'side':
        return { pos: [7.6, 3.5, 5.8], target: [0, 2.75, 0] };
      case 'top':
        return { pos: [0, 11.2, 4.4], target: [0, 2.4, 0] };
      case 'core':
        return { pos: [0.4, 3.25, 5.9], target: [0, 2.85, 0] };
      case 'overview':
      default:
        return { pos: [0, 4.6, 10.6], target: [0, 2.7, 0] };
    }
  }

  private applyImmediateCamera(preset: LabCameraPreset) {
    const { pos, target } = this.getPresetCoords(preset);
    _camGoal.set(pos[0], pos[1], pos[2]);
    _targetGoal.set(target[0], target[1], target[2]);
    this.camera.position.copy(_camGoal);
    this.camera.lookAt(_targetGoal);
  }

  public setCameraPreset(preset: LabCameraPreset) {
    this.activePreset = preset;
    const { pos, target } = this.getPresetCoords(preset);
    _camGoal.set(pos[0], pos[1], pos[2]);
    _targetGoal.set(target[0], target[1], target[2]);
    if (this.isSoftwareGl || this.reducedMotion) {
      this.camera.position.copy(_camGoal);
      this.controls.target.copy(_targetGoal);
      this.controls.update();
      this.activeCameraTransition = false;
      this.requestRender();
    } else {
      this.activeCameraTransition = true;
    }
  }

  public setReducedMotion(value: boolean) {
    this.reducedMotion = value;
    if (value) {
      this.stopLoop();
      this.requestRender();
    } else if (!this.paused) {
      this.startLoop();
    }
  }

  public setPaused(value: boolean) {
    this.paused = value;
    if (value) {
      this.stopLoop();
      this.requestRender();
    } else if (!this.reducedMotion) {
      this.startLoop();
    }
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.reducedMotion || this.paused) {
      this.requestRender();
    }
  };

  private handlePointerUp = (ev: PointerEvent) => {
    if (!this.onSelectNeuron) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length > 0) {
      const data = hits[0].object.userData as { layer: 'input' | 'hidden' | 'output'; index: number };
      const entry = this.neuronEntries.find((n) => n.layer === data.layer && n.index === data.index);
      this.onSelectNeuron({
        layer: data.layer,
        index: data.index,
        activation: entry?.activation ?? 0.5,
      });
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.stopLoop();
  };

  private updateFrame(dt: number) {
    this.elapsed += dt;
    const speedMult = this.snapshot.isTraining ? 2.4 : 1.0;

    // Gentle title turntable sway
    if (this.activePreset === 'title' && !this.reducedMotion) {
      this.networkGroup.rotation.y = Math.sin(this.elapsed * 0.22) * 0.22;
    } else if (!this.reducedMotion) {
      this.networkGroup.rotation.y = THREE.MathUtils.damp(this.networkGroup.rotation.y, 0, 2.5, dt);
    }

    // Damped camera preset transitions
    if (this.activeCameraTransition) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, 4.2, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, 4.2, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, 4.2, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _targetGoal.x, 4.2, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _targetGoal.y, 4.2, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _targetGoal.z, 4.2, dt);
      if (
        this.camera.position.distanceTo(_camGoal) < 0.04 &&
        this.controls.target.distanceTo(_targetGoal) < 0.04
      ) {
        this.activeCameraTransition = false;
      }
    }

    // Animate neuron gyro rings and subtle breathing hover
    for (let i = 0; i < this.neuronEntries.length; i++) {
      const n = this.neuronEntries[i];
      n.gyroRing.rotation.z += dt * (0.45 + n.activation * 0.9) * speedMult;
      n.haloRing.rotation.z -= dt * 0.28;
      if (!this.reducedMotion) {
        n.group.position.y = n.baseY + Math.sin(this.elapsed * 1.4 + i * 0.9) * 0.06;
      }
      const targetScale = 0.92 + n.activation * 0.2;
      n.group.scale.setScalar(
        THREE.MathUtils.damp(n.group.scale.x, targetScale, 5, dt)
      );
    }

    // Animate traveling signal pulses along synapses using InstancedMesh
    const pulseCount = Math.min(64, this.synapses.length);
    for (let i = 0; i < pulseCount; i++) {
      const s = this.synapses[i];
      const flowSpeed = (0.28 + s.sourceActivation * 0.45) * speedMult;
      const t = (this.elapsed * flowSpeed + s.phaseOffset) % 1;
      s.curve.getPointAt(t, _vA);
      const scaleVal = 0.55 + Math.min(1, Math.abs(s.weight) / 2.2) * 0.75;
      _scale.setScalar(scaleVal);
      _mat4.compose(_vA, _quat.identity(), _scale);
      this.pulseMesh.setMatrixAt(i, _mat4);
      this.pulseMesh.setColorAt(i, s.weight >= 0 ? _colorPos : _colorNeg);
    }
    this.pulseMesh.instanceMatrix.needsUpdate = true;
    if (this.pulseMesh.instanceColor) this.pulseMesh.instanceColor.needsUpdate = true;

    // Ambient floating data dust
    for (let i = 0; i < this.dustSeeds.length; i++) {
      const ds = this.dustSeeds[i];
      const a = ds.angle + this.elapsed * ds.speed;
      _vB.set(
        Math.cos(a) * ds.radius,
        ds.y + Math.sin(this.elapsed * 0.6 + i) * 0.22,
        Math.sin(a) * ds.radius
      );
      _scale.setScalar(ds.scale);
      _mat4.compose(_vB, _quat.identity(), _scale);
      this.dustMesh.setMatrixAt(i, _mat4);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;

    this.controls.update();
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 100);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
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

  public requestRender() {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.updateFrame(0.016);
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed) this.requestRender();
      };
      if (this.isSoftwareGl) this.afterDraw(done);
      else done();
    });
  }

  private tick = () => {
    if (this.disposed || this.paused || this.reducedMotion) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateFrame(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private startLoop() {
    this.stopLoop();
    this.lastTime = performance.now();
    if (this.reducedMotion || this.paused) {
      this.requestRender();
    } else {
      this.tick();
    }
  }

  private stopLoop() {
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.frameId = 0;
    }
  }

  public dispose() {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.controls.dispose();
    this.clearDynamicNetwork();

    this.sharedCoreGeo.dispose();
    this.sharedShellGeo.dispose();
    this.sharedBezelGeo.dispose();
    this.sharedGyroGeo.dispose();
    this.sharedCapGeo.dispose();
    this.sharedSocketGeo.dispose();
    this.sharedHitGeo.dispose();
    this.sharedAnodizedMat.dispose();
    this.sharedTitaniumMat.dispose();
    this.sharedCeramicMat.dispose();
    this.sharedShellMat.dispose();
    this.floorTex.dispose();
    this.roughTex.dispose();
    this.shadowTex.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
