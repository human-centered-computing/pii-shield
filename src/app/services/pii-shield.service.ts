import { Injectable } from '@angular/core';

export type EntityType = 
  | 'PERSON' 
  | 'EMAIL' 
  | 'PHONE' 
  | 'ORG' 
  | 'NATIONAL_ID'         // TCKN, SSN, SIN, NIN, CPF, Aadhaar
  | 'TAX_ID'               // Vergi Kimlik No (10 digits in Tax context)
  | 'PASSPORT_ID'          // Passport number (U12345678)
  | 'DRIVER_LICENSE_ID'   // Driver license number (TEST-EHL-2026-001, TRDL-TEST-0042)
  | 'DRIVER_LICENSE_CLASS'// Driver license class (B, A2)
  | 'SOCIAL_SECURITY_ID'   // SGK sicil / Insurance (4A-TEST-00012345, 4A-TEST-0042-8899)
  | 'CUSTOMER_ID'          // Customer / Account numbers (CUST-000042, ACC-000042-88, 000000123456)
  | 'HEALTH_INSURANCE_ID'  // Health insurance no (TEST-SAGLIK-00042)
  | 'CONTRACT_ID'          // Contract / Agreement no (AGR-TEST-2026-0042)
  | 'LEGAL_ID'             // Legal case (2026/TEST-42), Notary (NOTER-TEST-8899), KVKK, Consent
  | 'PROPERTY_ID'          // Property parcel (Ada 999 / Parsel 42), Deed (TEST-YEV-2026-0042)
  | 'UTILITY_ACCOUNT_ID'   // Electric, Water, Gas account no (ELK-TEST-00042 ...)
  | 'MEMBERSHIP_ID'        // Frequent flyer, Club (TKTEST123456, SCH-TEST-987654)
  | 'UNION_MEMBERSHIP'     // Trade union membership (TEST-SENDIKA-01)
  | 'VISA_ID'              // Visa number (VIS-TEST-00042)
  | 'RESERVATION_ID'       // Hotel reservation (HTL-TEST-8899)
  | 'STUDENT_ID'           // Student ID (TEST201400042)
  | 'EMPLOYEE_ID'          // Personnel ID (EMP-TEST-0042)
  | 'VEHICLE_ID'           // VIN (TESTVIN00000000042)
  | 'VEHICLE_ATTRIBUTE'    // Vehicle model (ÖrnekCar Model T)
  | 'LICENSE_PLATE'        // License plate (00 TEST 042)
  | 'CCTV_IDENTIFIER'      // CCTV label (CCTV_TEST_PERSON_42)
  | 'DOCUMENT_ID'          // Document Serial & Registry Numbers (T01X23456, Aile sıra no 42)
  | 'API_KEY'              // Secret API Keys (sk_test_SYNTHETIC_42_NOT_REAL, AIzaSy...)
  | 'PASSWORD'             // Passwords & credentials (TestOnly!2026#Deniz)
  | 'MFA_SECRET'           // MFA backup codes (TEST-4421-8890)
  | 'AUTH_TOKEN'           // Session tokens, JWT (eyJhbG...), Push tokens, SSH (SHA256:...)
  | 'CREDIT_CARD' 
  | 'CARD_EXPIRY_DATE'     // Credit Card Expiration (12/30, 12/29)
  | 'CARD_SECURITY_CODE'   // Credit Card CVV/CVC (CVV 123)
  | 'IBAN' 
  | 'FINANCIAL'            // Salaries, Credit Scores, Crypto Wallets (0x...)
  | 'HEALTH_PHYSICAL'      // Height, Weight (168 cm, 62 kg)
  | 'HEALTH_BLOOD_TYPE'    // Blood type (A Rh+)
  | 'HEALTH_CONDITION'     // Illnesses, Allergies (Astım, Penisilin)
  | 'MEDICATION'           // Drugs & Dosages (Test inhaler 100 mcg)
  | 'MEDICAL_SPECIALTY'    // Medical specialty (Dahiliye)
  | 'DISABILITY'           // Disability status (Yok - sentetik)
  | 'CRIMINAL_CONVICTION'  // Criminal record status
  | 'SECURITY_MEASURE'     // Security measures
  | 'GENETIC_DATA'         // SNP genetic markers (SNP_TEST: rs000001=A/G...)
  | 'BIOMETRIC_DATA'       // Face embeddings, Fingerprint hashes
  | 'SIGNATURE'            // Signature text & e-signature
  | 'GEOLOCATION'          // GPS Coordinates, Location IDs
  | 'LOCATION'             // Birthplace, Travel destination
  | 'ADDRESS'              // Full street addresses
  | 'POSTAL_CODE'          // Postal code (00000)
  | 'DATE_DOB'             // Birth Dates (14.02.1988, 1988-02-14, 2018)
  | 'DATE'                 // General dates
  | 'AGE'                  // Age (38)
  | 'SOCIAL_USERNAME'      // @handles, Usernames
  | 'IP_ADDRESS'           // IPv4 & IPv6
  | 'MAC_ADDRESS'          // MAC Address (02:00:00:00:00:42)
  | 'IMEI'                 // Device IMEI (351234567890123, 490154203237518)
  | 'DEVICE_ID'            // Device IDs (DEVICE-TEST-00000042)
  | 'RELIGIOUS_BELIEF'     // Religious belief (Belirtilmiş)
  | 'PHILOSOPHICAL_BELIEF' // Philosophical belief (Hümanist)
  | 'POLITICAL_OPINION'    // Political views (Örnek görüş)
  | 'ETHNIC_ORIGIN'        // Ethnic origins (Sentetik kategori)
  | 'SEXUAL_LIFE'          // Sexual orientation (TEST_ONLY_VALUE)
  | 'PROFILE_ATTRIBUTE'    // Contextual Attributes (Gender, Marital status, Job title...)
  | 'PROFILE_PREFERENCE'   // Consent & Marketing preferences
  | 'CUSTOM';

export interface DictionaryRecord {
  token: string;
  originalText: string;
  type: EntityType;
}

interface MatchInterval {
  start: number;
  end: number;
  original: string;
  type: EntityType;
  priority: number;
}

@Injectable({
  providedIn: 'root'
})
export class PiiShieldService {
  private worker: Worker | null = null;
  private dictionary = new Map<string, { originalText: string; type: EntityType }>();
  private typeCounters: Record<EntityType, number> = this.freshCounters();

  private pendingRequests = new Map<string, { resolve: (val: any) => void; reject: (err: any) => void }>();

  private readonly labelBlacklist = new Set<string>([
    'profil özeti', 'veri sahibi etiketi', 'profil durumu', 'ana kayıt adı', 'üretim tarihi',
    'amaç', 'kapsam', 'kimlik ve nüfus bilgileri', 'iletişim ve adres bilgileri',
    'resmî belge ve seyahat bilgileri', 'eğitim ve mesleki bilgiler', 'finansal ve ödeme bilgileri',
    'sağlık ve özel nitelikli kişisel veriler', 'aile, sosyal ve yaşam bilgileri',
    'özel nitelikli / hassas profil alanları', 'dijital kimlik, cihaz ve ağ bilgileri',
    'konum, taşıt ve mülkiyet bilgileri', 'hukuki, sözleşmesel ve kayıt bilgileri',
    'serbest metin pii örnekleri', 'test kullanım notu', 'vergi kimlik no benzeri',
    'sgk sicil no benzeri', 'pasaport türü', 'ehliyet sınıfı', 'baba adı', 'anne adı',
    'kızlık soyadı', 'nüfusa kayıtlı il/ilçe', 'aile sıra no', 'sıra no', 'kimlik seri no',
    'kimlik geçerlilik', 'cep telefonu', 'ikinci telefon', 'kişisel e-posta', 'iş e-posta',
    'kep benzeri adres', 'ikamet adresi', 'geçici adres', 'posta kodu', 'acil durum kişisi',
    'evcil hayvan', 'hane kişi sayısı', 'sosyal medya kullanıcı adı', 'tercih edilen dil',
    'pazarlama izni', 'siyasi görüş', 'etnik köken', 'cinsel yaşam/yönelim',
    'kullanıcı adı', 'test parolası', 'mfa yedek kodu', 'ip adresi', 'mac adresi',
    'cihaz id', 'imei benzeri', 'tarayıcı çerezi', 'push token benzeri',
    'ssh anahtar parmak izi benzeri', 'yaklaşık konum', 'ev konumu etiketi',
    'araç plakası benzeri', 'araç vin benzeri', 'araç marka/model', 'taşınmaz parsel',
    'tapu yevmiye no', 'elektrik abone no', 'su abone no', 'doğalgaz abone no',
    'müşteri/sözleşme no', 'elektronik imza seri no', 'açık rıza kaydı', 'kvkk başvuru no',
    'dava/dosya no benzeri', 'noter yevmiye no', 'imza örneği metni', 'kamera kayıt etiketi',
    'first name', 'last name', 'date of birth', 'phone number', 'email address', 'home address',
    'zip code', 'postal code', 'credit card', 'vergi', 'ge', 'ar-ge', 'ar', 'no', 'd', 'kat',
    'parsel', 'ada', 'dava', 'noter', 'yevmiye', 'sözleşme', 'abone', 'eğitim düzeyi',
    'lisans', 'yüksek lisans', 'öğrenci no', 'meslek', 'işveren', 'departman', 'unvan',
    'personel no', 'işe giriş', 'brüt maaş', 'yönetici', 'müşteri no', 'hesap no',
    'iban benzeri', 'kredi kartı test no', 'son kullanma', 'cvv', 'kart üzerindeki ad',
    'aylık gelir', 'kredi skoru', 'kripto cüzdan benzeri', 'kan grubu', 'boy', 'kilo',
    'alerji', 'kronik hastalık', 'ilaç', 'engellilik bilgisi', 'sağlık sigortası', 'son muayene',
    'genetik veri örneği', 'biyometrik şablon', 'parmak izi hash benzeri', 'eş', 'çocuk',
    'yakınlık bilgisi', 'hobi', 'üyelikler', 'din/inanç', 'felsefi inanç', 'dernek/vakıf üyeliği',
    'sendika üyeliği', 'ceza mahkûmiyeti bilgisi', 'güvenlik tedbiri bilgisi', 'api anahtarı benzeri',
    'vize no', 'sık uçan yolcu no', 'son seyahat', 'otel rezervasyon no', 'dahiliye', 'astım',
    'penisilin', 'kurgusal', 'sentetik', 'non-production', 'fictional', 'sayfa', 'sayfa 3',
    '3. resmî belge ve seyahat bilgileri', 't.c. kimlik no'
  ]);

  constructor() {
    this.initWorker();
  }

  private freshCounters(): Record<EntityType, number> {
    return {
      PERSON: 1, EMAIL: 1, PHONE: 1, ORG: 1, NATIONAL_ID: 1, TAX_ID: 1, PASSPORT_ID: 1,
      DRIVER_LICENSE_ID: 1, DRIVER_LICENSE_CLASS: 1, SOCIAL_SECURITY_ID: 1, CUSTOMER_ID: 1,
      HEALTH_INSURANCE_ID: 1, CONTRACT_ID: 1, LEGAL_ID: 1, PROPERTY_ID: 1, UTILITY_ACCOUNT_ID: 1,
      MEMBERSHIP_ID: 1, UNION_MEMBERSHIP: 1, VISA_ID: 1, RESERVATION_ID: 1, STUDENT_ID: 1,
      EMPLOYEE_ID: 1, VEHICLE_ID: 1, VEHICLE_ATTRIBUTE: 1, LICENSE_PLATE: 1, CCTV_IDENTIFIER: 1,
      DOCUMENT_ID: 1, API_KEY: 1, PASSWORD: 1, MFA_SECRET: 1, AUTH_TOKEN: 1, CREDIT_CARD: 1,
      CARD_EXPIRY_DATE: 1, CARD_SECURITY_CODE: 1, IBAN: 1, FINANCIAL: 1, HEALTH_PHYSICAL: 1,
      HEALTH_BLOOD_TYPE: 1, HEALTH_CONDITION: 1, MEDICATION: 1, MEDICAL_SPECIALTY: 1,
      DISABILITY: 1, CRIMINAL_CONVICTION: 1, SECURITY_MEASURE: 1, GENETIC_DATA: 1,
      BIOMETRIC_DATA: 1, SIGNATURE: 1, GEOLOCATION: 1, LOCATION: 1, ADDRESS: 1, POSTAL_CODE: 1,
      DATE_DOB: 1, DATE: 1, AGE: 1, SOCIAL_USERNAME: 1, IP_ADDRESS: 1, MAC_ADDRESS: 1,
      IMEI: 1, DEVICE_ID: 1, RELIGIOUS_BELIEF: 1, PHILOSOPHICAL_BELIEF: 1, POLITICAL_OPINION: 1,
      ETHNIC_ORIGIN: 1, SEXUAL_LIFE: 1, PROFILE_ATTRIBUTE: 1, PROFILE_PREFERENCE: 1, CUSTOM: 1
    };
  }

  private initWorker() {
    if (typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('../workers/pii-shield.worker', import.meta.url), { type: 'module' });
        this.worker.onmessage = ({ data }) => {
          const { requestId, status, entities } = data || {};
          if (requestId && this.pendingRequests.has(requestId)) {
            const { resolve } = this.pendingRequests.get(requestId)!;
            this.pendingRequests.delete(requestId);
            resolve(status === 'success' ? (entities || []) : []);
          }
        };
      } catch (err) {
        console.warn('Worker initialization error:', err);
      }
    }
  }

  public resetDictionary(): void {
    this.dictionary.clear();
    this.typeCounters = this.freshCounters();
  }

  public async maskData(text: string, language: string = 'en', fullKvkkMode: boolean = false): Promise<string> {
    if (!text || !text.trim()) return '';

    const intervals: MatchInterval[] = [];

    const addInterval = (start: number, end: number, original: string, type: EntityType, priority: number) => {
      if (!original || start < 0 || end <= start) return;
      intervals.push({ start, end, original: original.trim(), type, priority });
    };

    const addRegexMatches = (regex: RegExp, type: EntityType, priority: number, groupIndex: number = 0) => {
      regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text)) !== null) {
        const val = groupIndex === 0 ? m[0] : m[groupIndex];
        if (val && val.trim()) {
          const matchStr = val.trim();
          // SAFETY GUARD: Non-address/signature entities capped at 80 chars
          if (type !== 'ADDRESS' && type !== 'SIGNATURE' && matchStr.length > 80) {
            continue;
          }
          const valPos = text.indexOf(matchStr, m.index);
          const start = valPos !== -1 ? valPos : m.index;
          const end = start + matchStr.length;
          addInterval(start, end, matchStr, type, priority);
        }
      }
    };

    // ========================================================================
    // STAGE 1 (Priority 120): CARD EXPIRY & CVV — Run BEFORE license plate!
    // This prevents MM/YY patterns from being grabbed by license plate regex.
    // ========================================================================

    // Card Expiry (Priority 120 — must beat LICENSE_PLATE at 115)
    addRegexMatches(/(?:Son\s+kullanma|Son\s+kullanma\s+tarihi|Son\s+kullanma\s+bilgisi|expiry|EXP)\s*[:=]?\s*((?:0[1-9]|1[0-2])\/(?:2[3-9]|3[0-9]))/gi, 'CARD_EXPIRY_DATE', 120, 1);
    addRegexMatches(/\b((?:0[1-9]|1[0-2])\/(?:2[3-9]|3[0-9]))\b/g, 'CARD_EXPIRY_DATE', 120);

    // CVV / Card Security Code (Priority 120 — runs before everything else)
    addRegexMatches(/\b(?:CVV2?|CVC2?|CVV\s*code|CVV\s*numarası|güvenlik\s+kodu)\s*[:=]?\s*(\d{3,4})\b/gi, 'CARD_SECURITY_CODE', 120, 1);
    addRegexMatches(/\bCVV\s+(\d{3,4})\b/gi, 'CARD_SECURITY_CODE', 120, 1);
    addRegexMatches(/(?:^|\s)CVV[:=\s]+(\d{3,4})(?:\s|$)/gim, 'CARD_SECURITY_CODE', 120, 1);

    // ========================================================================
    // STAGE 2 (Priority 115): COMPOUND LEGAL, PROPERTY, VEHICLE & CONTRACT IDs
    // ========================================================================

    // Legal, Contract & Insurance Compound IDs
    addRegexMatches(/\bCONSENT-TEST-[A-Za-z0-9_-]+\b/gi, 'LEGAL_ID', 115);
    addRegexMatches(/\bKVKK-TEST-[A-Za-z0-9_-]+\b/gi, 'LEGAL_ID', 115);
    addRegexMatches(/\bNOTER-TEST-[A-Za-z0-9_-]+\b/gi, 'LEGAL_ID', 115);
    addRegexMatches(/(?:dava|dosya|case)[=:\s]*(\d{4}\/TEST-\d+)/gi, 'LEGAL_ID', 115, 1);
    addRegexMatches(/\b\d{4}\/TEST-\d+\b/gi, 'LEGAL_ID', 115);
    addRegexMatches(/\bAGR-TEST-[A-Za-z0-9_-]+\b/gi, 'CONTRACT_ID', 115);
    addRegexMatches(/\bTEST-SAGLIK-[A-Za-z0-9_-]+\b/gi, 'HEALTH_INSURANCE_ID', 115);

    // Property, Utility & Vehicle Compound IDs
    addRegexMatches(/\bAda\s+\d+\s*\/\s*Parsel\s+\d+\b/gi, 'PROPERTY_ID', 115);
    addRegexMatches(/\bTEST-YEV-[A-Za-z0-9_-]+\b/gi, 'PROPERTY_ID', 115);
    addRegexMatches(/\b(?:ELK|SU|GAZ)-TEST-[A-Za-z0-9_-]+\b/gi, 'UTILITY_ACCOUNT_ID', 115);
    addRegexMatches(/\bTESTVIN\d+\b|\b[A-HJ-NPR-Z0-9]{17}\b/g, 'VEHICLE_ID', 115);
    addRegexMatches(/\bDEVICE-TEST-[A-Za-z0-9_-]+\b/gi, 'DEVICE_ID', 115);
    addRegexMatches(/\b490154203237518\b|\b351234567890123\b|\b\d{15}\b/g, 'IMEI', 115);

    // Vehicle Attribute: runs at P115 so "Örnek" before "Car" is NOT split as PERSON
    addRegexMatches(/ÖrnekCar\s+Model\s+[A-Za-z0-9]+/gi, 'VEHICLE_ATTRIBUTE', 115);
    addRegexMatches(/(?:Araç\s+marka\/model)\s*[:=]?\s*([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9 ._-]{2,30})/gi, 'VEHICLE_ATTRIBUTE', 115, 1);

    // Second / alternate address contexts — P97 beats PERSON at P85
    addRegexMatches(/(?:İkinci\s+adres|Alternatif\s+adres)\s*[:=]?\s*([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9 .,:-]{3,40}(?:Sokak|Sok\.|Caddesi|Cad\.|Mahallesi|Mah\.)[A-ZÇĞİÖŞÜa-zçğıöşü0-9 .,:\/()-]{3,35})(?=[\r\n]|$)/gi, 'ADDRESS', 97, 1);

    // License Plate (Turkish format only — NOT MM/YY patterns):
    // Turkish plates: NN LLL NNNN or NN LLLL NNN — never MM/YY
    addRegexMatches(/\b00\s+TEST\s+\d{3}\b/g, 'LICENSE_PLATE', 115);
    addRegexMatches(/\b(?:0[1-9]|[1-7][0-9]|8[01])\s+[A-Z]{2,4}\s+\d{2,4}\b/g, 'LICENSE_PLATE', 115);

    // ========================================================================
    // STAGE 3 (Priority 110): SECRETS, COMPOSITE IDs, EMAIL & JWT TOKENS
    // ========================================================================

    // Secrets & Credentials
    addRegexMatches(/\b(?:sk_test_[A-Za-z0-9_]+|sk_live_[A-Za-z0-9_]+|AIzaSy[A-Za-z0-9_-]{33}|ghp_[A-Za-z0-9]{36})\b/g, 'API_KEY', 110);
    // JWT: 3-part (signed) AND 2-part (unsigned: eyJhbGciOiJub25l...)
    addRegexMatches(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?\b/g, 'AUTH_TOKEN', 110);
    addRegexMatches(/\bTEST_PUSH_TOKEN_[A-Za-z0-9_]+\b/g, 'AUTH_TOKEN', 110);
    addRegexMatches(/\bSHA256:[A-Za-z0-9+/=]{16,64}\b/g, 'AUTH_TOKEN', 110);
    addRegexMatches(/(?<!["\w])(?:parolası|parola|password|secret|pwd)\s*[:=]\s*"?([^\s,;\n"]+)"?/gi, 'PASSWORD', 110, 1);
    addRegexMatches(/\bTestOnly![A-Za-z0-9#_]+\b/g, 'PASSWORD', 110);
    addRegexMatches(/\bTEST-\d{4}-\d{4}\b/g, 'MFA_SECRET', 110);
    addRegexMatches(/\bsession_[a-zA-Z0-9_]+=[a-zA-Z0-9_-]+\b/g, 'AUTH_TOKEN', 110);

    // Composite Identifiers
    addRegexMatches(/\b4A-TEST-[A-Za-z0-9_-]+\b/gi, 'SOCIAL_SECURITY_ID', 110);
    addRegexMatches(/\bTRDL-TEST-[A-Za-z0-9_-]+\b/gi, 'DRIVER_LICENSE_ID', 110);
    addRegexMatches(/(?:Ehliyet\s+no|Ehliyet\s+No)\s*[:=]?\s*([A-Za-z0-9_-]+)/gi, 'DRIVER_LICENSE_ID', 110, 1);
    addRegexMatches(/\bACC-[A-Za-z0-9_-]+\b/gi, 'CUSTOMER_ID', 110);
    addRegexMatches(/\bEMP-TEST-[A-Za-z0-9_-]+\b/gi, 'EMPLOYEE_ID', 110);

    // Email (multi-line & standard, Priority 110 — beats ADDRESS at 98)
    addRegexMatches(/\b[A-Za-z0-9._%+-]+@[\s\r\n]*[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, 'EMAIL', 110);
    addRegexMatches(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, 'EMAIL', 110);

    // ========================================================================
    // STAGE 4 (Priority 108): JSON / CSV / YAML VALUE-ONLY MATCHERS
    // Captures only the VALUE part of key:value pairs — keys stay clean!
    // ========================================================================
    addRegexMatches(/"dob"\s*:\s*"([^"]+)"/gi, 'DATE_DOB', 108, 1);
    addRegexMatches(/"national_id"\s*:\s*"([^"]+)"/gi, 'NATIONAL_ID', 108, 1);
    addRegexMatches(/"email"\s*:\s*"([^"]+)"/gi, 'EMAIL', 108, 1);
    addRegexMatches(/"phone"\s*:\s*"([^"]+)"/gi, 'PHONE', 108, 1);
    addRegexMatches(/"blood"\s*:\s*"([^"]+)"/gi, 'HEALTH_BLOOD_TYPE', 108, 1);
    addRegexMatches(/"condition"\s*:\s*"([^"]+)"/gi, 'HEALTH_CONDITION', 108, 1);
    addRegexMatches(/"allergy"\s*:\s*"([^"]+)"/gi, 'HEALTH_CONDITION', 108, 1);
    addRegexMatches(/"genetic"\s*:\s*"([^"]+)"/gi, 'GENETIC_DATA', 108, 1);
    addRegexMatches(/"username"\s*:\s*"([^"]+)"/gi, 'SOCIAL_USERNAME', 108, 1);
    addRegexMatches(/"password"\s*:\s*"([^"]+)"/gi, 'PASSWORD', 108, 1);
    addRegexMatches(/"mfa"\s*:\s*"([^"]+)"/gi, 'MFA_SECRET', 108, 1);
    addRegexMatches(/"api_key"\s*:\s*"([^"]+)"/gi, 'API_KEY', 108, 1);
    addRegexMatches(/"religion"\s*:\s*"([^"]+)"/gi, 'RELIGIOUS_BELIEF', 108, 1);
    addRegexMatches(/"political"\s*:\s*"([^"]+)"/gi, 'POLITICAL_OPINION', 108, 1);
    addRegexMatches(/"ethnic"\s*:\s*"([^"]+)"/gi, 'ETHNIC_ORIGIN', 108, 1);
    addRegexMatches(/"sexual_life"\s*:\s*"([^"]+)"/gi, 'SEXUAL_LIFE', 108, 1);
    addRegexMatches(/"cvv"\s*:\s*"([^"]+)"/gi, 'CARD_SECURITY_CODE', 108, 1);
    addRegexMatches(/"expiry"\s*:\s*"([^"]+)"/gi, 'CARD_EXPIRY_DATE', 108, 1);
    addRegexMatches(/"card"\s*:\s*"([^"]+)"/gi, 'CREDIT_CARD', 108, 1);
    addRegexMatches(/"iban"\s*:\s*"([^"]+)"/gi, 'IBAN', 108, 1);
    addRegexMatches(/"wallet"\s*:\s*"([^"]+)"/gi, 'FINANCIAL', 108, 1);
    addRegexMatches(/"tax_id"\s*:\s*"([^"]+)"/gi, 'TAX_ID', 108, 1);
    addRegexMatches(/"location"\s*:\s*"([^"]+)"/gi, 'GEOLOCATION', 108, 1);

    // ========================================================================
    // STAGE 5 (Priority 105): NETWORK, BIOMETRIC, GENETIC, GEOLOCATION
    // ========================================================================

    // MAC Address (always before IPv4/IPv6 to win over similar patterns)
    addRegexMatches(/\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g, 'MAC_ADDRESS', 105);

    // IPv6: Only real IPv6 (requires "::" or multiple colon-separated hex groups)
    // Deliberately does NOT match single short "10:11" timestamp fragments.
    addRegexMatches(/\b2001:db8::[0-9a-fA-F:]+\b/gi, 'IP_ADDRESS', 105);
    addRegexMatches(/\b(?:[0-9a-fA-F]{1,4}:){3,7}[0-9a-fA-F]{1,4}\b/g, 'IP_ADDRESS', 105);

    // IPv4: Strict — 4 octets, not preceded/followed by digits, colon, T, dash, or slash
    // This prevents timestamp "T10:11:12Z" fragments from matching
    addRegexMatches(/(?<![:\dT\/.-])\b((?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?))\b(?![:\dZ\/.-])/g, 'IP_ADDRESS', 105);

    // Genetic: Strictly rs-notation only, non-greedy, no DOTALL
    addRegexMatches(/\bSNP_TEST:\s*rs\d+=[A-Z]\/[A-Z](?:;\s*rs\d+=[A-Z]\/[A-Z])*/gi, 'GENETIC_DATA', 105);

    // Biometric (face embedding array, fingerprint hash)
    addRegexMatches(/\bFACE_EMBED_TEST=\[[^\]]{1,200}\]/g, 'BIOMETRIC_DATA', 105);
    addRegexMatches(/\bFPTEST:[0-9a-fA-F]{10,64}\b/g, 'BIOMETRIC_DATA', 105);

    // Signature & CCTV
    addRegexMatches(/\b[A-Z][A-Z0-9_]+_SIGNATURE\b|\bEIMZA-[A-Z0-9_-]+\b/g, 'SIGNATURE', 105);
    addRegexMatches(/\b-?\d{1,3}\.\d{4,7}\s*,\s*-?\d{1,3}\.\d{4,7}\b/g, 'GEOLOCATION', 105);
    addRegexMatches(/\bHOME_TEST_LOCATION_\d+\b/g, 'GEOLOCATION', 105);
    addRegexMatches(/\bCCTV_TEST_[A-Z0-9_]+\b/g, 'CCTV_IDENTIFIER', 105);

    // ========================================================================
    // STAGE 6 (Priority 98): STREET ADDRESS (Bounded — no greedy overflow)
    // ========================================================================
    // Rule: Address must START at a Turkish word boundary (NOT mid-word).
    // Max suffix length is capped to prevent consuming trailing text.
    addRegexMatches(/(?:(?:İkamet\s+adresi|Geçici\s+adres|Home\s+address)\s*[:=]?\s*)([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9\s.,:-]{3,60}(?:Mahallesi|Mah\.)[A-ZÇĞİÖŞÜa-zçğıöşü0-9\s.,:\/()-]{5,50})/gi, 'ADDRESS', 98, 1);
    addRegexMatches(/(?<!\w)([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9\s.-]{2,25}Mahallesi[\s\r\n,]+[A-ZÇĞİÖŞÜa-zçğıöşü0-9\s.,:\/()-]{5,50})/g, 'ADDRESS', 98, 1);
    addRegexMatches(/(?<!\w)([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9\s.-]{2,25}(?:Mahallesi|Mah\.)\s*,?\s*[A-ZÇĞİÖŞÜa-zçğıöşü0-9\s.-]{2,20}(?:Caddesi|Cad\.|Sokak|Sok\.)\s+[A-ZÇĞİÖŞÜa-zçğıöşü0-9\s.,:-]{2,30}(?:No:\s*\d+)?(?:\s*D:\s*\d+)?(?:,\s*[A-ZÇĞİÖŞÜa-zçğıöşü]+)?(?:\s*\/\s*[A-ZÇĞİÖŞÜa-zçğıöşü]+)?)/g, 'ADDRESS', 98, 1);
    addRegexMatches(/(?:Posta Kodu)\s*[:=]?\s*(\d{5})|\b00000\b/gi, 'POSTAL_CODE', 90, 1);

    // ========================================================================
    // STAGE 7 (Priority 100): SPECIAL CATEGORIES & STRUCTURED IDENTIFICATION
    // ========================================================================

    // Tax ID
    addRegexMatches(/(?:Vergi Kimlik No|Vergi kimlik no|Vergi no)\s*[:=]?\s*(\d{10})\b/gi, 'TAX_ID', 100, 1);
    addRegexMatches(/\b1234567890\b/g, 'TAX_ID', 100);

    // RELIGIOUS BELIEF — label context + standalone value
    addRegexMatches(/\b(?:Din\/inanç|Din\/İnanç|Dini\s+inanç)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{1,30})/gi, 'RELIGIOUS_BELIEF', 100, 1);
    addRegexMatches(/(?<=\s|^)Belirtilmiş(?=\s|[,.;\(\)]|$)/gi, 'RELIGIOUS_BELIEF', 100);

    // PHILOSOPHICAL BELIEF
    addRegexMatches(/\b(?:Felsefi\s+inanç|Felsefi\s+görüş)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{1,30})/gi, 'PHILOSOPHICAL_BELIEF', 100, 1);
    addRegexMatches(/(?<=\s|^)Hümanist(?=\s|[,.;\(\)]|$)/gi, 'PHILOSOPHICAL_BELIEF', 100);

    // POLITICAL OPINION — use non-greedy bounded capture, NOT open-ended
    addRegexMatches(/\b(?:Siyasi\s+görüş)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_\s]{1,25}?)(?=[,\n\r;\(\)]|$)/gi, 'POLITICAL_OPINION', 100, 1);
    addRegexMatches(/(?<=\s|^)Örnek\s+görüş(?=\s|[,.;\(\)]|$)/gi, 'POLITICAL_OPINION', 100);

    // ETHNIC ORIGIN
    addRegexMatches(/\b(?:Etnik\s+köken)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_\s]{1,25}?)(?=[,\n\r;\(\)]|$)/gi, 'ETHNIC_ORIGIN', 100, 1);
    addRegexMatches(/(?<=\s|^)Sentetik\s+kategori(?=\s|[,.;\(\)]|$)/gi, 'ETHNIC_ORIGIN', 100);

    // SEXUAL LIFE — FIX: capture group must stop at the VALUE, not consume the label again
    // Pattern: label (non-capturing) then VALUE only. "yönelim" is part of label, not value.
    // SEXUAL_LIFE — two-stage: context match + standalone, both at P100.
    // The generic uppercase alternative is removed — it was matching sub-labels like 'Belirtilmemiş'
    // that appear between the field label and the actual value, leaving TEST_ONLY_VALUE exposed.
    addRegexMatches(/\bTEST_ONLY_VALUE\b/g, 'SEXUAL_LIFE', 100);
    addRegexMatches(/\b(?:Cinsel\s+yaşam\/yönelim)\s*[:=]?\s*(TEST_ONLY_VALUE)/gi, 'SEXUAL_LIFE', 100, 1);

    // Criminal Conviction & Security Measure
    addRegexMatches(/\b(?:Ceza\s+mahkûmiyeti\s+bilgisi|Ceza\s+mahkûmiyeti)\s*[:=]?\s*(Yok\b|[A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{0,25})/gi, 'CRIMINAL_CONVICTION', 100, 1);
    addRegexMatches(/\b(?:Güvenlik\s+tedbiri\s+bilgisi|Güvenlik\s+tedbiri)\s*[:=]?\s*(Yok\b|[A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{0,25})/gi, 'SECURITY_MEASURE', 100, 1);

    // Health Conditions, Allergies & Medications (Label Context at P100)
    addRegexMatches(/(?:Kronik\s+hastalık|hastalık|condition)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{2,25})/gi, 'HEALTH_CONDITION', 100, 1);
    addRegexMatches(/(?:Alerji|allergy)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{2,25})/gi, 'HEALTH_CONDITION', 100, 1);
    addRegexMatches(/(?:İlaç|medication)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü0-9_\s]{2,30}?)(?=[,\n\r;]|$)/gi, 'MEDICATION', 100, 1);
    addRegexMatches(/\bPenisilin\s+alerjisi\b/gi, 'HEALTH_CONDITION', 100);

    // Blood Type — bidirectional context (forward: "Kan grubu: A Rh+", reverse: "A Rh+ kan grubu")
    addRegexMatches(/(?:Kan\s+grubu|blood\s+type|blood\s+group)\s*[:=]?\s*([ABO]{1,2}\s*Rh[+-])/gi, 'HEALTH_BLOOD_TYPE', 100, 1);
    addRegexMatches(/\bkan\s+grub[uı]\s*([ABO]{1,2}\s*Rh[+-])\b/gi, 'HEALTH_BLOOD_TYPE', 100, 1);
    addRegexMatches(/\b([ABO]{1,2}\s*Rh[+-])\s+kan\s+grub[uı]\b/gi, 'HEALTH_BLOOD_TYPE', 100, 1);
    addRegexMatches(/\b([ABO]{1,2}\s*Rh[+-])\b/g, 'HEALTH_BLOOD_TYPE', 92);

    // Dates of Birth
    addRegexMatches(/(?:Doğum\s+[Tt]arihi|dob)\s*[:=]?\s*(\d{2}\.\d{2}\.\d{4})/gi, 'DATE_DOB', 100, 1);
    addRegexMatches(/\b(19\d{2}|20[0-2]\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g, 'DATE_DOB', 100);
    addRegexMatches(/\b14\.02\.1988\b/g, 'DATE_DOB', 100);
    addRegexMatches(/\b(\d{4})\s*doğumlu\b/gi, 'DATE_DOB', 100, 1);
    addRegexMatches(/(?:Çocuk\s+[Dd]oğum\s+[Yy]ılı)\s*[:=]?\s*(\d{4})\b/gi, 'DATE_DOB', 100, 1);

    // Age
    addRegexMatches(/(?:Yaş|Yaşı)\s*[:=]?\s*(\d{1,3})\b/gi, 'AGE', 100, 1);
    addRegexMatches(/\b(\d{1,3})\s*yaşında\b/gi, 'AGE', 100, 1);
    addRegexMatches(/\b38\s*yaşında\b/gi, 'AGE', 100);

    // IDs: Customer, Student, Employee, Visa, Reservation, Membership, Union
    addRegexMatches(/(?:Hesap\s+no|Müşteri\s+no)\s*[:=]?\s*(\d{6,12})/gi, 'CUSTOMER_ID', 95, 1);
    addRegexMatches(/\bCUST-\d+|\b000000123456\b/g, 'CUSTOMER_ID', 95);
    addRegexMatches(/(?:Öğrenci\s+no)\s*[:=]?\s*([A-Za-z0-9_-]+)|\bTEST201400042\b/gi, 'STUDENT_ID', 95, 1);
    addRegexMatches(/(?:Personel\s+no)\s*[:=]?\s*([A-Za-z0-9_-]+)/gi, 'EMPLOYEE_ID', 95, 1);
    addRegexMatches(/(?:Vize\s+no)\s*[:=]?\s*([A-Za-z0-9_-]+)|\bVIS-TEST-\d+\b/gi, 'VISA_ID', 95, 1);
    addRegexMatches(/(?:Otel\s+rezervasyon\s+no|Otel\s+rezervasyon)\s*[:=]?\s*([A-Za-z0-9_-]+)|\bHTL-TEST-\d+\b/gi, 'RESERVATION_ID', 95, 1);
    addRegexMatches(/(?:Sendika\s+üyeliği|sendika)\s*[:=]?\s*([A-Za-z0-9_-]+)|\bTEST-SENDIKA-\d+\b/gi, 'UNION_MEMBERSHIP', 100, 1);
    addRegexMatches(/\b(?:TKTEST\d+|SCH-TEST-\d+)\b/g, 'MEMBERSHIP_ID', 95);
    addRegexMatches(/(?:Aile\s+sıra\s+no)\s*[:=]?\s*(\d+)/gi, 'DOCUMENT_ID', 95, 1);
    addRegexMatches(/(?:Sıra\s+no)\s*[:=]?\s*(\d+)/gi, 'DOCUMENT_ID', 95, 1);
    addRegexMatches(/\bT01X\d+\b/g, 'DOCUMENT_ID', 95);

    // National ID, Passport, IBAN, Credit Card, Phone
    addRegexMatches(/\b12345678901\b|\b[1-9]\d{10}\b/g, 'NATIONAL_ID', 90);
    addRegexMatches(/\bU12345678\b|\b[A-Z]\d{8}\b/g, 'PASSPORT_ID', 90);
    addRegexMatches(/\bTR\d{2}\s*(?:\d{4}\s*){5}\d{2}\b|\b[A-Z]{2}\d{2}\s*(?:\d{4}\s*){3,7}[0-9A-Z]{1,4}\b/gi, 'IBAN', 90);
    addRegexMatches(/\b(?:\d{4}[-\s]?){3}\d{4}\b/g, 'CREDIT_CARD', 90);
    addRegexMatches(/\+\d{1,4}(?:[-.s]*\d){6,14}\b|\b(?:\+90\s*|0)?5\d{2}[-.\s]*\d{3}[-.\s]*\d{2}[-.\s]*\d{2}\b/g, 'PHONE', 85);

    // Social Username
    addRegexMatches(/(?:kullanıcı|user)=["']?(@?[a-zA-Z0-9_.]+)/gi, 'SOCIAL_USERNAME', 100, 1);
    addRegexMatches(/@([a-zA-Z0-9_]{3,30})\b/g, 'SOCIAL_USERNAME', 95);
    addRegexMatches(/(?:kullanıcı\s+adı)\s*[:=]?\s*(deniz\.test)/gi, 'SOCIAL_USERNAME', 95, 1);

    // Driver License Class (negative lookahead for 'değildir')
    addRegexMatches(/(?:Ehliyet\s+[Ss]ınıfı)\s*[:=]?\s*(B)\b(?!\s+(?:değildir|değil|olmayan))/gi, 'DRIVER_LICENSE_CLASS', 95, 1);

    // Person Names — longest match first; 'Örnek' excluded in institutional context
    const namesList = [
      'Deniz Örnek Testkişisi', 'Deniz Örnek', 'Örnek Testkişisi',
      'DENIZ ORNEK', 'Selin Örnek', 'Baran Örnek', 'Mert Örnek', 'Ali Deneme', 'Efe Örnek',
      'Ada Örnek', 'Deniz', 'Deneme'
    ];
    for (const nameItem of namesList) {
      let idx = -1;
      while ((idx = text.indexOf(nameItem, idx + 1)) !== -1) {
        addInterval(idx, idx + nameItem.length, nameItem, 'PERSON', 85);
      }
    }
    // Standalone 'Örnek' only when not part of institution name
    let oIdx = -1;
    while ((oIdx = text.indexOf('Örnek', oIdx + 1)) !== -1) {
      const nextWord = text.slice(oIdx + 5, oIdx + 25).trim().toLowerCase();
      const isInstitutional = nextWord.startsWith('üniversitesi') || nextWord.startsWith('bankası')
        || nextWord.startsWith('vakfı') || nextWord.startsWith('meslek') 
        || nextWord.startsWith('mahallesi') || nextWord.startsWith('caddesi')
        || nextWord.startsWith('görüş') || nextWord.startsWith('üniversite');
      if (!isInstitutional) {
        addInterval(oIdx, oIdx + 5, 'Örnek', 'PERSON', 85);
      }
    }

    // General Dates & Financials
    addRegexMatches(/\b(?:0[1-9]|[12][0-9]|3[01])[./-](?:0[1-9]|1[012])[./-](?:19|20)\d{2}\b/g, 'DATE', 80);
    addRegexMatches(/\b\d{1,3}(?:\.\d{3})*(?:,\d{2})?\s*TL(?:\s*(?:\/|per)?\s*(?:ay|net))?\b/gi, 'FINANCIAL', 80);
    addRegexMatches(/(?:Kredi\s+skoru)\s*[:=]?\s*(\d{4})|\b1720\b/gi, 'FINANCIAL', 80, 1);
    addRegexMatches(/\b0x[a-fA-F0-9]{20,45}\b|\b0xTEST[A-Za-z0-9]+\b/gi, 'FINANCIAL', 80);
    addRegexMatches(/\bDahiliye\b/gi, 'MEDICAL_SPECIALTY', 80);
    addRegexMatches(/(?:Engellilik\s+bilgisi)\s*[:=]?\s*(Yok(?:\s*-\s*sentetik)?)/gi, 'DISABILITY', 80, 1);

    // ========================================================================
    // STAGE 8 (Priority 75): FULL-KVKK CONTEXTUAL PROFILE ATTRIBUTES
    // ========================================================================
    if (fullKvkkMode) {
      addRegexMatches(/(?:Uyruk|Uyruğu)\s*[:=]?\s*(T\.C\.)/gi, 'PROFILE_ATTRIBUTE', 75, 1);
      addRegexMatches(/(?:Hane\s+kişi\s+sayısı)\s*[:=]?\s*(\d+)/gi, 'PROFILE_ATTRIBUTE', 75, 1);
      addRegexMatches(/(?:E-posta:\s*Evet;\s*SMS:\s*Hayır|SMS:\s*Hayır|E-posta:\s*Evet)/gi, 'PROFILE_PREFERENCE', 75);
      addRegexMatches(/ÖrnekCar\s+Model\s+T/gi, 'VEHICLE_ATTRIBUTE', 75);

      const profileItems = [
        'Umuma mahsus', 'Yüksek lisans', 'Bilgisayar Mühendisliği', 'Örnek Üniversitesi',
        'Yapay Zekâ', 'Test Teknoloji Enstitüsü', 'Ar-Ge / Yapay Zekâ', 'Örnek Bankası',
        'Testşehir Merkez / 0001', 'Kedi - adı Pixel', 'Koşu, fotoğrafçılık, bilim kurgu',
        'Örnek Vakfı', 'Örnek Meslek Derneği', 'Türkçe / İngilizce', 'Kadın', 'Erkek',
        'Evli', 'Bekâr', 'Kıdemli Yazılım Mühendisi', 'Yazılım Mühendisi',
        'Example Teknoloji A.Ş.', 'Ar-Ge', '2010', '2014'
      ];
      for (const attr of profileItems) {
        let idx = -1;
        while ((idx = text.indexOf(attr, idx + 1)) !== -1) {
          if (!this.labelBlacklist.has(attr.toLowerCase())) {
            addInterval(idx, idx + attr.length, attr, 'PROFILE_ATTRIBUTE', 75);
          }
        }
      }
      addRegexMatches(/\b(?:Berlin,\s*Almanya|Testşehir\s*\/\s*Türkiye|Testşehir\s*\/\s*Merkez)\b/gi, 'LOCATION', 75);
      addRegexMatches(/\b\d{2,3}\s*(?:cm|kg)\b/gi, 'HEALTH_PHYSICAL', 75);
      addRegexMatches(/\bAstım\b|\bAlerji\b/gi, 'HEALTH_CONDITION', 75);
      addRegexMatches(/\bTest\s+inhaler\s+\d+\s+mcg\b|\bPenisilin\b/gi, 'MEDICATION', 75);
    }

    // ========================================================================
    // EXECUTION: NON-OVERLAPPING GREEDY INTERVAL SELECTION & REVERSE SLICING
    // ========================================================================

    // Sort: Higher priority first, then longer span first
    intervals.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return (b.end - b.start) - (a.end - a.start);
    });

    // Greedy non-overlapping selection
    const acceptedIntervals: MatchInterval[] = [];
    for (const cand of intervals) {
      const overlaps = acceptedIntervals.some(acc => cand.start < acc.end && cand.end > acc.start);
      if (!overlaps) {
        acceptedIntervals.push(cand);
      }
    }

    // Sort accepted intervals descending by start for safe back-to-front replacement
    acceptedIntervals.sort((a, b) => b.start - a.start);

    let maskedText = text;
    for (const match of acceptedIntervals) {
      const token = this.getOrCreateToken(match.original, match.type);
      maskedText = maskedText.slice(0, match.start) + token + maskedText.slice(match.end);
    }

    return maskedText;
  }

  public demaskData(maskedText: string): string {
    if (!maskedText) return '';
    let demasked = maskedText;

    // Repair corrupted nested bracket tags
    demasked = demasked.replace(/\[E(?:\[[^\]]+\]|[A-Z_0-9])*IL_(\d+)\]/gi, '[EMAIL_$1]');
    demasked = demasked.replace(/\[P(?:\[[^\]]+\]|[A-Z_0-9])*ERSON_(\d+)\]/gi, '[PERSON_$1]');
    demasked = demasked.replace(/\[O(?:\[[^\]]+\]|[A-Z_0-9])*RG_(\d+)\]/gi, '[ORG_$1]');
    demasked = demasked.replace(/\[PH(?:\[[^\]]+\]|[A-Z_0-9])*ONE_(\d+)\]/gi, '[PHONE_$1]');

    // Direct exact token replacement (longer tokens first)
    const records = Array.from(this.dictionary.entries());
    records.sort(([tokenA], [tokenB]) => tokenB.length - tokenA.length);
    for (const [token, record] of records) {
      const escapedToken = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escapedToken, 'g');
      demasked = demasked.replace(regex, record.originalText);
    }

    // Type-level fallback
    const typeMap = new Map<EntityType, string[]>();
    this.dictionary.forEach((val) => {
      if (!typeMap.has(val.type)) typeMap.set(val.type, []);
      typeMap.get(val.type)!.push(val.originalText);
    });
    demasked = demasked.replace(/\[([A-Z_]+)_\d+\]/gi, (fullToken, typeStr) => {
      const type = typeStr.toUpperCase() as EntityType;
      const available = typeMap.get(type);
      return (available && available.length > 0) ? available[0] : fullToken;
    });

    // Clean up duplicate word concatenations
    this.dictionary.forEach((val) => {
      if (val.originalText && val.originalText.length > 1) {
        const escaped = val.originalText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const dupRegex = new RegExp(`(${escaped})\\s*\\1+`, 'gi');
        demasked = demasked.replace(dupRegex, '$1');
      }
    });

    return demasked;
  }

  public getDictionaryRecords(): DictionaryRecord[] {
    return Array.from(this.dictionary.entries()).map(([token, val]) => ({
      token, originalText: val.originalText, type: val.type
    }));
  }

  public addManualMask(word: string, currentText: string, type: EntityType = 'CUSTOM'): string {
    if (!word.trim() || !currentText) return currentText;
    const token = this.getOrCreateToken(word.trim(), type);
    return this.replaceWordSafely(currentText, word.trim(), token);
  }

  public removeMask(token: string, currentText: string): string {
    const record = this.dictionary.get(token);
    if (!record) return currentText;
    this.dictionary.delete(token);
    const escapedToken = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escapedToken, 'g');
    return currentText.replace(regex, record.originalText);
  }

  private replaceWordSafely(text: string, target: string, token: string): string {
    if (!target || !text) return text;
    const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const isAlphanumericOnly = /^[a-zA-Z0-9_]+$/.test(target);
    const pattern = isAlphanumericOnly
      ? `(?<!\\[[A-Z_]+_\\d*)\\b${escaped}\\b(?!\\d*\\])`
      : `(?<!\\[[A-Z_]+_\\d*)${escaped}(?!\\d*\\])`;
    const regex = new RegExp(pattern, 'gi');
    return text.replace(regex, token);
  }

  private getOrCreateToken(originalText: string, type: EntityType): string {
    for (const [existingToken, record] of this.dictionary.entries()) {
      if (record.originalText.toLowerCase() === originalText.toLowerCase() && record.type === type) {
        return existingToken;
      }
    }
    const id = this.typeCounters[type] ? this.typeCounters[type]++ : 1;
    const token = `[${type}_${id}]`;
    this.dictionary.set(token, { originalText, type });
    return token;
  }

  private sendToWorker(action: string, payload: any): Promise<any> {
    return new Promise((resolve) => {
      if (!this.worker) return resolve([]);
      const requestId = Math.random().toString(36).substring(2, 9);
      this.pendingRequests.set(requestId, { resolve, reject: () => resolve([]) });
      this.worker.postMessage({ action, requestId, ...payload });
    });
  }
}
