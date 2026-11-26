// 追加のライブラリなしで Excel（.xlsx）を作る
// .xlsx は XML ファイルをまとめた ZIP。圧縮はせずに格納する。

import { CATS, MIN_PEOPLE } from './stats.js';

const encoder = new TextEncoder();

// ---------- ZIP ----------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
// [値, バイト数] の並びをリトルエンディアンで書く
function pack(fields) {
  const out = new Uint8Array(fields.reduce((n, [, size]) => n + size, 0));
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [value, size] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return out;
}
function concat(chunks) {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
function zip(files) {
  const body = [], directory = [];
  let offset = 0;
  const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
  for (const [name, content] of files) {
    const nameBytes = encoder.encode(name), data = encoder.encode(content), crc = crc32(data);
    const common = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [DATE, 2], [crc, 4], [data.length, 4], [data.length, 4], [nameBytes.length, 2], [0, 2]];
    const local = concat([pack([[0x04034b50, 4], ...common]), nameBytes, data]);
    directory.push(concat([pack([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), nameBytes]));
    body.push(local);
    offset += local.length;
  }
  const central = concat(directory);
  const end = pack([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [central.length, 4], [offset, 4], [0, 2]]);
  return concat([...body, central, end]);
}

// ---------- シート ----------
const escapeXml = (value) => String(value)
  .toWellFormed()
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
  .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// styles.xml の cellXfs の番号
const STYLE = { header: 1, date: 2, decimal: 3, wrap: 4, center: 5 };

const columnName = (i) => (i >= 26 ? columnName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

// 文字は必ず「文字列」として書くので、= で始まる回答も数式にはならない
function cell(value, ref) {
  const { v, s = 0 } = value !== null && typeof value === 'object' ? value : { v: value };
  const style = s ? ` s="${s}"` : '';
  if (v === null || v === undefined || v === '') return `<c r="${ref}"${style}/>`;
  if (typeof v === 'number') return `<c r="${ref}"${style}><v>${v}</v></c>`;
  return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${escapeXml(v)}</t></is></c>`;
}

function sheetXml({ widths, rows }) {
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const data = rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(v, columnName(c) + (r + 1))).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${cols}</cols><sheetData>${data}</sheetData></worksheet>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy/mm/dd"/><numFmt numFmtId="165" formatCode="0.00"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="游ゴシック"/></font><font><b/><sz val="11"/><name val="游ゴシック"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF1A6"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function workbook(sheets) {
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TYPE}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ]);
}

// ---------- このアプリの出力内容 ----------
// Excel の日付は 1899-12-30 からの日数
const excelDate = (day) => ({ v: (Date.parse(`${day}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400e3, s: STYLE.date });

const averageCell = ({ count, average }) =>
  average !== null ? { v: average, s: STYLE.decimal } : { v: count ? '—' : '', s: STYLE.center };

export function buildReport(stats, voices) {
  const head = (labels) => labels.map((v) => ({ v, s: STYLE.header }));
  const line = (label, d) => [label, d.people, ...CATS.map(({ id }) => averageCell(d.items[id])), ...CATS.map(({ id }) => d.items[id].count), d.voices];
  const header = ['日付', '回答数', ...CATS.map((c) => `${c.name} 平均`), ...CATS.map((c) => `${c.name} 回答数`), 'コメント件数'];

  // 日付の古い順に並べると、そのままグラフにしやすい
  const daily = [head(header), ...[...stats.days].reverse().map((d) => line(excelDate(d.day), d))];

  return workbook([
    { name: '日ごと集計', widths: header.map((_, i) => (i === 0 ? 14 : i === header.length - 1 ? 14 : 13)), rows: daily },
    // 合計は別シートにして、日ごとの表を並べ替えやグラフに使いやすくする
    {
      name: '期間全体',
      widths: header.map((_, i) => (i === 0 ? 14 : 13)),
      rows: [head(['期間', ...header.slice(1)]), line('期間全体', stats.total), [], [`平均は1〜5。回答が${MIN_PEOPLE}件未満の平均は「—」にしています。`]],
    },
    {
      name: 'コメント',
      widths: [14, 18, 48, 48],
      rows: [
        head(['日付', 'ニックネーム', 'どんな時に幸せを感じますか？', 'ひと息つきたい時に行きたい場所']),
        ...voices.map((v) => [excelDate(v.day), ...[v.nickname, v.happy, v.place].map((t) => ({ v: t, s: STYLE.wrap }))]),
      ],
    },
  ]);
}
