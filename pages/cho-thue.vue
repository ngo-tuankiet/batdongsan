<template>
  <main class="specialized-page">
    <!-- BANNER VÈ 2 BÊN (GIỐNG TRANG MUA BÁN; QUẢN LÝ TRONG ADMIN → BANNER QUẢNG CÁO, TRANG CHO THUÊ) -->
    <LeftFlyerBanner position="left" :slides="leftSlides" reopenLabel="Banner Cho Thuê" />
    <LeftFlyerBanner position="right" :slides="rightSlides" reopenLabel="Banner Dự Án" />

    <div class="container">
      <!-- BREADCRUMB -->
      <nav class="detail-breadcrumb" style="margin-bottom: 20px;">
        <NuxtLink to="/">Trang Chủ</NuxtLink>
        <i class="fa-solid fa-chevron-right"></i>
        <span class="active-crumb">Cho Thuê</span>
      </nav>

      <!-- PAGE HEADER: TIÊU ĐỀ + BỘ LỌC (giống trang Nhà Phố) -->
      <div id="properties-list-top" class="page-header-bar">
        <div>
          <p class="section-subtitle">DANH SÁCH CHO THUÊ</p>
          <h1 class="page-main-title">Nhà & Mặt Bằng Cho Thuê</h1>
          <p class="page-sub-desc">Nhà nguyên căn, mặt bằng kinh doanh, căn hộ, văn phòng cho thuê – giá thuê theo tháng, làm việc trực tiếp chủ nhà.</p>
        </div>
        <div class="filter-controls-row">
          <input v-model="searchKeyword" type="text" class="filter-input" placeholder="Tên đường, phường, từ khóa..." />
          <select v-model="filterType" class="filter-select">
            <option value="all">Loại: Tất cả</option>
            <option v-for="t in RENT_TYPES" :key="t.id" :value="t.id">{{ t.label }}</option>
          </select>
          <select v-model="filterPrice" class="filter-select">
            <option value="all">Giá thuê: Tất cả</option>
            <option v-for="r in PRICE_RANGES" :key="r.id" :value="r.id">{{ r.label }}</option>
          </select>
          <select v-model="filterArea" class="filter-select">
            <option value="all">Diện tích: Tất cả</option>
            <option v-for="r in AREA_RANGES" :key="r.id" :value="r.id">{{ r.label }}</option>
          </select>
        </div>
      </div>

      <!-- Nhân viên đã đăng nhập Quản Trị: chỉ chỗ đăng căn cho thuê -->
      <div v-if="isStaff" class="staff-hint">
        <i class="fa-solid fa-circle-info"></i>
        Đăng căn cho thuê: vào <NuxtLink to="/admin">Quản Trị</NuxtLink> → <b>Đăng Tin BĐS Mới</b> → ô <b>Phân loại danh mục</b> chọn <b>Cho Thuê</b>.
        Giá ghi dạng “15 triệu/tháng”; đặt cọc, thời hạn thuê, nội thất ghi trong phần mô tả.
        Căn đang bán mà cũng cho thuê: mở tin đó, ghi ô <b>Giá cho thuê</b> là căn tự hiện ở đây.
      </div>

      <div class="properties-main-section">
        <!-- Đang tải -->
        <div v-if="pending" style="text-align:center; padding:60px; color:var(--gold-primary);">
          <i class="fa-solid fa-spinner fa-spin" style="font-size:2.2rem;"></i>
          <p style="margin-top:12px; color:var(--text-muted); font-size: 0.95rem;">Đang tải danh sách cho thuê...</p>
        </div>

        <!-- Lưới căn cho thuê -->
        <div v-else-if="visibleProperties.length > 0" class="properties-grid-full">
          <PropertyCard v-for="prop in visibleProperties" :key="prop.id" :property="prop" />
        </div>

        <!-- Tải thêm -->
        <div v-if="hasMore" style="text-align: center; margin: 36px 0;">
          <button class="btn btn-outline-gold" style="padding: 13px 36px; font-size: 0.95rem; font-weight: 700;" @click="displayLimit += 6">
            <i class="fa-solid fa-plus-circle" style="margin-right: 6px;"></i> Xem Thêm Căn Cho Thuê (Còn {{ filteredProperties.length - displayLimit }} căn)
          </button>
        </div>

        <!-- Chưa có căn / không khớp bộ lọc -->
        <div v-else-if="!pending && filteredProperties.length === 0" class="empty-state-box">
          <i class="fa-solid fa-key" style="font-size:2.6rem; color:var(--gold-primary); margin-bottom:12px; display:block;"></i>
          <h4>{{ properties.length ? 'Không tìm thấy căn cho thuê phù hợp tiêu chí' : 'Danh sách cho thuê đang được cập nhật' }}</h4>
          <p>Quý khách vui lòng gọi hotline <a href="tel:0901355446" style="color: var(--gold-primary); font-weight: 700;">0901.355.446</a> để được giới thiệu nhà và mặt bằng cho thuê phù hợp.</p>
          <button v-if="hasFilter" class="btn btn-gold" style="margin-top:15px;" @click="resetFilters">Xem Tất Cả Căn Cho Thuê</button>
        </div>

        <!-- Ký gửi cho thuê -->
        <div class="consignment-section-wrap">
          <ConsignmentForm />
        </div>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import { monthlyRentMillion } from '~/composables/useRentUtils';

// Phân loại & khoảng lọc tham khảo trang cho thuê của Batdongsan.com.vn (loại nhà đất, khoảng giá theo tháng, diện tích).
const RENT_TYPES = [
  { id: 'nha-nguyen-can', label: 'Nhà nguyên căn' },
  { id: 'mat-bang', label: 'Mặt bằng, cửa hàng' },
  { id: 'can-ho', label: 'Căn hộ chung cư' },
  { id: 'phong-tro', label: 'Phòng trọ' },
  { id: 'van-phong', label: 'Văn phòng' },
  { id: 'kho-xuong', label: 'Kho, nhà xưởng' },
];
const PRICE_RANGES = [
  { id: '0-5', label: 'Dưới 5 triệu/tháng', min: 0, max: 5 },
  { id: '5-10', label: '5 – 10 triệu/tháng', min: 5, max: 10 },
  { id: '10-20', label: '10 – 20 triệu/tháng', min: 10, max: 20 },
  { id: '20-50', label: '20 – 50 triệu/tháng', min: 20, max: 50 },
  { id: '50-100', label: '50 – 100 triệu/tháng', min: 50, max: 100 },
  { id: '100+', label: 'Trên 100 triệu/tháng', min: 100, max: Infinity },
];
const AREA_RANGES = [
  { id: '0-30', label: 'Dưới 30 m²', min: 0, max: 30 },
  { id: '30-50', label: '30 – 50 m²', min: 30, max: 50 },
  { id: '50-80', label: '50 – 80 m²', min: 50, max: 80 },
  { id: '80-150', label: '80 – 150 m²', min: 80, max: 150 },
  { id: '150+', label: 'Trên 150 m²', min: 150, max: Infinity },
];

const searchKeyword = ref('');
const filterType = ref('all');
const filterPrice = ref('all');
const filterArea = ref('all');
const displayLimit = ref(6);
const isStaff = ref(false);

const { leftSlides, rightSlides } = useFlyerSlides('cho-thue');

// Căn cho thuê: loại (categoryId) = 'cho-thue', chọn khi đăng tin trong trang Quản Trị.
const { data: propertiesData, pending } = await useFetch('/api/properties', {
  query: { category: 'cho-thue' },
});
const properties = computed<any[]>(() => propertiesData.value || []);

// Loại hình đoán theo tiêu đề / nhãn / kết cấu (cơ sở dữ liệu chưa có ô loại hình riêng).
const typeOf = (p: any) => {
  const t = `${p.title || ''} ${p.badge || ''} ${p.structure || ''}`.toLowerCase();
  if (/căn hộ|chung cư|apartment/.test(t)) return 'can-ho';
  if (/phòng trọ|nhà trọ|phòng cho thuê/.test(t)) return 'phong-tro';
  if (/văn phòng|office/.test(t)) return 'van-phong';
  if (/\bkho\b|xưởng/.test(t)) return 'kho-xuong';
  if (/mặt bằng|ki ?ốt|kiot|cửa hàng|shophouse/.test(t)) return 'mat-bang';
  return 'nha-nguyen-can';
};

// Giá thuê theo triệu/tháng: căn Cho Thuê đọc từ "Giá hiển thị", căn vừa bán vừa cho thuê đọc từ "Giá cho thuê".
const rentMillion = (p: any) => monthlyRentMillion(p);

const areaOf = (p: any) => parseFloat(String(p.area || '').replace(',', '.')) || 0;

const filteredProperties = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase();
  const pr = PRICE_RANGES.find((r) => r.id === filterPrice.value);
  const ar = AREA_RANGES.find((r) => r.id === filterArea.value);
  return properties.value.filter((p: any) => {
    if (kw && ![p.title, p.location, p.ward, p.province].some((v) => v && String(v).toLowerCase().includes(kw))) return false;
    if (filterType.value !== 'all' && typeOf(p) !== filterType.value) return false;
    if (pr) { const v = rentMillion(p); if (!(v >= pr.min && v < pr.max)) return false; }
    if (ar) { const v = areaOf(p); if (!(v >= ar.min && v < ar.max)) return false; }
    return true;
  });
});

const visibleProperties = computed(() => filteredProperties.value.slice(0, displayLimit.value));
const hasMore = computed(() => displayLimit.value < filteredProperties.value.length);
const hasFilter = computed(() => !!searchKeyword.value || filterType.value !== 'all' || filterPrice.value !== 'all' || filterArea.value !== 'all');

const resetFilters = () => {
  searchKeyword.value = '';
  filterType.value = 'all';
  filterPrice.value = 'all';
  filterArea.value = 'all';
};

watch([searchKeyword, filterType, filterPrice, filterArea], () => {
  displayLimit.value = 6;
});

onMounted(() => {
  try {
    isStaff.value = !!localStorage.getItem('bds_admin_session');
  } catch {
    isStaff.value = false;
  }
});

useHead({
  title: 'Nhà & Mặt Bằng Cho Thuê | Bến Thành Land',
  meta: [
    { name: 'description', content: 'Nhà nguyên căn, mặt bằng kinh doanh, căn hộ, văn phòng cho thuê tại TP.HCM. Giá thuê theo tháng, làm việc trực tiếp chủ nhà. Hotline: 0901.355.446.' },
    { property: 'og:title', content: 'Nhà & Mặt Bằng Cho Thuê | Bến Thành Land' },
  ],
});
</script>

<style scoped>
.specialized-page {
  padding: 100px 0 80px;
  position: relative;
  min-height: 100vh;
}

.detail-breadcrumb {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.detail-breadcrumb a {
  color: var(--gold-primary);
  text-decoration: none;
}

.detail-breadcrumb .active-crumb {
  color: var(--text-main);
  font-weight: 600;
}

.page-header-bar {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 18px;
  margin-bottom: 30px;
  padding-bottom: 22px;
  border-bottom: 1px solid var(--border-color);
}

.page-main-title {
  font-size: 2.2rem;
  font-weight: 800;
  color: var(--text-main);
  margin: 6px 0 4px;
  font-family: var(--font-heading);
  letter-spacing: -0.5px;
}

.page-sub-desc {
  font-size: 0.92rem;
  color: var(--text-muted);
  margin: 0;
}

.filter-controls-row {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  width: 100%;
}

.filter-input,
.filter-select {
  width: auto;
  flex: 1 1 180px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  color: var(--text-main);
  padding: 10px 16px;
  border-radius: 8px;
  font-size: 0.9rem;
  outline: none;
}

.filter-input {
  min-width: 240px;
}

.filter-select {
  min-width: 170px;
  cursor: pointer;
}

.filter-input:focus,
.filter-select:focus {
  border-color: var(--gold-primary);
}

.staff-hint {
  margin: -10px 0 24px;
  padding: 10px 14px;
  border: 1px dashed var(--border-gold);
  border-radius: 10px;
  font-size: 0.85rem;
  color: var(--text-sub);
  background: rgba(212, 175, 55, 0.06);
}

.staff-hint i {
  color: var(--gold-primary);
  margin-right: 6px;
}

.staff-hint a {
  color: var(--gold-primary);
  font-weight: 700;
}

.properties-main-section {
  width: 100%;
}

.properties-grid-full {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 28px;
  margin-bottom: 50px;
}

.empty-state-box {
  text-align: center;
  padding: 70px 20px;
  background: var(--bg-card);
  border: 1px dashed var(--border-color);
  border-radius: 12px;
  margin-bottom: 40px;
}

.empty-state-box h4 {
  font-size: 1.25rem;
  color: var(--text-main);
  margin-bottom: 8px;
}

.empty-state-box p {
  color: var(--text-muted);
  font-size: 0.9rem;
  max-width: 520px;
  margin: 0 auto;
}

.consignment-section-wrap {
  margin-top: 60px;
  padding-top: 40px;
  border-top: 1px solid var(--border-color);
}

@media (max-width: 768px) {
  .page-main-title {
    font-size: 1.65rem;
  }
  .properties-grid-full {
    grid-template-columns: 1fr;
    gap: 20px;
  }
}
</style>
