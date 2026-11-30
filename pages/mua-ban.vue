<template>
  <main class="specialized-page">
    <!-- BANNER VÈ BÊN TRÁI (CHẠY THEO KHI LĂN CHUỘT) -->
    <LeftFlyerBanner
      v-if="currentBanner && currentBanner.isActive"
      position="left"
      :imageSrc="currentBanner.imageUrl || '/images/banner-poster-nhapho.jpg'"
      :title="currentBanner.title || 'MUA BÁN BĐS'"
      :badgeIcon="currentBanner.badgeIcon || 'fa-crown'"
      :btnText="currentBanner.btnText || 'Xem Quỹ Căn'"
      reopenLabel="Banner Mua Bán"
      targetId="properties-list-top"
      :intervalMs="6000"
      :scrollThreshold="0"
    />

    <!-- PANEL CHUYÊN VIÊN BÊN PHẢI -->
    <RightSpecialistFlyer
      :agents="agents"
      defaultAgentId="agent-nguyen-van-phu"
    />

    <div class="container">
      <!-- BREADCRUMB -->
      <nav class="detail-breadcrumb" style="margin-bottom: 20px;">
        <NuxtLink to="/">Trang Chủ</NuxtLink>
        <i class="fa-solid fa-chevron-right"></i>
        <span class="active-crumb">Mua Bán Bất Động Sản</span>
      </nav>

      <!-- PAGE HEADER + BỘ CHỌN NHÀ PHỐ / DỰ ÁN -->
      <div id="properties-list-top" class="page-header-bar">
        <div>
          <p class="section-subtitle">GIỎ HÀNG MUA BÁN BẾN THÀNH LAND</p>
          <h1 class="page-main-title">
            {{ selectedType === 'nha-pho' ? 'Mua Bán Nhà Phố' : (selectedType === 'du-an' ? 'Mua Bán Dự Án' : 'Mua Bán Nhà Phố & Dự Án') }}
          </h1>
          <p class="page-sub-desc">
            Chọn nhanh giỏ hàng Nhà Phố trung tâm hoặc các Dự Án cao cấp pháp lý chuẩn sổ hồng riêng.
          </p>
        </div>

        <div class="filter-controls-row">
          <input
            v-model="searchKeyword"
            type="text"
            class="filter-input"
            placeholder="Tên đường, quận, dự án..."
          />
          <select v-model="filterPrice" class="filter-select">
            <option value="all">Mức giá: Tất cả</option>
            <option value="under20">Dưới 20 Tỷ</option>
            <option value="20to50">20 – 50 Tỷ</option>
            <option value="above50">Trên 50 Tỷ</option>
          </select>
        </div>
      </div>

      <!-- THANH CHỌN TÙY CHỈNH: TẤT CẢ / NHÀ PHỐ / DỰ ÁN -->
      <div class="muaban-type-tabs">
        <button
          type="button"
          class="muaban-tab-btn"
          :class="{ active: selectedType === 'all' }"
          @click="setType('all')"
        >
          <i class="fa-solid fa-layer-group"></i> Tất Cả ({{ allSaleProperties.length }})
        </button>
        <button
          type="button"
          class="muaban-tab-btn"
          :class="{ active: selectedType === 'nha-pho' }"
          @click="setType('nha-pho')"
        >
          <i class="fa-solid fa-house-chimney"></i> Nhà Phố ({{ nhaPhoCount }})
        </button>
        <button
          type="button"
          class="muaban-tab-btn"
          :class="{ active: selectedType === 'du-an' }"
          @click="setType('du-an')"
        >
          <i class="fa-solid fa-building"></i> Dự Án ({{ duAnCount }})
        </button>
      </div>

      <!-- MAIN CONTENT -->
      <div class="properties-main-section">
        <div v-if="pending" style="text-align:center; padding:60px; color:var(--gold-primary);">
          <i class="fa-solid fa-spinner fa-spin" style="font-size:2.2rem;"></i>
          <p style="margin-top:12px; color:var(--text-muted); font-size: 0.95rem;">Đang tải danh sách bất động sản...</p>
        </div>

        <div v-else-if="visibleProperties.length > 0" class="properties-grid-full">
          <PropertyCard
            v-for="prop in visibleProperties"
            :key="prop.id"
            :property="prop"
            @select="selectedProperty = prop"
          />
        </div>

        <div v-if="hasMore" style="text-align: center; margin: 36px 0;">
          <button @click="displayLimit += 12" class="btn btn-outline-gold" style="padding: 12px 32px; font-weight: 700;">
            <i class="fa-solid fa-angles-down" style="margin-right: 8px;"></i>
            Xem Thêm ({{ filteredProperties.length - displayLimit }} sản phẩm)
          </button>
        </div>

        <div v-if="!pending && filteredProperties.length === 0" class="empty-state">
          <i class="fa-solid fa-magnifying-glass"></i>
          <h3>Không tìm thấy sản phẩm phù hợp</h3>
          <p>Vui lòng thử lại với từ khóa hoặc mức giá khác.</p>
          <button @click="resetFilters" class="btn btn-gold" style="margin-top: 15px;">Xem Tất Cả Mua Bán</button>
        </div>
      </div>

      <!-- MODAL CHI TIẾT BĐS -->
      <PropertyDetailModal
        :property="selectedProperty"
        @close="selectedProperty = null"
      />
    </div>
  </main>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';

useHead({
  title: 'Mua Bán Nhà Phố & Dự Án | Bến Thành Land',
});

const route = useRoute();
const router = useRouter();

const selectedType = ref<'all' | 'nha-pho' | 'du-an'>('all');
const syncTypeFromQuery = () => {
  const t = route.query.type;
  if (t === 'nha-pho' || t === 'du-an') {
    selectedType.value = t;
  } else {
    selectedType.value = 'all';
  }
};
syncTypeFromQuery();
watch(() => route.query.type, syncTypeFromQuery);

const setType = (type: 'all' | 'nha-pho' | 'du-an') => {
  selectedType.value = type;
  displayLimit.value = 12;
  if (type === 'all') {
    router.replace({ path: '/mua-ban' });
  } else {
    router.replace({ path: '/mua-ban', query: { type } });
  }
};

const searchKeyword = ref('');
const filterPrice = ref('all');
const displayLimit = ref(12);
const selectedProperty = ref<any>(null);

const { data: propsData, pending } = useFetch('/api/properties?category=mua-ban');
const { data: agentsData } = useFetch('/api/agents');
const { data: bannerData } = useFetch('/api/banners?page=nha-pho');

const agents = computed(() => agentsData.value || []);
const currentBanner = computed(() => (bannerData.value && bannerData.value.length > 0 ? bannerData.value[0] : null));

const allSaleProperties = computed(() => {
  const list = propsData.value || [];
  return Array.isArray(list) ? list : [];
});

const nhaPhoCount = computed(() => allSaleProperties.value.filter((p: any) => p.categoryId === 'nha-pho').length);
const duAnCount = computed(() => allSaleProperties.value.filter((p: any) => p.categoryId === 'du-an').length);

const filteredProperties = computed(() => {
  return allSaleProperties.value.filter((p: any) => {
    if (selectedType.value !== 'all' && p.categoryId !== selectedType.value) return false;
    if (searchKeyword.value.trim()) {
      const kw = searchKeyword.value.toLowerCase();
      const hay = `${p.title || ''} ${p.location || ''} ${p.ward || ''} ${p.province || ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    if (filterPrice.value === 'under20' && !(p.priceRaw < 20)) return false;
    if (filterPrice.value === '20to50' && !(p.priceRaw >= 20 && p.priceRaw <= 50)) return false;
    if (filterPrice.value === 'above50' && !(p.priceRaw > 50)) return false;
    return true;
  });
});

const visibleProperties = computed(() => filteredProperties.value.slice(0, displayLimit.value));
const hasMore = computed(() => filteredProperties.value.length > displayLimit.value);

const resetFilters = () => {
  setType('all');
  searchKeyword.value = '';
  filterPrice.value = 'all';
  displayLimit.value = 12;
};
</script>

<style scoped>
.muaban-type-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 18px 0 26px;
}

.muaban-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  border-radius: 999px;
  border: 1px solid var(--border-color, rgba(212, 175, 55, 0.35));
  background: var(--bg-card, #ffffff);
  color: var(--text-main, #1e293b);
  font-size: 0.9rem;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;
}

.muaban-tab-btn:hover {
  border-color: var(--gold-primary, #d4af37);
  color: var(--gold-primary, #d4af37);
}

.muaban-tab-btn.active {
  background: linear-gradient(135deg, #d4af37 0%, #aa771c 100%);
  color: #070e1b;
  border-color: transparent;
  box-shadow: 0 4px 14px rgba(212, 175, 55, 0.35);
}
</style>
