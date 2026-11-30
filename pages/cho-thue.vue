<template>
  <main class="specialized-page">
    <!-- BANNER VÈ BÊN TRÁI (CHẠY THEO KHI LĂN CHUỘT) -->
    <LeftFlyerBanner
      v-if="currentBanner && currentBanner.isActive"
      position="left"
      :imageSrc="currentBanner.imageUrl || '/images/banner-du-an.jpg'"
      :title="currentBanner.title || 'BĐS CHO THUÊ'"
      :badgeIcon="currentBanner.badgeIcon || 'fa-key'"
      :btnText="currentBanner.btnText || 'Xem Quỹ Cho Thuê'"
      reopenLabel="Banner Cho Thuê"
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
        <span class="active-crumb">Cho Thuê Bất Động Sản</span>
      </nav>

      <!-- PAGE HEADER -->
      <div id="properties-list-top" class="page-header-bar">
        <div>
          <p class="section-subtitle">GIỎ HÀNG CHO THUÊ</p>
          <h1 class="page-main-title">Nhà Phố, Mặt Bằng &amp; Căn Hộ Cho Thuê</h1>
          <p class="page-sub-desc">
            Quỹ bất động sản cho thuê vị trí đắc địa trung tâm TP.HCM – phù hợp ở, mở văn phòng, kinh doanh đa ngành.
          </p>
        </div>

        <div class="filter-controls-row">
          <input
            v-model="searchKeyword"
            type="text"
            class="filter-input"
            placeholder="Tên đường, quận, từ khóa..."
          />
          <select v-model="filterPrice" class="filter-select">
            <option value="all">Giá thuê: Tất cả</option>
            <option value="under20">Dưới 20 Triệu/tháng</option>
            <option value="20to50">20 – 50 Triệu/tháng</option>
            <option value="above50">Trên 50 Triệu/tháng</option>
          </select>
        </div>
      </div>

      <!-- MAIN CONTENT -->
      <div class="properties-main-section">
        <div v-if="pending" style="text-align:center; padding:60px; color:var(--gold-primary);">
          <i class="fa-solid fa-spinner fa-spin" style="font-size:2.2rem;"></i>
          <p style="margin-top:12px; color:var(--text-muted); font-size: 0.95rem;">Đang tải danh sách bất động sản cho thuê...</p>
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
          <i class="fa-solid fa-key"></i>
          <h3>Hiện chưa có sản phẩm Cho Thuê phù hợp</h3>
          <p>Quý khách có nhu cầu thuê hoặc ký gửi cho thuê vui lòng liên hệ trực tiếp hoặc xem giỏ hàng Mua Bán.</p>
          <div style="display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; margin-top: 16px;">
            <NuxtLink to="/ky-gui" class="btn btn-gold">Ký Gửi Cho Thuê</NuxtLink>
            <NuxtLink to="/mua-ban" class="btn btn-outline-gold">Xem Giỏ Hàng Mua Bán</NuxtLink>
          </div>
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
import { ref, computed } from 'vue';

useHead({
  title: 'Cho Thuê Nhà Phố, Mặt Bằng & Căn Hộ | Bến Thành Land',
});

const searchKeyword = ref('');
const filterPrice = ref('all');
const displayLimit = ref(12);
const selectedProperty = ref<any>(null);

const { data: propsData, pending } = useFetch('/api/properties?category=cho-thue');
const { data: agentsData } = useFetch('/api/agents');
const { data: bannerData } = useFetch('/api/banners?page=du-an');

const agents = computed(() => agentsData.value || []);
const currentBanner = computed(() => (bannerData.value && bannerData.value.length > 0 ? bannerData.value[0] : null));

const filteredProperties = computed(() => {
  const list = Array.isArray(propsData.value) ? propsData.value : [];
  return list.filter((p: any) => {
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
</script>
