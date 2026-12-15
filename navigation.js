/* 메인과 하위 화면, 기존 /herb/ 랜딩이 함께 쓰는 단일 GNB 구성입니다. */
(function () {
  "use strict";

  const ITEMS = [
    { key: "game", label: "약초GO" },
    { key: "birth", label: "탄생 약초", href: "/#birth-experience", action: "scroll-to", target: "birth-experience" },
    { key: "taste", label: "취향·도감", href: "/#/taste", action: "navigate", view: "taste", current: ["taste"] },
    { key: "boxes", label: "발견 박스", href: "/#/boxes", action: "choose-box", boxType: "basic", current: ["boxes", "order"] },
    { key: "test-results", label: "신제품 테스트", href: "/#test-results", action: "scroll-to", target: "test-results", current: ["test-results"] },
    { key: "seller", label: "사업주", href: "/#/seller", action: "navigate", view: "seller", current: ["seller"] },
  ];

  function renderHeader(view = "discover") {
    const menu = ITEMS.map((item) => {
      if (!item.href) return `<button type="button" class="inside-nav-link" disabled>${item.label}</button>`;
      const active = item.current?.includes(view);
      return `<a class="inside-nav-link${active ? " is-active" : ""}" href="${item.href}"${active ? ' aria-current="page"' : ""}>${item.label}</a>`;
    }).join("");

    return `
      <header class="inside-top ${view === "discover" ? "is-home" : "is-subpage"}">
        <a class="inside-brand" href="/" data-action="navigate" data-view="discover" aria-label="HERB DISCOVERY 홈">HERB DISCOVERY<small>GEUMSAN</small></a>
        <nav class="inside-nav" aria-label="주요 메뉴">${menu}</nav>
        <a class="inside-order-link" href="/#/boxes/basic" data-action="choose-box" data-box-type="basic">발견 박스 주문</a>
      </header>`;
  }

  window.HerbNavigation = { renderHeader, items: ITEMS };

  const legacyMount = document.getElementById("global-site-navigation");
  if (legacyMount) legacyMount.innerHTML = renderHeader("discover");
})();
