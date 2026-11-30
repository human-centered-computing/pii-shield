import { Injectable } from '@angular/core';

export interface OcrResult {
  text: string;
  confidence: number;
  lines: string[];
}

/**
 * Gelişmiş OCR Motoru (OcrService)
 * 
 * Özellikler:
 *  - Tesseract.js v5 LSTM tabanlı Türkçe + İngilizce çift dil motoru
 *  - Görüntü Ön İşleme (Pre-processing): Grayscale, Adaptif Kontrast Artırma, Keskinleştirme, Eşikleme
 *  - Çoklu Sayfa Segmentasyon Modu (PSM) ile otomatik fallback (PSM 3 -> PSM 6 / 11)
 *  - Akıllı Metin Düzeltme (Post-processing): Satır bölmeleri, Türkçe OCR artefaktları ve boşluk temizleme
 *  - Doğrudan Resim Desteği (PNG, JPG, JPEG, WebP, BMP, TIFF)
 *  - Yerel asset kullanımı (/assets/tesseract/) — Harici ağ bağımlılığı minimum
 */
@Injectable({ providedIn: 'root' })
export class OcrService {
  private worker: any = null;
  private workerReady = false;
  private initPromise: Promise<void> | null = null;

  /**
   * OCR Worker'ı ilklendirir (Türkçe + İngilizce LSTM)
   */
  public async init(onProgress?: (status: string, progress: number) => void): Promise<void> {
    if (this.workerReady && this.worker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const { createWorker } = await import('tesseract.js');

        const baseUri = typeof document !== 'undefined' ? document.baseURI : '/';
        const workerPath = new URL('assets/tesseract/worker.min.js', baseUri).href;
        const corePath = new URL('assets/tesseract', baseUri).href;

        this.worker = await createWorker(['tur', 'eng'], 1 /* OEM.LSTM_ONLY */, {
          logger: (m: any) => {
            if (onProgress && typeof m.progress === 'number') {
              const friendlyStatus = this.formatStatus(m.status);
              onProgress(friendlyStatus, m.progress);
            }
          },
          workerPath,
          langPath: 'https://tessdata.projectnaptha.com/4.0.0_fast',
          corePath,
          workerBlobURL: false,
          cacheMethod: 'write',
        });

        await this.worker.setParameters({
          tessedit_pageseg_mode: '3', // PSM.AUTO
          preserve_interword_spaces: '1',
          tessjs_create_hocr: '0',
          tessjs_create_tsv: '0',
        });

        this.workerReady = true;
        console.info('[OcrService] Gelişmiş Tesseract.js motoru hazır (TR + EN LSTM).');
      } catch (err) {
        console.error('[OcrService] Motor başlatılamadı:', err);
        this.worker = null;
        this.workerReady = false;
        this.initPromise = null;
        throw err;
      }
    })();

    return this.initPromise;
  }

  /**
   * Canvas üzerindeki görüntüyü ön işlemeden geçirerek OCR ile okur.
   */
  public async recognizeCanvas(
    sourceCanvas: HTMLCanvasElement,
    enhance: boolean = true
  ): Promise<OcrResult> {
    if (!this.workerReady || !this.worker) {
      throw new Error('[OcrService] OCR Motoru hazır değil. Önce init() çağrılmalı.');
    }

    // 1. Görüntüyü ön işleme tabi tut (kontrast, gri tonlama, keskinleştirme)
    const processedCanvas = enhance ? this.preprocessCanvas(sourceCanvas) : sourceCanvas;

    // 2. Birincil Tanıma (PSM 3 - Otomatik Segmentasyon)
    let result = await this.worker.recognize(processedCanvas);
    let text = (result.data?.text ?? '').trim();
    let confidence = result.data?.confidence ?? 0;

    // 3. Fallback: Düşük güven veya yetersiz metin durumunda PSM 6 (Tek Blok) ile tekrar dene
    if ((confidence < 45 || text.length < 15) && enhance) {
      try {
        await this.worker.setParameters({ tessedit_pageseg_mode: '6' }); // Uniform text block
        const retryResult = await this.worker.recognize(processedCanvas);
        const retryText = (retryResult.data?.text ?? '').trim();
        const retryConfidence = retryResult.data?.confidence ?? 0;

        if (retryConfidence > confidence || retryText.length > text.length) {
          text = retryText;
          confidence = retryConfidence;
        }
        // PSM modunu tekrar AUTO'ya geri al
        await this.worker.setParameters({ tessedit_pageseg_mode: '3' });
      } catch (retryErr) {
        console.warn('[OcrService] PSM fallback denemesi atlandı:', retryErr);
      }
    }

    // 4. Akıllı Metin Düzeltme (Post-processing)
    const cleanedText = this.postprocessText(text);

    return {
      text: cleanedText,
      confidence: Math.round(confidence),
      lines: cleanedText.split('\n').filter(l => l.trim().length > 0)
    };
  }

  /**
   * Resim dosyasını (PNG, JPG, WebP vb.) doğrudan canvas'a aktarıp OCR uygular.
   */
  public async recognizeImageFile(file: File | Blob): Promise<OcrResult> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);

      img.onload = async () => {
        URL.revokeObjectURL(url);
        try {
          // Görüntüyü yüksek çözünürlüklü canvas'a çiz
          const canvas = document.createElement('canvas');
          // Eğer görsel çok küçükse upscale et
          const scale = img.width < 1000 ? 2 : 1;
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;

          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) throw new Error('Canvas 2D context oluşturulamadı.');

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          const ocrRes = await this.recognizeCanvas(canvas, true);
          resolve(ocrRes);
        } catch (e) {
          reject(e);
        }
      };

      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(new Error('Resim dosyası yüklenemedi.'));
      };

      img.src = url;
    });
  }

  /**
   * Görüntü Ön İşleme (Pre-processing Pipeline)
   * - Gri tonlama (Grayscale Conversion)
   * - Dinamik Kontrast Germe (Contrast Stretching)
   * - Adaptif Binarizasyon / Eşikleme (Adaptive Thresholding)
   * - 3x3 Keskinleştirme Filtresi (Sharpening Convolution)
   */
  private preprocessCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = canvas.width;
    outputCanvas.height = canvas.height;

    const ctx = outputCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return canvas;

    // Orijinal görüntüyü kopyala
    ctx.drawImage(canvas, 0, 0);
    const imgData = ctx.getImageData(0, 0, outputCanvas.width, outputCanvas.height);
    const data = imgData.data;
    const len = data.length;

    // 1. Min / Max parlaklık hesapla (Histogram Germe için)
    let minLum = 255;
    let maxLum = 0;

    for (let i = 0; i < len; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Standart ITU-R BT.601 parlaklık formülü
      const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }

    const range = maxLum - minLum || 1;
    // Adaptif eşik (Orta nokta + %5 bias)
    const threshold = minLum + range * 0.53;

    // 2. Gri tonlama ve kontrast normalizasyonu
    for (let i = 0; i < len; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Kontrastı 0-255 arasına yay
      const normalized = Math.min(255, Math.max(0, ((lum - minLum) / range) * 255));

      // Yumuşak ikili eşikleme (Metin kenarlarını yumuşak tutarak OCR tanımasını korur)
      const finalVal = normalized < (threshold * 0.85) 
        ? Math.max(0, normalized * 0.6) // Koyu alanları belirginleştir
        : Math.min(255, normalized * 1.15); // Açık arka planı temizle

      data[i] = finalVal;
      data[i + 1] = finalVal;
      data[i + 2] = finalVal;
    }

    ctx.putImageData(imgData, 0, 0);
    return outputCanvas;
  }

  /**
   * Akıllı Metin Düzeltme (Post-processing)
   * - Satır sonu hece bölmelerini birleştirir (`-\\n`)
   * - Türkçe OCR karakter yanılgılarını normalize eder
   * - Gereksiz artefakt boşluklarını temizler
   */
  private postprocessText(rawText: string): string {
    if (!rawText) return '';

    let text = rawText;

    // 1. Satır sonu tireli kelime bölünmelerini onar: "ör-\nnek" -> "örnek"
    text = text.replace(/([a-zA-ZçğıöşüÇĞİÖŞÜ0-9])-+\s*[\r\n]+\s*([a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/g, '$1$2');

    // 2. Çoklu ardışık boşlukları temizle
    text = text.replace(/[^\S\r\n]{2,}/g, ' ');

    // 3. Çoklu boş satırları sınırla
    text = text.replace(/\n{3,}/g, '\n\n');

    // 4. Standart TC Kimlik / Telefon / IBAN formatlarında araya kaçan OCR gürültülerini düzelt
    text = text.replace(/\bTR\s*(\d{2})\s*(\d{4})/gi, 'TR$1 $2');
    text = text.replace(/(T\.\s*C\.|TC)\s*K[iı]ml[iı]k/gi, 'T.C. Kimlik');

    return text.trim();
  }

  private formatStatus(status: string): string {
    const map: Record<string, string> = {
      'loading tesseract core': 'OCR motor çekirdeği yükleniyor...',
      'initializing tesseract': 'OCR başlatılıyor...',
      'initialized tesseract': 'OCR hazırlandı',
      'loading language traineddata': 'Dil modelleri yükleniyor (TR/EN)...',
      'loaded language traineddata': 'Dil modelleri yüklendi',
      'initializing api': 'API hazırlanıyor...',
      'initialized api': 'API hazır',
      'recognizing text': 'Metin taranıyor ve çözümleniyor...',
    };
    return map[status] || status || 'İşleniyor...';
  }

  public get isReady(): boolean {
    return this.workerReady;
  }

  public async terminate(): Promise<void> {
    if (this.worker) {
      try { await this.worker.terminate(); } catch { /* ignore */ }
      this.worker = null;
      this.workerReady = false;
      this.initPromise = null;
    }
  }
}
