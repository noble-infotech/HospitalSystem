// Run every minute by a cron job:  node scripts/remind.mjs https://your-domain.com YOUR_CRON_SECRET
const [site, secret] = process.argv.slice(2);
if (!site || !secret) {
  console.error("Usage: node scripts/remind.mjs <site address> <CRON_SECRET>");
  process.exit(1);
}
const response = await fetch(new URL("/api/reminders/run", site), {
  headers: { "x-cron-secret": secret },
  signal: AbortSignal.timeout(60000),
});
if (!response.ok) {
  console.error(`Reminder check failed: ${response.status}`);
  process.exit(1);
}
