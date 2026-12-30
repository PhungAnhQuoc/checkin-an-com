const DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1587751509381091423/XbbqrWfOL4CJsla76VT57LxCd68QRCZJCuVGYQhXuWcUzppchlogTydH7GtUFyfts1FH";
const STORAGE_KEY = "meal_tracker_v2";

const meals = ["Sáng", "Trưa", "Tối"];
let currentMeal = "Sáng";
let lastFailedPayload = null;

const mealTabs = document.getElementById("mealTabs");
const statusText = document.getElementById("statusText");
const statusBadge = document.getElementById("statusBadge");
const noteInput = document.getElementById("noteInput");
const previewImg = document.getElementById("previewImg");
const cameraInput = document.getElementById("cameraInput");
const captureBtn = document.getElementById("captureBtn");
const retryBtn = document.getElementById("retryBtn");
const msgBox = document.getElementById("msgBox");
const logList = document.getElementById("logList");
const todayLabel = document.getElementById("todayLabel");
const streakBadge = document.getElementById("streakBadge");
const resetTodayBtn = document.getElementById("resetTodayBtn");

function todayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { days: {} };
  } catch {
    return { days: {} };
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function calcStreak(days) {
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const key = todayKey(-i);
    const dayMeals = days[key] || {};
    const count = meals.filter((m) => dayMeals[m]).length;
    if (count === meals.length) {
      streak++;
    } else if (i === 0) {
      continue;
    } else {
      break;
    }
  }
  return streak;
}

function render() {
  const key = todayKey();
  const state = loadState();
  const dayData = state.days[key] || {};

  todayLabel.textContent = new Date().toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit"
  });
  streakBadge.textContent = `${calcStreak(state.days)} ngày đủ bữa`;

  [...mealTabs.querySelectorAll(".meal-btn")].forEach((btn) => {
    const meal = btn.dataset.meal;
    btn.classList.toggle("active", meal === currentMeal);
    btn.classList.toggle("done", Boolean(dayData[meal]));
  });

  const entry = dayData[currentMeal];
  if (entry) {
    statusText.textContent = `Bữa ${currentMeal}: Đã check-in lúc ${entry.time}`;
    statusBadge.textContent = "Xong";
    statusBadge.classList.add("done");
  } else {
    statusText.textContent = `Bữa ${currentMeal}: Chưa check-in`;
    statusBadge.textContent = "Pending";
    statusBadge.classList.remove("done");
  }

  const items = meals
    .filter((m) => dayData[m])
    .map((m) => {
      const e = dayData[m];
      const notePart = e.note ? ` · ${e.note}` : "";
      return `<div class="log-item"><span><strong>${m}</strong>${notePart}</span><span>${e.time}</span></div>`;
    });

  logList.innerHTML = items.length
    ? items.join("")
    : `<div class="log-item" style="color:var(--muted);">Chưa có bữa nào được ghi.</div>`;
}

async function sendToDiscord(file, meal, note) {
  if (!DISCORD_WEBHOOK_URL || DISCORD_WEBHOOK_URL.includes("DAN_WEBHOOK")) {
    msgBox.textContent = "Chưa gắn Discord Webhook URL trong app.js.";
    return false;
  }

  const form = new FormData();
  const nowStr = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  const content = `🍽️ **Check-in bữa ${meal}** (${nowStr})${note ? `\n> ${note}` : ""}`;
  form.append("payload_json", JSON.stringify({ content }));
  form.append("file", file, `meal-${Date.now()}.jpg`);

  try {
    const res = await fetch(DISCORD_WEBHOOK_URL, { method: "POST", body: form });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    lastFailedPayload = null;
    retryBtn.classList.remove("show");
    msgBox.textContent = `Đã gửi check-in bữa ${meal} lên Discord.`;
    return true;
  } catch {
    lastFailedPayload = { file, meal, note };
    retryBtn.classList.add("show");
    msgBox.textContent = "Gửi Discord lỗi — đã lưu tạm, bấm 'Gửi lại lên Discord'.";
    return false;
  }
}

mealTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".meal-btn");
  if (!btn) return;
  currentMeal = btn.dataset.meal;
  msgBox.textContent = "";
  render();
});

captureBtn.addEventListener("click", () => cameraInput.click());

cameraInput.addEventListener("change", async () => {
  const file = cameraInput.files?.[0];
  if (!file) return;

  const url = URL.createObjectURL(file);
  previewImg.src = url;
  previewImg.classList.add("show");

  const meal = currentMeal;
  const note = noteInput.value.trim();
  const time = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

  const state = loadState();
  const key = todayKey();
  state.days[key] = state.days[key] || {};
  state.days[key][meal] = { time, note };
  saveState(state);

  noteInput.value = "";
  render();
  await sendToDiscord(file, meal, note);
});

retryBtn.addEventListener("click", async () => {
  if (!lastFailedPayload) return;
  const { file, meal, note } = lastFailedPayload;
  await sendToDiscord(file, meal, note);
});

resetTodayBtn.addEventListener("click", () => {
  const state = loadState();
  delete state.days[todayKey()];
  saveState(state);
  previewImg.classList.remove("show");
  msgBox.textContent = "Đã reset lịch sử hôm nay.";
  render();
});

render();
