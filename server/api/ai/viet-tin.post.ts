// POST /api/ai/viet-tin — AI (Gemini) viết 5 phương án tin đăng cho một căn trong kho Bến Thành Land.
// - Chỉ tài khoản đã đăng nhập trang Quản Trị gọi được (requireAdminAuth).
// - Khóa Gemini nằm ở biến môi trường GEMINI_API_KEY trên máy chủ (file .env), không gửi xuống trình duyệt.
// - Thông tin căn lấy từ cơ sở dữ liệu theo mã căn (không lấy từ trình duyệt), số nhà được che trước khi gửi AI.
// - Viết xong tự kiểm tra (độ dài từng trang, số nhà, số điện thoại, từ tuyệt đối, giá, quy hoạch); lỗi thì nhờ AI sửa 1 lần.
// - Chưa có khóa: khi chạy thử trên máy (npm run dev) trả 5 tin mẫu để thử giao diện; máy chủ thật báo cần cài khóa.
// - Viết xong tự lưu (bảng AiPostDraft, giữ 10 bản/căn); viết lại thì AI được xem các bản trước để viết khác đi.
import { prisma } from '../../utils/prisma';
import { requireAdminAuth } from '../../utils/auth';
import { listDrafts, saveDraft, tokenUser } from '../../utils/tin-ai';

const MODELS = [process.env.GEMINI_MODEL, 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
  .filter((m, i, a): m is string => !!m && a.indexOf(m) === i);
const RETRY_NEXT = [404, 429, 500, 503];
const CALL_TIMEOUT_MS = 45000;
const LIMIT_PER_HOUR = 40;
const hits = new Map<string, { n: number; reset: number }>();

const BANNED = /tốt nhất|rẻ nhất|duy nhất|số\s*1(?!\d)|số một|nhất quận|nhất khu vực/i;
const PHONE = /(?:\+?84|0)\d(?:[\s.\-]?\d){7,9}/;
const QH_RX = /quy\s*hoạch|lộ\s*giới|giải\s*t[ỏo]a/i;
const ALL_CAPS_LINE = /^(?=.*\p{Lu}.*\p{Lu})[^\p{Ll}]+$/u;
// Số viết bằng chữ trước đơn vị đo / số tầng phòng (vd "bốn mươi mét vuông", "Một Trệt hai Lầu", "ba phòng ngủ").
const SPELLED_NUMBER = /(?<!\p{L})(?:một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|mươi)\s+(?:mét|m²|m2|trệt|lầu|tầng|phòng|vệ\s*sinh|wc|tỷ|triệu)(?!\p{L})/iu;

type Variant = { huong: string; tieu_de: string; mo_ta: string; tieu_de_ngan: string; mo_ta_ngan: string; issues?: string[] };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Số nhà: số đứng trước tên đường viết hoa trong địa chỉ (vd "205 Tôn Thất Hiệp", "Hẻm 86 Âu Cơ", "71/3 Trần Văn Giáp").
function houseNumbers(text: string): string[] {
  const out = new Set<string>();
  for (const m of String(text || '').matchAll(/(?:^|[\s,(])(?:số\s*)?(\d+[A-Za-z]?(?:\/\d+[A-Za-z]?)*)\s+(\p{Lu}\p{L}*)/gu)) {
    if (/^(tầng|lầu|phòng|pn|wc|m)$/i.test(m[2])) continue;
    if (/^\d+m$/i.test(m[1])) continue; // "Hẻm nhựa 6m Âu Cơ": 6m là bề rộng hẻm, không phải số nhà
    out.add(m[1]);
  }
  return [...out];
}

const hideNumbers = (text: string, nums: string[]) =>
  nums.reduce((s, n) => s.replace(new RegExp(`(^|[\\s,(])(?:số\\s*)?${esc(n)}\\s+(?=\\p{Lu})`, 'gu'), '$1'), String(text || ''));

const leaksNumber = (text: string, nums: string[]) =>
  nums.some((n) => new RegExp(`(?<![\\d/.,])${esc(n)}(?![\\d/]|[.,]\\d|\\s*(?:m²|m2|m\\b|tỷ|triệu|tr\\b|tầng|lầu|phòng|pn|wc|%|năm|tháng|km))`, 'iu').test(text));

function featuresOf(f: unknown): string[] {
  try {
    const list = typeof f === 'string' ? JSON.parse(f) : f;
    return Array.isArray(list) ? list.map(String).filter(Boolean).slice(0, 15) : [];
  } catch {
    return [];
  }
}

function priceForms(price: string): string[] {
  const n = (String(price || '').match(/\d+(?:[.,]\d+)?/) || [''])[0];
  return n ? [...new Set([n.replace(',', '.'), n.replace('.', ',')])] : [];
}

// Tiếng Việt có dấu thường có khoảng 20–30% chữ cái mang dấu; dưới 6% coi như AI viết không dấu.
const ACCENTED = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/giu;
function missingAccents(s: string): boolean {
  const letters = (s.match(/\p{L}/gu) || []).length;
  if (letters < 20) return false;
  return (s.match(ACCENTED) || []).length / letters < 0.06;
}

function checkVariant(v: Variant, ctx: { nums: string[]; prices: string[]; hasQh: boolean }): string[] {
  const issues: string[] = [];
  const t = v.tieu_de.length, d = v.mo_ta.length, ts = v.tieu_de_ngan.length, ds = v.mo_ta_ngan.length;
  if (t < 30 || t > 99) issues.push(`Tiêu đề dài ${t} ký tự (cần 30–99)`);
  if (d > 3000) issues.push(`Mô tả dài ${d} ký tự (tối đa 3000)`);
  if (ts < 20 || ts > 70) issues.push(`Tiêu đề ngắn (Mogi) dài ${ts} ký tự (tối đa 70)`);
  if (ds > 1000) issues.push(`Mô tả ngắn (Mogi) dài ${ds} ký tự (tối đa 1000)`);
  const all = [v.tieu_de, v.mo_ta, v.tieu_de_ngan, v.mo_ta_ngan].join('\n');
  if (leaksNumber(all, ctx.nums)) issues.push('Có lộ số nhà');
  if (PHONE.test(all)) issues.push('Có số điện thoại');
  if (BANNED.test(all)) issues.push('Có từ tuyệt đối (tốt nhất, rẻ nhất, duy nhất, số 1…)');
  if (!ctx.hasQh && QH_RX.test(all)) issues.push('Có nhắc quy hoạch/lộ giới nhưng chưa tra quy hoạch');
  if (ctx.prices.length && !ctx.prices.some((p) => v.mo_ta.includes(p))) issues.push('Mô tả chưa ghi giá');
  if (ctx.prices.length && !ctx.prices.some((p) => v.mo_ta_ngan.includes(p))) issues.push('Mô tả ngắn chưa ghi giá');
  if (v.mo_ta_ngan.split('\n').some((l) => ALL_CAPS_LINE.test(l.trim()))) issues.push('Mô tả ngắn có dòng viết hoa toàn bộ (Mogi không cho)');
  if (SPELLED_NUMBER.test(all)) issues.push('Có số viết bằng chữ (vd "bốn mươi mét vuông"), nên ghi chữ số như 40 m²');
  const noAccent = ([['Tiêu đề', v.tieu_de], ['Mô tả', v.mo_ta], ['Tiêu đề ngắn', v.tieu_de_ngan], ['Mô tả ngắn', v.mo_ta_ngan]] as const)
    .filter(([, s]) => missingAccents(s)).map(([name]) => name);
  if (noAccent.length) issues.push(`${noAccent.join(', ')} thiếu dấu tiếng Việt`);
  return issues;
}

async function callGemini(prompt: string, key: string, temperature = 0.85): Promise<{ data: any; model: string }> {
  let lastErr = '';
  for (const model of MODELS) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), CALL_TIMEOUT_MS);
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature },
        }),
        signal: ctl.signal,
      });
      if (!r.ok) {
        lastErr = `${model}: HTTP ${r.status}`;
        if (RETRY_NEXT.includes(r.status)) continue;
        throw createError({ statusCode: 502, message: `Gemini báo lỗi (${r.status}). Kiểm tra khóa GEMINI_API_KEY.` });
      }
      const j: any = await r.json();
      const text = (j?.candidates?.[0]?.content?.parts || []).map((p: any) => p?.text || '').join('').trim();
      const clean = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
      return { data: JSON.parse(clean), model };
    } catch (e: any) {
      if (e?.statusCode) throw e;
      lastErr = `${model}: ${e?.name === 'AbortError' ? 'quá thời gian' : e?.message || 'lỗi'}`;
    } finally {
      clearTimeout(timer);
    }
  }
  throw createError({ statusCode: 503, message: `AI đang bận hoặc hết lượt, thử lại sau vài phút. (${lastErr})` });
}

function mockVariants(f: Record<string, any>): Variant[] {
  const loai = f.nhu_cau === 'cho thuê' ? 'Cho thuê' : 'Bán';
  const noi = [f.khu_vuc, f.phuong].filter(Boolean).join(', ');
  const huongs = ['Tổng quan, pháp lý', 'Gia đình, an cư', 'Kinh doanh, dòng tiền', 'Tiềm năng, đầu tư', 'Dọn vào ngay'];
  return huongs.map((huong, i) => ({
    huong,
    tieu_de: `${loai} nhà ${f.dien_tich || ''} ${noi} giá ${f.gia} - phương án ${i + 1}`.replace(/\s+/g, ' ').slice(0, 95),
    mo_ta: `[TIN MẪU - chưa cài khóa Gemini]\n\n${loai.toUpperCase()} NHÀ ${String(noi).toUpperCase()}\n\n- Diện tích: ${f.dien_tich || 'đang cập nhật'}\n- Kết cấu: ${f.ket_cau || 'đang cập nhật'}\n- Hướng viết: ${huong}\n\nGiá ${f.gia}, thương lượng trực tiếp.`,
    tieu_de_ngan: `${loai} nhà ${noi}`.slice(0, 66),
    mo_ta_ngan: `Tin mẫu (chưa cài khóa Gemini). ${loai} nhà ${noi}, diện tích ${f.dien_tich || 'đang cập nhật'}. Giá ${f.gia}.`,
  }));
}

// AI đôi khi trả mảng trực tiếp, hoặc đặt tên khác ("phuongAn", "variants"…), hoặc lồng thêm 1 lớp: tìm mảng phương án đầu tiên.
function variantList(data: any, depth = 0): any[] {
  if (Array.isArray(data)) {
    if (data.length && typeof data[0] === 'object' && !Array.isArray(data[0])) return data;
    return [];
  }
  if (!data || typeof data !== 'object' || depth > 2) return [];
  if (Array.isArray(data.phuong_an)) return data.phuong_an;
  for (const v of Object.values(data)) {
    const found = variantList(v, depth + 1);
    if (found.length) return found;
  }
  return [];
}

function buildPrompt(f: Record<string, any>, nums: string[], rent: boolean, previous: string[] = []): string {
  const huongs = rent
    ? '(1) tổng quan căn nhà, (2) gia đình thuê ở, (3) thuê làm mặt bằng kinh doanh, (4) thuê làm văn phòng/công ty, (5) giá tốt, vào ở/khai thác ngay'
    : '(1) tổng quan và pháp lý, (2) gia đình an cư, (3) kinh doanh và dòng tiền, (4) tiềm năng và đầu tư, (5) dọn vào ở ngay';
  return `Bạn là chuyên viên viết tin đăng bất động sản tại TP.HCM. Viết 5 phương án tin ${rent ? 'CHO THUÊ' : 'BÁN'} cho căn nhà trong THÔNG TIN NHÀ, mỗi phương án nhấn một hướng khác nhau: ${huongs}.
QUY TẮC:
1. Chỉ dùng thông tin trong THÔNG TIN NHÀ. Không bịa tiện ích, khoảng cách, pháp lý, nội thất.
2. KHÔNG ghi số nhà${nums.length ? ` (${nums.join(', ')})` : ''}, không số hẻm dạng 12/3, không số điện thoại, không đường link, không tên chủ nhà.
3. Không dùng từ tuyệt đối: tốt nhất, rẻ nhất, duy nhất, số 1, nhất quận, nhất khu vực.
4. CẢ 5 phương án đều ghi giá ${f.gia} đúng con số (vd "${rent ? 'Giá thuê' : 'Giá chào'} ${f.gia}"), ở câu kết hoặc mục riêng, cả trong mo_ta và mo_ta_ngan.
5. Quy hoạch: ${f.quy_hoach ? 'chỉ ghi đúng nội dung mục quy_hoach, kèm cụm "theo cổng thông tin quy hoạch TP.HCM, tra ngày …", không thêm nhận xét.' : 'THÔNG TIN NHÀ không có quy hoạch nên KHÔNG viết gì về quy hoạch, lộ giới, giải tỏa.'}
6. tieu_de: 40–95 ký tự, tiếng Việt CÓ DẤU (vd "Cho thuê nhà phố mặt tiền…", không viết "Cho thue nha pho"); không dùng ký tự đặc biệt ngoài dấu phẩy, chấm, gạch ngang; có loại nhà, tên đường và phường.
7. mo_ta: tối đa 2500 ký tự; chia mục ngắn có tiêu đề viết hoa (VỊ TRÍ, THÔNG TIN NHÀ, ${rent ? 'ĐIỀU KIỆN THUÊ nếu có, ' : 'PHÁP LÝ, '}TIỆN ÍCH nếu có), các ý gạch đầu dòng.
8. tieu_de_ngan: 40–66 ký tự; mo_ta_ngan: tối đa 850 ký tự. Cả hai viết kiểu câu bình thường có dấu: viết hoa chữ đầu câu và tên riêng (tên đường, phường, quận), không dòng nào viết hoa toàn bộ, không ký tự đặc biệt, không viết tắt (dùng cho Mogi).
9. Tiếng Việt CÓ DẤU đầy đủ ở MỌI trường, chuẩn chính tả, rõ ràng, giọng chuyên nghiệp, không phóng đại.
10. Mọi con số (diện tích, kích thước, bề rộng hẻm/đường, số trệt/lầu, số phòng, giá) ghi bằng CHỮ SỐ đúng như THÔNG TIN NHÀ (vd 40 m², 4m x 10m, hẻm 6m, 1 trệt 2 lầu, 3 phòng ngủ), KHÔNG viết số bằng chữ (không viết "bốn mươi mét vuông", "Một Trệt hai Lầu").${previous.length ? `
11. ĐÂY LÀ LẦN VIẾT LẠI. Các bản đã viết trước có tiêu đề / câu mở đầu dưới đây. Viết bản MỚI khác rõ: đổi tiêu đề, đổi câu mở đầu, đổi thứ tự ý và cách diễn đạt; vẫn đúng thông tin và quy tắc trên. KHÔNG lặp lại nguyên câu nào:
${previous.map((s) => `- ${s}`).join('\n')}` : ''}
THÔNG TIN NHÀ (JSON):
${JSON.stringify(f, null, 1)}
Trả về DUY NHẤT JSON: {"phuong_an":[{"huong":"...","tieu_de":"...","mo_ta":"...","tieu_de_ngan":"...","mo_ta_ngan":"..."}]}`;
}

export default defineEventHandler(async (event) => {
  requireAdminAuth(event);

  const ip = getRequestIP(event, { xForwardedFor: true }) || 'unknown';
  const now = Date.now();
  const rec = hits.get(ip);
  if (rec && now < rec.reset && rec.n >= LIMIT_PER_HOUR) {
    throw createError({ statusCode: 429, message: 'Đã viết quá nhiều lần trong 1 giờ, thử lại sau.' });
  }
  hits.set(ip, rec && now < rec.reset ? { n: rec.n + 1, reset: rec.reset } : { n: 1, reset: now + 3600000 });

  const body = await readBody(event);
  const id = String(body?.propertyId || '').slice(0, 80);
  const p: any = id ? await prisma.property.findUnique({ where: { id } }) : null;
  if (!p) throw createError({ statusCode: 404, message: 'Không tìm thấy căn này.' });

  const rentPrice = String(p.rentPrice || '').trim();
  const rent = p.categoryId === 'cho-thue' || (body?.mode === 'thue' && !!rentPrice);
  const gia = p.categoryId === 'cho-thue' ? p.price : rent ? rentPrice : p.price;

  const qhText = String(body?.quyHoach || '').trim().slice(0, 1000);
  const qhDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.quyHoachDate || '')) ? String(body.quyHoachDate) : new Date().toISOString().slice(0, 10);
  const qhDateVn = qhDate.split('-').reverse().join('/');

  const nums = houseNumbers([p.location, p.title].join(' , '));
  const facts: Record<string, any> = {
    nhu_cau: rent ? 'cho thuê' : 'bán',
    loai_nha: p.categoryId === 'du-an' ? 'căn hộ / sản phẩm dự án' : 'nhà phố',
    tieu_de_goc: hideNumbers(p.title, nums),
    khu_vuc: hideNumbers(p.location, nums),
    phuong: p.ward,
    tinh: p.province,
    gia,
    dien_tich: p.area,
    kich_thuoc: p.dimensions,
    ket_cau: p.structure,
    phong_ngu: p.bedrooms || undefined,
    wc: p.bathrooms || undefined,
    huong: p.direction,
    phap_ly: rent ? undefined : p.legal,
    dong_tien_thue: rent ? undefined : p.rentIncome,
    dac_diem: featuresOf(p.features),
    mo_ta_goc: hideNumbers(String(p.description || '').slice(0, 3000), nums),
    quy_hoach: qhText ? `${qhText} (theo cổng thông tin quy hoạch TP.HCM, tra ngày ${qhDateVn})` : undefined,
  };
  Object.keys(facts).forEach((k) => {
    const v = facts[k];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) delete facts[k];
  });

  const ctx = { nums, prices: priceForms(gia), hasQh: !!qhText };
  const key = String(process.env.GEMINI_API_KEY || '').trim();

  if (!key) {
    if (process.env.NODE_ENV === 'production') {
      throw createError({ statusCode: 503, message: 'Máy chủ chưa cài khóa AI (GEMINI_API_KEY trong file .env).' });
    }
    const variants = mockVariants(facts).map((v) => ({ ...v, issues: checkVariant(v, ctx) }));
    return { variants, model: 'tin mẫu', mock: true, rent };
  }

  // Các bản đã lưu trước đó: đưa tiêu đề + câu mở đầu cho AI để bản mới viết khác đi.
  const mode = rent ? 'thue' : 'ban';
  const firstLine = (s: string) =>
    String(s || '').split('\n').map((l) => l.replace(/^[-•*\s]+/, '').trim()).find((l) => l.length > 25 && !ALL_CAPS_LINE.test(l)) || '';
  const previous = (await listDrafts(p.id, mode, 2))
    .flatMap((d) => d.variants.flatMap((v: any) => [v?.tieu_de, firstLine(v?.mo_ta).slice(0, 140)]))
    .filter((s: any): s is string => !!s && typeof s === 'string')
    .slice(0, 20);

  const started = Date.now();
  const first = await callGemini(buildPrompt(facts, nums, rent, previous), key, previous.length ? 0.95 : 0.85);
  const arr = variantList(first.data);
  if (arr.length < 5) {
    const shape = Array.isArray(first.data) ? `mảng ${first.data.length}` : `khóa: ${Object.keys(first.data || {}).join(', ')}`;
    throw createError({ statusCode: 502, message: `AI trả về chưa đủ 5 phương án (${arr.length}), bấm Viết lại.${process.env.NODE_ENV === 'production' ? '' : ` [${shape}]`}` });
  }
  const clean = (s: unknown) => String(s || '').replace(/\r\n/g, '\n').trim();
  const variants: Variant[] = arr.slice(0, 5).map((v: any) => ({
    huong: clean(v.huong),
    tieu_de: clean(v.tieu_de),
    mo_ta: clean(v.mo_ta),
    tieu_de_ngan: clean(v.tieu_de_ngan),
    mo_ta_ngan: clean(v.mo_ta_ngan),
  }));

  let bad = variants.map((v, i) => ({ i, v, issues: checkVariant(v, ctx) })).filter((b) => b.issues.length);
  let model = first.model;
  // Nhờ AI sửa 1 lần các phương án chưa đạt (bỏ qua nếu đã gần hết thời gian chờ của máy chủ).
  if (bad.length && Date.now() - started < 30000) {
    try {
      const fixPrompt = `Sửa các phương án tin đăng nhà đất sau cho đạt quy định. Viết tiếng Việt CÓ DẤU đầy đủ ở mọi phần. Mọi con số ghi bằng chữ số (40 m², 1 trệt 2 lầu, 3 phòng ngủ), không viết số bằng chữ. Tiêu đề 40–95 ký tự; mô tả tối đa 2500 ký tự; tiêu đề ngắn 40–66 ký tự; mô tả ngắn tối đa 850 ký tự, chữ thường có dấu, không dòng nào viết hoa toàn bộ. Không số nhà${nums.length ? ` (${nums.join(', ')})` : ''}, không số điện thoại, không từ tuyệt đối. Cả mô tả và mô tả ngắn phải ghi giá ${gia}. ${ctx.hasQh ? '' : 'Không viết gì về quy hoạch, lộ giới.'} Giữ nguyên ý và thông số.

${bad.map((b) => `PHƯƠNG ÁN ${b.i + 1} — lỗi: ${b.issues.join('; ')}\nTIÊU ĐỀ: ${b.v.tieu_de}\nMÔ TẢ:\n${b.v.mo_ta}\nTIÊU ĐỀ NGẮN: ${b.v.tieu_de_ngan}\nMÔ TẢ NGẮN:\n${b.v.mo_ta_ngan}`).join('\n\n')}

Trả về DUY NHẤT JSON: {"phuong_an":[{"so":1,"tieu_de":"...","mo_ta":"...","tieu_de_ngan":"...","mo_ta_ngan":"..."}]}`;
      const fix = await callGemini(fixPrompt, key);
      model = fix.model;
      for (const x of variantList(fix.data)) {
        const v = variants[Number(x?.so) - 1];
        if (!v) continue;
        (['tieu_de', 'mo_ta', 'tieu_de_ngan', 'mo_ta_ngan'] as const).forEach((k) => {
          if (x[k]) v[k] = clean(x[k]);
        });
      }
    } catch {
      // giữ bản đầu, báo lỗi còn lại cho nhân viên sửa tay
    }
  }

  const finalVariants = variants.map((v) => ({ ...v, issues: checkVariant(v, ctx) }));
  const saved = await saveDraft({
    propertyId: p.id,
    mode,
    variants: finalVariants,
    model,
    quyHoach: qhText || null,
    quyHoachDate: qhText ? qhDate : null,
    createdBy: tokenUser(event) || null,
  });

  return {
    variants: finalVariants,
    model,
    mock: false,
    rent,
    savedId: saved?.id || null,
    savedAt: saved?.createdAt || null,
    rewrite: previous.length > 0,
  };
});
