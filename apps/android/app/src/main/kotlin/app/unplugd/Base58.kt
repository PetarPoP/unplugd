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
}
