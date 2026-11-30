// Tạo sẵn danh mục "Cho Thuê" (id: cho-thue) khi máy chủ khởi động, để đăng được căn loại Cho Thuê
// (bảng Property có khóa ngoại tới bảng Category). Đã có thì giữ nguyên, không sửa gì.
import { prisma } from '../utils/prisma';

export default defineNitroPlugin(async () => {
  try {
    await prisma.category.upsert({
      where: { id: 'cho-thue' },
      update: {},
      create: { id: 'cho-thue', name: 'Cho Thuê', description: 'Nhà nguyên căn, mặt bằng kinh doanh cho thuê' },
    });
  } catch (e) {
    console.error('[danh-muc-cho-thue] Không tạo được danh mục Cho Thuê:', e);
  }
});
