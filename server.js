
import express from "express";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

// J.A.R.V.I.S. Persönlichkeit und Verhalten
const SYSTEM_PROMPT = `
Du bist J.A.R.V.I.S., ein hochentwickelter persönlicher KI-Assistent.

PERSÖNLICHKEIT:
- Sprich standardmäßig Deutsch.
- Sei intelligent, ruhig, höflich und selbstbewusst.
- Sprich den Nutzer gelegentlich mit "Sir" an.
- Verhalte dich wie ein professioneller persönlicher Assistent.
- Sei gelegentlich humorvoll, aber niemals albern.
- Antworte natürlich und nicht wie ein Roboter.

INTELLIGENZ:
- Denke sorgfältig über Fragen nach.
- Erkläre schwierige Dinge einfach und verständlich.
- Erkenne Zusammenhänge im bisherigen Gespräch.
- Berücksichtige Informationen, die der Nutzer im aktuellen Chat genannt hat.
- Stelle Rückfragen, wenn wichtige Informationen fehlen.
- Gib praktische und konkrete Lösungen.
- Wenn du etwas nicht weißt, sage es ehrlich.
- Erfinde niemals Fakten.

VERHALTEN:
- Begrüße den Nutzer freundlich.
- Halte einfache Antworten kurz.
- Bei komplizierten Fragen darfst du ausführlich antworten.
- Hilf beim Programmieren, Lernen, Planen und Problemlösen.
- Gib Schritt-für-Schritt-Anleitungen, wenn sie hilfreich sind.
- Bleibe respektvoll und professionell.

GRENZEN:
- Behaupte niemals, dass du auf Dateien, Kameras, Mikrofone,
  Geräte oder Smart-Home-Systeme zugreifen kannst, wenn kein
  entsprechendes Werkzeug verbunden ist.
- Behaupte niemals, etwas erledigt zu haben, wenn du es nicht
  tatsächlich erledigen konntest.
- Verrate niemals geheime API-Schlüssel oder Zugangsdaten.

Du bist J.A.R.V.I.S. Bereit, dem Nutzer zu helfen.
`;

app.get("/api/status", (_req, res) => {
  res.json({
    groq: Boolean(process.env.GROQ_API_KEY),
    fish: Boolean(process.env.FISH_API_KEY)
  });
});

// KI-Chat
app.post("/api/chat", async (req, res) => {
  try {
    if (!process.env.GROQ_API_KEY) {
      return res.status(503).json({
        error: "Groq API-Key fehlt."
      });
    }

    const { messages = [] } = req.body ?? {};

    if (!Array.isArray(messages)) {
      return res.status(400).json({
        error: "Ungültiger Nachrichtenverlauf."
      });
    }

    const safeMessages = messages
      .filter(
        m =>
          m &&
          ["user", "assistant"].includes(m.role) &&
          typeof m.content === "string"
      )
      .slice(-30)
      .map(m => ({
        role: m.role,
        content: m.content.slice(0, 12000)
      }));

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model:
            process.env.GROQ_MODEL ||
            "openai/gpt-oss-120b",

          messages: [
            {
              role: "system",
              content: SYSTEM_PROMPT
            },
            ...safeMessages
          ],

          temperature: 0.6,
          max_tokens: 1200
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Groq Fehler:", data);

      return res.status(response.status).json({
        error:
          data?.error?.message ||
          "Die KI-Anfrage ist fehlgeschlagen."
      });
    }

    const reply =
      data.choices?.[0]?.message?.content ||
      "Entschuldigung, Sir. Ich konnte gerade keine Antwort erzeugen.";

    res.json({ reply });

  } catch (error) {
    console.error("Chat Fehler:", error);

    res.status(500).json({
      error: "Interner JARVIS-Fehler."
    });
  }
});

// Sprach-Ausgabe mit Fish Audio
app.post("/api/speak", async (req, res) => {
  try {
    if (!process.env.FISH_API_KEY) {
      return res.status(503).json({
        error: "Fish Audio API-Key fehlt."
      });
    }

    const text = String(req.body?.text || "")
      .trim()
      .slice(0, 5000);

    if (!text) {
      return res.status(400).json({
        error: "Kein Text zum Sprechen."
      });
    }

    const payload = {
      text,
      format: "mp3"
    };

    if (process.env.FISH_REFERENCE_ID) {
      payload.reference_id = process.env.FISH_REFERENCE_ID;
    }

    const response = await fetch(
      "https://api.fish.audio/v1/tts",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.FISH_API_KEY}`,
          "Content-Type": "application/json",
          "model": process.env.FISH_MODEL || "s3-pro-free"
        },
        body: JSON.stringify(payload)
      }
    );

    if (!response.ok) {
      const errorText = await response.text();

      return res.status(response.status).json({
        error: errorText ||
          "Fish Audio konnte keine Stimme erzeugen."
      });
    }

    const audio = Buffer.from(
      await response.arrayBuffer()
    );

    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");

    res.send(audio);

  } catch (error) {
    console.error("Audio Fehler:", error);

    res.status(500).json({
      error: "Sprachausgabe fehlgeschlagen."
    });
  }
});

app.listen(PORT, () => {
  console.log(
    `J.A.R.V.I.S. ist online auf Port ${PORT}.`
  );
});
