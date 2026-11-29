package app.unplugd

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WebAppPathTest {
  private val device = "9Xraswx9bNSiSNKxz8uwQ4BYMoL5p8ykUZELDxZeqdmQ"

  @Test
  fun `an unlinked phone opens the link page with its device`() {
    assertEquals("/link-device?device=$device&tracked=", webAppPath(device, emptyList(), rejected = false))
    assertEquals("/link-device?device=$device&rejected=1&tracked=", webAppPath(device, emptyList(), rejected = true))
  }

  @Test
  fun `a linked phone opens home with what it tracks`() {
    assertEquals("/home?tracked=A1,B2", webAppPath(null, listOf("A1", "B2"), rejected = false))
  }

  @Test
  fun `home gets today's minutes after the page asked for them`() {
    val today = TodayMinutes(from = 1_800_000_000, minutes = 47, at = 1_800_003_600)
    assertEquals(
      "/home?tracked=A1&today=1800000000:47:1800003600",
      webAppPath(null, listOf("A1"), rejected = false, today = today),
    )
    // Without events from before `from`, the page still gets an answer, with no minutes.
    assertEquals(
      "/home?tracked=A1&today=1800000000::1800003600",
      webAppPath(null, listOf("A1"), rejected = false, today = today.copy(minutes = null)),
    )
    // The link page never gets them.
    assertEquals("/link-device?device=$device&tracked=", webAppPath(device, emptyList(), rejected = false, today = today))
  }

  @Test
  fun `a tapped site link opens its page, linked or not`() {
    assertEquals("/j/ABC?tracked=A1", webAppPath(null, listOf("A1"), rejected = false, page = "/j/ABC"))
    assertEquals("/j/ABC?ref=x&tracked=", webAppPath(device, emptyList(), rejected = false, page = "/j/ABC?ref=x"))
  }

  @Test
  fun `the page may ask about a day start up to one day back`() {
    val now = 1_800_000_000_000L
    assertTrue(isTodayStart(now, now))
    assertTrue(isTodayStart(now - DAY_MILLIS, now))
    assertFalse(isTodayStart(now + 1, now))
    assertFalse(isTodayStart(now - DAY_MILLIS - 1, now))
  }
}
