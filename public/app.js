const $ = (id) => document.getElementById(id);
const messages = [];
let busy = false;
let currentAudio = null;

function log(text) {
  const p = document.createElement("p");
  const t = document.createElement("time");
  t.textContent = new Date().toLocaleTimeString("de-DE", {hour:"2-digit", minute:"2-digit"});
  p.append(t, document.createTextNode(" " + text));
  $("logList").prepend(p);
  while ($("logList").children.length > 5) $("logList").lastChild.remove();
}
function addMessage(role, text) {
  const row = document.createElement("div");
  row.className = `message ${role}`;
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  const name = document.createElement("b");
  name.textContent = role === "user" ? "SIE" : "J.A.R.V.I.S.";
  const content = document.createElement("div");
  content.textContent = text;
  bubble.append(name, content);
  row.append(bubble);
  $("chat").append(row);
  $("chat").scrollTop = $("chat").scrollHeight;
  $("messageCount").textContent = `${messages.length} MESSAGES`;
}
async function checkStatus() {
  try {
    const s = await fetch("/api/status").then(r => r.json());
    $("groqDot").classList.toggle("on", s.groq);
    $("fishDot").classList.toggle("on", s.fish);
    $("groqText").textContent = s.groq ? "API KEY CONFIGURED" : "API KEY MISSING";
    $("fishText").textContent = s.fish ? "API KEY CONFIGURED" : "API KEY MISSING";
    $("voiceStatus").textContent = s.fish ? "ONLINE" : "OFFLINE";
    $("voiceLink").textContent = s.fish ? "ONLINE" : "OFFLINE";
    $("systemLabel").textContent = s.groq ? "CORE LINK ESTABLISHED" : "SETUP REQUIRED";
    $("statusWord").textContent = s.groq ? "ONLINE" : "SETUP";
    $("coreState").textContent = s.groq ? "READY" : "CONFIG";
  } catch {
    $("systemLabel").textContent = "SERVER OFFLINE";
    $("statusWord").textContent = "OFFLINE";
  }
}
async function speak(text) {
  try {
    const response = await fetch("/api/speak", {
      method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({text})
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      log(err.error || "Fish Audio nicht verfügbar.");
      return;
    }
    if (currentAudio) currentAudio.pause();
    const blob = await response.blob();
    currentAudio = new Audio(URL.createObjectURL(blob));
    await currentAudio.play();
  } catch { log("Sprachausgabe fehlgeschlagen."); }
}
async function sendMessage(text) {
  text = text.trim();
  if (!text || busy) return;
  busy = true;
  $("sendBtn").disabled = true;
  messages.push({role:"user", content:text});
  addMessage("user", text);
  $("messageInput").value = "";
  $("statusWord").textContent = "PROCESSING";
  $("coreState").textContent = "THINKING";
  log("Eingabe empfangen.");
  const pending = document.createElement("div");
  pending.className = "message assistant";
  pending.innerHTML = '<div class="bubble"><b>J.A.R.V.I.S.</b><div>Analysiere Anfrage…</div></div>';
  $("chat").append(pending);
  try {
    const response = await fetch("/api/chat", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({messages})
    });
    const data = await response.json();
    pending.remove();
    if (!response.ok) throw new Error(data.error || "Anfrage fehlgeschlagen.");
    messages.push({role:"assistant", content:data.reply});
    addMessage("assistant", data.reply);
    log("Antwort generiert.");
    if ($("speakToggle").checked) await speak(data.reply);
  } catch (err) {
    pending.remove();
    addMessage("assistant", `Verbindungsfehler: ${err.message}`);
    log("Fehler bei der Verarbeitung.");
  } finally {
    busy = false;
    $("sendBtn").disabled = false;
    $("statusWord").textContent = "STANDBY";
    $("coreState").textContent = "READY";
    $("messageInput").focus();
  }
}
$("chatForm").addEventListener("submit", e => {
  e.preventDefault();
  sendMessage($("messageInput").value);
});
document.querySelectorAll(".quick").forEach(btn => btn.addEventListener("click", () => sendMessage(btn.dataset.prompt)));
$("micBtn").addEventListener("click", () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    log("Spracheingabe wird von diesem Browser nicht unterstützt. Bitte Tastatur-Diktat des iPads verwenden.");
    $("messageInput").focus();
    return;
  }
  const recognition = new SpeechRecognition();
  recognition.lang = "de-DE";
  recognition.interimResults = false;
  recognition.onstart = () => log("Ich höre zu…");
  recognition.onresult = e => {
    $("messageInput").value = e.results[0][0].transcript;
    $("messageInput").focus();
  };
  recognition.onerror = () => log("Spracheingabe konnte nicht gestartet werden.");
  recognition.start();
});
function tick() {
  $("clock").textContent = new Date().toLocaleTimeString("de-DE");
}
tick(); setInterval(tick, 1000); checkStatus();
