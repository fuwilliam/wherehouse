// @ts-nocheck
// Round stickers on the things themselves. On smooth things they follow the shape, on bumpy ones they lie flat in front.
import * as T from 'three'; import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js'; import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const INKS = { red: '#d0140e', blue: '#0a4bd0', green: '#0a8a3c', white: '#ffffff' };
/** Where it goes on each thing, seen from the front: right, up, and how wide. */
const SPOT = { duck: [.03, -.07, .12], gnome: [.022, -.062, .098], boombox: [0, -.03, .12], camera: [-.115, -.02, .095], clock: [0, -.03, .12], plant: [0, -.11, .125] };
const ROUND = ['duck', 'plant'], mats = {}, shapes = {}, flat = new T.PlaneGeometry(1, 1);
function vinyl(color, n) { return mats[`${color} ${n ?? ''}`] ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); };
  disc(126, '#2b1d14'); disc(119, '#ffffff'); if (color === 'white') { disc(102, '#4a4038'); disc(92, '#ffffff'); } else disc(98, INKS[color] ?? '#888');
  if (n) { g.fillStyle = color === 'white' ? '#2b1d14' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${n > 9 ? 112 : 142}px "Bricolage Grotesque"`; g.fillText(n, 128, 138); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return new T.MeshStandardMaterial({ map: t, roughness: .45, alphaTest: .5, emissive: '#fff', emissiveMap: t, emissiveIntensity: .1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); })(); }
/** Cut out once for each kind of thing, in the thing's own space. */
function shape(kind, w, turn) { return shapes[kind] ??= (() => { const p = w.clone(true), [x, y, d] = SPOT[kind]; p.position.set(0, 0, 0); p.scale.setScalar(1); p.rotation.set(0, turn, 0); p.updateMatrixWorld(true); const solid = []; p.traverse((o) => { let v = o.isMesh; for (let q = o; q; q = q.parent) v &&= q.visible; if (v) solid.push(o); });
  const hit = new T.Raycaster(new T.Vector3(x, y, 3), new T.Vector3(0, 0, -1)).intersectObjects(solid, false)[0]; if (!hit) return null; const out = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).add(new T.Vector3(0, 0, 1.5)).normalize(), aim = new T.Object3D(); aim.lookAt(out);
  if (!ROUND.includes(kind)) { let z = -9; const ray = new T.Raycaster(); for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) if (i * i + k * k <= 9) { ray.set(new T.Vector3(x + (i / 6) * d * .96, y + (k / 6) * d * .96, 3), new T.Vector3(0, 0, -1)); z = Math.max(z, ray.intersectObjects(solid, false)[0]?.point.z ?? -9); } return new T.PlaneGeometry(d, d).translate(x, y, z + .002).rotateY(-turn); }
  const parts = solid.map((m) => new DecalGeometry(m, hit.point, aim.rotation, new T.Vector3(d, d, d * .9))).filter((g) => g.attributes.position.count); return parts.length ? mergeGeometries(parts).applyMatrix4(new T.Matrix4().makeRotationY(-turn)) : null; })(); }
const put = (o, geo, m) => { const s = new T.Mesh(geo, m); s.receiveShadow = true; s.userData.sticker = 1; o.add(s); return s; }, clean = (o) => { for (const c of [...o.children]) if (c.userData.sticker) o.remove(c); };
/** One sticker on a thing. None at all is null in the table. */
export function stick(o, kind, w, turn, color) { clean(o); if (!color) return; const g = shape(kind, w, turn); if (g) put(o, g, vinyl(color)); }
/** A crate has one of each color on the front, with how many of them are inside. */
export function stickCrate(o, y, turn, list) { clean(o); const all = list.filter(([c]) => c), d = Math.min(.1, .33 / Math.max(1, all.length)), g = new T.Group(); g.userData.sticker = 1; g.rotation.y = -turn; all.forEach(([c, n], i) => { const s = put(g, flat, vinyl(c, n)); s.scale.set(d, d, 1); s.position.set((i - (all.length - 1) / 2) * d * 1.04, y, .163); }); o.add(g); }
