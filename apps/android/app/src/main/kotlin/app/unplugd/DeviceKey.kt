package app.unplugd

import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import org.bouncycastle.math.ec.rfc8032.Ed25519
import java.security.SecureRandom
import java.util.Base64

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
    /**
     * Whether `wallet` signed `deviceLinkMessage(wallet, device)` (signature in base64),
     * the same check the oracle makes, so a bad link is refused before it costs any days.
     */
    fun isLinkSignedBy(wallet: String, device: String, signatureBase64: String): Boolean {
      val publicKey = Base58.decodeAddress(wallet) ?: return false
      val signature = try {
        Base64.getDecoder().decode(signatureBase64)
      } catch (_: IllegalArgumentException) {
        return false
      }
      if (signature.size != Ed25519.SIGNATURE_SIZE) return false
      val message = deviceLinkMessage(wallet, device).toByteArray(Charsets.UTF_8)
      return Ed25519Signer().run {
        init(false, Ed25519PublicKeyParameters(publicKey, 0))
        update(message, 0, message.size)
        verifySignature(signature)
      }
    }

    fun generate(): DeviceKey = DeviceKey(ByteArray(Ed25519PrivateKeyParameters.KEY_SIZE).also { SecureRandom().nextBytes(it) })
  }
}
