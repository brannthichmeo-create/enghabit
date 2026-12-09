/**
 * Chuẩn hoá văn bản tiếng Việt/Anh để so khớp: chữ thường, bỏ dấu, `đ` → `d`, mọi ký tự
 * không phải chữ/số thành khoảng trắng.
 *
 * Bỏ dấu vì người học gõ không dấu rất thường ("tu vung", "on tap") — so khớp có dấu thì
 * nửa số câu hỏi trượt khỏi mọi tài liệu.
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokenize(text: string): string[] {
  const normalized = normalizeText(text);
  return normalized ? normalized.split(' ') : [];
}

/**
 * Từ chức năng (đã bỏ dấu) — gần như câu hỏi nào cũng có, nên trùng chúng không chứng tỏ
 * tài liệu liên quan. "Thời tiết hôm nay" trùng "hôm nay" với nửa kho tài liệu.
 */
const STOPWORDS = new Set(
  (
    'la va cua co khong cho voi thi ma nhu nao gi sao the vay hay hoac de duoc bi o tai trong ngoai tren duoi ' +
    'toi minh ban em anh chi no ho chung ta cac nhung mot hai mot so rat qua lam hom nay ngay mai qua roi chua ' +
    'da dang se can muon biet hoi giup xin voi nhe a oi bao nhieu khi nao dau cai nay kia ' +
    'a an is are am was were be to of in on at for and or what how why when where which who does did'
  ).split(' '),
);

/** Từ mang nội dung của câu hỏi (bỏ từ chức năng, bỏ trùng). */
export function contentTerms(text: string): string[] {
  return [...new Set(tokenize(text).filter((t) => t.length > 1 && !STOPWORDS.has(t)))];
}

/**
 * Từ đơn + cặp từ liền nhau. Tiếng Việt là ngôn ngữ đơn âm tiết: "học" và "tập" đứng
 * riêng gần như vô nghĩa, "học tập" mới mang nghĩa — cặp từ giữ lại phần nghĩa đó.
 */
export function termsWithBigrams(text: string): string[] {
  const tokens = tokenize(text);
  const terms = [...tokens];
  for (let i = 0; i + 1 < tokens.length; i++) terms.push(`${tokens[i]}_${tokens[i + 1]}`);
  return terms;
}
