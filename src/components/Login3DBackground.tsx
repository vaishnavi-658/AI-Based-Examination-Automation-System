import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function Login3DBackground() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Software WebGL detection (only used for rendering cost & frame pacing)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(0x071538);
    scene.background = bgColor;
    scene.fog = new THREE.FogExp2(0x071538, 0.042);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 120);
    camera.position.set(0, 1.2, 13.5);

    // Studio reflection environment for metallic & crystal surfaces
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Balanced 3-point lighting rig (warm key, cool hemisphere fill, electric cobalt rim)
    const hemiLight = new THREE.HemisphereLight(0x7cb3ff, 0x09132e, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.8);
    keyLight.position.set(7, 9, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x3b82f6, 2.2);
    rimLight.position.set(-8, 4, -6);
    scene.add(rimLight);

    const accentPoint = new THREE.PointLight(0x38bdf8, 4.5, 24, 1.5);
    accentPoint.position.set(0, 2.5, 4);
    scene.add(accentPoint);

    // Shared disposable pools
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    // Materials
    const brushedCobaltMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      metalness: 0.85,
      roughness: 0.24,
    });
    const platinumMetalMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.92,
      roughness: 0.18,
    });
    const sapphireGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      metalness: 0.08,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.52 : 0.78,
    });
    const wireAccentMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });
    const nodeGlowMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x2563eb,
      emissiveIntensity: 1.4,
      metalness: 0.3,
      roughness: 0.25,
    });
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.22,
    });

    materials.push(
      brushedCobaltMat,
      platinumMetalMat,
      sapphireGlassMat,
      wireAccentMat,
      nodeGlowMat,
      lineMat
    );

    // 1. Composite 3D Orbital Academic-Neural Assembly (left & right framing the centered login card)
    function createOrbitalCore(scale: number): THREE.Group {
      const group = new THREE.Group();

      const coreGeo = new THREE.IcosahedronGeometry(1.15 * scale, 0);
      const coreMesh = new THREE.Mesh(coreGeo, sapphireGlassMat);
      group.add(coreMesh);

      const cageGeo = new THREE.IcosahedronGeometry(1.38 * scale, 0);
      const cageMesh = new THREE.Mesh(cageGeo, wireAccentMat);
      group.add(cageMesh);

      const ring1Geo = new THREE.TorusGeometry(1.95 * scale, 0.045 * scale, 16, 72);
      const ring1 = new THREE.Mesh(ring1Geo, platinumMetalMat);
      ring1.rotation.x = Math.PI / 2.4;
      group.add(ring1);

      const ring2Geo = new THREE.TorusGeometry(2.35 * scale, 0.032 * scale, 16, 84);
      const ring2 = new THREE.Mesh(ring2Geo, brushedCobaltMat);
      ring2.rotation.y = Math.PI / 3;
      ring2.rotation.x = -Math.PI / 5;
      group.add(ring2);

      // Satellite nodes along outer ring
      const satGeo = new THREE.OctahedronGeometry(0.14 * scale, 0);
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        const sat = new THREE.Mesh(satGeo, nodeGlowMat);
        sat.position.set(
          Math.cos(angle) * 2.35 * scale,
          Math.sin(angle) * 0.9 * scale,
          Math.sin(angle) * 2.1 * scale
        );
        group.add(sat);
      }

      geometries.push(coreGeo, cageGeo, ring1Geo, ring2Geo, satGeo);
      return group;
    }

    const leftCore = createOrbitalCore(1.25);
    leftCore.position.set(-6.2, 0.9, -2.5);
    scene.add(leftCore);

    const rightCore = createOrbitalCore(1.05);
    rightCore.position.set(6.4, -0.7, -3.2);
    scene.add(rightCore);

    // 2. Architectural Perspective Floor Grid + Horizon Glow
    const gridHelper = new THREE.GridHelper(64, 48, 0x2563eb, 0x132b63);
    gridHelper.position.y = -4.2;
    const gridMat = gridHelper.material;
    if (Array.isArray(gridMat)) {
      gridMat.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.32;
      });
    } else {
      gridMat.transparent = true;
      gridMat.opacity = 0.32;
    }
    scene.add(gridHelper);

    // 3. Instanced Floating Geometric Nodes (Neural Field)
    const nodeCount = 54;
    const instanceGeo = new THREE.OctahedronGeometry(0.14, 0);
    geometries.push(instanceGeo);
    const instancedNodes = new THREE.InstancedMesh(instanceGeo, nodeGlowMat, nodeCount);
    instancedNodes.frustumCulled = false;

    const nodeSeeds: {
      x: number;
      y: number;
      z: number;
      speed: number;
      phase: number;
      scale: number;
    }[] = [];

    const dummy = new THREE.Object3D();
    const tintColor = new THREE.Color();

    for (let i = 0; i < nodeCount; i++) {
      // Spread across width while keeping center clear for login card readability
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (2.6 + Math.random() * 9.5);
      const y = (Math.random() - 0.5) * 8.5;
      const z = -1.5 - Math.random() * 11;
      const scale = 0.7 + Math.random() * 0.9;
      nodeSeeds.push({
        x,
        y,
        z,
        speed: 0.35 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        scale,
      });

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      instancedNodes.setMatrixAt(i, dummy.matrix);

      tintColor.setHSL(0.58 + Math.random() * 0.06, 0.85, 0.62 + Math.random() * 0.18);
      instancedNodes.setColorAt(i, tintColor);
    }
    instancedNodes.instanceMatrix.needsUpdate = true;
    if (instancedNodes.instanceColor) instancedNodes.instanceColor.needsUpdate = true;
    instancedNodes.computeBoundingSphere();
    scene.add(instancedNodes);

    // 4. Subtle Neural Constellation Lines connecting nearby nodes
    const linePositions: number[] = [];
    for (let i = 0; i < nodeSeeds.length; i++) {
      for (let j = i + 1; j < nodeSeeds.length; j++) {
        const a = nodeSeeds[i];
        const b = nodeSeeds[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 15) {
          linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    geometries.push(lineGeo);
    const constellationLines = new THREE.LineSegments(lineGeo, lineMat);
    scene.add(constellationLines);

    // Pointer parallax listener
    function handlePointerMove(e: PointerEvent) {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      pointerRef.current.x = nx;
      pointerRef.current.y = ny;
    }
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    // Resize listener
    function handleResize() {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener('resize', handleResize);

    // WebGL context loss safety
    function onContextLost(event: Event) {
      event.preventDefault();
    }
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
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

      if (!prefersReducedMotion) {
        leftCore.rotation.y += delta * 0.28;
        leftCore.rotation.x = Math.sin(elapsed * 0.4) * 0.22;
        leftCore.position.y = 0.9 + Math.sin(elapsed * 0.7) * 0.25;

        rightCore.rotation.y -= delta * 0.24;
        rightCore.rotation.z = Math.cos(elapsed * 0.35) * 0.2;
        rightCore.position.y = -0.7 + Math.cos(elapsed * 0.65) * 0.25;

        for (let i = 0; i < nodeCount; i++) {
          const s = nodeSeeds[i];
          const bob = Math.sin(elapsed * s.speed + s.phase) * 0.28;
          dummy.position.set(s.x, s.y + bob, s.z);
          dummy.rotation.set(elapsed * 0.4 + s.phase, elapsed * 0.5, 0);
          dummy.scale.setScalar(s.scale);
          dummy.updateMatrix();
          instancedNodes.setMatrixAt(i, dummy.matrix);
        }
        instancedNodes.instanceMatrix.needsUpdate = true;

        // Smooth exponential damping for camera parallax
        const targetCamX = pointerRef.current.x * 1.15;
        const targetCamY = 1.2 + pointerRef.current.y * 0.65;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4, delta);
      }

      camera.lookAt(0, 0, -2);
      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      envTarget.dispose();
      gridHelper.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
      style={{
        background: 'radial-gradient(circle at 50% 35%, #163e9c 0%, #071538 72%, #040b20 100%)',
      }}
    />
  );
}
