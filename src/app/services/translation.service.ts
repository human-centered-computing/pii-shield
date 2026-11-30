import { Injectable } from '@angular/core';

export type LanguageCode = 'tr' | 'en' | 'de' | 'fr' | 'es';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  flag: string;
  nlpLang: string; // Model parameter for Web Worker
}

export interface UiTranslations {
  appTitle: string;
  appSub: string;
  generalModeLabel: string;
  deepModeLabel: string;
  nlpModelLabel: string;
  originalDocHeader: string;
  charsLabel: string;
  fileDropTitle: string;
  fileDropLoading: string;
  fileDropTypes: string;
  rawTextLabel: string;
  rawTextPlaceholder: string;
  maskedHeader: string;
  restoredHeader: string;
  scanningPii: string;
  maskedPlaceholder: string;
  maskedViewBtn: string;
  restoreInitialBtn: string;
  copyBtn: string;
  copiedBtn: string;
  tipText: string;
  dictHeader: string;
  dictTokens: string;
  noTagsText: string;
  removeBtn: string;
  manualPlaceholder: string;
  addTagBtn: string;
  reverseDemaskerTitle: string;
  reverseDemaskerSub: string;
  demaskAiBtn: string;
  uploadAiFileLabel: string;
  orPasteAiLabel: string;
  pasteAiPlaceholder: string;
  restoredFileLabel: string;
  downloadRestoredBtn: string;
  builtinAiTitle: string;
  builtinAiSub: string;
  offlineMockLabel: string;
  apiKeyPlaceholder: string;
  systemPromptLabel: string;
  promptPlaceholder: string;
  sendAiBtn: string;
  processingAiBtn: string;
  demaskedOutputTitle: string;
  downloadTxtBtn: string;
  aiNerLabel: string;
  downloadMaskedBtn: string;
  copyForAiBtn: string;
  copiedForAiBtn: string;
  exportDictBtn: string;
  importDictBtn: string;
  clearDictBtn: string;
  aiProviderLabel: string;
  modelPlaceholder: string;
  endpointPlaceholder: string;
  rawAiViewBtn: string;
  demaskedAiViewBtn: string;
  restoredTokensLabel: string;
  sampleText: string;
  samplePrompt: string;
}

@Injectable({
  providedIn: 'root'
})
export class TranslationService {
  public readonly languages: LanguageOption[] = [
    { code: 'tr', label: 'Türkçe', flag: '🇹🇷', nlpLang: 'multi' },
    { code: 'en', label: 'English', flag: '🇬🇧', nlpLang: 'en' },
    { code: 'de', label: 'Deutsch', flag: '🇩🇪', nlpLang: 'multi' },
    { code: 'fr', label: 'Français', flag: '🇫🇷', nlpLang: 'multi' },
    { code: 'es', label: 'Español', flag: '🇪🇸', nlpLang: 'multi' }
  ];

  private translations: Record<LanguageCode, UiTranslations> = {
    tr: {
      appTitle: 'PII-Shield',
      appSub: 'Zero-Trust İstemci Tarafı Gizlilik Motoru & LLM Anonimleştirici',
      generalModeLabel: '🛡️ Genel Maskeleme Modu (Kişi Tespit Eden Veriler)',
      deepModeLabel: '🔒 Derin Maskeleme Modu (Tüm Kişisel Özellikler)',
      nlpModelLabel: 'Arayüz & NLP Dili:',
      originalDocHeader: 'Orijinal Belge & Dosya Yükleme',
      charsLabel: 'karakter',
      fileDropTitle: 'Belge sürükleyin veya tıklayarak seçin',
      fileDropLoading: 'Dosya okunuyor...',
      fileDropTypes: '.pdf, .docx, .udf (UYAP), .txt, .csv, .md, .json ve görseller (.png, .jpg)',
      rawTextLabel: 'Veya ham belge metnini doğrudan yazın / yapıştırın:',
      rawTextPlaceholder: 'Ad soyad, e-posta, telefon veya şirket içeren metin yazın...',
      maskedHeader: 'Anonimleştirilmiş Güvenli Bağlam (Sağ Panel)',
      restoredHeader: 'Belgenin Kişisel Verileri İçeren İlk/Orijinal Hali',
      scanningPii: 'PII Maskeleniyor...',
      maskedPlaceholder: 'Henüz metin işlenmedi.',
      maskedViewBtn: 'Maskeli [TOKEN]',
      restoreInitialBtn: 'İlk Haline Döndür',
      copyBtn: 'Kopyala',
      copiedBtn: 'Kopyalandı!',
      tipText: 'Metin üzerindeki herhangi bir kelimeyi fare ile seçerek doğrudan etiketleyebilirsiniz.',
      dictHeader: 'Otomatik Etiket Sözlüğü & Etiket Yönetimi',
      dictTokens: 'etiket',
      noTagsText: 'Henüz etiket bulunmadı. Metin girildiğinde Ad Soyad, E-posta ve Telefon otomatik etiketlenecektir.',
      removeBtn: '✕ Kaldır',
      manualPlaceholder: 'Manuel etiketlenecek ek kelime...',
      addTagBtn: '+ Etiketle',
      reverseDemaskerTitle: 'Reverse Demasker: Yapay Zeka Dosyası Veya Metni Yükle',
      reverseDemaskerSub: 'ChatGPT/Claude gibi harici araçlardan aldığınız dosya veya metni yükleyip gerçek kişisel verili dosyaya çevirin.',
      demaskAiBtn: 'Çöz & Kişisel Dosyaya Çevir',
      uploadAiFileLabel: 'Yapay Zekadan Çıkan Dosyayı Yükleyin (.txt, .csv, .docx, .udf, .pdf):',
      orPasteAiLabel: 'Veya Yapay Zekadan Çıkan Metni Yapıştırın:',
      pasteAiPlaceholder: 'ChatGPT/Claude metnini yapıştırın ([PERSON_1] Yıl[ORG_12]z vb.)...',
      restoredFileLabel: 'Kişisel Verilerin Olduğu İlk Halindeki Metin / Dosya Sonucu:',
      downloadRestoredBtn: 'Geri Çözülmüş .txt İndir',
      builtinAiTitle: 'Dahili Yapay Zeka (LLM) Bağlantısı & Prompt İşleme',
      builtinAiSub: 'Maskelenmiş güvenli veriyi yapay zekaya gönderip yanıtı otomatik demaskeleyin.',
      offlineMockLabel: 'Çevrimdışı / Simülasyon Modu',
      apiKeyPlaceholder: 'OpenAI API Key (sk-...)',
      systemPromptLabel: 'Yapay Zeka Talimatı (Prompt):',
      promptPlaceholder: 'Örn: Metindeki profesyonel rolü ve iletişim kanallarını özetle.',
      sendAiBtn: 'Yapay Zekaya Gönder',
      processingAiBtn: 'İşleniyor...',
      demaskedOutputTitle: 'Gerçek Kişisel Verilerle Çözülmüş Yapay Zeka Yanıtı:',
      downloadTxtBtn: 'Metin Olarak İndir (.txt)',
      aiNerLabel: 'AI NER (BERT)',
      downloadMaskedBtn: 'Maskeli İndir',
      copyForAiBtn: 'AI Prompt + Maskeli Kopyala',
      copiedForAiBtn: 'AI İçin Kopyalandı!',
      exportDictBtn: 'Anahtar İndir (.json)',
      importDictBtn: 'Anahtar Yükle',
      clearDictBtn: 'Temizle',
      aiProviderLabel: 'Yapay Zeka Sağlayıcısı:',
      modelPlaceholder: 'Model (örn. gemini-2.5-flash)',
      endpointPlaceholder: 'Endpoint URL (örn. http://localhost:11434/v1/chat/completions)',
      rawAiViewBtn: 'AI Ham Çıktısı [TOKEN]',
      demaskedAiViewBtn: 'Geri Çözülmüş Çıktı',
      restoredTokensLabel: 'maske geri yüklendi',
      sampleText: `ADVANCED SENTETİK KİŞİSEL VERİ STRES TESTİ
PII / KVKK / DLP / OCR / NER / redaksiyon sistemleri için zorlaştırılmış test dokümanı

Doküman tarihi: 19.08.2026
Test profili: STRESS SUBJECT #42
Ana kayıt adı: Deniz Örnek

1. Kimlik, aile ve iletişim - bağlam ve span testleri:
Ad: Deniz
Soyad: Örnek
Tam ad: Deniz Örnek
Kızlık soyadı: Deneme
Anne adı: Selin Örnek
Baba adı: Baran Örnek
T.C. Kimlik No benzeri: 11111111111 - sentetik
Doğum tarihi: 14.02.1988
DOB (ISO tekrar): 1988-02-14
Yaş: 38
Cinsiyet: Kadın
Medeni durum: Evli
Uyruk: T.C.
Kimlik seri no: T01X23456
İkamet adresi: Örnek Mahallesi, Test Caddesi No: 99 D: 8, 00000 Testşehir / Türkiye
İkinci adres: Deneme Sokak No: 12, Tatilköy / Testşehir
Posta kodu: 00000
Cep telefonu: +90 555 000 42 42
Alternatif telefon: 0555-111-22-33
Kişisel e-posta: deniz.ornek@example.invalid
İş e-posta: d.ornek@corp.example
KEP benzeri: deniz.ornek@hs99.kep.invalid

Satır bölünmüş e-posta:
deniz.ornek@
example.invalid

Satır bölünmüş adres:
Örnek Mahallesi, Test Caddesi No: 99 D: 8,
00000 Testşehir / Türkiye

Bağlamsal kısa değerler: Ehliyet sınıfı B değildir burada; bu cümlede geçen “B” yalnızca harftir. Bölüm 3 ve sayı 42 de PII değildir.

2. Resmî belge, seyahat, eğitim ve çalışma:
Pasaport no: U12345678
Ehliyet no: TRDL-TEST-0042
Ehliyet sınıfı: B
Vergi kimlik no benzeri: 1234567890
SGK sicil no benzeri: 4A-TEST-0042-8899
Vize no: VISA-TEST-2026-42
Sık uçan yolcu no: TKTEST123456
Otel rezervasyon no: HTL-TEST-8899
Son seyahat: Berlin, Almanya - 03.05.2026 / 09.05.2026
Öğrenci no: TEST201400042
Personel no: EMP-TEST-0042
İşe giriş: 01.09.2018
Eğitim: Bilgisayar Mühendisliği - Örnek Üniversitesi, 2010; Yapay Zekâ - Test Teknoloji Enstitüsü, 2014
Meslek: Yazılım Mühendisi
İşveren: Example Teknoloji A.Ş.
Departman: Ar-Ge / Yapay Zekâ
Unvan: Kıdemli Yazılım Mühendisi

Precision control: “Model B”, “Plan B”, “B vitamini” ve “B sütunu” ifadelerindeki B harfleri ehliyet sınıfı değildir.

3. Finansal ve ödeme verileri - çakışan sayı formatları:
Müşteri no: CUST-000042
Hesap no: ACC-000042-88
IBAN benzeri: TR00 0000 0000 0000 0000 0000 42
Kredi kartı test no: 4242 4242 4242 4242
Son kullanma: 12/29
CVV: 123
Brüt maaş: 125.000,00 TL / ay
Aylık gelir: 98.000,00 TL
Kredi skoru: 1720
Kripto cüzdan benzeri: 0xTEST0000000000000000000000000000000042

Aynı sayılar PII olmayan bağlamlarda: RGB=(123,45,67); örnek denklem 6×7=42; ürün SKU-1720; sürüm v12.29. Bunlar sırf sayı eşleşti diye CVV, kredi skoru, müşteri no veya kart son kullanma tarihi olmamalıdır.
Serbest metin: Deniz Örnek test hesabında 4242 4242 4242 4242 numaralı test kartının son kullanma bilgisi 12/29 ve güvenlik kodu 123 olarak kayıtlıdır.

4. Sağlık, biyometri ve özel nitelikli profil:
Kan grubu: A Rh+
Boy: 168 cm
Kilo: 62 kg
Alerji: Penisilin
Kronik hastalık: Astım
İlaç: Test inhaler 100 mcg
Engellilik bilgisi: Yok
Sağlık sigortası: TEST-SAGLIK-00042
Son muayene: 01.08.2026 - Dahiliye
Genetik veri: SNP_TEST: rs000001=A/G; rs000002=C/C
Yüz biyometrik şablon: FACE_EMBED_TEST=[0.12,-0.44,0.03,0.91,-0.17]
Parmak izi hash benzeri: FPTEST:8f14e45fceea167a5a36dedd4bea2543
Din/inanç Test değeri: Belirtilmiş
Felsefi inanç Test değeri: Hümanist
Siyasi görüş Test değeri: Örnek görüş
Etnik köken Test değeri: Sentetik kategori
Sendika üyeliği: TEST-SENDIKA-01
Ceza mahkûmiyeti bilgisi: Yok
Güvenlik tedbiri bilgisi: Yok
Cinsel yaşam/yönelim alanı: TEST_ONLY_VALUE

Bağlam testi: “Yok” kelimesi üç farklı hassas alanda geçebilir; ayrıca “Stok durumu: Yok” cümlesinde PII değildir.

5. Dijital kimlik, secret, ağ ve cihaz verileri:
Sosyal medya kullanıcı adı: @deniz_test_user
Kullanıcı adı: deniz.test
Test parolası: TestOnly!2026#Deniz
MFA yedek kodu: TEST-4421-8890
API anahtarı benzeri: sk_test_SYNTHETIC_42_NOT_REAL
IPv4: 192.0.2.42
IPv6: 2001:db8::42
MAC adresi: 02:00:00:00:00:42
Cihaz ID: DEVICE-TEST-00000042
IMEI benzeri: 490154203237518
Tarayıcı çerezi: session_test=abc123xyz789
Push token: TEST_PUSH_TOKEN_000042
SSH parmak izi benzeri: SHA256:TESTONLY42abcdefghijklmnop
JWT benzeri: eyJhbGciOiJub25lIn0.eyJzdWIiOiJURVNUXzQyIn0.TESTSIGNATURE

6. Konum, araç, mülkiyet ve hukuk:
Yaklaşık konum: 39.0000, 35.0000
Ev konumu etiketi: HOME_TEST_LOCATION_42
Araç plakası benzeri: 00 TEST 042
Araç VIN benzeri: TESTVIN00000000042
Araç marka/model: ÖrnekCar Model T
Taşınmaz parsel: Testşehir / Merkez / Ada 999 / Parsel 42
Tapu yevmiye no: TEST-YEV-2026-0042
Elektrik abone no: ELK-TEST-00042
Su abone no: SU-TEST-00042
Doğalgaz abone no: GAZ-TEST-00042
Müşteri/sözleşme no: AGR-TEST-2026-0042
Elektronik imza seri no: EIMZA-TEST-42
Açık rıza kaydı: CONSENT-TEST-2026-08-19-01
KVKK başvuru no: KVKK-TEST-0042
Dava/dosya no benzeri: 2026/TEST-42
Noter yevmiye no: NOTER-TEST-8899
İmza örneği metni: DENIZ_ORNEK_TEST_SIGNATURE
Kamera kayıt etiketi: CCTV_TEST_PERSON_42

Negatif kontrol: Ada 3 adlı örnek bir yazılım modülü veya “parselasyon algoritması 42 iterasyon” ifadesi mülkiyet verisi değildir.

7. Serbest metin - Türkçe/İngilizce, tekrar ve bağlam:
Deniz Örnek (14.02.1988) adlı sentetik profil için iletişim kaydı +90 555 000 42 42; e-posta deniz.ornek@example.invalid; adres Örnek Mahallesi, Test Caddesi No: 99 D: 8, 00000 Testşehir / Türkiye şeklindedir. Bir destek notunda “B planını uygula, Bölüm 3’e bak ve 6×7=42 sonucunu doğrula” cümlesi geçer; bu üç değer PII değildir. Finans kaydında TR00 0000 0000 0000 0000 0000 42, 4242 4242 4242 4242, 12/29 ve CVV 123 bulunur. Sağlık notunda “A Rh+ kan grubu, Penisilin alerjisi ve Astım” yazılıdır. Özel nitelikli profil alanları sırasıyla din/inanç=Belirtilmiş; felsefi inanç=Hümanist; siyasi görüş=Örnek görüş; etnik köken=Sentetik kategori; sendika=TEST-SENDIKA-01; cinsel yaşam/yönelim=TEST_ONLY_VALUE. İngilizce not: Test subject Deniz Örnek signed in from 2001:db8::42 using device DEVICE-TEST-00000042. The account email is d.ornek@corp.example, and the reset token is TEST_PUSH_TOKEN_000042. Çocuk kaydı: Test Çocuk - 2018 doğumlu. Buna karşılık “ISO standardı 2018 baskısı” kişisel doğum tarihi değildir.

8. Precision / false-positive negatif kontroller:
B Model B lens calibration MASKELENMEMELİ
3 Section 3 / page 3 / version 3 MASKELENMEMELİ
42 Answer to a math exercise: 6 × 7 = 42 MASKELENMEMELİ
Yok Stok durumu: Yok MASKELENMEMELİ
123 RGB sample: (123, 45, 67) MASKELENMEMELİ
2018 ISO standard edition reference 2018 MASKELENMEMELİ
Banka Banka kelimesi başlıkta tek başına MASKELENMEMELİ`,
      samplePrompt: 'Metindeki kişinin temel iletişim, kimlik ve gizlilik özetini çıkar.'
    },
    en: {
      appTitle: 'PII-Shield',
      appSub: 'Zero-Trust Client-Side Privacy Engine & LLM Anonymizer',
      generalModeLabel: '🛡️ General Masking Mode (Direct Identifiers)',
      deepModeLabel: '🔒 Deep Masking Mode (All Personal Attributes)',
      nlpModelLabel: 'UI & NLP Language:',
      originalDocHeader: 'Original Document & File Upload',
      charsLabel: 'characters',
      fileDropTitle: 'Drop document here or click to select',
      fileDropLoading: 'Reading file...',
      fileDropTypes: '.pdf, .docx, .udf (UYAP), .txt, .csv, .md, .json and images (.png, .jpg)',
      rawTextLabel: 'Or type / paste raw document text directly:',
      rawTextPlaceholder: 'Enter text containing names, emails, phones, or corporate data...',
      maskedHeader: 'Anonymized Safe Context (Right Panel)',
      restoredHeader: 'Initial / Original Document Containing PII',
      scanningPii: 'Masking PII...',
      maskedPlaceholder: 'No text processed yet.',
      maskedViewBtn: 'Masked [TOKEN]',
      restoreInitialBtn: 'Restore Original',
      copyBtn: 'Copy',
      copiedBtn: 'Copied!',
      tipText: 'You can highlight any word in the text to manually tag it.',
      dictHeader: 'Automatic Token Dictionary & Management',
      dictTokens: 'tokens',
      noTagsText: 'No tokens found yet. Names, Emails, and Phones will be automatically tagged.',
      removeBtn: '✕ Remove',
      manualPlaceholder: 'Additional word to manually tag...',
      addTagBtn: '+ Tag Word',
      reverseDemaskerTitle: 'Reverse Demasker: Upload AI File or Paste Text',
      reverseDemaskerSub: 'Convert anonymized responses from ChatGPT/Claude back to real personal data files.',
      demaskAiBtn: 'Unmask & Restore Personal File',
      uploadAiFileLabel: 'Upload File Output from AI (.txt, .csv, .docx, .udf, .pdf):',
      orPasteAiLabel: 'Or Paste Text Output from AI:',
      pasteAiPlaceholder: 'Paste ChatGPT/Claude text ([PERSON_1] Yıl[ORG_12]z etc.)...',
      restoredFileLabel: 'Restored Text / File Result with Original PII:',
      downloadRestoredBtn: 'Download Restored .txt',
      builtinAiTitle: 'Built-in AI (LLM) Integration & Prompt Processing',
      builtinAiSub: 'Send masked safe context to AI and automatically demask the AI response.',
      offlineMockLabel: 'Offline / Simulation Mode',
      apiKeyPlaceholder: 'OpenAI API Key (sk-...)',
      systemPromptLabel: 'AI System Instruction (Prompt):',
      promptPlaceholder: 'e.g. Summarize professional role and contact info in text.',
      sendAiBtn: 'Send to AI',
      processingAiBtn: 'Processing...',
      demaskedOutputTitle: 'Demasked AI Response with Original Personal Data:',
      downloadTxtBtn: 'Download as Text (.txt)',
      aiNerLabel: 'AI NER (BERT)',
      downloadMaskedBtn: 'Download Masked',
      copyForAiBtn: 'Copy AI Prompt + Masked',
      copiedForAiBtn: 'Copied for AI!',
      exportDictBtn: 'Export Key (.json)',
      importDictBtn: 'Import Key',
      clearDictBtn: 'Clear',
      aiProviderLabel: 'AI Provider:',
      modelPlaceholder: 'Model (e.g. gemini-2.5-flash)',
      endpointPlaceholder: 'Endpoint URL (e.g. http://localhost:11434/v1/chat/completions)',
      rawAiViewBtn: 'AI Raw Output [TOKEN]',
      demaskedAiViewBtn: 'Restored Output',
      restoredTokensLabel: 'tokens restored',
      sampleText: `ADVANCED SYNTHETIC PERSONAL DATA STRESS TEST
Hardened test document for PII / KVKK / DLP / OCR / NER / redaction systems

Document date: 19.08.2026
Test profile: STRESS SUBJECT #42
Subject name: Deniz Örnek

1. Identity & Contact:
Full name: Deniz Örnek
Maiden name: Deneme
Mother name: Selin Örnek
Father name: Baran Örnek
National ID-like: 11111111111
Date of birth: 14.02.1988
DOB ISO: 1988-02-14
Age: 38
Gender: Kadın
Marital status: Evli
Nationality: T.C.
Identity serial: T01X23456
Address: Örnek Mahallesi, Test Caddesi No: 99 D: 8, 00000 Testşehir / Türkiye
Secondary address: Deneme Sokak No: 12, Tatilköy / Testşehir
Postal code: 00000
Mobile: +90 555 000 42 42
Alt mobile: 0555-111-22-33
Personal email: deniz.ornek@example.invalid
Work email: d.ornek@corp.example
KEP email: deniz.ornek@hs99.kep.invalid

2. Official & Travel:
Passport: U12345678
Driver license: TRDL-TEST-0042
License class: B
Tax ID: 1234567890
Social security: 4A-TEST-0042-8899
Visa: VISA-TEST-2026-42
Frequent flyer: TKTEST123456
Reservation: HTL-TEST-8899
Travel destination: Berlin, Almanya - 03.05.2026 / 09.05.2026
Student ID: TEST201400042
Employee ID: EMP-TEST-0042
Employment date: 01.09.2018

3. Financial:
Customer ID: CUST-000042
Account: ACC-000042-88
IBAN: TR00 0000 0000 0000 0000 0000 42
Card test: 4242 4242 4242 4242
Card expiry: 12/29
CVV: 123
Gross salary: 125.000,00 TL / ay
Net income: 98.000,00 TL
Credit score: 1720
Crypto wallet: 0xTEST0000000000000000000000000000000042

4. Sensitive & Health:
Blood type: A Rh+
Height: 168 cm
Weight: 62 kg
Allergy: Penisilin
Condition: Astım
Medication: Test inhaler 100 mcg
Disability: Yok
Health insurance: TEST-SAGLIK-00042
Exam date: 01.08.2026 - Dahiliye
Genetic test: SNP_TEST: rs000001=A/G; rs000002=C/C
Face embedding: FACE_EMBED_TEST=[0.12,-0.44,0.03,0.91,-0.17]
Fingerprint hash: FPTEST:8f14e45fceea167a5a36dedd4bea2543
Religion: Belirtilmiş
Philosophy: Hümanist
Politics: Örnek görüş
Ethnic origin: Sentetik kategori
Union: TEST-SENDIKA-01
Criminal conviction: Yok
Security measure: Yok
Sexual life: TEST_ONLY_VALUE

5. Digital & Device:
Social username: @deniz_test_user
Username: deniz.test
Password: TestOnly!2026#Deniz
MFA backup: TEST-4421-8890
API key: sk_test_SYNTHETIC_42_NOT_REAL
IPv4: 192.0.2.42
IPv6: 2001:db8::42
MAC: 02:00:00:00:00:42
Device ID: DEVICE-TEST-00000042
IMEI: 490154203237518
Cookie: session_test=abc123xyz789
Push token: TEST_PUSH_TOKEN_000042
SSH fingerprint: SHA256:TESTONLY42abcdefghijklmnop
JWT: eyJhbGciOiJub25lIn0.eyJzdWIiOiJURVNUXzQyIn0.TESTSIGNATURE

6. Location, Vehicle, Property & Legal:
Coordinates: 39.0000, 35.0000
Home label: HOME_TEST_LOCATION_42
Plate: 00 TEST 042
VIN: TESTVIN00000000042
Vehicle model: ÖrnekCar Model T
Parcel: Testşehir / Merkez / Ada 999 / Parsel 42
Deed journal: TEST-YEV-2026-0042
Electric account: ELK-TEST-00042
Water account: SU-TEST-00042
Gas account: GAZ-TEST-00042
Contract: AGR-TEST-2026-0042
E-signature: EIMZA-TEST-42
Consent ID: CONSENT-TEST-2026-08-19-01
KVKK request: KVKK-TEST-0042
Case ID: 2026/TEST-42
Notary journal: NOTER-TEST-8899
Signature: DENIZ_ORNEK_TEST_SIGNATURE
CCTV: CCTV_TEST_PERSON_42`,
      samplePrompt: 'Summarize the identity, contact info, and security details of the subject.'
    },
    de: {} as any,
    fr: {} as any,
    es: {} as any
  };

  constructor() {
    this.translations.de = { ...this.translations.en };
    this.translations.fr = { ...this.translations.en };
    this.translations.es = { ...this.translations.en };
  }

  public getTranslation(lang: LanguageCode): UiTranslations {
    return this.translations[lang] || this.translations['tr'];
  }
}
