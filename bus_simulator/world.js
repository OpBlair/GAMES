import * as THREE from 'three';

const { clamp, lerp, smoothstep: sstep } = THREE.MathUtils;

/* =====================================================================
   WORLD LAYOUT  (1 unit = 1 metre)
   Town A  : yard + main road at z = 30.2
   Highway : runs +Z for 100 km, gently curving and rolling
   Town B  : main road at z = 100 000 (exactly 100 km north of Town A)
   Traffic drives on the LEFT (Uganda): northbound = +X side of the road.
   ===================================================================== */
export const MAIN_ROAD_Z = 30.2;
export const TOWN_B_Z = 100000;
export const HIGHWAY_START_Z = 24;
export const HIGHWAY_END_Z = TOWN_B_Z + 150;
export const HIGHWAY_WIDTH = 11;

const CHUNK = 96; // metres per terrain chunk
const CHUNK_SEGS = 24; // 4 m terrain resolution
const VIEW_RADIUS = 3; // chunks kept around the player (~330 m, fog ends at 280 m)
const ROAD_STEP = 3; // road ribbon resolution (m)

// Flat zones (towns) described as boxes: centre + half extents
const TOWN_A = { cx: 0, cz: 90, hx: 140, hz: 125 };
const TOWN_B = { cx: 0, cz: TOWN_B_Z + 30, hx: 140, hz: 140 };

/* ---------------------------------------------------------------------
   Highway centre-line + height profile (functions of z)
   --------------------------------------------------------------------- */
function rampMid(z) {
  // long ramps: the road stays dead straight through the towns and eases into its bends over ~4 km
  return sstep(z, 300, 4500) * (1 - sstep(z, 95500, 99500));
}

export function roadX(z) {
  const r = rampMid(z);
  if (r <= 0) return 0;
  return r * (260 * Math.sin(z / 2100 + 0.8) + 110 * Math.sin(z / 870 + 2.4) + 45 * Math.sin(z / 330 + 1.1));
}

export function roadProfile(z) {
  const r = rampMid(z);
  if (r <= 0) return 0;
  return r * (26 * Math.sin(z / 1700 + 0.6) + 11 * Math.sin(z / 520 + 2.1) + 5 * Math.sin(z / 231));
}

// Position / tangent / lateral vector of the highway centre-line at z
export function getRoadFrame(z) {
  const e = 0.75;
  const dxdz = (roadX(z + e) - roadX(z - e)) / (2 * e);
  const dydz = (roadProfile(z + e) - roadProfile(z - e)) / (2 * e);
  const len = Math.hypot(dxdz, 1);
  return { x: roadX(z), y: roadProfile(z), dxdz, dydz, len, nx: 1 / len, nz: -dxdz / len };
}

/* ---------------------------------------------------------------------
   Terrain height: flat towns, road corridor follows the road profile,
   free hills everywhere else.
   --------------------------------------------------------------------- */
function boxDist(x, z, T) {
  const dx = Math.max(Math.abs(x - T.cx) - T.hx, 0);
  const dz = Math.max(Math.abs(z - T.cz) - T.hz, 0);
  return Math.hypot(dx, dz);
}

function hillsFree(x, z) {
  return (
    19 * Math.sin(x * 0.0061 + z * 0.0043 + 1.2) +
    11 * Math.sin(x * 0.0125 - z * 0.0091 + 0.4) +
    6 * Math.cos(x * 0.031 + z * 0.027) +
    4 * Math.sin(x * 0.07 + 1.3) * Math.cos(z * 0.06)
  );
}

function townMask(x, z) {
  return Math.min(sstep(boxDist(x, z, TOWN_A), 25, 240), sstep(boxDist(x, z, TOWN_B), 25, 240));
}

export function terrainHeight(x, z) {
  const free = hillsFree(x, z) * townMask(x, z);
  const rx = roadX(z);
  const dxdz = roadX(z + 0.5) - roadX(z - 0.5); // metres of x per metre of z
  const k = 1 + dxdz * dxdz;
  const dRoad = Math.abs(x - rx) / Math.sqrt(k); // perpendicular distance to the centre-line
  if (dRoad >= 220) return free;
  // height of the nearest centre-line point (so the road corridor is flat ACROSS the road)
  const zc = z + ((x - rx) * dxdz) / k;
  const prof = roadProfile(zc);
  // flat corridor, then free hills fade in while the road's elevation fades out (no cliffs beside the road)
  return prof * (1 - sstep(dRoad, 14, 220)) + free * sstep(dRoad, 14, 90);
}

// Slope (rise/run) along a heading (positive = climbing forward)
export function terrainSlope(x, z, headingY) {
  const step = 1.5;
  const fx = Math.cos(headingY);
  const fz = -Math.sin(headingY);
  const hA = terrainHeight(x + fx * step, z + fz * step);
  const hB = terrainHeight(x - fx * step, z - fz * step);
  return (hA - hB) / (step * 2);
}

// Speed hump just inside the Town A gate. It is REAL geometry for the physics too:
// buses read groundHeight() under each wheel, so the front axle climbs it, the body pitches, then the rear follows.
const HUMP = { z: 17.6, halfLen: 1.8, halfWidth: 7.2, height: 0.14 };
export function humpHeight(x, z) {
  const dz = Math.abs(z - HUMP.z);
  if (dz >= HUMP.halfLen || Math.abs(x) > HUMP.halfWidth) return 0;
  return HUMP.height * 0.5 * (1 + Math.cos((Math.PI * dz) / HUMP.halfLen));
}
// Roads are drawn a few cm above the terrain mesh (to avoid z-fighting). Wheels must ride ON the asphalt,
// otherwise the tyres sink into it, so the physics adds the pavement thickness where a road is.
function pavementOffset(x, z) {
  if (z >= HIGHWAY_START_Z && z < HIGHWAY_END_Z) {
    const rx = roadX(z);
    const dxdz = roadX(z + 0.5) - roadX(z - 0.5);
    if (Math.abs(x - rx) / Math.sqrt(1 + dxdz * dxdz) < HIGHWAY_WIDTH / 2) return 0.07; // highway asphalt + lines
  }
  if (Math.abs(x) < 135 && (Math.abs(z - MAIN_ROAD_Z) < 7 || Math.abs(z - TOWN_B_Z) < 7)) return 0.04; // town main roads
  const ax = Math.abs(x);
  if (ax < 7.4 && z > -19.0 && z < 23.65) return 0.04; // yard lane + gate connector
  if (ax < 23.72 && z > -23.2 && z < 21.2) return 0.02; // yard apron / bays
  if (x > 28 && x < 78 && z > TOWN_B_Z - 52 && z < TOWN_B_Z - 7) return 0.02; // Town B terminal apron
  return 0;
}

// Height of the surface a wheel actually rolls on (terrain + pavement + hump)
export function groundHeight(x, z) {
  return terrainHeight(x, z) + pavementOffset(x, z) + humpHeight(x, z);
}

const _n = new THREE.Vector3();
function terrainNormal(x, z, out) {
  const e = 1.5;
  const hL = terrainHeight(x - e, z);
  const hR = terrainHeight(x + e, z);
  const hD = terrainHeight(x, z - e);
  const hU = terrainHeight(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const l = Math.hypot(nx, ny, nz);
  return out.set(nx / l, ny / l, nz / l);
}

/* ---------------------------------------------------------------------
   Shared resources / helpers
   --------------------------------------------------------------------- */
function shared(o) {
  o.userData.shared = true;
  return o;
}

function disposeGroup(group) {
  group.traverse((o) => {
    if (o.isInstancedMesh && o.dispose) o.dispose();
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (m.userData.shared) return;
        if (m.map) m.map.dispose();
        m.dispose();
      });
    }
  });
}

const terrainMat = shared(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }));
const highwayMat = shared(
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
);
const edgeLineMat = shared(
  new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
);
const centerLineMat = shared(
  new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
);
const signBackMat = shared(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 }));
const treeFoliageMat = shared(new THREE.MeshStandardMaterial({ color: 0x2f6b2a, roughness: 0.9 }));
const treeTrunkMat = shared(new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.95 }));
const treeFoliageGeo = shared(new THREE.ConeGeometry(2.1, 6.2, 7).translate(0, 5.3, 0));
const treeTrunkGeo = shared(new THREE.CylinderGeometry(0.22, 0.3, 2.4, 6).translate(0, 1.2, 0));

// Roadside speed cues: reflector posts every 12 m, lamp posts every 48 m, trees close to the verge
const delinGeo = shared(new THREE.BoxGeometry(0.12, 0.95, 0.12).translate(0, 0.475, 0));
const delinMat = shared(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }));
const reflGeo = shared(new THREE.BoxGeometry(0.13, 0.16, 0.13).translate(0, 0.82, 0));
const reflMat = shared(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, emissive: 0x7f1d1d }));
const poleGeo = shared(new THREE.CylinderGeometry(0.1, 0.15, 8, 8).translate(0, 4, 0));
const poleArmGeo = shared(new THREE.BoxGeometry(2.4, 0.12, 0.12).translate(-1.2, 7.9, 0));

// Flat decals/roads in towns: tiny y-offset + polygonOffset to prevent z-fighting
function flatMat(color, layer = 1, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -layer,
    polygonOffsetUnits: -layer,
    ...extra,
  });
}
const layerY = (layer) => 0.02 * layer;

function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------------------------------------------------
   Signs
   --------------------------------------------------------------------- */
function makeSignTexture(lines, w, h, bg) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.max(64, Math.round((512 * h) / w));
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 8;
  g.strokeRect(10, 10, c.width - 20, c.height - 20);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lh = c.height / (lines.length + 0.5);
  lines.forEach((t, i) => {
    g.font = `bold ${Math.floor(lh * 0.62)}px Arial, sans-serif`;
    g.fillText(t, c.width / 2, lh * (i + 0.85));
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Panel faces +Z of its group; rotate the group to face traffic.
function createSign(lines, w, h, postH, { posts = true, bg = '#14532d' } = {}) {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: makeSignTexture(lines, w, h, bg), roughness: 0.6 })
  );
  panel.position.set(0, postH + h / 2, 0.05);
  g.add(panel);

  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.08), signBackMat);
  back.position.set(0, postH + h / 2, 0);
  back.castShadow = true;
  g.add(back);

  if (posts) {
    const pGeo = new THREE.CylinderGeometry(0.07, 0.07, postH + h * 0.5, 8);
    [-1, 1].forEach((s) => {
      const p = new THREE.Mesh(pGeo, signBackMat);
      p.position.set(s * (w / 2 - 0.25), (postH + h * 0.5) / 2, 0);
      p.castShadow = true;
      g.add(p);
    });
  }
  return g;
}

/* ---------------------------------------------------------------------
   Buildings (window texture, shared base)
   --------------------------------------------------------------------- */
let windowTexBase = null;
function getWindowTexture() {
  if (!windowTexBase) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#e5e7eb';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#1e293b';
    g.fillRect(12, 14, 40, 32);
    g.fillStyle = '#94a3b8';
    g.fillRect(12, 46, 40, 3);
    windowTexBase = new THREE.CanvasTexture(c);
    windowTexBase.colorSpace = THREE.SRGBColorSpace;
  }
  return windowTexBase;
}

const buildingColors = [0x94a3b8, 0x64748b, 0x78716c, 0xa8a29e, 0x7c8798];

function createBuilding(w, h, d, color) {
  const base = getWindowTexture();
  const tx = base.clone();
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  tx.repeat.set(d / 4, h / 4);
  tx.needsUpdate = true;
  const tz = base.clone();
  tz.wrapS = tz.wrapT = THREE.RepeatWrapping;
  tz.repeat.set(w / 4, h / 4);
  tz.needsUpdate = true;
  const sideX = new THREE.MeshStandardMaterial({ color, map: tx, roughness: 0.8 });
  const sideZ = new THREE.MeshStandardMaterial({ color, map: tz, roughness: 0.8 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sideX, sideX, roof, roof, sideZ, sideZ]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addBuildings(parent, list, colliders) {
  list.forEach(([bx, bz, bw, bh, bd], i) => {
    const b = createBuilding(bw, bh, bd, buildingColors[i % buildingColors.length]);
    b.position.set(bx, bh / 2, bz);
    parent.add(b);
    colliders.push({ minX: bx - bw / 2, maxX: bx + bw / 2, minZ: bz - bd / 2, maxZ: bz + bd / 2 });
  });
}

/* ---------------------------------------------------------------------
   Streaming chunks: terrain (+ trees) and highway road rows
   --------------------------------------------------------------------- */
const _grassLow = new THREE.Color(0x4a7a1e);
const _grassHigh = new THREE.Color(0x8a9440);
const _rock = new THREE.Color(0x7b756b);
const _tmpColor = new THREE.Color();
const _dummy = new THREE.Object3D();

function buildTerrainChunk(ix, iz) {
  const cx = (ix + 0.5) * CHUNK;
  const cz = (iz + 0.5) * CHUNK;
  const group = new THREE.Group();
  group.position.set(cx, 0, cz);

  const geo = new THREE.PlaneGeometry(CHUNK, CHUNK, CHUNK_SEGS, CHUNK_SEGS);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const normals = new Float32Array(pos.count * 3);
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const wx = cx + pos.getX(i);
    const wz = cz + pos.getZ(i);
    const h = terrainHeight(wx, wz);
    pos.setY(i, h);

    terrainNormal(wx, wz, _n);
    normals[i * 3] = _n.x;
    normals[i * 3 + 1] = _n.y;
    normals[i * 3 + 2] = _n.z;

    const slope = 1 - _n.y;
    _tmpColor.copy(_grassLow).lerp(_grassHigh, clamp((h + 10) / 70, 0, 1));
    _tmpColor.lerp(_rock, sstep(slope, 0.1, 0.32));
    _tmpColor.multiplyScalar(0.92 + 0.08 * Math.sin(wx * 0.21) * Math.sin(wz * 0.17));
    colors[i * 3] = _tmpColor.r;
    colors[i * 3 + 1] = _tmpColor.g;
    colors[i * 3 + 2] = _tmpColor.b;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();

  const mesh = new THREE.Mesh(geo, terrainMat);
  mesh.receiveShadow = true;
  group.add(mesh);

  // Trees (deterministic per chunk), kept off roads, towns and steep slopes
  const rand = mulberry32((ix * 73856093) ^ (iz * 19349663) ^ 0x9e3779b1);
  const spots = [];
  for (let k = 0; k < 22; k++) {
    const lx = (rand() - 0.5) * CHUNK;
    const lz = (rand() - 0.5) * CHUNK;
    const s = 0.8 + rand() * 0.9;
    const rot = rand() * Math.PI * 2;
    const wx = cx + lx;
    const wz = cz + lz;
    if (townMask(wx, wz) < 0.98) continue;
    if (Math.abs(wx - roadX(wz)) < 18) continue;
    terrainNormal(wx, wz, _n);
    if (_n.y < 0.9) continue;
    spots.push([lx, terrainHeight(wx, wz), lz, s, rot]);
  }
  if (spots.length) {
    const foliage = new THREE.InstancedMesh(treeFoliageGeo, treeFoliageMat, spots.length);
    const trunks = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, spots.length);
    spots.forEach(([lx, y, lz, s, rot], i) => {
      _dummy.position.set(lx, y, lz);
      _dummy.rotation.set(0, rot, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      foliage.setMatrixAt(i, _dummy.matrix);
      trunks.setMatrixAt(i, _dummy.matrix);
    });
    foliage.castShadow = true;
    foliage.frustumCulled = false;
    trunks.frustumCulled = false;
    foliage.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    group.add(foliage, trunks);
  }
  return group;
}

// Build one ribbon geometry (several strips) for the highway inside z0 .. z0+CHUNK
function roadStripGeometry(z0, strips, yOff) {
  const pos = [];
  const idx = [];
  const segs = CHUNK / ROAD_STEP;
  let vc = 0;
  for (let i = 0; i < segs; i++) {
    const za = z0 + i * ROAD_STEP;
    const zb = za + ROAD_STEP;
    if (zb <= HIGHWAY_START_Z || za >= HIGHWAY_END_Z) continue;
    const fa = getRoadFrame(za);
    const fb = getRoadFrame(zb);
    const gi = Math.round(za / ROAD_STEP);
    for (const s of strips) {
      if (s.dash && gi % 4 !== 0) continue;
      pos.push(
        fa.x + fa.nx * s.tL, fa.y + yOff, za - z0 + fa.nz * s.tL,
        fa.x + fa.nx * s.tR, fa.y + yOff, za - z0 + fa.nz * s.tR,
        fb.x + fb.nx * s.tL, fb.y + yOff, zb - z0 + fb.nz * s.tL,
        fb.x + fb.nx * s.tR, fb.y + yOff, zb - z0 + fb.nz * s.tR
      );
      idx.push(vc, vc + 2, vc + 1, vc + 1, vc + 2, vc + 3);
      vc += 4;
    }
  }
  if (!vc) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const normals = new Float32Array(vc * 3);
  for (let i = 0; i < vc; i++) normals[i * 3 + 1] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

function addInstanced(group, geo, mat, list, cast = false) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach(([x, y, z, sc, rot], i) => {
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(0, rot || 0, 0);
    _dummy.scale.setScalar(sc || 1);
    _dummy.updateMatrix();
    m.setMatrixAt(i, _dummy.matrix);
  });
  m.instanceMatrix.needsUpdate = true;
  m.frustumCulled = false;
  m.castShadow = cast;
  group.add(m);
  return m;
}

function buildRoadRow(iz) {
  const z0 = iz * CHUNK;
  const z1 = z0 + CHUNK;
  if (z1 <= HIGHWAY_START_Z || z0 >= HIGHWAY_END_Z) return null;

  const group = new THREE.Group();
  group.position.set(0, 0, z0);
  const hw = HIGHWAY_WIDTH / 2;

  const asphalt = roadStripGeometry(z0, [{ tL: -hw, tR: hw }], 0.06);
  if (asphalt) {
    const m = new THREE.Mesh(asphalt, highwayMat);
    m.receiveShadow = true;
    group.add(m);
  }
  const edges = roadStripGeometry(z0, [{ tL: -hw + 0.3, tR: -hw + 0.45 }, { tL: hw - 0.45, tR: hw - 0.3 }], 0.075);
  if (edges) group.add(new THREE.Mesh(edges, edgeLineMat));
  const dashes = roadStripGeometry(z0, [{ tL: -0.09, tR: 0.09, dash: true }], 0.075);
  if (dashes) group.add(new THREE.Mesh(dashes, centerLineMat));

  // Reflector posts both sides (z is a multiple of 12 so they line up across chunk rows)
  const posts = [];
  for (let k = 0; k < CHUNK / 12; k++) {
    const z = z0 + k * 12;
    if (z < HIGHWAY_START_Z + 20 || z > HIGHWAY_END_Z) continue;
    const f = getRoadFrame(z);
    for (const side of [-1, 1]) {
      const off = side * (hw + 0.9);
      posts.push([f.x + f.nx * off, f.y, z - z0 + f.nz * off]);
    }
  }
  if (posts.length) {
    addInstanced(group, delinGeo, delinMat, posts);
    addInstanced(group, reflGeo, reflMat, posts);
  }

  // Lamp posts every 48 m on the left shoulder
  const lamps = [];
  for (let z = Math.ceil(z0 / 48) * 48; z < z1; z += 48) {
    if (z < HIGHWAY_START_Z + 30 || z > HIGHWAY_END_Z) continue;
    const f = getRoadFrame(z);
    const off = hw + 2.2;
    lamps.push([f.x + f.nx * off, f.y, z - z0 + f.nz * off]);
  }
  if (lamps.length) {
    addInstanced(group, poleGeo, signBackMat, lamps, true);
    addInstanced(group, poleArmGeo, signBackMat, lamps);
  }

  // Trees right beside the verge (the old minimum was 18 m, so nothing flashed past)
  const rr = mulberry32((iz * 2654435761) ^ 0x51ed270b);
  const nearTrees = [];
  for (let k = 0; k < 16; k++) {
    const zt = z0 + rr() * CHUNK;
    const side = rr() < 0.5 ? -1 : 1;
    const off = 9 + rr() * 18;
    const sc = 0.8 + rr() * 0.9;
    const rot = rr() * Math.PI * 2;
    if (zt < HIGHWAY_START_Z + 40 || zt > HIGHWAY_END_Z - 40) continue;
    const f = getRoadFrame(zt);
    const tx = f.x + side * f.nx * off;
    const tz = zt + side * f.nz * off;
    if (townMask(tx, tz) < 0.98) continue;
    terrainNormal(tx, tz, _n);
    if (_n.y < 0.88) continue;
    nearTrees.push([tx, terrainHeight(tx, tz), tz - z0, sc, rot]);
  }
  if (nearTrees.length) {
    addInstanced(group, treeFoliageGeo, treeFoliageMat, nearTrees, true);
    addInstanced(group, treeTrunkGeo, treeTrunkMat, nearTrees);
  }

  // Kilometre posts every 1 km on the left shoulder (northbound traffic side)
  for (let k = 1; k < TOWN_B_Z / 1000; k++) {
    const kz = k * 1000;
    if (kz < z0 || kz >= z1) continue;
    const f = getRoadFrame(kz);
    const sign = createSign([`KM ${k}`, `TOWN B ${TOWN_B_Z / 1000 - k} km`], 3.2, 1.4, 1.5);
    const off = hw + 3.2;
    sign.position.set(f.x + f.nx * off, f.y, kz - z0 + f.nz * off);
    sign.rotation.y = Math.PI; // faces southwards, towards northbound drivers
    group.add(sign);
  }
  return group;
}

/* ---------------------------------------------------------------------
   Fences, sliding gate, speed hump (Town A yard)
   --------------------------------------------------------------------- */
function addFenceSpan(parent, x1, z1, x2, z2, height, postMat, railMat, picketMat, picketSpacing = 0.42) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);

  const span = new THREE.Group();
  span.position.set(x1, 0, z1);
  span.rotation.y = angle;

  const postGeo = new THREE.BoxGeometry(0.18, height + 0.15, 0.18);
  const startPost = new THREE.Mesh(postGeo, postMat);
  startPost.position.set(0, (height + 0.15) / 2, 0);
  startPost.castShadow = true;
  startPost.receiveShadow = true;
  span.add(startPost);

  const endPost = startPost.clone();
  endPost.position.z = length;
  span.add(endPost);

  const railGeo = new THREE.BoxGeometry(0.08, 0.1, length);
  [height * 0.25, height * 0.82].forEach((yPos) => {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(0, yPos, length / 2);
    rail.castShadow = true;
    span.add(rail);
  });

  const picketCount = Math.max(1, Math.floor(length / picketSpacing) - 1);
  const picketGeo = new THREE.BoxGeometry(0.05, height - 0.12, 0.08);
  for (let i = 1; i <= picketCount; i++) {
    const zPos = (length / (picketCount + 1)) * i;
    const picket = new THREE.Mesh(picketGeo, picketMat);
    picket.position.set(0, (height - 0.12) / 2 + 0.06, zPos);
    picket.castShadow = true;
    span.add(picket);
  }
  parent.add(span);
}

// The leaf runs on its own track just OUTSIDE the fence line so it never clips through the fence
function createSlidingGate(gateZ, openingWidth, height, postMat, railMat, picketMat, wheelMat) {
  const gateGroup = new THREE.Group();
  const leafZ = gateZ + 0.32;

  const trackLength = openingWidth * 2.5;
  const track = new THREE.Mesh(new THREE.BoxGeometry(trackLength, 0.06, 0.22), railMat);
  track.position.set(openingWidth * 0.55, 0.03, leafZ);
  track.receiveShadow = true;
  gateGroup.add(track);

  const leafWidth = openingWidth + 0.3;
  const closedX = 0;
  const openX = openingWidth * 1.08;

  const leaf = new THREE.Group();
  leaf.position.set(closedX, 0, leafZ);

  const frameSideGeo = new THREE.BoxGeometry(0.14, height, 0.14);
  const leftStile = new THREE.Mesh(frameSideGeo, postMat);
  leftStile.position.set(-leafWidth / 2, height / 2 + 0.08, 0);
  leftStile.castShadow = true;
  leaf.add(leftStile);
  const rightStile = leftStile.clone();
  rightStile.position.x = leafWidth / 2;
  leaf.add(rightStile);

  const hBarGeo = new THREE.BoxGeometry(leafWidth, 0.11, 0.11);
  [0.25, 0.55, 0.88].forEach((ratio) => {
    const bar = new THREE.Mesh(hBarGeo, railMat);
    bar.position.set(0, height * ratio + 0.08, 0);
    bar.castShadow = true;
    leaf.add(bar);
  });

  const barCount = Math.floor(leafWidth / 0.38);
  const vBarGeo = new THREE.BoxGeometry(0.05, height - 0.12, 0.06);
  for (let i = 1; i < barCount; i++) {
    const xPos = -leafWidth / 2 + (leafWidth / barCount) * i;
    const vBar = new THREE.Mesh(vBarGeo, picketMat);
    vBar.position.set(xPos, height / 2 + 0.08, 0);
    vBar.castShadow = true;
    leaf.add(vBar);
  }

  const rollerGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.12, 14);
  rollerGeo.rotateX(Math.PI / 2);
  [-leafWidth * 0.42, leafWidth * 0.42].forEach((wx) => {
    const roller = new THREE.Mesh(rollerGeo, wheelMat);
    roller.position.set(wx, 0.09, 0);
    roller.castShadow = true;
    leaf.add(roller);
  });

  gateGroup.add(leaf);
  return { gateGroup, leaf, leafWidth, openX, closedX, gateZ, leafZ };
}

function createHumpMesh() {
  const w = HUMP.halfWidth * 2;
  const d = HUMP.halfLen * 2;
  const geo = new THREE.PlaneGeometry(w, d, 16, 20);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    pos.setY(i, HUMP.height * 0.5 * (1 + Math.cos((Math.PI * Math.abs(z)) / HUMP.halfLen)));
  }
  const flat = geo.toNonIndexed(); // crisp yellow / black stripes (colour per triangle)
  flat.computeVertexNormals();
  const fp = flat.attributes.position;
  const colors = new Float32Array(fp.count * 3);
  for (let t = 0; t < fp.count; t += 3) {
    const cx = (fp.getX(t) + fp.getX(t + 1) + fp.getX(t + 2)) / 3;
    const yellow = Math.floor((cx + w / 2) / 0.9) % 2 === 0;
    for (let k = 0; k < 3; k++) {
      colors[(t + k) * 3] = yellow ? 0.98 : 0.07;
      colors[(t + k) * 3 + 1] = yellow ? 0.76 : 0.08;
      colors[(t + k) * 3 + 2] = yellow ? 0.08 : 0.1;
    }
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
  mesh.position.set(0, layerY(2) + 0.002, HUMP.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Flat main road along X with a dashed centre line
function addMainRoad(parent, z, roadMat, dashMat) {
  const road = new THREE.Mesh(new THREE.PlaneGeometry(270, 14), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, layerY(2), z);
  road.receiveShadow = true;
  parent.add(road);

  const dashGeo = new THREE.PlaneGeometry(2.8, 0.18);
  for (let x = -130; x <= 130; x += 5.6) {
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.rotation.x = -Math.PI / 2;
    d.position.set(x, layerY(3), z);
    parent.add(d);
  }
}

/* ---------------------------------------------------------------------
   TOWN A: two-sided parking yard + gate + main road + city blocks
   --------------------------------------------------------------------- */
function buildTownA(root, busLength, colliders) {
  const g = new THREE.Group();
  root.add(g);

  const asphaltMat = flatMat(0x334155, 1);
  const laneMat = flatMat(0x273549, 2);
  const roadMat = flatMat(0x1e293b, 2);
  const whiteMat = flatMat(0xf8fafc, 3, { roughness: 0.7 });
  const yellowMat = flatMat(0xfbbf24, 3, { roughness: 0.7 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.3 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.4 });
  const picketMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.2 });
  const rollerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });

  const baysPerSide = 4;
  const bayWidth = 4.6;
  const bayDepth = busLength + 1.6;
  const laneHalfWidth = 7.4;
  const yardSpanZ = baysPerSide * bayWidth;
  const startZ = -yardSpanZ / 2;

  const yardApron = new THREE.Mesh(new THREE.PlaneGeometry(laneHalfWidth * 2 + bayDepth * 2 + 4, yardSpanZ + 26), asphaltMat);
  yardApron.rotation.x = -Math.PI / 2;
  yardApron.position.set(0, layerY(1), -1);
  yardApron.receiveShadow = true;
  g.add(yardApron);

  const outerEdgeX = laneHalfWidth + bayDepth + 0.4;
  const fenceX = outerEdgeX + 1.2;
  const backZ = startZ - 10.4; // yard extended 8 m so buses have room to reverse into bays
  const frontZ = startZ + yardSpanZ + 12.0; // 21.2
  const gateHalfWidth = 7.5;
  const fenceHeight = 2.3;

  const laneStartZ = backZ + 0.6;
  const laneEndZ = frontZ + 0.5;
  const laneStrip = new THREE.Mesh(new THREE.PlaneGeometry(laneHalfWidth * 2, laneEndZ - laneStartZ), laneMat);
  laneStrip.rotation.x = -Math.PI / 2;
  laneStrip.position.set(0, layerY(2), (laneStartZ + laneEndZ) / 2);
  laneStrip.receiveShadow = true;
  g.add(laneStrip);

  const dashGeo = new THREE.PlaneGeometry(0.18, 2.4);
  for (let z = laneStartZ + 2.0; z <= laneEndZ - 2.4; z += 4.6) {
    const dash = new THREE.Mesh(dashGeo, yellowMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, layerY(3), z);
    g.add(dash);
  }

  const dividerGeo = new THREE.PlaneGeometry(bayDepth, 0.16);
  const stopGeo = new THREE.BoxGeometry(0.24, 0.15, 2.5);
  for (let i = 0; i <= baysPerSide; i++) {
    const z = startZ + i * bayWidth;
    [-1, 1].forEach((side) => {
      const line = new THREE.Mesh(dividerGeo, whiteMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(side * (laneHalfWidth + bayDepth / 2), layerY(3), z);
      g.add(line);
    });
  }
  for (let i = 0; i < baysPerSide; i++) {
    const bayCenterZ = startZ + (i + 0.5) * bayWidth;
    [-1, 1].forEach((side) => {
      const stop = new THREE.Mesh(stopGeo, whiteMat);
      stop.position.set(side * (laneHalfWidth + bayDepth - 1.4), 0.075, bayCenterZ);
      stop.castShadow = true;
      g.add(stop);
    });
  }

  const curbGeo = new THREE.BoxGeometry(0.5, 0.24, yardSpanZ + 1.4);
  [-1, 1].forEach((side) => {
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(side * outerEdgeX, 0.12, 0);
    curb.castShadow = true;
    curb.receiveShadow = true;
    g.add(curb);
  });

  addFenceSpan(g, -fenceX, backZ, fenceX, backZ, fenceHeight, postMat, railMat, picketMat);
  addFenceSpan(g, -fenceX, backZ, -fenceX, frontZ, fenceHeight, postMat, railMat, picketMat);
  addFenceSpan(g, fenceX, backZ, fenceX, frontZ, fenceHeight, postMat, railMat, picketMat);
  addFenceSpan(g, -fenceX, frontZ, -gateHalfWidth, frontZ, fenceHeight, postMat, railMat, picketMat);
  addFenceSpan(g, gateHalfWidth, frontZ, fenceX, frontZ, fenceHeight, postMat, railMat, picketMat);

  const gate = createSlidingGate(frontZ, gateHalfWidth * 2, fenceHeight, postMat, railMat, picketMat, rollerMat);
  g.add(gate.gateGroup);

  g.add(createHumpMesh());

  // short connector between the gate and the main road
  const connector = new THREE.Mesh(new THREE.PlaneGeometry(laneHalfWidth * 2, 1.9), laneMat);
  connector.rotation.x = -Math.PI / 2;
  connector.position.set(0, layerY(2), frontZ + 1.5);
  connector.receiveShadow = true;
  g.add(connector);

  // Main road along X (the highway continues north from here along x = 0)
  addMainRoad(g, MAIN_ROAD_Z, roadMat, yellowMat);

  const wallThick = 0.25;
  colliders.push(
    { minX: -fenceX - wallThick, maxX: fenceX + wallThick, minZ: backZ - wallThick, maxZ: backZ + wallThick },
    { minX: -fenceX - wallThick, maxX: -fenceX + wallThick, minZ: backZ, maxZ: frontZ },
    { minX: fenceX - wallThick, maxX: fenceX + wallThick, minZ: backZ, maxZ: frontZ },
    { minX: -fenceX, maxX: -gateHalfWidth, minZ: frontZ - wallThick, maxZ: frontZ + wallThick },
    { minX: gateHalfWidth, maxX: fenceX, minZ: frontZ - wallThick, maxZ: frontZ + wallThick }
  );

  const roadZ = MAIN_ROAD_Z;
  addBuildings(
    g,
    [
      [-42, roadZ + 28, 16, 18, 14],
      [-68, roadZ + 28, 18, 26, 16],
      [42, roadZ + 28, 16, 22, 14],
      [68, roadZ + 28, 18, 16, 16],
      [-45, roadZ + 62, 16, 30, 14],
      [45, roadZ + 62, 16, 24, 14],
      [-42, roadZ - 26, 14, 16, 12],
      [42, roadZ - 26, 14, 20, 12],
    ],
    colliders
  );

  // Signs: leaving Town A (northbound) and arriving back from Town B (southbound)
  const leaveSign = createSign(['TOWN B', '100 km'], 4.2, 1.8, 1.8);
  leaveSign.position.set(9.5, 0, 78);
  leaveSign.rotation.y = Math.PI;
  g.add(leaveSign);

  const welcomeA = createSign(['WELCOME TO', 'TOWN A'], 4.2, 1.8, 1.8);
  welcomeA.position.set(-9.5, 0, 205);
  g.add(welcomeA);

  // Bays: the three player buses sit nose-out on the left; the right-hand bays are the depot
  // bays used by the self-driving buses (they drive in forwards and reverse out).
  const bayZ = (i) => startZ + (i + 0.5) * bayWidth;
  const slotX = laneHalfWidth + bayDepth * 0.5;
  const parkSlots = [
    { x: -slotX, z: bayZ(1), rotY: 0 }, // Bus 1 (red)
    { x: -slotX, z: bayZ(2), rotY: 0 }, // Bus 2 (blue)  <- the one you drive
    { x: -slotX, z: bayZ(0), rotY: 0 }, // Bus 3 (green)
  ];
  const yard = { slotX, bayZ: [0, 1, 2, 3].map(bayZ), laneHalf: laneHalfWidth, gateZ: frontZ, backZ };

  return { gate, parkSlots, yard };
}

/* ---------------------------------------------------------------------
   TOWN B: main road, city blocks and a bus terminal with a canopy
   --------------------------------------------------------------------- */
function buildTownB(root, colliders) {
  const g = new THREE.Group();
  root.add(g);
  const z0 = TOWN_B_Z;

  const asphaltMat = flatMat(0x334155, 1);
  const roadMat = flatMat(0x1e293b, 2);
  const whiteMat = flatMat(0xf8fafc, 3, { roughness: 0.7 });
  const yellowMat = flatMat(0xfbbf24, 3, { roughness: 0.7 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.4 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });

  addMainRoad(g, z0, roadMat, yellowMat);

  addBuildings(
    g,
    [
      [-42, z0 + 28, 16, 20, 14],
      [-68, z0 + 28, 18, 14, 16],
      [42, z0 + 28, 16, 28, 14],
      [68, z0 + 28, 18, 18, 16],
      [-45, z0 + 62, 16, 24, 14],
      [45, z0 + 62, 16, 32, 14],
      [-42, z0 - 26, 14, 18, 12],
      [-72, z0 - 26, 14, 22, 12],
    ],
    colliders
  );

  // Bus terminal south-east of the junction
  const bayW = 4.6;
  const bayD = 14.32;
  const bays = 6;
  const tx0 = 39.2;
  const tz0 = z0 - 44; // south end of bays
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(50, 46), asphaltMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(53, layerY(1), z0 - 29.5);
  apron.receiveShadow = true;
  g.add(apron);

  const lineGeo = new THREE.PlaneGeometry(0.16, bayD);
  for (let i = 0; i <= bays; i++) {
    const l = new THREE.Mesh(lineGeo, whiteMat);
    l.rotation.x = -Math.PI / 2;
    l.position.set(tx0 + i * bayW, layerY(3), tz0 + bayD / 2);
    g.add(l);
  }
  const stopGeo = new THREE.BoxGeometry(2.5, 0.15, 0.24);
  for (let i = 0; i < bays; i++) {
    const s = new THREE.Mesh(stopGeo, whiteMat);
    s.position.set(tx0 + (i + 0.5) * bayW, 0.075, tz0 + 1.4);
    s.castShadow = true;
    g.add(s);
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(bays * bayW + 3, 0.35, bayD + 1), roofMat);
  roof.position.set(53, 5.2, tz0 + bayD / 2 - 0.2);
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);
  for (let i = 0; i < 5; i++) {
    const px = tx0 + (i * bays * bayW) / 4;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 0.5), steelMat);
    post.position.set(px, 2.6, tz0 - 0.4);
    post.castShadow = true;
    g.add(post);
    colliders.push({ minX: px - 0.25, maxX: px + 0.25, minZ: tz0 - 0.65, maxZ: tz0 - 0.15 });
  }
  const termSign = createSign(['TOWN B', 'BUS TERMINAL'], 10, 1.7, 5.4, { posts: false, bg: '#1d4ed8' });
  termSign.position.set(53, 0, tz0 + bayD + 0.1);
  g.add(termSign);

  // Entry / exit signs
  const welcomeB = createSign(['WELCOME TO', 'TOWN B'], 4.2, 1.8, 1.8);
  welcomeB.position.set(9.5, 0, z0 - 110);
  welcomeB.rotation.y = Math.PI;
  g.add(welcomeB);

  const backToA = createSign(['TOWN A', '100 km'], 4.2, 1.8, 1.8);
  backToA.position.set(-9.5, 0, z0 + 110);
  g.add(backToA);
}

/* ---------------------------------------------------------------------
   PUBLIC API
   --------------------------------------------------------------------- */
export function createWorld(scene, busLength = 12.72) {
  const root = new THREE.Group();
  scene.add(root);
  const colliders = [];
  const townA = buildTownA(root, busLength, colliders);
  buildTownB(root, colliders);

  const streamRoot = new THREE.Group();
  scene.add(streamRoot);
  const terrainChunks = new Map();
  const roadRows = new Map();

  function update(px, pz, budget = 4) {
    const cix = Math.floor(px / CHUNK);
    const ciz = Math.floor(pz / CHUNK);

    const wanted = [];
    for (let dz = -VIEW_RADIUS; dz <= VIEW_RADIUS; dz++) {
      for (let dx = -VIEW_RADIUS; dx <= VIEW_RADIUS; dx++) {
        wanted.push([cix + dx, ciz + dz, dx * dx + dz * dz]);
      }
    }
    wanted.sort((a, b) => a[2] - b[2]);

    let built = 0;
    for (const [ix, iz] of wanted) {
      const key = ix + ',' + iz;
      if (terrainChunks.has(key)) continue;
      if (built >= budget) break;
      const grp = buildTerrainChunk(ix, iz);
      streamRoot.add(grp);
      terrainChunks.set(key, grp);
      built++;
    }

    for (let iz = ciz - VIEW_RADIUS; iz <= ciz + VIEW_RADIUS; iz++) {
      if (roadRows.has(iz)) continue;
      const row = buildRoadRow(iz);
      roadRows.set(iz, row);
      if (row) streamRoot.add(row);
    }

    for (const [key, grp] of terrainChunks) {
      const [ix, iz] = key.split(',').map(Number);
      if (Math.abs(ix - cix) > VIEW_RADIUS + 1 || Math.abs(iz - ciz) > VIEW_RADIUS + 1) {
        streamRoot.remove(grp);
        disposeGroup(grp);
        terrainChunks.delete(key);
      }
    }
    for (const [iz, row] of roadRows) {
      if (Math.abs(iz - ciz) > VIEW_RADIUS + 1) {
        if (row) {
          streamRoot.remove(row);
          disposeGroup(row);
        }
        roadRows.delete(iz);
      }
    }
  }

  return { update, colliders, gate: townA.gate, parkSlots: townA.parkSlots, yard: townA.yard };
}