function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface PrintReportSection {
  heading: string;
  headers: string[];
  rows: string[][];
}

export interface PrintReportOptions {
  title: string;
  institutionName: string;
  institutionLogoUrl?: string | null;
  preparedBy: string;
  dateRangeLabel?: string;
  summaryCards?: { label: string; value: string; sub?: string }[];
  sections: PrintReportSection[];
}

export function openPrintableReportTab(options: PrintReportOptions): boolean {
  const popup = window.open("", "_blank");
  if (!popup) {
    return false;
  }

  const origin = window.location.origin;
  const generatedAt = new Date().toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const summaryHtml =
    options.summaryCards && options.summaryCards.length > 0
      ? `<div class="summary-grid">${options.summaryCards
          .map(
            (card) => `
          <div class="summary-card">
            <div class="summary-label">${escapeHtml(card.label)}</div>
            <div class="summary-value">${escapeHtml(card.value)}</div>
            ${card.sub ? `<div class="summary-sub">${escapeHtml(card.sub)}</div>` : ""}
          </div>`
          )
          .join("")}</div>`
      : "";

  const sectionsHtml = options.sections
    .map(
      (section) => `
      <section class="report-section">
        <h2>${escapeHtml(section.heading)}</h2>
        <table>
          <thead>
            <tr>${section.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr>
          </thead>
          <tbody>
            ${
              section.rows.length > 0
                ? section.rows
                    .map(
                      (row) =>
                        `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`
                    )
                    .join("")
                : `<tr><td colspan="${section.headers.length}" class="empty">Kayıt bulunamadı.</td></tr>`
            }
          </tbody>
        </table>
      </section>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(options.title)} — Protokol360</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #10243A;
      background: #ffffff;
    }
    .toolbar {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      margin-bottom: 16px;
    }
    .btn {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #10243A;
      padding: 7px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-primary {
      background: #18243A;
      border-color: #18243A;
      color: #ffffff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand img {
      width: 60px;
      height: 60px;
    }
    .brand-title {
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .brand-title span { color: #16877F; }
    .brand-sub {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: #475569;
    }
    .brand-slogan {
      font-size: 12px;
      color: #64748b;
      margin-top: 2px;
    }
    .institution {
      margin-top: 10px;
      font-size: 15px;
      font-weight: 700;
      color: #10243A;
    }
    .meta {
      text-align: right;
      font-size: 12px;
      color: #475569;
      line-height: 1.5;
    }
    .meta-title {
      font-size: 15px;
      font-weight: 700;
      color: #10243A;
      margin-bottom: 4px;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .summary-card {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px;
      background: #f8fafc;
    }
    .summary-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      color: #475569;
    }
    .summary-value {
      font-size: 22px;
      font-weight: 800;
      margin-top: 4px;
    }
    .summary-sub {
      font-size: 11px;
      color: #64748b;
      margin-top: 4px;
    }
    .report-section { margin-top: 18px; }
    .report-section h2 {
      font-size: 14px;
      font-weight: 700;
      margin: 0 0 8px 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 7px 9px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #18243A;
      color: #ffffff;
      font-weight: 600;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    td.empty { text-align: center; color: #64748b; padding: 18px; }
    .footer {
      margin-top: 20px;
      border-top: 1px solid #e2e8f0;
      padding-top: 8px;
      font-size: 11px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 0; }
      .toolbar { display: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn btn-primary" onclick="window.print()">PDF Kaydet / Yazdır</button>
    <button class="btn" onclick="window.close()">Sekmeyi Kapat</button>
  </div>
  <div class="header">
    <div>
      <div class="brand">
        <img id="brand-logo" src="${origin}/logo/protokol360-mark.svg" alt="Protokol360" />
        <div>
          <div class="brand-title">Protokol<span>360</span></div>
          <div class="brand-sub">Kurumsal Yönetim Platformu</div>
          <div class="brand-slogan">Kurumun tüm akışı, tek merkezde.</div>
        </div>
      </div>
      <div class="institution" style="display:flex;align-items:center;gap:10px;">
        ${
          options.institutionLogoUrl
            ? `<img src="${escapeHtml(options.institutionLogoUrl)}" alt="" style="height:36px;width:auto;max-width:120px;object-fit:contain;" />`
            : ""
        }
        <span>${escapeHtml(options.institutionName)}</span>
      </div>
    </div>
    <div class="meta">
      <div class="meta-title">${escapeHtml(options.title)}</div>
      <div>Hazırlayan: ${escapeHtml(options.preparedBy)}</div>
      ${options.dateRangeLabel ? `<div>Dönem: ${escapeHtml(options.dateRangeLabel)}</div>` : ""}
      <div>Oluşturulma: ${escapeHtml(generatedAt)}</div>
    </div>
  </div>
  ${summaryHtml}
  ${sectionsHtml}
  <div class="footer">
    <span>Protokol360, bir Sistemia Yazılım Teknolojileri ürünüdür.</span>
    <span>${escapeHtml(options.institutionName)}</span>
  </div>
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return true;
}
