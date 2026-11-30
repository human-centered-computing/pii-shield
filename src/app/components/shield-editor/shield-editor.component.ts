import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { PiiShieldService, DictionaryRecord, EntityType } from '../../services/pii-shield.service';
import { LlmApiService } from '../../services/llm-api.service';
import { TranslationService, LanguageCode, LanguageOption, UiTranslations } from '../../services/translation.service';
import { FileUploaderComponent } from '../file-uploader/file-uploader.component';

@Component({
  selector: 'app-shield-editor',
  standalone: true,
  imports: [CommonModule, FormsModule, FileUploaderComponent],
  templateUrl: './shield-editor.component.html'
})
export class ShieldEditorComponent implements OnInit, OnDestroy {
  public selectedLangCode: LanguageCode = 'en'; // Default to English
  public t!: UiTranslations;
  public languages: LanguageOption[] = [];

  public rawText: string = '';
  public maskedText: string = '';
  public restoredInitialText: string = '';
  public isOriginalViewMode: boolean = false;

  public fullKvkkMode: boolean = false; // Mode Toggle: Standard PII vs Full KVKK Redaction

  public userPrompt: string = '';
  public language: string = 'en'; // NLP model language parameter

  public isMasking: boolean = false;
  public isSendingToAi: boolean = false;
  public useMockAi: boolean = true;
  public apiKey: string = '';

  public aiResponseDemasked: string = '';
  public copySuccess: boolean = false;
  public copyMaskedSuccess: boolean = false;
  public copyRestoredSuccess: boolean = false;

  // External AI Response Unmasker Sandbox State
  public externalAiText: string = '';
  public externalDemaskedText: string = '';
  public copyExternalSuccess: boolean = false;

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

  constructor(
    private piiShieldService: PiiShieldService,
    private llmApiService: LlmApiService,
    private translationService: TranslationService,
    private cdr: ChangeDetectorRef
  ) {
    this.languages = this.translationService.languages;
  }

  ngOnInit() {
    let savedLang: LanguageCode = 'en';
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('pii_shield_lang') as LanguageCode;
      if (stored && ['tr', 'en', 'de', 'fr', 'es'].includes(stored)) {
        savedLang = stored;
      }
    }

    this.updateLanguageUi(savedLang, true);

    this.sub = this.textSubject.pipe(debounceTime(300)).subscribe(t => this.processMasking(t));
    
    // Automatically generate masked output immediately on load!
    this.processMasking(this.rawText);
  }

  ngOnDestroy() { if (this.sub) this.sub.unsubscribe(); }

  public onUiLanguageChange(code: LanguageCode): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('pii_shield_lang', code);
    }
    this.updateLanguageUi(code, false);
    this.piiShieldService.resetDictionary();
    this.processMasking(this.rawText);
  }

  // Instantly re-generate result when mode buttons are clicked!
  public async setKvkkMode(isDeepMode: boolean): Promise<void> {
    this.fullKvkkMode = isDeepMode;
    this.piiShieldService.resetDictionary();
    await this.processMasking(this.rawText);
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
    this.piiShieldService.resetDictionary();
    this.processMasking(t);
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

    this.maskedText = await this.piiShieldService.maskData(t, this.language, this.fullKvkkMode);
    this.restoredInitialText = this.piiShieldService.demaskData(this.maskedText);
    this.updateDict();
    this.isMasking = false;

    if (this.externalAiText) {
      this.demaskExternalText();
    }
    
    this.cdr.detectChanges();
  }

  // --- Interactive Selection Tagging ---
  public onTextMouseUp(event: MouseEvent): void {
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

  public toggleViewMode() {
    this.isOriginalViewMode = !this.isOriginalViewMode;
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

  private updateDict() { this.dictionaryRecords = this.piiShieldService.getDictionaryRecords(); }

  public sendToAi() {
    if (!this.maskedText.trim()) return;
    this.isSendingToAi = true;
    this.cdr.detectChanges();
    this.llmApiService.analyzeWithAI(this.maskedText, this.userPrompt, this.useMockAi, this.apiKey).subscribe({
      next: (res) => {
        this.aiResponseDemasked = this.piiShieldService.demaskData(res);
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
    this.externalDemaskedText = this.piiShieldService.demaskData(this.externalAiText);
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
    const blob = new Blob([this.externalDemaskedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pii-shield-restored-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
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

  public copyToClipboard() {
    if (!this.aiResponseDemasked) return;
    navigator.clipboard.writeText(this.aiResponseDemasked).then(() => {
      this.copySuccess = true;
      this.cdr.detectChanges();
      setTimeout(() => {
        this.copySuccess = false;
        this.cdr.detectChanges();
      }, 2000);
    });
  }

  public downloadAsTxt() {
    if (!this.aiResponseDemasked) return;
    const blob = new Blob([this.aiResponseDemasked], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `pii-shield-${Date.now()}.txt`; a.click();
    URL.revokeObjectURL(url);
  }
}
