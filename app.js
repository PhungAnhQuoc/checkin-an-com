const STORAGE_KEY = "summeal_pet_love_v2";
const MEALS = ["Sáng", "Trưa", "Tối"];

let currentMeal = "Sáng";
let captureMode = "checkin";
let selectedDateKey = todayKey();
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let historyFilter = "all";
let lastFailedJob = null;

const viewHome = document.getElementById("viewHome");
const viewCalendar = document.getElementById("viewCalendar");
const fabCam = document.getElementById("fabCam");
const setupCard = document.getElementById("setupCard");
const coupleInput = document.getElementById("coupleInput");
const authorSelect = document.getElementById("authorSelect");
const startDateInput = document.getElementById("startDateInput");
const webhookInput = document.getElementById("webhookInput");
const coupleLabel = document.getElementById("coupleLabel");
const loveDaysText = document.getElementById("loveDaysText");
const streakPill = document.getElementById("streakPill");
const mealStrip = document.getElementById("mealStrip");
const petSvg = document.getElementById("petSvg");
const petEyes = document.getElementById("petEyes");
const petMouth = document.getElementById("petMouth");
const petProp = document.getElementById("petProp");
const quoteText = document.getElementById("quoteText");
const statusLine = document.getElementById("statusLine");
const photoPair = document.getElementById("photoPair");
const beforeImg = document.getElementById("beforeImg");
const afterImg = document.getElementById("afterImg");
const beforeCap = document.getElementById("beforeCap");
const afterCap = document.getElementById("afterCap");
const cameraInput = document.getElementById("cameraInput");
const importFileInput = document.getElementById("importFileInput");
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

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      days: raw?.days || {},
      settings: {
        couple: raw?.settings?.couple || "Quốc & Em",
        author: raw?.settings?.author || "partner",
        startDate: raw?.settings?.startDate || todayKey(),
        webhook: raw?.settings?.webhook || ""
      }
    };
  } catch {
    return {
      days: {},
      settings: { couple: "Quốc & Em", author: "partner", startDate: todayKey(), webhook: "" }
    };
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

function hopPet() {
  petSvg.classList.remove("hop");
  void petSvg.offsetWidth;
  petSvg.classList.add("hop");
}

function setPetMood(mode) {
  petSvg.classList.toggle("full", mode === "done");
  if (mode === "pending") {
    petEyes.innerHTML = `
      <circle class="pet-eye" cx="53" cy="68" r="4.5" fill="#3d362f"/>
      <circle class="pet-eye" cx="87" cy="68" r="4.5" fill="#3d362f"/>
    `;
    petMouth.setAttribute("d", "M62 79 Q70 86 78 79");
    petProp.innerHTML = `<circle cx="12" cy="10" r="10" fill="#f5ece0" stroke="#8a7358" stroke-width="2"/><text x="12" y="14" text-anchor="middle" font-size="11">?</text>`;
  } else if (mode === "eating") {
    petEyes.innerHTML = `
      <circle cx="53" cy="67" r="5.5" fill="#3d362f"/>
      <circle cx="87" cy="67" r="5.5" fill="#3d362f"/>
      <circle cx="55" cy="65" r="1.8" fill="#fff"/>
      <circle cx="89" cy="65" r="1.8" fill="#fff"/>
    `;
    petMouth.setAttribute("d", "M64 78 Q70 89 76 78 Z");
    petProp.innerHTML = `<circle cx="12" cy="10" r="10" fill="#e7f2ea" stroke="#5a7d65" stroke-width="2"/><text x="12" y="14" text-anchor="middle" font-size="11">🍽</text>`;
  } else {
    petEyes.innerHTML = `
      <path d="M47 68 Q53 62 59 68" fill="none" stroke="#3d362f" stroke-width="3" stroke-linecap="round"/>
      <path d="M81 68 Q87 62 93 68" fill="none" stroke="#3d362f" stroke-width="3" stroke-linecap="round"/>
    `;
    petMouth.setAttribute("d", "M60 78 Q70 90 80 78");
    petProp.innerHTML = `<circle cx="12" cy="10" r="10" fill="#fce8e4" stroke="#c96a5b" stroke-width="2"/><text x="12" y="14" text-anchor="middle" font-size="11">♥</text>`;
  }
}

async function compressImage(file, maxWidth = 960, quality = 0.78) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b || file), "image/jpeg", quality));
}

function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsDataURL(blob);
  });
}

async function postMealDiscord({
  title,
  description,
  meal,
  note,
  timeLabel,
  footerText,
  color = 0xd95d39,
  blob = null,
  filename = "meal.jpg"
}) {
  const webhook = loadState().settings.webhook?.trim();
  if (!webhook) {
    msgBox.textContent = "Đã lưu local. Dán Discord Webhook URL trong ⚙ để gửi thông báo.";
    return false;
  }

  const fields = [
    { name: "Món ăn", value: meal || "Bữa ăn", inline: true },
    { name: "Thời gian", value: timeLabel || formatHM(), inline: true }
  ];
  if (note) fields.push({ name: "Ghi chú", value: note, inline: false });

  const embed = {
    author: { name: "EAT WITH LOVE" },
    title,
    description,
    color,
    fields,
    footer: { text: footerText || "SumMeal · Check-in/out" },
    timestamp: new Date().toISOString()
  };
  if (blob) embed.image = { url: `attachment://${filename}` };

  const payload = { username: "EAT WITH LOVE", embeds: [embed] };

  try {
    const res = blob
      ? await (() => {
          const form = new FormData();
          form.append("payload_json", JSON.stringify(payload));
          form.append("file", blob, filename);
          return fetch(webhook, { method: "POST", body: form });
        })()
      : await fetch(webhook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    lastFailedJob = null;
    retryBtn.classList.remove("show");
    return true;
  } catch {
    lastFailedJob = { title, description, meal, note, timeLabel, footerText, color, blob, filename };
    retryBtn.classList.add("show");
    msgBox.textContent = "Đã lưu local, gửi Discord lỗi — bấm 'Gửi lại thông báo Discord'.";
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
  if (entry?.checkinThumb || entry?.checkoutThumb) {
    photoPair.classList.add("show");
    beforeImg.src = entry.checkinThumb || "";
    beforeCap.textContent = entry.checkinTime ? `Trước · ${entry.checkinTime}` : "Trước khi ăn";
    afterImg.src = entry.checkoutThumb || "";
    afterCap.textContent = entry.checkoutTime ? `Sau · ${entry.checkoutTime}` : "Chờ chụp lúc xong";
  } else {
    photoPair.classList.remove("show");
  }

  if (!entry?.checkinAt) {
    setPetMood("pending");
    quoteText.textContent = `Bữa ${currentMeal} chưa mở bát — chụp một tấm cho bé xem nha.`;
    statusLine.textContent = `Bữa ${currentMeal} · Chưa check-in`;
    primaryBtn.textContent = "Chụp Check-in Camera Sau";
    primaryBtn.className = "btn-doodle";
  } else if (!entry.checkoutAt) {
    setPetMood("eating");
    quoteText.textContent = "Đang ăn ngon miệng! Xong nhớ chụp lại bát xem có sạch không nha.";
    statusLine.textContent = `Bữa ${currentMeal} · Đang ăn từ ${entry.checkinTime}`;
    primaryBtn.textContent = "Chụp Ảnh Check-out (Đã Ăn Xong)";
    primaryBtn.className = "btn-doodle checkout";
  } else {
    setPetMood("done");
    quoteText.textContent = "Ngoan quá, no căng bụng rồi! Chạm vào bé để nựng tiếp nha.";
    statusLine.textContent = `Bữa ${currentMeal} · ${entry.checkinTime}–${entry.checkoutTime} (${entry.minutes}p)`;
    primaryBtn.textContent = "Chụp Check-in Lại";
    primaryBtn.className = "btn-doodle";
  }
}

function getMealEntriesForDay(dayData, who = "all") {
  if (!dayData) return [];
  return MEALS
    .map((meal) => ({ meal, entry: dayData[meal] }))
    .filter(({ entry }) => {
      if (!entry?.checkinAt) return false;
      const author = entry.author || "partner";
      return who === "all" ? true : author === who;
    });
}

function getMissedMealsCount(key, dayData) {
  if (key >= todayKey()) return 0;
  const done = MEALS.filter((m) => dayData?.[m]?.checkinAt).length;
  return Math.max(0, MEALS.length - done);
}

function renderCalendar() {
  const state = loadState();
  const now = new Date();
  const today = todayKey();
  const doneToday = MEALS.filter((meal) => state.days[today]?.[meal]?.checkoutAt).length;

  monthSummaryPill.textContent = `${doneToday}/3 hôm nay`;
  calDayBig.textContent = String(now.getDate());
  calMonthLabel.textContent = `${now.toLocaleDateString("vi-VN", { month: "long" }).toUpperCase()} · ${calYear}-${String(calMonth + 1).padStart(2, "0")}`;

  const dows = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  document.getElementById("calDowRow").innerHTML = dows.map((d) => `<div>${d}</div>`).join("");

  const firstDow = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

  let monthMealsCount = 0;
  let missedDaysCount = 0;
  let cellsHtml = "";

  for (let i = 0; i < firstDow; i++) cellsHtml += `<div class="cal-photo-cell muted"></div>`;

  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayData = state.days[key] || {};
    const filtered = getMealEntriesForDay(dayData, historyFilter);
    monthMealsCount += filtered.length;

    const missedCount = getMissedMealsCount(key, dayData);
    if (missedCount > 0) missedDaysCount++;

    const latest = [...filtered].reverse().find((x) => x.entry.checkoutThumb || x.entry.checkinThumb)?.entry;
    const imgSrc = latest?.checkoutThumb || latest?.checkinThumb || "";
    const isSelected = key === selectedDateKey ? "selected" : "";
    const isMissed = missedCount > 0 ? "missed" : "";

    cellsHtml += `
      <div class="cal-photo-cell ${isSelected} ${isMissed}" data-key="${key}">
        ${
          imgSrc
            ? `<img class="cal-avatar-ring" src="${imgSrc}" alt="${key}" />`
            : `<span style="font-weight:700;color:${key === today ? "var(--rose)" : "var(--ink)"};">${d}</span>`
        }
        <span style="font-size:9px;color:var(--muted);">${filtered.length > 0 ? `${filtered.length}/3` : key === today ? "Hôm nay" : ""}</span>
        ${missedCount > 0 ? `<span class="cal-miss-dot">-${missedCount}</span>` : ""}
      </div>
    `;
  }

  document.getElementById("calStats").innerHTML = `
    <div class="cal-stat-box">Bữa đã ăn<strong>${monthMealsCount}</strong></div>
    <div class="cal-stat-box">Ngày thiếu bữa<strong>${missedDaysCount}</strong></div>
    <div class="cal-stat-box">Streak hiện tại<strong>${calcStreak(state.days)}d</strong></div>
  `;

  calGrid.innerHTML = cellsHtml;
  renderDayDetail(selectedDateKey);
}

function renderDayDetail(key) {
  const state = loadState();
  const dayData = state.days[key] || {};
  const parts = state.settings.couple.split("&").map((s) => s.trim());
  const meName = parts[0] || "Anh";
  const partnerName = parts[1] || "Em";

  const items = getMealEntriesForDay(dayData, historyFilter);
  const missedCount = getMissedMealsCount(key, dayData);

  const headerHtml = `
    <div style="font-weight:800;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;">
      <span>${key}</span>
      ${missedCount > 0 ? `<span style="font-size:11px;color:var(--rose);">Bỏ ${missedCount} bữa</span>` : ""}
    </div>
  `;

  if (!items.length) {
    dayDetail.innerHTML = `${headerHtml}<div class="timeline-item" style="color:var(--muted);">Chưa có nhật ký ăn uống cho bộ lọc này.</div>`;
    return;
  }

  const cardsHtml = items
    .map(({ meal, entry }) => {
      const isMe = (entry.author || "partner") === "me";
      const whoLabel = isMe ? meName : partnerName;
      const imgs = [entry.checkinThumb, entry.checkoutThumb].filter(Boolean);
      const timeRange = entry.checkoutTime
        ? `${entry.checkinTime}–${entry.checkoutTime} (${entry.minutes}p)`
        : `${entry.checkinTime} · Đang ăn`;

      return `
        <div class="timeline-item">
          <div class="timeline-head">
            <div class="timeline-who">
              <div class="timeline-ava">${isMe ? "🧑🏻" : "👧🏻"}</div>
              <div>
                <div style="font-weight:800;font-size:13px;">${escapeHtml(whoLabel)} · Bữa ${meal}</div>
                <div style="font-size:11px;color:var(--muted);">${key} · ${timeRange}</div>
              </div>
            </div>
            <span style="font-size:11px;font-weight:700;color:${entry.checkoutAt ? "var(--ok)" : "var(--accent)"};">
              ${entry.checkoutAt ? "Đã xong" : "Pending"}
            </span>
          </div>
          ${entry.note ? `<div style="font-size:12px;margin-bottom:8px;">${escapeHtml(entry.note)}</div>` : ""}
          ${
            imgs.length
              ? `<div class="timeline-photos">${imgs.map((src, idx) => `<img src="${src}" alt="${idx === 0 ? "Trước" : "Sau"}" />`).join("")}</div>`
              : ""
          }
        </div>
      `;
    })
    .join("");

  dayDetail.innerHTML = headerHtml + cardsHtml;
}

petSvg.addEventListener("click", () => {
  hopPet();
  msgBox.textContent = "Bé vừa vẫy tai chào bạn ♡";
});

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
  primaryBtn.click();
});

document.getElementById("toggleSetupBtn").addEventListener("click", () => {
  const s = loadState().settings;
  coupleInput.value = s.couple;
  authorSelect.value = s.author || "partner";
  startDateInput.value = s.startDate;
  webhookInput.value = s.webhook || "";
  setupCard.classList.toggle("show");
});

document.getElementById("saveSetupBtn").addEventListener("click", () => {
  const state = loadState();
  state.settings = {
    couple: coupleInput.value.trim() || "Quốc & Em",
    author: authorSelect.value || "partner",
    startDate: startDateInput.value || todayKey(),
    webhook: webhookInput.value.trim()
  };
  saveState(state);
  setupCard.classList.remove("show");
  msgBox.textContent = "Đã lưu cài đặt.";
  renderHome();
});

document.getElementById("exportBtn")?.addEventListener("click", () => {
  const blob = new Blob([localStorage.getItem(STORAGE_KEY) || "{}"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `eat-with-love-${todayKey()}.json`;
  a.click();
});

document.getElementById("importBtn")?.addEventListener("click", () => importFileInput.click());

importFileInput.addEventListener("change", async () => {
  const file = importFileInput.files?.[0];
  importFileInput.value = "";
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const current = loadState();
    const merged = {
      days: { ...current.days, ...(parsed?.days || {}) },
      settings: { ...current.settings, ...(parsed?.settings || {}) }
    };
    saveState(merged);
    renderHome();
    if (viewCalendar.classList.contains("active")) renderCalendar();
    msgBox.textContent = "Đã nhập & gộp nhật ký của cả hai.";
  } catch {
    msgBox.textContent = "File JSON không hợp lệ.";
  }
});

mealStrip.addEventListener("click", (e) => {
  const chip = e.target.closest(".meal-chip");
  if (!chip) return;
  currentMeal = chip.dataset.meal;
  msgBox.textContent = "";
  hopPet();
  renderHome();
});

document.getElementById("prevMonthBtn")?.addEventListener("click", () => {
  calMonth--;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  renderCalendar();
});

document.getElementById("nextMonthBtn")?.addEventListener("click", () => {
  calMonth++;
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderCalendar();
});

document.getElementById("calFilter")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-who]");
  if (!btn) return;
  historyFilter = btn.dataset.who;
  document.querySelectorAll("#calFilter [data-who]").forEach((b) => b.classList.toggle("active", b === btn));
  renderCalendar();
});

calGrid.addEventListener("click", (e) => {
  const cell = e.target.closest(".cal-photo-cell[data-key]");
  if (!cell) return;
  selectedDateKey = cell.dataset.key;
  renderCalendar();
});

document.getElementById("resetTodayBtn").addEventListener("click", () => {
  const state = loadState();
  delete state.days[todayKey()];
  saveState(state);
  msgBox.textContent = "Đã reset lịch hôm nay.";
  renderCalendar();
  renderHome();
});

primaryBtn.addEventListener("click", () => {
  const entry = loadState().days[todayKey()]?.[currentMeal];
  captureMode = entry?.checkinAt && !entry?.checkoutAt ? "checkout" : "checkin";
  cameraInput.click();
});

cameraInput.addEventListener("change", async () => {
  const file = cameraInput.files?.[0];
  cameraInput.value = "";
  if (!file) return;

  msgBox.textContent = "Đang nén ảnh và gửi thông báo Discord...";
  const blob = await compressImage(file);
  const thumb = await blobToDataUrl(blob);

  const state = loadState();
  const key = todayKey();
  state.days[key] = state.days[key] || {};
  const now = new Date();
  const meal = currentMeal;
  const author = state.settings.author || "partner";
  const whoLabel = author === "me" ? "Anh" : "Em";

  if (captureMode === "checkout" && state.days[key][meal]?.checkinAt) {
    const entry = state.days[key][meal];
    const minutes = Math.max(1, Math.round((now.getTime() - entry.checkinAt) / 60000));
    entry.checkoutAt = now.getTime();
    entry.checkoutTime = formatHM(now);
    entry.minutes = minutes;
    entry.checkoutThumb = thumb;

    saveState(state);
    hopPet();
    renderHome();

    const ok = await postMealDiscord({
      title: "Đã hoàn thành bữa ăn!",
      description: `${key} · Bữa ${meal}\n${whoLabel} ăn hết **${minutes} phút** ♡`,
      meal: entry.note ? `${meal} · ${entry.note}` : meal,
      note: entry.checkinTime ? `Từ ${entry.checkinTime} đến ${entry.checkoutTime}` : "",
      timeLabel: entry.checkoutTime,
      footerText: "EAT WITH LOVE · Check-out",
      color: 0x267a54,
      blob,
      filename: `checkout-${Date.now()}.jpg`
    });
    if (ok) msgBox.textContent = `Đã lưu & gửi check-out bữa ${meal} (${minutes} phút).`;
    return;
  }

  const note = noteInput.value.trim();
  const checkinTime = formatHM(now);
  state.days[key][meal] = {
    author,
    checkinAt: now.getTime(),
    checkinTime,
    checkinThumb: thumb,
    checkoutAt: null,
    checkoutTime: null,
    checkoutThumb: null,
    minutes: null,
    note
  };
  saveState(state);

  noteInput.value = "";
  hopPet();
  renderHome();

  const ok = await postMealDiscord({
    title: "Thông báo bữa ăn mới!",
    description: `${key} · Bữa ${meal}\n${whoLabel} vừa check-in bữa ${meal} ♡`,
    meal: note || `Bữa ${meal}`,
    note,
    timeLabel: checkinTime,
    footerText: "EAT WITH LOVE · Check-in",
    color: 0xd95d39,
    blob,
    filename: `checkin-${Date.now()}.jpg`
  });
  if (ok) msgBox.textContent = `Đã lưu & gửi check-in bữa ${meal}. Xong bấm nút xanh để chụp lại!`;
});

retryBtn.addEventListener("click", async () => {
  if (!lastFailedJob) return;
  const ok = await postMealDiscord(lastFailedJob);
  if (ok) msgBox.textContent = "Đã gửi lại thông báo Discord.";
});

renderHome();
