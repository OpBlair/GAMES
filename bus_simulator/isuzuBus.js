import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Isuzu F-Series 7th Gen FVR34UU-TDYN, 67 seats, 4x2  (1 unit = 1 metre)
 * Spec-sheet values used exactly:
 *   OL 12.72 | OW 2.60 | WB 7.07 | FOH 2.05 | ROH 3.60
 *   Tyres 315/80R22.5 on 9.00x22.5 rims | 370 L fuel tank | front steer axle, rear dual-tyre drive axle
 * Bus faces +X. Passenger door on the LEFT (-Z, kerb side), driver on the RIGHT (+Z, right-hand drive),
 * fuel tank on the right. Interior = the 67-seat plan (3+2 layout, 6-seat rear bench).
 */
export function createIsuzu67Seater4x2(options = {}) {
  const {
    bodyColor = 0xf4f5f7,   // brochure shows a white bus
    stripeColor = 0xd71920, // livery stripe
    accentColor = 0x1e2a4a, // thin second stripe
    destination = 'ISUZU F-SERIES',
    doorSide = -1, // -1 = left/kerb side (left-hand traffic, as in the brochure & Uganda); +1 = right
    seatColor = 0x1e3a8a, // seat fabric
  } = options;
  const tankSide = -doorSide; // fuel tank & filler are opposite the door

  // ---------- Spec dimensions ----------
  const L = 12.72, W = 2.6, WB = 7.07, FOH = 2.05, ROH = 3.6;
  const xF = L / 2;
  const xR = -L / 2;
  const frontAxleX = xF - FOH;          // +4.31
  const rearAxleX = frontAxleX - WB;    // -2.76  (=> ROH 3.60)
  const halfW = W / 2;
  const sillY = 0.52;
  const roofY = 3.1;
  const wheelR = 0.54;                  // 315/80R22.5 ~1.08 m dia
  const archR = 0.72;
  const tyreW = 0.32;
  const wheelZ = 1.09;                  // tyre centre-line from bus centre

  const bus = new THREE.Group();
  bus.name = 'Isuzu_FVR34UU_67seater';

  // ---------- Materials ----------
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: bodyColor, roughness: 0.38, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.15 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x22313f, roughness: 0.06, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.4, metalness: 0.2 });
  const plasticMat = new THREE.MeshStandardMaterial({ color: 0x20252b, roughness: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0c0e11, roughness: 0.9 });
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.8, metalness: 0.3 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b5260, roughness: 0.55, metalness: 0.6 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd5d9de, roughness: 0.22, metalness: 0.95 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.45, metalness: 0.65 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.95 });
  const grooveMat = new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 1 });
  const grilleBezelMat = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.4, metalness: 0.2 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.5 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x59606b, roughness: 0.5, metalness: 0.6 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0xe6eef2, roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1, emissive: 0xfff2c4, emissiveIntensity: 0.18 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xff9f1a, emissive: 0xff8a00, emissiveIntensity: 0.9, roughness: 0.3 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, emissive: 0xb91010, emissiveIntensity: 0.8, roughness: 0.3 });
  const whiteLampMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.3 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.5 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -1 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -1 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1 });
  const lineMat = new THREE.MeshStandardMaterial({ color: 0x3b4149, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
  const linerMat = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 1, side: THREE.DoubleSide });

  // ---------- Small helpers ----------
  function add(geo, material, x = 0, y = 0, z = 0, cast = false, parent = bus) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = cast;
    parent.add(m);
    return m;
  }

  function labelMaterial(text, { w = 512, h = 96, fg = '#ffffff', bg = null, font = 'bold 60px Arial, sans-serif', basic = false } = {}) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
    }
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return basic
      ? new THREE.MeshBasicMaterial({ map: tex, transparent: true })
      : new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.35, metalness: 0.6 });
  }

  // Flat decal plane stuck on a side (sgn = +1 right/+Z, -1 left/-Z)
  function sidePlane(sgn, x0, x1, yc, h, material, offset = 0.003) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, h), material);
    m.position.set((x0 + x1) / 2, yc, sgn * (halfW + offset));
    if (sgn < 0) m.rotation.y = Math.PI;
    bus.add(m);
    return m;
  }

  function panelOutline(sgn, x0, x1, y0, y1) {
    const t = 0.014;
    sidePlane(sgn, x0, x1, y0, t, lineMat, 0.004);
    sidePlane(sgn, x0, x1, y1, t, lineMat, 0.004);
    sidePlane(sgn, x0, x0 + t, (y0 + y1) / 2, y1 - y0, lineMat, 0.004);
    sidePlane(sgn, x1 - t, x1, (y0 + y1) / 2, y1 - y0, lineMat, 0.004);
    // little recessed handle
    sidePlane(sgn, x0 + 0.12, x0 + 0.3, y1 - 0.14, 0.035, darkMat, 0.005);
  }

  // =====================================================================
  // 1. BODY SHELL: extruded side profile, wheel-arch notches, rounded edges
  // =====================================================================
  const profile = new THREE.Shape();
  profile.moveTo(xR, sillY);
  profile.lineTo(rearAxleX - archR, sillY);
  profile.absarc(rearAxleX, sillY, archR, Math.PI, 0, true);
  profile.lineTo(frontAxleX - archR, sillY);
  profile.absarc(frontAxleX, sillY, archR, Math.PI, 0, true);
  profile.lineTo(xF, sillY);
  profile.lineTo(xF, 1.95);                                   // vertical front fascia / bumper
  profile.lineTo(xF - 0.34, 2.98);                            // raked windscreen
  profile.quadraticCurveTo(xF - 0.42, roofY, xF - 0.8, roofY);// roof-front cap
  profile.lineTo(xR + 0.75, roofY);
  profile.quadraticCurveTo(xR, roofY, xR, roofY - 0.4);       // roof-rear cap (auto-closes to start)

  const bevel = 0.08;
  const bodyDepth = W - bevel * 2;
  let bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: bodyDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel, // keeps the mid-section exactly on the profile, rounds the edges toward the sides
    bevelSegments: 4,
    curveSegments: 32,
    steps: 1,
  });
  bodyGeo.translate(0, 0, -bodyDepth / 2);
  bodyGeo = toCreasedNormals(bodyGeo, Math.PI / 5);
  const shellMesh = add(bodyGeo, bodyMat, 0, 0, 0, true);
  shellMesh.receiveShadow = true;

  // Dark underside panels (between the arches)
  [[xR + 0.1, rearAxleX - 0.8], [rearAxleX + 0.8, frontAxleX - 0.8], [frontAxleX + 0.8, xF - 0.1]].forEach(([a, b]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 2.4), darkMat);
    p.rotation.x = Math.PI / 2; // faces down
    p.position.set((a + b) / 2, sillY - 0.004, 0);
    bus.add(p);
  });

  // =====================================================================
  // 2. WHEEL ARCHES: dark liners + trim lips
  // =====================================================================
  [frontAxleX, rearAxleX].forEach((ax) => {
    const linerGeo = new THREE.CylinderGeometry(archR - 0.02, archR - 0.02, W, 32, 1, true, Math.PI / 2, Math.PI);
    linerGeo.rotateX(Math.PI / 2);
    add(linerGeo, linerMat, ax, sillY, 0);

    [1, -1].forEach((sgn) => {
      const lip = new THREE.TorusGeometry(archR + 0.05, 0.035, 8, 32, Math.PI);
      add(lip, plasticMat, ax, sillY, sgn * (halfW + 0.002));
    });
  });

  // =====================================================================
  // 3. GLAZING: side windows
  // =====================================================================
  function sideGlazing(sgn, x0, x1) {
    const len = x1 - x0;
    const band = new THREE.Mesh(new THREE.BoxGeometry(len, 1.16, 0.008), bandMat);
    band.position.set((x0 + x1) / 2, 2.26, sgn * (halfW + 0.004));
    bus.add(band);

    const n = Math.max(1, Math.round(len / 1.3));
    const pitch = len / n;
    const paneGeo = new THREE.BoxGeometry(pitch - 0.09, 1.06, 0.006);
    for (let i = 0; i < n; i++) {
      add(paneGeo, glassMat, x0 + pitch * (i + 0.5), 2.26, sgn * (halfW + 0.011));
    }
  }

  const doorX = 2.95;
  const doorGap = [doorX - 0.6, doorX + 0.6]; // keep decals/glass off the door

  sideGlazing(tankSide, -5.95, 5.75);
  sideGlazing(doorSide, -5.95, doorGap[0] - 0.05);
  sideGlazing(doorSide, doorGap[1] + 0.05, 5.75);

  // =====================================================================
  // 4. LIVERY STRIPES, SKIRTS, LUGGAGE HATCHES
  // =====================================================================
  [-1, 1].forEach((sgn) => {
    const stripeRuns = sgn === doorSide
      ? [[xR + 0.2, doorGap[0] - 0.02], [doorGap[1] + 0.02, xF - 0.3]]
      : [[xR + 0.2, xF - 0.3]];
    stripeRuns.forEach(([a, b]) => {
      sidePlane(sgn, a, b, 1.55, 0.14, stripeMat);
      sidePlane(sgn, a, b, 1.42, 0.04, accentMat);
    });

    // Lower dark skirt strips (not across the arches)
    const skirtRuns = sgn === doorSide
      ? [[xR + 0.15, rearAxleX - 0.85], [rearAxleX + 0.85, doorGap[0] - 0.02]]
      : [[xR + 0.15, rearAxleX - 0.85], [rearAxleX + 0.85, frontAxleX - 0.85]];
    skirtRuns.forEach(([a, b]) => sidePlane(sgn, a, b, 0.69, 0.13, skirtMat));
    sidePlane(sgn, frontAxleX + 0.85, xF - 0.12, 0.69, 0.13, skirtMat);
  });

  // Luggage / service hatches
  panelOutline(tankSide, -1.85, -0.15, 0.8, 1.3);
  panelOutline(tankSide, -0.05, 1.65, 0.8, 1.3);
  panelOutline(tankSide, 1.75, 3.0, 0.8, 1.3);
  panelOutline(doorSide, -1.85, -0.15, 0.8, 1.3);
  panelOutline(doorSide, -0.05, 1.65, 0.8, 1.3);

  // Fuel filler (left side, tank side)
  const fillerGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.02, 20);
  fillerGeo.rotateX(Math.PI / 2);
  add(fillerGeo, chromeMat, 3.22, 1.0, tankSide * (halfW + 0.008));
  const fillerRing = new THREE.TorusGeometry(0.085, 0.012, 8, 24);
  add(fillerRing, plasticMat, 3.22, 1.0, tankSide * (halfW + 0.006));

  // Side marker lamps
  [1, -1].forEach((sgn) => {
    add(new RoundedBoxGeometry(0.16, 0.06, 0.03, 2, 0.01), amberMat, xF - 0.55, 0.95, sgn * (halfW + 0.01));
    add(new RoundedBoxGeometry(0.16, 0.06, 0.03, 2, 0.01), redMat, xR + 0.4, 0.95, sgn * (halfW + 0.01));
  });

  // =====================================================================
  // 5. PASSENGER DOOR (right side, behind the front axle)
  // =====================================================================
  const door = new THREE.Group();
  door.position.set(doorX, 0, doorSide * (halfW + 0.008));
  if (doorSide < 0) door.rotation.y = Math.PI; // keep door details facing outward
  bus.add(door);
  add(new THREE.BoxGeometry(1.14, 2.14, 0.012), bandMat, 0, 1.69, 0, false, door);
  [-1, 1].forEach((i) => {
    add(new THREE.BoxGeometry(0.47, 1.06, 0.012), glassMat, i * 0.265, 2.24, 0.008, false, door);
    add(new RoundedBoxGeometry(0.5, 0.92, 0.014, 2, 0.01), bodyMat, i * 0.27, 1.1, 0.007, false, door);
    const handle = new THREE.CylinderGeometry(0.015, 0.015, 0.8, 8);
    add(handle, chromeMat, i * 0.5, 1.7, 0.045, false, door);
  });
  add(new THREE.BoxGeometry(0.012, 2.1, 0.016), bandMat, 0, 1.69, 0.016, false, door); // leaf split
  add(new THREE.BoxGeometry(1.0, 0.035, 0.34), steelMat, 0, 0.6, 0.15, false, door);   // entry step

  // =====================================================================
  // 6. FRONT END
  // =====================================================================
  // Windscreen group, local +X = outward normal, local +Y = up the rake
  const wsBase = new THREE.Vector2(xF, 1.95);
  const wsTop = new THREE.Vector2(xF - 0.34, 2.98);
  const wsDir = wsTop.clone().sub(wsBase);
  const wsLen = wsDir.length();
  wsDir.normalize();
  const wsAngle = Math.atan2(-wsDir.x, wsDir.y);
  const wsMid = wsBase.clone().add(wsDir.clone().multiplyScalar(wsLen / 2));

  const ws = new THREE.Group();
  ws.position.set(wsMid.x, wsMid.y, 0);
  ws.rotation.z = wsAngle;
  bus.add(ws);

  add(new THREE.BoxGeometry(0.02, wsLen - 0.04, 2.34), bandMat, 0.004, 0, 0, false, ws);
  [-1, 1].forEach((i) => add(new THREE.BoxGeometry(0.012, wsLen - 0.16, 1.12), glassMat, 0.012, 0, i * 0.585, false, ws));
  add(new THREE.BoxGeometry(0.03, wsLen - 0.08, 0.07), bandMat, 0.016, 0, 0, false, ws);

  // Destination board at top of windscreen
  const destMat = labelMaterial(destination, { w: 640, h: 96, fg: '#ffb000', bg: '#050505', font: 'bold 56px Arial, sans-serif', basic: true });
  const dest = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.14), destMat);
  dest.rotation.y = Math.PI / 2;
  dest.position.set(0.026, wsLen / 2 - 0.16, 0);
  ws.add(dest);

  // Wipers parked diagonally like the brochure
  [-0.3, 0.42].forEach((zp) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.034, -wsLen / 2 + 0.12, zp);
    pivot.rotation.x = 1.05;
    ws.add(pivot);
    add(new THREE.BoxGeometry(0.01, 0.86, 0.02), darkMat, 0, 0.43, 0, false, pivot);
    add(new THREE.BoxGeometry(0.014, 0.8, 0.012), darkMat, 0.01, 0.43, 0.012, false, pivot);
  });

  // Dark mask under the windscreen + ISUZU badge
  add(new RoundedBoxGeometry(0.05, 0.34, 2.42, 2, 0.02), plasticMat, xF + 0.02, 1.78, 0);
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.1), labelMaterial('ISUZU', { w: 512, h: 96, font: 'bold 80px Arial, sans-serif', fg: '#e6e9ee' }));
  badge.rotation.y = Math.PI / 2;
  badge.position.set(xF + 0.05, 1.78, 0);
  bus.add(badge);

  // Grille: light bezel + dark slats
  add(new RoundedBoxGeometry(0.05, 0.4, 1.5, 2, 0.02), grilleBezelMat, xF + 0.025, 1.38, 0);
  [1.26, 1.38, 1.5].forEach((y) => add(new THREE.BoxGeometry(0.02, 0.05, 1.3), darkMat, xF + 0.055, y, 0));

  // Headlights: wedge-shaped lenses
  const wedge = [[0.8, 1.16], [1.22, 1.14], [1.26, 1.42], [1.05, 1.5], [0.8, 1.34]];
  [1, -1].forEach((sgn) => {
    const pts = wedge.map(([u, v]) => new THREE.Vector2(-sgn * u, v));
    const housing = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.015, bevelEnabled: false }), darkMat);
    housing.rotation.y = Math.PI / 2;
    housing.position.set(xF + 0.001, 0, 0);
    bus.add(housing);

    const lens = new THREE.Mesh(
      new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }),
      lensMat
    );
    lens.rotation.y = Math.PI / 2;
    lens.position.set(xF + 0.014, 0, 0);
    bus.add(lens);

    // Projector bowls visible through the lens
    const bowl = new THREE.CylinderGeometry(0.07, 0.05, 0.05, 20);
    bowl.rotateZ(Math.PI / 2);
    add(bowl, chromeMat, xF + 0.045, 1.3, sgn * 0.96);
    add(bowl, chromeMat, xF + 0.045, 1.3, sgn * 1.12);
    add(new THREE.BoxGeometry(0.012, 0.07, 0.2), amberMat, xF + 0.04, 1.2, sgn * 1.0);

    // Fog lamps in the bumper
    const fog = new THREE.CylinderGeometry(0.07, 0.07, 0.04, 20);
    fog.rotateZ(Math.PI / 2);
    add(fog, lensMat, xF + 0.02, 0.86, sgn * 1.0);
    const fogRing = new THREE.TorusGeometry(0.078, 0.011, 8, 24);
    fogRing.rotateY(Math.PI / 2);
    add(fogRing, chromeMat, xF + 0.02, 0.86, sgn * 1.0);
  });

  // Front bumper chin + plate
  add(new RoundedBoxGeometry(0.14, 0.2, 2.46, 3, 0.04), plasticMat, xF - 0.02, 0.62, 0, true);
  add(new THREE.BoxGeometry(0.01, 0.13, 0.52), plateMat, xF + 0.006, 0.9, 0);

  // Roof-front marker lamps
  [-0.45, 0, 0.45].forEach((z) => add(new RoundedBoxGeometry(0.06, 0.05, 0.14, 2, 0.015), amberMat, xF - 0.78, roofY + 0.01, z));

  // =====================================================================
  // 7. MIRRORS (big swept bus mirrors)
  // =====================================================================
  [1, -1].forEach((sgn) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xF - 0.5, 2.55, sgn * 1.29),
      new THREE.Vector3(xF - 0.3, 2.88, sgn * 1.42),
      new THREE.Vector3(xF - 0.14, 2.88, sgn * 1.58),
      new THREE.Vector3(xF - 0.12, 2.68, sgn * 1.64),
    ]);
    add(new THREE.TubeGeometry(curve, 24, 0.035, 8), bodyMat, 0, 0, 0, true);
    add(new THREE.CapsuleGeometry(0.075, 0.55, 6, 12), bodyMat, xF - 0.12, 2.32, sgn * 1.64, true);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.62), new THREE.MeshStandardMaterial({ color: 0x0f1720, roughness: 0.08, metalness: 0.7 }));
    glass.rotation.y = -Math.PI / 2;
    glass.position.set(xF - 0.12 - 0.077, 2.32, sgn * 1.64);
    bus.add(glass);
  });

  // =====================================================================
  // 8. REAR END
  // =====================================================================
  add(new THREE.BoxGeometry(0.02, 0.84, 1.8), bandMat, xR - 0.005, 2.3, 0);
  add(new THREE.BoxGeometry(0.012, 0.74, 1.66), glassMat, xR - 0.014, 2.3, 0);
  add(new RoundedBoxGeometry(0.14, 0.2, 2.46, 3, 0.04), plasticMat, xR + 0.02, 0.62, 0, true);
  add(new THREE.BoxGeometry(0.01, 0.14, 0.55), plateMat, xR - 0.006, 0.9, 0);

  const rearBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.1), labelMaterial('ISUZU', { w: 512, h: 96, font: 'bold 80px Arial, sans-serif', fg: '#c9ced6' }));
  rearBadge.rotation.y = -Math.PI / 2;
  rearBadge.position.set(xR - 0.006, 1.55, 0);
  bus.add(rearBadge);

  [1, -1].forEach((sgn) => {
    const z = sgn * 1.14;
    add(new RoundedBoxGeometry(0.05, 0.34, 0.2, 3, 0.02), redMat, xR - 0.02, 1.27, z);
    add(new RoundedBoxGeometry(0.05, 0.16, 0.2, 3, 0.02), amberMat, xR - 0.02, 1.02, z);
    add(new RoundedBoxGeometry(0.05, 0.12, 0.2, 3, 0.02), whiteLampMat, xR - 0.02, 0.88, z);
  });

  // =====================================================================
  // 9. ROOF EQUIPMENT
  // =====================================================================
  [-3.0, 0.7].forEach((ax) => {
    add(new RoundedBoxGeometry(2.5, 0.26, 1.7, 4, 0.1), acMat, ax, roofY + 0.13, 0, true);
    [-0.55, 0.55].forEach((dx) => {
      const fan = new THREE.CylinderGeometry(0.3, 0.3, 0.02, 28);
      add(fan, darkMat, ax + dx, roofY + 0.265, 0);
      add(new THREE.TorusGeometry(0.31, 0.015, 8, 28).rotateX(Math.PI / 2), chromeMat, ax + dx, roofY + 0.27, 0);
    });
  });
  add(new THREE.BoxGeometry(1.0, 0.03, 1.0), steelMat, 3.2, roofY + 0.012, 0);          // escape hatch frame
  add(new THREE.BoxGeometry(0.9, 0.05, 0.9), acMat, 3.2, roofY + 0.03, 0);              // escape hatch
  add(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), darkMat, 4.6, roofY + 0.025, 0); // FMS / GPS puck

  // =====================================================================
  // 10. UNDERBODY: frame, axles, springs, tank, exhaust
  // =====================================================================
  [1, -1].forEach((sgn) => add(new THREE.BoxGeometry(L - 1.2, 0.15, 0.09), chassisMat, 0, 0.44, sgn * 0.45));
  [-4.5, -1.5, 0.5, 2.5].forEach((x) => add(new THREE.BoxGeometry(0.1, 0.1, 1.0), chassisMat, x, 0.46, 0));

  const frontAxle = new THREE.CylinderGeometry(0.07, 0.07, 2.1, 12);
  frontAxle.rotateX(Math.PI / 2);
  add(frontAxle, chassisMat, frontAxleX, wheelR, 0);

  const rearAxle = new THREE.CylinderGeometry(0.08, 0.08, 2.1, 12);
  rearAxle.rotateX(Math.PI / 2);
  add(rearAxle, chassisMat, rearAxleX, wheelR, 0);
  const diff = add(new THREE.SphereGeometry(0.21, 20, 14), steelMat, rearAxleX, wheelR, 0, true);
  diff.scale.set(1.15, 1, 1.15);

  [1, -1].forEach((sgn) => {
    add(new THREE.BoxGeometry(1.3, 0.05, 0.09), steelMat, frontAxleX, 0.66, sgn * 0.8);
    add(new THREE.BoxGeometry(1.5, 0.06, 0.1), steelMat, rearAxleX, 0.68, sgn * 0.5);
  });

  const shaft = new THREE.CylinderGeometry(0.04, 0.04, 4.8, 10);
  shaft.rotateZ(Math.PI / 2);
  add(shaft, chassisMat, rearAxleX + 2.4, 0.42, 0);

  // 370 L fuel tank (left side) + straps
  add(new RoundedBoxGeometry(1.55, 0.34, 0.52, 4, 0.1), tankMat, 0.7, 0.3, tankSide * 0.8, true);
  [0.2, 1.2].forEach((x) => add(new THREE.BoxGeometry(0.05, 0.37, 0.55), chassisMat, x, 0.3, -0.8));
  // Battery box (right) and air reservoirs
  add(new RoundedBoxGeometry(0.95, 0.3, 0.4, 3, 0.04), steelMat, 1.4, 0.32, doorSide * 0.85, true);
  [0, 0.28].forEach((dz) => {
    const tank = new THREE.CylinderGeometry(0.11, 0.11, 0.7, 14);
    tank.rotateZ(Math.PI / 2);
    add(tank, tankMat, -0.9, 0.34, doorSide * (0.78 - dz));
  });
  // Exhaust muffler
  const muffler = new THREE.CylinderGeometry(0.15, 0.15, 0.95, 18);
  muffler.rotateZ(Math.PI / 2);
  add(muffler, steelMat, -1.0, 0.36, tankSide * 0.45, true);

  // Rear mud flaps
  [1, -1].forEach((sgn) => add(new THREE.BoxGeometry(0.02, 0.4, 0.8), darkMat, rearAxleX - 0.95, 0.33, sgn * 1.0));

  // =====================================================================
  // 11. WHEELS: lathe tyres, steel rims, hub, lug nuts. Dual rear.
  // =====================================================================
  const tyreProfile = (w) => {
    const h = w / 2;
    return [
      [0.3, -h], [0.36, -h], [0.46, -h * 0.97], [0.52, -h * 0.86], [0.54, -h * 0.6],
      [0.54, h * 0.6], [0.52, h * 0.86], [0.46, h * 0.97], [0.36, h], [0.3, h],
    ].map(([r, y]) => new THREE.Vector2(r, y));
  };
  const tyreGeo = new THREE.LatheGeometry(tyreProfile(tyreW), 48);
  tyreGeo.rotateX(Math.PI / 2);
  const grooveGeo = new THREE.TorusGeometry(wheelR + 0.001, 0.011, 6, 64);
  const discGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.03, 32);
  discGeo.rotateX(Math.PI / 2);
  const lipGeo = new THREE.TorusGeometry(0.3, 0.014, 8, 40);
  const hubGeo = new THREE.CylinderGeometry(0.13, 0.15, 0.06, 24);
  hubGeo.rotateX(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.03, 20);
  capGeo.rotateX(Math.PI / 2);
  const nutGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6);
  nutGeo.rotateX(Math.PI / 2);
  const holeGeo = new THREE.CircleGeometry(0.035, 14);

  // dir = +1 for right side (+Z face outward), -1 for left side (-Z face outward).
  // Faces are mirrored by offsets instead of rotating the wheel, so spin.rotation.z
  // turns the same way on both sides and works with the driving code.
  function buildTyre(parent, zOff, withHub, dir) {
    add(tyreGeo, tyreMat, 0, 0, zOff, true, parent);
    [-0.09, 0, 0.09].forEach((gz) => add(grooveGeo, grooveMat, 0, 0, zOff + gz, false, parent));
    add(discGeo, wheelMat, 0, 0, zOff + 0.11 * dir, false, parent);
    add(lipGeo, chromeMat, 0, 0, zOff + 0.155 * dir, false, parent);
    if (withHub) {
      add(hubGeo, wheelMat, 0, 0, zOff + 0.14 * dir, false, parent);
      add(capGeo, chromeMat, 0, 0, zOff + 0.185 * dir, false, parent);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        add(nutGeo, chromeMat, Math.cos(a) * 0.095, Math.sin(a) * 0.095, zOff + 0.175 * dir, false, parent);
        const hole = new THREE.Mesh(holeGeo, darkMat);
        hole.position.set(Math.cos(a + 0.31) * 0.22, Math.sin(a + 0.31) * 0.22, zOff + 0.1262 * dir);
        if (dir < 0) hole.rotation.y = Math.PI;
        parent.add(hole);
      }
    }
  }

  const frontSteerPivots = [];
  const allSpinWheels = [];

  function createWheel(axleX, sgn, dual, isFront) {
    const pivot = new THREE.Group();            // steering (rotation.y)
    pivot.position.set(axleX, wheelR, sgn * wheelZ);
    const spin = new THREE.Group();             // rolling (rotation.z)
    pivot.add(spin);
    buildTyre(spin, 0, true, sgn);
    if (dual) buildTyre(spin, -sgn * (tyreW + 0.03), false, sgn);
    bus.add(pivot);
    allSpinWheels.push(spin);
    if (isFront) frontSteerPivots.push(pivot);
  }
  [1, -1].forEach((sgn) => {
    createWheel(frontAxleX, sgn, false, true);  // steering axle
    createWheel(rearAxleX, sgn, true, false);   // drive axle, dual tyres
  });

  // =====================================================================
  // 12. INTERIOR: the 67-seat plan (3+2, 6-seat rear bench), driver's cab, cabin view
  //     Seat numbers match the seating-plan image exactly (labels on the seat backs).
  // =====================================================================
  const floorY = 1.08;
  const inLen = 12.2;
  const inHalfW = 1.23;
  const interior = new THREE.Group();
  interior.name = 'interior';
  bus.add(interior);

  const intFloorMat = new THREE.MeshStandardMaterial({ color: 0x2f343b, roughness: 0.95 });
  const runnerMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
  const intWallMat = new THREE.MeshStandardMaterial({ color: 0xd6dae0, roughness: 0.8 });
  const intDarkMat = new THREE.MeshStandardMaterial({ color: 0x1f242b, roughness: 0.8 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xeceff3, roughness: 0.85 });
  const fabricMat = new THREE.MeshStandardMaterial({ color: seatColor, roughness: 0.85 });
  const seatFrameMat = new THREE.MeshStandardMaterial({ color: 0x20252c, roughness: 0.7, metalness: 0.3 });
  const nosingMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });

  // Floor (with an open stairwell beside the door)
  const stairHalf = 0.55;
  const floorSeg = (x0, x1, z0, z1) =>
    add(new THREE.BoxGeometry(x1 - x0, 0.06, z1 - z0), intFloorMat, (x0 + x1) / 2, floorY - 0.03, (z0 + z1) / 2, false, interior);
  floorSeg(-6.1, doorX - stairHalf, -inHalfW, inHalfW);
  floorSeg(doorX + stairHalf, 6.1, -inHalfW, inHalfW);
  if (doorSide < 0) floorSeg(doorX - stairHalf, doorX + stairHalf, -0.45, inHalfW);
  else floorSeg(doorX - stairHalf, doorX + stairHalf, -inHalfW, 0.45);
  add(new THREE.BoxGeometry(11.0, 0.012, 0.42), runnerMat, -0.45, floorY + 0.006, -0.2, false, interior); // aisle runner

  // Two steps up from the door (ground 0.62 step plate -> 0.80 -> 0.94 -> floor 1.08)
  add(new THREE.BoxGeometry(1.0, 0.08, 0.4), intDarkMat, doorX, 0.76, doorSide * 1.0, false, interior);
  add(new THREE.BoxGeometry(1.0, 0.02, 0.04), nosingMat, doorX, 0.81, doorSide * 0.82, false, interior);
  add(new THREE.BoxGeometry(1.0, 0.08, 0.35), intDarkMat, doorX, 0.9, doorSide * 0.62, false, interior);
  add(new THREE.BoxGeometry(1.0, 0.02, 0.04), nosingMat, doorX, 0.95, doorSide * 0.46, false, interior);
  [-0.45, 0.45].forEach((dx) => {
    add(new THREE.CylinderGeometry(0.02, 0.02, 1.8, 8), chromeMat, doorX + dx, floorY + 0.9, doorSide * 0.5, false, interior);
  });

  // Wheel boxes (the tyres come up inside the floor line)
  [[frontAxleX, 0.33], [rearAxleX, 0.67]].forEach(([ax, w]) => {
    [-1, 1].forEach((side) => {
      add(new THREE.BoxGeometry(1.9, 0.3, w), intWallMat, ax, floorY + 0.15, side * (inHalfW - w / 2), false, interior);
    });
  });

  // Lower side walls (open at the door), upper strips, rear panel, ceiling, luggage racks
  const wallSeg = (side, x0, x1) =>
    add(new THREE.BoxGeometry(x1 - x0, 1.68 - floorY, 0.03), intWallMat, (x0 + x1) / 2, (floorY + 1.68) / 2, side * 1.225, false, interior);
  wallSeg(tankSide, -6.1, 6.1);
  wallSeg(doorSide, -6.1, doorX - 0.6);
  wallSeg(doorSide, doorX + 0.6, 6.1);
  [-1, 1].forEach((side) => {
    add(new THREE.BoxGeometry(inLen, 0.14, 0.03), intWallMat, 0, 2.86, side * 1.225, false, interior);
    add(new THREE.BoxGeometry(11.6, 0.03, 0.3), intWallMat, -0.2, 2.5, side * 1.05, false, interior);
    add(new THREE.BoxGeometry(11.6, 0.1, 0.02), intWallMat, -0.2, 2.55, side * 0.9, false, interior);
  });
  add(new THREE.BoxGeometry(0.03, 0.85, 2.46), intWallMat, -6.12, floorY + 0.42, 0, false, interior);
  add(new THREE.BoxGeometry(inLen + 0.2, 0.04, 2.46), ceilMat, 0, 2.93, 0, true, interior);

  // Driver's cab: dash, engine cover, steering wheel, TV set (see plan)
  add(new THREE.BoxGeometry(0.5, 0.84, 2.4), intDarkMat, 5.93, floorY + 0.42, 0, false, interior);
  add(new THREE.BoxGeometry(0.8, 0.5, 0.66), intDarkMat, 5.68, floorY + 0.25, 0.15, false, interior);
  add(new THREE.BoxGeometry(0.08, 0.4, 0.8), intDarkMat, 4.25, 2.62, 0.3, false, interior);
  const tvScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.1, metalness: 0.5 })
  );
  tvScreen.rotation.y = -Math.PI / 2;
  tvScreen.position.set(4.25 - 0.042, 2.62, 0.3);
  interior.add(tvScreen);

  const swTilt = new THREE.Group();
  swTilt.position.set(5.5, floorY + 0.86, 0.85);
  swTilt.rotation.z = -0.5;
  interior.add(swTilt);
  const swYaw = new THREE.Group();
  swYaw.rotation.y = Math.PI / 2; // wheel axis along +X, facing the driver
  swTilt.add(swYaw);
  const steeringSpin = new THREE.Group();
  swYaw.add(steeringSpin);
  steeringSpin.add(new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 10, 28), intDarkMat));
  const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 16).rotateX(Math.PI / 2), intDarkMat);
  steeringSpin.add(swHub);
  [0, Math.PI / 3, (2 * Math.PI) / 3].forEach((a) => {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.02), intDarkMat);
    spoke.rotation.z = a;
    steeringSpin.add(spoke);
  });

  // Instrument cluster in front of the driver (the script paints the live gauges onto this face)
  const clusterMat = new THREE.MeshBasicMaterial({ color: 0x0b0f17 });
  const clusterTilt = new THREE.Group();
  clusterTilt.position.set(5.8, 2.12, 0.85);
  clusterTilt.rotation.z = -0.35; // face tilts up toward the driver's eyes
  interior.add(clusterTilt);
  const clusterFace = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.2), clusterMat);
  clusterFace.rotation.y = -Math.PI / 2;
  clusterTilt.add(clusterFace);
  const clusterHood = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.78), intDarkMat);
  clusterHood.position.set(0.06, 0, 0);
  clusterTilt.add(clusterHood);

  // Windscreen pillars, roof header, sun visor and rear-view mirror (so the cab feels enclosed, not a void)
  [-1, 1].forEach((side) => {
    const ap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.14, 0.12), intWallMat);
    ap.rotation.z = wsAngle; // leans back with the rake
    ap.position.set(5.62, 2.45, side * 1.2); // wrapped round the corner, ~0.7 m ahead of the driver's eye (right pillar ~27 deg off-axis)
    interior.add(ap);
  });
  add(new THREE.BoxGeometry(0.3, 0.14, 2.46), intWallMat, 5.95, 2.9, 0, false, interior);
  add(new THREE.BoxGeometry(0.22, 0.02, 0.55), intDarkMat, 5.85, 2.78, 0.85, false, interior);
  add(new THREE.BoxGeometry(0.06, 0.1, 0.36), intDarkMat, 5.88, 2.7, 0.0, false, interior);

  // Pillars between the side windows (matches the glazing layout on each side)
  const pillarGeo = new THREE.BoxGeometry(0.07, 1.18, 0.05);
  const addPillars = (side, x0, x1) => {
    const n = Math.max(1, Math.round((x1 - x0) / 1.3));
    const pitch = (x1 - x0) / n;
    for (let k = 0; k <= n; k++) add(pillarGeo, intWallMat, x0 + k * pitch, 2.27, side * 1.215, false, interior);
  };
  addPillars(tankSide, -5.95, 5.75);
  addPillars(doorSide, -5.95, doorX - 0.65);
  addPillars(doorSide, doorX + 0.65, 5.75);

  // Seats --------------------------------------------------------------
  const seatDefs = [];
  const triZ = [1.03, 0.63, 0.23]; // right side (driver side), wall -> aisle
  const topRowsX = [3.72, 2.73, 1.93, 1.15, 0.36, -0.44, -1.23, -2.03, -2.83, -3.61, -4.41, -5.21];
  topRowsX.forEach((x, k) => {
    const nums = k === 0 ? [6, 7, 8] : [11 + 5 * (k - 1), 10 + 5 * (k - 1), 9 + 5 * (k - 1)];
    nums.forEach((n, i) => seatDefs.push({ n, x, z: triZ[i] }));
  });
  // left side pairs: [aisle seat, wall seat]
  seatDefs.push({ n: 1, x: 5.75, z: -1.03 });
  [[5.2, 3, 2], [4.43, 5, 4]].forEach(([x, inner, outer]) => {
    seatDefs.push({ n: inner, x, z: -0.63 }, { n: outer, x, z: -1.03 });
  });
  [1.93, 1.15, 0.36, -0.44, -1.23, -2.03, -2.83, -3.61, -4.41, -5.21].forEach((x, m) => {
    seatDefs.push({ n: 13 + 5 * m, x, z: -0.63 }, { n: 12 + 5 * m, x, z: -1.03 });
  });
  for (let i = 0; i < 6; i++) seatDefs.push({ n: 67 - i, x: -5.99, z: 1.025 - i * 0.41 }); // rear bench 67..62
  seatDefs.push({ n: 0, x: 4.95, z: 0.85 }); // driver
  seatDefs.forEach((sd) => {
    const nearRear = Math.abs(sd.x - rearAxleX) < 0.95 && Math.abs(sd.z) > 0.5;
    const nearFront = Math.abs(sd.x - frontAxleX) < 0.95 && Math.abs(sd.z) > 0.85;
    sd.raise = nearRear || nearFront ? 0.28 : 0; // seats sit on top of the wheel boxes
  });

  const cushionGeo = new RoundedBoxGeometry(0.46, 0.12, 0.4, 2, 0.03);
  const backGeo = new RoundedBoxGeometry(0.09, 0.62, 0.4, 2, 0.03);
  const headGeo = new RoundedBoxGeometry(0.07, 0.2, 0.26, 2, 0.025);
  const legGeo = new THREE.BoxGeometry(0.1, 0.35, 0.28);
  const seatCount = seatDefs.length;
  const cushions = new THREE.InstancedMesh(cushionGeo, fabricMat, seatCount);
  const backs = new THREE.InstancedMesh(backGeo, fabricMat, seatCount);
  const heads = new THREE.InstancedMesh(headGeo, fabricMat, seatCount);
  const legs = new THREE.InstancedMesh(legGeo, seatFrameMat, seatCount);
  const seatDummy = new THREE.Object3D();
  const setInst = (mesh, i, x, y, z) => {
    seatDummy.position.set(x, y, z);
    seatDummy.updateMatrix();
    mesh.setMatrixAt(i, seatDummy.matrix);
  };
  seatDefs.forEach((sd, i) => {
    const b = floorY + sd.raise;
    setInst(cushions, i, sd.x, b + 0.41, sd.z);
    setInst(backs, i, sd.x - 0.2, b + 0.8, sd.z);
    setInst(heads, i, sd.x - 0.2, b + 1.2, sd.z);
    setInst(legs, i, sd.x - 0.02, b + 0.175, sd.z);
  });
  [cushions, backs, heads, legs].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false; // instances are spread over the whole bus
    interior.add(m);
  });

  // Seat-number labels (one atlas texture, one merged mesh)
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = 512;
  atlasCanvas.height = 288;
  {
    const g = atlasCanvas.getContext('2d');
    g.fillStyle = '#0f172a';
    g.fillRect(0, 0, 512, 288);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let n = 1; n <= 67; n++) {
      const i = n - 1;
      const col = i % 8;
      const row = Math.floor(i / 8);
      g.fillStyle = '#f1f5f9';
      g.fillRect(col * 64 + 3, row * 32 + 3, 58, 26);
      g.fillStyle = '#0f172a';
      g.font = 'bold 20px Arial, sans-serif';
      g.fillText(String(n).padStart(2, '0'), col * 64 + 32, row * 32 + 17);
    }
  }
  const atlasTex = new THREE.CanvasTexture(atlasCanvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  const lp = [];
  const lu = [];
  const li = [];
  seatDefs.forEach((sd) => {
    if (!sd.n) return;
    const i0 = lp.length / 3;
    const xq = sd.x - 0.2 - 0.047;
    const yq = floorY + sd.raise + 0.92;
    const hw = 0.06;
    const hh = 0.03;
    lp.push(xq, yq + hh, sd.z - hw, xq, yq + hh, sd.z + hw, xq, yq - hh, sd.z - hw, xq, yq - hh, sd.z + hw);
    const idx = sd.n - 1;
    const col = idx % 8;
    const row = Math.floor(idx / 8);
    const u0 = col / 8;
    const u1 = (col + 1) / 8;
    const v1 = 1 - row / 9;
    const v0 = 1 - (row + 1) / 9;
    lu.push(u0, v1, u1, v1, u0, v0, u1, v0);
    li.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
  });
  const labelGeo = new THREE.BufferGeometry();
  labelGeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  labelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2));
  labelGeo.setIndex(li);
  const labels = new THREE.Mesh(labelGeo, new THREE.MeshBasicMaterial({ map: atlasTex }));
  labels.frustumCulled = false;
  interior.add(labels);

  // Priority-seating signs (the two blue panels on the plan)
  const prioCanvas = document.createElement('canvas');
  prioCanvas.width = 256;
  prioCanvas.height = 128;
  {
    const g = prioCanvas.getContext('2d');
    g.fillStyle = '#1d4ed8';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#ffffff';
    g.fillStyle = '#ffffff';
    g.lineWidth = 4;
    g.strokeRect(5, 5, 246, 118);
    g.beginPath();
    g.arc(48, 34, 9, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(48, 46);
    g.lineTo(48, 76);
    g.lineTo(74, 76);
    g.lineTo(84, 102);
    g.stroke();
    g.lineWidth = 5;
    g.beginPath();
    g.arc(46, 88, 20, 0.6 * Math.PI, 1.9 * Math.PI);
    g.stroke();
    g.font = 'bold 26px Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('PRIORITY', 170, 54);
    g.fillText('SEATING', 170, 88);
  }
  const prioTex = new THREE.CanvasTexture(prioCanvas);
  prioTex.colorSpace = THREE.SRGBColorSpace;
  const prioBoardMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6 });
  const prioFaceMat = new THREE.MeshBasicMaterial({ map: prioTex });
  function prioSign(x, z0, z1, y) {
    const w = Math.abs(z1 - z0);
    const zc = (z0 + z1) / 2;
    add(new THREE.BoxGeometry(0.03, 0.42, w), prioBoardMat, x, y, zc, false, interior);
    [-1, 1].forEach((sd) => {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, 0.4), prioFaceMat);
      face.rotation.y = sd > 0 ? Math.PI / 2 : -Math.PI / 2;
      face.position.set(x + sd * 0.018, y, zc);
      interior.add(face);
    });
  }
  prioSign(3.22, 0.05, 1.21, 2.3);
  prioSign(2.6, -1.21, -0.45, 2.3);

  // Cabin view: hide the opaque shell and make the glazing see-through
  const cabinMats = [glassMat, bandMat];
  const interiorMats = [intFloorMat, runnerMat, intWallMat, intDarkMat, ceilMat, fabricMat, seatFrameMat];
  function setCabinView(on) {
    shellMesh.visible = !on;
    interiorMats.forEach((m) => m.emissive.copy(m.color).multiplyScalar(on ? 0.32 : 0));
    cabinMats.forEach((m) => {
      m.transparent = on;
      m.opacity = on ? 0.12 : 1;
      m.depthWrite = !on;
      m.needsUpdate = true;
    });
  }
  const driverEye = new THREE.Vector3(4.92, 2.38, 0.85);

  bus.userData = { frontAxleX, rearAxleX };
  return {
    bus,
    overallLength: L,
    overallWidth: W,
    wheelbase: WB,
    wheelRadius: wheelR,
    frontSteerPivots,
    allSpinWheels,
    setCabinView,
    steeringSpin,
    driverEye,
    clusterMat,
    seatCount,
  };
}