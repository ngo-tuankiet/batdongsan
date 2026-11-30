// Dùng chung cho nút "Viết 5 tin AI": đọc / lưu các bản tin AI đã viết của từng căn (bảng AiPostDraft).
// Nếu máy chủ chưa tạo bảng (chưa chạy `npx prisma db push`) thì không lưu được nhưng vẫn viết tin bình thường.
import type { H3Event } from 'h3';
import { prisma } from './prisma';

export const TIN_AI_KEEP = 10;

export type TinAiDraft = {
  id: string;
  mode: string;
  variants: any[];
  model: string | null;
  quyHoach: string | null;
  quyHoachDate: string | null;
  createdBy: string | null;
  createdAt: Date;
};

// Mã tài khoản trong phiên đăng nhập (token đã được requireAdminAuth kiểm tra trước đó).
export function tokenUser(event: H3Event): string {
  const auth = getHeader(event, 'authorization');
  const token = getCookie(event, 'bds_admin_token') || (auth?.startsWith('Bearer ') ? auth.substring(7) : '') || getHeader(event, 'x-admin-token') || '';
  try {
    return Buffer.from(token, 'base64url').toString('utf-8').split(':')[0].slice(0, 60);
  } catch {
    return '';
  }
}

function parseDraft(r: any): TinAiDraft {
  let variants: any[] = [];
  try {
    const v = JSON.parse(r.variants || '[]');
    variants = Array.isArray(v) ? v : [];
  } catch {
    variants = [];
  }
  return { ...r, variants };
}

export async function listDrafts(propertyId: string, mode: string, take = TIN_AI_KEEP): Promise<TinAiDraft[]> {
  try {
    const rows = await prisma.aiPostDraft.findMany({ where: { propertyId, mode }, orderBy: { createdAt: 'desc' }, take });
    return rows.map(parseDraft);
  } catch {
    return [];
  }
}

export async function getDraft(id: string): Promise<TinAiDraft | null> {
  try {
    const r = await prisma.aiPostDraft.findUnique({ where: { id } });
    return r ? parseDraft(r) : null;
  } catch {
    return null;
  }
}

export async function saveDraft(d: Omit<TinAiDraft, 'id' | 'createdAt'> & { propertyId: string }): Promise<{ id: string; createdAt: Date } | null> {
  try {
    const row = await prisma.aiPostDraft.create({
      data: {
        propertyId: d.propertyId,
        mode: d.mode,
        variants: JSON.stringify(d.variants),
        model: d.model,
        quyHoach: d.quyHoach,
        quyHoachDate: d.quyHoachDate,
        createdBy: d.createdBy,
      },
    });
    // Chỉ giữ TIN_AI_KEEP bản gần nhất của căn + loại tin này.
    const old = await prisma.aiPostDraft.findMany({
      where: { propertyId: d.propertyId, mode: d.mode },
      orderBy: { createdAt: 'desc' },
      skip: TIN_AI_KEEP,
      select: { id: true },
    });
    if (old.length) await prisma.aiPostDraft.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
    return { id: row.id, createdAt: row.createdAt };
  } catch (e: any) {
    console.warn('[viet-tin] Không lưu được bản tin AI (đã chạy `npx prisma db push` chưa?):', e?.message || e);
    return null;
  }
}
