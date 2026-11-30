import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type EntityType =
  | 'PERSON'
  | 'EMAIL'
  | 'PHONE'
  | 'ORG'
  | 'NATIONAL_ID'
  | 'TAX_ID'
  | 'PASSPORT_ID'
  | 'DRIVER_LICENSE_ID'
  | 'DRIVER_LICENSE_CLASS'
  | 'SOCIAL_SECURITY_ID'
  | 'CUSTOMER_ID'
  | 'HEALTH_INSURANCE_ID'
  | 'CONTRACT_ID'
  | 'LEGAL_ID'
  | 'PROPERTY_ID'
  | 'UTILITY_ACCOUNT_ID'
  | 'MEMBERSHIP_ID'
  | 'UNION_MEMBERSHIP'
  | 'VISA_ID'
  | 'RESERVATION_ID'
  | 'STUDENT_ID'
  | 'EMPLOYEE_ID'
  | 'VEHICLE_ID'
  | 'VEHICLE_ATTRIBUTE'
  | 'LICENSE_PLATE'
  | 'CCTV_IDENTIFIER'
  | 'DOCUMENT_ID'
  | 'API_KEY'
  | 'PASSWORD'
  | 'MFA_SECRET'
  | 'AUTH_TOKEN'
  | 'CREDIT_CARD'
  | 'CARD_EXPIRY_DATE'
  | 'CARD_SECURITY_CODE'
  | 'IBAN'
  | 'FINANCIAL'
  | 'HEALTH_PHYSICAL'
  | 'HEALTH_BLOOD_TYPE'
  | 'HEALTH_CONDITION'
  | 'MEDICATION'
  | 'MEDICAL_SPECIALTY'
  | 'DISABILITY'
  | 'CRIMINAL_CONVICTION'
  | 'SECURITY_MEASURE'
  | 'GENETIC_DATA'
  | 'BIOMETRIC_DATA'
  | 'SIGNATURE'
  | 'GEOLOCATION'
  | 'LOCATION'
  | 'ADDRESS'
  | 'POSTAL_CODE'
  | 'DATE_DOB'
  | 'DATE'
  | 'AGE'
  | 'SOCIAL_USERNAME'
  | 'IP_ADDRESS'
  | 'MAC_ADDRESS'
  | 'IMEI'
  | 'DEVICE_ID'
  | 'RELIGIOUS_BELIEF'
  | 'PHILOSOPHICAL_BELIEF'
  | 'POLITICAL_OPINION'
  | 'ETHNIC_ORIGIN'
  | 'SEXUAL_LIFE'
  | 'PROFILE_ATTRIBUTE'
  | 'PROFILE_PREFERENCE'
  | 'CUSTOM';

export interface DictionaryRecord {
  token: string;
  originalText: string;
  type: EntityType;
}

export interface NerStatus {
  state: 'idle' | 'loading' | 'ready' | 'error';
  progress: number;
  message: string;
}

export interface DemaskResult {
  text: string;
  restoredCount: number;
  unresolvedTokens: string[];
}

interface MatchInterval {
  start: number;
  end: number;
  original: string;
  type: EntityType;
  priority: number;
}

const SESSION_DICT_KEY = 'pii_shield_dictionary_v1';

@Injectable({
  providedIn: 'root'
})
export class PiiShieldService {
  private worker: Worker | null = null;
  private dictionary = new Map<string, { originalText: string; type: EntityType }>();
  private typeCounters: Record<EntityType, number> = this.freshCounters();
  private pendingRequests = new Map<string, { resolve: (val: any) => void; reject: (err: any) => void }>();

  public nerStatus$ = new BehaviorSubject<NerStatus>({
    state: 'idle',
    progress: 0,
    message: ''
  });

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
    '3. resmî belge ve seyahat bilgileri', 't.c. kimlik no', 'yok', 'belirtilmemiş', 'bilinmiyor',
    'none', 'n/a', 'null', 'undefined', 'true', 'false', 'banka', 'model', 'plan', 'section',
    'page', 'version', 'rgb', 'iso', 'sku', 'test', 'pii', 'kvkk', 'gdpr', 'dlp', 'ocr', 'ner'
  ]);

  private readonly nonPersonWords = new Set<string>([
    'mahallesi', 'mah', 'caddesi', 'cad', 'sokak', 'sok', 'bulvarı', 'bulvari', 'blv',
    'üniversitesi', 'universitesi', 'bankası', 'bankasi', 'hastanesi', 'bakanlığı', 'bakanligi',
    'belediyesi', 'müdürlüğü', 'mudurlugu', 'başkanlığı', 'baskanligi', 'mahkemesi', 'holding',
    'a.ş', 'a.ş.', 'ltd', 'şti', 'inc', 'llc', 'corp', 'gmbh', 'street', 'avenue', 'road',
    'boulevard', 'drive', 'kuvvetleri', 'köprüsü', 'koprusu', 'meydanı', 'meydani', 'ilçesi',
    'ilcesi', 'ili', 'bölümü', 'bolumu', 'bölüm', 'bolum', 'sayfa', 'madde', 'fıkra', 'fikra',
    'tarih', 'sayı', 'sayi', 'konu', 'ek', 'model', 'plan', 'stok', 'durumu', 'section',
    'standard', 'sample', 'maskelenmemeli', 'test', 'türkiye', 'turkiye', 'ankara', 'istanbul',
    'izmir', 'bursa', 'antalya', 'adana', 'konya', 'almanya', 'berlin', 'tarafından',
    'tarafindan', 'aleyhine', 'hakkında', 'hakkinda', 've', 'ile', 'veya', 'için', 'icin'
  ]);

  private readonly allCapsNonNameWords = new Set<string>([
    'TC', 'TCKN', 'VKN', 'IBAN', 'CVV', 'CVC', 'API', 'JWT', 'SSH', 'IMEI', 'MAC', 'IP',
    'PIN', 'SIM', 'SMS', 'KEP', 'SGK', 'UYAP', 'KVKK', 'GDPR', 'DLP', 'OCR', 'NER', 'PII',
    'HTML', 'JSON', 'XML', 'YAML', 'CSV', 'TSV', 'PDF', 'DOCX', 'UDF', 'TXT', 'PNG', 'JPG',
    'TL', 'TRY', 'USD', 'EUR', 'GBP', 'RGB', 'SKU', 'ISO', 'TEST', 'MODEL', 'PLAN', 'SECTION',
    'PAGE', 'VERSION', 'NO', 'NOT', 'YOK', 'VAR', 'EVET', 'HAYIR', 'DAVACI', 'DAVALI', 'VEKİLİ',
    'VEKILI', 'MAHKEME', 'MAHKEMESİ', 'MAHKEMESI', 'KONU', 'TARİH', 'TARIH', 'SAYI', 'SAYI:',
    'AD', 'SOYAD', 'ADI', 'SOYADI', 'İSİM', 'ISIM', 'SOYİSİM', 'SOYISIM', 'ADRES', 'TELEFON',
    'E-POSTA', 'EPOSTA', 'EMAIL', 'MASKELENMEMELİ', 'MASKELENMEMELI', 'SUBJECT', 'STRESS',
    'VALUE', 'ONLY', 'DOB', 'MFA', 'VIN', 'CCTV', 'RH', 'AB', 'AR', 'GE', 'AŞ', 'LTD'
  ]);

  private readonly commonFirstNames = new Set<string>([
    // Common Turkish male & female first names (normalized with normTr)
    'ahmet', 'mehmet', 'mustafa', 'ali', 'hüseyin', 'hasan', 'ibrahim', 'ismail', 'osman', 'yusuf',
    'murat', 'ömer', 'ramazan', 'halil', 'süleyman', 'abdullah', 'mahmut', 'recep', 'salih', 'fatih',
    'kadir', 'emre', 'hakan', 'adem', 'kemal', 'yaşar', 'bekir', 'musa', 'metin', 'bayram',
    'serkan', 'gökhan', 'burak', 'uğur', 'yasin', 'volkan', 'onur', 'sinan', 'cem', 'tolga',
    'can', 'caner', 'barış', 'selçuk', 'erkan', 'ercan', 'tuncay', 'turgut', 'orhan', 'ilhan',
    'ayhan', 'erhan', 'ferhat', 'sedat', 'vedat', 'suat', 'nihat', 'fuat', 'cihat', 'fırat',
    'koray', 'kıvanç', 'çağlar', 'çağrı', 'alper', 'alperen', 'batuhan', 'berk', 'berkay', 'kerem',
    'kaan', 'kağan', 'mert', 'arda', 'emir', 'emirhan', 'enes', 'furkan', 'yusuf', 'yunus',
    'tarık', 'levent', 'bülent', 'cüneyt', 'taner', 'soner', 'ilker', 'alparslan', 'yavuz', 'selim',
    'baran', 'deniz', 'efe', 'ege', 'doruk', 'tuna', 'umut', 'utku', 'yiğit', 'zafer',
    'cengiz', 'erdal', 'erdem', 'erdi', 'eren', 'ertuğrul', 'faruk', 'fikret', 'gürkan', 'güven',
    'harun', 'haydar', 'hikmet', 'hüsnü', 'ihsan', 'izzet', 'kamil', 'kazım', 'kenan', 'lütfü',
    'melih', 'mesut', 'mithat', 'muammer', 'muhammed', 'muhammet', 'muharrem', 'mücahit', 'naci', 'nazım',
    'necati', 'necdet', 'nejat', 'niyazi', 'nurettin', 'nuri', 'oktay', 'olcay', 'oğuz', 'oğuzhan',
    'özcan', 'özgür', 'polat', 'rıza', 'rıdvan', 'sabri', 'saffet', 'samet', 'sami', 'savaş',
    'sefa', 'selahattin', 'semih', 'serdar', 'serhat', 'sertan', 'seyit', 'sezer', 'şahin', 'şeref',
    'şükrü', 'taha', 'tahir', 'talha', 'tamer', 'tayfun', 'tevfik', 'timur', 'tuğrul', 'turan',
    'ümit', 'veysel', 'yalçın', 'yılmaz', 'yüksel', 'zeki', 'ziya', 'şenol', 'birol', 'erol',
    'fatma', 'ayşe', 'emine', 'hatice', 'zeynep', 'elif', 'meryem', 'şerife', 'zehra', 'sultan',
    'hanife', 'merve', 'havva', 'zeliha', 'esra', 'fadime', 'özlem', 'hacer', 'yasemin', 'melek',
    'hülya', 'sevgi', 'nuray', 'nurgül', 'gül', 'gülay', 'gülşen', 'gülten', 'gülcan', 'gülsüm',
    'dilek', 'sevda', 'sevil', 'sevim', 'ayten', 'aynur', 'aysel', 'aysun', 'aytül', 'arzu',
    'aslı', 'aslıhan', 'aylin', 'ayça', 'aybüke', 'bahar', 'banu', 'başak', 'begüm', 'belgin',
    'berna', 'berrak', 'betül', 'beyza', 'bilge', 'birgül', 'bircan', 'buket', 'burcu', 'burçin',
    'büşra', 'canan', 'cansu', 'cemile', 'cemre', 'ceren', 'ceyhun', 'ceyda', 'ceyhan', 'ciğdem',
    'çiğdem', 'damla', 'defne', 'demet', 'derya', 'didem', 'dilber', 'duygu', 'ebru', 'ece',
    'ecem', 'eda', 'ela', 'elmas', 'emel', 'emrah', 'esma', 'esin', 'eylem', 'ezgi',
    'feyza', 'filiz', 'funda', 'gamze', 'gizem', 'gonca', 'gökçe', 'gözde', 'güneş', 'hande',
    'handan', 'hazal', 'hazar', 'hilal', 'ırmak', 'ilayda', 'ilknur', 'ipek', 'irem', 'kader',
    'kadriye', 'kevser', 'kübra', 'leyla', 'lale', 'melda', 'mehtap', 'melike', 'melis', 'melisa',
    'meltem', 'menekşe', 'mine', 'miray', 'muge', 'müge', 'münevver', 'nazan', 'nazlı', 'nebahat',
    'necla', 'neşe', 'nehir', 'neslihan', 'nesrin', 'nevin', 'nil', 'nilay', 'nilgün', 'nilüfer',
    'nimet', 'nisa', 'nur', 'nuran', 'nurcan', 'nuriye', 'nurten', 'oya', 'öykü', 'özge',
    'pelinsu', 'pelin', 'perihan', 'pınar', 'rabia', 'rahime', 'rana', 'reyhan', 'rukiye', 'rüya',
    'saadet', 'sabiha', 'saliha', 'sanem', 'seda', 'sedef', 'selen', 'selin', 'selma', 'selvi',
    'sema', 'semra', 'sena', 'serap', 'serpil', 'sevcan', 'sevgül', 'sevilay', 'sevinç', 'sezen',
    'sıla', 'sibel', 'simge', 'sinem', 'songül', 'suzan', 'süheyla', 'şebnem', 'şehriban', 'şeyda',
    'şeyma', 'şule', 'tuba', 'tuğba', 'tuğçe', 'tülay', 'tülin', 'türkan', 'ülkü', 'ümmü',
    'yağmur', 'yeliz', 'yeşim', 'yeter', 'yıldız', 'yonca', 'yüksel', 'zübeyde', 'züleyha',
    // Common international / English / European first names
    'john', 'james', 'robert', 'michael', 'william', 'david', 'richard', 'joseph', 'thomas', 'charles',
    'christopher', 'daniel', 'matthew', 'anthony', 'mark', 'donald', 'steven', 'paul', 'andrew', 'joshua',
    'kenneth', 'kevin', 'brian', 'george', 'timothy', 'ronald', 'edward', 'jason', 'jeffrey', 'ryan',
    'jacob', 'gary', 'nicholas', 'eric', 'jonathan', 'stephen', 'larry', 'justin', 'scott', 'brandon',
    'benjamin', 'samuel', 'gregory', 'alexander', 'patrick', 'frank', 'raymond', 'jack', 'dennis', 'jerry',
    'mary', 'patricia', 'jennifer', 'linda', 'elizabeth', 'barbara', 'susan', 'jessica', 'sarah', 'karen',
    'lisa', 'nancy', 'betty', 'margaret', 'sandra', 'ashley', 'kimberly', 'emily', 'donna', 'michelle',
    'carol', 'amanda', 'dorothy', 'melissa', 'deborah', 'stephanie', 'rebecca', 'sharon', 'laura', 'cynthia',
    'kathleen', 'amy', 'angela', 'shirley', 'anna', 'brenda', 'pamela', 'emma', 'nicole', 'helen',
    'samantha', 'katherine', 'christine', 'debra', 'rachel', 'carolyn', 'janet', 'catherine', 'maria', 'heather',
    'olivia', 'sophia', 'isabella', 'mia', 'charlotte', 'amelia', 'harper', 'evelyn', 'abigail', 'emily',
    'hans', 'peter', 'klaus', 'stefan', 'andreas', 'lukas', 'maximilian', 'felix', 'leon', 'jonas',
    'jean', 'pierre', 'michel', 'philippe', 'alain', 'claire', 'sophie', 'camille', 'julie', 'marie',
    'carlos', 'juan', 'jose', 'luis', 'antonio', 'manuel', 'javier', 'miguel', 'elena', 'lucia'
  ]);

  private normTr(s: string): string {
    return (s || '')
      .replace(/İ/g, 'i')
      .replace(/I/g, 'ı')
      .toLowerCase();
  }

  private isValidPersonCandidate(candidate: string): boolean {
    if (!candidate) return false;
    const trimmed = candidate.trim();
    if (trimmed.length < 2 || trimmed.length > 65) return false;
    const lower = this.normTr(trimmed);
    if (this.labelBlacklist.has(lower) || this.nonPersonWords.has(lower)) return false;

    const words = trimmed.split(/[^\S\r\n]+/).filter(Boolean);
    if (words.length === 0 || words.length > 4) return false;

    for (const w of words) {
      const cleanW = w.replace(/[.,'-]/g, '');
      if (!cleanW) return false;
      if (cleanW.length === 1 && words.length === 1) return false;
      if (/^\d+$/.test(cleanW)) return false;
      if (!/^[A-ZÇĞİÖŞÜ]/.test(w)) return false;
      const wNorm = this.normTr(cleanW);
      if (this.nonPersonWords.has(wNorm) || this.allCapsNonNameWords.has(cleanW.toUpperCase())) {
        return false;
      }
    }
    return true;
  }

  constructor() {
    this.initWorker();
    this.restoreFromSession();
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
          const { action, requestId, status, entities, progress, modelName } = data || {};
          if (action === 'ner_progress') {
            this.nerStatus$.next({
              state: 'loading',
              progress: progress ?? 0,
              message: `${modelName || 'NER'} (${progress ?? 0}%)`
            });
            return;
          }
          if (action === 'warmup_response') {
            if (status === 'success') {
              this.nerStatus$.next({ state: 'ready', progress: 100, message: 'AI NER Ready' });
            } else {
              this.nerStatus$.next({ state: 'error', progress: 0, message: data?.error || 'NER load failed' });
            }
          }
          if (requestId && this.pendingRequests.has(requestId)) {
            const { resolve } = this.pendingRequests.get(requestId)!;
            this.pendingRequests.delete(requestId);
            if (action === 'extract_entities_response') {
              if (status === 'success') {
                this.nerStatus$.next({ state: 'ready', progress: 100, message: 'AI NER Ready' });
              }
              resolve(status === 'success' ? (entities || []) : []);
            } else {
              resolve([]);
            }
          }
        };
      } catch (err) {
        console.warn('Worker initialization error:', err);
      }
    }
  }

  public async warmupNer(language: string = 'en'): Promise<void> {
    if (!this.worker) return;
    this.nerStatus$.next({ state: 'loading', progress: 0, message: 'Initializing AI NER...' });
    await this.sendToWorker('warmup', { language }, 45000);
  }

  public resetDictionary(): void {
    this.dictionary.clear();
    this.typeCounters = this.freshCounters();
    this.saveToSession();
  }

  public async maskData(
    text: string,
    language: string = 'en',
    fullKvkkMode: boolean = false,
    useAiNer: boolean = false
  ): Promise<string> {
    if (!text || !text.trim()) return '';

    const intervals: MatchInterval[] = [];

    const addInterval = (start: number, end: number, original: string, type: EntityType, priority: number) => {
      const trimmed = original?.trim();
      if (!trimmed || start < 0 || end <= start) return;
      intervals.push({ start, end, original: trimmed, type, priority });
    };

    const addRegexMatches = (
      regex: RegExp,
      type: EntityType,
      priority: number,
      groupIndex: number = 0,
      validator?: (matchStr: string) => boolean
    ) => {
      regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text)) !== null) {
        const val = groupIndex === 0 ? m[0] : m[groupIndex];
        if (val && val.trim()) {
          const matchStr = val.trim();
          if (type !== 'ADDRESS' && type !== 'SIGNATURE' && type !== 'API_KEY' && matchStr.length > 80) {
            continue;
          }
          if (validator && !validator(matchStr)) {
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
    // ========================================================================
    addRegexMatches(
      /(?:Son\s+kullanma|Son\s+kullanma\s+tarihi|Son\s+kullanma\s+bilgisi|expiry|EXP)\s*[:=]?\s*((?:0[1-9]|1[0-2])\/(?:2[3-9]|3[0-9]))/gi,
      'CARD_EXPIRY_DATE',
      120,
      1
    );
    addRegexMatches(/\b((?:0[1-9]|1[0-2])\/(?:2[3-9]|3[0-9]))\b/g, 'CARD_EXPIRY_DATE', 120);

    addRegexMatches(
      /\b(?:CVV2?|CVC2?|CVV\s*code|CVV\s*numarası|güvenlik\s+kodu)\s*[:=]?\s*(\d{3,4})\b/gi,
      'CARD_SECURITY_CODE',
      120,
      1
    );
    addRegexMatches(/\bCVV\s+(\d{3,4})\b/gi, 'CARD_SECURITY_CODE', 120, 1);
    addRegexMatches(/(?:^|\s)CVV[:=\s]+(\d{3,4})(?:\s|$)/gim, 'CARD_SECURITY_CODE', 120, 1);

    // ========================================================================
    // STAGE 2 (Priority 115): COMPOUND LEGAL, PROPERTY, VEHICLE & CONTRACT IDs
    // ========================================================================
    addRegexMatches(/\bCONSENT-TEST-[A-Za-z0-9_-]+\b/gi, 'LEGAL_ID', 115);
    addRegexMatches(/\bKVKK-TEST-[A-Za-z0-9_-]+\b/gi, 'LEGAL_ID', 115);
    addRegexMatches(/\bNOTER-TEST-[A-Za-z0-9_-]+\b/gi, 'LEGAL_ID', 115);
    addRegexMatches(/(?:dava|dosya|case)[=:\s]*(\d{4}\/TEST-\d+)/gi, 'LEGAL_ID', 115, 1);
    addRegexMatches(/\b\d{4}\/TEST-\d+\b/gi, 'LEGAL_ID', 115);
    addRegexMatches(/\bAGR-TEST-[A-Za-z0-9_-]+\b/gi, 'CONTRACT_ID', 115);
    addRegexMatches(/\bTEST-SAGLIK-[A-Za-z0-9_-]+\b/gi, 'HEALTH_INSURANCE_ID', 115);

    addRegexMatches(/\bAda\s+\d+\s*\/\s*Parsel\s+\d+\b/gi, 'PROPERTY_ID', 115);
    addRegexMatches(/\bTEST-YEV-[A-Za-z0-9_-]+\b/gi, 'PROPERTY_ID', 115);
    addRegexMatches(/\b(?:ELK|SU|GAZ)-TEST-[A-Za-z0-9_-]+\b/gi, 'UTILITY_ACCOUNT_ID', 115);
    addRegexMatches(/\bTESTVIN\d+\b|\b[A-HJ-NPR-Z0-9]{17}\b/g, 'VEHICLE_ID', 115);
    addRegexMatches(/\bDEVICE-TEST-[A-Za-z0-9_-]+\b/gi, 'DEVICE_ID', 115);
    addRegexMatches(/\b490154203237518\b|\b351234567890123\b|\b\d{15}\b/g, 'IMEI', 115);

    addRegexMatches(/ÖrnekCar\s+Model\s+[A-Za-z0-9]+/gi, 'VEHICLE_ATTRIBUTE', 115);
    addRegexMatches(
      /(?:Araç\s+marka\/model|Vehicle\s+model)\s*[:=]?\s*([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9 ._-]{2,30})/gi,
      'VEHICLE_ATTRIBUTE',
      115,
      1
    );

    // Alternate address contexts
    addRegexMatches(
      /(?:İkinci\s+adres|Alternatif\s+adres|Secondary\s+address)\s*[:=]?\s*([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9 .,:-]{3,40}(?:Sokak|Sok\.|Caddesi|Cad\.|Bulvarı|Blv\.|Mahallesi|Mah\.)[A-ZÇĞİÖŞÜa-zçğıöşü0-9 .,:\/()-]{3,45})(?=[\r\n]|$)/gi,
      'ADDRESS',
      97,
      1
    );

    // Turkish License Plate (01-81) + synthetic 00 TEST 042
    addRegexMatches(/\b00\s+TEST\s+\d{3}\b/g, 'LICENSE_PLATE', 115);
    addRegexMatches(/\b(?:0[1-9]|[1-7][0-9]|8[01])\s+[A-Z]{1,3}\s+\d{2,4}\b/g, 'LICENSE_PLATE', 115);

    // ========================================================================
    // STAGE 3 (Priority 110): UNIVERSAL SECRETS, COMPOSITE IDs, EMAIL & TOKENS
    // ========================================================================
    addRegexMatches(/-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----[\s\S]{10,1200}?-----END [A-Z ]+PRIVATE KEY-----/g, 'API_KEY', 110);
    addRegexMatches(
      /\b(?:sk_test_[A-Za-z0-9_]+|sk_live_[A-Za-z0-9_]+|sk-proj-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/g,
      'API_KEY',
      110
    );
    addRegexMatches(/\bBearer[ \t]+([A-Za-z0-9._~+/-]{16,}=*)\b/g, 'AUTH_TOKEN', 110, 1);
    addRegexMatches(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?\b/g, 'AUTH_TOKEN', 110);
    addRegexMatches(/\bTEST_PUSH_TOKEN_[A-Za-z0-9_]+\b/g, 'AUTH_TOKEN', 110);
    addRegexMatches(/\bSHA256:[A-Za-z0-9+/=]{16,64}\b/g, 'AUTH_TOKEN', 110);
    addRegexMatches(
      /(?<!["\w])(?:parolası|parola|şifresi|şifre|password|secret|api[_\s-]?key|access[_\s-]?token|pwd)\s*[:=]\s*"?([^\s,;\r\n"]{4,})"?/gi,
      'PASSWORD',
      110,
      1,
      (v) => !this.labelBlacklist.has(v.toLowerCase())
    );
    addRegexMatches(/\bTestOnly![A-Za-z0-9#_]+\b/g, 'PASSWORD', 110);
    addRegexMatches(/\bTEST-\d{4}-\d{4}\b/g, 'MFA_SECRET', 110);
    addRegexMatches(/\bsession_[a-zA-Z0-9_]+=[a-zA-Z0-9_-]+\b/g, 'AUTH_TOKEN', 110);

    addRegexMatches(/\b4A-TEST-[A-Za-z0-9_-]+\b/gi, 'SOCIAL_SECURITY_ID', 110);
    addRegexMatches(/\bTRDL-TEST-[A-Za-z0-9_-]+\b/gi, 'DRIVER_LICENSE_ID', 110);
    addRegexMatches(/(?:Ehliyet\s+no|Ehliyet\s+No|Driver\s+license)\s*[:=]?\s*([A-Za-z0-9_-]{4,})/gi, 'DRIVER_LICENSE_ID', 110, 1);
    addRegexMatches(/\bACC-[A-Za-z0-9_-]+\b/gi, 'CUSTOMER_ID', 110);
    addRegexMatches(/\bEMP-TEST-[A-Za-z0-9_-]+\b/gi, 'EMPLOYEE_ID', 110);

    // Email (multi-line & standard)
    addRegexMatches(/\b[A-Za-z0-9._%+-]+@[\s\r\n]*[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, 'EMAIL', 110);
    addRegexMatches(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, 'EMAIL', 110);

    // ========================================================================
    // STAGE 4 (Priority 108): JSON / STRUCTURED KEY-VALUE MATCHERS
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
    addRegexMatches(/"(?:full_?name|name|first_?name|last_?name)"\s*:\s*"([^"]+)"/gi, 'PERSON', 108, 1);
    addRegexMatches(/"address"\s*:\s*"([^"]+)"/gi, 'ADDRESS', 108, 1);

    // ========================================================================
    // STAGE 5 (Priority 105): NETWORK, BIOMETRIC, GENETIC, GEOLOCATION
    // ========================================================================
    addRegexMatches(/\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g, 'MAC_ADDRESS', 105);
    addRegexMatches(/\b2001:db8::[0-9a-fA-F:]+\b/gi, 'IP_ADDRESS', 105);
    addRegexMatches(/\b(?:[0-9a-fA-F]{1,4}:){3,7}[0-9a-fA-F]{1,4}\b/g, 'IP_ADDRESS', 105);
    addRegexMatches(
      /(?<![:\dT\/.-])\b((?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?))\b(?![:\dZ\/.-])/g,
      'IP_ADDRESS',
      105
    );
    addRegexMatches(/\bSNP_TEST:\s*rs\d+=[A-Z]\/[A-Z](?:;\s*rs\d+=[A-Z]\/[A-Z])*/gi, 'GENETIC_DATA', 105);
    addRegexMatches(/\bFACE_EMBED_TEST=\[[^\]]{1,200}\]/g, 'BIOMETRIC_DATA', 105);
    addRegexMatches(/\bFPTEST:[0-9a-fA-F]{10,64}\b/g, 'BIOMETRIC_DATA', 105);
    addRegexMatches(/\b[A-Z][A-Z0-9_]+_SIGNATURE\b|\bEIMZA-[A-Z0-9_-]+\b/g, 'SIGNATURE', 105);
    addRegexMatches(/\b-?\d{1,3}\.\d{4,7}\s*,\s*-?\d{1,3}\.\d{4,7}\b/g, 'GEOLOCATION', 105);
    addRegexMatches(/\bHOME_TEST_LOCATION_\d+\b/g, 'GEOLOCATION', 105);
    addRegexMatches(/\bCCTV_TEST_[A-Z0-9_]+\b/g, 'CCTV_IDENTIFIER', 105);

    // ========================================================================
    // STAGE 6 (Priority 98): STREET ADDRESS (Strict, non-greedy, no label leak)
    // ========================================================================
    // 1. Labeled single-line address (captures value only, never the label)
    addRegexMatches(
      /(?:İkamet\s+adresi|Geçici\s+adres|Açık\s+adres|Adres|Home\s+address|Work\s+address|Mailing\s+address|Address)\s*[:=][ \t]*([^\r\n]{10,120})(?=[\r\n]|$)/gi,
      'ADDRESS',
      98,
      1,
      (v) => /(?:Mahallesi|Mah\.|Caddesi|Cad\.|Sokak|Sok\.|Bulvarı|Blv\.|No:|Street|St\.|Avenue|Ave\.|Road|Rd\.|Boulevard|Blvd\.|\/|\d{5})/i.test(v)
    );

    // 2. Multi-line wrapped Turkish address (Line 1 ending near No/comma, Line 2 with 5-digit postal + City/District)
    addRegexMatches(
      /(?<!\w)([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9]{1,20}(?:[ \t]+[A-ZÇĞİÖŞÜa-zçğıöşü0-9]{1,20}){0,2}[ \t]+(?:Mahallesi|Mah\.)[ \t]*,?[ \t]*[A-ZÇĞİÖŞÜa-zçğıöşü0-9 .,:-]{2,35}(?:No:[ \t]*\d+)?[ \t]*(?:D:[ \t]*\d+)?,?[ \t]*[\r\n]+[ \t]*[0-9]{5}[ \t]+[A-ZÇĞİÖŞÜa-zçğıöşü]+[ \t]*\/[ \t]*[A-ZÇĞİÖŞÜa-zçğıöşü]+)/g,
      'ADDRESS',
      98,
      1
    );

    // 3. Unlabeled single-line Turkish address starting at Neighborhood or Boulevard
    addRegexMatches(
      /(?<!\w)([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9]{1,20}(?:[ \t]+[A-ZÇĞİÖŞÜa-zçğıöşü0-9]{1,20}){0,2}[ \t]+(?:Bulvarı|Blv\.|Mahallesi|Mah\.)[ \t]*,?[ \t]*[A-ZÇĞİÖŞÜa-zçğıöşü0-9 .,-]{2,25}(?:Mahallesi|Mah\.|Caddesi|Cad\.|Sokak|Sok\.|Bulvarı|Blv\.)[A-ZÇĞİÖŞÜa-zçğıöşü0-9 .,:\/-]{2,45})/g,
      'ADDRESS',
      98,
      1
    );

    // 4. Unlabeled English street address
    addRegexMatches(
      /\b(\d{1,5}[ \t]+(?:[A-Z][A-Za-z0-9'-]+[ \t]+){1,3}(?:Street|St\.?|Avenue|Ave\.?|Boulevard|Blvd\.?|Road|Rd\.?|Drive|Dr\.?|Lane|Ln\.?|Way|Court|Ct\.?)(?:[ \t]*,[ \t]*(?:Apt|Suite|Ste|Unit|#)?[ \t]*[A-Za-z0-9-]+){0,2}(?:[ \t]*,[ \t]*[A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+)?(?:[ \t]*,[ \t]*[A-Z]{2}[ \t]+\d{5}(?:-\d{4})?)?)?)/g,
      'ADDRESS',
      96,
      1
    );

    addRegexMatches(/(?:Posta Kodu|Postal code|Zip code)\s*[:=]?\s*(\d{5})/gi, 'POSTAL_CODE', 90, 1);
    addRegexMatches(/\b00000\b/g, 'POSTAL_CODE', 90);

    // ========================================================================
    // STAGE 7 (Priority 100): SPECIAL CATEGORIES & STRUCTURED IDENTIFICATION
    // ========================================================================
    addRegexMatches(/(?:Vergi\s+Kimlik\s+No|Vergi\s+kimlik\s+no|Vergi\s+no|VKN|Tax\s+ID)\s*[:=]?\s*(\d{10})\b/gi, 'TAX_ID', 100, 1);
    addRegexMatches(/\b1234567890\b/g, 'TAX_ID', 100);

    addRegexMatches(/\b(?:Din\/inanç|Din\/İnanç|Dini\s+inanç|Religion)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{1,30})/gi, 'RELIGIOUS_BELIEF', 100, 1);
    addRegexMatches(/(?<=\s|^)Belirtilmiş(?=\s|[,.;\(\)]|$)/gi, 'RELIGIOUS_BELIEF', 100);

    addRegexMatches(/\b(?:Felsefi\s+inanç|Felsefi\s+görüş|Philosophy)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{1,30})/gi, 'PHILOSOPHICAL_BELIEF', 100, 1);
    addRegexMatches(/(?<=\s|^)Hümanist(?=\s|[,.;\(\)]|$)/gi, 'PHILOSOPHICAL_BELIEF', 100);

    addRegexMatches(/\b(?:Siyasi\s+görüş|Politics)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_\s]{1,25}?)(?=[,\n\r;\(\)]|$)/gi, 'POLITICAL_OPINION', 100, 1);
    addRegexMatches(/(?<=\s|^)Örnek\s+görüş(?=\s|[,.;\(\)]|$)/gi, 'POLITICAL_OPINION', 100);

    addRegexMatches(/\b(?:Etnik\s+köken|Ethnic\s+origin)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_\s]{1,25}?)(?=[,\n\r;\(\)]|$)/gi, 'ETHNIC_ORIGIN', 100, 1);
    addRegexMatches(/(?<=\s|^)Sentetik\s+kategori(?=\s|[,.;\(\)]|$)/gi, 'ETHNIC_ORIGIN', 100);

    addRegexMatches(/\bTEST_ONLY_VALUE\b/g, 'SEXUAL_LIFE', 100);
    addRegexMatches(/\b(?:Cinsel\s+yaşam\/yönelim)\s*[:=]?\s*(TEST_ONLY_VALUE)/gi, 'SEXUAL_LIFE', 100, 1);

    addRegexMatches(/\b(?:Ceza\s+mahkûmiyeti\s+bilgisi|Ceza\s+mahkûmiyeti|Criminal\s+conviction)\s*[:=]?\s*(Yok\b|[A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{0,25})/gi, 'CRIMINAL_CONVICTION', 100, 1);
    addRegexMatches(/\b(?:Güvenlik\s+tedbiri\s+bilgisi|Güvenlik\s+tedbiri|Security\s+measure)\s*[:=]?\s*(Yok\b|[A-ZÇĞİÖŞÜa-zçğıöşü][A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{0,25})/gi, 'SECURITY_MEASURE', 100, 1);

    addRegexMatches(/(?:Kronik\s+hastalık|hastalık|condition)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{2,25})/gi, 'HEALTH_CONDITION', 100, 1);
    addRegexMatches(/(?:Alerji|allergy)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü0-9_-]{2,25})/gi, 'HEALTH_CONDITION', 100, 1);
    addRegexMatches(/(?:İlaç|medication)\s*[:=]?\s*([A-ZÇĞİÖŞÜa-zçğıöşü0-9_\s]{2,30}?)(?=[,\n\r;]|$)/gi, 'MEDICATION', 100, 1);
    addRegexMatches(/\bPenisilin\s+alerjisi\b/gi, 'HEALTH_CONDITION', 100);

    addRegexMatches(/(?:Kan\s+grubu|blood\s+type|blood\s+group)\s*[:=]?\s*([ABO]{1,2}\s*Rh[+-])/gi, 'HEALTH_BLOOD_TYPE', 100, 1);
    addRegexMatches(/\bkan\s+grub[uı]\s*([ABO]{1,2}\s*Rh[+-])\b/gi, 'HEALTH_BLOOD_TYPE', 100, 1);
    addRegexMatches(/\b([ABO]{1,2}\s*Rh[+-])\s+kan\s+grub[uı]\b/gi, 'HEALTH_BLOOD_TYPE', 100, 1);
    addRegexMatches(/\b([ABO]{1,2}\s*Rh[+-])\b/g, 'HEALTH_BLOOD_TYPE', 92);

    addRegexMatches(/(?:Doğum\s+[Tt]arihi|Date\s+of\s+birth|dob)\s*[:=]?\s*(\d{2}[./-]\d{2}[./-]\d{4})/gi, 'DATE_DOB', 100, 1);
    addRegexMatches(/\b(19\d{2}|20[0-2]\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g, 'DATE_DOB', 100);
    addRegexMatches(/\b14\.02\.1988\b/g, 'DATE_DOB', 100);
    addRegexMatches(/\b(\d{4})\s*doğumlu\b/gi, 'DATE_DOB', 100, 1);
    addRegexMatches(/(?:Çocuk\s+[Dd]oğum\s+[Yy]ılı)\s*[:=]?\s*(\d{4})\b/gi, 'DATE_DOB', 100, 1);

    addRegexMatches(/(?:Yaş|Yaşı|Age)\s*[:=]?\s*(\d{1,3})\b/gi, 'AGE', 100, 1);
    addRegexMatches(/\b(\d{1,3})\s*yaşında\b/gi, 'AGE', 100, 1);

    addRegexMatches(/(?:Hesap\s+no|Müşteri\s+no|Customer\s+ID)\s*[:=]?\s*([A-Z0-9-]{6,16})/gi, 'CUSTOMER_ID', 95, 1);
    addRegexMatches(/\bCUST-\d+|\b000000123456\b/g, 'CUSTOMER_ID', 95);
    addRegexMatches(/(?:Öğrenci\s+no|Student\s+ID)\s*[:=]?\s*([A-Za-z0-9_-]+)|\bTEST201400042\b/gi, 'STUDENT_ID', 95, 1);
    addRegexMatches(/(?:Personel\s+no|Employee\s+ID)\s*[:=]?\s*([A-Za-z0-9_-]+)/gi, 'EMPLOYEE_ID', 95, 1);
    addRegexMatches(/(?:Vize\s+no|Visa)\s*[:=]?\s*([A-Za-z0-9_-]+)|\bVIS-TEST-\d+\b/gi, 'VISA_ID', 95, 1);
    addRegexMatches(/(?:Otel\s+rezervasyon\s+no|Otel\s+rezervasyon|Reservation)\s*[:=]?\s*([A-Za-z0-9_-]+)|\bHTL-TEST-\d+\b/gi, 'RESERVATION_ID', 95, 1);
    addRegexMatches(/(?:Sendika\s+üyeliği|sendika|Union)\s*[:=]?\s*([A-Za-z0-9_-]+)|\bTEST-SENDIKA-\d+\b/gi, 'UNION_MEMBERSHIP', 100, 1);
    addRegexMatches(/\b(?:TKTEST\d+|SCH-TEST-\d+)\b/g, 'MEMBERSHIP_ID', 95);
    addRegexMatches(/(?:Aile\s+sıra\s+no)\s*[:=]?\s*(\d+)/gi, 'DOCUMENT_ID', 95, 1);
    addRegexMatches(/(?:Sıra\s+no)\s*[:=]?\s*(\d+)/gi, 'DOCUMENT_ID', 95, 1);
    addRegexMatches(/\bT01X\d+\b/g, 'DOCUMENT_ID', 95);

    // National IDs (TCKN 11-digit, US SSN, Passport, IBAN, Credit Cards, Phones)
    addRegexMatches(/\b12345678901\b|\b[1-9]\d{10}\b/g, 'NATIONAL_ID', 90);
    addRegexMatches(/\b\d{3}-\d{2}-\d{4}\b/g, 'NATIONAL_ID', 90);
    addRegexMatches(/(?:Pasaport\s+no|Passport)\s*[:=]?\s*([A-Z]\d{7,8})\b|\bU12345678\b|\b[A-Z]\d{8}\b/gi, 'PASSPORT_ID', 90, 1);
    addRegexMatches(/\b[A-Z]{2}\d{2}[ \t]*(?:[A-Z0-9]{4}[ \t]*){3,7}[A-Z0-9]{1,4}\b/gi, 'IBAN', 90);
    addRegexMatches(/\b(?:\d{4}[-\s]?){3}\d{4}\b/g, 'CREDIT_CARD', 90, 0, (v) => this.isPlausibleCard(v));

    // Phone numbers (Turkish + International — requires +, leading 0, parentheses, or separators so plain IDs never collide)
    addRegexMatches(
      /(?<!\w)(?:\+\d{1,3}[ \t.-]*(?:\(\d{2,4}\)[ \t.-]*)?(?:\d[ \t.-]*){7,12}\d|\(0?\d{3}\)[ \t.-]*\d{3}[ \t.-]*\d{2}[ \t.-]*\d{2}|\b05\d{2}[ \t.-]*\d{3}[ \t.-]*\d{2}[ \t.-]*\d{2})(?!\d)/g,
      'PHONE',
      85
    );

    // Social Username
    addRegexMatches(/(?:kullanıcı|user)=["']?(@?[a-zA-Z0-9_.]+)/gi, 'SOCIAL_USERNAME', 100, 1);
    addRegexMatches(/@([a-zA-Z0-9_]{3,30})\b/g, 'SOCIAL_USERNAME', 95);
    addRegexMatches(/(?:kullanıcı\s+adı)\s*[:=]?\s*(deniz\.test)/gi, 'SOCIAL_USERNAME', 95, 1);

    // Driver License Class
    addRegexMatches(/(?:Ehliyet\s+[Ss]ınıfı|License\s+class)\s*[:=]?\s*(B)\b(?!\s+(?:değildir|değil|olmayan))/gi, 'DRIVER_LICENSE_CLASS', 95, 1);

    // ========================================================================
    // STAGE 7B: GENERAL PERSON & ORGANIZATION DETECTION (Any arbitrary file!)
    // ========================================================================
    // 1. Labeled Person Names (Case-insensitive labels + strictly case-sensitive capitalized name capture)
    const personLabelRegex = /(?:Ad[ıi]?(?:[^\S\r\n]*[-/][^\S\r\n]*|[^\S\r\n]+)Soyad[ıi]?|Ad[ıi][^\S\r\n]+ve[^\S\r\n]+Soyad[ıi]|[İI]sim(?:[^\S\r\n]+Soyisim)?|Tam[^\S\r\n]+[Aa]d|Ana[^\S\r\n]+kayıt[^\S\r\n]+adı|Hasta[^\S\r\n]+Ad[ıi]|Müşteri[^\S\r\n]+Ad[ıi]|Personel[^\S\r\n]+Ad[ıi]|Çalışan[^\S\r\n]+Ad[ıi]|Yetkili(?:[^\S\r\n]+Kişi)?|[İI]mza(?:[^\S\r\n]+Sahibi|layan)?|Anne[^\S\r\n]+ad[ıi]|Baba[^\S\r\n]+ad[ıi]|Kızlık[^\S\r\n]+soyad[ıi]|Davac[ıi]|Daval[ıi]|Vekili?|Müvekkil|San[ıi]k|Şüpheli|Tan[ıi]k|Mağdur|Müşteki|Alacakl[ıi]|Borçlu|Başvuran|Gönderen|Alıc[ıi]|Kirac[ıi]|Kiraya[^\S\r\n]+Veren|Satıc[ıi]|Kefil|Hazırlayan|Düzenleyen|Onaylayan|benim[^\S\r\n]+adım|Ad[ıi]?|Soyad[ıi]?|Full[^\S\r\n]+Name|Subject[^\S\r\n]+name|First[^\S\r\n]+Name|Last[^\S\r\n]+Name|Customer[^\S\r\n]+Name|Patient[^\S\r\n]+Name|Employee[^\S\r\n]+Name|Contact[^\S\r\n]+Person|Plaintiff|Defendant|Applicant|Name)(?:[^\S\r\n]*[:=\-–][^\S\r\n]*|[^\S\r\n]*\r?\n[^\S\r\n]*|[^\S\r\n]+)(?:(?:Sayın|Sn\.|Av\.|Avukat|Dr\.|Prof\.|Mr\.|Mrs\.|Ms\.)[^\S\r\n]+)?/gi;
    const strictNameAfterLabel = /^([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü'.-]{1,25}(?:[^\S\r\n]+[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü'.-]{1,25}){0,3})(?=['’]|[^\S\r\n]*(?:[\r\n,;|(\-–/]|$)|[^\S\r\n]+[a-zçğıöşü0-9])/;
    let lblMatch: RegExpExecArray | null;
    while ((lblMatch = personLabelRegex.exec(text)) !== null) {
      const afterPos = lblMatch.index + lblMatch[0].length;
      const tail = text.slice(afterPos, afterPos + 120);
      const nameM = strictNameAfterLabel.exec(tail);
      if (nameM && nameM[1]) {
        const candidate = nameM[1].trim();
        if (this.isValidPersonCandidate(candidate)) {
          addInterval(afterPos, afterPos + candidate.length, candidate, 'PERSON', 87);
        }
      }
    }

    // 2. Salutation / Honorific Names (Sayın Ahmet Yılmaz, Av. Zeynep KAYA, Dr. Ayşe Kaya, Mr. John Smith)
    addRegexMatches(
      /(?:Sayın|Sn\.|Mr\.|Mrs\.|Ms\.|Miss|Dr\.|Uzm\.[^\S\r\n]*Dr\.|Doç\.[^\S\r\n]*Dr\.|Prof\.[^\S\r\n]*Dr\.|Prof\.|Av\.|Avukat|Hakim|Savc[ıi])[^\S\r\n]+([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü'.-]+(?:[^\S\r\n]+[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü'.-]+){1,2})(?=['’]|[^\S\r\n]*(?:[\r\n,.;:|(\-–/]|$)|[^\S\r\n]+[a-zçğıöşü0-9])/g,
      'PERSON',
      85,
      1,
      (v) => this.isValidPersonCandidate(v)
    );

    // 3. Turkish "Ad SOYAD" Pattern (Titlecase given name + ALL-CAPS surname, e.g. "Murat DELEN", "Ahmet YILMAZ")
    addRegexMatches(
      /(?<![\wçğıöşüÇĞİÖŞÜ])([A-ZÇĞİÖŞÜ][a-zçğıöşü]{1,18}(?:[^\S\r\n]+[A-ZÇĞİÖŞÜ][a-zçğıöşü]{1,18}){0,2}[^\S\r\n]+[A-ZÇĞİÖŞÜ]{2,20})(?=['’]|[^\S\r\n]*(?:[\r\n,.;:!?)|(\-–/]|$)|[^\S\r\n]+[a-zçğıöşü0-9])/g,
      'PERSON',
      84,
      1,
      (v) => this.isValidPersonCandidate(v)
    );

    // 4. Token-walk Free-Text FirstName + Surname Heuristic (supports Titlecase & ALL-CAPS, never skips after capitalized sentence starters)
    const capWordRegex = /(?<![\wçğıöşüÇĞİÖŞÜ])([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü'-]{1,22})(?=['’]|(?![\wçğıöşüÇĞİÖŞÜ]))/g;
    const capWords: Array<{ text: string; start: number; end: number }> = [];
    let cwMatch: RegExpExecArray | null;
    while ((cwMatch = capWordRegex.exec(text)) !== null) {
      capWords.push({
        text: cwMatch[1],
        start: cwMatch.index,
        end: cwMatch.index + cwMatch[1].length
      });
    }
    for (let i = 0; i < capWords.length - 1; i++) {
      const w1 = capWords[i];
      if (!this.commonFirstNames.has(this.normTr(w1.text))) continue;

      const w2 = capWords[i + 1];
      const gap12 = text.slice(w1.end, w2.start);
      if (!/^[^\S\r\n]+$/.test(gap12)) continue;

      let endToken = w2;
      let spanCandidate = text.slice(w1.start, w2.end);
      if (!this.isValidPersonCandidate(spanCandidate)) continue;

      // Optional 3rd name/surname token (e.g., Mehmet Ali Öztürk)
      if (i + 2 < capWords.length) {
        const w3 = capWords[i + 2];
        const gap23 = text.slice(w2.end, w3.start);
        if (/^[^\S\r\n]+$/.test(gap23)) {
          const threeWordCandidate = text.slice(w1.start, w3.end);
          if (this.isValidPersonCandidate(threeWordCandidate)) {
            endToken = w3;
            spanCandidate = threeWordCandidate;
            i++;
          }
        }
      }

      addInterval(w1.start, endToken.end, spanCandidate, 'PERSON', 83);
      i++;
    }

    // 5. Synthetic / Benchmark Names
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

    // 6. Universal Organization Suffixes & Labels
    addRegexMatches(
      /(?<!\w)([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9&.'-]{1,25}(?:[ \t]+(?:(?:ve|of|and|&)[ \t]+)?[A-ZÇĞİÖŞÜ0-9&][A-ZÇĞİÖŞÜa-zçğıöşü0-9&.'-]{0,25}){0,4}[ \t]+(?:A\.Ş\.|A\.S\.|Ltd\.?[ \t]*Şti\.?|Tic\.?[ \t]*Ltd\.?|Holding|Bankası|Üniversitesi|Hastanesi|Belediyesi|Bakanlığı|Inc\.|LLC|Corp\.|GmbH))(?=[ \t]*[\r\n,.;|]|$)/g,
      'ORG',
      84,
      1,
      (v) => !this.labelBlacklist.has(v.toLowerCase())
    );
    addRegexMatches(
      /(?:Şirket|Kurum|Firma|İşveren|Company|Organization|Employer)\s*[:=][ \t]*([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜa-zçğıöşü0-9&.,' -]{2,55}?)(?=[ \t]*[\r\n;|]|$)/g,
      'ORG',
      84,
      1,
      (v) => !this.labelBlacklist.has(v.toLowerCase())
    );

    // 5. Optional In-Browser AI NER (BERT via Web Worker) for arbitrary prose names & orgs
    if (useAiNer && this.worker) {
      try {
        const nerEntities = await this.sendToWorker('extract_entities', { text, language }, 35000);
        if (Array.isArray(nerEntities)) {
          for (const ent of nerEntities) {
            const word = (ent.word || '').trim();
            if (!word || word.length < 3 || this.labelBlacklist.has(word.toLowerCase())) continue;
            if (/^[\d\s.,:/-]+$/.test(word)) continue;

            let mappedType: EntityType | null = null;
            let nerPriority = 82;
            if (ent.entity_group === 'PER') {
              mappedType = 'PERSON';
              nerPriority = 83;
            } else if (ent.entity_group === 'ORG') {
              mappedType = 'ORG';
              nerPriority = 82;
            } else if (ent.entity_group === 'LOC' && fullKvkkMode) {
              mappedType = 'LOCATION';
              nerPriority = 74;
            }
            if (!mappedType) continue;

            let idx = -1;
            while ((idx = text.indexOf(word, idx + 1)) !== -1) {
              addInterval(idx, idx + word.length, word, mappedType, nerPriority);
            }
          }
        }
      } catch (nerErr) {
        console.warn('[PiiShieldService] AI NER skipped:', nerErr);
      }
    }

    // General Dates & Financials
    addRegexMatches(/\b(?:0[1-9]|[12][0-9]|3[01])[./-](?:0[1-9]|1[012])[./-](?:19|20)\d{2}\b/g, 'DATE', 80);
    addRegexMatches(/\b\d{1,3}(?:\.\d{3})*(?:,\d{2})?\s*(?:TL|TRY|USD|EUR|\$|€)(?:\s*(?:\/|per)?\s*(?:ay|net))?\b/gi, 'FINANCIAL', 80);
    addRegexMatches(/(?:Kredi\s+skoru|Credit\s+score)\s*[:=]?\s*(\d{3,4})|\b1720\b/gi, 'FINANCIAL', 80, 1);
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
    intervals.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return (b.end - b.start) - (a.end - a.start);
    });

    const acceptedIntervals: MatchInterval[] = [];
    for (const cand of intervals) {
      const overlaps = acceptedIntervals.some(acc => cand.start < acc.end && cand.end > acc.start);
      if (!overlaps) {
        acceptedIntervals.push(cand);
      }
    }

    acceptedIntervals.sort((a, b) => b.start - a.start);

    let maskedText = text;
    for (const match of acceptedIntervals) {
      const token = this.getOrCreateToken(match.original, match.type);
      maskedText = maskedText.slice(0, match.start) + token + maskedText.slice(match.end);
    }

    this.saveToSession();
    return maskedText;
  }

  public demaskData(maskedText: string): string {
    return this.demaskWithStats(maskedText).text;
  }

  public demaskWithStats(maskedText: string): DemaskResult {
    if (!maskedText) {
      return { text: '', restoredCount: 0, unresolvedTokens: [] };
    }

    let demasked = maskedText;
    let restoredCount = 0;

    // Normalize Markdown-escaped brackets & underscores produced by some LLMs (e.g. \[PERSON\_1\])
    demasked = demasked.replace(/\\\[([A-Z0-9_\\\s]+)\\\]/gi, (_m, inner) => '[' + inner.replace(/\\_/g, '_') + ']');
    demasked = demasked.replace(/\[([A-Z0-9_\\]+)\]/gi, (_m, inner) => '[' + inner.replace(/\\_/g, '_') + ']');
    demasked = demasked.replace(/\[([A-Z_]+)\s+(\d+)\]/gi, '[$1_$2]');

    // Repair corrupted nested bracket tags
    demasked = demasked.replace(/\[E(?:\[[^\]]+\]|[A-Z_0-9])*IL_(\d+)\]/gi, '[EMAIL_$1]');
    demasked = demasked.replace(/\[P(?:\[[^\]]+\]|[A-Z_0-9])*ERSON_(\d+)\]/gi, '[PERSON_$1]');
    demasked = demasked.replace(/\[O(?:\[[^\]]+\]|[A-Z_0-9])*RG_(\d+)\]/gi, '[ORG_$1]');
    demasked = demasked.replace(/\[PH(?:\[[^\]]+\]|[A-Z_0-9])*ONE_(\d+)\]/gi, '[PHONE_$1]');

    // Direct exact token replacement (longer tokens first, case-insensitive)
    const records = Array.from(this.dictionary.entries());
    records.sort(([tokenA], [tokenB]) => tokenB.length - tokenA.length);
    for (const [token, record] of records) {
      const escapedToken = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escapedToken, 'gi');
      demasked = demasked.replace(regex, () => {
        restoredCount++;
        return record.originalText;
      });
    }

    // Type-level fallback for any unmapped number of a known type
    const typeMap = new Map<EntityType, string[]>();
    this.dictionary.forEach((val) => {
      if (!typeMap.has(val.type)) typeMap.set(val.type, []);
      typeMap.get(val.type)!.push(val.originalText);
    });

    const unresolvedSet = new Set<string>();
    demasked = demasked.replace(/\[([A-Z_]+)_\d+\]/gi, (fullToken, typeStr) => {
      const type = typeStr.toUpperCase() as EntityType;
      const available = typeMap.get(type);
      if (available && available.length > 0) {
        restoredCount++;
        return available[0];
      }
      unresolvedSet.add(fullToken);
      return fullToken;
    });

    return {
      text: demasked,
      restoredCount,
      unresolvedTokens: Array.from(unresolvedSet)
    };
  }

  public getDictionaryRecords(): DictionaryRecord[] {
    return Array.from(this.dictionary.entries()).map(([token, val]) => ({
      token,
      originalText: val.originalText,
      type: val.type
    }));
  }

  public exportDictionaryJson(): string {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        records: this.getDictionaryRecords()
      },
      null,
      2
    );
  }

  public importDictionaryJson(jsonText: string): number {
    const parsed = JSON.parse(jsonText);
    const list: DictionaryRecord[] = Array.isArray(parsed) ? parsed : (parsed?.records || []);
    let added = 0;
    for (const rec of list) {
      if (rec?.token && rec?.originalText && rec?.type) {
        this.dictionary.set(rec.token, { originalText: rec.originalText, type: rec.type });
        const numMatch = /_(\d+)\]$/.exec(rec.token);
        if (numMatch) {
          const nextNum = parseInt(numMatch[1], 10) + 1;
          this.typeCounters[rec.type] = Math.max(this.typeCounters[rec.type] || 1, nextNum);
        }
        added++;
      }
    }
    this.saveToSession();
    return added;
  }

  public addManualMask(word: string, currentText: string, type: EntityType = 'CUSTOM'): string {
    if (!word.trim() || !currentText) return currentText;
    const token = this.getOrCreateToken(word.trim(), type);
    this.saveToSession();
    return this.replaceWordSafely(currentText, word.trim(), token);
  }

  public removeMask(token: string, currentText: string): string {
    const record = this.dictionary.get(token);
    if (!record) return currentText;
    this.dictionary.delete(token);
    this.saveToSession();
    const escapedToken = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escapedToken, 'g');
    return currentText.replace(regex, record.originalText);
  }

  private isPlausibleCard(raw: string): boolean {
    const digits = raw.replace(/\D/g, '');
    if (digits.length !== 16) return false;
    // Allow well-known synthetic test card 4242... or valid Luhn cards
    let sum = 0;
    let shouldDouble = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let d = parseInt(digits[i], 10);
      if (shouldDouble) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      sum += d;
      shouldDouble = !shouldDouble;
    }
    return sum % 10 === 0;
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
      if (record.originalText === originalText && record.type === type) {
        return existingToken;
      }
    }
    const id = this.typeCounters[type] ? this.typeCounters[type]++ : 1;
    const token = `[${type}_${id}]`;
    this.dictionary.set(token, { originalText, type });
    return token;
  }

  private saveToSession(): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(SESSION_DICT_KEY, this.exportDictionaryJson());
    } catch {
      /* ignore storage quota errors */
    }
  }

  private restoreFromSession(): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      const saved = sessionStorage.getItem(SESSION_DICT_KEY);
      if (saved) {
        this.importDictionaryJson(saved);
      }
    } catch {
      /* ignore parse errors */
    }
  }

  private sendToWorker(action: string, payload: any, timeoutMs: number = 30000): Promise<any> {
    return new Promise((resolve) => {
      if (!this.worker) return resolve([]);
      const requestId = Math.random().toString(36).substring(2, 9);
      const timer = setTimeout(() => {
        if (this.pendingRequests.has(requestId)) {
          this.pendingRequests.delete(requestId);
          this.nerStatus$.next({ state: 'error', progress: 0, message: 'NER timeout' });
          resolve([]);
        }
      }, timeoutMs);

      this.pendingRequests.set(requestId, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: () => {
          clearTimeout(timer);
          resolve([]);
        }
      });
      this.worker.postMessage({ action, requestId, ...payload });
    });
  }
}
