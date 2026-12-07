import { prisma } from '../../utils/prisma';
import { getAuthActor } from '../../utils/auth';

export default defineEventHandler(async (event) => {
  // Phải đăng nhập (tài khoản bị khóa hoặc đã xóa cũng không dùng được).
  await getAuthActor(event);
  return await prisma.leaveRequest.findMany({
    include: {
      agent: {
        select: {
          id: true,
          code: true,
          name: true,
          role: true,
          avatar: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
});
