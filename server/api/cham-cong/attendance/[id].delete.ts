import { prisma } from '../../../utils/prisma';
import { requireStrictAdmin } from '../../../utils/auth';

export default defineEventHandler(async (event) => {
  await requireStrictAdmin(event);
  const id = getRouterParam(event, 'id');
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Thiếu ID chấm công.' });

  await prisma.attendance.delete({
    where: { id },
  });

  return { success: true, message: 'Đã xóa bản ghi chấm công!' };
});
