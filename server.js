import express from "express";
import dotenv from "dotenv";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

const SYSTEM_PROMPT = `Du bist J.A.R.V.I.S., ein persönlicher KI-Assistent.
Sprich Deutsch, sofern der Nutzer keine andere Sprache verwendet.
Sei ruhig, kompetent, höflich, präzise und gelegentlich humorvoll.
Nenne dich J.A.R.V.I.S. Behaupte niemals, Geräte, Konten oder Smart-Home-Systeme
zu steuern, wenn dafür kein echtes Tool verbunden ist.`;

app.get("/api/status", (_req, res) => {
  res.json({
    groq: Boolean(process.env.GROQ_API_KEY),
    fish: Boolean(process.env.FISH_API_KEY)
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    if (!process.env.GROQ_API_KEY) {
      return res.status(503).json({ error: "Groq API-Key fehlt. Bitte GROQ_API_KEY in .env eintragen." });
    }
    const { messages = [] } = req.body ?? {};
    if (!Array.isArray(messages)) return res.status(400).json({ error: "Ungültiger Nachrichtenverlauf." });

    const safeMessages = messages
      .filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
      .slice(-20)
      .map(m => ({ role: m.role, content: m.content.slice(0, 12000) }));

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...safeMessages],
        temperature: 0.7,
        max_tokens: 900
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data?.error?.message || "Groq-Anfrage fehlgeschlagen." });
    }
    res.json({ reply: data.choices?.[0]?.message?.content || "Ich konnte gerade keine Antwort erzeugen." });
  } catch (error) {
    res.status(500).json({ error: error.message || "Interner Serverfehler." });
  }
});

app.post("/api/speak", async (req, res) => {
  try {
    if (!process.env.FISH_API_KEY) {
      return res.status(503).json({ error: "Fish Audio API-Key fehlt. Bitte FISH_API_KEY in .env eintragen." });
    }
    const text = String(req.body?.text || "").trim().slice(0, 5000);
    if (!text) return res.status(400).json({ error: "Kein Text zum Sprechen." });

    const payload = { text, format: "mp3" };
    if (process.env.FISH_REFERENCE_ID) payload.reference_id = process.env.FISH_REFERENCE_ID;

    const response = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.FISH_API_KEY}`,
        "Content-Type": "application/json",
        "model": process.env.FISH_MODEL || "s3-pro-free"
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errorText = await response.text();
      return res.status(response.status).json({ error: errorText || "Fish Audio konnte keine Stimme erzeugen." });
    }
    const audio = Buffer.from(await response.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    res.send(audio);
  } catch (error) {
    res.status(500).json({ error: error.message || "Sprachausgabe fehlgeschlagen." });
  }
});

app.listen(PORT, () => {
  console.log(`J.A.R.V.I.S. läuft auf http://localhost:${PORT}`);
});