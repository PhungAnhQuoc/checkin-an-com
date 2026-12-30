const DEFAULT_WEBHOOK = "https://discord.com/api/webhooks/1587751509381091423/XbbqrWfOL4CJsla76VT57LxCd68QRCZJCuVGYQhXuWcUzppchlogTydH7GtUFyfts1FH";
const STORAGE_KEY = "eat_with_love_v1";
const MEALS = ["Sáng", "Trưa", "Tối"];

const TABS = [
  { id: "home", ico: "🏠", label: "Trang chủ", live: false },
  { id: "meals", ico: "🍚", label: "Ăn uống", live: true },
  { id: "history", ico: "📅", label: "Lịch sử", live: true },
  { id: "letters", ico: "💌", label: "Thư tình", live: false },
  { id: "love", ico: "❤️", label: "Tình yêu", live: false },
  { id: "memories", ico: "📸", label: "Kỷ niệm", live: false },
  { id: "mood", ico: "🌷", label: "Tâm trạng", live: false },
  { id: "messages", ico: "💬", label: "Tin nhắn", live: false },
  { id: "dates", ico: "🗓️", label: "Lịch hẹn", live: false },
  { id: "games", ico: "🎮", label: "Trò chơi", live: false },
  { id: "gifts", ico: "🎁", label: "Quà tặng", live: false },
  { id: "plans", ico: "📝", label: "Việc chung", live: false },
  { id: "music", ico: "🎵", label: "Âm nhạc", live: false },
  { id: "diary", ico: "🌙", label: "Nhật ký", live: false },
  { id: "settings", ico: "⚙️", label: "Cài đặt", live: true }
];

let currentMeal = "Sáng";
let activeTab = null;
let lastFailedJob = null;

const hubGrid = document.getElementById("hubGrid");
const workspace = document.getElementById("workspace");
const wsTitle = document.getElementById("wsTitle");
const wsBody = document.getElementById("wsBody");
const metaStrip = document.getElementById("metaStrip");
const cameraInput = document.getElementById("cameraInput");
const galleryInput = document.getElementById("galleryInput");
const importFileInput = document.getElementById("importFileInput");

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
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      days: parsed?.days || {},
      drafts: parsed?.drafts || {},
      settings: {
        coupleLabel: parsed?.settings?.coupleLabel || "Anh & Em",
        startDate: parsed?.settings?.startDate || todayKey(),
        webhook: parsed?.settings?.webhook || DEFAULT_WEBHOOK,
        pin: parsed?.settings?.pin || ""
      }
    };
  } catch {
    return {
      days: {},
      drafts: {},
      settings: { coupleLabel: "Anh & Em", startDate: todayKey(), webhook: DEFAULT_WEBHOOK, pin: "" }
    };
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function calcLoveDays(startDate) {
  const start = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 0;
  return Math.max(0, Math.floor((Date.now() - start.getTime()) / 86400000) + 1);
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

function renderMeta() {
  const state = loadState();
  const todayDone = MEALS.filter((m) => state.days[todayKey()]?.[m]?.checkoutAt).length;
  const daysLove = calcLoveDays(state.settings.startDate);
  const streak = calcStreak(state.days);
  metaStrip.innerHTML = `
    <span>♥ ${state.settings.coupleLabel}</span>
    <span>·</span>
    <span>${daysLove} ngày</span>
    <span>·</span>
    <span>Hôm nay: ${todayDone}/3 bữa</span>
    <span>·</span>
    <span>Streak: ${streak}d</span>
  `;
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
    return { ok: false, reason: "Chưa gắn Discord Webhook trong Cài đặt." };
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
    return { ok: true };
  } catch {
    lastFailedJob = { content, blob, filename };
    return { ok: false, reason: "Gửi Discord lỗi — có thể bấm Gửi lại." };
  }
}

function renderHub() {
  hubGrid.innerHTML = TABS.map(
    (t, i) => `
      <button class="tile ${t.live ? "live" : ""}" data-tab="${t.id}" style="animation-delay:${i * 20}ms" type="button">
        <span class="ico">${t.ico}</span>
        <span class="lbl">${t.label}</span>
      </button>
    `
  ).join("");
}

function openTab(tabId) {
  const tab = TABS.find((t) => t.id === tabId);
  if (!tab) return;
  activeTab = tabId;
  wsTitle.textContent = `${tab.ico} ${tab.label}`;
  workspace.classList.add("show");

  if (tabId === "meals") return renderMealsTab();
  if (tabId === "history") return renderHistoryTab();
  if (tabId === "settings") return renderSettingsTab();
  return renderDraftTab(tab);
}

function renderMealsTab() {
  const state = loadState();
  const key = todayKey();
  const dayData = state.days[key] || {};
  const entry = dayData[currentMeal];

  const statusText = !entry?.checkinAt
    ? `Bữa ${currentMeal}: Chưa check-in`
    : !entry.checkoutAt
      ? `Bữa ${currentMeal}: Đang ăn từ ${entry.checkinTime}`
      : `Bữa ${currentMeal}: Xong (${entry.checkinTime}–${entry.checkoutTime}, ${entry.minutes} phút)`;

  const actionLabel = entry?.checkinAt && !entry?.checkoutAt
    ? "Check-out (Đã ăn xong)"
    : "Chụp Check-in Camera Sau";

  wsBody.innerHTML = `
    <div class="meals">
      ${MEALS.map((m) => `<button class="meal-btn ${m === currentMeal ? "active" : ""}" data-meal="${m}" type="button">${m}</button>`).join("")}
    </div>
    <div style="font-size:13px;color:var(--muted);margin-bottom:10px;">${statusText}</div>
    <input class="input" id="mealNote" type="text" value="${entry?.note || ""}" placeholder="Ghi chú món ăn..." />
    <img class="preview ${entry?.thumb ? "show" : ""}" id="mealPreview" src="${entry?.thumb || ""}" alt="Ảnh bữa ăn" />
    <div class="row-gap">
      <button class="btn ${entry?.checkinAt && !entry?.checkoutAt ? "btn-ok" : "btn-accent"}" id="mealActionBtn" type="button">${actionLabel}</button>
      <button class="btn" id="pickGalleryBtn" type="button">Chọn ảnh từ thư viện</button>
      ${lastFailedJob ? `<button class="btn" id="retryDiscordBtn" type="button">Gửi lại lên Discord</button>` : ""}
    </div>
    <div class="msg" id="mealMsg"></div>
  `;

  wsBody.querySelectorAll(".meal-btn").forEach((b) =>
    b.addEventListener("click", () => {
      currentMeal = b.dataset.meal;
      renderMealsTab();
    })
  );

  document.getElementById("pickGalleryBtn").addEventListener("click", () => galleryInput.click());

  document.getElementById("mealActionBtn").addEventListener("click", async () => {
    const fresh = loadState();
    const cur = fresh.days[todayKey()]?.[currentMeal];
    if (cur?.checkinAt && !cur?.checkoutAt) {
      const now = new Date();
      const minutes = Math.max(1, Math.round((now.getTime() - cur.checkinAt) / 60000));
      cur.checkoutAt = now.getTime();
      cur.checkoutTime = formatHM(now);
      cur.minutes = minutes;
      saveState(fresh);
      renderMeta();
      renderMealsTab();
      const sent = await postWebhook({
        content: `✅ **Check-out bữa ${currentMeal}** (${cur.checkoutTime}) — ăn hết **${minutes} phút**.`
      });
      document.getElementById("mealMsg").textContent = sent.ok
        ? `Đã check-out bữa ${currentMeal} (${minutes} phút).`
        : sent.reason;
      return;
    }
    cameraInput.click();
  });

  document.getElementById("retryDiscordBtn")?.addEventListener("click", async () => {
    if (!lastFailedJob) return;
    const sent = await postWebhook(lastFailedJob);
    document.getElementById("mealMsg").textContent = sent.ok ? "Đã gửi lại thành công." : sent.reason;
    renderMealsTab();
  });
}

async function handleMealFile(file) {
  if (!file) return;
  const blob = await compressImage(file);
  const thumb = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });

  const state = loadState();
  const key = todayKey();
  const note = document.getElementById("mealNote")?.value.trim() || "";
  const now = new Date();
  const checkinTime = formatHM(now);

  state.days[key] = state.days[key] || {};
  state.days[key][currentMeal] = {
    checkinAt: now.getTime(),
    checkinTime,
    checkoutAt: null,
    checkoutTime: null,
    minutes: null,
    note,
    thumb
  };
  saveState(state);
  renderMeta();
  if (activeTab === "meals") renderMealsTab();

  const sent = await postWebhook({
    content: `🍽️ **Check-in bữa ${currentMeal}** (${checkinTime})${note ? `\n> ${note}` : ""}`,
    blob,
    filename: `meal-${Date.now()}.jpg`
  });
  const msgEl = document.getElementById("mealMsg");
  if (msgEl) msgEl.textContent = sent.ok ? "Đã gửi check-in lên Discord." : sent.reason;
}

function renderHistoryTab() {
  const state = loadState();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const daysInMonth = new Date(y, m + 1, 0).getDate();

  let cells = "";
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const done = MEALS.filter((meal) => state.days[key]?.[meal]?.checkoutAt).length;
    cells += `
      <div class="cal-day ${done === 3 ? "full" : ""}" data-key="${key}">
        <span>${d}</span>
        <span>${done === 3 ? "🍱" : done > 0 ? `${done}/3` : ""}</span>
      </div>
    `;
  }

  wsBody.innerHTML = `
    <div style="font-size:13px;color:var(--muted);">Tháng ${m + 1}/${y} — bấm ngày để xem chi tiết</div>
    <div class="cal-grid">${cells}</div>
    <div id="histDetail" style="margin-top:12px;font-size:13px;"></div>
  `;

  wsBody.querySelectorAll(".cal-day").forEach((cell) =>
    cell.addEventListener("click", () => {
      const key = cell.dataset.key;
      const dayData = loadState().days[key] || {};
      document.getElementById("histDetail").innerHTML = `
        <strong>Ngày ${key}</strong>
        ${MEALS.map((meal) => {
          const e = dayData[meal];
          if (!e?.checkinAt) return `<div>• ${meal}: chưa ghi</div>`;
          return `<div>• ${meal}: ${e.checkinTime}${e.checkoutTime ? `–${e.checkoutTime} (${e.minutes}p)` : " (đang ăn)"}${e.note ? ` — ${e.note}` : ""}</div>`;
        }).join("")}
      `;
    })
  );
}

function renderSettingsTab() {
  const s = loadState().settings;
  wsBody.innerHTML = `
    <label style="font-size:12px;color:var(--muted);">Tên cặp đôi</label>
    <input class="input" id="setCouple" value="${s.coupleLabel}" />
    <label style="font-size:12px;color:var(--muted);">Ngày bắt đầu yêu</label>
    <input class="input" id="setDate" type="date" value="${s.startDate}" />
    <label style="font-size:12px;color:var(--muted);">Discord Webhook URL</label>
    <input class="input" id="setWebhook" value="${s.webhook}" />
    <label style="font-size:12px;color:var(--muted);">Mã PIN khóa app (để trống nếu tắt)</label>
    <input class="input" id="setPin" type="password" inputmode="numeric" value="${s.pin}" />
    <div class="row-gap">
      <button class="btn btn-accent" id="saveSettingsBtn" type="button">Lưu cài đặt</button>
      <button class="btn" id="exportJsonBtn" type="button">Xuất backup JSON</button>
      <button class="btn" id="importJsonBtn" type="button">Nhập backup JSON</button>
    </div>
    <div class="msg" id="setMsg"></div>
  `;

  document.getElementById("saveSettingsBtn").addEventListener("click", () => {
    const state = loadState();
    state.settings = {
      coupleLabel: document.getElementById("setCouple").value.trim() || "Anh & Em",
      startDate: document.getElementById("setDate").value || todayKey(),
      webhook: document.getElementById("setWebhook").value.trim(),
      pin: document.getElementById("setPin").value.trim()
    };
    saveState(state);
    renderMeta();
    document.getElementById("setMsg").textContent = "Đã lưu cài đặt.";
  });

  document.getElementById("exportJsonBtn").addEventListener("click", () => {
    const blob = new Blob([localStorage.getItem(STORAGE_KEY) || "{}"], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `eat-with-love-${todayKey()}.json`;
    a.click();
  });

  document.getElementById("importJsonBtn").addEventListener("click", () => importFileInput.click());
}

function renderDraftTab(tab) {
  const draft = loadState().drafts[tab.id] || "";
  wsBody.innerHTML = `
    <p style="margin:0 0 10px;font-size:13px;color:var(--muted);">
      Bản nháp cục bộ cho <strong>${tab.label}</strong> (đồng bộ đa thiết bị sẽ nối ở V2/V3).
    </p>
    <textarea rows="5" id="draftArea" placeholder="Viết ghi chú hoặc ý tưởng cho ${tab.label}...">${draft}</textarea>
    <button class="btn btn-accent" id="saveDraftBtn" type="button">Lưu bản nháp</button>
    <div class="msg" id="draftMsg"></div>
  `;
  document.getElementById("saveDraftBtn").addEventListener("click", () => {
    const state = loadState();
    state.drafts[tab.id] = document.getElementById("draftArea").value;
    saveState(state);
    document.getElementById("draftMsg").textContent = "Đã lưu vào máy.";
  });
}

function initHearts() {
  const bg = document.getElementById("heartsBg");
  for (let i = 0; i < 8; i++) {
    const el = document.createElement("span");
    el.className = "heart-float";
    el.textContent = "♡";
    el.style.left = `${8 + i * 12}%`;
    el.style.fontSize = `${14 + (i % 3) * 6}px`;
    el.style.animationDuration = `${12 + (i % 4) * 4}s`;
    el.style.animationDelay = `${i * 1.3}s`;
    bg.appendChild(el);
  }
}

function initPinLock() {
  const pin = loadState().settings.pin;
  if (!pin) return;
  const lock = document.getElementById("pinLock");
  lock.classList.add("show");
  document.getElementById("pinUnlockBtn").addEventListener("click", () => {
    const val = document.getElementById("pinInput").value.trim();
    if (val === pin) lock.classList.remove("show");
    else document.getElementById("pinMsg").textContent = "Sai mã PIN.";
  });
}

document.getElementById("closeWsBtn").addEventListener("click", () => {
  activeTab = null;
  workspace.classList.remove("show");
});
hubGrid.addEventListener("click", (e) => {
  const tile = e.target.closest(".tile[data-tab]");
  if (tile) openTab(tile.dataset.tab);
});
cameraInput.addEventListener("change", () => handleMealFile(cameraInput.files?.[0]));
galleryInput.addEventListener("change", () => handleMealFile(galleryInput.files?.[0]));
importFileInput.addEventListener("change", async () => {
  const file = importFileInput.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    JSON.parse(text);
    localStorage.setItem(STORAGE_KEY, text);
    renderMeta();
    if (activeTab === "settings") renderSettingsTab();
    document.getElementById("setMsg").textContent = "Đã nhập backup thành công.";
  } catch {
    document.getElementById("setMsg").textContent = "File JSON không hợp lệ.";
  }
});

initHearts();
renderHub();
renderMeta();
initPinLock();
setTimeout(() => document.getElementById("splash").classList.add("hide"), 700);
