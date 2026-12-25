export const MAP = [
  "11111111111222222222222222222222",
  "1........1112.........22......22",
  "1........1111.........22......22",
  "1...............I.....22A..I..22",
  "1........1111.................22",
  "1........1112.........22......22",
  "1111111111122.........22....+.22",
  "1111111111122..B....I.22......22",
  "2222222222222.........2222222222",
  "2........22222222..2222222222222",
  "2.A....+.22222223..3222244444444",
  "2........23333333I.3333334444444",
  "2.....I..23333333..3333334.....4",
  "2........................3I....4",
  "2.................A...+..3.....4",
  "2........3...I..............EA.4",
  "2....B...3...........B...3.....4",
  "2222222223...............3..B..4",
  "22222222233333333333333334.....4",
  "22222222333333333333333334444444",
  "22222222333333333333333344444444",
]
export const MW = 32, MH = 21, FOV = .66
export const KIND = {
  imp: { hp: 22, spd: 1.9, melee: 7, cd: 1.15, shot: 6, shotCd: 1.9, shotSpd: 3.8, range: 7, radar: 11, reach: 1.1, rad: .3, scale: .78, name: "IMP" },
  baron: { hp: 60, spd: 1.25, melee: 15, cd: 1.35, shot: 9, shotCd: 2.4, shotSpd: 4.3, range: 8.5, radar: 12, reach: 1.35, rad: .38, scale: 1.02, name: "BARON" },
}
export const WEAPONS = [
  { name: "SHOTGUN", cost: 2, cd: .62, pellets: 8, spread: .1, dmg: 6, range: 15 },
  { name: "PISTOL", cost: 1, cd: .24, pellets: 1, spread: .012, dmg: 12, range: 20 },
]
const ET = [], PT = []
let EX = 0, EY = 0
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
  const c = MAP[y][x]
  if (c === "I" || c === "B") ET.push([c, x, y])
  else if (c === "A" || c === "+") PT.push([c, x, y])
  else if (c === "E") { EX = x + .5; EY = y + .5 }
}
export function rand(g) {
  let t = g.seed = (g.seed + 0x6d2b79f5) | 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export function newGame(state = "title") {
  const g = {
    state, t: 0, playT: 0, px: 3.5, py: 3.5, ang: 0, hp: 100, maxhp: 100, ammo: 30, weapon: 0,
    cool: 0, flash: 0, hurt: 0, hitmark: 0, recoil: 0, bob: 0, moving: false, msg: "", msgT: 0, msgKind: 0,
    enemies: [], pickups: [], shots: [], ex: EX, ey: EY, kills: 0, total: ET.length, open: false, fired: 0, hitPellets: 0, seed: 0x5eed1234,
  }
  for (const [c, x, y] of ET) {
    const kind = c === "I" ? "imp" : "baron", k = KIND[kind]
    g.enemies.push({ kind, x: x + .5, y: y + .5, hp: k.hp, max: k.hp, alive: true, awake: false, cd: 0, rcd: .8 + rand(g) * 1.4, flash: 0, deadT: 0 })
  }
  for (const [c, x, y] of PT) g.pickups.push({ kind: c === "A" ? "ammo" : "med", x: x + .5, y: y + .5, taken: false })
  return g
}
export function restart(g) {
  const n = newGame("play")
  n.seed = (g.seed + 0x9e3779b9) | 0
  return n
}
export function isWall(x, y) {
  if (x < 0 || y < 0 || x >= MW || y >= MH) return true
  const c = MAP[y | 0][x | 0]
  return c >= "1" && c <= "4"
}
export function blocked(x, y, r) {
  return isWall(x - r, y - r) || isWall(x + r, y - r) || isWall(x - r, y + r) || isWall(x + r, y + r)
}
function canStand(g, x, y) {
  if (blocked(x, y, .24)) return false
  for (const e of g.enemies) if (e.alive) {
    const m = KIND[e.kind].rad + .48, dx = e.x - x, dy = e.y - y
    if (dx * dx + dy * dy < m * m) return false
  }
  return true
}
export function cast(px, py, dx, dy) {
  let mx = px | 0, my = py | 0
  const dX = Math.abs(1 / dx), dY = Math.abs(1 / dy), stepX = dx < 0 ? -1 : 1, stepY = dy < 0 ? -1 : 1
  let sideX = dx < 0 ? (px - mx) * dX : (mx + 1 - px) * dX
  let sideY = dy < 0 ? (py - my) * dY : (my + 1 - py) * dY
  let side = 0, dist = 0, type = 0
  for (let i = 0; i < 96; i++) {
    if (sideX < sideY) { dist = sideX; sideX += dX; mx += stepX; side = 0 }
    else { dist = sideY; sideY += dY; my += stepY; side = 1 }
    if (mx < 0 || my < 0 || mx >= MW || my >= MH) { type = 3; break }
    const c = MAP[my][mx]
    if (c >= "1" && c <= "4") { type = +c - 1; break }
  }
  let wallX = side === 0 ? py + dist * dy : px + dist * dx
  wallX -= Math.floor(wallX)
  return { dist, side, type, wallX, mapX: mx, mapY: my }
}
export function hasLOS(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy)
  if (d < .01) return true
  const n = Math.ceil(d / .14), sx = dx / n, sy = dy / n
  for (let i = 1; i < n; i++) if (isWall(ax + sx * i, ay + sy * i)) return false
  return true
}
function say(g, msg, kind = 0, t = 1.4) { g.msg = msg; g.msgKind = kind; g.msgT = t }
function hurt(g, dmg) {
  if (g.state !== "play") return
  g.hp = Math.max(0, g.hp - dmg); g.hurt = .26
  say(g, "HIT -" + dmg, 1, .9)
  if (g.hp <= 0) { g.state = "dead"; g.msg = "" }
}
function damage(g, e, dmg) {
  e.hp -= dmg; e.flash = .12; e.awake = true
  if (e.hp <= 0 && e.alive) {
    e.alive = false; e.deadT = 0; g.kills++
    say(g, KIND[e.kind].name + " DOWN", 2, 1.5)
    if (g.kills >= g.total) { g.open = true; say(g, "EXIT OPEN — REACH THE GREEN PORTAL", 2, 5) }
  }
}
export function shoot(g) {
  const w = WEAPONS[g.weapon]
  if (g.ammo < w.cost) { g.cool = .25; say(g, "OUT OF AMMO — FIND AMMO BOXES", 1, 1.4); return }
  g.ammo -= w.cost; g.cool = w.cd; g.flash = .085; g.recoil = .14; g.fired += w.pellets
  for (const e of g.enemies) if (e.alive && Math.hypot(e.x - g.px, e.y - g.py) < 14) e.awake = true
  let any = false
  for (let p = 0; p < w.pellets; p++) {
    const a = g.ang + (rand(g) * 2 - 1) * w.spread, dx = Math.cos(a), dy = Math.sin(a)
    let best = null, bestT = Math.min(cast(g.px, g.py, dx, dy).dist, w.range) - .05
    for (const e of g.enemies) {
      if (!e.alive) continue
      const vx = e.x - g.px, vy = e.y - g.py, t = vx * dx + vy * dy
      if (t >= .15 && t < bestT && Math.abs(vx * dy - vy * dx) < KIND[e.kind].rad + .04) { best = e; bestT = t }
    }
    if (best) { damage(g, best, w.dmg); any = true; g.hitPellets++ }
  }
  if (any) g.hitmark = .18
}
export function update(g, dt, inp) {
  dt = Math.min(Math.max(dt, 0), .05)
  g.t += dt
  g.cool = Math.max(0, g.cool - dt); g.flash = Math.max(0, g.flash - dt)
  g.hurt = Math.max(0, g.hurt - dt); g.hitmark = Math.max(0, g.hitmark - dt)
  g.recoil = Math.max(0, g.recoil - dt); g.msgT = Math.max(0, g.msgT - dt)
  for (const e of g.enemies) { e.flash = Math.max(0, e.flash - dt); if (!e.alive) e.deadT += dt }
  if (g.state === "title") { g.ang = .38 * Math.sin(g.t * .35); return }
  if (g.state !== "play") return
  g.playT += dt
  g.ang += inp.turn * 2.6 * dt
  let fx = inp.fw, fy = inp.st
  const fl = Math.hypot(fx, fy)
  if (fl > 1) { fx /= fl; fy /= fl }
  const cs = Math.cos(g.ang), sn = Math.sin(g.ang), mx = (cs * fx - sn * fy) * 3.5 * dt, my = (sn * fx + cs * fy) * 3.5 * dt
  const ox = g.px, oy = g.py
  if (canStand(g, g.px + mx, g.py)) g.px += mx
  if (canStand(g, g.px, g.py + my)) g.py += my
  g.moving = Math.abs(g.px - ox) + Math.abs(g.py - oy) > .0001
  if (g.moving) g.bob += dt * 9.5
  if (inp.fire && g.cool <= 0) shoot(g)
  for (const p of g.pickups) {
    if (p.taken || Math.hypot(p.x - g.px, p.y - g.py) > .55) continue
    if (p.kind === "ammo") {
      if (g.ammo >= 99) continue
      g.ammo = Math.min(99, g.ammo + 10); p.taken = true; say(g, "AMMO +10", 2)
    } else {
      if (g.hp >= g.maxhp) continue
      g.hp = Math.min(g.maxhp, g.hp + 25); p.taken = true; say(g, "MEDKIT +25 HEALTH", 2)
    }
  }
  const ed = Math.hypot(g.ex - g.px, g.ey - g.py)
  if (g.open) { if (ed < .75) { g.state = "win"; g.msg = ""; return } }
  else if (ed < 1 && g.msgT <= .4) say(g, "EXIT LOCKED — " + (g.total - g.kills) + " HOSTILES REMAIN", 1, 1.6)
  for (const e of g.enemies) {
    if (!e.alive) continue
    const K = KIND[e.kind], dx = g.px - e.x, dy = g.py - e.y, dist = Math.hypot(dx, dy)
    if (!e.awake) {
      if (dist < K.radar && (dist < 2 || hasLOS(e.x, e.y, g.px, g.py))) e.awake = true
      else continue
    }
    e.cd = Math.max(0, e.cd - dt); e.rcd = Math.max(0, e.rcd - dt)
    if (dist < K.reach) {
      if (e.cd <= 0) { hurt(g, K.melee); e.cd = K.cd; if (g.state !== "play") return }
      continue
    }
    const step = Math.min(K.spd * dt, dist - K.reach * .92)
    if (step > 0) {
      const mx1 = dx / dist * step, my1 = dy / dist * step
      if (!blocked(e.x + mx1, e.y, K.rad)) e.x += mx1
      if (!blocked(e.x, e.y + my1, K.rad)) e.y += my1
    }
    if (e.rcd <= 0 && dist < K.range && hasLOS(e.x, e.y, g.px, g.py)) {
      const a = Math.atan2(dy, dx) + (rand(g) * 2 - 1) * .04
      g.shots.push({ x: e.x, y: e.y, vx: Math.cos(a) * K.shotSpd, vy: Math.sin(a) * K.shotSpd, life: 4, dmg: K.shot })
      e.rcd = K.shotCd * (.8 + rand(g) * .5)
    }
  }
  for (const s of g.shots) {
    if (s.life <= 0) continue
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt
    if (isWall(s.x, s.y)) { s.life = 0; continue }
    if (Math.hypot(s.x - g.px, s.y - g.py) < .38) {
      s.life = 0; hurt(g, s.dmg)
      if (g.state !== "play") return
    }
  }
  if (g.shots.length > 16) g.shots = g.shots.filter(s => s.life > 0)
}
