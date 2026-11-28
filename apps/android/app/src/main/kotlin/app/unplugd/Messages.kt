package app.unplugd

// The exact texts the oracle checks. They must match
// apps/web/src/lib/oracle/messages.ts byte for byte; change both together.

fun deviceLinkMessage(wallet: String, device: String): String =
  "unplugd device link v1\nwallet: $wallet\ndevice: $device"

fun dayReportMessage(wallet: String, challenge: String, day: Int, minutes: Int): String =
  "unplugd day report v1\nwallet: $wallet\nchallenge: $challenge\nday: $day\nminutes: $minutes"
