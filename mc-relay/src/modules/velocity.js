// mc-relay | Node.js | Minecraft Bedrock relay | scale or drop server-sent knockback for the local player
'use strict'

const { id_key } = require('../util')

function create_velocity (session) {
  return {
    percent: 100,

    on_clientbound (data, des) {
      if (data.name !== 'set_entity_motion' || this.percent >= 100) return
      if (id_key(data.params.runtime_entity_id) !== session.tracker.self_id) return
      if (this.percent <= 0) {
        des.canceled = true
        return
      }
      const f = this.percent / 100
      const v = data.params.velocity
      data.params.velocity = { x: v.x * f, y: v.y * f, z: v.z * f }
    }
  }
}

module.exports = create_velocity
