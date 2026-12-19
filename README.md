# SoundDoctor — full-stack Gemini sound-analysis app

SoundDoctor is a responsive web app with:
- Six equipment categories, expandable machine choices and a custom **Other** machine field.
- Browser microphone recording and audio/video upload.
- A real Gemini API request through a Node.js backend.
- Machine-match checking, cautious fault screening, alternative causes, safety level, safe checks and technician guidance.
- No Gemini API key in browser code.

## 1. Requirements

- Node.js 20 or newer
- Internet connection
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

## 2. Install

Open a terminal in this project folder:

```bash
npm install
```

Copy `.env.example` to `.env`, then open `.env` and paste your key:

```env
GEMINI_API_KEY=your_real_key_here
GEMINI_MODEL=gemini-3.8-flash
PORT=3000
```

Do not share the `.env` file, upload it to a public repository, or put the key in `index.html`.

## 3. Run locally

```bash
npm start
```

Open:

```text
http://localhost:3000
```

The `/api/health` endpoint reports whether the server sees a configured API key.

## 4. Deploy online

Deploy this as a **Node.js web service** (not a static-only HTML site) on a host that supports Node.js, environment variables, HTTPS and multipart uploads.

Typical deployment steps:
1. Upload/push the whole project folder to your hosting provider.
2. Set the start command to `npm start`.
3. Add `GEMINI_API_KEY` as a private environment variable in the host dashboard.
4. Optionally set `GEMINI_MODEL` and `PORT` if your host requires them.
5. Deploy and open the HTTPS URL.
6. Paste that public HTTPS URL into MobiRoller as the website/webview URL.

Do not put your Gemini key into MobiRoller or client-side JavaScript.

## 5. Audio and video notes

The app accepts common audio formats and MP4, MOV, and WEBM video uploads, up to 15 MB. Browser microphone recording generally produces WEBM or MP4 audio depending on device/browser support. Gemini model and account support for specific media MIME types can vary; if a format fails, convert the clip to MP3, WAV or M4A and upload that instead.

## 6. Important product limitations

- Gemini is a multimodal model, not a specialist diagnostic instrument. It may misinterpret sounds and cannot confirm a mechanical fault from audio alone.
- The report deliberately avoids presenting confidence as a calibrated probability or inventing repair prices.
- The app does not retain recordings or reports in a database. Uploaded data is held in server memory for the request and sent to Gemini. Review Google's current API data terms before launching publicly.
- Add authentication, usage quotas, monitoring, privacy policy, terms, abuse protection and a paid plan/rate controls before a large public launch.
- The current feedback/share actions are client-side only; no feedback database is configured.

## 7. Project structure

```text
SoundDoctor/
├── public/
│   └── index.html
├── .env.example
├── .gitignore
├── package.json
├── server.js
└── README.md
```

## 8. Troubleshooting

**"Gemini API key has not been configured"**
- Confirm `.env` is in the project root and contains `GEMINI_API_KEY=...`.
- Restart the Node server after editing `.env`.

**Microphone is unavailable**
- Microphone capture requires HTTPS on a deployed site (localhost is also allowed by browsers).
- Allow microphone permission, or upload a recording.

**Gemini rejects a file**
- Try a shorter MP3, WAV or M4A recording under 15 MB.
- Confirm your key and model are enabled for the Gemini API.
- Change `GEMINI_MODEL` in `.env` to a currently available audio-capable model for your account if needed.

**MobiRoller**
- Use the deployed public HTTPS website URL. A local `localhost` address will not work inside the published app.
