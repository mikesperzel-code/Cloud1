// mc-relay | Node.js | Minecraft Bedrock relay | in-game chat commands (prefix ".")
'use strict'

const PREFIX = '.'

const HELP = [
  '.hud [on|off] - coords + radar on the action bar',
  '.range <blocks> - radar range',
  '.nv [on|off] - night vision (client-side effect)',
  '.vel <0-100> - keep this percent of knockback (100 = vanilla)',
  '.log on|off|all|only <packet,packet> - packet logger (logs/)',
  '.status - show module state'
]

function parse_switch (arg, current) {
  if (arg === 'on') return true
  if (arg === 'off') return false
  return !current
}

// returns true when the message was a command (and must not reach the server)
function handle_chat_command (session, message) {
  if (typeof message !== 'string' || !message.startsWith(PREFIX)) return false
  const [cmd, ...args] = message.slice(1).trim().split(/\s+/)
  const m = session.modules

  switch (cmd.toLowerCase()) {
    case 'help':
      for (const line of HELP) session.say(line)
      break
    case 'hud':
      m.hud.enabled = parse_switch(args[0], m.hud.enabled)
      session.say('hud: ' + (m.hud.enabled ? 'on' : 'off'))
      break
    case 'range': {
      const n = Number(args[0])
      if (!Number.isFinite(n) || n < 1 || n > 1000) {
        session.say('usage: .range <1-1000>')
      } else {
        m.hud.range = n
        session.say('radar range: ' + n)
      }
      break
    }
    case 'nv':
      m.nightvision.set(parse_switch(args[0], m.nightvision.enabled))
      session.say('nightvision: ' + (m.nightvision.enabled ? 'on' : 'off'))
      break
    case 'vel': {
      const n = Number(args[0])
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        session.say('usage: .vel <0-100>')
      } else {
        m.velocity.percent = n
        session.say('knockback kept: ' + n + '%')
      }
      break
    }
    case 'log':
      session.say(m.log.command(args))
      break
    case 'status':
      session.say(`hud=${m.hud.enabled} range=${m.hud.range} nv=${m.nightvision.enabled} vel=${m.velocity.percent}% log=${m.log.describe()}`)
      break
    default:
      session.say('unknown command, try .help')
  }
  return true
}

module.exports = { handle_chat_command }
