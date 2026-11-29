package app.unplugd

// The exact texts the oracle checks. They must match
// apps/web/src/lib/oracle/messages.ts byte for byte; change both together.

fun deviceLinkMessage(wallet: String, device: String): String =
  "unplugd device link v1\nwallet: $wallet\ndevice: $device"

fun dayReportMessage(wallet: String, challenge: String, day: Int, minutes: Int): String =
  "unplugd day report v1\nwallet: $wallet\nchallenge: $challenge\nday: $day\nminutes: $minutes"

/** Signed by the device key when the app opens the page: the page acts for this phone (T38). */
fun sessionMessage(device: String, issued: Long): String =
  "unplugd session v1\ndevice: $device\nissued: $issued"

/**
 * The page's login (T38): `<device>.<issued>.<signature base64url>`, checked by
 * apps/web/src/server/db/session.ts. Base58 and base64url need no URL encoding.
 */
fun sessionToken(key: DeviceKey, issued: Long): String {
  val signature = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(key.sign(sessionMessage(key.address, issued)))
  return "${key.address}.$issued.$signature"
}

/** Live minutes so far in the running day (T43), shown to the crew. Must match `liveMessage` in messages.ts. */
fun liveMessage(device: String, challenge: String, day: Int, minutes: Int, at: Long): String =
  "unplugd live v1\ndevice: $device\nchallenge: $challenge\nday: $day\nminutes: $minutes\nat: $at"
