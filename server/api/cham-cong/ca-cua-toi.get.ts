import { prisma } from '../../utils/prisma';
import { layCaCuaNhanVien } from '../../utils/ca-lam';

// Ca làm của 1 nhân viên, để trang Chấm Công hiện đúng giờ vào chuẩn. Ban làm 2 buổi thì trả về 2 ca.
export default defineEventHandler(async (event) => {
  const userId = getQuery(event).userId as string | undefined;
  const user = userId
    ? await prisma.agent.findUnique({ where: { id: userId }, select: { departmentId: true } })
    : null;
  return { shifts: await layCaCuaNhanVien(user) };
});
