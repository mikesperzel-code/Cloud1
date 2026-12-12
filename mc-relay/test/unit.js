// mc-relay | Node.js | isolated checks: pure math, tracker, module output, packet schema round-trip, relay boot
'use strict'

require('../src/compat')
const assert = require('assert')
const { Versions } = require('bedrock-protocol/src/options')
const { createSerializer, createDeserializer } = require('bedrock-protocol/src/transforms/serializer')
const { relative_bearing, sector_label } = require('../src/util')
const { Session } = require('../src/session')

let passed = 0
function check (name, fn) {
  try { fn(); passed++; console.log('ok   ' + name) } catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1 }
}

class FakePlayer {
  constructor () { this.out = []; this.handlers = {} }
  on (ev, fn) { this.handlers[ev] = fn }
  queue (name, params) { this.out.push({ name, params }) }
}

function make_session () {
  const player = new FakePlayer()
  const s = new Session(player, {})
  s.attach()
  clearInterval(s.timer)
  return { s, player }
}

function feed_world (s) {
  s.on_clientbound({ name: 'start_game', params: { runtime_entity_id: 5n, player_position: { x: 0, y: 64, z: 0 } } }, {})
  s.on_clientbound({ name: 'add_player', params: { runtime_id: 9n, unique_id: 77n, username: 'Alex', position: { x: 0, y: 64, z: 30 } } }, {})
  s.on_serverbound({ name: 'player_auth_input', params: { position: { x: 0, y: 64, z: 0 }, yaw: 0 } }, {})
}

// --- pure math
check('bearing: target ahead is 0 deg', () => assert.ok(Math.abs(relative_bearing(0, 0, 10)) < 1e-9))
check('bearing: facing south, west target is +90 (right)', () => assert.ok(Math.abs(relative_bearing(0, -10, 0) - 90) < 1e-9))
check('bearing: facing west (yaw 90), north target is +90 (right)', () => assert.ok(Math.abs(relative_bearing(90, 0, -10) - 90) < 1e-9))
check('bearing: target behind is +-180', () => assert.ok(Math.abs(Math.abs(relative_bearing(0, 0, -10)) - 180) < 1e-9))
check('sector labels', () => {
  assert.strictEqual(sector_label(0), '^')
  assert.strictEqual(sector_label(90), '>')
  assert.strictEqual(sector_label(-90), '<')
  assert.strictEqual(sector_label(180), 'v')
  assert.strictEqual(sector_label(-180), 'v')
})

// --- tracker
check('tracker: add, move, remove by unique id', () => {
  const { s } = make_session()
  feed_world(s)
  assert.strictEqual(s.tracker.nearby(100, 3)[0].name, 'Alex')
  assert.ok(Math.abs(s.tracker.nearby(100, 3)[0].dist - 30) < 1e-9)
  s.on_clientbound({ name: 'move_entity_delta', params: { runtime_entity_id: 9n, x: undefined, y: undefined, z: 10 } }, {})
  assert.ok(Math.abs(s.tracker.nearby(100, 3)[0].dist - 10) < 1e-9)
  s.on_clientbound({ name: 'remove_entity', params: { entity_id_self: 77n } }, {})
  assert.strictEqual(s.tracker.nearby(100, 3).length, 0)
})
check('tracker: range filter and bad coordinates', () => {
  const { s } = make_session()
  feed_world(s)
  assert.strictEqual(s.tracker.nearby(10, 3).length, 0)
  s.on_clientbound({ name: 'move_player', params: { runtime_id: 9n, position: { x: NaN, y: 0, z: 0 } } }, {})
  assert.ok(Math.abs(s.tracker.nearby(100, 3)[0].dist - 30) < 1e-9)
})

// --- modules
check('hud: action bar text', () => {
  const { s, player } = make_session()
  feed_world(s)
  s.tick()
  const bar = player.out.find(p => p.name === 'set_title')
  assert.ok(bar, 'no action bar sent')
  assert.strictEqual(bar.params.text, 'X:0 Y:64 Z:0 | Alex 30m ^')
})
check('commands: swallowed, answered, state changed', () => {
  const { s, player } = make_session()
  feed_world(s)
  const des = {}
  s.on_serverbound({ name: 'text', params: { type: 'chat', message: '.nv on' } }, des)
  assert.strictEqual(des.canceled, true)
  assert.strictEqual(s.modules.nightvision.enabled, true)
  assert.ok(player.out.some(p => p.name === 'text' && /nightvision: on/.test(p.params.message)))
  const des2 = {}
  s.on_serverbound({ name: 'text', params: { type: 'chat', message: 'hello' } }, des2)
  assert.notStrictEqual(des2.canceled, true)
})
check('velocity: scale and cancel only for own entity', () => {
  const { s } = make_session()
  feed_world(s)
  s.modules.velocity.percent = 50
  const own = { name: 'set_entity_motion', params: { runtime_entity_id: 5n, velocity: { x: 2, y: 4, z: 6 } } }
  s.on_clientbound(own, {})
  assert.deepStrictEqual(own.params.velocity, { x: 1, y: 2, z: 3 })
  const other = { name: 'set_entity_motion', params: { runtime_entity_id: 9n, velocity: { x: 2, y: 4, z: 6 } } }
  s.on_clientbound(other, {})
  assert.deepStrictEqual(other.params.velocity, { x: 2, y: 4, z: 6 })
  s.modules.velocity.percent = 0
  const des = {}
  s.on_clientbound({ name: 'set_entity_motion', params: { runtime_entity_id: 5n, velocity: { x: 1, y: 1, z: 1 } } }, des)
  assert.strictEqual(des.canceled, true)
})

// --- every packet we emit must encode and decode with the real serializer
const versions = ['1.21.120', '1.26.45', '1.26.60'].filter(v => Versions[v])
for (const version of versions) {
  check(`schema round-trip on ${version}`, () => {
    const ser = createSerializer(version)
    const de = createDeserializer(version)
    const { s, player } = make_session()
    feed_world(s)
    s.modules.nightvision.set(true)
    s.tick()
    s.say('hello')
    s.modules.nightvision.set(false)
    const names = new Set(player.out.map(p => p.name))
    for (const n of ['set_title', 'mob_effect', 'text']) assert.ok(names.has(n), 'did not emit ' + n)
    for (const pkt of player.out) {
      const buf = ser.createPacketBuffer({ name: pkt.name, params: pkt.params })
      const back = de.parsePacketBuffer(buf).data
      assert.strictEqual(back.name, pkt.name)
    }
    const fx = de.parsePacketBuffer(ser.createPacketBuffer(player.out.find(p => p.name === 'mob_effect'))).data.params
    assert.strictEqual(fx.effect_id, 16)
    assert.strictEqual(fx.event_id, 'add')
  })
}

// --- relay boot (pure JS RakNet, loopback)
const Options = require('bedrock-protocol/src/options')
Options.defaultOptions.raknetBackend = 'jsp-raknet'
const { Relay } = require('bedrock-protocol/src/relay')
const { Client } = require('bedrock-protocol/src/client')

async function relay_accepts_client () {
  const version = versions[versions.length - 1]
  const relay = new Relay({
    version, host: '127.0.0.1', port: 19189, offline: true,
    destination: { host: '127.0.0.1', port: 19190 }
  })
  let connected = false
  relay.on('connect', (player) => { connected = true; new Session(player, {}).attach() })
  await relay.listen()
  const client = new Client({ host: '127.0.0.1', port: 19189, version, offline: true, username: 'smoke', connectTimeout: 4000 })
  client.on('error', () => {})
  client.connect()
  for (let i = 0; i < 40 && !connected; i++) await new Promise(resolve => setTimeout(resolve, 100))
  client.close()
  relay.close()
  assert.ok(connected, 'relay never emitted connect for an offline client')
}

relay_accepts_client().then(() => { passed++; console.log('ok   relay accepts an offline client connection (jsp-raknet, loopback)') })
  .catch((e) => { process.exitCode = 1; console.log('FAIL relay accepts an offline client connection\n     ' + e.message) })
  .finally(() => {
    console.log(`\n${passed} checks passed${process.exitCode ? ' (with failures)' : ''}`)
    setTimeout(() => process.exit(process.exitCode || 0), 300)
  })
