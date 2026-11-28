package app.unplugd

import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Base64

class DeviceKeyTest {
  // RFC 8032, section 7.1, test 1.
  private val seed = hex("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60")
  private val publicKey = hex("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")

  @Test
  fun `address is the Base58 public key`() {
    // Expected value computed outside Kotlin, from the RFC public key.
    assertEquals("FVen3X669xLzsi6N2V91DoiyzHzg1uAgqiT8jZ9nS96Z", DeviceKey(seed).address)
  }

  @Test
  fun `signature matches the RFC vector`() {
    val expected = hex(
      "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155" +
        "5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b",
    )
    assertEquals(expected.toList(), DeviceKey(seed).sign("").toList())
  }

  @Test
  fun `report body carries a signature the oracle can verify`() {
    val key = DeviceKey(seed)
    val body = reportBody("Wallet1111", key, "bGluaw==", "Chal1111", day = 3, minutes = 187)

    assertTrue(body.contains(""""device":"FVen3X669xLzsi6N2V91DoiyzHzg1uAgqiT8jZ9nS96Z""""))
    assertTrue(body.contains(""""day":3,"minutes":187"""))
    val signature = Base64.getDecoder().decode(Regex(""""signature":"([^"]+)"""").find(body)!!.groupValues[1])
    val verifier = Ed25519Signer().apply { init(false, Ed25519PublicKeyParameters(publicKey, 0)) }
    val message = dayReportMessage("Wallet1111", "Chal1111", 3, 187).toByteArray()
    verifier.update(message, 0, message.size)
    assertTrue(verifier.verifySignature(signature))
  }

  @Test
  fun `messages match the web oracle byte for byte`() {
    // Same text as apps/web/src/lib/oracle/messages.ts.
    assertEquals("unplugd device link v1\nwallet: W\ndevice: D", deviceLinkMessage("W", "D"))
    assertEquals("unplugd day report v1\nwallet: W\nchallenge: C\nday: 2\nminutes: 75", dayReportMessage("W", "C", 2, 75))
  }

  @Test
  fun `Base58 keeps leading zero bytes`() {
    assertEquals("11111111111111111111111111111111", Base58.encode(ByteArray(32)))
  }

  @Test
  fun `Base58 decodes what it encodes and rejects other text`() {
    assertEquals(publicKey.toList(), Base58.decodeAddress("FVen3X669xLzsi6N2V91DoiyzHzg1uAgqiT8jZ9nS96Z")!!.toList())
    assertEquals(ByteArray(32).toList(), Base58.decodeAddress("11111111111111111111111111111111")!!.toList())
    assertNull(Base58.decodeAddress("not base58: 0OIl"))
    assertNull(Base58.decodeAddress("FVen3X669x"))
  }

  @Test
  fun `a device link is accepted only with the wallet's signature`() {
    val wallet = DeviceKey(seed)
    val device = DeviceKey(ByteArray(32) { 7 }).address
    val signature = Base64.getEncoder().encodeToString(wallet.sign(deviceLinkMessage(wallet.address, device)))

    assertTrue(DeviceKey.isLinkSignedBy(wallet.address, device, signature))
    assertFalse(DeviceKey.isLinkSignedBy(wallet.address, "11111111111111111111111111111111", signature))
    assertFalse(DeviceKey.isLinkSignedBy(device, device, signature))
    assertFalse(DeviceKey.isLinkSignedBy(wallet.address, device, "not base64!"))
    // E.g. a badly encoded URL that changed one character.
    val tampered = signature.replaceFirstChar { if (it == 'A') 'B' else 'A' }
    assertFalse(DeviceKey.isLinkSignedBy(wallet.address, device, tampered))
  }

  private fun hex(s: String) = ByteArray(s.length / 2) { s.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
}
