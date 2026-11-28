package app.unplugd

/** Bitcoin-alphabet Base58, the format of Solana addresses. */
object Base58 {
  private const val ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

  fun encode(bytes: ByteArray): String {
    val zeros = bytes.takeWhile { it == 0.toByte() }.size
    val digits = mutableListOf<Int>()
    for (byte in bytes) {
      var carry = byte.toInt() and 0xff
      for (i in digits.indices) {
        carry += digits[i] shl 8
        digits[i] = carry % 58
        carry /= 58
      }
      while (carry > 0) {
        digits += carry % 58
        carry /= 58
      }
    }
    return "1".repeat(zeros) + digits.reversed().joinToString("") { ALPHABET[it].toString() }
  }

  /** The bytes of a Base58 string, or null if it has a character outside the alphabet. */
  fun decode(text: String): ByteArray? {
    val zeros = text.takeWhile { it == '1' }.length
    val bytes = mutableListOf<Int>()
    for (char in text) {
      var carry = ALPHABET.indexOf(char)
      if (carry < 0) return null
      for (i in bytes.indices) {
        carry += bytes[i] * 58
        bytes[i] = carry and 0xff
        carry = carry shr 8
      }
      while (carry > 0) {
        bytes += carry and 0xff
        carry = carry shr 8
      }
    }
    return ByteArray(zeros) + bytes.reversed().map { it.toByte() }.toByteArray()
  }

  /** A 32-byte Solana address (public key), or null. */
  fun decodeAddress(text: String): ByteArray? = decode(text)?.takeIf { it.size == 32 }
}
