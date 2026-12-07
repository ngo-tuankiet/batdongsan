import { prisma } from '../utils/prisma';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { generateAdminToken, laGiaTriDaLo, soSanhAnToan } from '../utils/auth';

const LEGACY_SALT = 'bds_benthanh_secure_salt_2026';

// Mật khẩu tài khoản "admin" chỉ lấy từ biến môi trường ADMIN_PASSWORD (file .env), không còn mật khẩu ghi sẵn trong code.
// Chưa đặt hoặc là giá trị đã lộ: tắt đăng nhập "admin" bằng mật khẩu này. Tài khoản nhân sự vẫn đăng nhập bình thường.
let daCanhBaoMatKhauAdmin = false;
function layMatKhauAdmin(): string {
  const mk = process.env.ADMIN_PASSWORD || '';
  if (mk && !laGiaTriDaLo(mk)) return mk;
  if (!daCanhBaoMatKhauAdmin) {
    daCanhBaoMatKhauAdmin = true;
    console.warn(
      '[bao-mat] ADMIN_PASSWORD chưa đặt hoặc là giá trị mẫu/đã lộ, nên tài khoản "admin" không đăng nhập được bằng mật khẩu chung. ' +
      'Hãy đặt ADMIN_PASSWORD mới trong .env rồi khởi động lại web.'
    );
  }
  return '';
}

export function hashPassword(pwd: string): string {
  return bcrypt.hashSync(pwd, 10);
}

function verifyPassword(pwd: string, stored?: string | null): boolean {
  if (!stored) return false;
  // 1. Kiểm tra định dạng chuẩn Bcrypt
  if (stored.startsWith('$2a$') || stored.startsWith('$2b$') || stored.startsWith('$2y$')) {
    try {
      return bcrypt.compareSync(pwd, stored);
    } catch {
      return false;
    }
  }

  // 2. Tương thích ngược: Kiểm tra mã hash PBKDF2 cũ
  const legacyHash = crypto.pbkdf2Sync(pwd, LEGACY_SALT, 10000, 64, 'sha512').toString('hex');
  if (stored === legacyHash) {
    return true;
  }

  // 3. Tương thích ngược: Mật khẩu chưa hash (dữ liệu ban đầu)
  if (stored === pwd) {
    return true;
  }

  return false;
}

export const AuthController = {
  async login(body: { username?: string; password?: string }) {
    const rawUsername = (body.username || '').trim();
    const password = body.password || '';

    if (!password) {
      throw createError({ statusCode: 400, message: 'Vui lòng nhập mật khẩu!' });
    }

    const username = rawUsername || 'admin';
    // 1. KIỂM TRA TÀI KHOẢN ADMIN MẶC ĐỊNH (chỉ bằng ADMIN_PASSWORD trong .env)
    if (username.toLowerCase() === 'admin') {
      const envAdminPass = layMatKhauAdmin();
      const isSuperAdminPass = !!envAdminPass && soSanhAnToan(password, envAdminPass);

      if (isSuperAdminPass) {
        return {
          success: true,
          user: {
            id: 'admin',
            code: 'AD001',
            username: 'admin',
            name: 'Ban Quản Trị Sàn',
            role: 'admin',
            avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
            status: 'active',
          },
          token: generateAdminToken('admin'),
        };
      }
    }

    // 2. TÌM TRONG DANH SÁCH NHÂN SỰ / CHUYÊN VIÊN (AGENT)
    const agent = await prisma.agent.findFirst({
      where: {
        OR: [
          { username: username },
          { code: username },
          { phone: username },
          { id: username },
        ],
      },
    });

    if (agent) {
      // KIỂM TRA TRẠNG THÁI KHÓA TÀI KHOẢN
      if (agent.status === 'locked') {
        throw createError({ 
          statusCode: 403, 
          message: `Tài khoản "${agent.name}" (${agent.code || agent.username}) đã bị KHÓA. Vui lòng liên hệ Admin để được hỗ trợ!` 
        });
      }

      // KIỂM TRA MẬT KHẨU BẰNG BCRYPT
      const isAgentValid = verifyPassword(password, agent.password);

      if (!isAgentValid) {
        throw createError({ 
          statusCode: 401, 
          message: 'Tài khoản hoặc mật khẩu không chính xác! Vui lòng kiểm tra lại.' 
        });
      }

      // Tự động nâng cấp mật khẩu cũ sang Bcrypt nếu chưa mã hóa
      if (agent.password && !agent.password.startsWith('$2')) {
        prisma.agent.update({
          where: { id: agent.id },
          data: { password: hashPassword(password) },
        }).catch(() => {});
      }

      return {
        success: true,
        user: {
          id: agent.id,
          code: agent.code || agent.id,
          username: agent.username || agent.code || agent.id,
          name: agent.name,
          role: agent.userRole || 'user',
          avatar: agent.avatar,
          officeId: agent.officeId,
          departmentId: agent.departmentId,
          phone: agent.phone,
          status: agent.status || 'active',
        },
        token: generateAdminToken(agent.id),
      };
    }

    // 3. TÌM TRONG BẢNG USER CŨ (DỰ PHÒNG)
    const user = await prisma.user.findFirst({
      where: { username },
    });

    // Bảng User cũ được tạo bằng prisma/seed.js hoặc scratch/update_admin_pass.cjs với mật khẩu công khai trong repo,
    // và đăng nhập ở đây được quyền Admin, nên chặn các mật khẩu đã lộ.
    const userPassOk = !!user && verifyPassword(password, user.password);
    if (userPassOk && laGiaTriDaLo(password)) {
      console.warn(`[bao-mat] Đã chặn đăng nhập tài khoản cũ "${user!.username}" (bảng User) bằng mật khẩu đã lộ trong repo.`);
    }

    if (user && userPassOk && !laGiaTriDaLo(password)) {
      if (user.password && !user.password.startsWith('$2')) {
        prisma.user.update({
          where: { id: user.id },
          data: { password: hashPassword(password) },
        }).catch(() => {});
      }

      return {
        success: true,
        user: {
          id: String(user.id),
          username: user.username,
          name: 'Quản Trị Viên',
          role: user.role || 'admin',
          status: 'active',
        },
        token: generateAdminToken('admin'),
      };
    }

    throw createError({ 
      statusCode: 401, 
      message: 'Tài khoản hoặc mật khẩu không chính xác! Vui lòng kiểm tra lại.' 
    });
  },
};
