const DEFAULT_WEBHOOK = "https://discord.com/api/webhooks/1587751509381091423/XbbqrWfOL4CJsla76VT57LxCd68QRCZJCuVGYQhXuWcUzppchlogTydH7GtUFyfts1FH";
const STORAGE_KEY = "meal_diary_warm_v1";
const MEALS = ["Sáng", "Trưa", "Tối", "Phụ"];
const MAIN_MEALS = ["Sáng", "Trưa", "Tối"];

let currentMeal = "Tối";
let currentKcal = 550;
let selectedTags = new Set(["Ít cay"]);
let lastFailedJob = null;

const dateSub = document.getElementById("dateSub");
const streakChip = document.getElementById("streakChip");
const mainMealsStat = document.getElementById("mainMealsStat");
const kcalStat = document.getElementById("kcalStat");
const waterStat = document.getElementById("waterStat");
const mealTabs = document.getElementById("mealTabs");
const statusText = document.getElementById("statusText");
const statusBadge = document.getElementById("statusBadge");
const noteInput = document.getElementById("noteInput");
const tagRow = document.getElementById("tagRow");
const portionRow = document.getElementById("portionRow");
const previewImg = document.getElementById("previewImg");
const cameraInput = document.getElementById("cameraInput");
const galleryInput = document.getElementById("galleryInput");
const cameraBtn = document.getElementById("cameraBtn");
const galleryBtn = document.getElementById("galleryBtn");
const retryBtn = document.getElementById("retryBtn");
const msgBox = document.getElementById("msgBox");
const todayHistory = document.getElementById("todayHistory");
const webhookBox = document.getElementById("webhookBox");
const webhookInput = document.getElementById("webhookInput");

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
      webhook: raw?.webhook || DEFAULT_WEBHOOK
    };
  } catch {
    return { days: {}, webhook: DEFAULT_WEBHOOK };
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function calcStreak(days) {
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const day = days[todayKey(-i)] || {};
    const done = MAIN_MEALS.filter((m) => day[m]?.checkinAt).length;
    if (done === MAIN_MEALS.length) streak++;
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
  const webhook = loadState().webhook;
  if (!webhook || webhook.includes("DAN_WEBHOOK")) {
    msgBox.textContent = "Bấm 🔔 ở góc trên để dán Discord Webhook URL.";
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

function renderToday() {
  const state = loadState();
  const key = todayKey();
  const day = state.days[key] || { meals: {}, waterMl: 0 };
  const mealsMap = day.meals || {};

  const now = new Date();
  dateSub.textContent = now.toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit"
  });

  const mainDone = MAIN_MEALS.filter((m) => mealsMap[m]?.checkinAt).length;
  const totalKcal = MEALS.reduce((sum, m) => sum + (mealsMap[m]?.checkinAt ? (mealsMap[m].kcal || 0) : 0), 0);
  const waterL = ((day.waterMl || 0) / 1000).toFixed(1).replace(/\.0$/, "");

  streakChip.textContent = `🔥 ${calcStreak(state.days)} ngày`;
  mainMealsStat.innerHTML = `${mainDone}/3 <small>đã ghi</small>`;
  kcalStat.innerHTML = `${totalKcal.toLocaleString("vi-VN")} <small>kcal</small>`;
  waterStat.innerHTML = `${waterL}L <small>+250ml</small>`;

  [...mealTabs.querySelectorAll(".meal-btn")].forEach((btn) => {
    const m = btn.dataset.meal;
    const e = mealsMap[m];
    btn.classList.toggle("active", m === currentMeal);
    btn.classList.toggle("eating", Boolean(e?.checkinAt && !e?.checkoutAt));
    btn.classList.toggle("done", Boolean(e?.checkoutAt));
  });

  const entry = mealsMap[currentMeal];
  if (!entry?.checkinAt) {
    statusText.textContent = `Bữa ${currentMeal}: Chưa check-in`;
    statusBadge.textContent = "Pending";
    statusBadge.className = "badge";
    cameraBtn.textContent = "📷 Chụp Check-in Camera Sau";
    cameraBtn.className = "btn-cam";
  } else if (!entry.checkoutAt) {
    statusText.textContent = `Bữa ${currentMeal}: Đang ăn từ ${entry.checkinTime}`;
    statusBadge.textContent = "Eating";
    statusBadge.className = "badge";
    cameraBtn.textContent = "✅ Check-out (Đã ăn xong)";
    cameraBtn.className = "btn-cam checkout";
  } else {
    statusText.textContent = `Bữa ${currentMeal}: ${entry.checkinTime}–${entry.checkoutTime} (${entry.minutes}p)`;
    statusBadge.textContent = "Done";
    statusBadge.className = "badge done";
    cameraBtn.textContent = "📷 Chụp Check-in Camera Sau";
    cameraBtn.className = "btn-cam";
  }

  [...tagRow.querySelectorAll(".tag")].forEach((t) =>
    t.classList.toggle("active", selectedTags.has(t.dataset.tag))
  );
  [...portionRow.querySelectorAll(".portion-btn")].forEach((p) =>
    p.classList.toggle("active", Number(p.dataset.kcal) === currentKcal)
  );

  const items = MEALS.filter((m) => mealsMap[m]?.checkinAt).map((m) => {
    const e = mealsMap[m];
    const title = e.note ? `${m} · ${e.note}` : `Bữa ${m}`;
    const tagsTxt = e.tags?.length ? e.tags.join(", ") : "Đã check-in";
    const thumbHtml = e.thumb
      ? `<img class="thumb" src="${e.thumb}" alt="${m}" />`
      : `<div class="thumb">🍽</div>`;
    return `
      <div class="hist-item">
        ${thumbHtml}
        <div class="hist-meta">
          <div class="hist-top"><span>${title}</span><span class="hist-time">${e.checkinTime}</span></div>
          <div class="hist-sub"><span class="kcal-pill">${e.kcal || 550} kcal</span><span>${tagsTxt}</span></div>
        </div>
      </div>
    `;
  });

  todayHistory.innerHTML = items.length
    ? items.join("")
    : `<div style="font-size:12px;color:var(--muted);">Chưa có bữa nào hôm nay.</div>`;
}

function renderCalendar() {
  const state = loadState();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const count = new Date(y, m + 1, 0).getDate();
  const grid = document.getElementById("calGrid");
  let html = "";
  for (let d = 1; d <= count; d++) {
    const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const done = MAIN_MEALS.filter((meal) => state.days[key]?.meals?.[meal]?.checkinAt).length;
    html += `<div class="cal-cell ${done === 3 ? "full" : ""}"><span>${d}</span><span>${done === 3 ? "🍱" : `${done}/3`}</span></div>`;
  }
  grid.innerHTML = html;
}

function renderAlbum() {
  const state = loadState();
  const cards = [];
  Object.entries(state.days)
    .sort(([a], [b]) => b.localeCompare(a))
    .forEach(([key, day]) => {
      MEALS.forEach((m) => {
        const e = day?.meals?.[m];
        if (e?.thumb) {
          cards.push(`
            <div class="album-card">
              <img src="${e.thumb}" alt="${m}" />
              <div class="cap"><strong>${m}</strong> · ${key.slice(5)}<br /><span style="color:var(--muted);">${e.note || `${e.kcal} kcal`}</span></div>
            </div>
          `);
        }
      });
    });
  document.getElementById("albumGrid").innerHTML = cards.length
    ? cards.join("")
    : `<div style="font-size:12px;color:var(--muted);">Chưa có ảnh nào trong album.</div>`;
}

function renderStats() {
  const state = loadState();
  const days = Object.values(state.days);
  const totalMeals = days.reduce(
    (s, d) => s + MEALS.filter((m) => d?.meals?.[m]?.checkinAt).length,
    0
  );
  const totalKcal = days.reduce(
    (s, d) => s + MEALS.reduce((k, m) => k + (d?.meals?.[m]?.checkinAt ? (d.meals[m].kcal || 0) : 0), 0),
    0
  );
  document.getElementById("statsCard").innerHTML = `
    <div class="hist-title" style="margin-bottom:8px;">Tổng quan</div>
    <div style="font-size:14px;line-height:1.8;">
      • Streak hiện tại: <strong>${calcStreak(state.days)} ngày</strong><br />
      • Tổng số bữa đã ghi: <strong>${totalMeals} bữa</strong><br />
      • Tổng năng lượng ước tính: <strong>${totalKcal.toLocaleString("vi-VN")} kcal</strong>
    </div>
  `;
}

async function submitMealFile(file) {
  if (!file) return;
  const blob = await compressImage(file);
  const thumb = await new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsDataURL(blob);
  });

  previewImg.src = thumb;
  previewImg.classList.add("show");
  msgBox.textContent = "Đang nén ảnh và gửi check-in...";

  const state = loadState();
  const key = todayKey();
  state.days[key] = state.days[key] || { meals: {}, waterMl: 0 };
  const now = new Date();
  const checkinTime = formatHM(now);
  const note = noteInput.value.trim();
  const tags = [...selectedTags];

  state.days[key].meals[currentMeal] = {
    checkinAt: now.getTime(),
    checkinTime,
    checkoutAt: null,
    checkoutTime: null,
    minutes: null,
    note,
    tags,
    kcal: currentKcal,
    thumb
  };
  saveState(state);
  noteInput.value = "";
  renderToday();

  const tagLine = tags.length ? ` [${tags.join(" · ")}]` : "";
  const content = `🍽️ **Check-in bữa ${currentMeal}** (${checkinTime}) · ~${currentKcal} kcal${tagLine}${note ? `\n> ${note}` : ""}`;
  const ok = await postWebhook({ content, blob, filename: `meal-${Date.now()}.jpg` });
  if (ok) msgBox.textContent = `Đã gửi check-in bữa ${currentMeal}. Nhớ check-out khi ăn xong!`;
}

mealTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".meal-btn");
  if (!btn) return;
  currentMeal = btn.dataset.meal;
  msgBox.textContent = "";
  renderToday();
});

tagRow.addEventListener("click", (e) => {
  const btn = e.target.closest(".tag");
  if (!btn) return;
  const tag = btn.dataset.tag;
  if (selectedTags.has(tag)) selectedTags.delete(tag);
  else selectedTags.add(tag);
  renderToday();
});

portionRow.addEventListener("click", (e) => {
  const btn = e.target.closest(".portion-btn");
  if (!btn) return;
  currentKcal = Number(btn.dataset.kcal);
  renderToday();
});

cameraBtn.addEventListener("click", async () => {
  const state = loadState();
  const key = todayKey();
  const entry = state.days[key]?.meals?.[currentMeal];
  if (entry?.checkinAt && !entry?.checkoutAt) {
    const now = new Date();
    const minutes = Math.max(1, Math.round((now.getTime() - entry.checkinAt) / 60000));
    entry.checkoutAt = now.getTime();
    entry.checkoutTime = formatHM(now);
    entry.minutes = minutes;
    saveState(state);
    renderToday();
    const ok = await postWebhook({
      content: `✅ **Check-out bữa ${currentMeal}** (${entry.checkoutTime}) — ăn hết **${minutes} phút**.`
    });
    if (ok) msgBox.textContent = `Đã check-out bữa ${currentMeal} (${minutes} phút).`;
    return;
  }
  cameraInput.click();
});

galleryBtn.addEventListener("click", () => galleryInput.click());
cameraInput.addEventListener("change", () => submitMealFile(cameraInput.files?.[0]));
galleryInput.addEventListener("change", () => submitMealFile(galleryInput.files?.[0]));

retryBtn.addEventListener("click", async () => {
  if (!lastFailedJob) return;
  const ok = await postWebhook(lastFailedJob);
  if (ok) msgBox.textContent = "Đã gửi lại lên Discord.";
});

document.getElementById("waterBtn").addEventListener("click", () => {
  const state = loadState();
  const key = todayKey();
  state.days[key] = state.days[key] || { meals: {}, waterMl: 0 };
  state.days[key].waterMl = (state.days[key].waterMl || 0) + 250;
  saveState(state);
  renderToday();
});

document.getElementById("resetTodayBtn").addEventListener("click", () => {
  const state = loadState();
  delete state.days[todayKey()];
  saveState(state);
  previewImg.classList.remove("show");
  msgBox.textContent = "Đã reset lịch sử hôm nay.";
  renderToday();
});

document.getElementById("webhookBtn").addEventListener("click", () => {
  const s = loadState();
  webhookInput.value = s.webhook === DEFAULT_WEBHOOK ? "" : s.webhook;
  webhookBox.classList.toggle("show");
});

document.getElementById("saveWebhookBtn").addEventListener("click", () => {
  const state = loadState();
  state.webhook = webhookInput.value.trim() || DEFAULT_WEBHOOK;
  saveState(state);
  webhookBox.classList.remove("show");
  msgBox.textContent = "Đã lưu Discord Webhook.";
});

document.querySelectorAll(".tab-btn").forEach((btn) =>
  btn.addEventListener("click", () => {
    const view = btn.dataset.view;
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === view));
    if (view === "viewToday") renderToday();
    if (view === "viewCalendar") renderCalendar();
    if (view === "viewAlbum") renderAlbum();
    if (view === "viewStats") renderStats();
  })
);

renderToday();
