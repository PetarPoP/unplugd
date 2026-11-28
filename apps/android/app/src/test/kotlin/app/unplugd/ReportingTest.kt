package app.unplugd

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

class ReportingTest {
  private val start = 1_700_000_000L
  private val schedule = ChallengeSchedule(start, days = 14)
  private fun at(days: Double) = start * 1000 + (days * DAY_MILLIS).toLong()

  @Test
  fun `day windows follow the challenge start, like the program`() {
    assertEquals(start * 1000 until start * 1000 + DAY_MILLIS, dayWindowMillis(schedule, 0))
    assertEquals(at(3.0), dayWindowMillis(schedule, 3).first)
  }

  @Test
  fun `only finished days are reported`() {
    assertEquals(emptyList<Int>(), daysToReport(schedule, emptySet(), at(0.9)))
    assertEquals(listOf(0), daysToReport(schedule, emptySet(), at(1.0)))
    assertEquals(listOf(0, 1, 2), daysToReport(schedule, emptySet(), at(3.5)))
  }

  @Test
  fun `reported days and days older than the event history are skipped`() {
    assertEquals(listOf(2), daysToReport(schedule, setOf(0, 1), at(3.5)))
    // At day 10, days 0-3 ended more than 6 days ago.
    assertEquals((4..9).toList(), daysToReport(schedule, emptySet(), at(10.5)))
  }

  @Test
  fun `nothing after the last day`() {
    assertEquals((10..13).toList(), daysToReport(schedule, emptySet(), at(16.0)))
  }

  @Test
  fun `reads start and days from a Challenge account`() {
    // Layout from programs/unplugd/idl/unplugd.json; discriminator from its `accounts`.
    val data = ByteBuffer.allocate(120).order(ByteOrder.LITTLE_ENDIAN).apply {
      put(byteArrayOf(119, -6, -95, 121, 119, 81, 22, -48))
      position(59)
      putShort(14)
      putLong(start)
    }.array()
    assertEquals(ChallengeSchedule(start, 14), parseChallengeSchedule(data))
  }

  @Test
  fun `other accounts are not read as a challenge`() {
    assertNull(parseChallengeSchedule(ByteArray(120)))
    assertNull(parseChallengeSchedule(ByteArray(10)))
  }

  @Test
  fun `responses map to the oracle contract`() {
    assertEquals(ReportOutcome.Sent, reportOutcome(200, null))
    assertEquals(ReportOutcome.Rejected, reportOutcome(400, null, """{"error":"invalid-body"}"""))
    assertEquals(ReportOutcome.Rejected, reportOutcome(401, null, """{"error":"bad-report-signature"}"""))
    assertEquals(ReportOutcome.LinkInvalid, reportOutcome(401, null, """{"error":"bad-link-signature"}"""))
    assertEquals(ReportOutcome.RetryLater(3600), reportOutcome(503, "3600"))
    assertEquals(ReportOutcome.RetryLater(900), reportOutcome(503, null))
    assertEquals(ReportOutcome.RetryLater(900), reportOutcome(null, null))
  }
}
