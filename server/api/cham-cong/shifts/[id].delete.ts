import { prisma } from '../../../utils/prisma';
import { requireStrictAdmin } from '../../../utils/auth';

export default defineEventHandler(async (event) => {
  // Chỉ tài khoản quyền Admin (trên giao diện, Cài Đặt Lương & Giờ chỉ Admin mở được).
  await requireStrictAdmin(event);
  const id = getRouterParam(event, 'id');
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Thiếu ID khung giờ.' });

  await prisma.workShift.delete({
    where: { id },
  });

  return { success: true, message: 'Đã xóa khung giờ làm việc!' };
});
