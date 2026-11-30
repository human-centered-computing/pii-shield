import { Component, EventEmitter, OnDestroy, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import { OcrService } from '../../services/ocr.service';

try {
  const ver = (pdfjsLib as any).version || '3.11.174';
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + ver + '/pdf.worker.min.js';
} catch (e) {
  console.warn('pdfjs worker config fallback:', e);
}

/** Sayfada bundan az karakter varsa taranmış/görsel (raster) sayfa sayılır */
const TEXT_LAYER_MIN_CHARS = 20;

/** OCR için canvas render ölçeği — 3x ≈ 216 DPI, LSTM motoru için optimal */
const OCR_CANVAS_SCALE = 3;

@Component({
  selector: 'app-file-uploader',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './file-uploader.component.html',
})
export class FileUploaderComponent implements OnDestroy {
  @Output() textExtracted = new EventEmitter<string>();

  public isDragging = false;
  public fileName: string | null = null;
  public isLoading = false;
  public ocrStatus = '';
  public ocrProgress = 0;
  public errorMessage: string | null = null;

  constructor(private ocr: OcrService) {}

  ngOnDestroy(): void {
    this.ocr.terminate();
  }

  public onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = true;
  }

  public onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
  }

  public onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) this.processFile(file);
  }

  public onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) this.processFile(file);
  }

  public async processFile(file: File): Promise<void> {
    this.fileName = file.name;
    this.isLoading = true;
    this.errorMessage = null;
    this.ocrStatus = '';
    this.ocrProgress = 0;

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';

      // 1. Düz Metin / CSV
      if (ext === 'txt' || ext === 'csv') {
        this.emitText(await file.text());

      // 2. Word Belgesi (.docx)
      } else if (ext === 'docx') {
        const ab = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer: ab });
        this.emitText(result.value || '');

      // 3. PDF Dosyası (Hibrit Metin + Taranmış OCR Desteği)
      } else if (ext === 'pdf') {
        const text = await this.processPdf(await file.arrayBuffer());
        this.emitText(text);

      // 4. Doğrudan Resim Dosyaları (PNG, JPG, JPEG, WEBP, BMP, TIFF) -> Doğrudan OCR
      } else if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff'].includes(ext)) {
        this.ocrStatus = 'Görsel OCR motoruna aktarılıyor...';
        await this.ocr.init((status, progress) => {
          this.ocrStatus = status;
          this.ocrProgress = Math.round(progress * 100);
        });
        const ocrRes = await this.ocr.recognizeImageFile(file);
        this.emitText(ocrRes.text);

      } else {
        throw new Error('Desteklenmeyen dosya türü. Lütfen .pdf, .docx, .txt, .csv veya resim dosyası (.png, .jpg vb.) kullanın.');
      }
    } catch (err: any) {
      console.error('[FileUploader] Hata:', err);
      this.errorMessage = err?.message ?? 'Dosyadan metin çıkarılamadı.';
    } finally {
      this.isLoading = false;
      this.ocrStatus = '';
      this.ocrProgress = 0;
    }
  }

  private async processPdf(arrayBuffer: ArrayBuffer): Promise<string> {
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pageTexts: string[] = [];
    let needsOcr = false;

    interface PageResult {
      pageNum: number;
      text: string;
      isRaster: boolean;
      pdfPage: any;
    }
    const pageResults: PageResult[] = [];

    // 1. Adım: Tüm sayfaları analiz et, metin katmanını oku ve görsel sayfaları işaretle
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const rawText = (textContent.items as any[])
        .map((item: any) => {
          const s: string = item.str ?? '';
          const eol: boolean = item.hasEOL ?? false;
          return s + (eol ? '\n' : ' ');
        })
        .join('')
        .trim();

      const isRaster = rawText.length < TEXT_LAYER_MIN_CHARS;
      if (isRaster) needsOcr = true;
      pageResults.push({ pageNum: i, text: rawText, isRaster, pdfPage: page });
    }

    // 2. Adım: Görsel/taranmış sayfa varsa OCR motorunu hazırla
    if (needsOcr) {
      this.ocrStatus = 'Gelişmiş OCR motoru hazırlanıyor (TR + EN)...';
      this.ocrProgress = 0;
      try {
        await this.ocr.init((status, progress) => {
          this.ocrStatus = status;
          this.ocrProgress = Math.round(progress * 100);
        });
      } catch (initErr) {
        console.warn('[FileUploader] OCR motoru başlatılamadı:', initErr);
      }
    }

    // 3. Adım: Sayfaları sırayla işle
    for (const { pageNum, text, isRaster, pdfPage } of pageResults) {
      if (!isRaster) {
        pageTexts.push(text);
        continue;
      }

      let ocrText = '';

      // Taranmış sayfa: Yüksek DPI render + Görüntü Ön İşleme + OCR
      if (this.ocr.isReady) {
        try {
          this.ocrStatus = `Sayfa ${pageNum}/${pdf.numPages} — Ön işleme & OCR taranıyor...`;
          ocrText = await this.renderAndRecognize(pdfPage, pageNum);
        } catch (ocrErr) {
          console.warn(`[FileUploader] ${pageNum}. sayfada OCR hatası:`, ocrErr);
        }
      }

      // Fallback 1: PDF Erişilebilirlik Ek Açıklamaları (Annotations)
      if (!ocrText.trim()) {
        ocrText = await this.extractAnnotationText(pdfPage, pageNum);
      }

      // Fallback 2: Yapılandırılmış Belirteç
      if (!ocrText.trim()) {
        ocrText = `[Taranmış Sayfa ${pageNum} — Metin katmanı veya OCR çıktısı boş]`;
      }

      pageTexts.push(ocrText);
    }

    return pageTexts.join('\n\n');
  }

  private async renderAndRecognize(pdfPage: any, pageNum: number): Promise<string> {
    const viewport = pdfPage.getViewport({ scale: OCR_CANVAS_SCALE });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D context oluşturulamadı.');

    await pdfPage.render({ canvasContext: ctx, viewport }).promise;

    // Gelişmiş ön işleme aktif (enhance = true)
    const result = await this.ocr.recognizeCanvas(canvas, true);
    console.info(`[OCR] Sayfa ${pageNum}: Başarı Güveni = %${result.confidence}`);
    return result.text;
  }

  private async extractAnnotationText(pdfPage: any, _pageNum: number): Promise<string> {
    const lines: string[] = [];
    try {
      const annotations = await pdfPage.getAnnotations();
      for (const ann of annotations) {
        if (ann.alternativeText) lines.push(ann.alternativeText);
        if (ann.contents) lines.push(ann.contents);
        if (ann.fieldValue) lines.push(ann.fieldValue);
      }
    } catch { /* ignore */ }
    return lines.join('\n');
  }

  private emitText(text: string): void {
    this.textExtracted.emit(text);
  }
}
