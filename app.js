// ===== CẤU HÌNH =====
const DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1587751509381091423/XbbqrWfOL4CJsla76VT57LxCd68QRCZJCuVGYQhXuWcUzppchlogTydH7GtUFyfts1FH";
const USER_NAME = "Em yêu"; // Đổi thành tên bạn ấy cho dễ thương

// ===== BIẾN TRẠNG THÁI =====
let selectedMeal = getDefaultMeal();
let currentAction = null; // "checkin" hoặc "checkout"
let capturedFile = null;

const statusBox = document.getElementById("statusBox");
const previewWrap = document.getElementById("previewWrap");
const previewImg = document.getElementById("previewImg");
const cameraInput = document.getElementById("cameraInput");
const checkinBtn = document.getElementById("checkinBtn");
const checkoutBtn = document.getElementById("checkoutBtn");
const sendBtn = document.getElementById("sendBtn");
const retakeBtn = document.getElementById("retakeBtn");
const msg = document.getElementById("msg");
const mealBtns = document.querySelectorAll(".meal-btn");

// Tự chọn bữa theo giờ hiện tại
function getDefaultMeal() {
  const hour = new Date().getHours();
  if (hour < 10) return "Sáng";
  if (hour < 15) return "Trưa";
  return "Tối";
}

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function getMealStatus(meal) {
  const data = JSON.parse(localStorage.getItem("meal_logs") || "{}");
  const today = getTodayKey();
  return (data[today] && data[today][meal]) || { checkin: null, checkout: null };
}

function saveMealStatus(meal, type, timeStr) {
  const data = JSON.parse(localStorage.getItem("meal_logs") || "{}");
  const today = getTodayKey();
  if (!data[today]) data[today] = {};
  if (!data[today][meal]) data[today][meal] = { checkin: null, checkout: null };
  data[today][meal][type] = timeStr;
  localStorage.setItem("meal_logs", JSON.stringify(data));
}

function renderUI() {
  mealBtns.forEach(btn => {
    btn.classList.toggle("active", btn.dataset.meal === selectedMeal);
  });

  const st = getMealStatus(selectedMeal);
  if (!st.checkin) {
    statusBox.innerHTML = `Bữa <b>${selectedMeal}</b>: Chưa check-in`;
    checkinBtn.style.display = "block";
    checkoutBtn.style.display = "none";
  } else if (st.checkin && !st.checkout) {
    statusBox.innerHTML = `Bữa <b>${selectedMeal}</b>: Đã check-in lúc <b>${st.checkin}</b> 🍚`;
    checkinBtn.style.display = "none";
    checkoutBtn.style.display = "block";
  } else {
    statusBox.innerHTML = `Bữa <b>${selectedMeal}</b>: Hoàn thành ✅ (${st.checkin} → ${st.checkout})`;
    checkinBtn.style.display = "none";
    checkoutBtn.style.display = "none";
  }

  // Ẩn preview khi đổi bữa
  resetPreview();
}

function resetPreview() {
  capturedFile = null;
  cameraInput.value = "";
  previewWrap.style.display = "none";
  sendBtn.style.display = "none";
  retakeBtn.style.display = "none";
  msg.textContent = "";
  msg.className = "message";
}

// Chọn bữa
mealBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    selectedMeal = btn.dataset.meal;
    renderUI();
  });
});

// Mở camera sau
checkinBtn.addEventListener("click", () => {
  currentAction = "checkin";
  cameraInput.click();
});

checkoutBtn.addEventListener("click", () => {
  currentAction = "checkout";
  cameraInput.click();
});

retakeBtn.addEventListener("click", () => {
  cameraInput.click();
});

// Khi đã chụp ảnh xong
cameraInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  capturedFile = file;
  const reader = new FileReader();
  reader.onload = (ev) => {
    previewImg.src = ev.target.result;
    previewWrap.style.display = "block";
    sendBtn.style.display = "block";
    retakeBtn.style.display = "block";
    checkinBtn.style.display = "none";
    checkoutBtn.style.display = "none";
    msg.textContent = "";
  };
  reader.readAsDataURL(file);
});

// Gửi ảnh lên Discord Webhook
sendBtn.addEventListener("click", async () => {
  if (!capturedFile || !currentAction) return;

  if (DISCORD_WEBHOOK_URL.includes("DÁN_LINK_WEBHOOK")) {
    msg.textContent = "Bạn chưa dán link Discord Webhook vào app.js!";
    msg.className = "message err";
    return;
  }

  sendBtn.disabled = true;
  sendBtn.textContent = "Đang gửi...";
  msg.textContent = "";

  const now = new Date();
  const timeStr = now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  const dateStr = now.toLocaleDateString("vi-VN");

  const content =
    currentAction === "checkin"
      ? `🍚 **[CHECK-IN]** ${USER_NAME} bắt đầu ăn bữa **${selectedMeal}** lúc **${timeStr}** (${dateStr})`
      : `✅ **[CHECK-OUT]** ${USER_NAME} đã ăn xong bữa **${selectedMeal}** lúc **${timeStr}** (${dateStr}) — Bát cơm sạch sẽ!`;

  const formData = new FormData();
  formData.append("content", content);
  formData.append("file", capturedFile, `${currentAction}_${Date.now()}.jpg`);

  try {
    const res = await fetch(DISCORD_WEBHOOK_URL, {
      method: "POST",
      body: formData,
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    saveMealStatus(selectedMeal, currentAction, timeStr);
    renderUI();
    msg.textContent = currentAction === "checkin" ? "Đã check-in! Chúc ngon miệng 😋" : "Đã check-out! Giỏi quá 👏";
    msg.className = "message ok";
  } catch (err) {
    msg.textContent = "Gửi thất bại, kiểm tra lại mạng nhé!";
    msg.className = "message err";
    console.error(err);
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = "🚀 Gửi ảnh ngay";
  }
});

// Khởi tạo giao diện ban đầu
renderUI();