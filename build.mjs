import { build } from "esbuild"
import { parse } from "@babel/parser"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"
import { writeFileSync } from "node:fs"

const require = createRequire(import.meta.url)
const { minify } = require("terser")
const root = dirname(fileURLToPath(import.meta.url))

// Internal object fields only: safe to rename because nothing outside the bundle reads them.
const internalProps = [
  "playT", "maxhp", "weapon", "cool", "flash", "hurt", "hitmark", "recoil", "moving",
  "msg", "msgT", "msgKind", "enemies", "pickups", "shots", "kills", "total", "fired",
  "hitPellets", "seed", "kind", "alive", "awake", "rcd", "taken", "life",
  "dmg", "art", "scale", "zOff", "dist", "wallX", "mapX", "mapY", "side", "cLvl", "fLvl",
  "zbuf", "vis", "ti", "ag", "st", "tx", "t1", "t2", "fw", "turn", "fire", "ammo",
  "ang", "bob", "hp", "spd", "melee", "cd", "shot", "shotCd", "shotSpd", "range",
  "radar", "reach", "rad", "cost", "pellets", "spread", "vx", "vy", "px", "py", "ex", "ey", "d2",
  "t", "W", "H", "sc", "fg", "l", "m", "ok",
  "red", "dred", "gold", "orange", "green", "dim", "white", "bg", "mute", "cyan", "purple", "sbg",
]

const result = await build({
  entryPoints: [join(root, "tui.tsx")],
  bundle: true,
  format: "esm",
  jsx: "preserve",
  minify: true,
  charset: "ascii",
  write: false,
  legalComments: "none",
  target: "es2022",
  external: ["@opencode/plugin/tui", "@opentui/core", "solid-js", "solid-js/*"],
  mangleProps: new RegExp("^(" + internalProps.join("|") + ")$"),
})
let code = result.outputFiles[0].text

// Terser can't parse JSX: temporarily replace each outermost JSX block with a marker call
// carrying every identifier it mentions, minify, then restore JSX and map renamed bindings.
const ast = parse(code, { sourceType: "module", plugins: ["jsx"] })
const jsx = [], tagReserved = new Set()
const collectTags = n => {
  if (!n || typeof n !== "object") return
  if (Array.isArray(n)) { n.forEach(collectTags); return }
  if (n.type === "JSXOpeningElement" && n.name?.type === "JSXIdentifier" && /^[A-Z]/.test(n.name.name)) tagReserved.add(n.name.name)
  for (const k of Object.keys(n)) {
    if (["loc", "start", "end", "extra", "leadingComments", "trailingComments", "innerComments"].includes(k)) continue
    const v = n[k]
    if (v && typeof v === "object") collectTags(v)
  }
}
const grab = (n, names) => {
  if (!n || typeof n !== "object") return
  if (Array.isArray(n)) { n.forEach(x => grab(x, names)); return }
  if (n.type === "Identifier" || n.type === "JSXIdentifier") names.add(n.name)
  for (const k of Object.keys(n)) {
    if (["loc", "start", "end", "extra", "leadingComments", "trailingComments", "innerComments"].includes(k)) continue
    const v = n[k]
    if (v && typeof v === "object") grab(v, names)
  }
}
const exprIds = (n, arr, parent, key) => {
  if (!n || typeof n !== "object") return
  if (Array.isArray(n)) { n.forEach(x => exprIds(x, arr, parent, key)); return }
  if (n.type === "Identifier") {
    let skip = false
    if (parent) {
      if ((parent.type === "MemberExpression" || parent.type === "OptionalMemberExpression") && key === "property" && !parent.computed) skip = true
      if ((parent.type === "ObjectProperty" || parent.type === "ObjectMethod") && key === "key" && !parent.computed) skip = true
    }
    if (!skip) arr.push({ start: n.start, end: n.end, name: n.name })
    return
  }
  if (n.type === "JSXIdentifier") {
    if (parent && (parent.type === "JSXOpeningElement" || parent.type === "JSXClosingElement") && key === "name")
      arr.push({ start: n.start, end: n.end, name: n.name })
    return
  }
  for (const k of Object.keys(n)) {
    if (["loc", "start", "end", "extra", "leadingComments", "trailingComments", "innerComments"].includes(k)) continue
    const v = n[k]
    if (v && typeof v === "object") exprIds(v, arr, n, k)
  }
}
const walk = (node, inJSX) => {
  if (!node || typeof node !== "object") return
  if (Array.isArray(node)) { node.forEach(x => walk(x, inJSX)); return }
  const isJSX = node.type === "JSXElement" || node.type === "JSXFragment"
  if (isJSX && !inJSX) {
    const names = new Set()
    grab(node, names)
    collectTags(node)
    const ids = []
    exprIds(node, ids)
    jsx.push({ start: node.start, end: node.end, code: code.slice(node.start, node.end), names: [...names], ids })
    return
  }
  for (const k of Object.keys(node)) {
    if (["loc", "start", "end", "extra", "leadingComments", "trailingComments", "innerComments"].includes(k)) continue
    const v = node[k]
    if (v && typeof v === "object") walk(v, inJSX)
  }
}
walk(ast.program, false)
for (let i = jsx.length - 1; i >= 0; i--) {
  const f = jsx[i]
  code = code.slice(0, f.start) + `__JX${i}__("J${i}",${f.names.join(",")})` + code.slice(f.end)
}
const res = await minify(code, {
  compress: { passes: 3, reduce_vars: false, collapse_vars: false, inline: false },
  mangle: { reserved: [...tagReserved], toplevel: true },
  module: true,
  ecma: 2022,
})
if (res.error) throw res.error
const callRe = /__JX(\d+)__\("J\d+"((?:,[A-Za-z_$][\w$]*)*)\)/g
const calls = [...res.code.matchAll(callRe)]
if (calls.length !== jsx.length) throw new Error("JSX placeholder mismatch")
const restored = new Array(jsx.length)
for (const m of calls) {
  const i = +m[1], f = jsx[i]
  const args = m[2] ? m[2].slice(1).split(",") : []
  if (args.length !== f.names.length) throw new Error("JSX argument mismatch")
  const map = new Map()
  f.names.forEach((nm, k) => { if (nm !== args[k]) map.set(nm, args[k]) })
  let jsxCode = f.code
  for (const id of f.ids.filter(x => map.has(x.name)).sort((a, b) => b.start - a.start))
    jsxCode = jsxCode.slice(0, id.start - f.start) + map.get(id.name) + jsxCode.slice(id.end - f.start)
  restored[i] = jsxCode
}
writeFileSync(join(root, "dist/tui.tsx"), res.code.replace(callRe, (_, i) => restored[+i]))
