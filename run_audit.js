
const fs = require('fs');

// Load benchmark
const benchmark = JSON.parse(fs.readFileSync('/Users/muratdelen/Documents/pii-shield/benchmark.json', 'utf8'));

// Load PiiShieldEngine from test_eval.js
const testEvalCode = fs.readFileSync('/Users/muratdelen/Documents/pii-shield/test_eval.js', 'utf8');

// Extract the PiiShieldEngine class and pages definition
eval(testEvalCode.slice(testEvalCode.indexOf('class PiiShieldEngine'), testEvalCode.indexOf('console.log(')));

const engine = new PiiShieldEngine();

// Combine all pages text
const fullDocText = pages.map(p => p.text).join('\n\n');

engine.resetDictionary();
const { maskedText, intervals } = engine.maskData(fullDocText, true);

console.log('==================================================');
console.log('           STRESS TEST BENCHMARK AUDIT            ');
console.log('==================================================\n');

let detectedCount = 0;
let missedEntities = [];
let mismatchedEntities = [];

for (const item of benchmark.entities) {
  // Check if original value was found in dictionary
  const inDict = Array.from(engine.dictionary.entries()).find(([tok, rec]) => {
    return rec.originalText.toLowerCase() === item.value.toLowerCase();
  });

  if (inDict) {
    detectedCount++;
    const [token, rec] = inDict;
    if (rec.type !== item.expected_type) {
      mismatchedEntities.push({
        label: item.label,
        value: item.value,
        expected: item.expected_type,
        actual: rec.type,
        token: token
      });
    }
  } else {
    // Check if the value is still present in masked text
    const stillPresent = maskedText.includes(item.value);
    missedEntities.push({
      label: item.label,
      value: item.value,
      expected: item.expected_type,
      stillPresentInMasked: stillPresent
    });
  }
}

console.log(`[RECALL] Total Entities: ${benchmark.entities.length} | Detected: ${detectedCount} | Missed: ${missedEntities.length}`);

if (mismatchedEntities.length > 0) {
  console.log('\n[TYPE MISMATCHES]:');
  mismatchedEntities.forEach(m => {
    console.log(`  - ${m.label} ('${m.value}'): Expected [${m.expected}] -> Got [${m.actual}] (Token: ${m.token})`);
  });
}

if (missedEntities.length > 0) {
  console.log('\n[MISSED ENTITIES]:');
  missedEntities.forEach(m => {
    console.log(`  - ${m.label} ('${m.value}'): Expected [${m.expected}] (Still in text: ${m.stillPresentInMasked})`);
  });
}

// Negative Controls Audit
console.log('\n--- NEGATIVE CONTROLS AUDIT ---');
const negativeChecks = [
  'Model B',
  'Section 3',
  '6 × 7 = 42',
  'Stok durumu: Yok',
  'RGB sample: (123, 45, 67)',
  'ISO standard edition reference 2018',
  'Banka kelimesi başlıkta tek başına'
];

for (const phrase of negativeChecks) {
  const isIntact = maskedText.includes(phrase);
  console.log(`  ${isIntact ? '✅ PASS' : '❌ FAIL'}: "${phrase}" ${isIntact ? 'preserved unmasked' : 'WRONGLY MASKED'}`);
}

console.log('\n==================================================');
