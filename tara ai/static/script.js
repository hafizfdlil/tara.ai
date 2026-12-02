const pages = ["dashboard", "chat", "study", "translator", "generator", "daily"];
const pageTitles = {
  dashboard: "Dashboard",
  chat: "Tara Chat",
  study: "AI Study",
  translator: "Translator",
  generator: "Text Generator",
  daily: "Daily Assistant"
};

let chatCount = 0;
let translateDirection = "id-en";
let toastTimer;

const $ = (selector) => document.querySelector(selector);

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3500);
}

function showPage(name) {
  if (!pages.includes(name)) return;

  document.querySelectorAll(".page").forEach((page) => page.classList.remove("active"));
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.classList.toggle("active", link.dataset.page === name);
  });

  $(`#page-${name}`).classList.add("active");
  $("#page-title").textContent = pageTitles[name];
  $("#sidebar").classList.remove("open");
}

document.querySelectorAll("[data-page]").forEach((element) => {
  element.addEventListener("click", () => showPage(element.dataset.page));
});

$("#menu-button").addEventListener("click", () => {
  $("#sidebar").classList.toggle("open");
});

function setGreeting() {
  const hour = new Date().getHours();
  let greeting = "Halo! Ada yang bisa dibantu?";
  if (hour < 11) greeting = "Selamat pagi! Ada yang bisa dibantu?";
  else if (hour < 15) greeting = "Selamat siang! Ada yang bisa dibantu?";
  else if (hour < 18) greeting = "Selamat sore! Ada yang bisa dibantu?";
  else greeting = "Selamat malam! Ada yang bisa dibantu?";
  $("#greeting").textContent = greeting;
}

function appendMessage(text, sender) {
  const row = document.createElement("div");
  row.className = `message ${sender === "user" ? "user-message" : "assistant-message"}`;
  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.textContent = text;
  row.appendChild(bubble);
  $("#chat-messages").appendChild(row);
  $("#chat-messages").scrollTop = $("#chat-messages").scrollHeight;
  return row;
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Permintaan gagal. Coba lagi.");
  return data;
}

$("#chat-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("#chat-input");
  const message = input.value.trim();
  if (!message) return;

  appendMessage(message, "user");
  input.value = "";
  chatCount += 1;
  $("#chat-count").textContent = chatCount;

  const typing = appendMessage("Tara sedang mengetik…", "assistant");
  typing.querySelector(".message-bubble").classList.add("typing");

  try {
    const data = await postJson("/api/chat", { message });
    typing.querySelector(".message-bubble").textContent = data.answer;
    typing.querySelector(".message-bubble").classList.remove("typing");
    if (data.notice) showToast(data.notice);
  } catch (error) {
    typing.querySelector(".message-bubble").textContent = error.message;
    showToast(error.message);
  }

  $("#chat-messages").scrollTop = $("#chat-messages").scrollHeight;
});

async function runTool(button, inputSelector, resultSelector, endpoint, payloadKey) {
  const input = $(inputSelector);
  const result = $(resultSelector);
  const value = input.value.trim();

  if (!value) {
    showToast("Isi dulu teks atau pertanyaannya ya.");
    input.focus();
    return;
  }

  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "Tara sedang menyiapkan…";
  result.classList.remove("hidden");
  result.textContent = "Sedang mengetik…";

  try {
    const data = await postJson(endpoint, { [payloadKey]: value });
    result.textContent = data.answer;
    if (data.notice) showToast(data.notice);
  } catch (error) {
    result.textContent = error.message;
    showToast(error.message);
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

$("#study-button").addEventListener("click", (event) => {
  runTool(event.currentTarget, "#study-input", "#study-result", "/api/study", "question");
});

$("#generate-button").addEventListener("click", (event) => {
  runTool(event.currentTarget, "#generator-input", "#generator-result", "/api/generate", "prompt");
});

$("#swap-languages").addEventListener("click", () => {
  translateDirection = translateDirection === "id-en" ? "en-id" : "id-en";
  $("#source-language").textContent = translateDirection === "id-en" ? "Indonesia" : "Inggris";
  $("#target-language").textContent = translateDirection === "id-en" ? "Inggris" : "Indonesia";

  const sourceText = $("#translate-input").value;
  $("#translate-input").value = $("#translate-output").textContent === "Hasil terjemahan akan muncul di sini."
    ? sourceText
    : $("#translate-output").textContent;
  $("#translate-output").textContent = "Hasil terjemahan akan muncul di sini.";
});

$("#translate-button").addEventListener("click", async (event) => {
  const input = $("#translate-input").value.trim();
  if (!input) {
    showToast("Masukkan teks yang ingin diterjemahkan.");
    return;
  }

  const button = event.currentTarget;
  button.disabled = true;
  button.textContent = "Menerjemahkan…";
  $("#translate-output").textContent = "Tara sedang menerjemahkan…";

  try {
    const data = await postJson("/api/translate", {
      text: input,
      direction: translateDirection
    });
    $("#translate-output").textContent = data.answer;
    if (data.notice) showToast(data.notice);
  } catch (error) {
    $("#translate-output").textContent = error.message;
    showToast(error.message);
  } finally {
    button.disabled = false;
    button.innerHTML = 'Terjemahkan <span>→</span>';
  }
});

const TASKS_KEY = "tara-ai-daily-tasks";

function loadTasks() {
  try {
    return JSON.parse(localStorage.getItem(TASKS_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveTasks(tasks) {
  localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  renderTasks();
}

function renderTasks() {
  const tasks = loadTasks();
  const list = $("#task-list");
  list.replaceChildren();

  tasks.forEach((task) => {
    const item = document.createElement("li");
    item.className = `task-item${task.done ? " done" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(task.done);
    checkbox.setAttribute("aria-label", "Tandai kegiatan selesai");
    checkbox.addEventListener("change", () => {
      const updated = loadTasks();
      const target = updated.find((entry) => entry.id === task.id);
      if (target) target.done = checkbox.checked;
      saveTasks(updated);
    });

    const label = document.createElement("span");
    label.textContent = task.text;

    const remove = document.createElement("button");
    remove.className = "delete-task";
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", "Hapus kegiatan");
    remove.addEventListener("click", () => {
      saveTasks(loadTasks().filter((entry) => entry.id !== task.id));
    });

    item.append(checkbox, label, remove);
    list.appendChild(item);
  });

  const completed = tasks.filter((task) => task.done).length;
  $("#task-count").textContent = tasks.length;
  $("#done-count").textContent = completed;
  $("#empty-tasks").classList.toggle("hidden", tasks.length > 0);
}

$("#task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("#task-input");
  const text = input.value.trim();
  if (!text) return;

  const tasks = loadTasks();
  tasks.push({ id: `${Date.now()}-${Math.random()}`, text, done: false });
  saveTasks(tasks);
  input.value = "";
  input.focus();
});

setGreeting();
renderTasks();