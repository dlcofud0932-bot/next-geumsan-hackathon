/* 메인과 하위 화면, 기존 /herb/ 랜딩이 함께 쓰는 단일 GNB 구성입니다. */
(function () {
  "use strict";

  const ITEMS = [
    { key: "explore", label: "약초GO", href: "/?view=explore", action: "navigate", view: "explore" },
    { key: "birth", label: "탄생 약초", href: "/#birth-experience", action: "home-section", target: "birth-experience" },
    { key: "boxes", label: "발견 박스", href: "/?view=boxes&box=basic", action: "choose-box", boxType: "basic" },
    { key: "test-results", label: "신제품 테스트", href: "/#test-results", action: "home-section", target: "test-results" },
    { key: "seller", label: "사업주", href: "/?view=seller", action: "navigate", view: "seller" },
  ];

  function activeKeyForView(view) {
    if (view === "explore") return "explore";
    if (view === "boxes" || view === "order") return "boxes";
    if (view === "test-results") return "test-results";
    if (view === "seller") return "seller";
    return "";
  }

  function renderHeader(view = "discover") {
    const activeKey = view === "discover" ? "" : activeKeyForView(view);
    const menu = ITEMS.map((item) => {
      const active = item.key === activeKey;
      const actionData = item.action === "navigate"
        ? `data-view="${item.view}"`
        : item.action === "home-section"
          ? `data-target="${item.target}"`
          : `data-box-type="${item.boxType}"`;
      return `<a class="inside-nav-link ${active ? "is-active" : ""}" href="${item.href}" data-action="${item.action}" ${actionData}${active ? ' aria-current="page"' : ""}>${item.label}</a>`;
    }).join("");

    return `
      <header class="inside-top ${view === "discover" ? "is-home" : "is-subpage"}">
        <a class="inside-brand" href="/" data-action="navigate" data-view="discover" aria-label="HERB DISCOVERY 홈">HERB DISCOVERY<small>GEUMSAN</small></a>
        <nav class="inside-nav" aria-label="주요 메뉴">${menu}</nav>
        <a class="inside-order-link" href="/?view=boxes&box=basic" data-action="choose-box" data-box-type="basic">발견 박스 주문</a>
      </header>`;
  }

  window.HerbNavigation = { renderHeader, items: ITEMS };

  const legacyMount = document.getElementById("global-site-navigation");
  if (legacyMount) legacyMount.innerHTML = renderHeader("discover");
})();
