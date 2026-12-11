import * as THREE from 'three';
import type {FileFormat} from '../types/storage';
import {getBucketPastelTheme} from '../utils/bucketTheme';
import type {VaultMaterialLibrary} from './materials';

export interface Bucket3DSpec {
  id: string;
  name: string;
  folderCount: number;
  fileCount: number;
  storageUsedBytes: number;
  formats: FileFormat[];
}

export interface FloatingCloudHandle {
  group: THREE.Group;
  basePos: THREE.Vector3;
  speed: number;
  phase: number;
}

export interface BucketPodHandle {
  spec: Bucket3DSpec;
  root: THREE.Group;
  glassShield: THREE.Mesh;
  topCap: THREE.Group;
  hoverRing: THREE.Mesh;
  docSlabs: THREE.Mesh[];
  proxyMesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  basePosition: THREE.Vector3;
  hoverAmount: number;
}

export interface VaultClusterHandle {
  root: THREE.Group;
  coreRingOuter: THREE.Mesh;
  coreRingInner: THREE.Mesh;
  coreCrystal: THREE.Mesh;
  coreCap: THREE.Group;
  floatingClouds: FloatingCloudHandle[];
  bucketPods: BucketPodHandle[];
  packetsMesh: THREE.InstancedMesh | null;
  dispose: () => void;
}

function createCuteCloudPuff(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  matMain: THREE.Material,
  matTint: THREE.Material,
  scale = 1
): THREE.Group {
  const cloud = new THREE.Group();
  const puffs: Array<{pos: [number, number, number]; r: number; tint?: boolean}> = [
    {pos: [0, 0.12, 0], r: 0.44},
    {pos: [-0.36, 0.02, 0.05], r: 0.34, tint: true},
    {pos: [0.36, 0.03, -0.04], r: 0.35},
    {pos: [-0.15, 0.24, -0.14], r: 0.31},
    {pos: [0.18, 0.22, 0.14], r: 0.28, tint: true},
  ];
  const sphereGeo = trackGeo(new THREE.SphereGeometry(1, 20, 16));
  for (const p of puffs) {
    const mesh = new THREE.Mesh(sphereGeo, p.tint ? matTint : matMain);
    mesh.position.set(...p.pos);
    mesh.scale.setScalar(p.r);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cloud.add(mesh);
  }
  cloud.scale.setScalar(scale);
  return cloud;
}

export function buildVaultCluster(
  buckets: Bucket3DSpec[],
  mats: VaultMaterialLibrary
): VaultClusterHandle {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const tempMaterials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // --- 1. CENTRAL NUSASTORAGE CUTE PASTEL CLOUD PAVILION ---
  const coreGroup = new THREE.Group();
  root.add(coreGroup);

  // Soft contact shadow disc
  const coreShadowMat = new THREE.MeshBasicMaterial({
    map: mats.shadowTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  tempMaterials.push(coreShadowMat);
  const coreShadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.4, 5.4)), coreShadowMat);
  coreShadow.rotation.x = -Math.PI / 2;
  coreShadow.position.y = 0.015;
  coreGroup.add(coreShadow);

  // Smooth rounded porcelain & pastel-sky stepped base
  const baseStep1 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.95, 2.15, 0.26, 36)),
    mats.porcelainBase
  );
  baseStep1.position.y = 0.13;
  baseStep1.castShadow = true;
  baseStep1.receiveShadow = true;
  coreGroup.add(baseStep1);

  const baseStep2 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.52, 1.72, 0.24, 36)),
    mats.pastelSkyBase
  );
  baseStep2.position.y = 0.38;
  baseStep2.castShadow = true;
  baseStep2.receiveShadow = true;
  coreGroup.add(baseStep2);

  const collarRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.42, 0.05, 14, 42)),
    mats.porcelainBase
  );
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 0.52;
  coreGroup.add(collarRing);

  // Cute fluffy cloud puffs nestled around the pavilion base
  for (let i = 0; i < 4; i++) {
    const cAngle = (i * Math.PI) / 2 + Math.PI / 4;
    const baseCloud = createCuteCloudPuff(trackGeo, mats.cloudPuffWhite, mats.cloudPuffMist, 0.62);
    baseCloud.position.set(Math.cos(cAngle) * 1.68, 0.28, Math.sin(cAngle) * 1.68);
    baseCloud.rotation.y = -cAngle;
    coreGroup.add(baseCloud);
  }

  // 4 smooth rounded porcelain arches/pillars
  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 2.05, 16));
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const pillar = new THREE.Mesh(pillarGeo, mats.porcelainBase);
    pillar.position.set(Math.cos(angle) * 1.15, 1.54, Math.sin(angle) * 1.15);
    pillar.castShadow = true;
    coreGroup.add(pillar);
  }

  // Glowing rounded pastel core gem
  const coreCrystal = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.62, 1)),
    mats.pastelCorePearl
  );
  coreCrystal.position.y = 1.62;
  coreCrystal.castShadow = true;
  coreGroup.add(coreCrystal);

  // Frosted pastel glass dome sleeve
  const coreGlass = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.02, 1.02, 1.85, 32, 1, true)),
    mats.glassVault
  );
  coreGlass.position.y = 1.56;
  coreGlass.renderOrder = 2;
  coreGroup.add(coreGlass);

  // Dual rotating pastel orbital rings
  const coreRingOuter = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.48, 0.036, 14, 52)),
    mats.skyHalo
  );
  coreRingOuter.position.y = 1.64;
  coreRingOuter.rotation.x = Math.PI * 0.36;
  coreGroup.add(coreRingOuter);

  const coreRingInner = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.24, 0.028, 14, 52)),
    mats.lavenderHalo
  );
  coreRingInner.position.y = 1.64;
  coreRingInner.rotation.x = -Math.PI * 0.32;
  coreGroup.add(coreRingInner);

  // Cute rounded Cloud Pavilion crown cap with cloud puff topper
  const coreCap = new THREE.Group();
  coreCap.position.y = 2.62;
  const capDisk = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.96, 1.24, 0.2, 36)),
    mats.pastelSkyBase
  );
  capDisk.castShadow = true;
  const crownCloud = createCuteCloudPuff(trackGeo, mats.cloudPuffWhite, mats.cloudPuffMist, 0.92);
  crownCloud.position.y = 0.22;
  coreCap.add(capDisk, crownCloud);
  coreGroup.add(coreCap);

  // --- 2. GENTLE FLOATING SKY MINI-CLOUDS ---
  const floatingClouds: FloatingCloudHandle[] = [];
  const cloudSpots: Array<{pos: [number, number, number]; scale: number; speed: number; phase: number}> = [
    {pos: [-4.6, 3.6, -3.4], scale: 0.72, speed: 0.85, phase: 0},
    {pos: [4.9, 3.9, -2.9], scale: 0.65, speed: 0.72, phase: 1.7},
    {pos: [-3.9, 4.1, 4.2], scale: 0.58, speed: 0.92, phase: 3.1},
    {pos: [4.2, 3.4, 4.5], scale: 0.68, speed: 0.8, phase: 4.5},
  ];
  for (const spot of cloudSpots) {
    const cloudGrp = createCuteCloudPuff(trackGeo, mats.cloudPuffWhite, mats.cloudPuffMist, spot.scale);
    const basePos = new THREE.Vector3(...spot.pos);
    cloudGrp.position.copy(basePos);
    root.add(cloudGrp);
    floatingClouds.push({
      group: cloudGrp,
      basePos,
      speed: spot.speed,
      phase: spot.phase,
    });
  }

  // --- 3. RADIAL PASTEL BUCKET PODS ---
  const visibleBuckets = buckets.slice(0, 8);
  const bucketPods: BucketPodHandle[] = [];
  const podRadius = visibleBuckets.length <= 5 ? 5.1 : 5.7;

  const podShadowMat = new THREE.MeshBasicMaterial({
    map: mats.shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  tempMaterials.push(podShadowMat);

  visibleBuckets.forEach((spec, idx) => {
    const theme = getBucketPastelTheme(spec.name, idx);
    const angle = (idx / Math.max(1, visibleBuckets.length)) * Math.PI * 2 - Math.PI / 2;
    const bx = Math.cos(angle) * podRadius;
    const bz = Math.sin(angle) * podRadius;

    const podGroup = new THREE.Group();
    podGroup.position.set(bx, 0, bz);
    root.add(podGroup);

    // Contact shadow
    const pShadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.0, 3.0)), podShadowMat);
    pShadow.rotation.x = -Math.PI / 2;
    pShadow.position.y = 0.015;
    podGroup.add(pShadow);

    // Soft pastel accent material unique to this bucket pod
    const podPastelMat = new THREE.MeshPhysicalMaterial({
      color: theme.hexNum,
      metalness: 0.06,
      roughness: 0.34,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    });
    const hoverRingMat = new THREE.MeshStandardMaterial({
      color: theme.hexNum,
      emissive: theme.hexNum,
      emissiveIntensity: 0.28,
      metalness: 0.15,
      roughness: 0.28,
    });
    tempMaterials.push(podPastelMat, hoverRingMat);

    // Smooth rounded porcelain base pedestal + pastel collar
    const pedBase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.04, 1.16, 0.22, 32)),
      mats.porcelainBase
    );
    pedBase.position.y = 0.11;
    pedBase.castShadow = true;
    pedBase.receiveShadow = true;
    podGroup.add(pedBase);

    const pedCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.92, 0.99, 0.16, 32)),
      podPastelMat
    );
    pedCollar.position.y = 0.3;
    pedCollar.castShadow = true;
    podGroup.add(pedCollar);

    // Pastel halo ring around pedestal
    const hoverRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.96, 0.036, 12, 40)),
      hoverRingMat
    );
    hoverRing.rotation.x = Math.PI / 2;
    hoverRing.position.y = 0.4;
    podGroup.add(hoverRing);

    // Frosted glass container dome
    const glassShield = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.76, 0.76, 1.45, 28, 1, true)),
      mats.glassVault
    );
    glassShield.position.y = 1.12;
    glassShield.renderOrder = 2;
    podGroup.add(glassShield);

    // Cute rounded pastel top cap with pearl finial
    const topCap = new THREE.Group();
    topCap.position.y = 1.9;
    const capPlate = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.68, 0.84, 0.16, 32)),
      podPastelMat
    );
    capPlate.castShadow = true;
    const capRim = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.18, 16, 14)),
      mats.porcelainBase
    );
    capRim.position.y = 0.16;
    capRim.castShadow = true;
    topCap.add(capPlate, capRim);
    podGroup.add(topCap);

    // Dynamic 3D pastel document cards stacked inside the pod
    const docCount = Math.min(10, Math.max(spec.fileCount, 0));
    const docSlabs: THREE.Mesh[] = [];
    const slabGeo = trackGeo(new THREE.BoxGeometry(0.78, 0.085, 0.58));
    for (let s = 0; s < docCount; s++) {
      const fmt = spec.formats[s % Math.max(1, spec.formats.length)] || 'PDF';
      const slab = new THREE.Mesh(slabGeo, mats.formatDocs[fmt]);
      slab.position.set(0, 0.48 + s * 0.125, 0);
      slab.rotation.y = (s % 2 === 0 ? 1 : -1) * 0.12 + idx * 0.25;
      slab.castShadow = true;
      slab.userData.baseY = slab.position.y;
      slab.userData.stackIndex = s;
      podGroup.add(slab);
      docSlabs.push(slab);
    }

    // Invisible raycast proxy cylinder for crisp click/hover targeting
    const proxyMat = new THREE.MeshBasicMaterial({visible: false});
    tempMaterials.push(proxyMat);
    const proxyMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 1.15, 2.3, 12)), proxyMat);
    proxyMesh.position.y = 1.15;
    proxyMesh.userData.bucketId = spec.id;
    podGroup.add(proxyMesh);

    // Soft pastel curved ribbon conduit from Core Cloud Pavilion to Bucket Pod
    const startPt = new THREE.Vector3(Math.cos(angle) * 1.72, 0.24, Math.sin(angle) * 1.72);
    const midPt = new THREE.Vector3(
      Math.cos(angle) * (podRadius * 0.52),
      0.08,
      Math.sin(angle) * (podRadius * 0.52)
    );
    const endPt = new THREE.Vector3(
      Math.cos(angle) * (podRadius - 1.05),
      0.22,
      Math.sin(angle) * (podRadius - 1.05)
    );
    const curve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 24, 0.045, 10, false));
    const tubeMesh = new THREE.Mesh(tubeGeo, mats.fiberConduit);
    root.add(tubeMesh);

    bucketPods.push({
      spec,
      root: podGroup,
      glassShield,
      topCap,
      hoverRing,
      docSlabs,
      proxyMesh,
      curve,
      basePosition: new THREE.Vector3(bx, 0, bz),
      hoverAmount: 0,
    });
  });

  // --- 4. INSTANCED PASTEL PEARL DATA PACKETS TRAVELING ALONG CONDUITS ---
  let packetsMesh: THREE.InstancedMesh | null = null;
  if (bucketPods.length > 0) {
    const packetsPerPod = 3;
    const totalPackets = bucketPods.length * packetsPerPod;
    const pktGeo = trackGeo(new THREE.SphereGeometry(0.08, 12, 10));
    packetsMesh = new THREE.InstancedMesh(pktGeo, mats.packetGlow, totalPackets);
    packetsMesh.frustumCulled = false;
    root.add(packetsMesh);
  }

  return {
    root,
    coreRingOuter,
    coreRingInner,
    coreCrystal,
    coreCap,
    floatingClouds,
    bucketPods,
    packetsMesh,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      tempMaterials.forEach((m) => m.dispose());
    },
  };
}
