import assert from "node:assert/strict"
import { MAP, MW, MH, KIND, WEAPONS, newGame, restart, update, shoot, cast, isWall, hasLOS } from "./game.ts"

const idle = { fw: 0, st: 0, turn: 0, fire: false }
const step = (g, n = 1, dt = 1 / 60, inp = idle) => { for (let i = 0; i < n; i++) update(g, dt, inp) }

// Map integrity and reachability
assert.equal(MAP.length, MH)
assert.ok(MAP.every(r => r.length === MW))
const floors = new Set()
const seen = new Set()
const q = [[3, 3]]
seen.add(3 * MW + 3)
while (q.length) {
  const [x, y] = q.pop()
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy
    if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || isWall(nx, ny)) continue
    if (!seen.has(ny * MW + nx)) { seen.add(ny * MW + nx); q.push([nx, ny]) }
  }
}
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (!isWall(x, y)) floors.add(y * MW + x)
assert.equal(floors.size, 345)
assert.equal(seen.size, floors.size, "every floor tile is reachable from spawn")
let entityTiles = 0
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
  if ("IBA+E".includes(MAP[y][x])) { entityTiles++; assert.ok(seen.has(y * MW + x), `entity tile ${x},${y} reachable`) }
  assert.ok("1234.IBA+E".includes(MAP[y][x]), `valid map char at ${x},${y}`)
}
assert.equal(entityTiles, 19)

// New game / title / restart
let g = newGame()
assert.equal(g.state, "title")
assert.equal(g.ammo, 30)
assert.equal(g.hp, 100)
assert.equal(g.enemies.length, 11)
assert.equal(g.pickups.length, 7)
assert.equal(g.total, 11)
assert.equal(g.ex, 28.5)
assert.equal(g.ey, 15.5)
step(g, 30, 1 / 60, { fw: 1, st: 0, turn: 0, fire: true })
assert.equal(g.state, "title")
assert.equal(g.px, 3.5)
assert.equal(g.ammo, 30)
g = restart(g)
assert.equal(g.state, "play")
assert.equal(g.playT, 0)
assert.equal(g.px, 3.5)

// Raycast
const east = cast(3.5, 3.5, 1, 0)
assert.equal(east.side, 0)
assert.equal(east.type, 1)
assert.equal(east.dist, 18.5)
assert.equal(east.mapX, 22)
assert.equal(cast(3.5, 3.5, -1, 0).type, 0)
assert.ok(cast(3.5, 3.5, 0, 1).dist > 0)
assert.ok(hasLOS(1.5, 3.5, 15.5, 3.5))
assert.equal(hasLOS(1.5, 3.5, 24.5, 3.5), false, "wall blocks line of sight")

// Wall sliding movement
g = newGame("play")
g.ang = -Math.PI / 2
step(g, 30, 1 / 60, { fw: 1, st: 0, turn: 0, fire: false })
assert.equal(g.moving, true)
step(g, 210, 1 / 60, { fw: 1, st: 0, turn: 0, fire: false })
assert.equal(g.px, 3.5)
assert.ok(g.py > 1.2 && g.py < 1.3, `stopped at north wall, y=${g.py}`)
assert.equal(g.moving, false, "blocked by wall")
g = newGame("play")
step(g, 60, 1 / 60, { fw: 1, st: 0, turn: 0, fire: false })
assert.ok(Math.abs(g.px - 7.0) < 1e-6)
step(g, 60, 1 / 60, { fw: 0, st: 0, turn: 1, fire: false })
assert.ok(Math.abs(g.ang - 2.6) < 1e-6, "turning works")
g = newGame("play")
step(g, 30, 1 / 60, { fw: 0, st: 1, turn: 0, fire: false })
assert.ok(Math.abs(g.py - 5.25) < 1e-6, "strafing moves south when facing east")
step(g, 240, 1 / 60, { fw: 0, st: 1, turn: 0, fire: false })
assert.ok(g.py > 5.7 && g.py < 5.76, `strafe stops before south wall, y=${g.py}`)

// Pickups
g = newGame("play")
g.px = 7.5; g.py = 10.5; g.hp = 50
step(g)
assert.equal(g.hp, 75)
assert.ok(g.pickups.find(p => p.x === 7.5 && p.y === 10.5).taken)
step(g)
assert.equal(g.hp, 75)
g = newGame("play")
g.px = 7.5; g.py = 10.5
step(g)
assert.equal(g.hp, 100)
assert.equal(g.pickups.find(p => p.x === 7.5 && p.y === 10.5).taken, false, "medkit left at full health")
g.px = 2.5; g.py = 10.5; g.ammo = 10
step(g)
assert.equal(g.ammo, 20)
assert.ok(g.pickups.find(p => p.x === 2.5 && p.y === 10.5).taken)

// Shooting: shotgun kills an imp, spends ammo, sets feedback
g = newGame("play")
g.px = 14.5; g.py = 3.5; g.ang = 0; g.cool = 0
const imp = g.enemies.find(e => e.x === 16.5 && e.y === 3.5)
assert.equal(imp.kind, "imp")
assert.equal(imp.alive, true)
shoot(g)
assert.equal(g.ammo, 28)
assert.equal(g.cool, WEAPONS[0].cd)
assert.equal(g.flash, 0.085)
assert.equal(g.fired, 8)
assert.equal(imp.alive, false)
assert.equal(g.kills, 1)
assert.equal(g.msg, "IMP DOWN")
assert.ok(g.hitmark > 0)
assert.ok(g.hitPellets > 0)

// Action timers decay with delta time (cooldown must recover so holding fire repeats)
g = newGame("play")
for (const k of ["cool", "flash", "hurt", "hitmark", "recoil", "msgT"]) g[k] = 0.5
step(g, 1, 0.04)
for (const k of ["cool", "flash", "hurt", "hitmark", "recoil", "msgT"]) assert.ok(Math.abs(g[k] - 0.46) < 1e-9, `${k} decays: ${g[k]}`)
for (const k of ["cool", "flash", "hurt", "hitmark", "recoil", "msgT"]) g[k] = 0.05
step(g, 1, 0.05)
for (const k of ["cool", "flash", "hurt", "hitmark", "recoil", "msgT"]) assert.equal(g[k], 0, `${k} floors at zero`)

// Pistol damage/cost and cooldown
g = newGame("play")
g.weapon = 1; g.px = 14.5; g.py = 3.5; g.ang = 0; g.cool = 0
const imp2 = g.enemies.find(e => e.x === 16.5 && e.y === 3.5)
shoot(g)
assert.equal(g.ammo, 29)
assert.equal(imp2.hp, 10)
assert.equal(imp2.alive, true)
assert.equal(imp2.awake, true)
assert.equal(g.cool, WEAPONS[1].cd)
g.cool = 0; shoot(g)
assert.equal(imp2.alive, false)
assert.equal(g.ammo, 28)

// Shooting respects walls and range
g = newGame("play")
g.px = 21.0; g.py = 3.5; g.ang = 0; g.ammo = 30
const impBehindWall = g.enemies.find(e => e.x === 27.5 && e.y === 3.5)
assert.ok(impBehindWall)
shoot(g)
assert.equal(impBehindWall.hp, impBehindWall.maxhp)
g.px = 3.5; g.py = 3.5; g.ang = 0; g.cool = 0; g.ammo = 30
// enemy at 16.5 is inside range; move it far away to check max range
for (const e of g.enemies) { e.x = 2.5; e.y = 19.5 }
const far = g.enemies[0]
far.x = 26.5; far.y = 3.5
g.px = 3.5; g.py = 3.5
shoot(g)
assert.equal(far.hp, far.maxhp, "target beyond 15 units is not hit")

// Out of ammo
g = newGame("play"); g.ammo = 0; g.weapon = 0; g.cool = 0
shoot(g)
assert.equal(g.ammo, 0)
assert.ok(g.msg.startsWith("OUT OF AMMO"))
assert.equal(g.cool, 0.25)

// Enemy wakes, approaches, melees, and can die to projectiles
g = newGame("play")
for (const e of g.enemies) { e.alive = false }
g.enemies[0].alive = true; g.enemies[0].x = 8.5; g.enemies[0].y = 3.5
g.px = 4.5; g.py = 3.5
const e0 = g.enemies[0]
const d0 = Math.hypot(e0.x - g.px, e0.y - g.py)
step(g, 30)
assert.equal(e0.awake, true)
assert.ok(Math.hypot(e0.x - g.px, e0.y - g.py) < d0, "awake enemy chases")
const hpBefore = g.hp
step(g, 180)
assert.ok(g.hp < hpBefore, "enemy melee damages player")
assert.ok(g.hp >= 0)

// Enemy fires projectiles at range
g = newGame("play")
for (const e of g.enemies) { e.alive = false }
const shooter = g.enemies[0]
shooter.alive = true; shooter.x = 8.5; shooter.y = 3.5; shooter.awake = true; shooter.rcd = 0; shooter.cd = 0
g.px = 14.0; g.py = 3.5
step(g)
assert.equal(g.shots.length, 1)
assert.ok(Math.hypot(g.shots[0].vx, g.shots[0].vy) > 1)
const beforeShotsHp = g.hp
step(g, 120)
assert.ok(g.hp < beforeShotsHp, "projectile/melee threatens player at range")

// Player projectile hit directly
g = newGame("play")
for (const e of g.enemies) e.alive = false
g.px = 3.5; g.py = 3.5; g.hp = 100
g.shots.push({ x: 3.85, y: 3.5, vx: 0.001, vy: 0, life: 1, dmg: 9 })
step(g)
assert.equal(g.hp, 91)
assert.equal(g.shots[0].life, 0)
g = newGame("play")
for (const e of g.enemies) e.alive = false
g.shots.push({ x: 1.0, y: 3.5, vx: -3, vy: 0, life: 1, dmg: 9 })
g.px = 5.5; g.py = 2.0
step(g, 30)
assert.equal(g.hp, 100, "projectile expired on wall")

// Death and restart
g = newGame("play")
for (const e of g.enemies) { e.alive = false }
const biter = g.enemies[0]
biter.alive = true; biter.x = 4.3; biter.y = 3.5; biter.awake = true; biter.cd = 0
g.px = 3.5; g.py = 3.5; g.hp = 3
step(g)
assert.equal(g.state, "dead")
assert.equal(g.hp, 0)
const deadT = g.playT
step(g, 30, 1 / 60, { fw: 1, st: 0, turn: 0, fire: true })
assert.equal(g.playT, deadT, "update frozen after death")
const ng = restart(g)
assert.equal(ng.state, "play")
assert.equal(ng.hp, 100)
assert.equal(ng.kills, 0)
assert.equal(ng.enemies.length, 11)

// Exit stays locked until every hostile is dead
g = newGame("play")
g.px = g.ex; g.py = g.ey
step(g)
assert.equal(g.state, "play")
assert.ok(g.msg.startsWith("EXIT LOCKED"))
for (const e of g.enemies) { e.alive = false }
g = newGame("play")
g.ammo = 99; g.weapon = 0
for (const e of g.enemies) {
  g.px = e.x - 0.75; g.py = e.y; g.ang = 0; g.cool = 0
  for (let i = 0; i < 40 && e.alive; i++) { g.ammo = 99; g.cool = 0; g.px = e.x - 0.75; g.py = e.y; shoot(g) }
  assert.equal(e.alive, false, `${e.kind} can be killed`)
}
assert.equal(g.kills, 11)
assert.equal(g.open, true)
assert.equal(g.msg, "EXIT OPEN — REACH THE GREEN PORTAL")
assert.equal(g.state, "play")
g.px = g.ex; g.py = g.ey
step(g)
assert.equal(g.state, "win")
assert.equal(g.msg, "")
const frozenT = g.playT
step(g, 30)
assert.equal(g.playT, frozenT, "update frozen after victory")
assert.equal(restart(g).state, "play")

console.log("all gameplay tests passed")
