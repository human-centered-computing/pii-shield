import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { PiiShieldService, DictionaryRecord, EntityType, NerStatus } from '../../services/pii-shield.service';
import { LlmApiService, AiProvider } from '../../services/llm-api.service';
import { TranslationService, LanguageCode, LanguageOption, UiTranslations } from '../../services/translation.service';
import { FileUploaderComponent, ExtractedFileInfo } from '../file-uploader/file-uploader.component';

@Component({
  selector: 'app-shield-editor',
  standalone: true,
  imports: [CommonModule, FormsModule, FileUploaderComponent],
  templateUrl: './shield-editor.component.html'
})
export class ShieldEditorComponent implements OnInit, OnDestroy {
  public selectedLangCode: LanguageCode = 'tr';
  public t!: UiTranslations;
  public languages: LanguageOption[] = [];

  public rawText: string = '';
  public maskedText: string = '';
  public restoredInitialText: string = '';
  public isOriginalViewMode: boolean = false;
  public uploadedFileName: string = 'document';
  public uploadedFileExt: string = 'txt';

  public fullKvkkMode: boolean = false;
  public useAiNer: boolean = false;
  public nerStatus: NerStatus = { state: 'idle', progress: 0, message: '' };

  public userPrompt: string = '';
  public language: string = 'multi';

  public isMasking: boolean = false;
  public isSendingToAi: boolean = false;
  public aiProvider: AiProvider = 'mock';
  public apiKey: string = '';
  public aiModel: string = 'gemini-2.5-flash';
  public customEndpoint: string = 'http://localhost:11434/v1/chat/completions';
  public aiErrorMessage: string = '';

  public aiResponseRaw: string = '';
  public aiResponseDemasked: string = '';
  public aiRestoredCount: number = 0;
  public showRawAiResponse: boolean = false;

  public copySuccess: boolean = false;
  public copyMaskedSuccess: boolean = false;
  public copyForAiSuccess: boolean = false;

  // External AI Response Unmasker State
  public externalAiText: string = '';
  public externalDemaskedText: string = '';
  public externalRestoredCount: number = 0;
  public externalUnresolvedTokens: string[] = [];
  public copyExternalSuccess: boolean = false;
  public dictStatusMessage: string = '';

  // Interactive Selection Floating Menu State
  public selectedText: string = '';
  public showSelectionMenu: boolean = false;
  public menuTop: number = 0;
  public menuLeft: number = 0;

  public manualWord: string = '';
  public manualType: EntityType = 'CUSTOM';
  public dictionaryRecords: DictionaryRecord[] = [];

  private textSubject = new Subject<string>();
  private sub!: Subscription;
  private nerSub!: Subscription;

  constructor(
    private piiShieldService: PiiShieldService,
    private llmApiService: LlmApiService,
    private translationService: TranslationService,
    private cdr: ChangeDetectorRef
  ) {
    this.languages = this.translationService.languages;
  }

  ngOnInit() {
    let savedLang: LanguageCode = 'tr';
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('pii_shield_lang') as LanguageCode;
      if (stored && ['tr', 'en', 'de', 'fr', 'es'].includes(stored)) {
        savedLang = stored;
      }
    }

    this.updateLanguageUi(savedLang, true);
    this.nerSub = this.piiShieldService.nerStatus$.subscribe(status => {
      this.nerStatus = status;
      this.cdr.detectChanges();
    });

    this.sub = this.textSubject.pipe(debounceTime(300)).subscribe(t => this.processMasking(t));
    this.processMasking(this.rawText);
  }

  ngOnDestroy() {
    if (this.sub) this.sub.unsubscribe();
    if (this.nerSub) this.nerSub.unsubscribe();
  }

  public onUiLanguageChange(code: LanguageCode): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('pii_shield_lang', code);
    }
    this.updateLanguageUi(code, false);
    this.piiShieldService.resetDictionary();
    this.processMasking(this.rawText);
  }

  public async setKvkkMode(isDeepMode: boolean): Promise<void> {
    this.fullKvkkMode = isDeepMode;
    this.piiShieldService.resetDictionary();
    await this.processMasking(this.rawText);
  }

  public async toggleAiNer(): Promise<void> {
    this.useAiNer = !this.useAiNer;
    this.piiShieldService.resetDictionary();
    await this.processMasking(this.rawText);
  }

  public onAiProviderChange(provider: AiProvider): void {
    this.aiProvider = provider;
    this.aiErrorMessage = '';
    if (provider === 'gemini') {
      this.aiModel = 'gemini-2.5-flash';
    } else if (provider === 'openai') {
      this.aiModel = 'gpt-4o-mini';
    } else if (provider === 'custom') {
      this.aiModel = 'llama3.1';
    }
  }

  private updateLanguageUi(code: LanguageCode, isInitial: boolean): void {
    this.selectedLangCode = code;
    this.t = this.translationService.getTranslation(code);

    const langOpt = this.languages.find(l => l.code === code);
    this.language = langOpt ? langOpt.nlpLang : 'en';

    if (isInitial || !this.rawText.trim()) {
      this.rawText = this.t.sampleText;
      this.userPrompt = this.t.samplePrompt;
    }
  }

  public onRawTextChange(t: string) {
    this.rawText = t;
    this.textSubject.next(t);
  }

  public onFileTextExtracted(t: string) {
    this.rawText = t;
    this.isOriginalViewMode = false;
    this.piiShieldService.resetDictionary();
    this.processMasking(t);
  }

  public onFileProcessed(info: ExtractedFileInfo) {
    const dotIdx = info.name.lastIndexOf('.');
    this.uploadedFileName = dotIdx > 0 ? info.name.slice(0, dotIdx) : info.name;
    this.uploadedFileExt = ['txt', 'csv', 'tsv', 'md', 'json', 'xml', 'yaml', 'yml', 'log'].includes(info.ext)
      ? info.ext
      : 'txt';
  }

  public async processMasking(t: string) {
    if (!t.trim()) {
      this.maskedText = '';
      this.restoredInitialText = '';
      this.piiShieldService.resetDictionary();
      this.updateDict();
      this.externalDemaskedText = '';
      this.cdr.detectChanges();
      return;
    }
    this.isMasking = true;
    this.cdr.detectChanges();

    try {
      // Phase 1: Instant rule-based pass so UI responds in <10ms
      if (this.useAiNer) {
        this.piiShieldService.resetDictionary();
        this.maskedText = await this.piiShieldService.maskData(t, this.language, this.fullKvkkMode, false);
        this.restoredInitialText = this.piiShieldService.demaskData(this.maskedText);
        this.updateDict();
        this.cdr.detectChanges();

        // Phase 2: Enhance with Web Worker BERT NER
        this.piiShieldService.resetDictionary();
        this.maskedText = await this.piiShieldService.maskData(t, this.language, this.fullKvkkMode, true);
      } else {
        this.maskedText = await this.piiShieldService.maskData(t, this.language, this.fullKvkkMode, false);
      }

      this.restoredInitialText = this.piiShieldService.demaskData(this.maskedText);
      this.updateDict();

      if (this.externalAiText) {
        this.demaskExternalText();
      }
    } finally {
      this.isMasking = false;
      this.cdr.detectChanges();
    }
  }

  // --- Interactive Selection Tagging ---
  public onTextMouseUp(_event: MouseEvent): void {
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) {
      const text = selection.toString().trim();
      if (text.length >= 1 && !text.startsWith('[')) {
        this.selectedText = text;
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();

        this.menuTop = Math.max(10, rect.top - 48);
        this.menuLeft = Math.max(10, Math.min(window.innerWidth - 320, rect.left));
        this.showSelectionMenu = true;
        this.cdr.detectChanges();
        return;
      }
    }
    setTimeout(() => {
      if (!this.selectedText) {
        this.showSelectionMenu = false;
        this.cdr.detectChanges();
      }
    }, 200);
  }

  public tagSelection(type: EntityType): void {
    if (!this.selectedText) return;
    this.maskedText = this.piiShieldService.addManualMask(
      this.selectedText,
      this.maskedText,
      type
    );
    this.restoredInitialText = this.piiShieldService.demaskData(this.maskedText);
    this.updateDict();
    this.showSelectionMenu = false;
    this.selectedText = '';
    window.getSelection()?.removeAllRanges();
    if (this.externalAiText) {
      this.demaskExternalText();
    }
    this.cdr.detectChanges();
  }

  public restoreInitialText() {
    this.isOriginalViewMode = true;
    this.restoredInitialText = this.piiShieldService.demaskData(this.maskedText);
    this.cdr.detectChanges();
  }

  public showMaskedView() {
    this.isOriginalViewMode = false;
    this.cdr.detectChanges();
  }

  public addManualToken() {
    if (!this.manualWord.trim()) return;
    this.maskedText = this.piiShieldService.addManualMask(this.manualWord, this.maskedText, this.manualType);
    this.restoredInitialText = this.piiShieldService.demaskData(this.maskedText);
    this.updateDict();
    this.manualWord = '';
    if (this.externalAiText) {
      this.demaskExternalText();
    }
    this.cdr.detectChanges();
  }

  public removeToken(token: string) {
    this.maskedText = this.piiShieldService.removeMask(token, this.maskedText);
    this.restoredInitialText = this.piiShieldService.demaskData(this.maskedText);
    this.updateDict();
    if (this.externalAiText) {
      this.demaskExternalText();
    }
    this.cdr.detectChanges();
  }

  public clearSessionAndReset(): void {
    this.piiShieldService.resetDictionary();
    this.rawText = '';
    this.maskedText = '';
    this.restoredInitialText = '';
    this.aiResponseRaw = '';
    this.aiResponseDemasked = '';
    this.externalAiText = '';
    this.externalDemaskedText = '';
    this.updateDict();
    this.cdr.detectChanges();
  }

  public exportDictionary(): void {
    const json = this.piiShieldService.exportDictionaryJson();
    this.triggerDownload(json, `${this.uploadedFileName}-pii-key.json`, 'application/json;charset=utf-8');
  }

  public onImportDictionarySelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    file.text().then(content => {
      try {
        const count = this.piiShieldService.importDictionaryJson(content);
        this.updateDict();
        this.dictStatusMessage = `+${count} tokens imported`;
        if (this.externalAiText) {
          this.demaskExternalText();
        }
      } catch {
        this.dictStatusMessage = 'Invalid JSON key file';
      }
      input.value = '';
      this.cdr.detectChanges();
      setTimeout(() => {
        this.dictStatusMessage = '';
        this.cdr.detectChanges();
      }, 3000);
    });
  }

  private updateDict() {
    this.dictionaryRecords = this.piiShieldService.getDictionaryRecords();
  }

  public sendToAi() {
    if (!this.maskedText.trim()) return;
    this.isSendingToAi = true;
    this.aiErrorMessage = '';
    this.cdr.detectChanges();

    this.llmApiService
      .analyzeWithAI({
        provider: this.aiProvider,
        maskedText: this.maskedText,
        prompt: this.userPrompt,
        apiKey: this.apiKey,
        model: this.aiModel,
        customEndpoint: this.customEndpoint,
        uiLang: this.selectedLangCode
      })
      .subscribe({
        next: (res) => {
          this.aiResponseRaw = res;
          const result = this.piiShieldService.demaskWithStats(res);
          this.aiResponseDemasked = result.text;
          this.aiRestoredCount = result.restoredCount;
          this.showRawAiResponse = false;
          this.isSendingToAi = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.aiErrorMessage = typeof err === 'string' ? err : err?.message || 'AI request failed.';
          this.isSendingToAi = false;
          this.cdr.detectChanges();
        }
      });
  }

  // --- External AI Response & File Unmasker Handlers ---
  public onExternalFileExtracted(text: string) {
    this.externalAiText = text;
    this.demaskExternalText();
    this.cdr.detectChanges();
  }

  public onExternalTextChange(text: string) {
    this.externalAiText = text;
    this.demaskExternalText();
    this.cdr.detectChanges();
  }

  public demaskExternalText() {
    const result = this.piiShieldService.demaskWithStats(this.externalAiText);
    this.externalDemaskedText = result.text;
    this.externalRestoredCount = result.restoredCount;
    this.externalUnresolvedTokens = result.unresolvedTokens;
    this.cdr.detectChanges();
  }

  public copyExternalToClipboard() {
    if (!this.externalDemaskedText) return;
    navigator.clipboard.writeText(this.externalDemaskedText).then(() => {
      this.copyExternalSuccess = true;
      this.cdr.detectChanges();
      setTimeout(() => {
        this.copyExternalSuccess = false;
        this.cdr.detectChanges();
      }, 2000);
    });
  }

  public downloadExternalAsTxt() {
    if (!this.externalDemaskedText) return;
    this.triggerDownload(
      this.externalDemaskedText,
      `${this.uploadedFileName}-restored.${this.uploadedFileExt}`,
      'text/plain;charset=utf-8'
    );
  }

  public downloadMaskedFile() {
    const content = this.isOriginalViewMode ? this.restoredInitialText : this.maskedText;
    if (!content) return;
    const suffix = this.isOriginalViewMode ? 'restored' : 'masked';
    this.triggerDownload(
      content,
      `${this.uploadedFileName}-${suffix}.${this.uploadedFileExt}`,
      'text/plain;charset=utf-8'
    );
  }

  public copyMaskedToClipboard() {
    const textToCopy = this.isOriginalViewMode ? this.restoredInitialText : this.maskedText;
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy).then(() => {
      this.copyMaskedSuccess = true;
      this.cdr.detectChanges();
      setTimeout(() => {
        this.copyMaskedSuccess = false;
        this.cdr.detectChanges();
      }, 2000);
    });
  }

  public copyPromptAndMaskedForAi() {
    if (!this.maskedText) return;
    const payload = this.llmApiService.buildExternalPrompt(this.maskedText, this.userPrompt);
    navigator.clipboard.writeText(payload).then(() => {
      this.copyForAiSuccess = true;
      this.cdr.detectChanges();
      setTimeout(() => {
        this.copyForAiSuccess = false;
        this.cdr.detectChanges();
      }, 2000);
    });
  }

  public copyToClipboard() {
    const text = this.showRawAiResponse ? this.aiResponseRaw : this.aiResponseDemasked;
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      this.copySuccess = true;
      this.cdr.detectChanges();
      setTimeout(() => {
        this.copySuccess = false;
        this.cdr.detectChanges();
      }, 2000);
    });
  }

  public downloadAsTxt() {
    const text = this.showRawAiResponse ? this.aiResponseRaw : this.aiResponseDemasked;
    if (!text) return;
    this.triggerDownload(text, `${this.uploadedFileName}-ai-restored.txt`, 'text/plain;charset=utf-8');
  }

  private triggerDownload(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
}
