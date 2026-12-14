import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Globe from 'react-globe.gl';
import * as THREE from 'three';

/**
 * three-globe computes: widthSegments = round(360 / globeCurvatureResolution)
 * heightSegments = widthSegments / 2
 * So 360/128 => 128 × 64 — smooth sphere (faceting was from e.g. 72 → only 5 segments!).
 */
const GLOBE_CURVATURE_RESOLUTION = 360 / 128;

const TEX_EARTH_COLOR = '/textures/earth-dark-cyber.jpg';
const TEX_EARTH_TOPOLOGY = '/textures/earth-topology.png';
const TEX_EARTH_NIGHT = '/textures/earth-night.jpg';

const SPHERE_WIDTH_SEGMENTS = 128;
const SPHERE_HEIGHT_SEGMENTS = 128;

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function rgbaAtAlpha(rgba, alpha) {
  const m = rgba.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (!m) return rgba;
  const [, r, g, b] = m;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function loadTexture(url) {
  return new Promise((resolve, reject) => {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.anisotropy = 8;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

/** Offline fallback equirectangular-style canvas (no network). */
function makeFallbackEarthTextureDataUrl() {
  const canvas = document.createElement('canvas');
  const w = 2048;
  const h = 1024;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grd = ctx.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, '#020810');
  grd.addColorStop(0.5, '#031018');
  grd.addColorStop(1, '#020814');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);

  function proj(lat, lng) {
    return [((lng + 180) / 360) * w, ((90 - lat) / 180) * h];
  }

  function poly(pts, fill, stroke) {
    ctx.beginPath();
    pts.forEach(([lat, lng], i) => {
      const [x, y] = proj(lat, lng);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  const land = 'rgba(28, 72, 52, 0.95)';
  const coast = 'rgba(0, 190, 210, 0.35)';

  poly(
    [
      [72, -168],
      [68, -140],
      [62, -100],
      [52, -82],
      [48, -66],
      [35, -75],
      [18, -82],
      [10, -97],
      [22, -118],
      [45, -130],
      [65, -168],
      [72, -168],
    ],
    land,
    coast
  );
  poly(
    [
      [12, -82],
      [5, -35],
      [-55, -35],
      [-55, -75],
      [12, -82],
    ],
    land,
    coast
  );
  poly(
    [
      [38, -18],
      [38, 52],
      [-35, 52],
      [-35, -18],
    ],
    land,
    coast
  );
  poly(
    [
      [75, -25],
      [75, 40],
      [35, 40],
      [35, 36],
      [-10, 36],
      [-10, 72],
      [-25, 72],
      [-25, 55],
      [35, 55],
      [35, 15],
      [60, 12],
      [75, 25],
    ],
    land,
    coast
  );
  poly(
    [
      [12, 60],
      [12, 150],
      [55, 150],
      [75, 130],
      [55, 48],
      [40, 48],
      [30, 35],
      [25, 65],
      [12, 60],
    ],
    land,
    coast
  );
  poly(
    [
      [-10, 110],
      [-10, 155],
      [-45, 155],
      [-45, 110],
    ],
    land,
    coast
  );

  ctx.fillStyle = 'rgba(0, 220, 255, 0.04)';
  const rand = mulberry32(4242);
  for (let i = 0; i < 1200; i += 1) {
    const lat = -55 + rand() * 125;
    const lng = -180 + rand() * 360;
    const [x, y] = proj(lat, lng);
    ctx.fillRect(x, y, 1.2, 1.2);
  }

  return canvas.toDataURL('image/png');
}

const ARC_POOL = [
  {
    name: 'India → USA',
    startLat: 20.5937,
    startLng: 78.9629,
    endLat: 37.0902,
    endLng: -95.7129,
    color: ['rgba(0, 224, 255, 0.92)', 'rgba(0, 224, 255, 0.06)'],
    dashPhase: 0,
  },
  {
    name: 'China → Germany',
    startLat: 35.8617,
    startLng: 104.1954,
    endLat: 50.1109,
    endLng: 8.6821,
    color: ['rgba(0, 210, 255, 0.88)', 'rgba(0, 210, 255, 0.06)'],
    dashPhase: 0.12,
  },
  {
    name: 'Russia → Japan',
    startLat: 55.7558,
    startLng: 37.6173,
    endLat: 35.6762,
    endLng: 139.6503,
    color: ['rgba(255, 160, 60, 0.9)', 'rgba(255, 140, 0, 0.06)'],
    dashPhase: 0.24,
  },
  {
    name: 'UAE → India',
    startLat: 25.2048,
    startLng: 55.2708,
    endLat: 28.6139,
    endLng: 77.209,
    color: ['rgba(255, 70, 70, 0.9)', 'rgba(255, 60, 60, 0.06)'],
    dashPhase: 0.36,
  },
  {
    name: 'UK → India',
    startLat: 51.5072,
    startLng: -0.1276,
    endLat: 19.076,
    endLng: 72.8777,
    color: ['rgba(0, 230, 255, 0.82)', 'rgba(0, 224, 255, 0.06)'],
    dashPhase: 0.48,
  },
  {
    name: 'Brazil → USA',
    startLat: -23.5505,
    startLng: -46.6333,
    endLat: 40.7128,
    endLng: -74.006,
    color: ['rgba(0, 200, 255, 0.78)', 'rgba(0, 200, 255, 0.06)'],
    dashPhase: 0.6,
  },
  {
    name: 'Australia → Singapore',
    startLat: -33.8688,
    startLng: 151.2093,
    endLat: 1.3521,
    endLng: 103.8198,
    color: ['rgba(0, 215, 255, 0.85)', 'rgba(0, 200, 255, 0.06)'],
    dashPhase: 0.18,
  },
  {
    name: 'South Korea → Canada',
    startLat: 37.5665,
    startLng: 126.978,
    endLat: 45.4215,
    endLng: -75.6972,
    color: ['rgba(255, 130, 70, 0.82)', 'rgba(255, 120, 40, 0.06)'],
    dashPhase: 0.54,
  },
];

// Illustrative routes used in the dashboard preview. Coordinates are start/end latitudes and longitudes.
const HERO_ROUTES = [
  [19, 73, -1, 36], [20, 79, 1, 104], [28, 77, 36, 140],
  [-33, 151, 20, 79], [25, 55, -26, 28], [1, 104, -34, 18],
  [13, 80, 30, 31], [1, 104, 39, 116], [35, 104, 54, -7],
  [35, 140, -33, 151], [18, 73, 6, -4], [12, 77, 23, -30],
  [15, 100, -9, 178], [51, 0, -15, 39], [19, 73, 34, 179],
  [21, 78, 42, -12], [22, 32, -17, -23], [6, 121, 33, 169],
  // Keep connections visible when the Americas and the Pacific rotate into view.
  [37, -122, 41, -74], [41, -74, -23, -46], [19, -99, -12, -77],
  [34, -118, 21, -158], [49, -123, 35, 140], [-33, -71, -37, 175],
  [21, -158, -17, -149], [-34, -58, -12, -77], [4, -74, 26, -80],
];
const HERO_ARCS = [
  ...ARC_POOL.slice(1),
  ...HERO_ROUTES.map(([startLat, startLng, endLat, endLng], index) => ({
    startLat, startLng, endLat, endLng, dashPhase: index * 0.15,
  })),
];
const HERO_COLORS = ['#25e2ff', '#157afa', '#4cc9ff'];

function findGlobeSurfaceMesh(scene) {
  let found = null;
  scene.traverse((obj) => {
    if (found || !obj.isMesh || !obj.material) return;
    if (obj.__globeObjType === 'atmosphere') return;
    if (obj.parent?.__globeObjType !== 'globe') return;
    if (obj.geometry?.type !== 'SphereGeometry') return;
    found = obj;
  });
  return found;
}

function ensureSphereGeometry(mesh, radius) {
  const g = mesh.geometry;
  const ok =
    g?.type === 'SphereGeometry' &&
    g.parameters?.widthSegments === SPHERE_WIDTH_SEGMENTS &&
    g.parameters?.heightSegments === SPHERE_HEIGHT_SEGMENTS &&
    Math.abs((g.parameters?.radius ?? 0) - radius) < 1e-6;
  if (ok) return;
  if (g) g.dispose();
  mesh.geometry = new THREE.SphereGeometry(radius, SPHERE_WIDTH_SEGMENTS, SPHERE_HEIGHT_SEGMENTS);
}

function configureGlobeEarthMaterial(mesh, nightTex) {
  const m = mesh.material;
  if (!m || !m.map) return;

  m.color = new THREE.Color(0xffffff);
  m.emissive = new THREE.Color(0x223344);
  m.emissiveIntensity = nightTex ? 0.32 : 0.06;
  if (nightTex) {
    if (m.emissiveMap && m.emissiveMap !== nightTex) m.emissiveMap.dispose();
    m.emissiveMap = nightTex;
    m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
  } else if (m.emissiveMap) {
    m.emissiveMap = null;
  }
  m.shininess = 18;
  m.specular = new THREE.Color(0x555555);
  m.bumpScale = 0.05;
  m.opacity = 1;
  m.transparent = false;
  m.depthWrite = true;
  m.side = THREE.FrontSide;
  if (m.map) {
    m.map.colorSpace = THREE.SRGBColorSpace;
    m.map.anisotropy = Math.min(16, m.map.anisotropy || 8);
  }
  if (m.bumpMap) {
    m.bumpMap.colorSpace = THREE.NoColorSpace;
  }
  m.needsUpdate = true;
}

function styleGraticules(scene) {
  scene.traverse((obj) => {
    if (obj.type !== 'LineSegments' || !obj.material) return;
    const mat = obj.material;
    if (typeof mat.opacity === 'number' && Math.abs(mat.opacity - 0.1) < 0.001) {
      mat.color.setHex(0x66ddff);
      mat.opacity = 0.16;
      mat.transparent = true;
    }
  });
}

export default function CyberGlobe({ hero = false, label = '' }) {
  const containerRef = useRef(null);
  const globeRef = useRef(null);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const nightTexRef = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  // The dashboard globe has its own pause control (Space).
  const motionStopped = paused || (!hero && reducedMotion);
  const [activeArcKeys, setActiveArcKeys] = useState(() => [0, 1, 2, 3, 4]);

  const activeArcs = useMemo(
    () => hero ? HERO_ARCS : activeArcKeys.map((k) => ARC_POOL[k]).filter(Boolean),
    [hero, activeArcKeys]
  );

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (hero || reducedMotion) return;
    const rotate = () => {
      setActiveArcKeys((prev) => {
        const rand = mulberry32(Date.now() % 100000 + prev.reduce((a, b) => a + b, 0));
        const count = 5 + Math.floor(rand() * 4);
        const next = new Set();
        let guard = 0;
        while (next.size < count && guard < 80) {
          guard += 1;
          next.add(Math.floor(rand() * ARC_POOL.length));
        }
        return [...next];
      });
    };
    const id = window.setInterval(rotate, 10000);
    return () => window.clearInterval(id);
  }, [hero, reducedMotion]);

  const syncEarthMesh = useCallback((globe) => {
    if (!globe?.scene || !globe.getGlobeRadius) return false;
    const scene = globe.scene();
    const r = globe.getGlobeRadius();
    const mesh = findGlobeSurfaceMesh(scene);
    if (!mesh) return false;

    if (!mesh.__veyronConfigured) {
      ensureSphereGeometry(mesh, r);
      configureGlobeEarthMaterial(mesh, nightTexRef.current);
      styleGraticules(scene);
      mesh.__veyronConfigured = true;
    }
    return true;
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadTexture(TEX_EARTH_NIGHT)
      .then((tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        nightTexRef.current = tex;
        const globe = globeRef.current;
        if (globe?.scene) {
          const mesh = findGlobeSurfaceMesh(globe.scene());
          if (mesh) configureGlobeEarthMaterial(mesh, tex);
        }
      })
      .catch((err) => {
        console.warn('[CyberGlobe] Night texture offline fallback:', err);
      });
    return () => {
      cancelled = true;
      if (nightTexRef.current) {
        nightTexRef.current.dispose();
        nightTexRef.current = null;
      }
    };
  }, []);

  const applyGlobeVisualConfig = useCallback(
    (globe) => {
      if (!globe?.renderer || !globe?.scene) return;

      const renderer = globe.renderer();
      renderer.setClearColor(0x000000, 0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = hero ? 1.34 : 1.05;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

      const scene = globe.scene();
      scene.fog = null;

      const ambient = new THREE.AmbientLight(0xffffff, hero ? 1.05 : 0.38);
      const key = new THREE.DirectionalLight(0xffffff, 1.05);
      key.position.set(6, 4, 10);
      const fill = new THREE.DirectionalLight(0xb8dcff, 0.45);
      fill.position.set(-8, -2, -6);
      const rim = new THREE.DirectionalLight(0xaaccff, 0.28);
      rim.position.set(-4, 8, -10);
      globe.lights([ambient, key, fill, rim]);

      if (globe.controls) {
        const controls = globe.controls();
        if (controls) {
          controls.autoRotateSpeed = hero ? 1.1 : 0.85;
          controls.enableDamping = true;
          controls.dampingFactor = 0.082;
          controls.enablePan = false;
          controls.enableZoom = false;
          controls.rotateSpeed = hero ? 0.65 : 0.32;
          controls.minPolarAngle = Math.PI * 0.22;
          controls.maxPolarAngle = Math.PI * 0.78;
          controls.update?.();
        }
      }

      if (hero) globe.pointOfView({ lat: 16, lng: 88, altitude: 2.28 }, 0);
      else globe.pointOfView({ lat: 18, lng: 74, altitude: 1.75 }, reducedMotion ? 0 : 750);
      syncEarthMesh(globe);
    },
    [syncEarthMesh, reducedMotion, hero]
  );

  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;
    let visible = true;
    const sync = () => {
      const running = visible && !document.hidden;
      globe.controls().autoRotate = running && !motionStopped;
      if (running) globe.resumeAnimation();
      else globe.pauseAnimation();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(containerRef.current);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [ready, motionStopped]);

  function rotateByKey(event) {
    const globe = globeRef.current;
    if (!globe) return;
    if (event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) setPaused(value => !value);
      return;
    }
    const steps = { ArrowLeft: [0, -10], ArrowRight: [0, 10], ArrowUp: [10, 0], ArrowDown: [-10, 0] };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const { lat, lng } = globe.pointOfView();
    globe.pointOfView({ lat: Math.max(-50, Math.min(50, lat + step[0])), lng: lng + step[1] }, 0);
  }

  const bgParticles = useMemo(() => {
    const rand = mulberry32(9001);
    return Array.from({ length: 72 }, () => ({
      kind: 'bg',
      lat: -75 + rand() * 150,
      lng: -180 + rand() * 360,
      altitude: 0.14 + rand() * 0.22,
      size: 0.035 + rand() * 0.035,
      color: 'rgba(120, 220, 255, 0.18)',
    }));
  }, []);

  const points = useMemo(() => {
    const rand = mulberry32(1337);
    const regions = [
      { lat0: 15, lat1: 60, lng0: -130, lng1: -60, n: 380 },
      { lat0: -55, lat1: 15, lng0: -80, lng1: -35, n: 260 },
      { lat0: 35, lat1: 70, lng0: -10, lng1: 40, n: 300 },
      { lat0: -35, lat1: 35, lng0: -20, lng1: 50, n: 320 },
      { lat0: 5, lat1: 60, lng0: 60, lng1: 150, n: 560 },
      { lat0: -45, lat1: -10, lng0: 110, lng1: 155, n: 200 },
    ];

    const landDots = [];
    for (const r of regions) {
      for (let i = 0; i < r.n; i += 1) {
        const lat = r.lat0 + (r.lat1 - r.lat0) * rand();
        const lng = r.lng0 + (r.lng1 - r.lng0) * rand();
        const p = 0.5 + 0.5 * Math.sin(lat * 0.22 + lng * 0.16);
        if (rand() > p) continue;
        const hot = rand() > 0.9;
        landDots.push({
          kind: 'land',
          lat,
          lng,
          altitude: 0.006 + rand() * 0.012,
          size: hot ? 0.16 : 0.105,
          color: hot ? 'rgba(255, 150, 70, 0.42)' : 'rgba(0, 235, 255, 0.38)',
        });
      }
    }

    const endpoints = activeArcs.flatMap((a) => [
      {
        kind: 'endpoint',
        lat: a.startLat,
        lng: a.startLng,
        color: hero ? '#a5f9ff' : a.color[0],
        size: hero ? 0.88 : 0.42,
        altitude: hero ? 0.012 : 0.024,
      },
      {
        kind: 'endpoint',
        lat: a.endLat,
        lng: a.endLng,
        color: hero ? '#a5f9ff' : a.color[0],
        size: hero ? 0.75 : 0.36,
        altitude: hero ? 0.012 : 0.022,
      },
    ]);

    return [...bgParticles, ...landDots, ...endpoints];
  }, [activeArcs, bgParticles, hero]);

  const rings = useMemo(
    () =>
      activeArcs.map((a) => ({
        lat: a.startLat,
        lng: a.startLng,
        maxR: 1.22,
        propagationSpeed: 1.02,
        repeatPeriod: 3200,
        color: hero ? 'rgba(50, 207, 255, 0.4)' : rgbaAtAlpha(a.color[0], 0.28),
      })),
    [activeArcs, hero]
  );

  useEffect(() => {
    if (!containerRef.current) return;
    const update = () => {
      const el = containerRef.current;
      if (!el) return;
      setSize({
        width: Math.max(0, el.clientWidth || 0),
        height: Math.max(0, el.clientHeight || 0),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const handleGlobeReady = useCallback(() => {
    let attempts = 0;
    const run = () => {
      const globe = globeRef.current;
      if (!containerRef.current || attempts++ >= 30) return;
      if (!globe?.controls) {
        requestAnimationFrame(run);
        return;
      }
      applyGlobeVisualConfig(globe);
      setReady(true);

      // Bounded mesh sync loop (polls up to 30 animation frames until surface mesh is mounted)
      let frames = 0;
      const maxFrames = 30;
      const checkMesh = () => {
        if (globeRef.current !== globe) return;
        const done = syncEarthMesh(globe);
        if (!done && frames < maxFrames) {
          frames++;
          requestAnimationFrame(checkMesh);
        }
      };
      requestAnimationFrame(checkMesh);
    };
    queueMicrotask(run);
  }, [applyGlobeVisualConfig, syncEarthMesh]);

  const globeYOffset = size.height > 0 ? Math.round(size.height * (hero ? 0.012 : 0.022)) : 0;

  return (
    <div ref={containerRef} className="absolute inset-0 z-0 h-full w-full">
      {hero && !ready && <img src="/globe-poster.webp" className="absolute inset-0 w-full h-full" alt="" />}
      <div
        className={hero ? 'globe-interactive h-full' + (ready ? '' : ' globe-starting') : 'h-full'}
        role={hero ? 'group' : undefined}
        aria-label={hero ? label : undefined}
        tabIndex={hero && ready ? 0 : undefined}
        onKeyDown={hero ? rotateByKey : undefined}
      >
        {size.width > 0 && size.height > 0 ? (
          <Globe
            ref={globeRef}
            animateIn={false}
            waitForGlobeReady
            width={size.width}
            height={size.height}
            globeOffset={[0, globeYOffset]}
            backgroundColor="rgba(0,0,0,0)"
            globeImageUrl={TEX_EARTH_COLOR}
            bumpImageUrl={TEX_EARTH_TOPOLOGY}
            showGraticules
            globeCurvatureResolution={GLOBE_CURVATURE_RESOLUTION}
            showAtmosphere
            atmosphereColor={hero ? '#4b99f6' : '#5ae1ff'}
            atmosphereAltitude={hero ? 0.135 : 0.21}
            onGlobeReady={handleGlobeReady}
            arcsData={activeArcs}
            arcColor={(d) => hero ? HERO_COLORS : d.color}
            arcStartAltitude={() => 0.004}
            arcEndAltitude={() => 0.004}
            arcAltitude={() => null}
            arcAltitudeAutoScale={hero ? 0.4 : 0.38}
            arcStroke={hero ? 0.68 : 0.4}
            arcCurveResolution={128}
            arcCircularResolution={8}
            arcDashLength={hero ? 0.56 : 0.36}
            arcDashGap={hero ? 0.36 : 2.0}
            arcDashInitialGap={(d) => d.dashPhase ?? 0}
            arcDashAnimateTime={motionStopped ? 0 : hero ? 2400 : 4400}
            pointsData={points}
            pointLat={(d) => d.lat}
            pointLng={(d) => d.lng}
            pointColor={(d) => d.color}
            pointAltitude={(d) => d.altitude ?? 0.02}
            pointRadius={(d) => d.size}
            pointsMerge
            ringsData={motionStopped ? [] : rings}
            ringLat={(d) => d.lat}
            ringLng={(d) => d.lng}
            ringColor={(d) => d.color}
            ringMaxRadius={(d) => d.maxR}
            ringPropagationSpeed={(d) => d.propagationSpeed}
            ringRepeatPeriod={(d) => d.repeatPeriod}
          />
        ) : null}
      </div>
    </div>
  );
}
