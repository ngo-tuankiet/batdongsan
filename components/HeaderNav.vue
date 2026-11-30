<template>
  <header class="site-header">
    <div class="container header-container">
      <NuxtLink to="/" class="brand-logo" @click="handleLogoClick" title="Bến Thành Land - Lên đầu trang">
        <div class="logo-img-wrapper">
          <img src="/images/logo-ben-thanh.png" alt="Bến Thành Land" class="header-brand-img" />
        </div>
        <div class="logo-words">
          <h1>BẾN THÀNH <span class="gold-text">LAND</span></h1>
        </div>
      </NuxtLink>

      <ul class="main-nav">
        <li><NuxtLink to="/" class="nav-link">Trang Chủ</NuxtLink></li>

        <!-- Gộp Nhà Phố & Dự Án thành Mua Bán (có menu chọn Nhà Phố / Dự Án) -->
        <li
          class="nav-dropdown-item"
          @mouseenter="buyMenuOpen = true"
          @mouseleave="buyMenuOpen = false"
        >
          <NuxtLink
            to="/mua-ban"
            class="nav-link nav-dropdown-trigger"
            :class="{ active: isBuyRoute }"
            @click="buyMenuOpen = false"
          >
            Mua Bán <i class="fa-solid fa-chevron-down nav-caret"></i>
          </NuxtLink>
          <div class="nav-dropdown-menu" :class="{ open: buyMenuOpen }">
            <NuxtLink to="/mua-ban" class="nav-dropdown-link" @click="buyMenuOpen = false">
              <i class="fa-solid fa-layer-group"></i> Tất Cả Mua Bán
            </NuxtLink>
            <NuxtLink to="/mua-ban?type=nha-pho" class="nav-dropdown-link" @click="buyMenuOpen = false">
              <i class="fa-solid fa-house-chimney"></i> Nhà Phố
            </NuxtLink>
            <NuxtLink to="/mua-ban?type=du-an" class="nav-dropdown-link" @click="buyMenuOpen = false">
              <i class="fa-solid fa-building"></i> Dự Án
            </NuxtLink>
          </div>
        </li>

        <!-- Chỗ Dự Án đổi thành Cho Thuê -->
        <li><NuxtLink to="/cho-thue" class="nav-link">Cho Thuê</NuxtLink></li>

        <li><NuxtLink to="/doi-ngu-chuyen-vien" class="nav-link">Đội Ngũ Hỗ Trợ Tư Vấn</NuxtLink></li>
        <li><NuxtLink to="/tin-tuc" class="nav-link">Tin Tức</NuxtLink></li>
        <li><NuxtLink to="/ky-gui" class="nav-link">Ký Gửi Nhà Đất</NuxtLink></li>
        <li><NuxtLink to="/ve-chung-toi" class="nav-link">Về Chúng Tôi</NuxtLink></li>
      </ul>

      <div class="header-actions">
        <!-- Nút Đổi Theme Sáng / Tối -->
        <button class="theme-toggle-btn" @click="toggleTheme" :title="theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'">
          <i :class="theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon'"></i>
        </button>

        <!-- Nút Quản Trị Admin -->
        <NuxtLink to="/admin" class="btn btn-admin" title="Bảng quản trị">
          <i class="fa-solid fa-user-shield"></i> <span class="header-admin-text">Quản Trị</span>
        </NuxtLink>

        <!-- Hotline Sàn -->
        <a href="tel:0901355446" class="btn btn-gold header-hotline-btn" style="padding: 9px 18px; font-size: 0.85rem;">
          <i class="fa-solid fa-phone"></i> 0901.355.446
        </a>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';

const route = useRoute();
const router = useRouter();
const { theme, toggleTheme, initTheme } = useTheme();
const buyMenuOpen = ref(false);

const isBuyRoute = computed(() =>
  route.path === '/mua-ban' || route.path === '/nha-pho' || route.path === '/du-an'
);

const handleLogoClick = (e: MouseEvent) => {
  if (route.path === '/') {
    e.preventDefault();
    if (import.meta.client) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  } else {
    router.push('/');
    if (import.meta.client) {
      setTimeout(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 100);
    }
  }
};

onMounted(() => {
  initTheme();
});
</script>

<style scoped>
.nav-dropdown-item {
  position: relative;
}

.nav-dropdown-trigger {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.nav-caret {
  font-size: 0.65rem;
  transition: transform 0.2s ease;
}

.nav-dropdown-item:hover .nav-caret {
  transform: rotate(180deg);
}

.nav-dropdown-menu {
  position: absolute;
  top: calc(100% + 10px);
  left: 0;
  min-width: 190px;
  background: var(--bg-card, #ffffff);
  border: 1px solid var(--border-gold, rgba(212, 175, 55, 0.35));
  border-radius: 10px;
  padding: 6px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);
  opacity: 0;
  visibility: hidden;
  transform: translateY(6px);
  transition: all 0.2s ease;
  z-index: 9999;
}

.nav-dropdown-item:hover .nav-dropdown-menu,
.nav-dropdown-menu.open {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

.nav-dropdown-link {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 12px;
  border-radius: 7px;
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--text-main, #1e293b);
  text-decoration: none;
  transition: background 0.18s ease, color 0.18s ease;
}

.nav-dropdown-link i {
  color: var(--gold-primary, #d4af37);
  width: 16px;
  text-align: center;
}

.nav-dropdown-link:hover {
  background: rgba(212, 175, 55, 0.12);
  color: var(--gold-primary, #d4af37);
}
</style>
