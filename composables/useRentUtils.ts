// Tiện ích giá thuê cho trang Cho Thuê và căn "vừa bán vừa cho thuê".

// Đọc giá thuê theo triệu/tháng từ chữ: "15 triệu/tháng" → 15, "15tr" → 15, "1,2 tỷ/tháng" → 1200, "15" → 15.
// Không đọc được thì dùng số dự phòng (Giá số): dưới 1 thì coi là tỷ (0.015 → 15 triệu).
export const parseRentMillion = (text?: string | null, raw?: number | null): number => {
  const s = String(text || '').toLowerCase().replace(',', '.');
  const m = s.match(/(\d+(?:\.\d+)?)\s*(tỷ|ty|triệu|trieu|tr)/);
  if (m) return /^(tỷ|ty)$/.test(m[2]) ? parseFloat(m[1]) * 1000 : parseFloat(m[1]);
  const n = parseFloat(s);
  if (!Number.isNaN(n) && n > 0) return n;
  const r = Number(raw) || 0;
  return r > 0 && r < 1 ? r * 1000 : r;
};

// Căn vừa bán vừa cho thuê: có ghi Giá cho thuê và không phải loại Cho Thuê.
export const isSaleAndRent = (p: any): boolean =>
  !!p && p.categoryId !== 'cho-thue' && !!String(p.rentPrice || '').trim();

// Giá thuê theo tháng (triệu) của một căn: căn Cho Thuê lấy từ Giá; căn vừa bán vừa cho thuê lấy từ Giá cho thuê.
export const monthlyRentMillion = (p: any): number =>
  isSaleAndRent(p) ? parseRentMillion(p.rentPrice) : parseRentMillion(p.price, p.priceRaw);

// Lợi suất cho thuê ước tính (%/năm) = giá thuê × 12 ÷ giá bán. Giá bán lấy từ "Giá số" (tỷ). Trả về chuỗi "2,8" hoặc "".
export const rentYieldPercent = (p: any): string => {
  if (!isSaleAndRent(p)) return '';
  const rent = parseRentMillion(p.rentPrice);
  const sale = (Number(p.priceRaw) || 0) * 1000;
  if (!(rent > 0 && sale > 0)) return '';
  return ((rent * 12) / sale * 100).toFixed(1).replace('.', ',');
};
