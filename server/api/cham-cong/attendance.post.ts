import { prisma } from '../../utils/prisma';
import { layCaCuaNhanVien, chonCa, tinhTre } from '../../utils/ca-lam';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  if (!body.userId) {
    throw createError({ statusCode: 400, statusMessage: 'Vui lòng chọn nhân viên.' });
  }

  // Phải đăng nhập. Nhân viên chỉ chấm công cho chính mình; Admin chấm công hộ được (mục Thống Kê Điểm Danh).
  // getAuthActor do Nuxt tự import từ server/utils/auth.ts.
  const nguoiCham = await getAuthActor(event).catch((err: any) => {
    // Mã đăng nhập quá 30 ngày, hoặc tài khoản bị khóa: báo rõ để nhân viên đăng nhập lại.
    if (err?.statusCode === 401) {
      throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: 'Phiên đăng nhập đã hết hạn hoặc tài khoản không còn dùng được. Vui lòng bấm Đăng xuất rồi đăng nhập lại để chấm công.' });
    }
    throw err;
  });
  if (nguoiCham.role !== 'admin' && nguoiCham.id !== body.userId) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden', message: 'Bạn chỉ được chấm công cho chính mình.' });
  }

  const user = await prisma.agent.findUnique({
    where: { id: body.userId },
  });

  if (!user) {
    throw createError({ statusCode: 404, statusMessage: 'Không tìm thấy nhân viên này.' });
  }

  const date = body.date || new Date().toISOString().slice(0, 10);

  // Check if attendance record already exists for this user and date
  let record = await prisma.attendance.findFirst({
    where: { userId: user.id, date },
  });

  // Ca làm của nhân viên. Ban làm 2 buổi thì có 2 ca, xếp theo giờ vào.
  const caList = await layCaCuaNhanVien(user, body);

  // Nút "Chấm công vào" của nhân viên (action = 'vao') không ghi đè giờ đã chấm.
  // Ban làm 2 buổi: đã chấm buổi sáng thì lần bấm buổi chiều được ghi vào giờ vào chiều.
  if (body.action === 'vao' && record?.checkIn) {
    const gio = body.checkIn || new Date().toTimeString().slice(0, 5);
    const caDau = chonCa(caList, record.checkIn);
    const caNay = chonCa(caList, gio);
    if (!record.isTrip && !record.checkIn2 && caList.indexOf(caNay) > caList.indexOf(caDau)) {
      const tre = tinhTre(caNay, gio);
      record = await prisma.attendance.update({
        where: { id: record.id },
        data: { checkIn2: gio, isLate2: tre.isLate, lateMinutes2: tre.lateMinutes },
      });
      return { success: true, record, buoiChieu: true, message: 'Đã chấm công vào buổi chiều!' };
    }
    const daCham = record.checkIn2 ? `${record.checkIn} và ${record.checkIn2}` : record.checkIn;
    return { success: true, record, daCham: true, message: `Hôm nay bạn đã chấm công vào lúc ${daCham} rồi.` };
  }

  // Calculate isLate if checkIn is provided
  const checkIn = body.checkIn || (record ? record.checkIn : new Date().toTimeString().slice(0, 5));
  const checkOut = body.checkOut !== undefined ? body.checkOut : (record ? record.checkOut : null);
  // Không gửi isTrip (ví dụ bấm "Chấm công ra") thì giữ nguyên ngày công tác đã báo
  const isTrip = body.isTrip !== undefined ? Boolean(body.isTrip) : Boolean(record?.isTrip);

  // Office & Shift check
  const officeId = body.officeId || user.officeId || 'VP1';
  let officeName = body.officeName;
  if (!officeName) {
    const off = await prisma.office.findUnique({ where: { id: officeId } });
    officeName = off ? off.name : officeId;
  }

  // Ca ứng với giờ vào (ban làm 2 buổi: chấm buổi nào xét theo ca buổi đó)
  const ca = chonCa(caList, checkIn);
  const activeShiftName = ca.name;

  let isLate = false;
  let lateMinutes = 0;
  if (!isTrip && checkIn) {
    ({ isLate, lateMinutes } = tinhTre(ca, checkIn));
  }

  // Giờ vào buổi chiều (ban làm 2 buổi). Ngày công tác thì không tính trễ.
  let checkIn2: string | null = record?.checkIn2 || null;
  if (typeof body.checkIn2 === 'string' && body.checkIn2) checkIn2 = body.checkIn2;
  let isLate2 = false;
  let lateMinutes2 = 0;
  if (!isTrip && checkIn2) {
    ({ isLate: isLate2, lateMinutes: lateMinutes2 } = tinhTre(chonCa(caList, checkIn2), checkIn2));
  }

  let status = body.status;
  if (!status) {
    if (isTrip) status = 'trip';
    else if (isLate) status = 'late';
    else status = 'present';
  }

  if (record) {
    record = await prisma.attendance.update({
      where: { id: record.id },
      data: {
        checkIn,
        checkOut,
        officeId,
        officeName,
        shiftName: activeShiftName,
        status,
        isLate,
        lateMinutes,
        checkIn2,
        isLate2,
        lateMinutes2,
        isTrip,
        tripReason: body.tripReason || record.tripReason,
        note: body.note !== undefined ? body.note : record.note,
      },
    });
  } else {
    record = await prisma.attendance.create({
      data: {
        userId: user.id,
        userName: user.name,
        userCode: user.code || user.id,
        date,
        checkIn,
        checkOut,
        officeId,
        officeName,
        shiftName: activeShiftName,
        status,
        isLate,
        lateMinutes,
        checkIn2,
        isLate2,
        lateMinutes2,
        isTrip,
        tripReason: body.tripReason || null,
        note: body.note || null,
      },
    });
  }

  return { success: true, record, message: 'Đã lưu thông tin điểm danh / chấm công thành công!' };
});
