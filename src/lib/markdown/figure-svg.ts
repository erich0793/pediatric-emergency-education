/**
 * 插圖的 SVG 檔
 *
 * 插圖會直接放進網頁，等於是網頁的一部分，因此只接受明確列出的圖形元素。
 * 這裡自行解析，不使用另外的套件：檢查和輸出是同一份結果，沒有通過檢查的內容不可能出現在網頁上。
 */
export interface SvgElement {
  type: 'element';
  tagName: string;
  properties: Record<string, string>;
  children: (SvgElement | SvgText)[];
}

export interface SvgText {
  type: 'text';
  value: string;
}

export const MAX_FIGURE_BYTES = 15 * 1024;

/** 可以使用的元素。script、foreignObject、style、image、a 與動畫都不在內 */
const shapes = [
  ...['g', 'defs', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon'],
  ...['text', 'tspan', 'title', 'desc', 'use', 'symbol', 'marker', 'pattern', 'mask', 'clipPath'],
  ...['linearGradient', 'radialGradient', 'stop'],
];
const withText = ['text', 'tspan', 'title', 'desc'];

/** 輸出時去除：說明文字改用文章的替代文字，尺寸由網站的樣式決定 */
const droppedElements = ['title', 'desc'];
const droppedAttributes = /^(?:xmlns(?::xlink)?|xml:space|version|role|aria-[a-z]+|tabindex|focusable)$/;
const rootOnlyDropped = ['width', 'height', 'x', 'y'];

const REFERENCE = /url\(\s*(['"]?)#([\w.-]+)\1\s*\)/gi;
const EXTERNAL = /url\(|[a-z][a-z0-9+.-]*:|\/\/|\\/i;

const TOKEN = new RegExp(
  [
    '\\x3C!--[\\s\\S]*?-->',
    '\\x3C\\?xml[^>]*\\?>',
    '</(?<close>[A-Za-z][\\w:.-]*)\\s*>',
    '<(?<open>[A-Za-z][\\w:.-]*)(?<attributes>(?:\\s+[A-Za-z_:][\\w:.-]*\\s*=\\s*(?:"[^"<]*"|\'[^\'<]*\'))*)\\s*(?<empty>/?)>',
    '(?<text>[^<]+)',
  ].join('|'),
  'gy',
);
const ATTRIBUTE = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** 檢查 SVG 檔，回傳問題清單；空陣列代表可以使用 */
export function findSvgProblems(source: string): string[] {
  const problems: string[] = [];
  const size = new TextEncoder().encode(source).length;
  if (size > MAX_FIGURE_BYTES) {
    problems.push(`檔案是 ${(size / 1024).toFixed(1)} KB，不可以超過 ${MAX_FIGURE_BYTES / 1024} KB`);
    return problems;
  }

  const root = parseSvg(source);
  if (!root) return ['不是完整的 SVG 檔，或含有不支援的語法'];
  if (root.tagName !== 'svg') problems.push('最外層必須是 svg 元素');
  if (!/^\s*-?[\d.]+(?:[\s,]+-?[\d.]+){3}\s*$/.test(root.properties.viewBox ?? '')) {
    problems.push('svg 元素必須有 viewBox，才能隨著螢幕縮放');
  }

  const ids: string[] = [];
  const references: string[] = [];
  walk(root, (element) => {
    if (element !== root && !shapes.includes(element.tagName)) {
      problems.push(`不可以使用 ${element.tagName} 元素`);
    }
    for (const [name, value] of Object.entries(element.properties)) {
      problems.push(...findAttributeProblems(name, value));
      if (name === 'id') ids.push(value);
      if (isLink(name) && value.startsWith('#')) references.push(value.slice(1));
      for (const [, , id] of value.matchAll(REFERENCE)) references.push(id!);
    }
    if (!withText.includes(element.tagName) && element.children.some(({ type }) => type === 'text')) {
      problems.push(`${element.tagName} 元素裡面有不會顯示的文字`);
    }
  });

  for (const id of ids) {
    if (!/^[A-Za-z][\w.-]*$/.test(id)) problems.push(`id「${id}」只能使用英文、數字、底線、句點與連字號`);
    if (ids.indexOf(id) !== ids.lastIndexOf(id)) problems.push(`id「${id}」重複`);
  }
  for (const id of references) {
    if (!ids.includes(id)) problems.push(`找不到 id「${id}」`);
  }
  return [...new Set(problems)];
}

function findAttributeProblems(name: string, value: string): string[] {
  if (droppedAttributes.test(name)) return [];
  if (/^on/i.test(name)) return [`不可以使用事件屬性 ${name}`];
  if (/^(?:style|class)$/i.test(name)) return [`不可以使用 ${name}，請用屬性設定顏色與線條`];
  if (isLink(name)) {
    return /^#[\w.-]+$/.test(value) ? [] : [`不可以使用外部連結：${name}`];
  }
  if (name.includes(':') || /^(?:src|base)$/i.test(name)) return [`不可以使用屬性 ${name}`];
  return EXTERNAL.test(value.replace(REFERENCE, '')) ? [`不可以使用外部連結：${name}`] : [];
}

function isLink(name: string): boolean {
  return name === 'href' || name === 'xlink:href';
}

/**
 * 轉換成可以放進網頁的元素。
 *
 * 同一頁可能有很多張圖，也可能重複使用同一張，因此所有 id 都加上 prefix。
 * label 是文章的替代文字，螢幕閱讀器會把整張圖念成一句話。
 */
export function createFigureSvg(
  source: string,
  { prefix, label }: { prefix: string; label: string },
): SvgElement {
  const problems = findSvgProblems(source);
  const root = parseSvg(source);
  if (!root || problems.length > 0) throw new Error(problems.join('；'));

  const convert = (element: SvgElement): SvgElement => ({
    ...element,
    properties: Object.fromEntries(
      Object.entries(element.properties)
        .filter(([name]) => !droppedAttributes.test(name))
        .map(([name, value]) => {
          if (name === 'id') return [name, `${prefix}-${value}`];
          if (isLink(name)) return ['href', `#${prefix}-${value.slice(1)}`];
          return [name, value.replace(REFERENCE, (_, __, id) => `url(#${prefix}-${id})`)];
        }),
    ),
    children: element.children
      .filter((child) => child.type === 'text' || !droppedElements.includes(child.tagName))
      .map((child) => (child.type === 'text' ? child : convert(child))),
  });

  const svg = convert(root);
  for (const name of rootOnlyDropped) delete svg.properties[name];
  svg.properties = { ...svg.properties, role: 'img', ariaLabel: label };
  return svg;
}

function walk(element: SvgElement, visitor: (element: SvgElement) => void): void {
  visitor(element);
  for (const child of element.children) {
    if (child.type === 'element') walk(child, visitor);
  }
}

/** 只接受格式完整的 XML。DOCTYPE、CDATA、沒有關閉的標籤與重複的屬性都會回傳 null */
function parseSvg(source: string): SvgElement | null {
  const document: SvgElement = { type: 'element', tagName: '', properties: {}, children: [] };
  const open = [document];
  const text = source.replace(/^\uFEFF/, '');
  let end = 0;

  for (const match of text.matchAll(TOKEN)) {
    end = match.index + match[0].length;
    const { close, open: tagName, attributes = '', empty, text: characters } = match.groups ?? {};
    const parent = open.at(-1)!;

    if (close) {
      if (open.length === 1 || parent.tagName !== close) return null;
      open.pop();
    } else if (tagName) {
      const properties = parseAttributes(attributes);
      if (!properties) return null;
      const element: SvgElement = { type: 'element', tagName, properties, children: [] };
      parent.children.push(element);
      if (!empty) open.push(element);
    } else if (characters?.trim() || (characters && withText.includes(parent.tagName))) {
      const value = decode(characters);
      if (value === null) return null;
      parent.children.push({ type: 'text', value });
    }
  }

  const [root, ...others] = document.children;
  const isComplete = end === text.length && open.length === 1 && others.length === 0;
  return isComplete && root?.type === 'element' ? root : null;
}

function parseAttributes(source: string): Record<string, string> | null {
  const properties: Record<string, string> = {};
  for (const [, name, double, single] of source.matchAll(ATTRIBUTE)) {
    const value = decode(double ?? single ?? '');
    if (value === null || Object.hasOwn(properties, name!)) return null;
    properties[name!] = value;
  }
  return properties;
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** 還原 &amp; 等字元。先還原再檢查，才不會用編碼躲過檢查；無法辨識時回傳 null */
function decode(value: string): string | null {
  let isValid = true;
  const decoded = value.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));|&/gi, (_, hex, decimal, name) => {
    if (name && Object.hasOwn(entities, name)) return entities[name]!;
    const code = hex ? parseInt(hex, 16) : decimal ? Number(decimal) : NaN;
    if (code >= 0x20 && code <= 0x10ffff) return String.fromCodePoint(code);
    isValid = false;
    return '';
  });
  return isValid ? decoded : null;
}
