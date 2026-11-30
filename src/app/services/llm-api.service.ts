import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs/operators';

@Injectable({
  providedIn: 'root'
})
export class LlmApiService {
  private readonly SYSTEM_PROMPT = `
[SYSTEM INSTRUCTION: STRICT PRIVACY RULE]
You are a privacy-enforcing AI system.
The provided text contains anonymized entity tags formatted as [PERSON_1], [EMAIL_1], [PHONE_1], [ORG_1], [CUSTOM_1].

RULES:
1. Preserve all bracketed tags (e.g. [PERSON_1], [EMAIL_1]) exactly as written. DO NOT replace, guess, or remove them.
2. Answer the user prompt based strictly on the masked document.
`;

  constructor(private http: HttpClient) {}

  public analyzeWithAI(
    maskedText: string,
    prompt: string = 'Summarize key points.',
    useMock: boolean = true,
    apiKey?: string
  ): Observable<string> {
    const fullPrompt = `${this.SYSTEM_PROMPT}\n\nUSER PROMPT: ${prompt}\n\nMASKED DOCUMENT:\n${maskedText}`;

    if (useMock || !apiKey) {
      const mockResponse = `AI Analysis Result:

1. Summary of Information:
   - [PERSON_1] representing [ORG_1] submitted the primary request.
   - Contact details recorded under [EMAIL_1] and [PHONE_1].

2. Key Action Items:
   - Schedule follow-up discussion with [PERSON_1] regarding project deliverables for [ORG_1].
   - Dispatch official confirmation to [EMAIL_1].

(Preserved all entity tags [PERSON_1], [EMAIL_1], [PHONE_1], [ORG_1] without leaking real data.)`;

      return of(mockResponse).pipe(delay(2000));
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const body = {
      contents: [{ parts: [{ text: fullPrompt }] }]
    };

    return new Observable<string>(observer => {
      this.http.post<any>(url, body).subscribe({
        next: res => {
          const text = res?.candidates?.[0]?.content?.parts?.[0]?.text || 'No AI response generated.';
          observer.next(text);
          observer.complete();
        },
        error: err => {
          observer.error(err?.error?.error?.message || 'API request failed.');
        }
      });
    });
  }
}
