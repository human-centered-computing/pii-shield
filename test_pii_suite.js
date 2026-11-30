const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require('typescript');

// Compile real Angular PiiShieldService (stripping Angular/RxJS runtime decorator dependencies for Node test)
const servicePath = path.join(__dirname, 'src/app/services/pii-shield.service.ts');
let tsSource = fs.readFileSync(servicePath, 'utf8');
tsSource = tsSource
  .replace(/import\s+\{\s*Injectable\s*\}\s+from\s+'@angular\/core';/, 'const Injectable = () => (cls) => cls;')
  .replace(/import\s+\{\s*BehaviorSubject\s*\}\s+from\s+'rxjs';/, 'class BehaviorSubject { constructor(v){this.v=v;} next(v){this.v=v;} }')
  .replace(/new URL\([^)]+\)/g, "''");

const jsOutput = ts.transpileModule(tsSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
    experimentalDecorators: true
  }
}).outputText;

const mod = { exports: {} };
const sandbox = {
  module: mod,
  exports: mod.exports,
  require,
  console,
  process,
  setTimeout,
  clearTimeout
};
vm.runInNewContext(jsOutput, sandbox, { filename: 'pii-shield.service.js' });

const { PiiShieldService } = mod.exports;

// Compile udf-parser.ts as well
const udfParserPath = path.join(__dirname, 'src/app/services/udf-parser.ts');
const udfSource = fs.readFileSync(udfParserPath, 'utf8');
const udfJs = ts.transpileModule(udfSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
    esModuleInterop: true
  }
}).outputText;
const udfMod = { exports: {} };
vm.runInNewContext(udfJs, {
  module: udfMod,
  exports: udfMod.exports,
  require,
  console,
  process,
  TextDecoder,
  Uint8Array
}, { filename: 'udf-parser.js' });
const { parseUdfBuffer } = udfMod.exports;
const JSZip = require('jszip');

async function runTests() {
  let failures = 0;
  const assert = (cond, msg) => {
    if (!cond) {
      console.error(`❌ FAIL: ${msg}`);
      failures++;
    } else {
      console.log(`✅ PASS: ${msg}`);
    }
  };

  const svc = new PiiShieldService();

  // 1. Official 12-page Benchmark Audit (via TranslationService Turkish sampleText)
  const transPath = path.join(__dirname, 'src/app/services/translation.service.ts');
  const transSource = fs.readFileSync(transPath, 'utf8');
  const trSampleMatch = transSource.match(/sampleText:\s*`([\s\S]*?)`,\s*\n\s*samplePrompt:/);
  const sampleText = trSampleMatch ? trSampleMatch[1] : '';
  assert(sampleText.length > 2000, 'Loaded full TR stress test sampleText');

  svc.resetDictionary();
  const maskedSample = await svc.maskData(sampleText, 'multi', true, false);
  const dictRecords = svc.getDictionaryRecords();

  const benchmark = JSON.parse(fs.readFileSync(path.join(__dirname, 'benchmark.json'), 'utf8'));
  let benchmarkDetected = 0;
  const missedBenchmark = [];
  for (const item of benchmark.entities) {
    const found = dictRecords.find(r => r.originalText.toLowerCase() === item.value.toLowerCase());
    if (found) {
      benchmarkDetected++;
    } else if (maskedSample.includes(item.value)) {
      missedBenchmark.push(`${item.label}: "${item.value}"`);
    } else {
      // Masked inside a larger span (acceptable)
      benchmarkDetected++;
    }
  }
  console.log(`\n[BENCHMARK] Detected/Covered: ${benchmarkDetected}/${benchmark.entities.length}`);
  if (missedBenchmark.length > 0) {
    console.log('Missed benchmark items:', missedBenchmark);
  }
  assert(benchmarkDetected >= 88, `Benchmark recall >= 88/89 (got ${benchmarkDetected}/89)`);

  // Check İkamet adresi label is preserved (not swallowed into ADDRESS token)
  assert(maskedSample.includes('İkamet adresi: [ADDRESS_'), 'İkamet adresi label preserved outside [ADDRESS_*] token');

  // Check negative controls remain unmasked
  const negativeChecks = [
    'Model B',
    'Section 3',
    '6 × 7 = 42',
    'Stok durumu: Yok',
    '123, 45, 67',
    '2018',
    'Banka kelimesi başlıkta tek başına'
  ];
  for (const phrase of negativeChecks) {
    assert(maskedSample.includes(phrase), `Negative control preserved: "${phrase}"`);
  }

  // Roundtrip exact restore on full sample
  const restoredSample = svc.demaskData(maskedSample);
  assert(restoredSample === sampleText, 'Exact lossless roundtrip demasking on full stress test');

  // 2. Real-World Arbitrary Turkish & English Document Test
  console.log('\n[REAL-WORLD GENERAL DOCUMENTS]');
  svc.resetDictionary();
  const realDoc = [
    'Ad Soyad: Ahmet Yılmaz',
    'Yetkili: Dr. Ayşe Kaya',
    'Şirket: Anadolu Teknoloji A.Ş.',
    'T.C. Kimlik No: 28491029384',
    'IBAN: TR33 0006 1005 1978 6457 8413 26',
    'Telefon: +90 532 456 78 90',
    'E-posta: ahmet.yilmaz@anadolutek.com.tr',
    'Adres: Atatürk Bulvarı, Çankaya Mahallesi No: 45 D: 3, 06680 Çankaya / Ankara',
    'API Key: sk-proj-TestRealLookingSecretKey9876543210abcdef',
    'Contact: Mr. John Smith at Acme Innovation LLC, 742 Evergreen Terrace Street, Suite 4B, Springfield, IL 62704'
  ].join('\n');

  const maskedReal = await svc.maskData(realDoc, 'multi', false, false);
  assert(!maskedReal.includes('Ahmet Yılmaz'), 'Arbitrary Turkish name masked');
  assert(!maskedReal.includes('Ayşe Kaya'), 'Honorific name masked');
  assert(!maskedReal.includes('Anadolu Teknoloji A.Ş.'), 'Turkish company A.Ş. masked');
  assert(!maskedReal.includes('28491029384'), 'Arbitrary TCKN masked');
  assert(!maskedReal.includes('TR33 0006'), 'Arbitrary IBAN masked');
  assert(!maskedReal.includes('+90 532 456 78 90'), 'Arbitrary phone masked');
  assert(!maskedReal.includes('ahmet.yilmaz@anadolutek.com.tr'), 'Arbitrary email masked');
  assert(!maskedReal.includes('Çankaya Mahallesi'), 'Arbitrary Turkish address masked');
  assert(!maskedReal.includes('sk-proj-TestRealLookingSecretKey'), 'OpenAI-style sk-proj key masked');
  assert(!maskedReal.includes('John Smith'), 'English honorific name masked');
  assert(!maskedReal.includes('Acme Innovation LLC'), 'English LLC org masked');
  assert(!maskedReal.includes('742 Evergreen Terrace Street'), 'English street address masked');

  // 3. Simulated AI Response (with Markdown escapes & spacing variations) + Export/Import Dictionary Roundtrip
  const exportedJson = svc.exportDictionaryJson();
  const svc2 = new PiiShieldService();
  svc2.resetDictionary();
  const importedCount = svc2.importDictionaryJson(exportedJson);
  assert(importedCount >= 10, `Dictionary JSON export/import restored ${importedCount} tokens`);

  const personToken = svc2.getDictionaryRecords().find(r => r.originalText === 'Ahmet Yılmaz')?.token;
  const orgToken = svc2.getDictionaryRecords().find(r => r.originalText.includes('Anadolu Teknoloji'))?.token;
  const escapedPersonToken = personToken.replace('[', '\\[').replace('_', '\\_').replace(']', '\\]');
  const fakeAiOutput = `Özet: ${escapedPersonToken} adlı kişi ${orgToken.replace('_', ' ')} şirketinde çalışmaktadır.`;
  const demaskResult = svc2.demaskWithStats(fakeAiOutput);
  assert(
    demaskResult.text.includes('Ahmet Yılmaz') && demaskResult.text.includes('Anadolu Teknoloji A.Ş.'),
    'Demasker handles Markdown-escaped and space-separated tokens from AI outputs'
  );
  assert(demaskResult.restoredCount >= 2, `Restored token counter accurate (${demaskResult.restoredCount})`);

  // 4. UYAP .udf Format Test (ZIP archive with content.xml + Raw XML fallback)
  console.log('\n[UYAP .UDF FORMAT]');
  const uyapPlainText = 'DAVACI: Mehmet Demir\nT.C. Kimlik No: 28491029384\nAdres: Atatürk Bulvarı, Çankaya Mahallesi No: 45, 06680 Çankaya / Ankara\nE-posta: mehmet.demir@hukuk.org.tr';
  const uyapXml = `<?xml version="1.0" encoding="UTF-8"?>
<template format_id="1.8">
  <content><![CDATA[${uyapPlainText}]]></content>
  <elements resolver="hvl-default">
    <paragraph Alignment="0"><content startOffset="0" length="21" /></paragraph>
    <paragraph Alignment="0"><content startOffset="21" length="27" /></paragraph>
  </elements>
</template>`;

  const zip = new JSZip();
  zip.file('content.xml', uyapXml);
  zip.file('sign.sgn', 'synthetic-signature-bytes');
  const udfZipBytes = await zip.generateAsync({ type: 'uint8array' });

  const extractedFromZip = await parseUdfBuffer(udfZipBytes);
  assert(extractedFromZip === uyapPlainText, 'Extracted exact UYAP text from zipped .udf (content.xml CDATA)');

  const rawXmlBytes = new TextEncoder().encode(uyapXml);
  const extractedFromRaw = await parseUdfBuffer(rawXmlBytes);
  assert(extractedFromRaw === uyapPlainText, 'Extracted exact UYAP text from raw XML .udf fallback');

  const svcUdf = new PiiShieldService();
  svcUdf.resetDictionary();
  const maskedUdf = await svcUdf.maskData(extractedFromZip, 'multi', false, false);
  assert(!maskedUdf.includes('Mehmet Demir') && !maskedUdf.includes('28491029384') && !maskedUdf.includes('mehmet.demir@hukuk.org.tr'), 'PII inside .udf document masked cleanly');
  const restoredUdf = svcUdf.demaskData(maskedUdf);
  assert(restoredUdf === uyapPlainText, 'Lossless demasking on .udf extracted content');

  // 5. Real-World Uploaded File Name Formats (Free-text, Table/Newline, ALL-CAPS surname, Apostrophe suffixes)
  console.log('\n[FREE-TEXT & REAL-WORLD NAME FORMATS]');
  const svcNames = new PiiShieldService();
  svcNames.resetDictionary();
  const realNamesDoc = [
    'Adı Soyadı\nMurat Delen',
    'Ad\tZeynep',
    'Soyad\tAydın',
    'DAVACI : Ahmet YILMAZ (TC: 28491029384)',
    'VEKİLİ : Av. Fatma KAYA',
    "Davacı Ahmet Yılmaz tarafından davalı Mehmet Demir'e ihtarname gönderildi.",
    'Toplantıya Ayşe Şahin ve İbrahim Çelik katıldı. Merhaba, benim adım Caner Öztürk.',
    'İmza: MURAT DELEN'
  ].join('\n');

  const maskedNames = await svcNames.maskData(realNamesDoc, 'multi', false, false);
  assert(!maskedNames.includes('Murat Delen'), 'Table/newline Adı Soyadı masked');
  assert(!maskedNames.includes('Zeynep'), 'Tab-separated Ad masked');
  assert(!maskedNames.includes('Aydın'), 'Tab-separated Soyad masked');
  assert(!maskedNames.includes('Ahmet YILMAZ'), 'UYAP DAVACI + ALL-CAPS surname before (TC:) masked');
  assert(!maskedNames.includes('Fatma KAYA'), 'Honorific Av. + ALL-CAPS surname masked');
  assert(!maskedNames.includes('Ahmet Yılmaz'), 'Unlabeled free-text name before lowercase word masked');
  assert(!maskedNames.includes('Mehmet Demir'), 'Unlabeled free-text name with Turkish apostrophe suffix masked');
  assert(!maskedNames.includes('Ayşe Şahin') && !maskedNames.includes('İbrahim Çelik'), 'Free-text Turkish names without labels masked');
  assert(!maskedNames.includes('Caner Öztürk'), 'benim adım + name masked');
  assert(!maskedNames.includes('MURAT DELEN'), 'ALL-CAPS labeled İmza name masked');
  assert(svcNames.demaskData(maskedNames) === realNamesDoc, 'Lossless demask on all real-world name formats');

  console.log(`\n========================================`);
  console.log(failures === 0 ? 'ALL TESTS PASSED!' : `${failures} TEST(S) FAILED!`);
  console.log(`========================================`);
  process.exit(failures === 0 ? 0 : 1);
}

runTests();
