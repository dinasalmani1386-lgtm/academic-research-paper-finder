import ExcelJS from 'exceljs';
import type { ArticleLanguage, ArticleType, SearchRecord } from '../shared/types.ts';
import { sanitizeCsvCell, sanitizePublicUrl } from './security.ts';

const TYPE_LABEL_FA: Record<ArticleType, string> = {
  journal: 'پژوهشی (ژورنالی)',
  review: 'مروری',
  conference: 'کنفرانسی',
  case_study: 'مطالعه موردی',
  preprint: 'پیش‌چاپ (Preprint)',
  other: 'سایر',
};

const LANG_LABEL_FA: Record<ArticleLanguage, string> = {
  fa: 'فارسی',
  en: 'انگلیسی',
  other: 'سایر',
};

export async function generateExcelBuffer(record: SearchRecord): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'پژوهش‌یار';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('مقالات مرتبط', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 4 }],
  });

  // Top summary metadata
  sheet.mergeCells('A1:K1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = `نتایج جست‌وجوی هوشمند مقالات: ${record.topicTitle}`;
  titleCell.font = { name: 'Vazirmatn', size: 13, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'right', vertical: 'middle' };
  sheet.getRow(1).height = 28;

  sheet.mergeCells('A2:K2');
  const metaCell = sheet.getCell('A2');
  metaCell.value = `تعداد مقالات تأییدشده: ${record.articles.length} | تاریخ اجرا: ${new Date(record.createdAt).toLocaleString('fa-IR')} | منابع: ${record.domains.join('، ')}`;
  metaCell.font = { name: 'Vazirmatn', size: 10, color: { argb: 'FF475569' } };
  metaCell.alignment = { horizontal: 'right', vertical: 'middle' };
  sheet.getRow(2).height = 20;

  sheet.getRow(3).height = 8;

  const headers = [
    'ردیف',
    'عنوان کامل مقاله',
    'نویسندگان',
    'سال انتشار',
    'منبع / پایگاه',
    'نشریه / کنفرانس',
    'نوع مقاله',
    'زبان',
    'وضعیت بررسی محتوا',
    'لینک صفحه مقاله',
    'لینک مستقیم PDF',
  ];

  const headerRow = sheet.getRow(4);
  headerRow.values = headers;
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Vazirmatn', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
    cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  const colWidths = [8, 48, 30, 12, 22, 26, 18, 12, 26, 36, 36];
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  record.articles.forEach((article, index) => {
    const rowIdx = index + 5;
    const row = sheet.getRow(rowIdx);
    const safeArticleUrl = sanitizePublicUrl(article.articleUrl);
    const safePdfUrl = sanitizePublicUrl(article.pdfUrl);

    row.values = [
      index + 1,
      article.title,
      article.authors.length > 0 ? article.authors.join('، ') : 'نامشخص',
      article.year ?? 'نامشخص',
      article.sources.map((s) => s.name).join('، '),
      article.venue ?? '—',
      TYPE_LABEL_FA[article.articleType] ?? 'سایر',
      LANG_LABEL_FA[article.language] ?? 'سایر',
      article.analysisBasis === 'full_text' ? 'بررسی‌شده بر اساس متن کامل' : 'بررسی‌شده بر اساس چکیده',
      safeArticleUrl ?? '',
      safePdfUrl ?? 'ندارد',
    ];

    row.height = 24;
    const fillHex = index % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';

    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Vazirmatn', size: 10, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillHex } };
      cell.alignment = { horizontal: colNumber === 1 || colNumber === 4 ? 'center' : 'right', vertical: 'middle', wrapText: true };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });

    if (safeArticleUrl) {
      const linkCell = row.getCell(10);
      linkCell.value = { text: safeArticleUrl, hyperlink: safeArticleUrl };
      linkCell.font = { name: 'Vazirmatn', size: 9, color: { argb: 'FF1D4ED8' }, underline: true };
    }
    if (safePdfUrl) {
      const pdfCell = row.getCell(11);
      pdfCell.value = { text: safePdfUrl, hyperlink: safePdfUrl };
      pdfCell.font = { name: 'Vazirmatn', size: 9, color: { argb: 'FF1D4ED8' }, underline: true };
    }
  });

  // Second sheet for Qualitative Analysis Rationale & Search Details
  const detailSheet = workbook.addWorksheet('توضیحات تحلیلی و منابع', {
    views: [{ rightToLeft: true }],
  });
  detailSheet.columns = [
    { header: 'عنوان مقاله', width: 44 },
    { header: 'دلیل ارتباط علمی محتوا', width: 64 },
    { header: 'بخش‌های بررسی‌شده', width: 32 },
    { header: 'DOI', width: 26 },
  ];
  detailSheet.getRow(1).eachCell((cell) => {
    cell.font = { name: 'Vazirmatn', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
    cell.alignment = { horizontal: 'right', vertical: 'middle' };
  });
  for (const article of record.articles) {
    detailSheet.addRow([
      article.title,
      article.relevanceReasonFa,
      article.extractedSections.length > 0 ? article.extractedSections.join('، ') : 'چکیده',
      article.doi ?? 'نامشخص',
    ]);
  }

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

export function generateCsvString(record: SearchRecord): string {
  const headers = [
    'ردیف',
    'عنوان کامل مقاله',
    'نویسندگان',
    'سال انتشار',
    'DOI',
    'منبع',
    'نشریه یا کنفرانس',
    'نوع مقاله',
    'زبان',
    'وضعیت بررسی محتوا',
    'دلیل ارتباط علمی',
    'لینک صفحه مقاله',
    'لینک مستقیم PDF',
  ];

  const escapeCsv = (val: string | number | null | undefined): string => {
    const safe = sanitizeCsvCell(val);
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const rows = record.articles.map((article, idx) => [
    idx + 1,
    article.title,
    article.authors.join('؛ '),
    article.year ?? '',
    article.doi ?? '',
    article.sources.map((s) => s.name).join('؛ '),
    article.venue ?? '',
    TYPE_LABEL_FA[article.articleType] ?? 'سایر',
    LANG_LABEL_FA[article.language] ?? 'سایر',
    article.analysisBasis === 'full_text' ? 'بررسی‌شده بر اساس متن کامل' : 'بررسی‌شده بر اساس چکیده',
    article.relevanceReasonFa,
    sanitizePublicUrl(article.articleUrl) ?? '',
    sanitizePublicUrl(article.pdfUrl) ?? '',
  ]);

  // UTF-8 BOM ensures Microsoft Excel on Windows displays Persian characters accurately
  const bom = '\uFEFF';
  return (
    bom +
    [headers, ...rows]
      .map((line) => line.map(escapeCsv).join(','))
      .join('\r\n')
  );
}
