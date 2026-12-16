/* 서비스 메뉴와 기존 /herb/ 랜딩의 헤더 구성입니다. */
(function () {
  "use strict";

  const ITEMS = [
    { label: "탄생 약초", action: "navigate", view: "discover", target: "birth-experience" },
    { label: "상품 둘러보기", action: "navigate", view: "products" },
    { label: "박스 상품", action: "navigate", view: "boxes" },
  ];

  const LEGACY_ITEMS = [
    { key: "game", label: "약초GO" },
    { key: "birth", label: "탄생 약초", href: "/#birth-experience", action: "scroll-to", target: "birth-experience" },
    { key: "taste", label: "취향·도감", href: "/#/taste", action: "navigate", view: "taste", current: ["taste"] },
    { key: "boxes", label: "박스 상품", href: "/#/boxes", action: "choose-box", boxType: "basic", current: ["boxes", "order"] },
    { key: "test-results", label: "신제품 테스트", href: "/#test-results", action: "scroll-to", target: "test-results", current: ["test-results"] },
    { key: "seller", label: "사업주", href: "/#/seller", action: "navigate", view: "seller", current: ["seller"] },
  ];

  function renderLegacyHeader(view = "discover") {
    const menu = LEGACY_ITEMS.map((item) => {
      if (!item.href) return `<button type="button" class="inside-nav-link" disabled>${item.label}</button>`;
      const active = item.current?.includes(view);
      return `<a class="inside-nav-link${active ? " is-active" : ""}" href="${item.href}"${active ? ' aria-current="page"' : ""}>${item.label}</a>`;
    }).join("");

    return `
      <header class="inside-top ${view === "discover" ? "is-home" : "is-subpage"}">
        <a class="inside-brand" href="/" data-action="navigate" data-view="discover" aria-label="HERB DISCOVERY 홈">HERB DISCOVERY<small>GEUMSAN</small></a>
        <nav class="inside-nav" aria-label="주요 메뉴">${menu}</nav>
        <a class="inside-order-link" href="/#/boxes/basic" data-action="choose-box" data-box-type="basic">랜덤 박스 주문</a>
      </header>`;
  }

  window.HerbNavigation = { items: ITEMS };

  const legacyMount = document.getElementById("global-site-navigation");
  if (legacyMount) legacyMount.innerHTML = renderLegacyHeader("discover");
})();
