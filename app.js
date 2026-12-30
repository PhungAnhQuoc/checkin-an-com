const DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1587751509381091423/XbbqrWfOL4CJsla76VT57LxCd68QRCZJCuVGYQhXuWcUzppchlogTydH7GtUFyfts1FH";
const STORAGE_KEY = "summeal_v1";

const meals = ["Sáng", "Trưa", "Tối"];
const quotes = [
  "Hôm nay nhớ ăn đúng giờ, chụp một tấm check-in cho mình yên tâm nha!",
  "Ăn no rồi mới có sức làm việc tiếp, đừng bỏ bữa đó.",
  "Dù bận tới đâu cũng dành 15–20 phút ăn cho tử tế nha."
];

let currentMeal = "Sáng";
let selectedDateKey = todayKey();
let lastFailedJob = null;

const viewHome = document.getElementById("viewHome");
const viewCalendar = document.getElementById("viewCalendar");
const fabCam = document.getElementById("fabCam");
const mealStrip = document.getElementById("mealStrip");
const stageMark = document.getElementById("stageMark");
const doodleFace = document.getElementById("doodleFace");
const promptQuote = document.getElementById("promptQuote");
const statusNote = document.getElementById("statusNote");
const previewImg = document.getElementById("previewImg");
const cameraInput = document.getElementById("cameraInput");
const noteInput = document.getElementById("noteInput");
const primaryBtn = document.getElementById("primaryBtn");
const retryBtn = document.getElementById("retryBtn");
const msgBox = document.getElementById("msgBox");
const coinPill = document.getElementById("coinPill");
const streakText = document.getElementById("streakText");
const monthDonePill = document.getElementById("monthDonePill");
const calDayBig = document.getElementById("calDayBig");
const calMonthLabel = document.getElementById("calMonthLabel");
const calGrid = document.getElementById("calGrid");
const dayDetail = document.getElementById("dayDetail");

function todayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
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

function totalCompletedMeals(days) {
  return Object.values(days).reduce(
    (sum, day) => sum + meals.filter((m) => day?.[m]?.checkoutAt).length,
    0
  );
}

async function compressImage(file, maxWidth = 1024, quality = 0.8) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b || file), "image/jpeg", quality));
}

async function postWebhook({ content, blob = null, filename = "meal.jpg" }) {
  if (!DISCORD_WEBHOOK_URL || DISCORD_WEBHOOK_URL.includes("DAN_WEBHOOK")) {
    msgBox.textContent = "Chưa gắn Discord Webhook URL trong app.js.";
    return false;
  }
  try {
    const res = blob
      ? await (() => {
          const form = new FormData();
          form.append("payload_json", JSON.stringify({ content }));
          form.append("file", blob, filename);
          return fetch(DISCORD_WEBHOOK_URL, { method: "POST", body: form });
        })()
      : await fetch(DISCORD_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content })
        });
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

function renderHome() {
  const state = loadState();
  const key = todayKey();
  const dayData = state.days[key] || {};

  coinPill.textContent = `✦ ${totalCompletedMeals(state.days)} bữa`;
  streakText.textContent = `${calcStreak(state.days)} ngày đủ bữa`;

  [...mealStrip.querySelectorAll(".meal-chip")].forEach((chip) => {
    const meal = chip.dataset.meal;
    const entry = dayData[meal];
    chip.classList.toggle("active", meal === currentMeal);
    chip.classList.toggle("eating", Boolean(entry?.checkinAt && !entry?.checkoutAt));
    chip.classList.toggle("done", Boolean(entry?.checkoutAt));
  });

  const entry = dayData[currentMeal];
  const qIdx = meals.indexOf(currentMeal);
  promptQuote.textContent = quotes[qIdx] || quotes[0];

  if (!entry?.checkinAt) {
    stageMark.textContent = "?";
    doodleFace.textContent = "• ‿ •";
    statusNote.textContent = `Bữa ${currentMeal} · Chưa check-in`;
    primaryBtn.textContent = "Chụp Check-in Camera Sau";
    primaryBtn.className = "btn-doodle";
  } else if (!entry.checkoutAt) {
    stageMark.textContent = "🍽";
    doodleFace.textContent = "◕ ◡ ◕";
    statusNote.textContent = `Bữa ${currentMeal} · Đang ăn từ ${entry.checkinTime}`;
    primaryBtn.textContent = "Check-out (Đã ăn xong)";
    primaryBtn.className = "btn-doodle checkout";
  } else {
    stageMark.textContent = "♥";
    doodleFace.textContent = "^ ◡ ^";
    statusNote.textContent = `Bữa ${currentMeal} · Xong (${entry.checkinTime}–${entry.checkoutTime}, ${entry.minutes}p)`;
    primaryBtn.textContent = "Chụp Check-in Lại";
    primaryBtn.className = "btn-doodle";
  }
}

function stickerForDay(dayData) {
  if (!dayData) return "";
  const done = meals.filter((m) => dayData[m]?.checkoutAt).length;
  if (done === 3) return "🍱";
  if (done === 2) return "🍙";
  if (done === 1) return "🥣";
  const eating = meals.some((m) => dayData[m]?.checkinAt && !dayData[m]?.checkoutAt);
  return eating ? "⏳" : "";
}

function renderCalendar() {
  const state = loadState();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = todayKey();
  const todayDayData = state.days[today] || {};
  const doneToday = meals.filter((m) => todayDayData[m]?.checkoutAt).length;

  monthDonePill.textContent = `${doneToday}/3 hôm nay`;
  calDayBig.textContent = String(now.getDate());
  calMonthLabel.textContent = now.toLocaleDateString("en-US", { month: "long" }).toUpperCase();

  const dows = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let html = dows.map((d) => `<div class="cal-dow">${d}</div>`).join("");
  for (let i = 0; i < firstDow; i++) html += `<div class="cal-cell empty"></div>`;

  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const sticker = stickerForDay(state.days[key]);
    const isToday = key === today ? "today" : "";
    html += `
      <div class="cal-cell ${isToday}" data-key="${key}">
        <span class="cal-num">${day}</span>
        <span class="sticker">${sticker}</span>
      </div>
    `;
  }
  calGrid.innerHTML = html;
  renderDayDetail(selectedDateKey);
}

function renderDayDetail(key) {
  const dayData = loadState().days[key] || {};
  const lines = meals.map((m) => {
    const e = dayData[m];
    if (!e?.checkinAt) return `<div>• <strong>${m}</strong>: chưa ghi</div>`;
    const note = e.note ? ` (${e.note})` : "";
    if (!e.checkoutAt) return `<div>• <strong>${m}</strong>: đang ăn từ ${e.checkinTime}${note}</div>`;
    return `<div>• <strong>${m}</strong>: ${e.checkinTime}–${e.checkoutTime} · ${e.minutes} phút${note}</div>`;
  });
  dayDetail.innerHTML = `<div style="font-weight:700;margin-bottom:6px;">Ngày ${key}</div>${lines.join("")}`;
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.view;
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b === btn));
    viewHome.classList.toggle("active", target === "viewHome");
    viewCalendar.classList.toggle("active", target === "viewCalendar");
    fabCam.classList.toggle("show", target === "viewCalendar");
    if (target === "viewCalendar") renderCalendar();
    else renderHome();
  });
});

fabCam.addEventListener("click", () => {
  document.querySelector('.nav-btn[data-view="viewHome"]').click();
  cameraInput.click();
});

mealStrip.addEventListener("click", (e) => {
  const chip = e.target.closest(".meal-chip");
  if (!chip) return;
  currentMeal = chip.dataset.meal;
  msgBox.textContent = "";
  renderHome();
});

calGrid.addEventListener("click", (e) => {
  const cell = e.target.closest(".cal-cell[data-key]");
  if (!cell) return;
  selectedDateKey = cell.dataset.key;
  renderDayDetail(selectedDateKey);
});

document.getElementById("jumpTodayBtn").addEventListener("click", () => {
  selectedDateKey = todayKey();
  renderDayDetail(selectedDateKey);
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
    renderHome();

    const ok = await postWebhook({
      content: `✅ **Check-out bữa ${currentMeal}** (${entry.checkoutTime}) — ăn hết **${minutes} phút**.`
    });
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

  const blob = await compressImage(file);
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
  renderHome();

  const content = `🍽️ **Check-in bữa ${meal}** (${checkinTime})${note ? `\n> ${note}` : ""}`;
  const ok = await postWebhook({ content, blob, filename: `meal-${Date.now()}.jpg` });
  if (ok) msgBox.textContent = `Đã gửi check-in bữa ${meal}. Nhớ check-out khi ăn xong!`;
});

retryBtn.addEventListener("click", async () => {
  if (!lastFailedJob) return;
  const ok = await postWebhook(lastFailedJob);
  if (ok) msgBox.textContent = "Đã gửi lại lên Discord.";
});

document.getElementById("resetBtn").addEventListener("click", () => {
  const state = loadState();
  delete state.days[todayKey()];
  saveState(state);
  previewImg.classList.remove("show");
  msgBox.textContent = "Đã reset lịch hôm nay.";
  renderHome();
});

renderHome();
