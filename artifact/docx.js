// 인터뷰·FGD 기록을 Word 문서(.docx)로 만든다. 외부 라이브러리 없이 XML 을 직접 쓰고 zip 으로 묶는다.
// 쓰는 법: makeDocx([{ s: "Title", text: "…" }, { s: "Ja", text: "…" }, { table: [["직업", [{ text: "…" }]]] }]) → Uint8Array
// 그림: { image: { key, bytes(JPEG Uint8Array), w, h(픽셀) }, alt } — JPEG 만 받는다(Word 가 WebP 를 못 읽는 판이 있어 호출하는 쪽에서 바꿔 온다).
// 서체는 이름만 지정한다(Pretendard). 문서를 여는 PC 에 그 서체가 없으면 Word 가 다른 서체로 바꿔 보여 준다.
"use strict";

(function () {
  const INK = "1B1B1F", MUTED = "6E6E78", ACCENT = "6D4FC2", LINE = "DCDCE3", TINT = "F4F1FB";
  const FONT = "Pretendard", FONT_JA = "Pretendard JP";

  // XML 에 넣을 수 없는 제어 문자를 빼고 & < > 를 바꾼다. 줄바꿈은 Word 의 줄바꿈으로.
  const esc = (v) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const text = (v) => esc(v).split(/\r?\n/).map((line) => `<w:t xml:space="preserve">${line}</w:t>`).join("<w:br/>");

  /** 글 한 토막. ja: 일본어 서체, b: 굵게, color·size(pt): 그 토막만 바꿀 때.
   *  한국어 문장에 섞인 한자·가나는 따로 떼어 일본어 서체로 쓴다(Pretendard 에 한자가 없어 Word 가 명조로 바꿔 넣기 때문). */
  const CJK = /([\u3005-\u3007\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF]+)/;
  const run = (r) => (r.ja ? [r] : String(r.text == null ? "" : r.text).split(CJK).map((t, i) => ({ ...r, text: t, ja: i % 2 === 1 })).filter((x) => x.text)).map(oneRun).join("");
  function oneRun(r) {
    const props = (r.ja ? `<w:rFonts w:ascii="${FONT_JA}" w:hAnsi="${FONT_JA}" w:eastAsia="${FONT_JA}"/>` : "")
      + (r.b ? "<w:b/>" : "") + (r.color ? `<w:color w:val="${r.color}"/>` : "") + (r.size ? `<w:sz w:val="${r.size * 2}"/>` : "")
      + (r.ja ? '<w:lang w:eastAsia="ja-JP"/>' : "");
    return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}${text(r.text)}</w:r>`;
  }
  const para = (b) => `<w:p><w:pPr><w:pStyle w:val="${b.s || "Normal"}"/>${b.keep ? "<w:keepNext/>" : ""}</w:pPr>${(b.runs || [{ text: b.text, ja: b.ja }]).map(run).join("")}</w:p>`;

  /** 그림 한 장. 폭은 10.5cm, 높이는 8.5cm 를 넘지 않게 줄인다. 단위는 EMU(1cm = 360000). */
  function picture(b, rid, n) {
    const k = Math.min(3780000 / b.image.w, 3060000 / b.image.h, 9525), cx = Math.round(b.image.w * k), cy = Math.round(b.image.h * k);
    return `<w:p><w:pPr><w:pStyle w:val="Pic"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${esc(b.alt).replace(/"/g, "&quot;")}"/>`
      + `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">`
      + `<pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
      + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  }

  /** 2칸 표: [라벨, 블록들]. 폭은 twip(1/20pt) 단위, A4 본문 폭 9638. */
  function table(rows) {
    const cell = (w, fill, inner) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ""}</w:tcPr>${inner}</w:tc>`;
    const edge = (n) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="${LINE}"/>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(edge).join("")}</w:tblBorders>`
      + `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar></w:tblPr>`
      + `<w:tblGrid><w:gridCol w:w="1900"/><w:gridCol w:w="7738"/></w:tblGrid>`
      + rows.map(([label, blocks]) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(1900, TINT, para({ s: "Label", text: label }))}${cell(7738, "", blocks.map((b) => para({ s: "Cell", ...b })).join(""))}</w:tr>`).join("")
      + `</w:tbl><w:p><w:pPr><w:pStyle w:val="Gap"/></w:pPr></w:p>`;
  }

  // 문단 모양. size 는 pt, before/after 는 pt, line 은 글자 크기에 대한 줄 높이 배수.
  const STYLES = [
    ["Normal", { size: 10.5, line: 1.5, after: 4 }],
    ["Title", { size: 22, b: true, line: 1.25, after: 4 }],
    ["Meta", { size: 9.5, color: MUTED, line: 1.4, after: 2 }],
    ["Note", { size: 9, color: MUTED, line: 1.45, before: 8, after: 4, fill: "F5F5F7", pad: true }],
    ["H1", { size: 14, b: true, line: 1.3, before: 24, after: 8, rule: true, keep: true }],
    ["H2", { size: 11.5, b: true, color: ACCENT, line: 1.3, before: 14, after: 6, keep: true }],
    ["Name", { size: 13, b: true, line: 1.3, before: 12, after: 2, keep: true }],
    ["Who", { size: 9.5, b: true, line: 1.3, before: 10, after: 2, keep: true }],
    ["Ask", { size: 10.5, line: 1.6, before: 12, after: 2, fill: TINT, pad: true }],
    ["Ja", { size: 10.5, line: 1.7, after: 2 }],
    ["Ko", { size: 9.5, color: MUTED, line: 1.5, after: 4 }],
    ["Label", { size: 9, color: MUTED, line: 1.35, after: 0 }],
    ["Cell", { size: 10, line: 1.6, after: 0 }],
    ["Gap", { size: 4, line: 1, after: 0 }],
    ["Pic", { size: 10.5, line: 1, before: 4, after: 6, auto: true }], // 그림 문단은 줄 높이를 고정하면 잘린다
  ];
  const styleXml = ([id, o]) => `<w:style w:type="paragraph" w:styleId="${id}"${id === "Normal" ? ' w:default="1"' : ""}><w:name w:val="${id}"/>${id === "Normal" ? "" : '<w:basedOn w:val="Normal"/>'}<w:pPr>`
    + (o.keep ? "<w:keepNext/>" : "")
    + (o.rule ? `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${INK}"/></w:pBdr>` : "")
    + (o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : "")
    + `<w:spacing w:before="${(o.before || 0) * 20}" w:after="${(o.after || 0) * 20}" w:line="${o.auto ? 240 : Math.round(o.size * o.line * 20)}" w:lineRule="${o.auto ? "auto" : "exact"}"/>`
    + (o.pad ? '<w:ind w:left="120" w:right="120"/>' : "")
    + `</w:pPr><w:rPr>${o.b ? "<w:b/>" : ""}<w:color w:val="${o.color || INK}"/><w:sz w:val="${o.size * 2}"/></w:rPr></w:style>`;

  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const fontXml = (name, alt) => `<w:font w:name="${name}"><w:altName w:val="${alt}"/><w:charset w:val="${name === FONT ? "81" : "80"}"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font>`;

  function parts(blocks) {
    const media = new Map(); // 그림 key → { rid, bytes }. 같은 그림은 한 번만 넣는다
    let shapes = 0;
    const body = blocks.map((b) => {
      if (b.table) return table(b.table);
      if (!b.image) return para(b);
      if (!media.has(b.image.key)) media.set(b.image.key, { rid: `rId${media.size + 10}`, bytes: b.image.bytes });
      return picture(b, media.get(b.image.key).rid, ++shapes);
    }).join("");
    const pics = [...media.values()];
    return {
      "[Content_Types].xml": `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/>`
        + `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>`
        + `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>`
        + `<Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/></Types>`,
      "_rels/.rels": `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
      "word/_rels/document.xml.rels": `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/fontTable" Target="fontTable.xml"/>${pics.map((m) => `<Relationship Id="${m.rid}" Type="${REL}/image" Target="media/${m.rid}.jpg"/>`).join("")}</Relationships>`,
      ...Object.fromEntries(pics.map((m) => [`word/media/${m.rid}.jpg`, m.bytes])),
      "word/fontTable.xml": `${HEAD}<w:fonts ${NS}>${fontXml(FONT, "Malgun Gothic")}${fontXml(FONT_JA, "Yu Gothic")}</w:fonts>`,
      "word/styles.xml": `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:eastAsia="${FONT}" w:cs="${FONT}"/><w:lang w:val="en-US" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:autoSpaceDE w:val="0"/><w:autoSpaceDN w:val="0"/></w:pPr></w:pPrDefault></w:docDefaults>${STYLES.map(styleXml).join("")}</w:styles>`,
      "word/document.xml": `${HEAD}<w:document ${NS}><w:body>${body}`
        + `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1134" w:bottom="1418" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    };
  }

  // ── zip (압축 없이 묶기만 한다. 글은 수백 KB 를 넘지 않고, 그림은 이미 압축된 JPEG 이다) ──
  const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (bytes) => { let c = 0xFFFFFFFF; for (const b of bytes) c = CRC[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), chunks = [], central = [];
    let offset = 0;
    const push = (arr, bytes) => { arr.push(bytes); return bytes.length; };
    const header = (sig, fields) => { // fields: [값, 바이트 수] 를 little-endian 으로 이어 붙인다
      const out = new Uint8Array(4 + fields.reduce((n, f) => n + f[1], 0)), view = new DataView(out.buffer);
      view.setUint32(0, sig, true);
      let at = 4;
      for (const [v, n] of fields) { n === 2 ? view.setUint16(at, v, true) : view.setUint32(at, v, true); at += n; }
      return out;
    };
    for (const [name, content] of Object.entries(files)) {
      const n = enc.encode(name), data = typeof content === "string" ? enc.encode(content) : content, crc = crc32(data);
      const common = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [data.length, 4], [data.length, 4], [n.length, 2], [0, 2]];
      central.push(header(0x02014B50, [[20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), n);
      offset += push(chunks, header(0x04034B50, common)) + push(chunks, n) + push(chunks, data);
    }
    const size = central.reduce((n, c) => n + c.length, 0), count = central.length / 2;
    const all = [...chunks, ...central, header(0x06054B50, [[0, 2], [0, 2], [count, 2], [count, 2], [size, 4], [offset, 4], [0, 2]])];
    const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of all) { out.set(c, at); at += c.length; }
    return out;
  }

  globalThis.makeDocx = Object.assign((blocks) => zip(parts(blocks)), { MUTED, ACCENT });
})();
