// mc-relay | Node.js | Minecraft Bedrock relay | packet logger (JSON lines, BigInt-safe)
'use strict'

const fs = require('fs')
const path = require('path')
const { json_safe } = require('../util')

// high-volume packets skipped unless ".log all" (names as in minecraft-data; unmatched names are simply not skipped)
const NOISY = new Set([
  'player_auth_input', 'move_entity_delta', 'move_player', 'level_chunk', 'subchunk',
  'network_chunk_publisher_update', 'set_entity_data', 'update_attributes', 'set_time'
])

function create_packetlog (session) {
  let stream = null
  let only = null // Set of names or null

  function open () {
    if (stream) return
    const dir = path.join(process.cwd(), 'logs')
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, `packets-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`)
    stream = fs.createWriteStream(file, { flags: 'a' })
    return file
  }

  function close () {
    if (stream) stream.end()
    stream = null
  }

  function write (dir, data) {
    if (!stream) return
    if (only) {
      if (!only.has(data.name)) return
    } else if (NOISY.has(data.name)) {
      return
    }
    stream.write(json_safe({ t: Date.now(), dir, name: data.name, params: data.params }) + '\n')
  }

  return {
    describe () {
      return stream ? (only ? 'only ' + [...only].join(',') : 'on') : 'off'
    },

    command (args) {
      switch (args[0]) {
        case 'on': { only = null; const f = open(); return f ? 'logging to ' + f : 'already logging' }
        case 'off': close(); return 'logging off'
        case 'all': {
          only = new Set()
          return 'use ".log only <packet,packet>" to log specific packets'
        }
        case 'only': {
          const names = (args[1] || '').split(',').filter(Boolean)
          if (names.length === 0) return 'usage: .log only <packet,packet>'
          only = new Set(names)
          open()
          return 'logging only ' + names.join(',')
        }
        default: return 'usage: .log on|off|only <packet,packet>'
      }
    },

    on_clientbound (data) { write('cb', data) },
    on_serverbound (data) { write('sb', data) },
    stop: close
  }
}

module.exports = create_packetlog
