import * as JSZip from 'jszip';

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Extracts readable text from a UYAP (.udf) content.xml string.
 */
export function extractTextFromUdfXml(xmlText: string): string {
  if (!xmlText || !xmlText.trim()) return '';

  // 1. Primary path: Browser DOMParser (handles CDATA, nested nodes, entities cleanly)
  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlText, 'application/xml');
      const parseErr = doc.querySelector('parsererror');
      if (!parseErr) {
        // UYAP stores the full plain-text document inside a <content> element without startOffset
        const contentNodes = Array.from(doc.getElementsByTagName('content'));
        for (const node of contentNodes) {
          if (!node.hasAttribute('startOffset') && node.textContent && node.textContent.trim().length > 0) {
            return node.textContent.replace(/\r\n/g, '\n').trim();
          }
        }
        // Fallback: extract textContent of root document
        const rootText = doc.documentElement?.textContent || '';
        if (rootText.trim()) {
          return rootText.replace(/\r\n/g, '\n').trim();
        }
      }
    } catch {
      /* fall through to regex XML parser */
    }
  }

  // 2. Fallback / Node-compatible XML extraction: <content><![CDATA[...]]></content> or <content>...</content>
  const cdataMatch = xmlText.match(/<content(?:\s+[^>]*)?>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/content>/i);
  if (cdataMatch && cdataMatch[1]) {
    return cdataMatch[1].replace(/\r\n/g, '\n').trim();
  }

  const plainContentMatch = xmlText.match(/<content(?![^>]*startOffset)(?:\s+[^>]*)?>([\s\S]*?)<\/content>/i);
  if (plainContentMatch && plainContentMatch[1]) {
    const stripped = plainContentMatch[1].replace(/<[^>]+>/g, '');
    return decodeXmlEntities(stripped).replace(/\r\n/g, '\n').trim();
  }

  // 3. Generic XML tag strip fallback
  const strippedAll = xmlText
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]{2,}/g, ' ');
  return decodeXmlEntities(strippedAll).replace(/\r\n/g, '\n').trim();
}

/**
 * Parses a UYAP Document Format (.udf) file (ZIP containing content.xml, or raw XML).
 */
export async function parseUdfBuffer(data: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.length === 0) return '';

  const isZip = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b; // 'PK'

  let xmlText = '';
  if (isZip) {
    const zipLoader: any = (JSZip as any).default || JSZip;
    const zip = await zipLoader.loadAsync(bytes);
    const entries = Object.keys(zip.files).filter(name => !zip.files[name].dir);

    const contentXmlName =
      entries.find(name => name.toLowerCase() === 'content.xml') ||
      entries.find(name => name.toLowerCase().endsWith('/content.xml')) ||
      entries.find(name => name.toLowerCase().endsWith('.xml'));

    if (!contentXmlName) {
      throw new Error('UDF archive does not contain content.xml.');
    }

    xmlText = await zip.files[contentXmlName].async('string');
  } else {
    xmlText = new TextDecoder('utf-8').decode(bytes);
  }

  return extractTextFromUdfXml(xmlText);
}
