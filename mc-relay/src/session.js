// mc-relay | Node.js | Minecraft Bedrock relay | one session per connected phone
'use strict'

const { Tracker } = require('./tracker')
const { handle_chat_command } = require('./commands')
const create_hud = require('./modules/hud')
const create_nightvision = require('./modules/nightvision')
const create_velocity = require('./modules/velocity')
const create_packetlog = require('./modules/packetlog')

const TICK_MS = 250

class Session {
  constructor (player, options) {
    this.player = player
    this.options = options
    this.tracker = new Tracker()
    this.closed = false
    this.modules = {
      hud: create_hud(this),
      nightvision: create_nightvision(this),
      velocity: create_velocity(this),
      log: create_packetlog(this)
    }
    this.timer = null
  }

  attach () {
    this.player.on('clientbound', (data, des) => this.on_clientbound(data, des))
    this.player.on('serverbound', (data, des) => this.on_serverbound(data, des))
    this.player.on('close', () => this.stop())
    this.timer = setInterval(() => this.tick(), TICK_MS)
  }

  stop () {
    if (this.closed) return
    this.closed = true
    if (this.timer) clearInterval(this.timer)
    for (const m of Object.values(this.modules)) if (m.stop) m.stop()
  }

  // packets to the phone
  send (name, params) {
    if (this.closed) return
    this.player.queue(name, params)
  }

  say (message) {
    this.send('text', {
      needs_translation: false,
      category: 'message_only',
      type: 'raw',
      message,
      xuid: '',
      platform_chat_id: '',
      // superset of fields: older protocol versions require filtered_message, newer ones gate it on has_filtered_message
      has_filtered_message: false,
      filtered_message: ''
    })
  }

  action_bar (text) {
    this.send('set_title', {
      type: 'action_bar_message',
      text,
      fade_in_time: 0,
      stay_time: 0,
      fade_out_time: 0,
      xuid: '',
      platform_online_id: '',
      filtered_message: ''
    })
  }

  guarded (fn) {
    try {
      fn()
    } catch (err) {
      console.error('[mc-relay] module error:', err)
    }
  }

  on_clientbound (data, des) {
    this.guarded(() => {
      this.tracker.on_clientbound(data.name, data.params)
      for (const m of Object.values(this.modules)) {
        if (m.on_clientbound) m.on_clientbound(data, des)
      }
    })
  }

  on_serverbound (data, des) {
    this.guarded(() => {
      this.tracker.on_serverbound(data.name, data.params)
      if (data.name === 'text' && data.params.type === 'chat' && handle_chat_command(this, data.params.message)) {
        des.canceled = true
        return
      }
      for (const m of Object.values(this.modules)) {
        if (m.on_serverbound) m.on_serverbound(data, des)
      }
    })
  }

  tick () {
    if (this.closed || !this.tracker.ready) return
    this.guarded(() => {
      const now = Date.now()
      for (const m of Object.values(this.modules)) if (m.on_tick) m.on_tick(now)
    })
  }
}

module.exports = { Session }
