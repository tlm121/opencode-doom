import { Plugin, usePlugin } from "@opencode/plugin/tui"
import { Show, onCleanup } from "solid-js"
import { RGBA } from "@opentui/core"
import { newGame, restart, update, cast, FOV, MAP, MW, MH, KIND, WEAPONS } from "./game.ts"

const PAL = [RGBA.fromInts(0, 0, 0)]
const col = (r, g, b) => (PAL.push(RGBA.fromInts(r | 0, g | 0, b | 0)), PAL.length - 1)
const SC = {
  r: [110, 22, 20], R: [222, 54, 36], o: [245, 140, 40], y: [255, 225, 90], Y: [255, 246, 170],
  g: [30, 92, 42], G: [82, 205, 96], b: [96, 60, 32], B: [170, 115, 64], k: [16, 14, 18],
  w: [235, 225, 205], W: [255, 250, 235], d: [34, 38, 50], s: [96, 102, 122], S: [192, 198, 216],
  p: [150, 40, 95], c: [45, 185, 195], C: [120, 240, 235], h: [25, 150, 80], H: [70, 255, 140],
  l: [175, 80, 25], L: [255, 165, 50],
}
const sprIdx = new Int32Array(1024).fill(-1)
for (const [ch, rgb] of Object.entries(SC)) for (let l = 0; l < 8; l++) {
  const f = .3 + .7 * l / 7
  sprIdx[(ch.charCodeAt(0) << 3) + l] = col(rgb[0] * f, rgb[1] * f, rgb[2] * f)
}
const WHITE_IDX = col(255, 252, 240), C_CROSS = col(245, 225, 160), C_HIT = col(255, 255, 255), C_YEL = col(255, 225, 95), C_ORG = col(255, 145, 40)

const LIGHTS = 32, PATS = 3, PATF = [.68, .84, 1]
const WALL_RGB = [[168, 78, 38], [58, 96, 142], [112, 112, 78], [156, 42, 30]]
const wallPal = new Int32Array(8 * LIGHTS * PATS)
for (let t = 0; t < 4; t++) for (let side = 0; side < 2; side++) for (let l = 0; l < LIGHTS; l++) for (let p = 0; p < PATS; p++) {
  const f = (.1 + .9 * l / 31) * (side ? .66 : 1) * PATF[p], b = WALL_RGB[t]
  wallPal[((t * 2 + side) * LIGHTS + l) * PATS + p] = col(b[0] * f, b[1] * f, b[2] * f)
}
const floorPal = new Int32Array(2 * LIGHTS), ceilPal = new Int32Array(2 * LIGHTS)
for (let p = 0; p < 2; p++) for (let l = 0; l < LIGHTS; l++) {
  const f = .1 + .9 * l / 31
  floorPal[p * LIGHTS + l] = col((p ? 82 : 58) * f, (p ? 68 : 50) * f, (p ? 56 : 45) * f)
  ceilPal[p * LIGHTS + l] = col((p ? 38 : 26) * f, (p ? 44 : 32) * f, (p ? 66 : 50) * f)
}
const MM_WALL = WALL_RGB.map(c => col(c[0] * .78, c[1] * .78, c[2] * .78))
const MM_FLOOR = col(38, 36, 44), MM_VOID = col(8, 8, 10), MM_PLAYER = col(255, 244, 190), MM_ENEMY = col(255, 72, 50),
  MM_AMMO = col(255, 205, 70), MM_MED = col(110, 230, 130), MM_OPEN = col(80, 255, 140), MM_LOCK = col(255, 150, 45)

const P = (r, g, b) => RGBA.fromInts(r, g, b)
const UI = {
  red: P(255, 64, 32), dred: P(118, 30, 22), gold: P(255, 202, 74), orange: P(255, 138, 46),
  green: P(98, 236, 128), dim: P(132, 120, 108), white: P(236, 228, 212), bg: P(15, 12, 12), mute: P(52, 46, 44),
  cyan: P(104, 214, 222), purple: P(178, 136, 230), sbg: P(12, 10, 16),
}
const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]
const norm = s => String(s ?? "").replace(/\s+/g, " ").trim()
const fit = (s, n) => n <= 0 ? "" : s.length > n ? (n > 2 ? s.slice(0, n - 2) + ".." : s.slice(0, n)) : s
// Snapshot of the active session: model, status, and what the model is doing right now.
function readSide(ctx, sid) {
  const s = { has: !!sid, st: "NO SESSION", m: "", fg: UI.white, sc: UI.dim, l: "NO SESSION", tx: "Start a chat to see what the model is doing." }
  if (!sid) return s
  try {
    const d = ctx.data, info = d.session.get(sid), msgs = d.session.message.list(sid) || [], run = d.session.status(sid) === "running"
    let last = null, part = null
    for (let i = msgs.length - 1; i >= 0 && !last; i--) if (msgs[i].type === "assistant") last = msgs[i]
    s.m = info?.model?.id || "Model not reported"
    const cont = last?.content || []
    if (run) {
      s.st = "RUNNING"; s.sc = UI.green; s.tx = ""
      for (const p of cont) if (p.type === "tool" && (p.state?.status === "streaming" || p.state?.status === "running")) part = p
      if (!part) for (let i = cont.length - 1; i >= 0 && !part; i--) if (cont[i].type === "tool" || norm(cont[i].text)) part = cont[i]
      const ty = part?.type
      s.l = ty === "tool" ? "TOOL · " + (part.name || "tool") : ty === "reasoning" ? "THINKING" : ty === "text" ? "WRITING" : "WAITING"
      s.fg = ty === "tool" ? UI.cyan : ty === "reasoning" ? UI.purple : ty === "text" ? UI.green : UI.gold
      if (ty === "tool") { const inp = part.state?.input; s.tx = norm(typeof inp === "string" ? inp : inp?.command || inp?.filePath || inp?.path || JSON.stringify(inp || "")) }
      else if (part) s.tx = norm(part.text)
      if (!s.tx || s.tx === "{}") s.tx = ty === "tool" ? "Waiting for tool input..." : part ? "Working..." : "Waiting for the first token..."
    } else if (last?.error) {
      s.st = "ERROR"; s.sc = UI.red; s.fg = UI.red; s.l = "ERROR"; s.tx = norm(last.error.message || last.error.type || "Model error")
    } else {
      s.st = "IDLE"; s.sc = UI.cyan; s.fg = UI.green; s.l = "IDLE"
      let txt = ""
      for (let i = cont.length - 1; i >= 0 && !txt; i--) if (cont[i].type === "text") txt = norm(cont[i].text)
      s.tx = txt || (msgs.length ? "Waiting for your next prompt." : "Send a prompt in OpenCode.")
    }
  } catch { s.tx = "Session data unavailable." }
  return s
}

const A = lines => {
  const w = Math.max(...lines.map(l => l.length))
  return lines.map(l => l.padEnd(w, "."))
}
const LOGO = [
  "█▀▀▄ ▄▀▀▄ ▄▀▀▄ █▄ ▄█",
  "█  █ █  █ █  █ █ ▀ █",
  "█  █ █  █ █  █ █   █",
  "█  █ █  █ █  █ █   █",
  "█▄▄▀ ▀▄▄▀ ▀▄▄▀ █   █",
]
const LOGO_COLS = [UI.gold, UI.gold, UI.orange, UI.red, UI.red]
const IMP = A([
  "..R...R..", ".RR...RR.", "..RRRRR..", ".RRyRyRR.", "..RwwwR..", ".RRRRRRR.", "RR.RrR.RR", "R..RRR..R",
  "...R.R...", "..RR.RR..",
])
const BARON = A([
  ".GG.......GG.", "..GG.....GG..", "...GGGGGGG...", "..GGRRGRRGG..", "..GGGGGGGGG..", ".GGGwwwwwGGG.",
  ".GGGGGGGGGGG.", "GGGGgGGGgGGGG", "GGG..GGG..GGG", ".G...GGG...G.", ".....gGg.....", "....GGGGG....",
  "...GGG.GGG...", "..GGG...GGG..",
])
const IMP_DEAD = A(["..RRRR..", ".RRwRRR.", "..RRRR..", ".Rr..rR."])
const BARON_DEAD = A([".GGGGGGG.", "GGGwGGGGG", ".GGGGGGG.", ".Gg...gG."])
const AMMO = A([".gGGGGg.", "gGyGGyGg", "gGyGGyGg", "gGGGGGGg", "gGyGGyGg", ".bbbbbb."])
const MEDKIT = A([".wwwwww.", "wwwrrwww", "wwrrrrww", "wwrrrrww", "wwwrrwww", ".wwwwww."])
const EXIT_OPEN = A([
  "...HHHH...", "..HhhhhH..", ".HhwwwwhH.", ".HhwHhwhH.", ".HhwHhwhH.", ".HhwHhwhH.", ".HhwHhwhH.",
  ".HhwwwwhH.", "..HhhhhH..", "...HHHH...",
])
const EXIT_LOCK = EXIT_OPEN.map(l => l.replace(/H/g, "L").replace(/h/g, "l"))
const FIREBALL = A(["..y..", ".yoy.", "yWoWy", ".yoy.", "..y.."])
const SHOTGUN = A([
  ".dddd.dddd.", ".dSsd.dSsd.", ".dSsd.dSsd.", ".dSsd.dSsd.", ".dSsd.dSsd.", ".dddd.dddd.",
  "ddddddddddd", "bBBBBBBBBBb", "bBBBBBBBBBb", "bbbbbbbbbbb",
])
const PISTOL = A([
  "....sss..", "...sSSSs.", "...sSSSs.", "..ssSSSs.", ".ssSSdSs.", "bbbbbbbbb", "bBBBBBBBB", ".bbbbbbb.",
])

const rs = { W: 0, H: 0, px: null, zbuf: null, cLvl: null, fLvl: null, vis: [] }

function wallPat(t, u, v) {
  if (t === 3) return (u * 2.2 + v * 1.6) % 1 < .12 || (u + v * .7) * 2 % 1 < .08 ? 0 : 2
  if (t === 0) {
    const row = Math.floor(v * 6), fv = (v * 6) % 1
    return (u * 3 + (row & 1) * .5) % 1 < .1 || fv < .14 ? 0 : fv > .86 ? 1 : 2
  }
  const fv = (v * 3) % 1
  return (u * 2) % 1 < .08 || fv < .09 ? 0 : fv < .2 ? 1 : 2
}

function renderWorld(g, W, H) {
  if (rs.W !== W || rs.H !== H) {
    rs.W = W; rs.H = H
    rs.px = new Int32Array(W * H); rs.zbuf = new Float32Array(W); rs.cLvl = new Uint8Array(H); rs.fLvl = new Uint8Array(H)
  }
  const px = rs.px, zbuf = rs.zbuf, horizon = H / 2, st = g.state
  const dim = st === "title" ? .42 : st === "dead" || st === "win" ? .5 : 1
  const extra = st === "play" && g.flash > 0 ? 8 : 0
  for (let y = 0; y < H; y++) {
    const raw = Math.max(0, 1 - (horizon / Math.max(.5, Math.abs(y + .5 - horizon))) / 16)
    const lvl = Math.round(Math.pow(raw, 1.35) * 31 * dim)
    if (y < horizon) rs.cLvl[y] = lvl; else rs.fLvl[y] = lvl
  }
  const dirX = Math.cos(g.ang), dirY = Math.sin(g.ang), plX = -dirY * FOV, plY = dirX * FOV
  for (let x = 0; x < W; x++) {
    const cam = 2 * (x + .5) / W - 1, rx = dirX + plX * cam, ry = dirY + plY * cam
    const hit = cast(g.px, g.py, rx, ry)
    zbuf[x] = hit.dist
    const lineH = H / Math.max(.05, hit.dist), top = horizon - lineH * .5, bot = top + lineH
    let wl = Math.round(Math.max(0, 1 - hit.dist / 18) * 31 * dim) + extra
    if (wl > 31) wl = 31
    const wBase = ((hit.type * 2 + hit.side) * LIGHTS + wl) * PATS
    for (let y = 0; y < H; y++) {
      const py = y + .5
      let ci
      if (py < top || py > bot) {
        const ceil = py < horizon, rd = horizon / Math.max(.5, Math.abs(py - horizon))
        const wx = g.px + rd * rx, wy = g.py + rd * ry
        let lvl = (ceil ? rs.cLvl[y] : rs.fLvl[y]) + extra
        if (lvl > 31) lvl = 31
        let pat = 0
        if (lvl > 5) pat = ceil ? ((Math.floor(wx * .5) + Math.floor(wy * .5)) & 1) : ((Math.floor(wx) + Math.floor(wy)) & 1)
        ci = (ceil ? ceilPal : floorPal)[pat * LIGHTS + lvl]
      } else ci = wallPal[wBase + wallPat(hit.type, hit.wallX, (py - top) / lineH)]
      px[y * W + x] = ci
    }
  }
  const vis = rs.vis
  vis.length = 0
  for (const e of g.enemies) {
    if (e.alive) vis.push({ x: e.x, y: e.y, art: e.kind === "imp" ? IMP : BARON, scale: KIND[e.kind].scale, zOff: 0, flash: e.flash > 0 })
    else vis.push({ x: e.x, y: e.y, art: e.kind === "imp" ? IMP_DEAD : BARON_DEAD, scale: e.kind === "imp" ? .3 : .34, zOff: 0, flash: false })
  }
  for (const p of g.pickups) if (!p.taken) vis.push({ x: p.x, y: p.y, art: p.kind === "ammo" ? AMMO : MEDKIT, scale: .3, zOff: .03 + Math.sin(g.t * 3 + p.x) * .025, flash: false })
  vis.push({ x: g.ex, y: g.ey, art: g.open ? EXIT_OPEN : EXIT_LOCK, scale: 1.22, zOff: 0, flash: false })
  for (const s of g.shots) if (s.life > 0) vis.push({ x: s.x, y: s.y, art: FIREBALL, scale: .26, zOff: .32, flash: false })
  for (const v of vis) v.d2 = (v.x - g.px) ** 2 + (v.y - g.py) ** 2
  vis.sort((a, b) => b.d2 - a.d2)
  const invDet = 1 / (plX * dirY - dirX * plY)
  for (const s of vis) {
    const sx = s.x - g.px, sy = s.y - g.py, tx = invDet * (dirY * sx - dirX * sy), ty = invDet * (-plY * sx + plX * sy)
    if (ty <= .16) continue
    const texH = s.art.length, texW = s.art[0].length, lineH = H / ty, hPix = lineH * s.scale, wPix = hPix * texW / texH
    const left = W / 2 * (1 + tx / ty) - wPix / 2
    if (left >= W || left + wPix <= 0) continue
    const top = horizon + lineH * (.5 - s.zOff) - hPix
    const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(W - 1, Math.ceil(left + wPix) - 1)
    const y0 = Math.max(0, Math.floor(top)), y1 = Math.min(H - 1, Math.ceil(top + hPix) - 1)
    if (x1 < x0 || y1 < y0) continue
    const lvl = Math.max(0, Math.min(7, Math.round(7 - ty * .5 - (1 - dim) * 3)))
    for (let x = x0; x <= x1; x++) {
      if (ty >= zbuf[x]) continue
      const txp = Math.floor((x + .5 - left) / wPix * texW)
      if (txp < 0 || txp >= texW) continue
      for (let y = y0; y <= y1; y++) {
        const typ = Math.floor((y + .5 - top) / hPix * texH)
        if (typ < 0 || typ >= texH) continue
        const ch = s.art[typ].charCodeAt(txp)
        if (ch === 46) continue
        const pi = s.flash ? WHITE_IDX : sprIdx[(ch << 3) + lvl]
        if (pi >= 0) px[y * W + x] = pi
      }
    }
  }
  if (st === "play") {
    const art = g.weapon === 0 ? SHOTGUN : PISTOL, ww = art[0].length, wh = art.length
    const wx0 = (W >> 1) - (ww >> 1) + (g.moving ? Math.round(Math.sin(g.bob * .5) * 2) : 0)
    const wy0 = H - 8 - wh + (g.moving ? Math.round(Math.abs(Math.sin(g.bob)) * 2) : 0) + Math.round(g.recoil * 22)
    for (let ry = 0; ry < wh; ry++) for (let rx = 0; rx < ww; rx++) {
      const ch = art[ry].charCodeAt(rx), x = wx0 + rx, y = wy0 + ry
      if (ch === 46 || x < 0 || x >= W || y < 0 || y >= H) continue
      const pi = sprIdx[(ch << 3) + 7]
      if (pi >= 0) px[y * W + x] = pi
    }
    if (g.flash > 0) {
      const mx = wx0 + (ww >> 1), my = wy0 - 2
      for (let dy = -5; dy <= 5; dy++) for (let dx = -7; dx <= 7; dx++) {
        const d = Math.abs(dx) / 1.3 + Math.abs(dy), x = mx + dx, y = my + dy
        if (d > 5 || x < 0 || x >= W || y < 0 || y >= H) continue
        px[y * W + x] = d < 1.7 ? WHITE_IDX : d < 3.2 ? C_YEL : C_ORG
      }
    }
    const cx = W >> 1, cy = horizon, cc = g.hitmark > 0 ? C_HIT : g.flash > 0 ? C_YEL : C_CROSS, len = g.hitmark > 0 ? 4 : 3
    const plot = (x, y) => { if (x >= 0 && x < W && y >= 0 && y < H) px[y * W + x] = cc }
    for (let i = 1; i <= len; i++) { plot(cx - i, cy); plot(cx + i, cy); plot(cx, cy - i); plot(cx, cy + i) }
    if (g.hitmark > 0) for (let i = 1; i <= 2; i++) { plot(cx - i, cy - i); plot(cx + i, cy - i); plot(cx - i, cy + i); plot(cx + i, cy + i) }
  }
}
const MMH = Math.ceil(MH / 2)

function renderSide(buf, x0, Y0, rows, iw, s, spin) {
  const bg = UI.sbg, ln = UI.dred, hd = UI.red, c = (x, y, ch, fg) => buf.setCell(x0 + x, Y0 + y, ch, fg, bg)
  buf.fillRect(x0, Y0, iw + 2, rows, bg)
  const row = (y, str, fg, x = 1) => {
    if (y < 1 || y > rows - 2) return
    for (let i = 0; i < str.length && x + i <= iw; i++) c(x + i, y, str[i], fg)
  }
  for (let r = 0; r < rows; r++) { c(0, r, "│", ln); c(iw + 1, r, "│", ln) }
  for (let i = 1; i <= iw; i++) { c(i, 0, "─", ln); c(i, rows - 1, "─", ln) }
  c(0, 0, "╭", hd); c(iw + 1, 0, "╮", hd); c(0, rows - 1, "╰", hd); c(iw + 1, rows - 1, "╯", hd)

  const st = s.st, ic = st === "RUNNING" ? SPIN[spin % SPIN.length] : st === "ERROR" ? "▲" : "●"
  row(1, "MODEL // ACTIVITY", UI.gold)
  row(2, ic + " " + st, s.sc)
  row(3, s.m, s.has ? UI.white : UI.dim)
  row(4, "─".repeat(iw), ln)
  row(5, s.l, s.fg)
  let tx = s.tx || ""
  const lines = Math.max(1, rows - 8), mx = lines * iw
  if (st === "RUNNING" && s.fg !== UI.cyan && tx.length > mx) tx = ".." + tx.slice(2 - mx)
  for (let i = 0; i < lines; i++) row(6 + i, tx.slice(i * iw, (i + 1) * iw), i ? UI.dim : UI.white)
}

function renderAll(buf, X0, Y0, cols, rows, g, side) {
  const st = g.state
  let sw = cols >= 124 ? 36 : cols >= 100 ? 32 : cols >= 76 ? 28 : cols >= 68 ? 24 : 0
  if (rows < 18 || (st === "title" && cols < 100)) sw = 0
  const gw = cols - sw, W = gw, H = rows * 2
  renderWorld(g, W, H)
  const px = rs.px
  for (let r = 0; r < rows; r++) {
    const pT = 2 * r * W, pB = pT + W
    for (let x = 0; x < W; x++) {
      let ti = px[pT + x], bi = px[pB + x]
      if (ti <= 0) ti = 1
      if (bi <= 0) bi = 1
      buf.setCell(X0 + x, Y0 + r, "▀", PAL[ti], PAL[bi])
    }
  }
  const put = (x, y, s, fg, bg = UI.bg) => {
    if (y < 0 || y >= rows) return
    for (let i = 0; i < s.length; i++) {
      const cx = x + i
      if (cx >= 0 && cx < gw) buf.setCell(X0 + cx, Y0 + y, s[i], fg, bg)
    }
  }
  const center = (y, s, fg) => put(Math.floor((gw - s.length) / 2), y, s, fg)
  const panel = (x0, y0, pw, ph, bc) => {
    buf.fillRect(X0 + x0, Y0 + y0, pw, ph, UI.bg)
    put(x0, y0, "╔" + "═".repeat(pw - 2) + "╗", bc)
    put(x0, y0 + ph - 1, "╚" + "═".repeat(pw - 2) + "╝", bc)
    for (let r = 1; r < ph - 1; r++) { put(x0, y0 + r, "║", bc); put(x0 + pw - 1, y0 + r, "║", bc) }
  }

  if (st !== "title" && gw >= 72 && rows >= 18) {
    const ov = new Map()
    for (const e of g.enemies) if (e.alive) ov.set((e.y | 0) * MW + (e.x | 0), MM_ENEMY)
    for (const p of g.pickups) if (!p.taken) ov.set((p.y | 0) * MW + (p.x | 0), p.kind === "ammo" ? MM_AMMO : MM_MED)
    ov.set((g.ey | 0) * MW + (g.ex | 0), g.open ? MM_OPEN : MM_LOCK)
    ov.set((g.py | 0) * MW + (g.px | 0), MM_PLAYER)
    const mx0 = gw - MW - 1, my0 = 1
    const tile = (x, y) => {
      if (y < 0 || y >= MH) return MM_VOID
      const c = MAP[y][x], o = ov.get(y * MW + x)
      return c >= "1" && c <= "4" ? MM_WALL[+c - 1] : o === undefined ? MM_FLOOR : o
    }
    for (let my = 0; my < MMH; my++) for (let mx = 0; mx < MW; mx++) {
      buf.setCell(X0 + mx0 + mx, Y0 + my0 + my, "▀", PAL[tile(mx, my * 2)], PAL[tile(mx, my * 2 + 1)])
    }
  }

  if (st !== "title" && rows >= 8) {
    const hy = rows - 3
    buf.fillRect(X0, Y0 + hy, gw, 3, UI.bg)
    put(0, hy, "─".repeat(gw), g.hurt > 0 ? UI.red : UI.dred)
    const hc = g.hp > 60 ? UI.green : g.hp > 30 ? UI.gold : UI.red, wpn = WEAPONS[g.weapon]
    const ac = g.ammo < wpn.cost ? UI.red : UI.gold, bw = Math.max(4, Math.min(16, Math.floor((gw - 46) / 2)))
    put(1, hy + 1, "HP", UI.dim)
    put(4, hy + 1, String(Math.ceil(g.hp)).padStart(3, " "), hc)
    const hf = Math.round(Math.max(0, g.hp) / g.maxhp * bw)
    for (let i = 0; i < bw; i++) put(8 + i, hy + 1, "█", i < hf ? hc : UI.mute)
    const ax = 10 + bw, wx = ax + 9 + wpn.name.length
    put(ax, hy + 1, "AMMO", UI.dim)
    put(ax + 5, hy + 1, String(g.ammo).padStart(2, " "), ac)
    put(ax + 8, hy + 1, wpn.name, UI.white)
    const ex = g.open ? "EXIT OPEN" : "EXIT LOCKED"
    if (gw - wx >= 14) put(gw - ex.length - 1, hy + 1, ex, g.open ? UI.green : UI.red)
    if (gw - wx >= 26) put(wx + 2, hy + 1, "KILLS " + g.kills + "/" + g.total, g.kills >= g.total ? UI.green : UI.white)
    if (g.msgT > 0 && g.msg) put(2, hy + 2, fit(g.msg, gw - 4), g.msgKind === 1 ? UI.red : g.msgKind === 2 ? UI.green : UI.gold)
    else put(2, hy + 2, g.open ? "RUN TO THE GREEN EXIT PORTAL" : "KILL ALL HOSTILES · REACH THE EXIT", g.open ? UI.green : UI.dim)
  }

  if (st === "play" && g.hurt > 0) {
    for (let x = 0; x < gw; x++) {
      buf.setCell(X0 + x, Y0, "▀", UI.red, UI.red)
      if (rows >= 6) buf.setCell(X0 + x, Y0 + rows - 4, "▄", UI.red, UI.red)
    }
  }

  if (st === "title") {
    const pw = Math.min(78, gw - 2), ph = 15, x0 = Math.floor((gw - pw) / 2), y0 = Math.max(0, Math.floor((rows - ph) / 2))
    panel(x0, y0, pw, ph, UI.red)
    for (let i = 0; i < LOGO.length; i++) center(y0 + 1 + i, LOGO[i], LOGO_COLS[i])
    center(y0 + 7, "THE UAC OUTPOST HAS GONE DARK.", UI.gold)
    center(y0 + 8, "KILL ALL 11 HOSTILES, THEN REACH THE GREEN EXIT PORTAL.", UI.white)
    center(y0 + 10, "─".repeat(Math.max(10, pw - 12)), UI.dred)
    center(y0 + 11, "WASD MOVE · MOUSE AIM/FIRE · SPACE FIRE · 1/2 WEAPONS · ESC QUIT", UI.dim)
    center(y0 + 13, "PRESS ENTER OR SPACE TO START", Math.sin(g.t * 4) > -.25 ? UI.gold : UI.dred)
  }

  if (st === "dead" || st === "win") {
    const win = st === "win", pw = Math.min(72, gw - 2), ph = 10, x0 = Math.floor((gw - pw) / 2), y0 = Math.max(0, Math.floor((rows - ph) / 2)), acc = win ? UI.green : UI.red
    panel(x0, y0, pw, ph, acc)
    center(y0 + 1, win ? "MISSION COMPLETE" : "YOU DIED", acc)
    center(y0 + 3, win ? "THE OUTPOST IS CLEAN. HELL WEEPS." : "THE DEMONS FEAST ON YOUR SOUL.", UI.white)
    const secs = Math.floor(g.playT), time = String(Math.floor(secs / 60)).padStart(2, "0") + ":" + String(secs % 60).padStart(2, "0")
    center(y0 + 5, `KILLS ${g.kills}/${g.total}  ·  TIME ${time}  ·  ACC ${g.fired ? Math.round(g.hitPellets / g.fired * 100) : 0}%`, UI.gold)
    center(y0 + 7, "PRESS ENTER OR SPACE TO RESTART", Math.sin(g.t * 4) > -.25 ? UI.gold : UI.dim)
    center(y0 + 8, "ESC RETURNS TO OPENCODE", UI.dim)
  }

  if (sw) renderSide(buf, X0 + gw, Y0, rows, sw - 2, side, Math.floor((g.t || 0) * 12))
}

function GameView(props) {
  const ctx = usePlugin(), renderer = ctx.renderer, ki = renderer.keyInput
  let g = newGame("title"), releaseMode = false, cleaned = false
  let mx = null, angT = g.ang, vfw = 0, vst = 0, vturn = 0, mfire = false, clickFire = false, sideWait = 0, hid = false, pc = null
  const sid = props.sessionID || (() => {
    try { return ctx.ui.tabs.list().find(x => x.active)?.sessionID || ctx.data.session.list()[0]?.id || "" } catch { return "" }
  })()
  let side = readSide(ctx, sid)
  if (sid) try { ctx.data.session.message.sync(sid)?.catch?.(() => {}) } catch {}
  try { pc = renderer.getCursorState?.() } catch {}
  const held = new Map()
  const keyName = e => e.name.length === 1 ? e.name.toLowerCase() : e.name
  const down = k => held.has(k)
  const begin = () => {
    g = restart(g); held.clear(); vfw = vst = vturn = 0; angT = g.ang
    mfire = clickFire = false; mx = null; sideWait = 0
  }
  const cur = play => {
    try {
      if (play) {
        renderer.setCursorPosition(0, 0, false)
        if (!hid) { hid = true; renderer.setMousePointer("none") }
      } else if (hid) {
        hid = false
        renderer.setMousePointer("auto")
        renderer.setCursorPosition(pc?.x ?? 1, pc?.y ?? 1, pc?.visible ?? true)
      }
    } catch {}
  }
  const prevKitty = renderer.nativeKittyKeyboardFlags ?? 0
  try { renderer.enableKittyKeyboard(7) } catch {}
  const onPress = e => {
    if (e.eventType === "release") { releaseMode = true; held.delete(keyName(e)); return }
    const k = keyName(e), now = performance.now()
    held.set(k, releaseMode ? now + 3000 : now + 200)
    if (g.state !== "play") {
      if (k === "return" || k === "space" || (g.state !== "title" && k === "r")) begin()
      return
    }
    if (k === "1" || k === "2") { g.weapon = +k - 1; g.msg = WEAPONS[g.weapon].name; g.msgKind = 0; g.msgT = .8 }
  }
  const onRelease = e => { releaseMode = true; held.delete(keyName(e)) }
  ki.on("keypress", onPress)
  ki.on("keyrelease", onRelease)
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    stop()
    cur(false)
    ki.off("keypress", onPress)
    ki.off("keyrelease", onRelease)
    try { renderer.enableKittyKeyboard(prevKitty) } catch {}
  }
  const close = () => { if (!cleaned) { cleanup(); props.close() } }
  const tick = ms => {
    const now = performance.now(), dt = Math.min(.05, Math.max(0, (typeof ms === "number" ? ms : 1000 / 60) / 1000))
    for (const [k, exp] of held) if (exp < now) held.delete(k)
    let inp = { fw: 0, st: 0, turn: 0, fire: false }
    if (g.state === "play") {
      const fw = (down("w") || down("up") ? 1 : 0) - (down("s") || down("down") ? 1 : 0)
      const st = (down("d") ? 1 : 0) - (down("a") ? 1 : 0)
      const turn = (down("right") ? 1 : 0) - (down("left") ? 1 : 0)
      const k = 1 - Math.exp(-dt * 22)
      vfw += (fw - vfw) * k; vst += (st - vst) * k; vturn += (turn - vturn) * k
      const da = vturn * 2.6 * dt
      angT += da; g.ang += da + (angT - g.ang) * (1 - Math.exp(-dt * 26))
      inp = { fw: vfw, st: vst, turn: 0, fire: down("space") || down("f") || down("j") || mfire || clickFire }
      clickFire = false
    } else angT = g.ang
    update(g, dt, inp)
    if (g.state !== "play") { angT = g.ang; mfire = false }
    cur(g.state === "play")
    if ((sideWait -= dt) <= 0) { sideWait = .12; side = readSide(ctx, sid) }
    renderer.requestRender()
  }
  const stop = renderer.onAnimationTick(60, tick)
  ctx.keymap.layer(() => ({ commands: [{ bind: "escape", run: () => close() }] }))
  onCleanup(cleanup)
  const onMove = e => {
    if (g.state === "play" && mx !== null) angT += (e.x - mx) * .04
    mx = e.x
  }
  const onDown = e => {
    if (e.button !== 0) return
    if (g.state === "play") { mx = e.x; mfire = true; clickFire = true }
    else { begin(); mx = null }
  }
  const onUp = e => { if (e.button === 0 || e.button === undefined) mfire = false }
  const draw = function (buf) {
    const X0 = Math.max(0, this.x | 0), Y0 = Math.max(0, this.y | 0)
    const cols = Math.min(this.width | 0, buf.width - X0), rows = Math.min(this.height | 0, buf.height - Y0)
    if (cols >= 20 && rows >= 8) renderAll(buf, X0, Y0, cols, rows, g, side)
  }
  return <box width="100%" height="100%" flexGrow={1} renderAfter={draw} backgroundColor="#000000" onMouseDown={onDown} onMouseUp={onUp} onMouseMove={onMove} onMouseDrag={onMove} onMouseDragEnd={onUp} />
}

export default Plugin.define({
  id: "opencode-doom",
  setup(ctx) {
    const unSlot = ctx.ui.slot({
      append: "session.panel",
      render: panel => <Show when={panel.name === "doom.game"}><GameView close={() => ctx.ui.panel.close()} sessionID={panel.sessionID} /></Show>,
    })
    const unRoute = ctx.ui.router.register({
      name: "doom",
      render: () => <GameView close={() => ctx.ui.router.navigate({ type: "home" })} />,
    })
    ctx.keymap.layer(() => ({
      mode: "global",
      commands: [{
        id: "doom.open", title: "DOOM: Rip and Tear", group: "DOOM", palette: true, slash: { name: "doom" },
        run: () => {
          if (ctx.ui.panel.open("doom.game", { presentation: "fullscreen" })) return
          ctx.ui.router.navigate({ type: "plugin", name: "doom" })
        },
      }],
    }))
    return () => { unSlot(); unRoute() }
  },
})
