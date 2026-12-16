const BlogGeneration = require("../models/BlogGeneration");
const { getAutomationEnabled, istDayKey, runBlogGeneration } = require("./blogAutomationService");

let timer = null;
let tickRunning = false;

function getIstClock(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: process.env.BLOG_TIMEZONE || "Asia/Kolkata",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function scheduleTimes() {
  const raw = String(process.env.BLOG_SCHEDULE_TIMES || "09:00,14:00,19:00");
  return [...new Set(raw.split(",").map((item) => item.trim()).filter((item) => /^([01]\d|2[0-3]):[0-5]\d$/.test(item)))].sort();
}

async function tick() {
  if (tickRunning) return;
  tickRunning = true;
  try {
    if (!(await getAutomationEnabled())) return;
    const clock = getIstClock();
    const dayKey = istDayKey();
    const nowTime = `${clock.hour}:${clock.minute}`;
    for (const slot of scheduleTimes()) {
      if (slot > nowTime) continue;
      const idempotencyKey = `scheduled:${dayKey}:${slot}`;
      const existing = await BlogGeneration.findOne({ idempotencyKey }).lean();
      if (existing?.status === "published") continue;
      if (existing?.status === "running" && existing.leaseUntil && new Date(existing.leaseUntil) > new Date()) continue;
      if (existing?.attemptCount >= 3) continue;
      if (existing?.completedAt && Date.now() - new Date(existing.completedAt).getTime() < 5 * 60 * 1000) continue;
      const result = await runBlogGeneration({ trigger: "scheduled", slot, idempotencyKey, targetDay: dayKey });
      if (result.busy) return;
    }
  } catch (error) {
    console.error("[blog-automation] scheduler tick failed", error.message);
  } finally {
    tickRunning = false;
  }
}

function startBlogAutomationScheduler() {
  if (timer) return;
  console.info("[blog-automation] scheduler started", { timezone: process.env.BLOG_TIMEZONE || "Asia/Kolkata", schedule: scheduleTimes() });
  void tick();
  timer = setInterval(() => void tick(), 30 * 1000);
  timer.unref?.();
}

function stopBlogAutomationScheduler() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { startBlogAutomationScheduler, stopBlogAutomationScheduler, scheduleTimes, getIstClock, tick };
