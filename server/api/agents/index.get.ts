import { AgentController } from '../../controllers/agent.controller';
import { getAuthActor } from '../../utils/auth';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  // Danh sách đầy đủ (cả nhân sự không lên web, kèm tên đăng nhập và quyền) chỉ cho người đã đăng nhập.
  // Web khách không gửi all=true nên vẫn lấy nhân viên được tích sao như cũ.
  if (query.all === 'true') await getAuthActor(event);
  return await AgentController.getAgents(query);
});
