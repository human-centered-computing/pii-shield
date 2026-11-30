import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import { OcrService } from '../../services/ocr.service';
import { parseUdfBuffer } from '../../services/udf-parser';

try {
  const baseUri = typeof document !== 'undefined' ? document.baseURI : '/';
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('assets/pdfjs/pdf.worker.min.js', baseUri).href;
} catch (e) {
  const ver = (pdfjsLib as any).version || '3.11.174';
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + ver + '/pdf.worker.min.js';
}

/** Pages with fewer extracted characters are treated as scanned/raster pages for OCR */
const TEXT_LAYER_MIN_CHARS = 20;

/** 3x render scale (~216 DPI) for accurate LSTM OCR */
const OCR_CANVAS_SCALE = 3;

const PLAIN_TEXT_EXTS = new Set([
  'txt', 'csv', 'tsv', 'md', 'markdown', 'json', 'xml', 'yaml', 'yml', 'log', 'html', 'htm'
]);

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff', 'tif']);

export interface ExtractedFileInfo {
  name: string;
  ext: string;
  text: string;
}

@Component({
  selector: 'app-file-uploader',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './file-uploader.component.html',
})
export class FileUploaderComponent implements OnDestroy {
  @Input() dropTitle = 'Drop document here or click to select';
  @Input() dropLoading = 'Reading file...';
  @Input() dropTypes = 'PDF, DOCX, UDF (UYAP), TXT, CSV, MD, JSON or Images (PNG, JPG, WebP)';

  @Output() textExtracted = new EventEmitter<string>();
  @Output() fileProcessed = new EventEmitter<ExtractedFileInfo>();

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
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.processFile(file);
      // Reset input so uploading the same file again triggers change
      input.value = '';
    }
  }

  public async processFile(file: File): Promise<void> {
    this.fileName = file.name;
    this.isLoading = true;
    this.errorMessage = null;
    this.ocrStatus = '';
    this.ocrProgress = 0;

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'txt';

      if (PLAIN_TEXT_EXTS.has(ext)) {
        const text = await file.text();
        this.emitText(file.name, ext, text);

      } else if (ext === 'docx') {
        const ab = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer: ab });
        this.emitText(file.name, ext, result.value || '');

      } else if (ext === 'udf') {
        const ab = await file.arrayBuffer();
        const text = await parseUdfBuffer(ab);
        this.emitText(file.name, ext, text);

      } else if (ext === 'pdf') {
        const text = await this.processPdf(await file.arrayBuffer());
        this.emitText(file.name, ext, text);

      } else if (IMAGE_EXTS.has(ext)) {
        this.ocrStatus = 'OCR motoru hazırlanıyor...';
        await this.ocr.init((status, progress) => {
          this.ocrStatus = status;
          this.ocrProgress = Math.round(progress * 100);
        });
        const ocrRes = await this.ocr.recognizeImageFile(file);
        this.emitText(file.name, ext, ocrRes.text);

      } else {
        throw new Error(`Unsupported file format (.${ext}). Supported: PDF, DOCX, UDF, TXT, CSV, MD, JSON, YAML, PNG, JPG, WebP.`);
      }
    } catch (err: any) {
      console.error('[FileUploader] Error:', err);
      this.errorMessage = err?.message ?? 'Failed to extract text from file.';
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

    if (needsOcr) {
      this.ocrStatus = 'OCR (TR + EN) hazırlanıyor...';
      this.ocrProgress = 0;
      try {
        await this.ocr.init((status, progress) => {
          this.ocrStatus = status;
          this.ocrProgress = Math.round(progress * 100);
        });
      } catch (initErr) {
        console.warn('[FileUploader] OCR init failed:', initErr);
      }
    }

    for (const { pageNum, text, isRaster, pdfPage } of pageResults) {
      if (!isRaster) {
        pageTexts.push(text);
        continue;
      }

      let ocrText = '';
      if (this.ocr.isReady) {
        try {
          this.ocrStatus = `Page ${pageNum}/${pdf.numPages} — OCR...`;
          ocrText = await this.renderAndRecognize(pdfPage, pageNum);
        } catch (ocrErr) {
          console.warn(`[FileUploader] OCR failed on page ${pageNum}:`, ocrErr);
        }
      }

      if (!ocrText.trim()) {
        ocrText = await this.extractAnnotationText(pdfPage);
      }

      if (!ocrText.trim()) {
        ocrText = `[Scanned Page ${pageNum} — No text layer or OCR output]`;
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
    if (!ctx) throw new Error('Could not initialize 2D canvas context.');

    await pdfPage.render({ canvasContext: ctx, viewport }).promise;

    const result = await this.ocr.recognizeCanvas(canvas, true);
    console.info(`[OCR] Page ${pageNum}: confidence = ${result.confidence}%`);
    return result.text;
  }

  private async extractAnnotationText(pdfPage: any): Promise<string> {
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

  private emitText(name: string, ext: string, text: string): void {
    const normalized = (text || '').replace(/\u00A0/g, ' ').replace(/\r\n/g, '\n');
    this.textExtracted.emit(normalized);
    this.fileProcessed.emit({ name, ext, text: normalized });
  }
}
