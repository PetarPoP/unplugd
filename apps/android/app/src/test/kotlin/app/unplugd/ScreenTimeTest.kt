package app.unplugd

import app.unplugd.EventType.ACTIVITY_PAUSED
import app.unplugd.EventType.ACTIVITY_RESUMED
import app.unplugd.EventType.KEYGUARD_HIDDEN
import app.unplugd.EventType.KEYGUARD_SHOWN
import app.unplugd.EventType.SCREEN_INTERACTIVE
import app.unplugd.EventType.SCREEN_NON_INTERACTIVE
import org.junit.Assert.assertEquals
import org.junit.Test

class ScreenTimeTest {
  private val min = 60_000L
  private val launcher = "com.sec.android.app.launcher"
  private val excluded = setOf(launcher, "com.android.systemui", "app.unplugd")

  private fun ev(atMin: Long, type: Int, pkg: String = "") = UsageEvent(atMin * min, type, pkg)
  private fun minutes(events: List<UsageEvent>, fromMin: Long = 0, toMin: Long = 1440) =
    screenTimeMillis(events, fromMin * min, toMin * min, excluded) / min

  @Test
  fun `counts foreground time of apps`() {
    val events = listOf(
      ev(10, ACTIVITY_RESUMED, "chat"), ev(40, ACTIVITY_PAUSED, "chat"),
      ev(40, ACTIVITY_RESUMED, "video"), ev(100, ACTIVITY_PAUSED, "video"),
    )
    assertEquals(90, minutes(events))
  }

  @Test
  fun `skips the launcher and unplugd itself`() {
    val events = listOf(
      ev(0, ACTIVITY_RESUMED, launcher), ev(30, ACTIVITY_PAUSED, launcher),
      ev(30, ACTIVITY_RESUMED, "app.unplugd"), ev(45, ACTIVITY_PAUSED, "app.unplugd"),
      ev(45, ACTIVITY_RESUMED, "chat"), ev(50, ACTIVITY_PAUSED, "chat"),
    )
    assertEquals(5, minutes(events))
  }

  @Test
  fun `stops counting behind the lock screen and with the screen off`() {
    val events = listOf(
      ev(0, ACTIVITY_RESUMED, "video"),
      ev(20, KEYGUARD_SHOWN), ev(50, KEYGUARD_HIDDEN),
      ev(60, SCREEN_NON_INTERACTIVE), ev(90, KEYGUARD_HIDDEN),
      ev(100, ACTIVITY_PAUSED, "video"),
    )
    assertEquals(20 + 10 + 10, minutes(events))
  }

  @Test
  fun `counting resumes when the screen comes back on without the lock screen`() {
    val events = listOf(
      ev(0, ACTIVITY_RESUMED, "video"),
      ev(10, SCREEN_NON_INTERACTIVE), ev(15, SCREEN_INTERACTIVE),
      ev(40, ACTIVITY_PAUSED, "video"),
    )
    assertEquals(10 + 25, minutes(events))
  }

  @Test
  fun `the screen on behind the lock screen does not count`() {
    val events = listOf(
      ev(0, ACTIVITY_RESUMED, "video"),
      ev(10, SCREEN_NON_INTERACTIVE), ev(12, KEYGUARD_SHOWN),
      ev(30, SCREEN_INTERACTIVE), ev(35, KEYGUARD_HIDDEN),
      ev(45, ACTIVITY_PAUSED, "video"),
    )
    assertEquals(10 + 10, minutes(events))
  }

  @Test
  fun `clips to the day window`() {
    // Opened before the day started, closed after it ended.
    val events = listOf(ev(-30, ACTIVITY_RESUMED, "chat"), ev(1500, ACTIVITY_PAUSED, "chat"))
    assertEquals(1440, minutes(events))
    assertEquals(30, minutes(events, fromMin = 0, toMin = 30))
  }

  @Test
  fun `an app still open at the end counts until the end`() {
    assertEquals(40, minutes(listOf(ev(1400, ACTIVITY_RESUMED, "chat"))))
  }

  @Test
  fun `a pause from another app does not end the foreground app`() {
    val events = listOf(
      ev(0, ACTIVITY_RESUMED, "chat"), ev(5, ACTIVITY_PAUSED, "other"), ev(10, ACTIVITY_PAUSED, "chat"),
    )
    assertEquals(10, minutes(events))
  }
}
