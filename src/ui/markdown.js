/**
 * Markdown для статей новостей: разбор в дерево и сборка DOM из него.
 *
 * Разбор — чистая функция без документа, поэтому tools/news.mjs проверяет
 * статьи в Node: битая ссылка на экран или несуществующий боец ловятся
 * тестом, а не игроком. Сборка идёт через createElement и textContent, а не
 * innerHTML: сегодня статьи пишем мы, но текст, который однажды придёт
 * с сервера из админки, не должен уметь вставить в меню свою разметку.
 *
 * Своего сверх обычного markdown немного, и всё про игру:
 *   [текст](go:heroes)   — переход на экран меню, как кнопки с data-go;
 *   :gem: :trophy:       — значок из ui/icons.js прямо в строке;
 *   > [!TIP] Заголовок   — плашка-выноска (NOTE, TIP, IMPORTANT, WARNING, CAUTION);
 *   ==текст==            — выделение маркером;
 *   ::hero control       — строка-директива: что она рисует, решает страница.
 * Директивы отдаются странице крючком: markdown не знает ни бойцов,
 * ни экранов, и тот же разбор годится хоть для почты.
 */

const FENCE = /^```\s*([\w-]*)\s*$/;
const HEADING = /^(#{1,4})\s+(.+?)\s*#*\s*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const LIST = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const DIRECTIVE = /^::([a-z]+)\s+(\S+)\s*(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const CALLOUT = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i;

/* ---------- разбор блоков ---------- */

/** Текст статьи → массив блоков. */
export function parseMarkdown(src) {
  return blocks(String(src ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '  ').split('\n'));
}

const indentOf = (line) => line.length - line.trimStart().length;
/* Черта нужна и в строке-разделителе: без неё «---» под строкой с «|»
   осталось бы линией, а не превратило абзац в таблицу. */
const isTable = (lines, i) => lines[i].includes('|') && i + 1 < lines.length
  && lines[i + 1].includes('|') && TABLE_SEP.test(lines[i + 1]);

/* Строка, с которой начинается новый блок: абзац на ней обрывается, даже
   без пустой строки перед ней — так пишут все, кто не читал спецификацию. */
function opensBlock(lines, i) {
  const l = lines[i];
  return FENCE.test(l) || HEADING.test(l) || RULE.test(l) || QUOTE.test(l)
    || LIST.test(l) || DIRECTIVE.test(l) || isTable(lines, i);
}

function blocks(lines) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = FENCE.exec(line))) {
      const text = [];
      for (i++; i < lines.length && !FENCE.test(lines[i]); i++) text.push(lines[i]);
      i++;
      out.push({ t: 'code', lang: m[1], text: text.join('\n') });
      continue;
    }
    if ((m = HEADING.exec(line))) {
      /* «#» — заголовок самой статьи, он живёт в её карточке. В теле и «#»,
         и «##» — раздел: иначе на странице было бы два h1. */
      out.push({ t: 'h', level: Math.min(4, Math.max(2, m[1].length)), inl: inline(m[2]), text: m[2] });
      i++;
      continue;
    }
    if (RULE.test(line)) { out.push({ t: 'hr' }); i++; continue; }
    if ((m = DIRECTIVE.exec(line))) {
      out.push({ t: 'dir', name: m[1], arg: m[2], text: m[3] });
      i++;
      continue;
    }
    if (QUOTE.test(line)) { i = quote(lines, i, out); continue; }
    if (LIST.test(line)) { i = list(lines, i, out); continue; }
    if (isTable(lines, i)) { i = table(lines, i, out); continue; }

    const para = [line.trimStart()];
    for (i++; i < lines.length && lines[i].trim() && !opensBlock(lines, i); i++) para.push(lines[i].trimStart());
    /* Хвостовые пробелы — это перенос строки в markdown, их нельзя срезать
       до разбора строки: берём исходную строку, режем только начало. */
    out.push({ t: 'p', inl: inline(para.join('\n')) });
  }
  return out;
}

function quote(lines, i, out) {
  const body = [];
  for (; i < lines.length && QUOTE.test(lines[i]); i++) body.push(QUOTE.exec(lines[i])[1]);
  const c = CALLOUT.exec(body[0] || '');
  if (!c) { out.push({ t: 'quote', blocks: blocks(body) }); return i; }
  out.push({ t: 'callout', kind: c[1].toLowerCase(), title: c[2] ? inline(c[2]) : null, blocks: blocks(body.slice(1)) });
  return i;
}

/**
 * Список. Пункт — всё, что отступом глубже его маркера, плюс «ленивые»
 * строки абзаца без отступа. Вложенный список — просто список внутри тела
 * пункта: тело разбирается тем же blocks(), глубина не ограничена.
 */
function list(lines, i, out) {
  const first = LIST.exec(lines[i]);
  const base = first[1].length;
  const ordered = /\d/.test(first[2]);
  const items = [];
  while (i < lines.length) {
    const m = LIST.exec(lines[i]);
    if (!m || m[1].length !== base || /\d/.test(m[2]) !== ordered) break;
    const pad = base + m[2].length + 1;
    const body = [m[3]];
    for (i++; i < lines.length; i++) {
      const l = lines[i];
      if (!l.trim()) {
        let j = i + 1;
        while (j < lines.length && !lines[j].trim()) j++;
        if (j < lines.length && indentOf(lines[j]) > base) { body.push(''); continue; }
        break;
      }
      const ind = indentOf(l);
      if (ind > base) { body.push(l.slice(Math.min(ind, pad))); continue; }
      if (opensBlock(lines, i)) break;
      body.push(l.trim());
    }
    let check = null;
    const c = /^\[([ xX])\]\s+/.exec(body[0]);
    if (c) { check = c[1] !== ' '; body[0] = body[0].slice(c[0].length); }
    items.push({ check, blocks: blocks(body) });
  }
  out.push({ t: ordered ? 'ol' : 'ul', start: ordered ? parseInt(first[2], 10) : 1, items });
  return i;
}

function cells(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  /* «\|» внутри ячейки — буква, а не граница столбца. */
  return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

function table(lines, i, out) {
  const head = cells(lines[i]);
  const align = cells(lines[i + 1]).map((c) =>
    c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : '');
  const rows = [];
  for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes('|'); i++) rows.push(cells(lines[i]));
  out.push({
    t: 'table',
    align: head.map((_, k) => align[k] || ''),
    head: head.map(inline),
    rows: rows.map((r) => head.map((_, k) => inline(r[k] ?? ''))),
  });
  return i;
}

/* ---------- разбор строки ---------- */

const WORD = /[\p{L}\p{N}]/u;
const ESCAPABLE = /[\\`*_~=[\]()#>!|:+\-.]/;
const PAIRS = [['**', 'b'], ['__', 'b'], ['~~', 's'], ['==', 'mark'], ['*', 'i'], ['_', 'i']];

/**
 * Ищет закрывающий разделитель. Одиночная звёздочка не закрывается о половину
 * «**» — иначе `*курсив **жирный** курсив*` рвался бы посередине.
 */
function closing(s, d, from) {
  for (let j = s.indexOf(d, from); j !== -1; j = s.indexOf(d, j + 1)) {
    if (/\s/.test(s[j - 1])) continue;
    if (d.length === 1 && (s[j + 1] === d || s[j - 1] === d)) continue;
    /* «_» внутри слова — часть имени (snake_case), а не курсив. */
    if (d === '_' && WORD.test(s[j + 1] || '')) continue;
    return j;
  }
  return -1;
}

/** Строка → массив строчных узлов. */
export function inline(s) {
  const out = [];
  let text = '';
  const flush = () => { if (text) out.push({ t: 'text', v: text }); text = ''; };
  const push = (n) => { flush(); out.push(n); };

  for (let i = 0; i < s.length;) {
    const ch = s[i];
    const rest = s.slice(i);
    let m;
    if (ch === '\\' && s[i + 1] === '\n') { push({ t: 'br' }); i += 2; continue; }
    if (ch === '\\' && ESCAPABLE.test(s[i + 1] || '')) { text += s[i + 1]; i += 2; continue; }
    if (ch === '\n') {
      /* Два пробела в конце строки — жёсткий перенос, иначе строки абзаца
         сливаются через пробел: так текст можно переносить в исходнике. */
      if (/ {2,}$/.test(text)) { text = text.replace(/ +$/, ''); push({ t: 'br' }); } else text = text.replace(/ +$/, '') + ' ';
      i++;
      continue;
    }
    if (ch === '`' && (m = /^(`+)([^]*?[^`])\1(?!`)/.exec(rest))) {
      push({ t: 'code', v: m[2].trim() || m[2] });
      i += m[0].length;
      continue;
    }
    if (ch === '[' && (m = /^\[((?:\\.|[^\]\\])+)\]\(\s*([^)\s]+)(?:\s+"([^"]*)")?\s*\)/.exec(rest))) {
      push({ t: 'a', href: m[2], title: m[3] || '', c: inline(m[1]) });
      i += m[0].length;
      continue;
    }
    if (ch === ':' && (m = /^:([a-z]+):/.exec(rest)) && !WORD.test(s[i - 1] || '')) {
      push({ t: 'icon', name: m[1] });
      i += m[0].length;
      continue;
    }
    const pair = PAIRS.find(([d]) => s.startsWith(d, i));
    if (pair && s[i + pair[0].length] && !/\s/.test(s[i + pair[0].length])
      && !(pair[0][0] === '_' && WORD.test(s[i - 1] || ''))) {
      const [d, t] = pair;
      const j = closing(s, d, i + d.length + 1);
      if (j !== -1) {
        push({ t, c: inline(s.slice(i + d.length, j)) });
        i = j + d.length;
        continue;
      }
    }
    text += ch;
    i++;
  }
  flush();
  return out;
}

/** Строчные узлы → простой текст: для оглавления, подсказок и подсчёта слов. */
export function plainText(nodes) {
  let s = '';
  for (const n of nodes) {
    if (n.t === 'text' || n.t === 'code') s += n.v;
    else if (n.t === 'br') s += ' ';
    else if (n.c) s += plainText(n.c);
  }
  return s;
}

/** Все блоки дерева, включая вложенные в списки и выноски, — для обхода в проверках. */
export function* walkBlocks(tree) {
  for (const b of tree) {
    yield b;
    if (b.blocks) yield* walkBlocks(b.blocks);
    if (b.items) for (const it of b.items) yield* walkBlocks(it.blocks);
  }
}

/** Все строчные узлы дерева. */
export function* walkInline(tree) {
  function* deep(nodes) {
    for (const n of nodes) { yield n; if (n.c) yield* deep(n.c); }
  }
  for (const b of walkBlocks(tree)) {
    if (b.inl) yield* deep(b.inl);
    if (b.title) yield* deep(b.title);
    if (b.head) for (const c of [...b.head, ...b.rows.flat()]) yield* deep(c);
  }
}

/* ---------- сборка DOM ---------- */

const CALLOUTS = {
  note: ['ЗАМЕТКА', 'info'],
  tip: ['СОВЕТ', 'star'],
  important: ['ВАЖНО', 'fire'],
  warning: ['ОСТОРОЖНО', 'lock'],
  caution: ['ОПАСНО', 'skull'],
};

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/* Наружу ведут только http(s) и почта: «javascript:» в ссылке статьи —
   это уже не ссылка. Остальное остаётся текстом ссылки без адреса. */
const SAFE_HREF = /^(https?:\/\/|mailto:)/i;

/**
 * Дерево → узел `.md`. Крючки:
 *   go(screen)            — переход по ссылке «go:screen»;
 *   icon(name, size)      — значок для «:name:», null — показать как текст;
 *   directive(node)       — узел для «::name arg», null — пропустить;
 *   heading(node, block)  — узнать о каждом заголовке (оглавление).
 */
export function renderMarkdown(tree, hooks = {}) {
  const root = el('div', 'md');
  for (const b of tree) {
    const n = block(b, hooks);
    if (n) root.appendChild(n);
  }
  return root;
}

function block(b, hooks) {
  switch (b.t) {
    case 'h': {
      const h = el('h' + b.level, 'md-h');
      appendInline(h, b.inl, hooks);
      hooks.heading?.(h, b);
      return h;
    }
    case 'p': {
      const p = el('p');
      appendInline(p, b.inl, hooks);
      return p;
    }
    case 'hr': return el('hr');
    case 'code': {
      const pre = el('pre', 'md-code');
      if (b.lang) pre.dataset.lang = b.lang;
      pre.appendChild(el('code', '', b.text));
      return pre;
    }
    case 'quote': {
      const q = el('blockquote');
      for (const c of b.blocks) q.appendChild(block(c, hooks));
      return q;
    }
    case 'callout': {
      const [label, icon] = CALLOUTS[b.kind];
      const box = el('aside', `md-callout md-callout--${b.kind}`);
      const head = el('div', 'md-callout-head');
      const mark = hooks.icon?.(icon, 18);
      if (mark) head.appendChild(mark);
      const title = el('b');
      if (b.title) appendInline(title, b.title, hooks); else title.textContent = label;
      head.appendChild(title);
      box.appendChild(head);
      for (const c of b.blocks) box.appendChild(block(c, hooks));
      return box;
    }
    case 'ul':
    case 'ol': {
      const list = el(b.t, 'md-list');
      if (b.t === 'ol' && b.start !== 1) list.start = b.start;
      if (b.items.some((it) => it.check !== null)) list.classList.add('md-list--tasks');
      for (const it of b.items) list.appendChild(item(it, hooks));
      return list;
    }
    case 'table': {
      /* Обёртка прокручивается вбок: широкая таблица на телефоне не должна
         раздвигать всю страницу. */
      const wrap = el('div', 'md-table');
      const t = el('table');
      const tr = el('tr');
      b.head.forEach((c, k) => tr.appendChild(cell('th', c, b.align[k], hooks)));
      t.appendChild(el('thead')).appendChild(tr);
      const body = el('tbody');
      for (const r of b.rows) {
        const row = el('tr');
        r.forEach((c, k) => row.appendChild(cell('td', c, b.align[k], hooks)));
        body.appendChild(row);
      }
      t.appendChild(body);
      wrap.appendChild(t);
      return wrap;
    }
    case 'dir': return hooks.directive?.(b) || null;
    default: return null;
  }
}

function cell(tag, inl, align, hooks) {
  const c = el(tag);
  if (align) c.style.textAlign = align;
  appendInline(c, inl, hooks);
  return c;
}

function item(it, hooks) {
  const li = el('li');
  if (it.check !== null) {
    li.className = 'md-task' + (it.check ? ' is-done' : '');
    li.appendChild(el('span', 'md-check', it.check ? '✓' : ''));
  }
  /* Пункт из одного абзаца — «плотный» список: без <p> и его отступов. */
  const [first, ...rest] = it.blocks;
  if (first?.t === 'p') {
    const span = el('span', 'md-li');
    appendInline(span, first.inl, hooks);
    li.appendChild(span);
  } else if (first) li.appendChild(block(first, hooks));
  for (const b of rest) {
    const n = block(b, hooks);
    if (n) li.appendChild(n);
  }
  return li;
}

const TAGS = { b: 'strong', i: 'em', s: 'del', mark: 'mark' };

function appendInline(parent, nodes, hooks) {
  for (const n of nodes) {
    if (n.t === 'text') { parent.appendChild(document.createTextNode(n.v)); continue; }
    if (n.t === 'br') { parent.appendChild(el('br')); continue; }
    if (n.t === 'code') { parent.appendChild(el('code', 'md-inline-code', n.v)); continue; }
    if (n.t === 'icon') {
      const icon = hooks.icon?.(n.name, 18);
      if (icon) { icon.classList.add('md-icon'); parent.appendChild(icon); } else parent.appendChild(document.createTextNode(`:${n.name}:`));
      continue;
    }
    if (TAGS[n.t]) {
      const e = el(TAGS[n.t]);
      appendInline(e, n.c, hooks);
      parent.appendChild(e);
      continue;
    }
    if (n.t === 'a') { parent.appendChild(link(n, hooks)); continue; }
  }
}

function link(n, hooks) {
  if (n.href.startsWith('go:') && hooks.go) {
    const b = el('button', 'md-go');
    b.type = 'button';
    appendInline(b, n.c, hooks);
    b.onclick = () => hooks.go(n.href.slice(3));
    return b;
  }
  if (!SAFE_HREF.test(n.href)) {
    const span = el('span');
    appendInline(span, n.c, hooks);
    return span;
  }
  const a = el('a', 'md-link');
  a.href = n.href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  if (n.title) a.title = n.title;
  appendInline(a, n.c, hooks);
  return a;
}
