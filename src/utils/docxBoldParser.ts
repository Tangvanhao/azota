import JSZip from 'jszip';
import mammoth from 'mammoth';
import type { Difficulty, Question } from '../types/azota';
import { generateId } from './examParser';

export interface StyledLine {
  text: string;
  boldMask: boolean[];
  accentMask: boolean[]; // underline, highlight, or colored text
}

export type AnswerDetectionSource = 'bold' | 'accent' | 'asterisk' | 'answer_key' | 'fallback';

export interface BoldParsedQuestion extends Question {
  detectionSource?: AnswerDetectionSource;
}

export interface BoldParseResult {
  questions: BoldParsedQuestion[];
  warnings: string[];
  normalizedMarkdown: string;
  stats: {
    total: number;
    detectedByBold: number;
    detectedByAccent: number;
    detectedBySyntax: number;
    fallbackCount: number;
  };
}

export interface BoldParseOptions {
  subject?: string;
  detectBold?: boolean;
  detectUnderlineAndColor?: boolean;
}

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function parseBoolAttr(el: Element | null): boolean | null {
  if (!el) return null;
  const val = el.getAttributeNS(W_NS, 'val') ?? el.getAttribute('w:val') ?? el.getAttribute('val');
  if (val === null || val === '') return true;
  const lower = val.toLowerCase();
  if (lower === '0' || lower === 'false' || lower === 'none' || lower === 'off') return false;
  return true;
}

function getDirectChild(parent: Element | null, localName: string): Element | null {
  if (!parent) return null;
  for (let i = 0; i < parent.childNodes.length; i++) {
    const node = parent.childNodes[i];
    if (node.nodeType === 1 && (node as Element).localName === localName) {
      return node as Element;
    }
  }
  return null;
}

function isRunAccent(rPr: Element | null): boolean {
  if (!rPr) return false;
  const uEl = getDirectChild(rPr, 'u');
  if (uEl) {
    const val = (uEl.getAttributeNS(W_NS, 'val') ?? uEl.getAttribute('w:val') ?? '').toLowerCase();
    if (val !== 'none') return true;
  }
  const hlEl = getDirectChild(rPr, 'highlight');
  if (hlEl) {
    const val = (hlEl.getAttributeNS(W_NS, 'val') ?? hlEl.getAttribute('w:val') ?? '').toLowerCase();
    if (val && val !== 'none') return true;
  }
  const colorEl = getDirectChild(rPr, 'color');
  if (colorEl) {
    const val = (colorEl.getAttributeNS(W_NS, 'val') ?? colorEl.getAttribute('w:val') ?? '').toLowerCase();
    if (val && val !== 'auto' && val !== '000000' && val !== '111111' && val !== '222222' && val !== '333333') {
      return true;
    }
  }
  return false;
}

function isRunBold(rPr: Element | null, inheritedBold: boolean): boolean {
  if (!rPr) return inheritedBold;
  const bEl = getDirectChild(rPr, 'b');
  const bVal = parseBoolAttr(bEl);
  if (bVal !== null) return bVal;
  const bCsEl = getDirectChild(rPr, 'bCs');
  const bCsVal = parseBoolAttr(bCsEl);
  if (bCsVal !== null) return bCsVal;
  return inheritedBold;
}

/**
 * Extracts StyledLines directly from a Word .docx ArrayBuffer by inspecting
 * word/document.xml & word/styles.xml so bold (<w:b/>), underline (<w:u/>),
 * highlight (<w:highlight/>), and text color (<w:color/>) are preserved per character.
 */
export async function extractStyledLinesFromDocx(arrayBuffer: ArrayBuffer): Promise<StyledLine[]> {
  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const docFile = zip.file('word/document.xml');
    if (!docFile) {
      return extractStyledLinesViaMammoth(arrayBuffer);
    }

    const docXmlStr = await docFile.async('string');
    const parser = new DOMParser();
    const docXml = parser.parseFromString(docXmlStr, 'application/xml');

    // Read bold styles from word/styles.xml if present
    const boldStyleIds = new Set<string>();
    const stylesFile = zip.file('word/styles.xml');
    if (stylesFile) {
      const stylesStr = await stylesFile.async('string');
      const stylesXml = parser.parseFromString(stylesStr, 'application/xml');
      const styleEls = stylesXml.getElementsByTagNameNS(W_NS, 'style');
      for (let i = 0; i < styleEls.length; i++) {
        const st = styleEls[i];
        const styleId = st.getAttributeNS(W_NS, 'styleId') ?? st.getAttribute('w:styleId');
        const rPr = getDirectChild(st, 'rPr');
        if (styleId && isRunBold(rPr, false)) {
          boldStyleIds.add(styleId);
        }
      }
    }

    const lines: StyledLine[] = [];
    const paragraphs = docXml.getElementsByTagNameNS(W_NS, 'p');

    for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
      const p = paragraphs[pIdx];
      const pPr = getDirectChild(p, 'pPr');
      const pStyleEl = getDirectChild(pPr, 'pStyle');
      const pStyleId = pStyleEl?.getAttributeNS(W_NS, 'val') ?? pStyleEl?.getAttribute('w:val') ?? '';
      const pRPr = getDirectChild(pPr, 'rPr');
      const paraBold = isRunBold(pRPr, boldStyleIds.has(pStyleId));

      let curText = '';
      let curBold: boolean[] = [];
      let curAccent: boolean[] = [];

      const flushLine = () => {
        if (curText.trim().length > 0) {
          lines.push(trimStyledLine({ text: curText, boldMask: curBold, accentMask: curAccent }));
        }
        curText = '';
        curBold = [];
        curAccent = [];
      };

      const walkParagraphChildren = (parent: Element) => {
        for (let i = 0; i < parent.childNodes.length; i++) {
          const node = parent.childNodes[i];
          if (node.nodeType !== 1) continue;
          const el = node as Element;
          if (el.localName === 'r') {
            const rPr = getDirectChild(el, 'rPr');
            const rStyleEl = getDirectChild(rPr, 'rStyle');
            const rStyleId = rStyleEl?.getAttributeNS(W_NS, 'val') ?? rStyleEl?.getAttribute('w:val') ?? '';
            const rBold = isRunBold(rPr, paraBold || boldStyleIds.has(rStyleId));
            const rAccent = isRunAccent(rPr);

            for (let j = 0; j < el.childNodes.length; j++) {
              const child = el.childNodes[j];
              if (child.nodeType !== 1) continue;
              const cel = child as Element;
              if (cel.localName === 't') {
                const str = cel.textContent || '';
                for (let k = 0; k < str.length; k++) {
                  curText += str[k];
                  curBold.push(rBold);
                  curAccent.push(rAccent);
                }
              } else if (cel.localName === 'tab') {
                curText += '\t';
                curBold.push(rBold);
                curAccent.push(rAccent);
              } else if (cel.localName === 'br' || cel.localName === 'cr') {
                flushLine();
              }
            }
          } else if (el.localName === 'hyperlink' || el.localName === 'ins' || el.localName === 'smartTag') {
            walkParagraphChildren(el);
          }
        }
      };

      walkParagraphChildren(p);
      flushLine();
    }

    return lines;
  } catch {
    return extractStyledLinesViaMammoth(arrayBuffer);
  }
}

async function extractStyledLinesViaMammoth(arrayBuffer: ArrayBuffer): Promise<StyledLine[]> {
  const result = await mammoth.convertToHtml(
    { arrayBuffer },
    { styleMap: ['u => u'] }
  );
  return extractStyledLinesFromHtml(result.value);
}

/**
 * Extracts StyledLines from HTML (such as .html files, mammoth output, or Ctrl+V rich paste from Word / Google Docs).
 */
export function extractStyledLinesFromHtml(html: string): StyledLine[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const lines: StyledLine[] = [];

  let curText = '';
  let curBold: boolean[] = [];
  let curAccent: boolean[] = [];

  const flush = () => {
    if (curText.trim().length > 0) {
      lines.push(trimStyledLine({ text: curText, boldMask: curBold, accentMask: curAccent }));
    }
    curText = '';
    curBold = [];
    curAccent = [];
  };

  const BLOCK_TAGS = new Set([
    'P', 'DIV', 'LI', 'TR', 'TD', 'TH', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'SECTION', 'ARTICLE', 'BLOCKQUOTE',
  ]);

  const walk = (node: Node, bold: boolean, accent: boolean) => {
    if (node.nodeType === 3) {
      const raw = (node.textContent || '').replace(/\u00A0/g, ' ').replace(/\r?\n/g, ' ');
      for (let i = 0; i < raw.length; i++) {
        curText += raw[i];
        curBold.push(bold);
        curAccent.push(accent);
      }
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'META' || tag === 'HEAD') return;

    if (tag === 'BR') {
      flush();
      return;
    }

    const styleAttr = (el.getAttribute('style') || '').toLowerCase();
    let nextBold = bold;
    if (tag === 'STRONG' || tag === 'B') {
      nextBold = true;
    } else if (/font-weight\s*:\s*(bold|bolder|[6-9]00)/.test(styleAttr)) {
      nextBold = true;
    } else if (/font-weight\s*:\s*(normal|[1-5]00)/.test(styleAttr)) {
      nextBold = false;
    }

    let nextAccent = accent;
    if (tag === 'U' || tag === 'MARK') {
      nextAccent = true;
    } else if (/text-decoration[^;]*underline/.test(styleAttr) || /background(-color)?\s*:\s*(?!transparent|white|#fff)/.test(styleAttr)) {
      nextAccent = true;
    } else if (/(?:^|;)\s*color\s*:\s*(?!black|#000|rgb\(0,\s*0,\s*0\)|inherit|windowtext)/.test(styleAttr)) {
      nextAccent = true;
    }

    const isBlock = BLOCK_TAGS.has(tag);
    if (isBlock) flush();

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i], nextBold, nextAccent);
    }

    if (isBlock) flush();
  };

  walk(doc.body, false, false);
  flush();
  return lines;
}

/**
 * Extracts StyledLines from plain text / Markdown where **...** or __...__ denotes bold text.
 */
export function extractStyledLinesFromMarkdown(text: string): StyledLine[] {
  const rawLines = text.replace(/\r\n/g, '\n').split('\n');
  const lines: StyledLine[] = [];

  for (const rawLine of rawLines) {
    if (!rawLine.trim()) continue;
    let outText = '';
    const boldMask: boolean[] = [];
    const accentMask: boolean[] = [];

    let i = 0;
    let inBold = false;
    let inUnderline = false;

    while (i < rawLine.length) {
      if (rawLine[i] === '*' && rawLine[i + 1] === '*') {
        inBold = !inBold;
        i += 2;
        continue;
      }
      if (rawLine[i] === '_' && rawLine[i + 1] === '_') {
        inUnderline = !inUnderline;
        i += 2;
        continue;
      }
      outText += rawLine[i];
      boldMask.push(inBold);
      accentMask.push(inUnderline);
      i++;
    }

    if (outText.trim().length > 0) {
      lines.push(trimStyledLine({ text: outText, boldMask, accentMask }));
    }
  }

  return lines;
}

function trimStyledLine(line: StyledLine): StyledLine {
  let start = 0;
  let end = line.text.length;
  while (start < end && /\s/.test(line.text[start])) start++;
  while (end > start && /\s/.test(line.text[end - 1])) end--;
  return {
    text: line.text.slice(start, end),
    boldMask: line.boldMask.slice(start, end),
    accentMask: line.accentMask.slice(start, end),
  };
}

function sliceStyledLine(line: StyledLine, start: number, end: number): StyledLine {
  return trimStyledLine({
    text: line.text.slice(start, end),
    boldMask: line.boldMask.slice(start, end),
    accentMask: line.accentMask.slice(start, end),
  });
}

function getBoldRatio(mask: boolean[], text: string): number {
  let total = 0;
  let bold = 0;
  for (let i = 0; i < text.length; i++) {
    if (!/\s/.test(text[i])) {
      total++;
      if (mask[i]) bold++;
    }
  }
  return total === 0 ? 0 : bold / total;
}

/**
 * Splits a single line that contains multiple inline options like:
 * "A. 12    B. 15    C. 18    D. 20" into separate StyledLines while preserving bold masks.
 */
function splitInlineOptions(line: StyledLine): StyledLine[] {
  const regex = /(?:^|[\t ]{2,}|(?<=\s))(\*?[A-D]\s*[.)]\s+)/g;
  const matches: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(line.text)) !== null) {
    // Only split if it looks like an option letter sequence (starts with A or follows another letter)
    matches.push(m.index + (m[0].length - m[1].length));
  }

  if (matches.length >= 2 && /^\*?[A-D]\s*[.)]/.test(line.text.slice(matches[0]))) {
    const parts: StyledLine[] = [];
    // If there is stem text before the first option on the same line
    if (matches[0] > 0 && line.text.slice(0, matches[0]).trim()) {
      parts.push(sliceStyledLine(line, 0, matches[0]));
    }
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i];
      const end = i + 1 < matches.length ? matches[i + 1] : line.text.length;
      const piece = sliceStyledLine(line, start, end);
      if (piece.text) parts.push(piece);
    }
    return parts;
  }

  return [line];
}

function detectDifficultyTag(text: string): { difficulty: Difficulty; cleaned: string } {
  const lower = text.toLowerCase();
  if (/\[vận dụng cao\]|\(vận dụng cao\)/i.test(lower)) {
    return {
      difficulty: 'van_dung_cao',
      cleaned: text.replace(/\[vận dụng cao\]|\(vận dụng cao\)/gi, '').trim(),
    };
  }
  if (/\[vận dụng\]|\(vận dụng\)/i.test(lower)) {
    return {
      difficulty: 'van_dung',
      cleaned: text.replace(/\[vận dụng\]|\(vận dụng\)/gi, '').trim(),
    };
  }
  if (/\[thông hiểu\]|\(thông hiểu\)/i.test(lower)) {
    return {
      difficulty: 'thong_hieu',
      cleaned: text.replace(/\[thông hiểu\]|\(thông hiểu\)/gi, '').trim(),
    };
  }
  if (/\[nhận biết\]|\(nhận biết\)/i.test(lower)) {
    return {
      difficulty: 'nhan_biet',
      cleaned: text.replace(/\[nhận biết\]|\(nhận biết\)/gi, '').trim(),
    };
  }
  return { difficulty: 'thong_hieu', cleaned: text };
}

interface CandidateOption {
  id: string;
  label: string;
  text: string;
  hasAsterisk: boolean;
  prefixBold: boolean;
  bodyBoldRatio: number;
  prefixAccent: boolean;
  bodyAccentRatio: number;
}

const QUESTION_HEADER_RE = /^(?:Câu|Bài|Question)\s*\d+\s*[:.)]/i;
const NUMBERED_QUESTION_RE = /^\d+\s*[.)]\s+\S/;
const OPTION_LINE_RE = /^(\*)?\s*([A-D])\s*([.)])\s*(.+)$/;

/**
 * Core Azota Bold-Answer Parser.
 * Converts StyledLines (from .docx, .html, .md, .txt, or Word rich paste) into structured Questions,
 * accurately recognizing bolded lines / bolded options as correct answers!
 */
export function parseStyledLinesToExam(
  rawLines: StyledLine[],
  options: BoldParseOptions = {}
): BoldParseResult {
  const {
    subject = 'Toán học',
    detectBold = true,
    detectUnderlineAndColor = true,
  } = options;

  // Step 1: Expand inline multi-option lines (e.g. "A. 1   B. 2   C. 3   D. 4")
  const expandedLines: StyledLine[] = [];
  for (const line of rawLines) {
    expandedLines.push(...splitInlineOptions(line));
  }

  // Step 2: Group lines into question blocks
  const hasExplicitQuestionHeaders = expandedLines.some((l) => QUESTION_HEADER_RE.test(l.text));
  const blocks: StyledLine[][] = [];
  let currentBlock: StyledLine[] = [];

  for (const line of expandedLines) {
    const isStart = hasExplicitQuestionHeaders
      ? QUESTION_HEADER_RE.test(line.text)
      : NUMBERED_QUESTION_RE.test(line.text);

    if (isStart) {
      if (currentBlock.length > 0) blocks.push(currentBlock);
      currentBlock = [line];
    } else if (currentBlock.length > 0) {
      currentBlock.push(line);
    }
  }
  if (currentBlock.length > 0) blocks.push(currentBlock);

  const questions: BoldParsedQuestion[] = [];
  const warnings: string[] = [];
  const markdownBlocks: string[] = [];

  let detectedByBold = 0;
  let detectedByAccent = 0;
  let detectedBySyntax = 0;
  let fallbackCount = 0;

  blocks.forEach((block, idx) => {
    if (block.length === 0) return;

    const firstText = block[0].text
      .replace(/^(?:Câu|Bài|Question)\s*\d+\s*[:.)]\s*/i, '')
      .replace(/^\d+\s*[.)]\s+/, '');
    const { difficulty, cleaned: firstCleaned } = detectDifficultyTag(firstText);

    const stemLines: string[] = [firstCleaned];
    const structuredOptions: CandidateOption[] = [];
    const plainCandidateLines: StyledLine[] = [];

    let explicitAnswerKey = '';
    let shortAnswers: string[] = [];
    let explanation = '';
    let hint = '';
    let points = 1;
    let mode: 'stem' | 'options' | 'explanation' | 'hint' = 'stem';

    for (let i = 1; i < block.length; i++) {
      const sLine = block[i];
      const text = sLine.text;

      const ptMatch = text.match(/^(?:Điểm|Points?)\s*[:=]\s*([\d.,]+)/i);
      if (ptMatch) {
        const parsed = parseFloat(ptMatch[1].replace(',', '.'));
        if (!isNaN(parsed) && parsed > 0) points = parsed;
        continue;
      }

      const hintMatch = text.match(/^(?:Gợi ý|Hint)\s*[:.]\s*(.+)/i);
      if (hintMatch) {
        hint = hintMatch[1].trim();
        mode = 'hint';
        continue;
      }

      const expMatch = text.match(/^(?:Giải thích|Lời giải|Hướng dẫn(?:\s+giải)?|Explanation)\s*[:.]\s*(.+)/i);
      if (expMatch) {
        explanation = expMatch[1].trim();
        mode = 'explanation';
        continue;
      }

      const shortMatch = text.match(/^(?:Đáp án ngắn|Trả lời ngắn|Short answer)\s*[:.]\s*(.+)/i);
      if (shortMatch) {
        shortAnswers = shortMatch[1]
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean);
        continue;
      }

      const ansKeyMatch = text.match(/^(?:Đáp án(?:\s+đúng)?|Answer)\s*[:.]\s*\*?([A-D])\b/i);
      if (ansKeyMatch) {
        explicitAnswerKey = ansKeyMatch[1].toUpperCase();
        continue;
      }

      const optMatch = text.match(OPTION_LINE_RE);
      if (optMatch) {
        mode = 'options';
        const hasAsterisk = Boolean(optMatch[1]);
        const label = optMatch[2].toUpperCase();
        const optBody = optMatch[4].trim();

        const letterPos = text.indexOf(optMatch[2]);
        const bodyStart = text.indexOf(optBody, letterPos + 1);
        const prefixBold = letterPos >= 0 ? Boolean(sLine.boldMask[letterPos]) : false;
        const prefixAccent = letterPos >= 0 ? Boolean(sLine.accentMask[letterPos]) : false;
        const bodyBoldMask = bodyStart >= 0 ? sLine.boldMask.slice(bodyStart, bodyStart + optBody.length) : [];
        const bodyAccentMask = bodyStart >= 0 ? sLine.accentMask.slice(bodyStart, bodyStart + optBody.length) : [];

        structuredOptions.push({
          id: `opt_${idx}_${label.toLowerCase()}`,
          label,
          text: optBody,
          hasAsterisk,
          prefixBold,
          bodyBoldRatio: getBoldRatio(bodyBoldMask, optBody),
          prefixAccent,
          bodyAccentRatio: getBoldRatio(bodyAccentMask, optBody),
        });
        continue;
      }

      // Track plain lines in case the user didn't write A/B/C/D prefixes and just bolded the answer line!
      if (mode === 'stem') {
        plainCandidateLines.push(sLine);
      } else if (mode === 'explanation') {
        explanation += (explanation ? ' ' : '') + text;
      } else if (mode === 'hint') {
        hint += (hint ? ' ' : '') + text;
      } else if (mode === 'options' && structuredOptions.length > 0) {
        structuredOptions[structuredOptions.length - 1].text += ' ' + text;
      }
    }

    // Handle plain-line format (no A/B/C/D prefixes, 2-6 lines under Câu N: where one line is bolded!)
    if (structuredOptions.length === 0 && shortAnswers.length === 0 && plainCandidateLines.length >= 2 && plainCandidateLines.length <= 6) {
      const hasAnyBoldCandidate = plainCandidateLines.some(
        (l) => getBoldRatio(l.boldMask, l.text) >= 0.5 || l.text.startsWith('*')
      );
      if (hasAnyBoldCandidate) {
        plainCandidateLines.forEach((sLine, pIdx) => {
          const label = String.fromCharCode(65 + pIdx);
          const hasAst = sLine.text.startsWith('*');
          const cleanText = hasAst ? sLine.text.slice(1).trim() : sLine.text;
          const bRatio = getBoldRatio(sLine.boldMask, sLine.text);
          const aRatio = getBoldRatio(sLine.accentMask, sLine.text);
          structuredOptions.push({
            id: `opt_${idx}_${label.toLowerCase()}`,
            label,
            text: cleanText,
            hasAsterisk: hasAst,
            prefixBold: bRatio >= 0.5,
            bodyBoldRatio: bRatio,
            prefixAccent: aRatio >= 0.5,
            bodyAccentRatio: aRatio,
          });
        });
      } else {
        // Treat them as extra stem lines
        plainCandidateLines.forEach((l) => stemLines.push(l.text));
      }
    } else if (plainCandidateLines.length > 0) {
      plainCandidateLines.forEach((l) => stemLines.push(l.text));
    }

    const content = stemLines.join('\n').trim();
    if (!content) return;

    // Short Answer Question
    if (shortAnswers.length > 0 && structuredOptions.length === 0) {
      detectedBySyntax++;
      questions.push({
        id: generateId('q'),
        type: 'short_answer',
        content,
        correctTextAnswers: shortAnswers,
        points,
        difficulty,
        explanation: explanation || `Đáp án chính xác là: ${shortAnswers[0]}.`,
        hint,
        subject,
        detectionSource: 'answer_key',
      });
      markdownBlocks.push(
        `Câu ${questions.length}: ${content}\nĐáp án ngắn: ${shortAnswers.join(' | ')}${
          explanation ? `\nGiải thích: ${explanation}` : ''
        }`
      );
      return;
    }

    if (structuredOptions.length < 2) {
      warnings.push(
        `Câu ${idx + 1}: Không tìm thấy danh sách đáp án (A/B/C/D hoặc các dòng đáp án có tô đậm). Đã bỏ qua.`
      );
      return;
    }

    // ==================== SMART CORRECT-ANSWER DETECTION ====================
    let winner: CandidateOption | undefined;
    let source: AnswerDetectionSource = 'fallback';

    // Priority 1: Explicit asterisk (*A.) or explicit "Đáp án: C"
    const astOpt = structuredOptions.find((o) => o.hasAsterisk);
    if (astOpt) {
      winner = astOpt;
      source = 'asterisk';
      detectedBySyntax++;
    } else if (explicitAnswerKey) {
      winner = structuredOptions.find((o) => o.label === explicitAnswerKey);
      if (winner) {
        source = 'answer_key';
        detectedBySyntax++;
      }
    }

    // Priority 2: BOLDED LINE / BOLDED ANSWER DETECTION (Tô đậm!)
    if (!winner && detectBold) {
      // 2a. Whole option text or majority of option text is bolded (handles case where ALL letters A./B./C./D. are bold!)
      const boldBodies = structuredOptions.filter((o) => o.bodyBoldRatio >= 0.45);
      if (boldBodies.length === 1) {
        winner = boldBodies[0];
        source = 'bold';
        detectedByBold++;
      } else {
        // 2b. Only the option letter (e.g. **C.**) is bolded
        const boldPrefixes = structuredOptions.filter((o) => o.prefixBold);
        if (boldPrefixes.length === 1) {
          winner = boldPrefixes[0];
          source = 'bold';
          detectedByBold++;
        } else {
          // 2c. Any partial bold text inside exactly one option
          const anyBold = structuredOptions.filter((o) => o.bodyBoldRatio > 0 || o.prefixBold);
          if (anyBold.length === 1) {
            winner = anyBold[0];
            source = 'bold';
            detectedByBold++;
          } else if (boldBodies.length > 1) {
            // Pick the one with highest bold ratio
            winner = [...boldBodies].sort((a, b) => b.bodyBoldRatio - a.bodyBoldRatio)[0];
            source = 'bold';
            detectedByBold++;
            warnings.push(
              `Câu ${idx + 1}: Có ${boldBodies.length} dòng được tô đậm. Hệ thống tạm chọn ${winner.label} — vui lòng kiểm tra lại.`
            );
          }
        }
      }
    }

    // Priority 3: Underline / Highlight / Colored text (Gạch chân / Tô màu)
    if (!winner && detectUnderlineAndColor) {
      const accentOpts = structuredOptions.filter(
        (o) => o.bodyAccentRatio >= 0.4 || o.prefixAccent
      );
      if (accentOpts.length === 1) {
        winner = accentOpts[0];
        source = 'accent';
        detectedByAccent++;
      }
    }

    // Fallback: pick option A and warn user
    if (!winner) {
      winner = structuredOptions[0];
      source = 'fallback';
      fallbackCount++;
      warnings.push(
        `Câu ${idx + 1}: Chưa phát hiện dòng đáp án nào được tô đậm (hoặc đánh dấu *). Tạm chọn ${winner.label} — bạn có thể bấm chọn lại đáp án đúng ở cột xem trước.`
      );
    }

    const qNum = questions.length + 1;
    questions.push({
      id: generateId('q'),
      type: 'multiple_choice',
      content,
      options: structuredOptions.map((o) => ({
        id: o.id,
        label: o.label,
        text: o.text,
      })),
      correctOptionId: winner.id,
      points,
      difficulty,
      explanation: explanation || `Đáp án đúng là ${winner.label}. ${winner.text}`,
      hint,
      subject,
      detectionSource: source,
    });

    // Generate clean Markdown representation showing **bolded** answer lines!
    const mdOpts = structuredOptions
      .map((o) =>
        o.id === winner!.id ? `**${o.label}. ${o.text}**` : `${o.label}. ${o.text}`
      )
      .join('\n');
    markdownBlocks.push(
      `Câu ${qNum}: ${content}\n${mdOpts}${hint ? `\nGợi ý: ${hint}` : ''}${
        explanation ? `\nGiải thích: ${explanation}` : ''
      }`
    );
  });

  return {
    questions,
    warnings,
    normalizedMarkdown: markdownBlocks.join('\n\n'),
    stats: {
      total: questions.length,
      detectedByBold,
      detectedByAccent,
      detectedBySyntax,
      fallbackCount,
    },
  };
}

export const AZOTA_BOLD_SAMPLE_TEXT = `Câu 1: [Nhận biết] Thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam là thành phố nào?
A. Đà Nẵng
**B. Hà Nội**
C. TP. Hồ Chí Minh
D. Hải Phòng
Gợi ý: Thành phố ngàn năm văn hiến nằm bên bờ sông Hồng.
Giải thích: Hà Nội là thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam.

Câu 2: [Thông hiểu] Đạo hàm của hàm số y = x³ - 3x² + 5 là:
A. y' = 3x² - 3x
B. y' = x² - 6x
**C. y' = 3x² - 6x**
D. y' = 3x² + 6x
Gợi ý: Áp dụng công thức (x^n)' = n·x^(n-1).
Giải thích: Ta có y' = (x³)' - (3x²)' + (5)' = 3x² - 6x.

Câu 3: [Thông hiểu] Trong lập trình Python, kiểu dữ liệu nào sau đây là bất biến (immutable)?
**A. tuple**
B. list
C. dict
D. set
Giải thích: Trong Python, tuple không thể thay đổi phần tử sau khi khởi tạo (immutable), khác với list, dict và set.

Câu 4: [Vận dụng] Chọn đáp án đúng về Chiến dịch Điện Biên Phủ năm 1954:
A. Diễn ra trong 45 ngày đêm
B. Kết thúc ngày 30/4/1954
C. Mở màn ngày 19/12/1953
**D. Diễn ra trong 56 ngày đêm (13/3/1954 – 7/5/1954)**
Giải thích: Chiến dịch Điện Biên Phủ kéo dài 56 ngày đêm, kết thúc thắng lợi vào ngày 7/5/1954.

Câu 5: [Nhận biết] Hành tinh nào nằm gần Mặt Trời nhất trong Hệ Mặt Trời?
Sao Kim
**Sao Thủy**
Trái Đất
Sao Hỏa
Giải thích: Sao Thủy (Mercury) là hành tinh có quỹ đạo gần Mặt Trời nhất (cách khoảng 57,9 triệu km).`;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function makeDocxParagraph(text: string, bold = false): string {
  const rPr = bold ? '<w:rPr><w:b/></w:rPr>' : '';
  return `<w:p><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

/**
 * Generates a real, valid Microsoft Word (.docx) file Blob containing sample questions
 * whose correct answer lines are genuinely BOLDED (<w:b/>) in Word!
 */
export async function generateSampleBoldDocxBlob(): Promise<Blob> {
  const zip = new JSZip();

  const paragraphsXml = [
    makeDocxParagraph('ĐỀ KIỂM TRA MẪU AZOTA (ĐÁP ÁN ĐÚNG LÀ DÒNG ĐƯỢC TÔ ĐẬM)', true),
    makeDocxParagraph(''),
    makeDocxParagraph('Câu 1: [Nhận biết] Nghiệm của phương trình 2^(x - 1) = 16 là:'),
    makeDocxParagraph('A. x = 3'),
    makeDocxParagraph('B. x = 4'),
    makeDocxParagraph('C. x = 5', true),
    makeDocxParagraph('D. x = 6'),
    makeDocxParagraph('Giải thích: 2^(x - 1) = 16 = 2^4 ⇔ x - 1 = 4 ⇔ x = 5.'),
    makeDocxParagraph(''),
    makeDocxParagraph('Câu 2: [Thông hiểu] Hàm số y = x³ - 3x + 1 đạt cực tiểu tại điểm nào?'),
    makeDocxParagraph('A. x = -1'),
    makeDocxParagraph('B. x = 1', true),
    makeDocxParagraph('C. x = 0'),
    makeDocxParagraph('D. x = 2'),
    makeDocxParagraph('Giải thích: y\' = 3x² - 3 = 0 ⇔ x = ±1; y\'\'(1) = 6 > 0 nên đạt cực tiểu tại x = 1.'),
    makeDocxParagraph(''),
    makeDocxParagraph('Câu 3: [Thông hiểu] Choose the correct option: She ______ English since 2020.'),
    makeDocxParagraph('A. has studied', true),
    makeDocxParagraph('B. studied'),
    makeDocxParagraph('C. is studying'),
    makeDocxParagraph('D. studies'),
    makeDocxParagraph('Giải thích: Có dấu hiệu "since 2020" → chia thì Hiện tại hoàn thành (has studied).'),
    makeDocxParagraph(''),
    makeDocxParagraph('Câu 4: [Vận dụng] Trong Dao động điều hòa, chu kỳ con lắc lò xo phụ thuộc vào:'),
    makeDocxParagraph('A. Biên độ dao động A'),
    makeDocxParagraph('B. Pha ban đầu φ'),
    makeDocxParagraph('C. Cách kích thích dao động'),
    makeDocxParagraph('D. Khối lượng m và độ cứng lò xo k', true),
    makeDocxParagraph('Giải thích: Chu kỳ riêng T = 2π√(m/k), chỉ phụ thuộc vào m và k.'),
    makeDocxParagraph(''),
    makeDocxParagraph('Câu 5: [Nhận biết] Thành phố nào trực thuộc Trung ương nằm ở vùng Đồng bằng sông Cửu Long?'),
    makeDocxParagraph('Cà Mau'),
    makeDocxParagraph('Cần Thơ', true),
    makeDocxParagraph('Rạch Giá'),
    makeDocxParagraph('Mỹ Tho'),
    makeDocxParagraph('Giải thích: Thành phố Cần Thơ là đô thị loại I, trực thuộc Trung ương tại vùng ĐBSCL.'),
  ].join('');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${paragraphsXml}</w:body>
</w:document>`
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
