import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs/operators';

export type AiProvider = 'mock' | 'gemini' | 'openai' | 'custom';

export interface AiRequestOptions {
  provider: AiProvider;
  maskedText: string;
  prompt: string;
  apiKey?: string;
  model?: string;
  customEndpoint?: string;
  uiLang?: string;
}

@Injectable({
  providedIn: 'root'
})
export class LlmApiService {
  private readonly SYSTEM_PROMPT = `[SYSTEM INSTRUCTION: STRICT PRIVACY PRESERVATION]
You are a privacy-preserving AI assistant.
The document below has been anonymized: every sensitive value was replaced with an uppercase bracketed placeholder token like [PERSON_1], [EMAIL_1], [PHONE_1], [IBAN_1], [ADDRESS_1], [ORG_1], [NATIONAL_ID_1], etc.

CRITICAL RULES:
1. Preserve EVERY bracketed placeholder token (matching [TYPE_NUMBER]) EXACTLY as written, character-for-character.
2. NEVER rename, translate, remove, invent, or alter placeholder tokens or their numbers.
3. Answer the user's request clearly based strictly on the masked document.`;

  constructor(private http: HttpClient) {}

  /**
   * Formats a ready-to-paste prompt for external AI web apps (ChatGPT, Claude, DeepSeek).
   */
  public buildExternalPrompt(maskedText: string, prompt: string): string {
    const cleanPrompt = (prompt || 'Analyze and summarize the key points of this document.').trim();
    return `${this.SYSTEM_PROMPT}\n\nUSER REQUEST:\n${cleanPrompt}\n\nANONYMIZED DOCUMENT:\n${maskedText}`;
  }

  public analyzeWithAI(options: AiRequestOptions): Observable<string> {
    const {
      provider,
      maskedText,
      prompt = 'Summarize key points.',
      apiKey = '',
      model = '',
      customEndpoint = '',
      uiLang = 'en'
    } = options;

    if (provider === 'mock') {
      return of(this.buildDynamicMockResponse(maskedText, prompt, uiLang)).pipe(delay(900));
    }

    const trimmedKey = apiKey.trim();
    const userMessage = `USER PROMPT: ${prompt}\n\nMASKED DOCUMENT:\n${maskedText}`;

    if (provider === 'gemini') {
      if (!trimmedKey) {
        return new Observable(obs => obs.error('Gemini API Key is required.'));
      }
      const geminiModel = model.trim() || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(trimmedKey)}`;
      const body = {
        systemInstruction: {
          parts: [{ text: this.SYSTEM_PROMPT }]
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userMessage }]
          }
        ]
      };

      return new Observable<string>(observer => {
        this.http.post<any>(url, body).subscribe({
          next: res => {
            const text = res?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!text) {
              observer.error('Gemini API returned an empty response.');
              return;
            }
            observer.next(text);
            observer.complete();
          },
          error: err => {
            observer.error(err?.error?.error?.message || err?.message || 'Gemini API request failed.');
          }
        });
      });
    }

    // OpenAI or OpenAI-compatible custom endpoint (Groq, OpenRouter, local Ollama, etc.)
    const endpoint =
      provider === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : customEndpoint.trim() || 'http://localhost:11434/v1/chat/completions';

    if (provider === 'openai' && !trimmedKey) {
      return new Observable(obs => obs.error('OpenAI API Key is required.'));
    }

    const chosenModel =
      model.trim() || (provider === 'openai' ? 'gpt-4o-mini' : 'llama-3.1-8b-instant');

    let headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    if (trimmedKey) {
      headers = headers.set('Authorization', `Bearer ${trimmedKey}`);
    }

    const body = {
      model: chosenModel,
      temperature: 0.2,
      messages: [
        { role: 'system', content: this.SYSTEM_PROMPT },
        { role: 'user', content: userMessage }
      ]
    };

    return new Observable<string>(observer => {
      this.http.post<any>(endpoint, body, { headers }).subscribe({
        next: res => {
          const text = res?.choices?.[0]?.message?.content;
          if (!text) {
            observer.error('LLM endpoint returned an empty response.');
            return;
          }
          observer.next(text);
          observer.complete();
        },
        error: err => {
          observer.error(err?.error?.error?.message || err?.message || 'AI endpoint request failed.');
        }
      });
    });
  }

  private buildDynamicMockResponse(maskedText: string, prompt: string, uiLang: string): string {
    const tokenMatches = Array.from(new Set(maskedText.match(/\[[A-Z_]+_\d+\]/g) || []));
    const pick = (prefix: string) => tokenMatches.filter(t => t.startsWith(`[${prefix}_`));

    const persons = pick('PERSON');
    const orgs = pick('ORG');
    const emails = pick('EMAIL');
    const phones = pick('PHONE');
    const addresses = pick('ADDRESS');
    const ids = [...pick('NATIONAL_ID'), ...pick('PASSPORT_ID'), ...pick('TAX_ID')];
    const finance = [...pick('IBAN'), ...pick('CREDIT_CARD'), ...pick('FINANCIAL')];
    const otherTokens = tokenMatches.slice(0, 8);

    const subjectRef = persons[0] || otherTokens[0] || '[SUBJECT]';
    const contactList = [...emails.slice(0, 2), ...phones.slice(0, 2)].join(', ') || (uiLang === 'tr' ? 'belirtilmedi' : 'not specified');

    if (uiLang === 'tr') {
      const lines = [
        `🤖 Simülasyon Yapay Zeka Yanıtı (Sunucuya yalnızca maskeli [TOKEN] verileri gönderildi):`,
        ``,
        `İstek: "${prompt}"`,
        ``,
        `1. Belge Özeti:`,
        `   - İlgili Kişi / Kayıt: ${subjectRef}${orgs[0] ? ` (${orgs[0]})` : ''}`,
        `   - İletişim Kanalları: ${contactList}`,
      ];
      if (addresses.length > 0) lines.push(`   - Kayıtlı Adres: ${addresses[0]}`);
      if (ids.length > 0) lines.push(`   - Kimlik / Resmî Numaralar: ${ids.slice(0, 3).join(', ')}`);
      if (finance.length > 0) lines.push(`   - Finansal Bilgiler: ${finance.slice(0, 3).join(', ')}`);
      lines.push(``);
      lines.push(`2. Önerilen İşlem:`);
      lines.push(`   - ${subjectRef} için doğrulama bildirimi ${emails[0] || phones[0] || subjectRef} üzerinden iletilebilir.`);
      lines.push(``);
      lines.push(`(Korunan maske sayısı: ${tokenMatches.length} — Gerçek kişisel veriler hiçbir sunucuya iletilmedi.)`);
      return lines.join('\n');
    }

    const lines = [
      `🤖 Simulated AI Analysis (Only anonymized [TOKEN] placeholders were visible to the AI):`,
      ``,
      `Prompt: "${prompt}"`,
      ``,
      `1. Extracted Summary:`,
      `   - Primary Subject: ${subjectRef}${orgs[0] ? ` (${orgs[0]})` : ''}`,
      `   - Contact Details: ${contactList}`,
    ];
    if (addresses.length > 0) lines.push(`   - Address on File: ${addresses[0]}`);
    if (ids.length > 0) lines.push(`   - Official Identifiers: ${ids.slice(0, 3).join(', ')}`);
    if (finance.length > 0) lines.push(`   - Financial Records: ${finance.slice(0, 3).join(', ')}`);
    lines.push(``);
    lines.push(`2. Next Actions:`);
    lines.push(`   - Send follow-up confirmation to ${subjectRef} via ${emails[0] || phones[0] || subjectRef}.`);
    lines.push(``);
    lines.push(`(Preserved ${tokenMatches.length} anonymized tokens with zero raw PII leakage.)`);
    return lines.join('\n');
  }
}
