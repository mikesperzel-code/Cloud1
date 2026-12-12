// mc-relay | Node.js 14..22 | compatibility shim, load before bedrock-protocol
'use strict'

const crypto = require('crypto')

// Node < 15.7 returns undefined for EC keys' asymmetricKeyDetails, but bedrock-protocol checks
// asymmetricKeyDetails.namedCurve on every login and handshake key. Recover the curve from the SPKI DER.
const OID_SECP384R1 = Buffer.from('2b81040022', 'hex')

function install () {
  const probe = crypto.generateKeyPairSync('ec', { namedCurve: 'secp384r1' }).publicKey
  if (probe.asymmetricKeyDetails && probe.asymmetricKeyDetails.namedCurve) return false

  // Node 14 has no asymmetricKeyDetails at all; define it next to asymmetricKeyType
  let owner = probe
  while (owner && !Object.prototype.hasOwnProperty.call(owner, 'asymmetricKeyType')) {
    owner = Object.getPrototypeOf(owner)
  }
  if (!owner) return false
  let original = null
  for (let o = probe; o && !original; o = Object.getPrototypeOf(o)) {
    original = Object.getOwnPropertyDescriptor(o, 'asymmetricKeyDetails') || null
  }

  Object.defineProperty(owner, 'asymmetricKeyDetails', {
    configurable: true,
    get () {
      const base = original ? (original.get ? original.get.call(this) : original.value) : undefined
      if (this.asymmetricKeyType !== 'ec') return base
      const pub = this.type === 'private' ? crypto.createPublicKey(this) : this
      const der = pub.export({ type: 'spki', format: 'der' })
      return { ...(base || {}), namedCurve: der.includes(OID_SECP384R1) ? 'secp384r1' : undefined }
    }
  })
  return true
}

module.exports = { installed: install() }
