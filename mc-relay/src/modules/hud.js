// mc-relay | Node.js | Minecraft Bedrock relay | HUD: own coordinates + nearby players on the action bar
'use strict'

const { relative_bearing, sector_label } = require('../util')

const HUD_INTERVAL_MS = 500
const MAX_LISTED = 3

function create_hud (session) {
  let last = 0
  return {
    enabled: true,
    range: 100,

    on_tick (now) {
      if (!this.enabled || now - last < HUD_INTERVAL_MS) return
      last = now
      const t = session.tracker
      const p = t.self_pos
      const parts = [`X:${Math.round(p.x)} Y:${Math.round(p.y)} Z:${Math.round(p.z)}`]
      for (const e of t.nearby(this.range, MAX_LISTED)) {
        const dir = sector_label(relative_bearing(t.yaw, e.pos.x - p.x, e.pos.z - p.z))
        const dy = Math.round(e.dy)
        parts.push(`${e.name} ${Math.round(e.dist)}m ${dir}${Math.abs(dy) >= 3 ? ' dy' + (dy > 0 ? '+' : '') + dy : ''}`)
      }
      session.action_bar(parts.join(' | '))
    }
  }
}

module.exports = create_hud
