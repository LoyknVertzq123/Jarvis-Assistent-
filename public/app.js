
const messages = document.getElementById("messages");
const form = document.getElementById("chatForm");
const input = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");

let conversation = [];
let voiceEnabled = false;
let busy = false;

function addMessage(role, text) {
  const article = document.createElement("article");
  article.className = `message ${role}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "assistant" ? "J" : "S";

  const body = document.createElement("div");
  body.className = "message-body";

  const name = document.createElement("div");
  name.className = "message-name";
  name.textContent = role === "assistant" ? "J.A.R.V.I.S." : "SIR";

  const time = document.createElement("time");
  time.textContent = new Date().toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit"
  });

  name.appendChild(time);

  const paragraph = document.createElement("p");
  paragraph.textContent = text;

  body.append(name, paragraph);
  article.append(avatar, body);
  messages.appendChild(article);

  messages.scrollTop = messages.scrollHeight;

  return paragraph;
}

function updateClock() {
  const clock = document.getElementById("clock");

  if (clock) {
    clock.textContent = new Date().toLocaleTimeString("de-DE", {
      hour: "2-digit",
      minute: "2-digit"
    });
  }
}

setInterval(updateClock, 1000);
updateClock();

async function checkStatus() {
  try {
    const response = await fetch("/api/status");
    const status = await response.json();

    document.getElementById("groqStatus").textContent =
      status.groq ? "Online ✓" : "Fehlt ✕";

    document.getElementById("fishStatus").textContent =
      status.fish ? "Online ✓" : "Fehlt ✕";

    document.getElementById("groqDetail").textContent =
      status.groq ? "Verbunden" : "Nicht verbunden";

    document.getElementById("fishDetail").textContent =
      status.fish ? "Bereit" : "Nicht verbunden";

    document.getElementById("systemLabel").textContent =
      status.groq ? "SYSTEM ONLINE" : "SYSTEM PRÜFEN";

    document.getElementById("systemDetail").textContent =
      status.groq ? "Bereit, Sir." : "Groq-Verbindung fehlt";

  } catch (error) {
    document.getElementById("systemLabel").textContent = "OFFLINE";
    document.getElementById("systemDetail").textContent =
      "Server nicht erreichbar";
  }
}

async function speak(text) {
  if (!voiceEnabled) return;

  try {
    const response = await fetch("/api/speak", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ text })
    });

    if (!response.ok) {
      throw new Error("Sprachausgabe fehlgeschlagen.");
    }

    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);

    audio.onended = () => URL.revokeObjectURL(audioUrl);
    await audio.play();

  } catch (error) {
    console.error("Audio:", error);
    document.getElementById("voiceHint").textContent =
      "Sprachausgabe konnte nicht gestartet werden.";
  }
}

async function sendMessage(text) {
  text = text.trim();

  if (!text || busy) return;

  busy = true;
  sendButton.disabled = true;

  addMessage("user", text);
  conversation.push({
    role: "user",
    content: text
  });

  input.value = "";

  const loading = addMessage("assistant", "Einen Moment, Sir...");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: conversation
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "KI-Verbindung fehlgeschlagen.");
    }

    const reply = data.reply ||
      "Entschuldigung, Sir. Ich konnte keine Antwort erzeugen.";

    loading.textContent = reply;

    conversation.push({
      role: "assistant",
      content: reply
    });

    if (conversation.length > 30) {
      conversation = conversation.slice(-30);
    }

    if (voiceEnabled) {
      await speak(reply);
    }

  } catch (error) {
    loading.textContent = "Verbindungsfehler: " + error.message;
  } finally {
    busy = false;
    sendButton.disabled = false;
    input.focus();
    messages.scrollTop = messages.scrollHeight;
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(input.value);
});

input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

document.getElementById("voiceToggle").addEventListener("click", () => {
  voiceEnabled = !voiceEnabled;

  document.getElementById("voiceToggleText").textContent =
    voiceEnabled ? "Sprachausgabe: An" : "Sprachausgabe: Aus";

  document.getElementById("voiceHint").textContent =
    voiceEnabled
      ? "J.A.R.V.I.S. spricht jetzt."
      : "Sprachausgabe ist deaktiviert.";
});

document.getElementById("clearChat").addEventListener("click", () => {
  conversation = [];
  messages.replaceChildren();

  addMessage(
    "assistant",
    "Chat zurückgesetzt, Sir. Ich bin wieder bereit. 🌙"
  );
});

document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt);
  });
});

// Mikrofon-Eingabe, sofern der Browser sie unterstützt
const micButton = document.getElementById("micButton");
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognition) {
  const recognition = new SpeechRecognition();

  recognition.lang = "de-DE";
  recognition.continuous = false;
  recognition.interimResults = false;

  micButton.addEventListener("click", () => {
    recognition.start();
    micButton.textContent = "🔴";
  });

  recognition.onresult = event => {
    input.value = event.results[0][0].transcript;
    micButton.textContent = "🎙";
    input.focus();
  };

  recognition.onend = () => {
    micButton.textContent = "🎙";
  };

  recognition.onerror = () => {
    micButton.textContent = "🎙";
  };
} else {
  micButton.disabled = true;
  micButton.title = "Spracheingabe wird von diesem Browser nicht unterstützt.";
}

checkStatus();
