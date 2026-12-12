// mc-relay | Node.js >=14 | Minecraft Bedrock relay client | entry point
'use strict'

require('./compat')

// deep imports: the package index loads raknet-native unconditionally, which needs a native build
const { Relay } = require('bedrock-protocol/src/relay')
const Options = require('bedrock-protocol/src/options')
const { CURRENT_VERSION, Versions } = Options
const { Session } = require('./session')

function parse_args (argv) {
  const out = { listen_host: '0.0.0.0', listen_port: 19132, offline: false, native: false, version: null, dest: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = () => argv[++i]
    if (a === '--dest') out.dest = next()
    else if (a === '--version') out.version = next()
    else if (a === '--listen-host') out.listen_host = next()
    else if (a === '--listen-port') out.listen_port = Number(next())
    else if (a === '--offline') out.offline = true
    else if (a === '--native') out.native = true
    else if (a === '--help' || a === '-h') out.help = true
    else throw new Error('unknown argument: ' + a)
  }
  return out
}

function usage () {
  console.log([
    'usage: node src/index.js --dest <host[:port]> --version <x.y.z> [options]',
    '',
    '  --dest         server to connect to (port defaults to 19132)',
    '  --version      Minecraft Bedrock version of the phone, must match exactly (default ' + CURRENT_VERSION + ')',
    '  --listen-host  address the phone connects to (default 0.0.0.0)',
    '  --listen-port  port the phone connects to (default 19132)',
    '  --offline      no Xbox Live auth on either side (LAN / test servers)',
    '  --native       use raknet-native instead of the pure JS RakNet'
  ].join('\n'))
}

function main () {
  const args = parse_args(process.argv.slice(2))
  if (args.help || !args.dest) { usage(); process.exit(args.help ? 0 : 1) }

  const version = args.version || CURRENT_VERSION
  if (!Versions[version]) {
    console.error('unsupported version ' + version + '. supported:\n' + Object.keys(Versions).join(', '))
    process.exit(1)
  }
  const [dest_host, dest_port = '19132'] = args.dest.split(':')

  // the relay builds its upstream Client from library defaults, so the backend must be set there
  Options.defaultOptions.raknetBackend = args.native ? 'raknet-native' : 'jsp-raknet'

  const relay = new Relay({
    version,
    host: args.listen_host,
    port: args.listen_port,
    offline: args.offline,
    forceSingle: true,
    destination: { host: dest_host, port: Number(dest_port) },
    onMsaCode: (code, player) => {
      console.log('[mc-relay] ' + code.message)
      player.disconnect("First join: sign in, then reconnect.\n\n" + code.message)
    }
  })

  relay.on('connect', (player) => {
    console.log('[mc-relay] phone connected from', player.connection.address)
    new Session(player, { version }).attach()
  })

  relay.listen()
  console.log(`[mc-relay] version ${version} | listening on ${args.listen_host}:${args.listen_port} -> ${dest_host}:${dest_port}`)
  console.log('[mc-relay] add this machine as a server in Minecraft (Play > Servers > Add Server); type .help in chat')
}

main()
