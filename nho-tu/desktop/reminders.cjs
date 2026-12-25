// Pure reminder rules. Study times are 'HH:MM' on the machine clock.
const MAX_STUDY_TIMES = 6;
const DEFAULT_STUDY_TIMES = Object.freeze(['20:00']);

/** Sorted unique times, or null when the list cannot be accepted. */
function normalizeTimes(value) {
  if (!Array.isArray(value) || !value.every(time => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time))) return null;
  const times = [...new Set(value)].sort();
  return times.length > MAX_STUDY_TIMES ? null : times;
}

function slotOn(now, time, dayOffset = 0) {
  const [hours, minutes] = time.split(':').map(Number);
  const day = new Date(now);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + dayOffset, hours, minutes).getTime();
}

/** Latest of today's slots not handled yet. Slots from earlier days are never replayed. */
function dueSlot(times, lastSlotAt, now) {
  const passed = times.map(time => slotOn(now, time)).filter(slot => slot > lastSlotAt && slot <= now);
  return passed.length ? Math.max(...passed) : null;
}

function nextSlot(times, now) {
  const upcoming = [0, 1].flatMap(offset => times.map(time => slotOn(now, time, offset))).filter(slot => slot > now);
  return upcoming.length ? Math.min(...upcoming) : null;
}

/** End of "pause until tomorrow": tomorrow's first study time, 08:00 when none is set. */
function tomorrowResume(times, now) {
  return slotOn(now, times[0] ?? '08:00', 1);
}

function reminderText(newCount, dueCount) {
  const parts = [];
  if (newCount > 0) parts.push(newCount + ' từ mới');
  if (dueCount > 0) parts.push(dueCount + ' thẻ cần ôn');
  return parts.length ? 'Hôm nay còn ' + parts.join(' và ') + '.' : null;
}

module.exports = { MAX_STUDY_TIMES, DEFAULT_STUDY_TIMES, normalizeTimes, dueSlot, nextSlot, tomorrowResume, reminderText };
