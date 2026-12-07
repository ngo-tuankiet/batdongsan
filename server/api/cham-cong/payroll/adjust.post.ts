import { defineEventHandler, readBody, createError } from 'h3';
import { prisma } from '../../../utils/prisma';
import { getAuthActor } from '../../../utils/auth';

export default defineEventHandler(async (event) => {
  // Chỉ Admin và Quản Lý (trên giao diện, chỉ 2 quyền này thấy nút điều chỉnh).
  const actor = await getAuthActor(event);
  if (actor.role !== 'admin' && actor.role !== 'manager') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden', message: 'Chỉ Admin hoặc Quản Lý mới có quyền thực hiện chức năng này!' });
  }
  const body = await readBody(event);
  const { month, userId, tripAllowance, otherAllowance, note } = body;

  if (!month || !userId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Thiếu tháng hoặc mã nhân viên để điều chỉnh lương.',
    });
  }

  const record = await prisma.payrollAdjustment.upsert({
    where: {
      month_userId: {
        month,
        userId,
      },
    },
    update: {
      tripAllowance: tripAllowance !== undefined && tripAllowance !== '' && tripAllowance !== null ? Number(tripAllowance) : null,
      otherAllowance: otherAllowance !== undefined && otherAllowance !== '' && otherAllowance !== null ? Number(otherAllowance) : null,
      note: note || '',
    },
    create: {
      month,
      userId,
      tripAllowance: tripAllowance !== undefined && tripAllowance !== '' && tripAllowance !== null ? Number(tripAllowance) : null,
      otherAllowance: otherAllowance !== undefined && otherAllowance !== '' && otherAllowance !== null ? Number(otherAllowance) : null,
      note: note || '',
    },
  });

  return {
    success: true,
    message: 'Đã cập nhật chi phí công tác & chi phí khác thành công!',
    adjustment: record,
  };
});
