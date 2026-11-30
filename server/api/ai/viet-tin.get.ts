// GET /api/ai/viet-tin?propertyId=…&mode=ban|thue — bản tin AI đã lưu mới nhất của căn + danh sách các bản trước (để chọn xem lại).
// GET /api/ai/viet-tin?id=… — mở đúng một bản đã lưu.
// Chỉ tài khoản đã đăng nhập (Quản Trị hoặc nhân viên) gọi được.
import { requireAdminAuth } from '../../utils/auth';
import { listDrafts, getDraft } from '../../utils/tin-ai';

export default defineEventHandler(async (event) => {
  requireAdminAuth(event);
  const q = getQuery(event);

  const pick = (d: any) =>
    d && { id: d.id, mode: d.mode, variants: d.variants, model: d.model, quyHoach: d.quyHoach, quyHoachDate: d.quyHoachDate, createdBy: d.createdBy, createdAt: d.createdAt };

  const id = String(q.id || '').slice(0, 40);
  if (id) {
    const d = await getDraft(id);
    if (!d) throw createError({ statusCode: 404, message: 'Không tìm thấy bản tin đã lưu.' });
    return { draft: pick(d) };
  }

  const propertyId = String(q.propertyId || '').slice(0, 80);
  const mode = q.mode === 'thue' ? 'thue' : 'ban';
  if (!propertyId) throw createError({ statusCode: 400, message: 'Thiếu mã căn.' });

  const all = await listDrafts(propertyId, mode);
  return {
    draft: pick(all[0]) || null,
    history: all.map((d) => ({ id: d.id, createdAt: d.createdAt, model: d.model, createdBy: d.createdBy })),
  };
});
