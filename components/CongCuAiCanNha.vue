<!--
  Công cụ nhân viên cho từng căn: Viết 5 tin AI + Tra quy hoạch.
  - Chỉ hiện khi máy này đã đăng nhập trang Quản Trị (/admin). Khách xem web không thấy.
  - "Viết 5 tin AI" mở khung viết tin ngay trên trang: máy chủ web (server/api/ai/viet-tin.post.ts) gọi AI Gemini
    với thông tin căn trong kho, viết 5 phương án cho Nhadat247 / Batdongsan / Mogi, tự kiểm lỗi. Khóa AI nằm ở file .env
    của máy chủ (GEMINI_API_KEY), không nằm trong file này.
  - Viết xong tự lưu (bảng AiPostDraft, giữ 10 bản gần nhất mỗi căn). Mở lại khung là hiện bản mới nhất; bấm "Viết lại"
    thì AI viết bản mới khác các bản trước; ô "Bản đã lưu" để xem lại bản cũ.
  - Ai đăng nhập trang /admin (Quản Trị hoặc tài khoản nhân viên) đều dùng được.
  - "Tra quy hoạch" mở cổng Thông tin quy hoạch TP.HCM (UBND TP) và chép sẵn địa chỉ căn; cổng của Sở Xây dựng là cổng dự phòng.
    Kết quả tra ghi vào ô Quy hoạch trong khung Viết 5 tin để AI đưa vào tin.
  Dùng: <CongCuAiCanNha :property="property" /> trong pages/bat-dong-san/[id].vue (khung đầy đủ),
        <CongCuAiCanNha :property="property" compact /> trong components/PropertyCard.vue (2 nút gọn dưới mỗi thẻ căn),
        <CongCuAiCanNha :property="p" icons /> trong pages/admin/index.vue (2 nút vuông ở cột Thao tác của bảng Quỹ Căn).
  Muốn gỡ: xóa 3 dòng đó, file này, server/api/ai/viet-tin.post.ts, server/api/ai/viet-tin.get.ts, server/utils/tin-ai.ts
  và model AiPostDraft trong prisma/schema.prisma.
-->
<template>
  <template v-if="isStaff && property && icons">
    <button type="button" class="action-btn ai-icon-btn" title="Viết 5 tin AI" @click="openTool">
      <i class="fa-solid fa-wand-magic-sparkles"></i>
    </button>
    <a
      class="action-btn ai-icon-btn"
      :href="QH_URL"
      target="_blank"
      rel="noopener"
      :title="copied ? 'Đã chép địa chỉ căn: trên cổng bấm kính lúp → Đường → dán' : 'Tra quy hoạch (chép sẵn địa chỉ căn để dán)'"
      @click="copyAddress"
    >
      <i :class="copied ? 'fa-solid fa-check' : 'fa-solid fa-map-location-dot'"></i>
    </a>
  </template>

  <div v-else-if="isStaff && property && compact" class="ai-staff-row">
    <button type="button" class="btn btn-gold ai-staff-mini" @click="openTool">
      <i class="fa-solid fa-wand-magic-sparkles"></i> Viết 5 tin AI
    </button>
    <a
      class="btn btn-outline-gold ai-staff-mini"
      :href="QH_URL"
      target="_blank"
      rel="noopener"
      title="Mở cổng Thông tin quy hoạch TP.HCM; địa chỉ căn được chép sẵn để dán"
      @click="copyAddress"
    >
      <i class="fa-solid fa-map-location-dot"></i> Tra quy hoạch
    </a>
    <small v-if="copied" class="ai-staff-copied">Đã chép địa chỉ căn: trên cổng bấm kính lúp → Đường → dán → Tìm kiếm.</small>
  </div>

  <div v-else-if="isStaff && property" class="ai-staff-box">
    <div class="ai-staff-head">
      <span class="ai-staff-title"><i class="fa-solid fa-wand-magic-sparkles"></i> Công cụ nhân viên</span>
      <small class="ai-staff-sub">Chỉ máy đã đăng nhập Quản Trị mới thấy, khách không thấy</small>
    </div>
    <div class="ai-staff-actions">
      <button type="button" class="btn btn-gold" @click="openTool">
        <i class="fa-solid fa-wand-magic-sparkles"></i> Viết 5 tin AI
      </button>
      <a class="btn btn-outline-gold" :href="QH_URL" target="_blank" rel="noopener">
        <i class="fa-solid fa-map-location-dot"></i> Tra quy hoạch
      </a>
      <button type="button" class="btn btn-outline-gold" @click="copyAddress">
        <i class="fa-regular fa-copy"></i> {{ copied ? 'Đã chép địa chỉ' : 'Chép địa chỉ' }}
      </button>
      <a class="btn btn-outline-gold" :href="QH_URL2" target="_blank" rel="noopener">
        <i class="fa-solid fa-up-right-from-square"></i> Cổng dự phòng (Sở Xây dựng)
      </a>
    </div>
    <p class="ai-staff-note">
      Tra quy hoạch: trên cổng bấm kính lúp → Đường → dán địa chỉ → Tìm kiếm, phóng to rồi bấm vào đúng thửa đất. Ghi kết quả vào ô Quy hoạch trong khung Viết 5 tin để AI đưa vào tin.
    </p>
  </div>

  <!-- KHUNG VIẾT 5 TIN AI (NGAY TRÊN TRANG) -->
  <Teleport to="body">
    <div v-if="open" class="ai-tool-overlay" @click.self="closeTool">
      <div class="ai-tool-modal" role="dialog" aria-label="Viết 5 tin AI">
        <div class="ai-tool-modal-head">
          <b><i class="fa-solid fa-wand-magic-sparkles"></i> Viết 5 tin AI · {{ property?.id }}</b>
          <button type="button" class="ai-tool-x" aria-label="Đóng" @click="closeTool">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="ai-w-body">
          <!-- Thông tin căn -->
          <div class="ai-w-card">
            <div class="ai-w-name">{{ property?.title }}</div>
            <div class="ai-w-facts">
              <span v-if="property?.price && property?.categoryId !== 'cho-thue'"><i class="fa-solid fa-tag"></i> Bán {{ property.price }}</span>
              <span v-if="rentText"><i class="fa-solid fa-key"></i> Thuê {{ rentText }}</span>
              <span v-if="property?.area"><i class="fa-solid fa-ruler-combined"></i> {{ property.area }}</span>
              <span v-if="property?.structure"><i class="fa-solid fa-layer-group"></i> {{ property.structure }}</span>
              <span v-if="property?.ward"><i class="fa-solid fa-location-dot"></i> {{ property.ward }}</span>
            </div>
            <small class="ai-w-hint">AI chỉ dùng thông tin căn trong kho, tự che số nhà, không ghi số điện thoại.</small>
          </div>

          <!-- Căn vừa bán vừa cho thuê: chọn viết tin bán hay tin cho thuê -->
          <div v-if="saleAndRent" class="ai-w-mode">
            <span>Viết tin:</span>
            <label><input v-model="mode" type="radio" value="ban" :disabled="busy"> Bán ({{ property.price }})</label>
            <label><input v-model="mode" type="radio" value="thue" :disabled="busy"> Cho thuê ({{ property.rentPrice }})</label>
          </div>

          <!-- Quy hoạch -->
          <details class="ai-w-qh" :open="!!qh">
            <summary>
              <i class="fa-solid fa-map-location-dot"></i> Quy hoạch
              <small>{{ qh ? 'đã ghi, AI sẽ đưa vào tin' : 'không bắt buộc; chưa tra thì tin không nhắc quy hoạch' }}</small>
            </summary>
            <div class="ai-w-qh-body">
              <div class="ai-w-row">
                <a class="btn btn-outline-gold ai-w-sm" :href="QH_URL" target="_blank" rel="noopener" @click="copyAddress">
                  <i class="fa-solid fa-map-location-dot"></i> Tra quy hoạch
                </a>
                <button type="button" class="btn btn-outline-gold ai-w-sm" @click="copyAddress">
                  <i class="fa-regular fa-copy"></i> {{ copied ? 'Đã chép địa chỉ' : 'Chép địa chỉ' }}
                </button>
                <a class="btn btn-outline-gold ai-w-sm" :href="QH_URL2" target="_blank" rel="noopener">
                  <i class="fa-solid fa-up-right-from-square"></i> Cổng dự phòng
                </a>
              </div>
              <small class="ai-w-hint">Trên cổng: kính lúp → Đường → dán địa chỉ → Tìm kiếm, phóng to rồi bấm vào đúng thửa. Ghi đúng như cổng hiện: chức năng sử dụng đất, đồ án quy hoạch, lộ giới (nếu có).</small>
              <textarea v-model="qh" rows="3" class="ai-w-input" placeholder="vd: Đất ở hiện hữu theo quy hoạch phân khu 1/2000 …; không thuộc lộ giới"></textarea>
              <label class="ai-w-date">Ngày tra <input v-model="qhDate" type="date" class="ai-w-input" :max="today"></label>
            </div>
          </details>

          <!-- Nút viết -->
          <div class="ai-w-row">
            <button type="button" class="btn btn-gold" :disabled="busy" @click="writePosts">
              <i :class="busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-wand-magic-sparkles'"></i>
              {{ busy ? 'AI đang viết…' : variants.length ? 'Viết lại (bản mới)' : 'Viết 5 tin' }}
            </button>
            <span class="ai-w-msg" :class="{ bad: msgBad }">{{ msg }}</span>
          </div>

          <!-- Các bản đã lưu (mỗi lần viết tự lưu, giữ 10 bản gần nhất) -->
          <label v-if="history.length > 1" class="ai-w-history">
            <i class="fa-solid fa-clock-rotate-left"></i> Bản đã lưu:
            <select v-model="draftId" class="ai-w-input" :disabled="busy" @change="openDraft(draftId)">
              <option v-for="(h, i) in history" :key="h.id" :value="h.id">
                {{ i === 0 ? 'Mới nhất · ' : '' }}{{ fmtTime(h.createdAt) }}
              </option>
            </select>
            <small>{{ history.length }} bản</small>
          </label>

          <!-- Kết quả -->
          <template v-if="current">
            <div class="ai-w-tabs" role="tablist" aria-label="Phương án">
              <button
                v-for="(v, i) in variants"
                :key="i"
                type="button"
                class="ai-w-tab"
                :class="{ on: i === vt, warn: v.issues.length }"
                @click="vt = i"
              >
                {{ i + 1 }}. {{ v.huong || 'Phương án ' + (i + 1) }}
              </button>
            </div>

            <div class="ai-w-sites" role="tablist" aria-label="Trang đăng">
              <button v-for="(s, k) in SITES" :key="k" type="button" class="ai-w-site" :class="{ on: site === k }" @click="site = k">
                {{ s.name }}
              </button>
            </div>

            <div class="ai-w-out">
              <div class="ai-w-out-head">
                <b>Tiêu đề</b>
                <span class="ai-w-count" :class="titleOk ? 'ok' : 'bad'">{{ titleText.length }}/{{ siteCfg.t }}</span>
                <button type="button" class="btn btn-gold ai-w-sm" @click="copyText(titleText, 't')">
                  <i class="fa-regular fa-copy"></i> {{ copiedKey === 't' ? 'Đã chép' : 'Chép tiêu đề' }}
                </button>
              </div>
              <div class="ai-w-text">{{ titleText }}</div>
            </div>

            <div class="ai-w-out">
              <div class="ai-w-out-head">
                <b>Mô tả</b>
                <span class="ai-w-count" :class="descOk ? 'ok' : 'bad'">{{ descText.length.toLocaleString('vi-VN') }}/{{ siteCfg.d.toLocaleString('vi-VN') }}</span>
                <button type="button" class="btn btn-gold ai-w-sm" @click="copyText(descText, 'd')">
                  <i class="fa-regular fa-copy"></i> {{ copiedKey === 'd' ? 'Đã chép' : 'Chép mô tả' }}
                </button>
              </div>
              <div class="ai-w-text">{{ descBody }}<template v-if="addContact">{{ '\n\n' }}<mark class="ai-w-contact">{{ contactLine }}</mark></template></div>
              <label class="ai-w-check">
                <input v-model="addContact" type="checkbox">
                Thêm dòng liên hệ cuối mô tả (dòng tô vàng ở trên, được chép kèm khi bấm "Chép mô tả")
              </label>
            </div>

            <div v-if="current.issues.length" class="ai-w-issues">
              <b><i class="fa-solid fa-triangle-exclamation"></i> Cần xem lại phương án này:</b>
              <ul><li v-for="(x, i) in current.issues" :key="i">{{ x }}</li></ul>
            </div>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';

const props = defineProps<{ property: any; compact?: boolean; icons?: boolean }>();

const QH_URL = 'https://thongtinquyhoach.hochiminhcity.gov.vn/';
const QH_URL2 = 'https://gisxaydung.tphcm.gov.vn/tracuuttqh';
const HOTLINE = '0901.355.446';

// Giới hạn từng trang đăng (theo quy định đăng tin của từng trang). Mogi dùng bản tiêu đề/mô tả ngắn.
const SITES: Record<string, { name: string; t: number; tMin?: number; d: number; short: boolean }> = {
  nd247: { name: 'Nhadat247', t: 99, d: 3000, short: false },
  bds: { name: 'Batdongsan', t: 99, tMin: 30, d: 3000, short: false },
  mogi: { name: 'Mogi', t: 70, d: 1000, short: true },
};

type Variant = { huong: string; tieu_de: string; mo_ta: string; tieu_de_ngan: string; mo_ta_ngan: string; issues: string[] };

const isStaff = ref(false);
const open = ref(false);
const copied = ref(false);
const copiedKey = ref('');
const busy = ref(false);
const msg = ref('');
const msgBad = ref(false);
const mode = ref<'ban' | 'thue'>('ban');
const qh = ref('');
const qhDate = ref('');
const variants = ref<Variant[]>([]);
const history = ref<{ id: string; createdAt: string }[]>([]);
const draftId = ref('');
let loadSeq = 0;
const vt = ref(0);
const site = ref('nd247');
const addContact = ref(true);
const today = new Date().toISOString().slice(0, 10);

onMounted(() => {
  try {
    isStaff.value = !!localStorage.getItem('bds_admin_session');
  } catch {
    isStaff.value = false;
  }
});

const saleAndRent = computed(() => !!props.property && props.property.categoryId !== 'cho-thue' && !!String(props.property.rentPrice || '').trim());
const rentText = computed(() => (props.property?.categoryId === 'cho-thue' ? props.property.price : saleAndRent.value ? props.property.rentPrice : ''));

const addressText = () => {
  const p = props.property || {};
  return [p.location, p.ward, p.province].filter(Boolean).join(', ');
};

const contactLine = computed(() => {
  const a = props.property?.agent;
  return `Liên hệ: ${a?.phoneDisplay || a?.phone || HOTLINE} (${a?.name || 'Bến Thành Land'})`;
});

const current = computed(() => variants.value[vt.value] || null);
const siteCfg = computed(() => SITES[site.value] || SITES.nd247);
const titleText = computed(() => (current.value ? (siteCfg.value.short ? current.value.tieu_de_ngan : current.value.tieu_de) : ''));
const descBody = computed(() => (current.value ? (siteCfg.value.short ? current.value.mo_ta_ngan : current.value.mo_ta) : ''));
const descText = computed(() => (addContact.value && descBody.value ? `${descBody.value}\n\n${contactLine.value}` : descBody.value));
const titleOk = computed(() => titleText.value.length <= siteCfg.value.t && titleText.value.length >= (siteCfg.value.tMin || 1));
const descOk = computed(() => descText.value.length <= siteCfg.value.d);

watch(qh, (v) => {
  if (v.trim() && !qhDate.value) qhDate.value = today;
});

watch(() => props.property?.id, () => {
  variants.value = [];
  history.value = [];
  draftId.value = '';
  vt.value = 0;
  msg.value = '';
  qh.value = '';
  qhDate.value = '';
});

// Đổi Bán / Cho thuê thì mở bản đã lưu của loại tin đó.
watch(mode, () => {
  if (open.value) loadSaved();
});

const fmtTime = (t: string | Date) =>
  new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

function showDraft(d: any) {
  variants.value = Array.isArray(d?.variants) ? d.variants.map((v: any) => ({ ...v, issues: Array.isArray(v?.issues) ? v.issues : [] })) : [];
  vt.value = 0;
  draftId.value = d?.id || '';
  if (d?.quyHoach && !qh.value.trim()) {
    qh.value = d.quyHoach;
    qhDate.value = d.quyHoachDate || '';
  }
}

// Mở bản tin đã lưu mới nhất của căn (nếu có).
async function loadSaved() {
  if (!props.property?.id) return;
  const my = ++loadSeq;
  variants.value = [];
  history.value = [];
  draftId.value = '';
  msgBad.value = false;
  msg.value = 'Đang mở bản đã lưu…';
  try {
    const res: any = await $fetch('/api/ai/viet-tin', { query: { propertyId: props.property.id, mode: mode.value } });
    if (my !== loadSeq) return;
    history.value = Array.isArray(res?.history) ? res.history : [];
    if (res?.draft?.variants?.length) {
      showDraft(res.draft);
      msg.value = `Bản đã lưu lúc ${fmtTime(res.draft.createdAt)}. Muốn bản mới thì bấm Viết lại.`;
    } else {
      msg.value = '';
    }
  } catch (e: any) {
    if (my !== loadSeq) return;
    const status = e?.response?.status || e?.statusCode;
    msgBad.value = status === 401;
    msg.value = status === 401 ? 'Phiên đăng nhập đã hết, hãy đăng nhập lại trang Quản Trị.' : '';
  }
}

async function openDraft(id: string) {
  if (!id) return;
  const my = ++loadSeq;
  try {
    const res: any = await $fetch('/api/ai/viet-tin', { query: { id } });
    if (my !== loadSeq) return;
    if (res?.draft?.quyHoach) qh.value = ''; // để hiện đúng quy hoạch đã ghi trong bản này
    showDraft(res?.draft);
    msgBad.value = false;
    msg.value = `Đang xem bản lưu lúc ${fmtTime(res.draft.createdAt)}.`;
  } catch {
    if (my !== loadSeq) return;
    msgBad.value = true;
    msg.value = 'Không mở được bản này, thử lại.';
  }
}

function openTool() {
  open.value = true;
  const m = props.property?.categoryId === 'cho-thue' ? 'thue' : 'ban';
  if (mode.value !== m) mode.value = m; // watch(mode) sẽ mở bản đã lưu
  else loadSaved();
}

function closeTool() {
  open.value = false;
}

async function writePosts() {
  if (busy.value || !props.property?.id) return;
  busy.value = true;
  ++loadSeq; // bỏ kết quả "mở bản đã lưu" nếu còn đang chờ
  msgBad.value = false;
  msg.value = variants.value.length
    ? 'AI đang viết bản mới, khác các bản trước (thường 20–60 giây)…'
    : 'AI đang viết 5 phương án (thường 20–60 giây)…';
  try {
    const res: any = await $fetch('/api/ai/viet-tin', {
      method: 'POST',
      body: { propertyId: props.property.id, mode: mode.value, quyHoach: qh.value, quyHoachDate: qhDate.value },
    });
    variants.value = Array.isArray(res?.variants) ? res.variants : [];
    vt.value = 0;
    if (res?.savedId) {
      history.value = [{ id: res.savedId, createdAt: res.savedAt }, ...history.value.filter((h) => h.id !== res.savedId)].slice(0, 10);
      draftId.value = res.savedId;
    }
    const bad = variants.value.filter((v) => v.issues?.length).length;
    const savedNote = res?.mock ? '' : res?.savedId ? ` Đã tự lưu lúc ${fmtTime(res.savedAt)}.` : ' (Chưa lưu được: máy chủ chưa tạo bảng lưu tin.)';
    msg.value = res?.mock
      ? 'Đây là TIN MẪU vì máy chủ chưa cài khóa Gemini (GEMINI_API_KEY). Cài khóa xong mới ra tin thật.'
      : bad
        ? `Xong. Còn ${bad} phương án cần xem lại (có cảnh báo màu vàng).${savedNote}`
        : `Xong 5 phương án, đúng giới hạn từng trang.${savedNote}`;
    msgBad.value = !!res?.mock;
  } catch (e: any) {
    msgBad.value = true;
    const status = e?.response?.status || e?.statusCode;
    msg.value = status === 401
      ? 'Phiên đăng nhập Quản Trị đã hết, hãy đăng nhập lại trang Quản Trị.'
      : e?.data?.message || e?.statusMessage || 'Không viết được, thử lại sau.';
  } finally {
    busy.value = false;
  }
}

async function writeClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

async function copyText(text: string, k: string) {
  if (await writeClipboard(text)) {
    copiedKey.value = k;
    setTimeout(() => { if (copiedKey.value === k) copiedKey.value = ''; }, 2000);
  }
}

async function copyAddress() {
  if (await writeClipboard(addressText())) {
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 2500);
  }
}
</script>

<style scoped>
.ai-icon-btn {
  background: var(--adm-gold-bg, rgba(212, 175, 55, 0.12));
  border-color: var(--adm-gold-border, rgba(212, 175, 55, 0.4));
  color: var(--adm-gold, #d4af37);
}

.ai-icon-btn:hover {
  background: var(--adm-gold-gradient, linear-gradient(135deg, #c59b27 0%, #d4af37 50%, #996c14 100%));
  color: #0c1322;
  border-color: transparent;
}

.ai-staff-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--border-gold);
}

.ai-staff-mini {
  flex: 1 1 0;
  min-width: 0;
  justify-content: center;
  white-space: nowrap;
  font-size: 0.8rem;
  padding: 7px 10px;
}

.ai-staff-copied {
  flex-basis: 100%;
  color: var(--text-muted);
  font-size: 0.72rem;
}

.ai-staff-box {
  background: var(--bg-card);
  border: 1px dashed var(--border-gold);
  border-radius: var(--radius-lg);
  padding: 16px 20px;
  margin-bottom: 24px;
}

.ai-staff-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-bottom: 12px;
}

.ai-staff-title {
  color: var(--gold-primary);
  font-weight: 700;
  font-size: 0.95rem;
}

.ai-staff-sub {
  color: var(--text-muted);
  font-size: 0.78rem;
}

.ai-staff-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.ai-staff-actions .btn {
  font-size: 0.85rem;
  padding: 8px 14px;
}

.ai-staff-note {
  margin: 10px 0 0;
  color: var(--text-muted);
  font-size: 0.78rem;
  line-height: 1.5;
}

/* ===== KHUNG VIẾT 5 TIN ===== */
.ai-tool-overlay {
  position: fixed;
  inset: 0;
  z-index: 5000;
  background: rgba(10, 10, 12, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
}

.ai-tool-modal {
  width: min(980px, 100%);
  max-height: min(94vh, 100%);
  background: var(--bg-card);
  color: var(--text-main);
  border: 1px solid var(--border-gold);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.ai-tool-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-color);
  color: var(--text-main);
}

.ai-tool-modal-head b i {
  color: var(--gold-primary);
}

.ai-tool-x {
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-main);
  width: 34px;
  height: 34px;
  border-radius: 50%;
  cursor: pointer;
}

.ai-w-body {
  padding: 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* Không cho các khung con co lại khi nội dung dài (trước đây ô Tiêu đề bị ép mỏng, che mất chữ); cả khung cuộn chung. */
.ai-w-body > * {
  flex-shrink: 0;
}

.ai-w-card {
  border: 1px solid var(--border-color);
  border-radius: 10px;
  padding: 12px 14px;
}

.ai-w-name {
  font-weight: 700;
  margin-bottom: 8px;
}

.ai-w-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ai-w-facts span {
  font-size: 0.8rem;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(212, 175, 55, 0.1);
  border: 1px solid rgba(212, 175, 55, 0.3);
}

.ai-w-facts i {
  color: var(--gold-primary);
  margin-right: 3px;
}

.ai-w-hint {
  display: block;
  margin-top: 8px;
  color: var(--text-muted);
  font-size: 0.78rem;
  line-height: 1.45;
}

.ai-w-mode {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  font-size: 0.9rem;
}

.ai-w-mode span {
  font-weight: 700;
}

.ai-w-mode label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.ai-w-qh {
  border: 1px solid var(--border-color);
  border-radius: 10px;
  padding: 10px 14px;
}

.ai-w-qh summary {
  cursor: pointer;
  font-weight: 700;
}

.ai-w-qh summary i {
  color: var(--gold-primary);
}

.ai-w-qh summary small {
  font-weight: 400;
  color: var(--text-muted);
  margin-left: 6px;
}

.ai-w-qh-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 10px;
}

.ai-w-input {
  width: 100%;
  background: var(--bg-input, var(--bg-card));
  color: var(--text-main);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 8px 10px;
  font: inherit;
  font-size: 0.88rem;
}

.ai-w-date {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  max-width: 280px;
}

.ai-w-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}

.ai-w-sm {
  font-size: 0.8rem;
  padding: 6px 12px;
}

.ai-w-history {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
}

.ai-w-history i {
  color: var(--gold-primary);
}

.ai-w-history select {
  width: auto;
  min-width: 220px;
  padding: 5px 8px;
}

.ai-w-history small {
  color: var(--text-muted);
}

.ai-w-msg {
  font-size: 0.85rem;
  color: var(--text-muted);
}

.ai-w-msg.bad {
  color: #ef4444;
}

.ai-w-tabs,
.ai-w-sites {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ai-w-tab,
.ai-w-site {
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-main);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 0.8rem;
  cursor: pointer;
}

.ai-w-tab.warn {
  border-color: #f59e0b;
}

.ai-w-tab.on,
.ai-w-site.on {
  background: var(--gold-gradient, #d4af37);
  color: #0c1322;
  border-color: transparent;
  font-weight: 700;
}

.ai-w-out {
  border: 1px solid var(--border-color);
  border-radius: 10px;
  overflow: hidden;
}

.ai-w-out-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border-color);
}

.ai-w-out-head b {
  margin-right: auto;
}

.ai-w-count {
  font-size: 0.78rem;
  font-weight: 700;
}

.ai-w-count.ok {
  color: #10b981;
}

.ai-w-count.bad {
  color: #ef4444;
}

.ai-w-text {
  padding: 10px 12px;
  font-size: 0.9rem;
  line-height: 1.6;
  white-space: pre-wrap;
}

.ai-w-contact {
  background: rgba(212, 175, 55, 0.22);
  color: inherit;
  font-weight: 700;
  padding: 1px 4px;
  border-radius: 4px;
}

.ai-w-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.8rem;
  color: var(--text-muted);
  padding: 8px 12px;
  border-top: 1px dashed var(--border-color);
  cursor: pointer;
}

.ai-w-issues {
  border: 1px solid #f59e0b;
  background: rgba(245, 158, 11, 0.08);
  border-radius: 10px;
  padding: 10px 14px;
  font-size: 0.85rem;
}

.ai-w-issues i {
  color: #f59e0b;
}

.ai-w-issues ul {
  margin: 6px 0 0 18px;
}
</style>
