package app.unplugd

/** One `UsageEvents.Event`, reduced to what screen time needs. */
data class UsageEvent(val time: Long, val type: Int, val packageName: String)

/** The `UsageEvents.Event` types we read (same numbers as the Android constants). */
object EventType {
  const val ACTIVITY_RESUMED = 1
  const val ACTIVITY_PAUSED = 2
  const val SCREEN_INTERACTIVE = 15
  const val SCREEN_NON_INTERACTIVE = 16
  const val KEYGUARD_SHOWN = 17
  const val KEYGUARD_HIDDEN = 18
}

/**
 * Milliseconds that apps were in the foreground between `from` and `to`
 * (AGENTS.md §6.5): time behind the lock screen or with the screen off does
 * not count, and neither do `excluded` packages (launcher, System UI,
 * unplugd itself). Pass events from a bit before `from` so an app that was
 * already open when the window started is counted from `from`.
 */
fun screenTimeMillis(events: List<UsageEvent>, from: Long, to: Long, excluded: Set<String>): Long {
  var total = 0L
  var foreground: String? = null
  var since: Long? = null
  // Two separate states: the screen can come back on without the lock
  // screen (within the lock delay, Smart Lock), and then only
  // SCREEN_INTERACTIVE says counting resumes.
  var screenOff = false
  var keyguard = false

  fun close(at: Long) {
    val start = since ?: return
    val end = minOf(at, to)
    val begin = maxOf(start, from)
    if (end > begin) total += end - begin
    since = null
  }

  fun openIfCounted(at: Long) {
    val app = foreground
    if (since == null && app != null && !screenOff && !keyguard && app !in excluded) since = at
  }

  for (event in events.sortedBy { it.time }) {
    if (event.time >= to) break
    when (event.type) {
      EventType.ACTIVITY_RESUMED -> {
        close(event.time)
        foreground = event.packageName
        openIfCounted(event.time)
      }
      EventType.ACTIVITY_PAUSED -> if (event.packageName == foreground) {
        close(event.time)
        foreground = null
      }
      EventType.SCREEN_NON_INTERACTIVE -> {
        close(event.time)
        screenOff = true
      }
      EventType.KEYGUARD_SHOWN -> {
        close(event.time)
        keyguard = true
      }
      EventType.SCREEN_INTERACTIVE -> {
        screenOff = false
        openIfCounted(event.time)
      }
      EventType.KEYGUARD_HIDDEN -> {
        keyguard = false
        screenOff = false
        openIfCounted(event.time)
      }
    }
  }
  close(to)
  return total
}
