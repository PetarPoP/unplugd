package app.unplugd

import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import java.security.SecureRandom

/**
 * The phone's Ed25519 key. The wallet links it once (`deviceLinkMessage`);
 * after that it signs every day report. Android Keystore has no Ed25519
 * on our minSdk, so the 32-byte seed lives in app-private storage.
 */
class DeviceKey(val seed: ByteArray) {
  init {
    require(seed.size == Ed25519PrivateKeyParameters.KEY_SIZE) { "an Ed25519 seed is 32 bytes" }
  }

  private val privateKey = Ed25519PrivateKeyParameters(seed, 0)

  /** The public key as a Solana-style Base58 address. */
  val address: String = Base58.encode(privateKey.generatePublicKey().encoded)

  fun sign(message: String): ByteArray {
    val signer = Ed25519Signer()
    signer.init(true, privateKey)
    val bytes = message.toByteArray(Charsets.UTF_8)
    signer.update(bytes, 0, bytes.size)
    return signer.generateSignature()
  }

  companion object {
    fun generate(): DeviceKey = DeviceKey(ByteArray(Ed25519PrivateKeyParameters.KEY_SIZE).also { SecureRandom().nextBytes(it) })
  }
}
