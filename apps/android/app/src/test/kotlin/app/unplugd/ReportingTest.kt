package app.unplugd

import org.junit.Assert.assertEquals
import org.junit.Test

class ReportingTest {
  private val start = 1_700_000_000L
  private val challenge = TrackedChallenge("C", start, days = 14)
  private fun at(days: Double) = start * 1000 + (days * DAY_MILLIS).toLong()

  @Test
  fun `day windows follow the challenge start, like the program`() {
    assertEquals(start * 1000 until start * 1000 + DAY_MILLIS, dayWindowMillis(challenge, 0))
    assertEquals(at(3.0), dayWindowMillis(challenge, 3).first)
  }

  @Test
  fun `only finished days are reported`() {
    assertEquals(emptyList<Int>(), daysToReport(challenge, at(0.9)))
    assertEquals(listOf(0), daysToReport(challenge, at(1.0)))
    assertEquals(listOf(0, 1, 2), daysToReport(challenge, at(3.5)))
  }

  @Test
  fun `reported days and days older than the event history are skipped`() {
    assertEquals(listOf(2), daysToReport(challenge.copy(reported = setOf(0, 1)), at(3.5)))
    // At day 10, days 0-3 ended more than 6 days ago.
    assertEquals((4..9).toList(), daysToReport(challenge, at(10.5)))
  }

  @Test
  fun `nothing after the last day`() {
    assertEquals((10..13).toList(), daysToReport(challenge, at(16.0)))
  }

  @Test
  fun `responses map to the oracle contract`() {
    assertEquals(ReportOutcome.Sent, reportOutcome(200, null))
    assertEquals(ReportOutcome.Rejected, reportOutcome(400, null))
    assertEquals(ReportOutcome.Rejected, reportOutcome(401, null))
    assertEquals(ReportOutcome.RetryLater(3600), reportOutcome(503, "3600"))
    assertEquals(ReportOutcome.RetryLater(900), reportOutcome(503, null))
    assertEquals(ReportOutcome.RetryLater(900), reportOutcome(null, null))
  }
}
