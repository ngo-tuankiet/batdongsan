import crypto from 'node:crypto';
import type { H3Event } from 'h3';
import { prisma } from './prisma';

// Mã băm sha256 của các giá trị đã công khai trong repo: mật khẩu và khóa từng ghi sẵn trong code cũ,
// prisma/seed.js, js/main.js và giá trị mẫu trong .env.example.
// Repo là công khai nên ai cũng biết các giá trị này: không được dùng làm mật khẩu Admin hay AUTH_SECRET.
const GIA_TRI_DA_LO = new Set([
  'bdae81a09a47d1da7cd1eb2e05e149168be65dfe21ef226ff46c05ca31ea31e4',
  '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
  '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92',
  '543521db4a405651427e8c5afa5db0f52db265df411d04b7d06b09404a0586df',
  '214043cb428ce9e13a294c84cdb9833de90af5f01391b672d88077f6ec82f8d5',
  '52682cd17c37e0338eddce42ee4392913f6187d8c3da0d6bee59f8da7d2e8a5b',
  '20ea761aaa6b876d34e49ed4d9881d231f7efb670474e8c0182bb846d8154e0d',
]);

export function laGiaTriDaLo(value: string): boolean {
  return GIA_TRI_DA_LO.has(crypto.createHash('sha256').update(String(value)).digest('hex'));
}

// So sánh 2 chuỗi trong thời gian không đổi, để không đoán dần được mật khẩu hay chữ ký qua thời gian phản hồi.
export function soSanhAnToan(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// Khóa ký mã đăng nhập chỉ lấy từ biến môi trường AUTH_SECRET (file .env), không còn khóa ghi sẵn trong code.
// Chưa đặt, quá ngắn hoặc là giá trị đã lộ: dùng khóa ngẫu nhiên. Web vẫn chạy và không ai tự tạo được mã đăng nhập,
// nhưng mọi người phải đăng nhập lại sau mỗi lần khởi động lại web.
function layAuthSecret(): string {
  const khoa = (process.env.AUTH_SECRET || '').trim();
  if (khoa.length >= 32 && !laGiaTriDaLo(khoa)) return khoa;
  console.warn(
    '[bao-mat] AUTH_SECRET chưa đặt, ngắn hơn 32 ký tự hoặc là giá trị mẫu/đã lộ. ' +
    'Web tạm dùng khóa ngẫu nhiên: mọi người phải đăng nhập lại sau mỗi lần khởi động lại web. ' +
    'Hãy đặt AUTH_SECRET mới (ít nhất 32 ký tự ngẫu nhiên) trong .env.'
  );
  return crypto.randomBytes(32).toString('hex');
}

const AUTH_SECRET = layAuthSecret();

export function generateAdminToken(payloadData: string = 'admin'): string {
  const timestamp = Date.now();
  const payload = `${payloadData}:${timestamp}`;
  const hmac = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('hex');
  return Buffer.from(`${payload}:${hmac}`).toString('base64url');
}

export function verifyAdminToken(token?: string | null): boolean {
  if (!token) return false;
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf-8');
    const parts = decoded.split(':');
    if (parts.length !== 3) return false;
    const [user, timestampStr, hmac] = parts;
    const payload = `${user}:${timestampStr}`;
    const expectedHmac = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('hex');
    if (!soSanhAnToan(hmac, expectedHmac)) return false;
    const timestamp = parseInt(timestampStr, 10);
    if (!Number.isFinite(timestamp)) return false;
    // Token valid for 30 days (Yêu cầu người dùng giữ nguyên 30 ngày)
    if (Date.now() - timestamp > 30 * 24 * 60 * 60 * 1000) return false;
    return true;
  } catch {
    return false;
  }
}

export function requireAdminAuth(event: H3Event) {
  const cookieToken = getCookie(event, 'bds_admin_token');
  const authHeader = getHeader(event, 'authorization');
  const customHeader = getHeader(event, 'x-admin-token');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
  const token = cookieToken || bearerToken || customHeader;

  if (!verifyAdminToken(token)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'Phiên làm việc đã hết hạn hoặc bạn không có quyền truy cập. Vui lòng đăng nhập quản trị!',
    });
  }
}

export async function getAuthActor(event: H3Event): Promise<{ id: string; role: string }> {
  const cookieToken = getCookie(event, 'bds_admin_token');
  const authHeader = getHeader(event, 'authorization');
  const customHeader = getHeader(event, 'x-admin-token');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
  const token = cookieToken || bearerToken || customHeader;

  if (!verifyAdminToken(token)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'Vui lòng đăng nhập để tiếp tục!',
    });
  }

  const decoded = Buffer.from(token!, 'base64url').toString('utf-8');
  const userId = decoded.split(':')[0] || '';
  if (userId === 'admin') {
    return { id: 'admin', role: 'admin' };
  }

  const agent = await prisma.agent.findUnique({
    where: { id: userId },
    select: { id: true, userRole: true, status: true },
  });
  if (!agent || agent.status === 'locked') {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: 'Tài khoản không hợp lệ hoặc đã bị khóa!' });
  }
  return { id: agent.id, role: agent.userRole || 'user' };
}

export async function requireStrictAdmin(event: H3Event) {
  const actor = await getAuthActor(event);
  if (actor.role !== 'admin') {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'Chỉ tài khoản Admin mới có quyền thực hiện chức năng này!',
    });
  }
  return actor;
}
