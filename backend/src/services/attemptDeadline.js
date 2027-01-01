function calculateAttemptDeadline(startedAt, exam, defaultDurationMinutes = 60) {
  const startMs = new Date(startedAt).getTime();
  const durationMinutes = Number(exam?.durationMinutes) > 0 ? Number(exam.durationMinutes) : defaultDurationMinutes;
  const durationMs = durationMinutes * 60 * 1000;
  const maxEndByDuration = startMs + durationMs;

  let closesAtMs = Infinity;
  if (exam?.closesAt) {
    const parsedClosesAt = new Date(exam.closesAt).getTime();
    if (Number.isFinite(parsedClosesAt)) closesAtMs = parsedClosesAt;
  } else if (exam?.scheduledAt) {
    const parsedScheduledAt = new Date(exam.scheduledAt).getTime();
    if (Number.isFinite(parsedScheduledAt)) closesAtMs = parsedScheduledAt + durationMs;
  }

  const effectiveEndMs = Math.min(maxEndByDuration, closesAtMs);
  return new Date(effectiveEndMs);
}

module.exports = { calculateAttemptDeadline };
