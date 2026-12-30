const DEFAULT_WEBHOOK = "DAN_WEBHOOK_DISCORD_CUA_BAN_VAO_DAY";
const STORAGE_KEY = "summeal_home_cal_v1";
const MEALS = ["Sáng", "Trưa", "Tối"];

const quotes = [
  "Bữa sáng nhẹ nhàng cũng được, miễn là có ăn nha.",
  "Giữa trưa nhớ nghỉ tay ăn cơm cho đủ sức.",
  "Ăn tối xong nhớ check-out để tính thời gian ăn nè."
];

let currentMeal = "Sáng";
let selectedDateKey = todayKey();
let lastFailedJob = null;

const viewHome = document.getElementById("viewHome");
const viewCalendar = document.getElementById("viewCalendar");
const fabCam = document.getElementById("fabCam");
const setupCard = document.getElementById("setupCard");
const coupleInput = document.getElementById("coupleInput");
const startDateInput = document.getElementById("startDateInput");
const webhookInput = document.getElementById("webhookInput");
const coupleLabel = document.getElementById("coupleLabel");
const loveDaysText = document.getElementById("loveDaysText");
const streakPill = document.getElementById("streakPill");
const mealStrip = document.getElementById("mealStrip");
const stageMark = document.getElementById("stageMark");
const doodleFace = document.getElementById("doodleFace");
const quoteText = document.getElementById("quoteText");
const statusLine = document.getElementById("statusLine");
const previewImg = document.getElementById("previewImg");
const cameraInput = document.getElementById("cameraInput");
const noteInput = document.getElementById("noteInput");
const primaryBtn = document.getElementById("primaryBtn");
const retryBtn = document.getElementById("retryBtn");
const msgBox = document.getElementById("msgBox");
const monthSummaryPill = document.getElementById("monthSummaryPill");
const calDayBig = document.getElementById("calDayBig");
const calMonthLabel = document.getElementById("calMonthLabel");
const calGrid = document.getElementById("calGrid");
const dayDetail = document.getElementById("dayDetail");

function todayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatHM(date = new Date()) {
  return date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      days: raw?.days || {},
      settings: {
        couple: raw?.settings?.couple || "Quốc & Em",
        startDate: raw?.settings?.startDate || todayKey(),
        webhook: raw?.settings?.webhook || DEFAULT_WEBHOOK
      }
    };
  } catch {
    return { days: {}, settings: { couple: "Quốc & Em", startDate: todayKey(), webhook: DEFAULT_WEBHOOK } };
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function calcLoveDays(startDate) {
  const start = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 1;
  return Math.max(1, Math.floor((Date.now() - start.getTime()) / 86400000) + 1);
}

function calcStreak(days) {
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const dayMeals = days[todayKey(-i)] || {};
    const done = MEALS.filter((m) => dayMeals[m]?.checkoutAt).length;
    if (done === MEALS.length) streak++;
    else if (i === 0) continue;
    else break;
  }
  return streak;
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
  const webhook = loadState().settings.webhook;
  if (!webhook || webhook.includes("DAN_WEBHOOK")) {
    msgBox.textContent = "Bấm ⚙ ở góc phải để dán Discord Webhook URL.";
    return false;
  }
  try {
    const res = blob
      ? await (() => {
          const form = new FormData();
          form.append("payload_json", JSON.stringify({ content }));
          form.append("file", blob, filename);
          return fetch(webhook, { method: "POST", body: form });
        })()
      : await fetch(webhook, {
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
  const doneToday = MEALS.filter((m) => dayData[m]?.checkoutAt).length;

  coupleLabel.textContent = `♥ ${state.settings.couple}`;
  loveDaysText.textContent = `${calcLoveDays(state.settings.startDate)} ngày bên nhau`;
  streakPill.textContent = `🔥 ${calcStreak(state.days)}d · ${doneToday}/3`;

  [...mealStrip.querySelectorAll(".meal-chip")].forEach((chip) => {
    const meal = chip.dataset.meal;
    const entry = dayData[meal];
    chip.classList.toggle("active", meal === currentMeal);
    chip.classList.toggle("eating", Boolean(entry?.checkinAt && !entry?.checkoutAt));
    chip.classList.toggle("done", Boolean(entry?.checkoutAt));
  });

  const entry = dayData[currentMeal];
  quoteText.textContent = quotes[MEALS.indexOf(currentMeal)] || quotes[0];

  if (!entry?.checkinAt) {
    stageMark.textContent = "?";
    doodleFace.textContent = "• ‿ •";
    statusLine.textContent = `Bữa ${currentMeal} · Chưa check-in`;
    primaryBtn.textContent = "Chụp Check-in Camera Sau";
    primaryBtn.className = "btn-doodle";
  } else if (!entry.checkoutAt) {
    stageMark.textContent = "🍽";
    doodleFace.textContent = "◕ ◡ ◕";
    statusLine.textContent = `Bữa ${currentMeal} · Đang ăn từ ${entry.checkinTime}`;
    primaryBtn.textContent = "Check-out (Đã ăn xong)";
    primaryBtn.className = "btn-doodle checkout";
  } else {
    stageMark.textContent = "♥";
    doodleFace.textContent = "^ ◡ ^";
    statusLine.textContent = `Bữa ${currentMeal} · ${entry.checkinTime}–${entry.checkoutTime} (${entry.minutes}p)`;
    primaryBtn.textContent = "Chụp Check-in Lại";
    primaryBtn.className = "btn-doodle";
  }
}

function stickerForDay(dayData) {
  if (!dayData) return "";
  const done = MEALS.filter((m) => dayData[m]?.checkoutAt).length;
  if (done === 3) return "🍱";
  if (done === 2) return "🍙";
  if (done === 1) return "🥣";
  return MEALS.some((m) => dayData[m]?.checkinAt) ? "⏳" : "";
}

function renderCalendar() {
  const state = loadState();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = todayKey();
  const doneToday = MEALS.filter((meal) => state.days[today]?.[meal]?.checkoutAt).length;

  monthSummaryPill.textContent = `${doneToday}/3 hôm nay`;
  calDayBig.textContent = String(now.getDate());
  calMonthLabel.textContent = now.toLocaleDateString("en-US", { month: "long" }).toUpperCase();

  const dows = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const firstDow = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();

  let html = dows.map((d) => `<div class="cal-dow">${d}</div>`).join("");
  for (let i = 0; i < firstDow; i++) html += `<div class="cal-cell empty"></div>`;

  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const isToday = key === today ? "today" : "";
    html += `
      <div class="cal-cell ${isToday}" data-key="${key}">
        <span class="cal-num">${d}</span>
        <span class="sticker">${stickerForDay(state.days[key])}</span>
      </div>
    `;
  }
  calGrid.innerHTML = html;
  renderDayDetail(selectedDateKey);
}

function renderDayDetail(key) {
  const dayData = loadState().days[key] || {};
  const rows = MEALS.map((meal) => {
    const e = dayData[meal];
    if (!e?.checkinAt) return `<div>• <strong>${meal}</strong>: chưa ghi</div>`;
    const note = e.note ? ` (${e.note})` : "";
    if (!e.checkoutAt) return `<div>• <strong>${meal}</strong>: đang ăn từ ${e.checkinTime}${note}</div>`;
    return `<div>• <strong>${meal}</strong>: ${e.checkinTime}–${e.checkoutTime} · ${e.minutes} phút${note}</div>`;
  });
  dayDetail.innerHTML = `<div style="font-weight:700;margin-bottom:6px;">Ngày ${key}</div>${rows.join("")}`;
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

document.getElementById("toggleSetupBtn").addEventListener("click", () => {
  const s = loadState().settings;
  coupleInput.value = s.couple;
  startDateInput.value = s.startDate;
  webhookInput.value = s.webhook === DEFAULT_WEBHOOK ? "" : s.webhook;
  setupCard.classList.toggle("show");
});

document.getElementById("saveSetupBtn").addEventListener("click", () => {
  const state = loadState();
  state.settings = {
    couple: coupleInput.value.trim() || "Quốc & Em",
    startDate: startDateInput.value || todayKey(),
    webhook: webhookInput.value.trim() || DEFAULT_WEBHOOK
  };
  saveState(state);
  setupCard.classList.remove("show");
  msgBox.textContent = "Đã lưu cài đặt.";
  renderHome();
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

document.getElementById("resetTodayBtn").addEventListener("click", () => {
  const state = loadState();
  delete state.days[todayKey()];
  saveState(state);
  previewImg.classList.remove("show");
  msgBox.textContent = "Đã reset lịch hôm nay.";
  renderCalendar();
  renderHome();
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

renderHome();
