# 🛡️ PII-Shield: Client-Side File PII Masking, OCR & AI Demasking Gateway

[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [العربية](README.ar.md)

[![Angular](https://img.shields.io/badge/Angular-16-DD0031?style=for-the-badge&logo=angular&logoColor=white)](https://angular.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-3.3-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Tesseract.js](https://img.shields.io/badge/OCR-Tesseract.js_v5-5C6BC0?style=for-the-badge)](https://github.com/naptha/tesseract.js)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg?style=for-the-badge)](LICENSE)

> **Live Web App (GitHub Pages):** **[https://human-centered-computing.github.io/pii-shield/](https://human-centered-computing.github.io/pii-shield/)**

**PII-Shield** is a privacy-first, **100% client-side** web application that masks sensitive personal data (PII / KVKK / GDPR) inside any document before sending it to an AI model (ChatGPT, Claude, Gemini, OpenAI, or local Ollama), and then **automatically restores (demasks)** the original values in the AI's response.

No raw files, text, or unmasked personal data ever leave your browser.

---

## 🔄 How It Works (End-to-End Privacy Workflow)

```mermaid
flowchart LR
    A["1. Upload File / Paste Text\n(PDF, OCR, DOCX, TXT, CSV, MD, JSON, Image)"] --> B["2. Client-Side Masking\n(Rules + Optional Browser BERT NER + HITL)"]
    B --> C["3. Safe AI Query\n(Gemini, OpenAI, Ollama, or Copy to ChatGPT/Claude)"]
    C --> D["4. Reverse Demasker\n(Restores Original Values & Downloads Restored File)"]
```

1. **Upload Any Document or Image:** Drag and drop `.pdf` (both digital text-layer and scanned raster PDFs via built-in Tesseract.js OCR), `.docx`, `.udf` (UYAP Document Format), `.txt`, `.csv`, `.md`, `.json`, `.yaml`, or images (`.png`, `.jpg`, `.webp`).
2. **Automatic & Manual Masking (100% in Browser):**
   - Replaces names, organizations, TCKN/SSN, passports, IBANs, credit cards, addresses, phone numbers, emails, API keys, passwords, and KVKK special-category fields with numbered tokens like `[PERSON_1]`, `[IBAN_1]`, `[ADDRESS_1]`.
   - Optionally enable **AI NER (BERT)** to run quantized Transformers (`@xenova/transformers`) inside a browser Web Worker for unstructured prose.
   - Use **Human-in-the-Loop (HITL)** editing to add/remove masks or export/import your token dictionary (`.json`).
3. **Query AI Without Data Leaks:**
   - Use the **Built-in AI Gateway** (Offline Demo Simulation, Google Gemini, OpenAI, or Custom/Local Ollama endpoint), **or** click **Copy AI Prompt + Masked** to paste safely into ChatGPT/Claude/DeepSeek.
4. **Restore Original Values (Demasking):**
   - The AI response returns containing only `[TOKEN]` tags.
   - **PII-Shield** automatically replaces every `[TOKEN]` back to its original real value in the **Restored Output** or **Reverse Demasker** panel, ready to copy or download.

---

## ✨ Key Features

- **100% Client-Side Execution:** All parsing, OCR, BERT NER, masking, and demasking run strictly in browser RAM & Web Workers.
- **Hybrid PDF & Image OCR:** Self-hosted `pdfjs-dist` worker + `tesseract.js` v5 LSTM (Turkish + English) with contrast stretching and adaptive thresholding.
- **Priority-Based Non-Overlapping Engine:** Ensures emails, addresses, secrets, and compound IDs are never split or partially exposed.
- **Bidirectional Key Management:** Session persistence + Export/Import `.json` key dictionary for long ChatGPT/Claude sessions.
- **Multi-Language UI:** Türkçe, English, Deutsch, Français, Español.

---

## 🚀 Run Locally

### Node.js / Angular CLI
```bash
git clone https://github.com/human-centered-computing/pii-shield.git
cd pii-shield
npm install
npm start
```
Open `http://localhost:4200`.

### Docker
```bash
docker build -t pii-shield .
docker run -d -p 8080:80 pii-shield
```
Open `http://localhost:8080`.

---

## 🌐 Deploying on GitHub Pages

This repository includes [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) configured for automatic deployment:
1. Go to **Settings → Pages** in this repository.
2. Set **Build and deployment → Source** to **GitHub Actions**.
3. Every push to `main` builds with `--base-href /pii-shield/` and publishes directly to `https://human-centered-computing.github.io/pii-shield/`.

---

## 📜 License

Licensed under the [GNU Affero General Public License v3.0 (AGPL-3.0)](LICENSE).
