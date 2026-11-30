// Slide cho 2 banner vè hai bên (LeftFlyerBanner) theo từng trang.
// Banner của chính trang đó (Quản Trị → Banner Quảng Cáo: chọn trang + vị trí Trái/Phải) hiện trước,
// sau đó nối tiếp banner cùng vị trí của Trang Chủ để luôn có nhiều ảnh chuyển; không có gì thì dùng ảnh mặc định.
const DEFAULT_LEFT = [
  { title: 'VINHOMES HÓC MÔN', imageSrc: '/images/hero-vinhome-hocmon.jpg', badgeIcon: 'fa-tree-city', btnText: 'Dự Án Hóc Môn', link: '/du-an' },
  { title: 'NHÀ PHỐ QUẬN 11', imageSrc: '/images/banner-poster-nhapho.jpg', badgeIcon: 'fa-crown', btnText: 'Giỏ Hàng Q.11', link: '/nha-pho' },
];

const DEFAULT_RIGHT = [
  { title: 'VINHOMES CẦN GIỜ', imageSrc: '/images/hero-vinhome-cangio.jpg', badgeIcon: 'fa-water', btnText: 'Dự Án Cần Giờ', link: '/du-an' },
  { title: 'KÝ GỬI NHÀ ĐẤT VIP', imageSrc: '/images/banner-du-an.jpg', badgeIcon: 'fa-handshake', btnText: 'Ký Gửi BĐS VIP', link: '/ky-gui' },
];

export const useFlyerSlides = (page: string) => {
  const { data: pageBanners } = useFetch<any[]>('/api/banners', { query: { page }, key: `flyer-banners-${page}` });
  const { data: homeBanners } = useFetch<any[]>('/api/banners', { query: { page: 'home' }, key: 'flyer-banners-home' });

  const toSlide = (b: any) => ({
    title: b.title,
    imageSrc: b.imageUrl,
    badgeIcon: b.badgeIcon || 'fa-crown',
    btnText: b.btnText || 'Xem Chi Tiết',
    link: b.linkUrl || '/du-an',
  });

  const pick = (pos: 'left' | 'right') => {
    const atPos = (b: any) => b.isActive && (pos === 'right' ? b.position === 'right' : (!b.position || b.position === 'left'));
    const own = (pageBanners.value || []).filter((b: any) => atPos(b) && b.page === page);
    const home = page === 'home' ? [] : (homeBanners.value || []).filter(atPos);
    const seen = new Set<string>();
    const slides = [...own, ...home].map(toSlide).filter((s) => {
      const k = `${s.imageSrc}|${s.title}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return slides.length ? slides : (pos === 'right' ? DEFAULT_RIGHT : DEFAULT_LEFT);
  };

  return {
    leftSlides: computed(() => pick('left')),
    rightSlides: computed(() => pick('right')),
  };
};
