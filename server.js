import "dotenv/config";
import express from "express";
import helmet from "helmet";
import multer from "multer";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const allowed = /^(audio\/(mpeg|mp3|wav|wave|ogg|webm|mp4|m4a|aac|flac|3gpp)|video\/(mp4|webm|quicktime|3gpp))$/i;
    if (allowed.test(file.mimetype)) cb(null, true);
    else cb(new Error("Please upload a supported audio file (MP3, WAV, M4A, OGG, WEBM) or video (MP4, MOV, WEBM)."));
  }
});

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many analyses from this connection. Please wait a little and try again." }
});
app.use("/api/analyse", limiter);

const categories = [
  "Vehicles", "Home Machines", "Power", "Water", "Tools & Work", "Farm & Business"
];

function safeText(value, max = 180) {
  return String(value ?? "").replace(/[<>]/g, "").trim().slice(0, max);
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "SoundDoctor", aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
});

app.post("/api/analyse", upload.single("sound"), async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: "The Gemini API key has not been configured on the server. Add it to your .env file and restart SoundDoctor." });
    }
    if (!req.file) return res.status(400).json({ error: "Record or select an audio/video file first." });

    const category = safeText(req.body.category, 80);
    const machine = safeText(req.body.machine, 120);
    const brand = safeText(req.body.brand, 120);
    const when = safeText(req.body.when, 100);
    const duration = safeText(req.body.duration, 100);
    const symptoms = safeText(req.body.symptoms, 500);
    const description = safeText(req.body.description, 500);

    if (!categories.includes(category)) return res.status(400).json({ error: "Please choose a valid machine category." });
    if (!machine) return res.status(400).json({ error: "Please enter or select the machine name." });

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const prompt = `
You are SoundDoctor, a cautious sound-triage assistant for machinery and equipment.
Analyze the attached recording as evidence, not as proof. Do not pretend every fault can be diagnosed from sound.
The user says:
- Category: ${category}
- Machine: ${machine}
- Brand/model: ${brand || "Not provided"}
- When sound occurs: ${when || "Not provided"}
- How long: ${duration || "Not provided"}
- Other symptoms: ${symptoms || "None provided"}
- Additional description: ${description || "None provided"}

IMPORTANT:
1. First decide whether the recording plausibly matches the described machine. If the sound is clearly unrelated, set machine_match to "no". If uncertain, set "uncertain". Never force a diagnosis.
2. If audio is silent, too noisy, too short, corrupted, or unclear, say so and request a better recording. Do not invent a fault.
3. Describe audible characteristics only when genuinely discernible (clicking, grinding, squealing, knocking, humming, rattling, etc.).
4. Give a likely issue only when supported. Give 1-3 alternatives. Confidence is a cautious qualitative estimate, not a calibrated probability.
5. Give safe, simple checks only. Never instruct users to open electrical equipment, touch moving parts, work on live circuits, bypass safety systems, open pressurised systems, or perform dangerous vehicle repairs.
6. For fuel generators, warn that they must only be operated outdoors due to carbon monoxide. For burning smell, smoke, sparks, overheating, fuel leaks, severe vibration, brakes/steering/tyres, gas, high voltage, or pressure systems, prioritize stopping use and a qualified technician.
7. Do not make up local repair prices. Set estimated_cost to "Not available — request a local technician quote" unless a reliable cost estimate is actually supportable; prefer not to estimate.
8. Explain that this is an AI screening result, not a confirmed mechanical inspection.
9. Respond ONLY with valid JSON matching the requested structure. Keep wording concise and understandable to a non-expert.
`;

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [{
        role: "user",
        parts: [
          { inlineData: { mimeType: req.file.mimetype, data: req.file.buffer.toString("base64") } },
          { text: prompt }
        ]
      }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            machine_match: { type: "STRING", enum: ["yes", "no", "uncertain"] },
            match_explanation: { type: "STRING" },
            sound_observed: { type: "STRING" },
            audio_quality: { type: "STRING" },
            likely_problem: { type: "STRING" },
            confidence: { type: "STRING" },
            explanation: { type: "STRING" },
            danger_level: { type: "STRING", enum: ["Low", "Medium", "High", "Emergency", "Unknown"] },
            danger_reason: { type: "STRING" },
            other_possibilities: { type: "ARRAY", items: { type: "STRING" } },
            can_continue_using: { type: "STRING" },
            safe_checks: { type: "ARRAY", items: { type: "STRING" } },
            stop_using_if: { type: "ARRAY", items: { type: "STRING" } },
            recommended_professional: { type: "STRING" },
            estimated_cost: { type: "STRING" },
            next_recording_tip: { type: "STRING" }
          },
          required: [
            "machine_match", "match_explanation", "sound_observed", "audio_quality",
            "likely_problem", "confidence", "explanation", "danger_level", "danger_reason",
            "other_possibilities", "can_continue_using", "safe_checks", "stop_using_if",
            "recommended_professional", "estimated_cost", "next_recording_tip"
          ]
        },
        temperature: 0.2
      }
    });

    let report;
    try {
      const raw = response.text || "";
      report = JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
    } catch {
      console.error("Gemini returned non-JSON output:", response.text);
      return res.status(502).json({ error: "The AI returned an unreadable report. Please try another recording." });
    }

    res.json({ report, model: MODEL });
  } catch (error) {
    console.error("SoundDoctor analysis error:", error);
    const message = error?.message || "Unexpected analysis error.";
    if (/API key|permission|unauthorized|invalid argument/i.test(message)) {
      return res.status(502).json({ error: "Gemini could not accept this request. Check that your API key is valid and that the selected model is available." });
    }
    res.status(500).json({ error: message.slice(0, 260) });
  }
});

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE"
      ? "This file is larger than 15 MB. Please use a shorter recording."
      : "The upload could not be processed.";
    return res.status(400).json({ error: message });
  }
  res.status(400).json({ error: err.message || "Invalid request." });
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => {
  console.log(`SoundDoctor running at http://localhost:${PORT}`);
  if (!process.env.GEMINI_API_KEY) console.log("Add GEMINI_API_KEY to .env to enable real AI analysis.");
});
