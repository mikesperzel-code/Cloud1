// mc-relay | Node.js | Minecraft Bedrock relay | night vision via client-side mob_effect packets
'use strict'

// Bedrock effect id table (not part of protocol.json): 16 = night vision. Unverified in-game.
const EFFECT_NIGHT_VISION = 16
const DURATION_TICKS = 1000000
const REFRESH_MS = 10000

function create_nightvision (session) {
  let last = 0
  let applied_to = null

  function send (event_id) {
    session.send('mob_effect', {
      runtime_entity_id: session.tracker.self_id,
      event_id,
      effect_id: EFFECT_NIGHT_VISION,
      amplifier: 0,
      particles: false,
      duration: DURATION_TICKS,
      tick: 0,
      ambient: false
    })
  }

  return {
    enabled: false,

    set (value) {
      if (value === this.enabled) return
      this.enabled = value
      if (!value && session.tracker.ready) send('remove')
      last = 0
    },

    on_tick (now) {
      if (!this.enabled) return
      const id = session.tracker.self_id
      if (applied_to === id && now - last < REFRESH_MS) return
      applied_to = id
      last = now
      send('add')
    },

    stop () { this.enabled = false }
  }
}

module.exports = create_nightvision
