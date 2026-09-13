/**
 * Powerball Winner Alerts — Backend Server
 * Pick 5 numbers (1-69) + Powerball (1-26)
 * Optional Power Play add-on: multiplies non-jackpot prizes by the drawing's 2x/3x/4x/5x/10x multiplier
 * Draws: Monday, Wednesday & Saturday at 11 PM ET
 *
 * FIX (this version): checkTicket already expected ticket.powerball, but the client never sent
 * it, so pbMatch was always false and real Powerball-match tiers could never fire. That's fixed
 * app-side. This version also adds Power Play support.
 *
 * NOTE on the Power Play multiplier value: the drawing's Power Play number is announced once per
 * drawing (same for every Power Play player that draw), not chosen by the player. I could not
 * independently confirm the exact field name powerball.com's internal recent-numbers endpoint
 * uses for it, so this fetch checks several plausible field names and falls back to NOT applying
 * a multiplier (Power Play tickets are scored at base value) if none are found, logging a warning
 * so it's visible in Railway logs. Worth verifying against a real drawing once deployed — check
 * the logged raw response shape if you see the warning fire.
 */

const express = require("express");
const twilio = require("twilio");
const cron = require("node-cron");
const axios = require("axios");
const fs = require("fs");

const app = express();
app.use(express.json());

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_FROM_NUMBER = process.env.TWILIO_FROM_NUMBER;

console.log("TWILIO_ACCOUNT_SID:", TWILIO_ACCOUNT_SID ? "SET" : "MISSING");
console.log("TWILIO_AUTH_TOKEN:", TWILIO_AUTH_TOKEN ? "SET" : "MISSING");
console.log("TWILIO_FROM_NUMBER:", TWILIO_FROM_NUMBER ? "SET" : "MISSING");

const client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
const DB_FILE = "./users.json";

function loadUsers() {
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, "{}");
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function saveUsers(users) {
  fs.writeFileSync(DB_FILE, JSON.stringify(users, null, 2));
}

// Official Powerball prize matrix (base + Power Play columns).
// Match 5 (no PB) with Power Play is always a flat $2,000,000 regardless of the drawn
// multiplier — the one exception to straight base x multiplier math. Keep in sync with App.js.
const PRIZE_TIERS = [
  { white: 5, pb: true,  jackpot: true },
  { white: 5, pb: false, base: 1000000, flatPP: 2000000 },
  { white: 4, pb: true,  base: 50000,  m2: 100000, m3: 150000, m4: 200000, m5: 250000, m10: 500000 },
  { white: 4, pb: false, base: 100,    m2: 200,    m3: 300,    m4: 400,    m5: 500,    m10: 1000 },
  { white: 3, pb: true,  base: 100,    m2: 200,    m3: 300,    m4: 400,    m5: 500,    m10: 1000 },
  { white: 3, pb: false, base: 7,      m2: 14,     m3: 21,     m4: 28,     m5: 35,     m10: 70 },
  { white: 2, pb: true,  base: 7,      m2: 14,     m3: 21,     m4: 28,     m5: 35,     m10: 70 },
  { white: 1, pb: true,  base: 4,      m2: 8,      m3: 12,     m4: 16,     m5: 20,     m10: 40 },
  { white: 0, pb: true,  base: 4,      m2: 8,      m3: 12,     m4: 16,     m5: 20,     m10: 40 },
];

function checkTicket(ticket, draw) {
  const matched = ticket.numbers.filter(n => draw.numbers.includes(n)).length;
  const pbMatch = ticket.powerball === draw.powerball;
  const tier = PRIZE_TIERS.find(t => t.white === matched && t.pb === pbMatch);
  if (!tier) return { matched, pbMatch, prize: 0 };
  if (tier.jackpot) return { matched, pbMatch, prize: "JACKPOT" };
  if (!ticket.powerPlay) return { matched, pbMatch, prize: tier.base };
  if (tier.flatPP) return { matched, pbMatch, prize: tier.flatPP };
  if (!draw.powerPlayMultiplier) return { matched, pbMatch, prize: tier.base }; // multiplier unknown this draw — fall back to base
  const key = `m${draw.powerPlayMultiplier}`;
  return { matched, pbMatch, prize: tier[key] || tier.base };
}

function extractPowerPlayMultiplier(data) {
  // Try several plausible field names/shapes before giving up.
  const candidates = [
    data.multiplier, data.field3, data.powerPlay, data.power_play,
    data.PowerPlay, data.multiplierNumber,
  ];
  for (const c of candidates) {
    const n = parseInt(c, 10);
    if ([2, 3, 4, 5, 10].includes(n)) return n;
  }
  return null;
}

async function fetchLatestDrawing() {
  try {
    const url = "https://www.powerball.com/api/v1/numbers/powerball/recent?count=1";
    const res = await axios.get(url, { timeout: 10000 });
    const data = res.data[0];
    const nums = data.field1.split(",").map(Number);
    const pb = parseInt(data.field2);
    const powerPlayMultiplier = extractPowerPlayMultiplier(data);
    if (powerPlayMultiplier === null) {
      console.warn("Could not find a Power Play multiplier field on the powerball.com response. Power Play tickets will be scored at base value this run. Raw fields:", Object.keys(data));
    }
    return { numbers: nums, powerball: pb, date: data.draw_date, powerPlayMultiplier };
  } catch (err) {
    console.error("Could not fetch Powerball results:", err.message);
    throw err;
  }
}

function buildWinMessage(draw, ticketResults, totalWon, hasJackpot) {
  const winningNums = draw.numbers.join("-") + " PB:" + draw.powerball
    + (draw.powerPlayMultiplier ? ` (Power Play: ${draw.powerPlayMultiplier}x)` : "");
  const lines = ticketResults
    .map((r, i) => {
      if (!r.prize) return null;
      if (r.prize === "JACKPOT") return `  Ticket ${i+1}: JACKPOT WINNER!`;
      return `  Ticket ${i+1}: +$${r.prize.toLocaleString()} (${r.matched} matched${r.pbMatch ? " + PB" : ""})`;
    })
    .filter(Boolean);
  const summary = hasJackpot
    ? "YOU HIT THE JACKPOT! Contact Powerball immediately!"
    : `Total: $${totalWon.toLocaleString()}`;
  return [
    `YOU WON! Powerball — ${draw.date}`,
    `Winning: ${winningNums}`,
    ``,
    lines.join("\n"),
    ``,
    summary,
    `Check your tickets to claim your prize!`,
  ].join("\n");
}

async function sendSms(toPhone, message) {
  return client.messages.create({
    body: message,
    from: TWILIO_FROM_NUMBER,
    to: `+1${toPhone}`,
  });
}

async function checkAllUsersAndNotify() {
  console.log(`\n[${new Date().toLocaleString()}] Checking Powerball results...`);
  let draw;
  try {
    draw = await fetchLatestDrawing();
    console.log(`Draw: ${draw.numbers.join("-")} PB:${draw.powerball} (${draw.date}) PowerPlay:${draw.powerPlayMultiplier || "unknown"}`);
  } catch (err) {
    console.error("Could not fetch results:", err.message);
    return;
  }
  const users = loadUsers();
  const phones = Object.keys(users);
  console.log(`Checking ${phones.length} registered users...`);
  let winnersCount = 0;
  for (const phone of phones) {
    const user = users[phone];
    if (!user.active) continue;
    const ticketResults = user.tickets.map(t => checkTicket(t, draw));
    const totalWon = ticketResults.reduce((s, r) => {
      if (!r.prize || r.prize === "JACKPOT") return s;
      return s + r.prize;
    }, 0);
    const hasJackpot = ticketResults.some(r => r.prize === "JACKPOT");
    if (totalWon > 0 || hasJackpot) {
      try {
        const message = buildWinMessage(draw, ticketResults, totalWon, hasJackpot);
        await sendSms(phone, message);
        console.log(`Texted winner: ***${phone.slice(-4)}`);
        winnersCount++;
      } catch (err) {
        console.error(`Failed to text ${phone.slice(-4)}:`, err.message);
      }
    }
  }
  console.log(`Done. ${winnersCount} winner(s) notified.`);
}

cron.schedule("0 23 * * 1,3,6", checkAllUsersAndNotify, {
  timezone: "America/New_York"
});

app.post("/register", (req, res) => {
  const { phone, tickets } = req.body;
  if (!phone || !tickets || !Array.isArray(tickets)) {
    return res.status(400).json({ error: "Phone and tickets are required." });
  }
  const users = loadUsers();
  users[phone] = { tickets, registeredAt: new Date().toISOString(), active: true };
  saveUsers(users);
  console.log(`New user: ***${phone.slice(-4)} with ${tickets.length} ticket(s)`);
  res.json({ success: true, message: "Registered! You'll be texted only when you win." });
});

app.post("/update-tickets", (req, res) => {
  const { phone, tickets } = req.body;
  if (!phone || !tickets) {
    return res.status(400).json({ error: "Phone and tickets are required." });
  }
  const users = loadUsers();
  if (!users[phone]) {
    return res.status(404).json({ error: "Phone not registered." });
  }
  users[phone].tickets = tickets;
  users[phone].updatedAt = new Date().toISOString();
  saveUsers(users);
  res.json({ success: true, message: "Tickets updated!" });
});

app.post("/cancel", (req, res) => {
  const { phone } = req.body;
  const users = loadUsers();
  if (users[phone]) {
    users[phone].active = false;
    saveUsers(users);
  }
  res.json({ success: true });
});

app.get("/check-now", async (req, res) => {
  res.json({ status: "Checking Powerball results now!" });
  await checkAllUsersAndNotify();
});

app.get("/stats", (req, res) => {
  const users = loadUsers();
  const active = Object.values(users).filter(u => u.active).length;

  // Apple's Small Business Program was submitted 2026-09-12.
  // Approval + the 15% rate typically take effect on Apple's next fiscal
  // period boundary after approval — update this date once you get the
  // approval email, then the calc below switches automatically.
  const APPLE_SMALL_BIZ_EFFECTIVE_DATE = null; // e.g. new Date("2026-10-01") once approved
  const APPLE_RATE = (APPLE_SMALL_BIZ_EFFECTIVE_DATE && new Date() >= APPLE_SMALL_BIZ_EFFECTIVE_DATE)
    ? 0.15
    : 0.30;
  const netPerUser = 2.99 * (1 - APPLE_RATE);

  res.json({
    totalUsers: Object.keys(users).length,
    activeSubscribers: active,
    estimatedAnnualRevenue: `$${(active * netPerUser).toFixed(2)}`,
  });
});

app.get("/privacy", (req, res) => {
  const path = require("path");
  res.sendFile(path.join(__dirname, "privacy.html"));
});

app.get("/health", (req, res) => {
  res.json({ status: "running", schedule: "Mon, Wed & Sat at 11 PM ET" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Powerball Winner Alerts server running on port ${PORT}`);
  console.log("Schedule: Monday, Wednesday & Saturday at 11 PM Eastern");
});
