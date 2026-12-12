// mc-relay | Node.js | Minecraft Bedrock relay | pure helpers (no I/O)
'use strict'

const TAU_DEG = 180 / Math.PI

// protodef returns varint64 as number or BigInt depending on magnitude; compare by string
function id_key (v) {
  return String(v)
}

function vec (v) {
  if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) return null
  return { x: v.x, y: v.y, z: v.z }
}

function json_safe (obj) {
  return JSON.stringify(obj, (_k, v) => (typeof v === 'bigint' ? v.toString() + 'n' : v))
}

// Bedrock yaw in degrees: 0 faces +Z, 90 faces -X (west). Facing south, west is on the right.
// Returns the clockwise angle in degrees from the view direction to the target, range -180..180.
function relative_bearing (yaw_deg, dx, dz) {
  const y = yaw_deg / TAU_DEG
  const fx = -Math.sin(y)
  const fz = Math.cos(y)
  const rx = -Math.cos(y)
  const rz = -Math.sin(y)
  return Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz) * TAU_DEG
}

const SECTORS = ['^', '^>', '>', 'v>', 'v', '<v', '<', '<^']
function sector_label (rel_deg) {
  const idx = ((Math.round(rel_deg / 45) % 8) + 8) % 8
  return SECTORS[idx]
}

function horizontal_distance (a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

module.exports = { id_key, vec, json_safe, relative_bearing, sector_label, horizontal_distance }
