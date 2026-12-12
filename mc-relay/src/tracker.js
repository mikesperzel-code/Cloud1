// mc-relay | Node.js | Minecraft Bedrock relay | world state from packets
'use strict'

const { id_key, vec, horizontal_distance } = require('./util')

class Tracker {
  constructor () {
    this.reset()
  }

  reset () {
    this.self_id = null
    this.self_pos = null
    this.yaw = 0
    this.players = new Map()      // runtime id (string) -> { name, pos }
    this.by_unique = new Map()    // unique id (string) -> runtime id (string)
  }

  get ready () {
    return this.self_id !== null && this.self_pos !== null
  }

  on_clientbound (name, p) {
    switch (name) {
      case 'start_game':
        this.reset()
        this.self_id = id_key(p.runtime_entity_id)
        this.self_pos = vec(p.player_position)
        break
      case 'add_player': {
        const id = id_key(p.runtime_id)
        const pos = vec(p.position)
        if (pos) this.players.set(id, { name: p.username, pos })
        this.by_unique.set(id_key(p.unique_id), id)
        break
      }
      case 'move_player': {
        const id = id_key(p.runtime_id)
        const pos = vec(p.position)
        if (!pos) break
        if (id === this.self_id) this.self_pos = pos
        else if (this.players.has(id)) this.players.get(id).pos = pos
        break
      }
      case 'move_entity_delta': {
        // Assumption (not verified in-game): x/y/z carry absolute coordinates of the changed axes.
        const e = this.players.get(id_key(p.runtime_entity_id))
        if (!e) break
        if (Number.isFinite(p.x)) e.pos.x = p.x
        if (Number.isFinite(p.y)) e.pos.y = p.y
        if (Number.isFinite(p.z)) e.pos.z = p.z
        break
      }
      case 'remove_entity': {
        const rid = this.by_unique.get(id_key(p.entity_id_self))
        if (rid !== undefined) {
          this.players.delete(rid)
          this.by_unique.delete(id_key(p.entity_id_self))
        }
        break
      }
      default:
    }
  }

  on_serverbound (name, p) {
    if (name !== 'player_auth_input') return
    const pos = vec(p.position)
    if (pos) this.self_pos = pos
    if (Number.isFinite(p.yaw)) this.yaw = p.yaw
  }

  // nearest other players by horizontal distance, closest first
  nearby (range, limit) {
    if (!this.ready) return []
    const out = []
    for (const e of this.players.values()) {
      const d = horizontal_distance(this.self_pos, e.pos)
      if (d <= range) {
        out.push({ name: e.name, pos: e.pos, dist: d, dy: e.pos.y - this.self_pos.y })
      }
    }
    out.sort((a, b) => a.dist - b.dist)
    return out.slice(0, limit)
  }
}

module.exports = { Tracker }
