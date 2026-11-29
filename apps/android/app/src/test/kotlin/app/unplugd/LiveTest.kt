package app.unplugd

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LiveTest {
  private val start = 1_700_000_000L
  private val free = ChallengeSchedule(start, days = 3, free = true)
  private val startMs = start * 1000

  @Test
  fun `sends new minutes, a new day, and unchanged minutes once they get old`() {
    val now = startMs + 3_600_000
    val last = LiveSent(day = 0, minutes = 12, at = now - 60_000)
    assertTrue(shouldSendLive(null, 0, 12, now))
    assertFalse(shouldSendLive(last, 0, 12, now))
    assertTrue(shouldSendLive(last, 0, 13, now))
    assertTrue(shouldSendLive(last, 1, 12, now))
    assertTrue(shouldSendLive(last.copy(at = now - LIVE_RESEND_MILLIS), 0, 12, now))
  }

  @Test
  fun `a full day sends every 3 minutes, a demo day a third of a day, never under a minute`() {
    assertEquals(3 * 60_000L, liveInterval(free))
    assertEquals(3 * 60_000L, liveInterval(free.copy(daySeconds = 600)))
    assertEquals(100_000L, liveInterval(free.copy(daySeconds = 300)))
    assertEquals(60_000L, liveInterval(free.copy(daySeconds = 120)))
  }

  @Test
  fun `the chain runs while a free challenge runs or is still to start`() {
    assertEquals(3 * 60_000L, nextLiveDelay(listOf(free), startMs + 1000))
    // A demo day wins over a full one.
    assertEquals(100_000L, nextLiveDelay(listOf(free, free.copy(daySeconds = 300)), startMs + 1000))
    // Before the start: wait for it, at least a minute.
    assertEquals(600_000L, nextLiveDelay(listOf(free), startMs - 600_000))
    assertEquals(60_000L, nextLiveDelay(listOf(free), startMs - 5_000))
  }

  @Test
  fun `the chain stops without a running free challenge`() {
    assertNull(nextLiveDelay(emptyList(), startMs))
    assertNull(nextLiveDelay(listOf(free.copy(free = false)), startMs + 1000))
    assertNull(nextLiveDelay(listOf(free), startMs + 3 * DAY_MILLIS))
    assertNull(nextLiveDelay(listOf(free.copy(settled = true)), startMs + 1000))
  }
}
