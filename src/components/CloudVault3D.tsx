import {
  ChevronDown,
  ChevronUp,
  Eye,
  FolderOpen,
  Layers,
  Orbit,
  RotateCcw,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {
  buildVaultCluster,
  type Bucket3DSpec,
  type VaultClusterHandle,
} from '../three/bucketCluster';
import {
  createFloorGridTexture,
  createMaterialLibrary,
  detectSoftwareWebGL,
} from '../three/materials';
import type {Bucket, FileFormat, Folder, StoredFile} from '../types/storage';
import {getBucketPastelTheme} from '../utils/bucketTheme';
import {formatBytes} from '../utils/formatters';

interface CloudVault3DProps {
  buckets: Bucket[];
  folders: Folder[];
  files: StoredFile[];
  canManage?: boolean;
  onOpenBucket: (bucketId: string) => void;
  onOpenUploadModal: () => void;
}

type CameraPreset = 'overview' | 'aerial' | 'core';

const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);

const CAMERA_PRESETS: Record<CameraPreset, {pos: [number, number, number]; look: [number, number, number]}> = {
  overview: {pos: [8.8, 6.2, 9.6], look: [0, 1.0, 0]},
  aerial: {pos: [0.2, 13.5, 4.2], look: [0, 0.4, 0]},
  core: {pos: [3.8, 2.9, 4.1], look: [0, 1.5, 0]},
};

export const CloudVault3D: React.FC<CloudVault3DProps> = ({
  buckets,
  folders,
  files,
  canManage = true,
  onOpenBucket,
  onOpenUploadModal,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [explodeTarget, setExplodeTarget] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hoveredBucketId, setHoveredBucketId] = useState<string | null>(null);
  const [focusedBucketId, setFocusedBucketId] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  // Refs read by Three.js animation loop without tearing down WebGL context
  const explodeTargetRef = useRef(explodeTarget);
  const autoRotateRef = useRef(autoRotate);
  const cameraGoalRef = useRef<{pos: THREE.Vector3; look: THREE.Vector3} | null>(null);
  const clusterRef = useRef<VaultClusterHandle | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const matsRef = useRef<ReturnType<typeof createMaterialLibrary> | null>(null);
  const onOpenBucketRef = useRef(onOpenBucket);
  const hoveredIdRef = useRef<string | null>(null);

  useEffect(() => {
    explodeTargetRef.current = explodeTarget;
  }, [explodeTarget]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    onOpenBucketRef.current = onOpenBucket;
  }, [onOpenBucket]);

  const bucketSpecs: Bucket3DSpec[] = useMemo(() => {
    return buckets.map((b) => {
      const bFolders = folders.filter((f) => f.bucketId === b.id);
      const bFiles = files.filter((f) => f.bucketId === b.id);
      const formats: FileFormat[] = bFiles.map((f) => f.format);
      return {
        id: b.id,
        name: b.name,
        folderCount: bFolders.length,
        fileCount: bFiles.length,
        storageUsedBytes: bFiles.reduce((acc, f) => acc + f.sizeBytes, 0),
        formats,
      };
    });
  }, [buckets, folders, files]);

  const activeInspectBucket = useMemo(() => {
    const targetId = hoveredBucketId || focusedBucketId;
    if (!targetId) return null;
    return bucketSpecs.find((b) => b.id === targetId) || null;
  }, [bucketSpecs, hoveredBucketId, focusedBucketId]);

  const selectPreset = (next: CameraPreset) => {
    setPreset(next);
    setFocusedBucketId(null);
    const cfg = CAMERA_PRESETS[next];
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...cfg.pos),
      look: new THREE.Vector3(...cfg.look),
    };
  };

  const focusBucketIn3D = (bucketId: string) => {
    setFocusedBucketId(bucketId);
    const pod = clusterRef.current?.bucketPods.find((p) => p.spec.id === bucketId);
    if (!pod) return;
    const dir = pod.basePosition.clone().normalize();
    const camPos = pod.basePosition
      .clone()
      .addScaledVector(dir, 3.8)
      .add(new THREE.Vector3(0, 2.9, 0));
    const lookTarget = pod.basePosition.clone().add(new THREE.Vector3(0, 1.0, 0));
    cameraGoalRef.current = {pos: camPos, look: lookTarget};
  };

  // Mount WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf2f6ff);
    scene.fog = new THREE.FogExp2(0xf2f6ff, 0.022);
    sceneRef.current = scene;

    // Studio environment reflection
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.2;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minPolarAngle = 0.2;
    controls.target.set(0, 1.0, 0);

    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
    });

    // Bright Soft Pastel Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0xe0e7ff, 1.3);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.65);
    keyLight.position.set(8, 13, 9);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 35;
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 9;
    keyLight.shadow.camera.bottom = -9;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd8b4fe, 0.95);
    rimLight.position.set(-9, 6, -8);
    scene.add(rimLight);

    // Pastel Sky Architectural Floor
    const floorTex = createFloorGridTexture(renderer.capabilities.getMaxAnisotropy());
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.78,
      metalness: 0.06,
    });
    const floorGeo = new THREE.CircleGeometry(24, 64);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const mats = createMaterialLibrary(isSoftwareGl);
    matsRef.current = mats;

    const initialCluster = buildVaultCluster([], mats);
    scene.add(initialCluster.root);
    clusterRef.current = initialCluster;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for hover & click selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = {x: 0, y: 0};
    let lastHoverCheck = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      const cluster = clusterRef.current;
      if (!cluster || cluster.bucketPods.length === 0) return;

      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const proxies = cluster.bucketPods.map((p) => p.proxyMesh);
      const hits = raycaster.intersectObjects(proxies, false);
      const nextId = hits.length > 0 ? String(hits[0].object.userData.bucketId || '') : null;

      if (nextId !== hoveredIdRef.current) {
        hoveredIdRef.current = nextId;
        setHoveredBucketId(nextId);
        renderer.domElement.style.cursor = nextId ? 'pointer' : 'grab';
      }
    };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = {x: ev.clientX, y: ev.clientY};
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return; // Dragged camera, not a click

      const cluster = clusterRef.current;
      if (!cluster || cluster.bucketPods.length === 0) return;

      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const proxies = cluster.bucketPods.map((p) => p.proxyMesh);
      const hits = raycaster.intersectObjects(proxies, false);
      if (hits.length > 0) {
        const bId = String(hits[0].object.userData.bucketId || '');
        if (bId) {
          setFocusedBucketId(bId);
        }
      }
    };

    const handleDoubleClick = (ev: MouseEvent) => {
      const cluster = clusterRef.current;
      if (!cluster || cluster.bucketPods.length === 0) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(
        cluster.bucketPods.map((p) => p.proxyMesh),
        false
      );
      if (hits.length > 0) {
        const bId = String(hits[0].object.userData.bucketId || '');
        if (bId) onOpenBucketRef.current(bId);
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const handleContextRestored = () => {
      setWebglLost(false);
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('dblclick', handleDoubleClick);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 200);
        const h = Math.max(entry.contentRect.height, 200);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // Animation loop with software-WebGL pacing
    let frameId = 0;
    let disposed = false;
    let explodeCurrent = 0;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Smoothly damp exploded view
      explodeCurrent = THREE.MathUtils.damp(explodeCurrent, explodeTargetRef.current, 6, delta);

      // Smooth camera transition when preset/bucket selected
      const goal = cameraGoalRef.current;
      if (goal) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, 5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, 5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, 5, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.look.x, 5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.look.y, 5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.look.z, 5, delta);

        if (
          camera.position.distanceTo(goal.pos) < 0.04 &&
          controls.target.distanceTo(goal.look) < 0.04
        ) {
          cameraGoalRef.current = null;
        }
      }

      controls.autoRotate = !prefersReducedMotion && autoRotateRef.current && !goal && !hoveredIdRef.current;
      controls.autoRotateSpeed = 0.65;
      controls.update();

      const cluster = clusterRef.current;
      if (cluster) {
        const motionScale = prefersReducedMotion ? 0 : 1;
        cluster.coreRingOuter.rotation.z += delta * 0.36 * motionScale;
        cluster.coreRingInner.rotation.z -= delta * 0.48 * motionScale;
        cluster.coreCrystal.rotation.y += delta * 0.45 * motionScale;
        cluster.coreCrystal.position.y = 1.62 + Math.sin(elapsed * 1.6) * 0.06 * motionScale;
        cluster.coreCap.position.y = 2.62 + explodeCurrent * 1.05;

        cluster.floatingClouds.forEach((cloud) => {
          cloud.group.position.y =
            cloud.basePos.y + Math.sin(elapsed * cloud.speed + cloud.phase) * 0.16 * motionScale;
          cloud.group.rotation.y += delta * 0.08 * motionScale;
        });

        cluster.bucketPods.forEach((pod, idx) => {
          const isHovered = hoveredIdRef.current === pod.spec.id;
          pod.hoverAmount = THREE.MathUtils.damp(pod.hoverAmount, isHovered ? 1 : 0, 8, delta);

          // Radial expansion when exploded
          _vec3.copy(pod.basePosition).normalize().multiplyScalar(explodeCurrent * 1.35);
          pod.root.position.set(
            pod.basePosition.x + _vec3.x,
            pod.hoverAmount * 0.14,
            pod.basePosition.z + _vec3.z
          );

          pod.glassShield.position.y = 1.12 + explodeCurrent * 0.85;
          pod.topCap.position.y = 1.9 + explodeCurrent * 1.65 + pod.hoverAmount * 0.18;

          const ringMat = pod.hoverRing.material as THREE.MeshStandardMaterial;
          ringMat.emissiveIntensity = 0.28 + pod.hoverAmount * 0.75;
          pod.hoverRing.scale.setScalar(1 + pod.hoverAmount * 0.08);

          pod.docSlabs.forEach((slab) => {
            const baseY = Number(slab.userData.baseY || 0.5);
            const sIdx = Number(slab.userData.stackIndex || 0);
            slab.position.y = baseY + explodeCurrent * (0.12 * sIdx + 0.15);
            slab.rotation.y += delta * (0.16 + idx * 0.025) * motionScale;
          });
        });

        // Animate traveling data packets along fiber tubes
        if (cluster.packetsMesh && cluster.bucketPods.length > 0 && !prefersReducedMotion) {
          let instanceIdx = 0;
          const packetsPerPod = 3;
          for (let p = 0; p < cluster.bucketPods.length; p++) {
            const pod = cluster.bucketPods[p];
            for (let k = 0; k < packetsPerPod; k++) {
              const t = (elapsed * 0.34 + p * 0.19 + k / packetsPerPod) % 1;
              pod.curve.getPointAt(t, _targetPos);
              pod.curve.getTangentAt(t, _targetLook);
              _quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _targetLook.normalize());
              _mat4.compose(_targetPos, _quat, _scale);
              cluster.packetsMesh.setMatrixAt(instanceIdx, _mat4);
              instanceIdx += 1;
            }
          }
          cluster.packetsMesh.instanceMatrix.needsUpdate = true;
        }
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('dblclick', handleDoubleClick);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      clusterRef.current?.dispose();
      mats.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      floorTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild 3D bucket pods whenever buckets/files change in Firestore without destroying WebGL context
  useEffect(() => {
    const scene = sceneRef.current;
    const mats = matsRef.current;
    if (!scene || !mats) return;

    if (clusterRef.current) {
      scene.remove(clusterRef.current.root);
      clusterRef.current.dispose();
    }
    const nextCluster = buildVaultCluster(bucketSpecs, mats);
    scene.add(nextCluster.root);
    clusterRef.current = nextCluster;
  }, [bucketSpecs]);

  return (
    <section
      aria-label="Interactive 3D Cloud Vault Architecture"
      className="relative w-full h-[460px] sm:h-[520px] rounded-xl overflow-hidden border border-[#DBEAFE] bg-[#F2F6FF]"
    >
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full" />

      {webglLost ? (
        <div className="absolute inset-0 flex items-center justify-center bg-[#F2F6FF] text-[#172554] p-6 text-center">
          <div>
            <p className="font-display text-lg font-semibold">3D WebGL Context Paused</p>
            <p className="text-xs text-[#64748B] mt-1">
              Hardware graphics context was interrupted. Reloading automatically when restored.
            </p>
          </div>
        </div>
      ) : null}

      {/* Top-Left Minimal Brand & Inspector Overlay (Light Pastel Ceramic) */}
      <div className="pointer-events-none absolute top-4 left-4 right-4 flex flex-wrap items-start justify-between gap-3 z-10">
        <div className="pointer-events-auto bg-white/95 border border-[#E2E8F0] rounded-xl px-4 py-3 max-w-md shadow-xs">
          <p className="text-[11px] font-semibold text-[#2563EB] tracking-wide">
            NusaStorage 3D Cloud Pavilion
          </p>
          <h1 className="font-display text-lg sm:text-xl font-bold text-[#172554] leading-tight mt-0.5">
            Welcome to NusaStorage
          </h1>
          <p className="text-xs text-[#64748B] mt-1">
            Drag to orbit · Scroll to zoom · Click any pastel bucket pod to inspect or double-click to open
          </p>
        </div>

        {/* Active Bucket Inspector Card (shown when hovering or focusing a 3D bucket pod) */}
        {activeInspectBucket ? (
          <div className="pointer-events-auto bg-white/95 border border-[#BFDBFE] rounded-xl p-4 w-72 text-[#172554] shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{backgroundColor: getBucketPastelTheme(activeInspectBucket.name).accentHex}}
                />
                <span className="font-display text-sm font-semibold truncate">
                  {activeInspectBucket.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenBucket(activeInspectBucket.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-md cursor-pointer shrink-0"
              >
                <FolderOpen size={12} />
                Open
              </button>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] grid grid-cols-3 gap-2 text-xs">
              <div>
                <span className="block text-[10px] text-[#64748B]">Folders</span>
                <span className="font-mono font-semibold tabular-nums">
                  {activeInspectBucket.folderCount}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#64748B]">Files</span>
                <span className="font-mono font-semibold tabular-nums">
                  {activeInspectBucket.fileCount}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#64748B]">Used</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatBytes(activeInspectBucket.storageUsedBytes)}
                </span>
              </div>
            </div>
          </div>
        ) : canManage ? (
          <button
            type="button"
            onClick={onOpenUploadModal}
            className="pointer-events-auto px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            + Upload Document to Cloud
          </button>
        ) : (
          <button
            type="button"
            onClick={() => buckets[0] && onOpenBucket(buckets[0].id)}
            className="pointer-events-auto inline-flex items-center gap-1.5 px-4 py-2.5 bg-white/95 hover:bg-[#DBEAFE] border border-[#BFDBFE] text-[#172554] text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <FolderOpen size={14} className="text-[#2563EB]" />
            Jelajahi Folder (View &amp; Download)
          </button>
        )}
      </div>

      {/* Collapsible Bottom Control Dock (Zero Center Occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(920px,94%)] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/95 border border-b-0 border-[#E2E8F0] rounded-t-lg text-[11px] font-medium text-[#64748B] hover:text-[#172554] cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          {dockCollapsed ? 'Show 3D Controls' : 'Hide Controls'}
        </button>

        {!dockCollapsed ? (
          <div className="w-full bg-white/95 border border-[#E2E8F0] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#172554] shadow-xs">
            {/* Camera Presets */}
            <div className="flex items-center gap-1.5">
              <Eye size={14} className="text-[#2563EB] shrink-0 mr-1" />
              {(['overview', 'aerial', 'core'] as CameraPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => selectPreset(p)}
                  className={`px-2.5 py-1 rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                    preset === p && !focusedBucketId
                      ? 'bg-[#DBEAFE] text-[#172554] font-semibold'
                      : 'bg-[#F8FAFC] text-[#64748B] hover:text-[#172554]'
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAutoRotate((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  autoRotate
                    ? 'bg-[#EDE9FE] text-[#5B21B6] font-medium'
                    : 'bg-[#F8FAFC] text-[#64748B] hover:text-[#172554]'
                }`}
                title="Toggle auto-orbit"
              >
                <Orbit size={13} />
                Orbit
              </button>
            </div>

            {/* Exploded View Slider */}
            <div className="flex items-center gap-2.5">
              <Layers size={14} className="text-[#2563EB] shrink-0" />
              <label htmlFor="explode-vault-slider" className="text-[11px] text-[#64748B] whitespace-nowrap">
                Explode View
              </label>
              <input
                id="explode-vault-slider"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={explodeTarget}
                onChange={(e) => setExplodeTarget(Number(e.target.value))}
                className="w-24 accent-[#2563EB] cursor-pointer"
              />
              <span className="font-mono text-[11px] tabular-nums text-[#64748B] w-9 text-right">
                {Math.round(explodeTarget * 100)}%
              </span>
            </div>

            {/* Quick Bucket Focus Chips */}
            <div className="flex items-center gap-1 overflow-x-auto max-w-full">
              {bucketSpecs.slice(0, 5).map((b, idx) => {
                const theme = getBucketPastelTheme(b.name, idx);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => focusBucketIn3D(b.id)}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                      focusedBucketId === b.id
                        ? 'bg-[#DBEAFE] text-[#172554] font-semibold'
                        : 'bg-[#F8FAFC] text-[#64748B] hover:text-[#172554]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{backgroundColor: theme.accentHex}}
                    />
                    {b.name.replace('bucket-', '')}
                  </button>
                );
              })}
              {focusedBucketId ? (
                <button
                  type="button"
                  onClick={() => selectPreset('overview')}
                  className="p-1 rounded-md bg-[#F8FAFC] text-[#64748B] hover:text-[#172554] cursor-pointer"
                  title="Reset Camera"
                  aria-label="Reset camera view"
                >
                  <RotateCcw size={13} />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
};
