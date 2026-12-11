import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { RobotJoint, RobotModelId, RobotPosture, VelocityInput } from '../types/unitree';
import { buildG1Rig, buildGo2Rig, updateRobotKinematics, type RobotRig } from '../three/unitreeModels';

export type CameraPreset = 'orbit' | 'front' | 'side' | 'top';

interface RobotViewport3DProps {
  modelId: RobotModelId;
  posture: RobotPosture;
  explodedFactor: number;
  lidarActive: boolean;
  headlightBrightness: number;
  joints: RobotJoint[];
  selectedPartKey: string | null;
  cameraPreset: CameraPreset;
  autoRotate: boolean;
  velocity: VelocityInput;
  onSelectPart: (partKey: string | null) => void;
}

const CAMERA_PRESET_POSITIONS: Record<RobotModelId, Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }>> = {
  'go2-pro-01': {
    orbit: { pos: [0.95, 0.72, 1.05], target: [0, 0.34, 0] },
    front: { pos: [0.0, 0.44, 1.25], target: [0, 0.34, 0] },
    side: { pos: [1.3, 0.46, 0.0], target: [0, 0.34, 0] },
    top: { pos: [0.0, 1.45, 0.12], target: [0, 0.32, 0] },
  },
  'g1-edu-01': {
    orbit: { pos: [1.35, 1.08, 1.48], target: [0, 0.68, 0] },
    front: { pos: [0.0, 0.85, 1.78], target: [0, 0.68, 0] },
    side: { pos: [1.75, 0.88, 0.0], target: [0, 0.68, 0] },
    top: { pos: [0.0, 2.05, 0.24], target: [0, 0.68, 0] },
  },
};

function createStudioGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0A0D12';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1;
    const step = 64;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function RobotViewport3D({
  modelId,
  posture,
  explodedFactor,
  lidarActive,
  headlightBrightness,
  joints,
  selectedPartKey,
  cameraPreset,
  autoRotate,
  velocity,
  onSelectPart,
}: RobotViewport3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    modelId,
    posture,
    explodedFactor,
    lidarActive,
    headlightBrightness,
    joints,
    selectedPartKey,
    autoRotate,
    velocity,
    onSelectPart,
  });

  propsRef.current = {
    modelId,
    posture,
    explodedFactor,
    lidarActive,
    headlightBrightness,
    joints,
    selectedPartKey,
    autoRotate,
    velocity,
    onSelectPart,
  };

  const presetTransitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(0.95, 0.72, 1.05),
    target: new THREE.Vector3(0, 0.34, 0),
  });

  useEffect(() => {
    const preset = CAMERA_PRESET_POSITIONS[modelId][cameraPreset];
    presetTransitionRef.current = {
      active: true,
      pos: new THREE.Vector3(...preset.pos),
      target: new THREE.Vector3(...preset.target),
    };
  }, [modelId, cameraPreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0d12);
    scene.fog = new THREE.FogExp2(0x0a0d12, 0.14);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 50);
    const initialCam = CAMERA_PRESET_POSITIONS[propsRef.current.modelId].orbit;
    camera.position.set(...initialCam.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.55;
    controls.maxDistance = 4.5;
    controls.maxPolarAngle = Math.PI * 0.49;

    controls.addEventListener('start', () => {
      presetTransitionRef.current.active = false;
    });

    // Studio Three-Point Lighting
    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x1e293b, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.2);
    keyLight.position.set(2.4, 3.8, 2.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 10;
    keyLight.shadow.camera.left = -1.6;
    keyLight.shadow.camera.right = 1.6;
    keyLight.shadow.camera.top = 1.6;
    keyLight.shadow.camera.bottom = -1.6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rimLight.position.set(-2.5, 2.2, -2.5);
    scene.add(rimLight);

    // Studio Ground Plane & Grid
    const gridTex = createStudioGridTexture();
    gridTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floorGeo = new THREE.PlaneGeometry(16, 16);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: gridTex,
      roughness: 0.72,
      metalness: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Contact Shadow Grounding
    const shadowTex = createContactShadowTexture();
    const contactGeo = new THREE.PlaneGeometry(1.15, 1.15);
    contactGeo.rotateX(-Math.PI / 2);
    const contactMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.position.y = 0.004;
    scene.add(contactShadow);

    // Dynamic Robot Rig Management
    let activeModelId: RobotModelId = propsRef.current.modelId;
    let currentRig: RobotRig = activeModelId === 'g1-edu-01' ? buildG1Rig() : buildGo2Rig();
    scene.add(currentRig.root);

    // 3D LiDAR Point-Cloud Ring (real-time SLAM perception visualization)
    const cloudCount = 360;
    const cloudPos = new Float32Array(cloudCount * 3);
    const cloudCol = new Float32Array(cloudCount * 3);
    for (let i = 0; i < cloudCount; i++) {
      const angle = (i / cloudCount) * Math.PI * 2;
      const ringIdx = i % 3;
      const baseRadius = 1.05 + ringIdx * 0.45 + Math.sin(angle * 5 + ringIdx) * 0.16;
      const height = ringIdx === 0 ? 0.04 : ringIdx === 1 ? 0.18 + Math.abs(Math.sin(angle * 3)) * 0.25 : 0.08;
      cloudPos[i * 3] = Math.cos(angle) * baseRadius;
      cloudPos[i * 3 + 1] = height;
      cloudPos[i * 3 + 2] = Math.sin(angle) * baseRadius;
      cloudCol[i * 3] = ringIdx === 1 ? 0.22 : 0.06;
      cloudCol[i * 3 + 1] = ringIdx === 1 ? 0.74 : 0.65;
      cloudCol[i * 3 + 2] = 0.98;
    }
    const cloudGeo = new THREE.BufferGeometry();
    cloudGeo.setAttribute('position', new THREE.BufferAttribute(cloudPos, 3));
    cloudGeo.setAttribute('color', new THREE.BufferAttribute(cloudCol, 3));
    const cloudMat = new THREE.PointsMaterial({
      size: 0.024,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const lidarCloud = new THREE.Points(cloudGeo, cloudMat);
    scene.add(lidarCloud);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting (distinguish click vs orbit drag)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverTime = 0;
    let hoveredPart: string | null = null;

    const getNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 6) return; // Was camera orbit/pan gesture
      getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(currentRig.clickables, false);
      if (hits.length > 0) {
        const partKey = hits[0].object.userData.partKey as string | undefined;
        propsRef.current.onSelectPart(partKey ?? null);
      } else {
        propsRef.current.onSelectPart(null);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 55) return;
      lastHoverTime = now;
      getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(currentRig.clickables, false);
      const hitKey = hits.length > 0 ? (hits[0].object.userData.partKey as string | undefined) ?? null : null;
      if (hitKey !== hoveredPart) {
        hoveredPart = hitKey;
        renderer.domElement.style.cursor = hitKey ? 'pointer' : 'grab';
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const highlightColor = new THREE.Color(0x0ea5e9);
    const hoverColor = new THREE.Color(0x38bdf8);
    const blackColor = new THREE.Color(0x000000);

    const tick = () => {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const state = propsRef.current;

      // Switch model if needed
      if (state.modelId !== activeModelId) {
        scene.remove(currentRig.root);
        currentRig.dispose();
        activeModelId = state.modelId;
        currentRig = activeModelId === 'g1-edu-01' ? buildG1Rig() : buildGo2Rig();
        scene.add(currentRig.root);
      }

      // Camera preset damping
      if (presetTransitionRef.current.active) {
        const destPos = presetTransitionRef.current.pos;
        const destTarget = presetTransitionRef.current.target;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, destPos.x, 7, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, destPos.y, 7, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, destPos.z, 7, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, destTarget.x, 7, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, destTarget.y, 7, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, destTarget.z, 7, delta);
        if (camera.position.distanceTo(destPos) < 0.01) {
          presetTransitionRef.current.active = false;
        }
      }

      controls.autoRotate = !isSoftwareGl && state.autoRotate;
      controls.autoRotateSpeed = 1.4;
      controls.update();

      // Update LiDAR visibility, point cloud sweep & Headlight intensity
      const lidarOn = state.lidarActive && state.posture !== 'estop';
      if (currentRig.lidarBeam) {
        currentRig.lidarBeam.visible = lidarOn;
      }
      lidarCloud.visible = lidarOn;
      if (lidarOn) {
        lidarCloud.rotation.y += delta * 0.9;
      }
      if (currentRig.headlightMat) {
        currentRig.headlightMat.emissiveIntensity =
          state.posture === 'estop' ? 0.1 : (state.headlightBrightness / 100) * 2.2;
      }

      // Highlight selected / hovered part
      currentRig.partMeshes.forEach((meshes, partKey) => {
        const isSelected = state.selectedPartKey === partKey;
        const isHovered = hoveredPart === partKey;
        for (const m of meshes) {
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat === currentRig.headlightMat) continue;
          if ('emissive' in mat) {
            if (isSelected) {
              mat.emissive.copy(highlightColor);
              mat.emissiveIntensity = 0.65;
            } else if (isHovered) {
              mat.emissive.copy(hoverColor);
              mat.emissiveIntensity = 0.25;
            } else {
              mat.emissive.copy(blackColor);
              mat.emissiveIntensity = 0;
            }
          }
        }
      });

      // Update robot kinematics
      updateRobotKinematics(
        currentRig,
        activeModelId,
        state.posture,
        state.explodedFactor,
        state.joints,
        state.velocity,
        elapsed,
        delta,
      );

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      currentRig.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      gridTex.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full touch-none select-none" aria-label="宇树机器人 360 度 3D 数字孪生视口" />;
}
