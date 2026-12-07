import { prisma } from './prisma';

// CA LÀM DÙNG ĐỂ XÉT ĐI TRỄ KHI CHẤM CÔNG.
// Phòng ban được tích ở 2 ca trở lên thì chấm công 2 buổi.
// Ví dụ Ban Chứng Khoán: sáng vào 09:30, chiều vào 14:00. Mỗi buổi xét trễ riêng, vẫn tính 1 ngày công.

export interface CaLam {
  id?: string;
  name: string;
  workStart: string; // "09:30"
  workEnd: string; // "12:00"
  lateGraceMinutes: number;
}

// "09:30" hoặc "09:30:15" → số phút trong ngày
export const doiPhut = (hhmm?: string | null) => {
  if (!hhmm) return NaN;
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + (m || 0);
};

// Danh sách ca của 1 nhân viên, xếp theo giờ vào. Thứ tự ưu tiên giữ như cũ:
// 1. Ca chọn tay (shiftId / shiftName).
// 2. Các ca có tích phòng ban của nhân viên.
// 3. Ca "Mặc định".
// 4. Cài đặt chung.
export async function layCaCuaNhanVien(user: { departmentId?: string | null } | null, body: any = {}): Promise<CaLam[]> {
  const settings = await prisma.salarySetting.findUnique({ where: { id: 'default' } });
  const chung: CaLam = {
    name: body?.shiftName || 'Ca Chuẩn',
    workStart: settings?.workStart || '09:30',
    workEnd: settings?.workEnd || '12:00',
    lateGraceMinutes: settings?.lateGraceMinutes || 15,
  };

  let list: any[] = [];
  if (body?.shiftId) {
    const s = await prisma.workShift.findUnique({ where: { id: body.shiftId } });
    if (s) list = [s];
  } else if (body?.shiftName) {
    const s = await prisma.workShift.findFirst({ where: { name: body.shiftName } });
    if (s) list = [s];
  }

  const deptId = user?.departmentId;
  if (!list.length && deptId) {
    const all = await prisma.workShift.findMany();
    list = all.filter((s: any) => s.departmentIds && s.departmentIds.split(',').includes(deptId));
    if (!list.length) {
      const macDinh = all.find((s: any) => s.isDefault);
      if (macDinh) list = [macDinh];
    }
  }

  if (!list.length) return [chung];
  return list
    .map((s: any) => ({
      id: s.id,
      name: s.name,
      workStart: s.workStart || chung.workStart,
      workEnd: s.workEnd || '',
      lateGraceMinutes: s.lateGraceMinutes ?? chung.lateGraceMinutes,
    }))
    .sort((a, b) => doiPhut(a.workStart) - doiPhut(b.workStart));
}

// Chọn ca ứng với giờ chấm. Có 2 ca thì lấy mốc giữa giờ ra ca trước và giờ vào ca sau:
// chấm từ mốc đó trở đi tính là ca sau. Ví dụ ca sáng ra 12:00, ca chiều vào 14:00 thì mốc là 13:00.
export function chonCa(list: CaLam[], hhmm?: string | null): CaLam {
  let ca = list[0];
  const t = doiPhut(hhmm);
  if (isNaN(t)) return ca;
  for (let i = 1; i < list.length; i++) {
    const truoc = list[i - 1];
    const vao = doiPhut(list[i].workStart);
    const ra = doiPhut(truoc.workEnd);
    const moc = !isNaN(ra) && ra < vao ? (ra + vao) / 2 : (doiPhut(truoc.workStart) + vao) / 2;
    if (t >= moc) ca = list[i];
    else break;
  }
  return ca;
}

// Trễ khi giờ chấm quá giờ vào + số phút cho phép. Số phút trễ tính từ giờ vào.
export function tinhTre(ca: CaLam, hhmm?: string | null) {
  const t = doiPhut(hhmm);
  const vao = doiPhut(ca.workStart);
  if (isNaN(t) || isNaN(vao)) return { isLate: false, lateMinutes: 0 };
  if (t > vao + (Number(ca.lateGraceMinutes) || 0)) return { isLate: true, lateMinutes: t - vao };
  return { isLate: false, lateMinutes: 0 };
}
