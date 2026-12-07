import { AgentController } from '../../../controllers/agent.controller';
import { requireStrictAdmin } from '../../../utils/auth';

export default defineEventHandler(async (event) => {
  // Chỉ tài khoản quyền Admin (trên giao diện, mục này chỉ Admin mở được).
  await requireStrictAdmin(event);
  const id = getRouterParam(event, 'id')!;
  const body = await readBody(event);
  const propertyIds = body.propertyIds || [];
  return await AgentController.assignProperties(id, propertyIds);
});
