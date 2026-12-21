/**
 * HTML aus dem CRM (z. B. E-Mail-Texte) sicher darstellen: nur Text-Formatierung,
 * keine Skripte, Styles, Bilder, Formulare oder Event-Handler; Links öffnen im neuen Tab.
 */
const ALLOWED = new Set([
  'p', 'br', 'div', 'span', 'b', 'strong', 'i', 'em', 'u', 's', 'small', 'sub', 'sup', 'blockquote', 'pre', 'code', 'hr',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'font', 'center',
]);
const DROP = new Set(['script', 'style', 'head', 'title', 'meta', 'link', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'select', 'textarea', 'svg', 'math', 'img', 'video', 'audio', 'template', 'noscript', 'base']);

export const looksLikeHtml = (s: string) => /<\/?[a-z][\s\S]*?>/i.test(s);

export function sanitizeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const clean = (node: Element) => {
    for (const child of [...node.children]) {
      const tag = child.tagName.toLowerCase();
      if (DROP.has(tag)) { child.remove(); continue; }
      clean(child);
      if (!ALLOWED.has(tag)) { child.replaceWith(...child.childNodes); continue; }
      for (const attr of [...child.attributes]) {
        const keep = (tag === 'a' && attr.name === 'href' && /^(https?:|mailto:|tel:)/i.test(attr.value.trim())) || ((tag === 'td' || tag === 'th') && (attr.name === 'colspan' || attr.name === 'rowspan'));
        if (!keep) child.removeAttribute(attr.name);
      }
      if (tag === 'a') { child.setAttribute('target', '_blank'); child.setAttribute('rel', 'noopener noreferrer'); }
    }
  };
  clean(doc.body);
  // Kommentare (z. B. Outlook-Conditional-Comments) entfernen
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT);
  const comments: Node[] = [];
  while (walker.nextNode()) comments.push(walker.currentNode);
  comments.forEach((c) => c.parentNode?.removeChild(c));
  return doc.body.innerHTML.trim();
}
