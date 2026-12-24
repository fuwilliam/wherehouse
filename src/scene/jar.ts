// @ts-nocheck
// The money jar on the desk. It's full to the line when you have this week's rent.
import * as T from 'three'; import R from '@dimforge/rapier3d-compat';
/** Coins up to the rent line, and the most that fit. */
export const TO_LINE = 70, MOST = 110;
const RAD = .031, HALF = .0055, IN = .1, LINE = .152, TALL = .235, K = 10; // the physics runs ten times bigger, small things jitter
export const coinsFor = (money, rent) => (money <= 0 ? 0 : Math.max(1, Math.min(MOST, Math.round((money / rent) * TO_LINE))));
export function makeJar({ sound, calm, print, wake }) {
  const g = new T.Group(), v = (xs) => xs.map(([x, y]) => new T.Vector2(x, y));
  const shape = new T.LatheGeometry(v([[0, .004], [.094, .004], [.108, .014], [.111, .03], [.111, .185], [.104, .205], [.094, .214], [.094, .226], [.1, .23], [.1, TALL], [.094, TALL + .003], [.089, TALL], [.088, .212], [.1, .2], [.105, .184], [.105, .03], [.1, .016], [0, .012]]), 48);
  const pane = (side, opacity) => new T.MeshPhysicalMaterial({ color: '#a3bdb9', transparent: true, opacity, roughness: .06, metalness: 0, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 3.2, side, depthWrite: false }), glass = new T.Group(); for (const [side, o, n] of [[T.BackSide, .09, 1], [T.FrontSide, .11, 3]]) { const m = new T.Mesh(shape, pane(side, o)); m.renderOrder = n; glass.add(m); } g.add(glass);
  const h = HALF, c = RAD, coin = new T.LatheGeometry(v([[0, -h * .6], [c * .76, -h * .6], [c * .82, -h], [c * .96, -h], [c, -h * .6], [c, h * .6], [c * .96, h], [c * .82, h], [c * .76, h * .6], [0, h * .6]]), 22), gold = new T.MeshStandardMaterial({ color: '#f0b545', metalness: 1, roughness: .3, envMapIntensity: 1.9, emissive: '#7a4a08', emissiveIntensity: .35 }), pile = new T.InstancedMesh(coin, gold, MOST + 30); pile.count = 0; pile.frustumCulled = false; pile.receiveShadow = true; g.add(pile);
  const ring = new T.Mesh(new T.TorusGeometry(.1125, .0016, 8, 48), new T.MeshBasicMaterial({ color: '#e8501f' })); ring.rotation.x = Math.PI / 2; ring.position.y = LINE; ring.renderOrder = 4; ring.visible = false; g.add(ring);
  const tag = new T.Mesh(new T.PlaneGeometry(.088, .03), print(264, 90, (d) => { d.fillStyle = '#e8501f'; d.fillRect(0, 0, 264, 90); d.fillStyle = '#fff'; d.font = '800 66px "Bricolage Grotesque"'; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillText('Rent', 132, 48); })); tag.position.set(0, LINE, .1145); tag.renderOrder = 5; tag.visible = false; g.add(tag);
  const world = new R.World({ x: 0, y: -9.81 * K * .8, z: 0 }); world.timestep = 1 / 90; world.createCollider(R.ColliderDesc.cylinder(.05, IN * K * 1.1).setTranslation(0, .16 - .05, 0).setFriction(.5)); const N = 20; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, half = IN * K * Math.tan(Math.PI / N) + .03; world.createCollider(R.ColliderDesc.cuboid(.1, 4, half).setTranslation(Math.cos(a) * (IN * K + .1), 4, Math.sin(a) * (IN * K + .1)).setRotation(new T.Quaternion().setFromEuler(new T.Euler(0, -a, 0))).setFriction(.3)); }
  let coins = [], out = [], queue = 0, next = 0, gap = 50, drops = 0, acc = 0, quiet = 0, last = 0, want = 0; const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3();
  const drop = (y) => { const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation((Math.random() - .5) * .9, y, (Math.random() - .5) * .9).setRotation(new T.Quaternion().setFromEuler(new T.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6))).setLinvel(0, -4, 0).setAngvel({ x: Math.random() * 16 - 8, y: 0, z: Math.random() * 16 - 8 }).setCcdEnabled(true).setLinearDamping(.25).setAngularDamping(.6)); world.createCollider(R.ColliderDesc.roundCylinder(HALF * K * .7, RAD * K * .95, .015).setRestitution(.22).setFriction(.35).setDensity(2), b); coins.push({ b, v: 4 }); };
  const top = (n) => [...coins].sort((a, b) => b.b.translation().y - a.b.translation().y).slice(0, n), free = (c) => { world.removeRigidBody(c.b); coins.splice(coins.indexOf(c), 1); };
  const draw = () => { let i = 0; for (const { b } of coins) { const p = b.translation(), r = b.rotation(); pile.setMatrixAt(i++, M.compose(P.set(p.x / K, p.y / K, p.z / K), Q.set(r.x, r.y, r.z, r.w), S.setScalar(1))); } for (const o of out) pile.setMatrixAt(i++, M.compose(o.p, o.q, S.setScalar(o.s))); pile.count = i; pile.instanceMatrix.needsUpdate = true; };
  const still = () => coins.every((c) => c.b.isSleeping());
  return {
    g, glass,
    /** Drops coins in or takes them out until the jar shows this much. `now` does it without the show. */
    set(money, rent, now) {
      ring.visible = tag.visible = rent > 0; const to = rent > 0 ? coinsFor(money, rent) : 0, d = to - (want + drops); want = to; drops = 0;
      if (now || calm) { queue = 0; out = []; while (coins.length > to) free(top(1)[0]); let k = 0; while (coins.length < to) { drop(3 + (k++ % 6) * .8); for (let i = 0; i < 9; i++) world.step(); } for (let i = 0; i < 260 && !still(); i++) world.step(); draw(); wake(); return; }
      if (d > 0) { queue += d; gap = Math.min(75, 1300 / queue); } else if (d < 0) { let n = -d; const held = Math.min(queue, n); queue -= held; n -= held; top(n).forEach((c, i) => { const p = c.b.translation(), r = c.b.rotation(); out.push({ p: new T.Vector3(p.x / K, p.y / K, p.z / K), q: new T.Quaternion(r.x, r.y, r.z, r.w), v: new T.Vector3(-.1 - Math.random() * .35, 1.15 + Math.random() * .5, .15 + Math.random() * .3), w: Math.random() * 12 - 6, s: 1, wait: i * Math.min(45, 700 / n) }); free(c); }); }
      quiet = 0; wake(); },
    /** A payment while the jar is already full still drops a few in. They sink into the pile. */
    extra(n) { if (calm || want < MOST) return; queue += n; drops += n; quiet = 0; },
    /** Moves the coins. True as long as something is moving. */
    frame(now, dt) {
      const busy = queue > 0 || out.length > 0 || (coins.length > 0 && quiet < 1 && !still()); if (!busy) { if (drops && !queue) { for (const c of top(drops)) free(c); drops = 0; draw(); return true; } return false; }
      if (queue > 0 && now > next) { drop(4.2); queue--; next = now + gap; quiet = 0; }
      acc = Math.min(acc + dt, .06); while (acc > world.timestep) { world.step(); acc -= world.timestep; } let hard = 0, fast = 0; for (const c of coins) { const l = c.b.linvel(), s = Math.hypot(l.x, l.y, l.z); hard = Math.max(hard, c.v - s); fast = Math.max(fast, s); c.v = s; } if (hard > 2.2 && now - last > 45) { last = now; sound('clink', Math.min(.5, .14 + hard / 30), .5); } quiet = queue || fast > .5 ? 0 : quiet + dt;
      for (const o of out) { if ((o.wait -= dt * 1000) > 0) continue; if (!o.gone) { o.gone = 1; if (now - last > 60) { last = now; sound('clink', .2, .5); } } o.v.y -= 2.6 * dt; o.p.addScaledVector(o.v, dt); o.q.multiply(Q.setFromAxisAngle(P.set(1, 0, 0), o.w * dt)); if (o.v.y < .25) o.s -= dt * 4; } out = out.filter((o) => o.s > 0); draw(); return true; },
    /** For tests: coins in the jar, and how high the pile is next to the line. */
    level: () => [coins.length, Math.max(0, ...top(8).map((c) => c.b.translation().y / K)), LINE],
  };
}
