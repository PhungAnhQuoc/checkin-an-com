const DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1587751509381091423/XbbqrWfOL4CJsla76VT57LxCd68QRCZJCuVGYQhXuWcUzppchlogTydH7GtUFyfts1FH";
const STORAGE_KEY = "meal_tracker_v3";

const meals = ["Sáng", "Trưa", "Tối"];
let currentMeal = "Sáng";
let lastFailedJob = null;

const mealTabs = document.getElementById("mealTabs");
const statusText = document.getElementById("statusText");
const statusBadge = document.getElementById("statusBadge");
const noteInput = document.getElementById("noteInput");
const previewImg = document.getElementById("previewImg");
const cameraInput = document.getElementById("cameraInput");
const primaryBtn = document.getElementById("primaryBtn");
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

function formatHM(date = new Date()) {
  return date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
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
    const doneCount = meals.filter((m) => dayMeals[m]?.checkoutAt).length;
    if (doneCount === meals.length) {
      streak++;
    } else if (i === 0) {
      continue;
    } else {
      break;
    }
  }
  return streak;
}

async function compressImage(file, maxWidth = 1024, quality = 0.8) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob || file),
      "image/jpeg",
      quality
    );
  });
}

async function postWebhook({ content, blob = null, filename = "meal.jpg" }) {
  if (!DISCORD_WEBHOOK_URL || DISCORD_WEBHOOK_URL.includes("DAN_WEBHOOK")) {
    msgBox.textContent = "Chưa gắn Discord Webhook URL trong app.js.";
    return false;
  }

  try {
    let res;
    if (blob) {
      const form = new FormData();
      form.append("payload_json", JSON.stringify({ content }));
      form.append("file", blob, filename);
      res = await fetch(DISCORD_WEBHOOK_URL, { method: "POST", body: form });
    } else {
      res = await fetch(DISCORD_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content })
      });
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    lastFailedJob = null;
    retryBtn.classList.remove("show");
    return true;
  } catch {
    lastFailedJob = { content, blob, filename };
    retryBtn.classList.add("show");
    msgBox.textContent = "Gửi Discord lỗi — bấm 'Gửi lại lên Discord'.";
    return false;
  }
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
    const entry = dayData[meal];
    btn.classList.toggle("active", meal === currentMeal);
    btn.classList.toggle("eating", Boolean(entry?.checkinAt && !entry?.checkoutAt));
    btn.classList.toggle("done", Boolean(entry?.checkoutAt));
  });

  const entry = dayData[currentMeal];
  if (!entry?.checkinAt) {
    statusText.textContent = `Bữa ${currentMeal}: Chưa check-in`;
    statusBadge.textContent = "Pending";
    statusBadge.className = "badge";
    primaryBtn.textContent = "Chụp Check-in Camera Sau";
    primaryBtn.className = "btn btn-primary";
  } else if (!entry.checkoutAt) {
    statusText.textContent = `Bữa ${currentMeal}: Đang ăn (từ ${entry.checkinTime})`;
    statusBadge.textContent = "Eating";
    statusBadge.className = "badge eating";
    primaryBtn.textContent = "Check-out (Đã ăn xong)";
    primaryBtn.className = "btn btn-checkout";
  } else {
    statusText.textContent = `Bữa ${currentMeal}: Xong (${entry.checkinTime} → ${entry.checkoutTime}, ${entry.minutes} phút)`;
    statusBadge.textContent = "Done";
    statusBadge.className = "badge done";
    primaryBtn.textContent = "Chụp Check-in Lại";
    primaryBtn.className = "btn btn-primary";
  }

  const items = meals
    .filter((m) => dayData[m]?.checkinAt)
    .map((m) => {
      const e = dayData[m];
      const notePart = e.note ? ` · ${e.note}` : "";
      const timePart = e.checkoutAt
        ? `${e.checkinTime}–${e.checkoutTime} (${e.minutes}p)`
        : `từ ${e.checkinTime}`;
      return `<div class="log-item"><span><strong>${m}</strong>${notePart}</span><span>${timePart}</span></div>`;
    });

  logList.innerHTML = items.length
    ? items.join("")
    : `<div class="log-item" style="color:var(--muted);">Chưa có bữa nào được ghi.</div>`;
}

mealTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".meal-btn");
  if (!btn) return;
  currentMeal = btn.dataset.meal;
  msgBox.textContent = "";
  render();
});

primaryBtn.addEventListener("click", async () => {
  const key = todayKey();
  const state = loadState();
  const entry = state.days[key]?.[currentMeal];

  if (entry?.checkinAt && !entry?.checkoutAt) {
    const now = new Date();
    const minutes = Math.max(1, Math.round((now.getTime() - entry.checkinAt) / 60000));
    entry.checkoutAt = now.getTime();
    entry.checkoutTime = formatHM(now);
    entry.minutes = minutes;
    saveState(state);
    render();

    const content = `✅ **Check-out bữa ${currentMeal}** (${entry.checkoutTime}) — ăn hết **${minutes} phút**.`;
    const ok = await postWebhook({ content });
    if (ok) msgBox.textContent = `Đã check-out bữa ${currentMeal} (${minutes} phút).`;
    return;
  }

  cameraInput.click();
});

cameraInput.addEventListener("change", async () => {
  const file = cameraInput.files?.[0];
  if (!file) return;

  previewImg.src = URL.createObjectURL(file);
  previewImg.classList.add("show");

  msgBox.textContent = "Đang nén ảnh và gửi check-in...";
  const compressed = await compressImage(file);

  const meal = currentMeal;
  const note = noteInput.value.trim();
  const now = new Date();
  const checkinTime = formatHM(now);

  const state = loadState();
  const key = todayKey();
  state.days[key] = state.days[key] || {};
  state.days[key][meal] = {
    checkinAt: now.getTime(),
    checkinTime,
    checkoutAt: null,
    checkoutTime: null,
    minutes: null,
    note
  };
  saveState(state);

  noteInput.value = "";
  render();

  const content = `🍽️ **Check-in bữa ${meal}** (${checkinTime})${note ? `\n> ${note}` : ""}`;
  const ok = await postWebhook({ content, blob: compressed, filename: `meal-${Date.now()}.jpg` });
  if (ok) msgBox.textContent = `Đã gửi check-in bữa ${meal}. Nhớ bấm Check-out khi ăn xong!`;
});

retryBtn.addEventListener("click", async () => {
  if (!lastFailedJob) return;
  const ok = await postWebhook(lastFailedJob);
  if (ok) msgBox.textContent = "Đã gửi lại thành công lên Discord.";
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
