(function () {
  "use strict";

  const DATA = window.HERB_DATA;
  const ROOT = document.getElementById("app");
  const PREFIX = "herb-discovery.v1.";
  const BOX_ITEMS = 4;
  const LAUNCH_ITEMS = 2;
  const SEASON_DISCOUNT = 10;
  const BOX_PRICES = { basic: 24900, birthday: 27900, gift: 27900, test: 10000 };
  const BOX_TITLES = { basic: "약초 랜덤 박스", birthday: "탄생 약초 랜덤 박스", gift: "선물 선택 박스", test: "신제품 런칭 박스" };
  const boxItems = (type) => (type === "test" ? LAUNCH_ITEMS : BOX_ITEMS);
  const VIEW_NAMES = ["discover", "taste", "products", "boxes", "order", "test-results", "seller", "popular"];
  const PRIMARY_NAV = window.HerbNavigation.items;
  const HOME_SECTIONS = ["birth-experience", "shop", "test-results"];
  const HERB_GO_AVAILABLE = false;
  /* K-허준 게임 주소. 같은 폴더의 k-heojun.html로 간다. 따로 배포하면 그 주소로 바꾼다. */
  const K_HEOJUN_URL = "k-heojun.html";
  const TASTE_OPTIONS = ["구수함", "담백함", "향긋함", "쌉싸름함", "쌉쌀함", "풀 향", "상쾌함", "은은한 단맛", "새콤달콤", "깊은 단맛"];
  const AROMA_OPTIONS = ["향긋함", "진한 향", "담백한 향", "은은한 뿌리 향", "진한 풀 향", "시원한 향", "열매 향", "은은한 향"];
  const FORM_OPTIONS = ["차", "원액", "청", "스낵"];

  function loadValue(key, fallback) {
    try {
      const saved = window.localStorage.getItem(PREFIX + key);
      return saved === null ? fallback : JSON.parse(saved);
    } catch (_error) {
      return fallback;
    }
  }

  function saveValue(key, value) {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (_error) {
      return false;
    }
  }

  function normalizeReactionRecords(records) {
    const unique = new Map();
    (Array.isArray(records) ? records : []).forEach((record) => {
      if (!record || !record.orderId || !record.productId) return;
      if (!["like", "dislike", null].includes(record.reaction)) return;
      const updatedAt = Number.isFinite(Date.parse(record.updatedAt))
        ? new Date(record.updatedAt).toISOString()
        : new Date(0).toISOString();
      const normalized = {
        orderId: String(record.orderId),
        productId: String(record.productId),
        reaction: record.reaction,
        updatedAt,
      };
      const key = `${normalized.orderId}::${normalized.productId}`;
      const previous = unique.get(key);
      if (!previous || Date.parse(normalized.updatedAt) >= Date.parse(previous.updatedAt)) unique.set(key, normalized);
    });
    return [...unique.values()].sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt));
  }

  const firstProduct = DATA.products.find((product) => product.available) || DATA.products[0];
  const initialRoute = routeFromAddress();
  let renderedLocation = window.location.href;
  const state = {
    view: initialRoute.view,
    orderId: initialRoute.orderId,
    popularId: initialRoute.popularId,
    month: Number(loadValue("month", 10)) || 10,
    draftMonth: Number(loadValue("month", 10)) || 10,
    orders: Array.isArray(loadValue("orders", [])) ? loadValue("orders", []) : [],
    reviews: Array.isArray(loadValue("reviews", [])) ? loadValue("reviews", []) : [],
    reactions: normalizeReactionRecords(loadValue("reactions", [])),
    businessProducts: Array.isArray(loadValue("businessProducts", [])) ? loadValue("businessProducts", []) : [],
    testCampaigns: Array.isArray(loadValue("testCampaigns", [])) ? loadValue("testCampaigns", []) : [],
    tasteProfile: loadValue("tasteProfile", null),
    herbGo: loadValue("herbGo", { discoveredHerbIds: [], lastHerbId: null }),
    lastOrderId: loadValue("lastOrderId", ""),
    boxType: initialRoute.boxType,
    boxCount: 1,
    giftItems: Array.isArray(loadValue("giftItems", [])) ? loadValue("giftItems", []) : [],
    boxConfiguring: Boolean(initialRoute.boxType),
    testCampaignId: loadValue("testCampaignId", ""),
    includePresentation: loadValue("includePresentation", true) !== false,
    planLoading: false,
    sellerTargetKey: loadValue(
      "sellerTargetKey",
      firstProduct ? `product:${firstProduct.id}` : `herb:${DATA.herbs[0].id}`
    ),
    planRequest: null,
    planOutput: null,
    detail: null,
    orderSubmitting: false,
    storageWarning: false,
    homeFilter: "all",
    notice: "",
  };
  state.tasteProfile = state.tasteProfile && typeof state.tasteProfile === "object"
    ? { ...profileDefaults(), ...state.tasteProfile }
    : null;
  state.herbGo = state.herbGo && typeof state.herbGo === "object"
    ? {
        discoveredHerbIds: Array.isArray(state.herbGo.discoveredHerbIds) ? state.herbGo.discoveredHerbIds : [],
        lastHerbId: state.herbGo.lastHerbId || null,
      }
    : { discoveredHerbIds: [], lastHerbId: null };
  state.businessProducts = state.businessProducts.filter((product) => product && product.id && !DATA.products.some((entry) => entry.id === product.id));
  state.testCampaigns = state.testCampaigns.filter((campaign) => campaign && campaign.id && campaign.productId);
  let homeMotionCleanup = null;
  let homeScroll = null;
  const floatingEntered = { popular: false, recommend: false };
  let detailOpener = null;

  const INSIDE_BOX_PART_IMAGES = {
    lid: "/reference-assets/inside-box/01-lid.webp",
    cards: "/reference-assets/inside-box/02-cards.webp",
    herb: "/reference-assets/inside-box/03-herb.webp",
    jar: "/reference-assets/inside-box/04-jar.webp",
    base: "/reference-assets/inside-box/05-base.webp",
  };

  /* 첫 화면 박스 주변에 놓이는 약초. 좌표는 insideBoxParts와 같은 장면 좌표(중심 x·y, 폭)이고
     dx·dy는 박스가 열릴 때 물러나는 방향이다. back은 박스 뒤, closing은 마지막 장면에도 다시 나온다. */
  const HERO_HERBS = [
    { file: "herb-mint.webp", cx: 277, cy: 1332, w: 253, ratio: 0.551, dx: -260, dy: 10, back: true, closing: true },
    { file: "herb-doraji.webp", cx: 785, cy: 1315, w: 238, ratio: 0.629, dx: 280, dy: -10, back: true, closing: true },
    { file: "herb-slices.webp", cx: 353, cy: 1486, w: 167, ratio: 0.454, dx: -190, dy: 170, back: false, closing: false },
    { file: "herb-omija.webp", cx: 734, cy: 1466, w: 266, ratio: 0.565, dx: 220, dy: 170, back: false, closing: false },
  ];

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => {
      const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
      return entities[character];
    });
  }

  function money(value) {
    return `${new Intl.NumberFormat("ko-KR").format(Number(value) || 0)}원`;
  }

  /* 고른 달에 출하하는 약초로 만든 상품은 출하 시기 할인가로 판다. 화면과 주문 금액이 항상 같은 값을 쓴다. */
  function isInSeason(product, month = selectedMonth()) {
    const birthHerbId = getBirthHerb(month)?.id;
    return [product.herbId, ...(product.herbIds || [])].some((id) => id && (id === birthHerbId || getHerb(id)?.harvestMonths?.includes(month)));
  }

  /* 아직 출시하지 않은 신제품은 할인하지 않는다. 할인가는 100원 단위로 내림해 적힌 할인율보다 덜 깎이지 않게 한다. */
  function isOnSale(product, month) {
    return Boolean(product?.available && isInSeason(product, month));
  }

  function salePrice(product) {
    const price = Number(product?.price) || 0;
    return isOnSale(product) ? Math.floor((price * (100 - SEASON_DISCOUNT)) / 10000) * 100 : price;
  }

  function renderPrice(product) {
    const sale = salePrice(product);
    if (sale >= Number(product.price)) return `<span class="price-line"><strong>${money(sale)}</strong></span>`;
    return `<span class="price-line"><del><span class="visually-hidden">원래 가격 </span>${money(product.price)}</del> <strong><span class="visually-hidden">할인 가격 </span>${money(sale)}</strong> <em>${SEASON_DISCOUNT}%</em></span>`;
  }

  function renderSeasonNote() {
    const month = selectedMonth();
    const herbs = [...new Set(availableProducts().filter((product) => isOnSale(product, month)).map((product) => getHerb(product.herbId)?.shortName).filter(Boolean))];
    return herbs.length ? `<p class="season-sale-note"><b>${month}월 출하 약초 ${SEASON_DISCOUNT}% 할인</b><span>${herbs.map(escapeHtml).join(" · ")} 상품을 할인가로 만나 보세요.</span></p>` : "";
  }

  function getHerb(id) {
    return DATA.herbs.find((herb) => herb.id === id) || null;
  }

  /* 선물 선택 박스에만 담는 약초 한 봉. 따로 팔지 않아서 가격과 평가가 없다. */
  const HERB_POUCHES = DATA.herbs.map((herb) => ({
    id: `herb-${herb.id}`,
    herbId: herb.id,
    name: `${herb.shortName} 한 봉`,
    format: herb.kind || "약초",
    flavor: (herb.tastes || []).join(" · "),
    imageKey: `herbs/${herb.id}`,
    isHerb: true,
    available: false,
  }));

  function getProduct(id) {
    return [...DATA.products, ...state.businessProducts, ...HERB_POUCHES].find((product) => product.id === id) || null;
  }

  function getBirthHerb(month = state.month) {
    if (!month) return null;
    const match = DATA.harvestCalendar.find((entry) => Number(entry.month) === Number(month));
    return match ? getHerb(match.herbId) : null;
  }

  function giftChoices() {
    return [...HERB_POUCHES, ...availableProducts()];
  }

  function selectedGiftItems() {
    const choices = giftChoices();
    return [...new Set(state.giftItems)].map((id) => choices.find((item) => item.id === id)).filter(Boolean).slice(0, BOX_ITEMS);
  }

  function availableProducts() {
    return [...DATA.products, ...state.businessProducts].filter((product) => product.available);
  }

  function getOpenTestCampaigns() {
    return state.testCampaigns.filter((campaign) => {
      const product = getProduct(campaign.productId);
      const remaining = Math.max(0, Number(campaign.sampleSupply) - campaignSampleCount(campaign.id));
      return campaign.status === "open" && remaining > 0 && product && product.testEligible && product.saleableConfirmed && productsAllowedByProfile([product]).length > 0;
    });
  }

  function campaignSampleCount(campaignId) {
    return state.orders.reduce((total, order) => {
      if (order.testCampaignId !== campaignId) return total;
      return total + (order.boxes || []).reduce((boxTotal, box) => {
        const campaign = getCampaign(campaignId);
        return boxTotal + ((box.productIds || []).includes(campaign?.productId) ? 1 : 0);
      }, 0);
    }, 0);
  }

  function getCampaign(id) {
    return state.testCampaigns.find((campaign) => campaign.id === id) || null;
  }

  function profileDefaults() {
    return {
      tastes: [],
      aromas: [],
      forms: [],
      maxPrice: 0,
      excludedProductIds: [],
      excludedIngredients: "",
      updatedAt: null,
    };
  }

  function profileText(product) {
    const herb = getHerb(product.herbId);
    return [
      product.name,
      product.format,
      product.flavor,
      product.aroma,
      product.ingredients,
      ...(product.tastes || []),
      ...(product.aromas || []),
      ...(herb?.tastes || []),
      ...(herb?.aromas || []),
    ].filter(Boolean).join(" ").toLocaleLowerCase("ko-KR");
  }

  function latestReactionsByProduct() {
    const latest = new Map();
    state.reactions.forEach((reaction) => {
      const current = latest.get(reaction.productId);
      if (!current || Date.parse(reaction.updatedAt) >= Date.parse(current.updatedAt)) {
        latest.set(reaction.productId, reaction);
      }
    });
    return latest;
  }

  function activeLatestReactions() {
    return [...latestReactionsByProduct().values()].filter((reaction) => reaction.reaction === "like" || reaction.reaction === "dislike");
  }

  function reactionForOrder(orderId, productId) {
    return state.reactions.find((reaction) => reaction.orderId === orderId && reaction.productId === productId)?.reaction || null;
  }

  function hasPersonalizationSignals(profile = state.tasteProfile) {
    const selectedProfile = profile || profileDefaults();
    const hasProfileSignal = [
      ...(selectedProfile.tastes || []),
      ...(selectedProfile.aromas || []),
      ...(selectedProfile.forms || []),
      ...(selectedProfile.excludedProductIds || []),
      Number(selectedProfile.maxPrice) > 0 ? "price" : "",
      String(selectedProfile.excludedIngredients || "").trim(),
    ].some(Boolean);
    return hasProfileSignal || activeLatestReactions().length > 0;
  }

  function productTraitTags(product) {
    const herbIds = [...new Set([product.herbId, ...(product.herbIds || [])].filter(Boolean))];
    const herbs = herbIds.map(getHerb).filter(Boolean);
    const tasteText = [product.flavor, ...(product.tastes || []), ...herbs.flatMap((herb) => herb.tastes || [])]
      .filter(Boolean).join(" ").toLocaleLowerCase("ko-KR");
    const aromaText = [product.aroma, ...(product.aromas || []), ...herbs.flatMap((herb) => herb.aromas || [])]
      .filter(Boolean).join(" ").toLocaleLowerCase("ko-KR");
    return {
      tastes: TASTE_OPTIONS.filter((tag) => tasteText.includes(tag.toLocaleLowerCase("ko-KR"))),
      aromas: AROMA_OPTIONS.filter((tag) => aromaText.includes(tag.toLocaleLowerCase("ko-KR"))),
    };
  }

  function likedProductSimilarity(product) {
    const productTags = productTraitTags(product);
    const likedProducts = activeLatestReactions()
      .filter((reaction) => reaction.reaction === "like")
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .map((reaction) => getProduct(reaction.productId))
      .filter((liked) => liked && liked.id !== product.id);
    for (const liked of likedProducts) {
      const likedTags = productTraitTags(liked);
      const shared = [
        ...productTags.tastes.filter((tag) => likedTags.tastes.includes(tag)),
        ...productTags.aromas.filter((tag) => likedTags.aromas.includes(tag)),
      ];
      if (shared.length) return { product: liked, traits: [...new Set(shared)] };
    }
    return null;
  }

  function latestBasicBoxProductIds() {
    const previous = [...state.orders]
      .filter((order) => order.boxType === "basic" && Array.isArray(order.boxes))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    return new Set((previous?.boxes || []).flatMap((box) => box.productIds || []));
  }

  function isProductExcluded(product, profile = state.tasteProfile || profileDefaults()) {
    if ((profile.excludedProductIds || []).includes(product.id)) return true;
    const tokens = String(profile.excludedIngredients || "")
      .split(/[\s,，、/]+/)
      .map((token) => token.trim().toLocaleLowerCase("ko-KR"))
      .filter(Boolean);
    const ingredientText = [product.ingredients, product.allergens, product.name].filter(Boolean).join(" ").toLocaleLowerCase("ko-KR");
    return tokens.some((token) => ingredientText.includes(token));
  }

  function productsAllowedByProfile(products = availableProducts(), profile = state.tasteProfile || profileDefaults()) {
    return products.filter((product) => {
      if (isProductExcluded(product, profile)) return false;
      const maxPrice = Number(profile.maxPrice) || 0;
      return !maxPrice || salePrice(product) <= maxPrice;
    });
  }

  function scoreProduct(product, profile = state.tasteProfile || profileDefaults(), options = {}) {
    const text = profileText(product);
    let score = 0;
    const reasons = [];
    const directReaction = options.personalize ? latestReactionsByProduct().get(product.id) : null;
    if (directReaction?.reaction === "like") {
      score += 3;
      reasons.push("이전에 따봉을 남긴 상품이에요");
    } else if (directReaction?.reaction === "dislike") {
      score -= 3;
      reasons.push("이전에 비추를 남겨 추천 순위를 낮췄어요");
    } else if (options.personalize) {
      const similar = likedProductSimilarity(product);
      if (similar) {
        score += 2;
        reasons.push(`따봉한 ${window.HerbPlanner.withJosa(similar.product.name, "과", "와")} ${similar.traits.join("·")} 특성이 비슷해요`);
      }
    }
    const tasteMatches = (profile.tastes || []).filter((taste) => text.includes(String(taste).toLocaleLowerCase("ko-KR")));
    const aromaMatches = (profile.aromas || []).filter((aroma) => text.includes(String(aroma).toLocaleLowerCase("ko-KR")));
    const formMatches = (profile.forms || []).filter((form) => product.format === form || (product.formats || []).includes(form));
    if (tasteMatches.length) {
      score += tasteMatches.length * 3;
      reasons.push(`선호 맛: ${tasteMatches.join("·")}`);
    }
    if (aromaMatches.length) {
      score += aromaMatches.length * 2;
      reasons.push(`선호 향: ${aromaMatches.join("·")}`);
    }
    if (formMatches.length) {
      score += 2;
      reasons.push(`선호 형태: ${formMatches.join("·")}`);
    }
    if (Number(profile.maxPrice) > 0 && salePrice(product) <= Number(profile.maxPrice)) {
      score += 1;
      reasons.push("설정한 가격 범위");
    }
    if (options.penalizeRecentBasic && activeLatestReactions().length && latestBasicBoxProductIds().has(product.id)) {
      score -= 2;
      reasons.push("직전 기본 랜덤 박스 상품이라 이번 취향 우선 후보에서 낮췄어요");
    }
    return { score, reasons };
  }

  function recommendedProducts(limit = 4) {
    const profile = state.tasteProfile || profileDefaults();
    return productsAllowedByProfile().map((product) => ({ product, ...scoreProduct(product, profile, { personalize: true }) }))
      .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name, "ko"))
      .slice(0, limit);
  }

  function storeValue(key, value) {
    const saved = saveValue(key, value);
    if (!saved) state.storageWarning = true;
    return saved;
  }

  function currentTasteProfile() {
    return { ...profileDefaults(), ...(state.tasteProfile || {}) };
  }

  function productsForHerb(herbId) {
    return availableProducts().filter((product) => product.herbId === herbId || (product.herbIds || []).includes(herbId));
  }

  function getLastOrder() {
    return (
      state.orders.find((order) => order.id === state.lastOrderId) ||
      [...state.orders].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0] ||
      null
    );
  }

  function hasPurchasedProduct(productId) {
    return state.orders.some((order) => order.productId === productId || (order.boxes || []).some((box) => (box.productIds || []).includes(productId)));
  }

  function getCurrentOrder() {
    return state.orders.find((order) => order.id === state.orderId) || getLastOrder();
  }

  function selectedMonth() {
    return Number(state.draftMonth || state.month || 10);
  }

  function productImage(product, small = false) {
    const key = product.imageKey || "pouch";
    return `/reference-assets/${key}${small ? "-s" : ""}.webp`;
  }

  /* 약초 사진: reference-assets/herbs/{약초 id}.webp, 작은 사진은 {약초 id}-s.webp */
  function herbImage(herb, small = false) {
    return `/reference-assets/herbs/${herb.id}${small ? "-s" : ""}.webp`;
  }

  function routeFromAddress() {
    const { hash, search } = window.location;
    const query = new URLSearchParams(search);
    const [route, detail] = hash.startsWith("#/")
      ? hash.slice(2).split("/")
      : [hash ? "discover" : query.get("view"), query.get("box")];
    const popularId = route === "popular" && DATA.popular.some((item) => item.id === detail) ? detail : null;
    const view = route === "explore" ? "taste" : route === "popular" && !popularId ? "discover" : VIEW_NAMES.includes(route) ? route : "discover";
    const anchor = hash.slice(1);
    const tasteTarget = detail === "herb-go" ? (HERB_GO_AVAILABLE ? "herb-go" : "taste-test")
      : detail === "taste-test" ? detail : undefined;
    return {
      view,
      targetId: view === "discover" && HOME_SECTIONS.includes(anchor) ? anchor
        : view === "taste" ? tasteTarget : undefined,
      boxType: view === "boxes" && Object.hasOwn(BOX_PRICES, detail) ? detail : null,
      orderId: view === "order" ? detail || null : null,
      popularId,
    };
  }

  function setView(view, { targetId, recordNavigation = true, boxType = null, orderId = null, popularId = null, historyState = null } = {}) {
    if (!VIEW_NAMES.includes(view)) return;
    if (recordNavigation) {
      const detail = boxType || orderId || popularId || (view === "taste" && targetId);
      const fragment = view === "discover" ? targetId || "" : "#/" + view + (detail ? "/" + detail : "");
      const url = new URL(window.location.href);
      url.searchParams.delete("view");
      url.searchParams.delete("box");
      url.hash = fragment;
      if (url.href !== window.location.href) window.history.pushState(historyState, "", url);
    }
    renderedLocation = window.location.href;
    state.detail = null;
    detailOpener = null;
    state.boxConfiguring = Boolean(boxType);
    if (boxType && state.boxType !== boxType) {
      state.boxType = boxType;
      state.boxCount = 1;
    }
    state.view = view;
    state.orderId = orderId;
    state.popularId = popularId;
    renderApp();
    const target = targetId && document.getElementById(targetId);
    if (target) {
      showServiceSection(target, true);
      return;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    focusHeading(ROOT.querySelector("main h1"));
  }

  function focusHeading(heading) {
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }

  function showServiceSection(target, moveFocus) {
    if (!target) return;
    if (moveFocus) focusHeading(target.matches("h1, h2, h3") ? target : target.querySelector("h1, h2, h3"));
    target.scrollIntoView({ block: "start" });
  }

  function randomSample(items, count) {
    const pool = [...items];
    for (let index = pool.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [pool[index], pool[swapIndex]] = [pool[swapIndex], pool[index]];
    }
    return pool.slice(0, count);
  }

  function weightedSample(items, count, weightForItem) {
    const pool = [...items];
    const selected = [];
    while (selected.length < count && pool.length) {
      const weights = pool.map((item) => Math.max(0, Number(weightForItem(item)) || 0));
      const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
      if (!totalWeight) {
        selected.push(...randomSample(pool, count - selected.length));
        break;
      }
      let threshold = Math.random() * totalWeight;
      let selectedIndex = weights.findIndex((weight) => {
        threshold -= weight;
        return threshold < 0;
      });
      if (selectedIndex < 0) selectedIndex = pool.length - 1;
      selected.push(pool.splice(selectedIndex, 1)[0]);
    }
    return selected;
  }

  /* 기본 랜덤 박스의 나머지 3개를 고를 때 쓰는 가중치: 비추 0.5, 직전 박스 상품 0.5(겹치면 0.25) */
  function randomFillWeight(product, reactionMap, recentBasicProductIds) {
    let weight = 1;
    if (reactionMap.get(product.id)?.reaction === "dislike") weight *= 0.5;
    if (recentBasicProductIds.has(product.id)) weight *= 0.5;
    return weight;
  }

  /* 시연용: 개발자 콘솔에서 herbScores()를 실행하면 평가 전후의 점수와 가중치를 비교할 수 있다. 화면에는 표시하지 않는다. */
  window.herbScores = () => {
    const profile = state.tasteProfile || profileDefaults();
    const active = activeLatestReactions().length > 0;
    const reactionMap = active ? latestReactionsByProduct() : new Map();
    const recent = active ? latestBasicBoxProductIds() : new Set();
    const rows = productsAllowedByProfile().map((product) => {
      const base = scoreProduct(product, profile).score;
      const recommended = scoreProduct(product, profile, { personalize: true }).score;
      const box = scoreProduct(product, profile, { personalize: active, penalizeRecentBasic: active }).score;
      return { 상품: product.name, "기존 점수": base, "평가 반영": recommended - base, "직전 박스 감점": box - recommended, "박스 점수": box, "추천 점수": recommended, "랜덤 가중치": randomFillWeight(product, reactionMap, recent) };
    });
    console.table(rows);
    return rows;
  };

  function chooseProfileAnchor(products, options = {}) {
    if (!products.length) return null;
    const ranked = products.map((product) => ({ product, score: scoreProduct(product, state.tasteProfile || profileDefaults(), options).score }));
    const best = Math.max(...ranked.map((entry) => entry.score));
    const hasSignal = ranked.some((entry) => entry.score !== 0);
    const matches = hasSignal ? ranked.filter((entry) => entry.score === best).map((entry) => entry.product) : products;
    return randomSample(matches, 1)[0] || null;
  }

  function allocateBoxItems(boxType, count, birthHerb, campaignId = state.testCampaignId) {
    const pool = productsAllowedByProfile();
    const campaign = boxType === "test" ? getCampaign(campaignId) : null;
    const testProduct = campaign ? getProduct(campaign.productId) : null;
    if (boxType === "test") {
      if (!campaign || campaign.status !== "open" || !testProduct || !testProduct.testEligible || !testProduct.saleableConfirmed) return null;
      if (campaignSampleCount(campaign.id) >= Number(campaign.sampleSupply)) return null;
      if (!productsAllowedByProfile([testProduct]).length) return null;
      if (count !== 1 || pool.filter((product) => product.id !== testProduct.id).length < LAUNCH_ITEMS - 1) return null;
    } else if (pool.length < BOX_ITEMS) {
      return null;
    }
    if (boxType === "birthday" && (!birthHerb || productsAllowedByProfile(productsForHerb(birthHerb.id)).length === 0)) return null;

    const boxes = [];
    const usedIds = new Set();
    for (let index = 0; index < count; index += 1) {
      let chosen = [];
      if (boxType === "test") {
        const fillers = pool.filter((product) => product.id !== testProduct.id);
        const profileAnchor = chooseProfileAnchor(fillers);
        const remaining = fillers.filter((product) => product.id !== profileAnchor?.id);
        chosen = [testProduct, ...(profileAnchor ? [profileAnchor] : []), ...randomSample(remaining, LAUNCH_ITEMS - (profileAnchor ? 2 : 1))];
      } else if (boxType === "birthday") {
        const birthdayProducts = productsAllowedByProfile(productsForHerb(birthHerb.id));
        const freshBirthdayProducts = birthdayProducts.filter((product) => !usedIds.has(product.id));
        const anchorPool = freshBirthdayProducts.length ? freshBirthdayProducts : birthdayProducts;
        const birthdayAnchor = chooseProfileAnchor(anchorPool);
        const anchor = birthdayAnchor || randomSample(anchorPool, 1)[0];
        if (!anchor) return null;
        const freshCandidates = pool.filter((product) => product.id !== anchor.id && !usedIds.has(product.id));
        const candidates = freshCandidates.length >= BOX_ITEMS - 1 ? freshCandidates : pool.filter((product) => product.id !== anchor.id);
        const profileAnchor = chooseProfileAnchor(candidates);
        const remaining = candidates.filter((product) => product.id !== profileAnchor?.id);
        chosen = [anchor, ...(profileAnchor ? [profileAnchor] : []), ...randomSample(remaining, BOX_ITEMS - (profileAnchor ? 2 : 1))];
      } else {
        const freshPool = pool.filter((product) => !usedIds.has(product.id));
        const drawPool = freshPool.length >= BOX_ITEMS ? freshPool : pool;
        const hasReactionHistory = activeLatestReactions().length > 0;
        const recentBasicProductIds = hasReactionHistory ? latestBasicBoxProductIds() : new Set();
        const reactionMap = hasReactionHistory ? latestReactionsByProduct() : new Map();
        const profileAnchor = chooseProfileAnchor(drawPool, {
          personalize: hasReactionHistory,
          penalizeRecentBasic: hasReactionHistory,
        });
        const remaining = drawPool.filter((product) => product.id !== profileAnchor?.id);
        const randomCount = BOX_ITEMS - (profileAnchor ? 1 : 0);
        const randomFill = hasReactionHistory
          ? weightedSample(remaining, randomCount, (product) => randomFillWeight(product, reactionMap, recentBasicProductIds))
          : randomSample(remaining, randomCount);
        chosen = [...(profileAnchor ? [profileAnchor] : []), ...randomFill];
      }

      if (chosen.length !== boxItems(boxType)) return null;
      chosen.forEach((product) => usedIds.add(product.id));
      boxes.push({ boxNumber: index + 1, productIds: chosen.map((product) => product.id) });
    }
    return boxes;
  }

  function characterSvg(herb, className = "") {
    const palettes = {
      sage: { backdrop: "#dce6d3", leaf: "#718965", root: "#d69a6c", blush: "#efb0a0" },
      plum: { backdrop: "#e9dbe7", leaf: "#698365", root: "#bd8c99", blush: "#e9aaa7" },
      ochre: { backdrop: "#efe1c5", leaf: "#718556", root: "#c98a53", blush: "#edaa90" },
      blue: { backdrop: "#dce9e8", leaf: "#5e846f", root: "#c78b72", blush: "#eaa99a" },
    };
    const palette = palettes[herb.color] || palettes.sage;
    const rootPaths = {
      danggui: "M100 107 C91 130 97 146 88 167 C82 182 87 192 98 187 C107 183 106 170 115 158 C120 176 119 193 131 196 C143 198 147 188 141 174 C135 157 143 143 132 124 C128 116 127 107 127 101 Z",
      jiwhang: "M101 107 C90 125 98 139 91 154 C84 171 94 187 105 181 C114 176 110 162 119 150 C125 164 122 184 136 188 C149 191 151 177 144 164 C138 152 143 137 132 120 C127 112 127 105 127 101 Z",
      deodeok: "M101 107 C93 128 99 139 91 153 C84 169 89 184 102 185 C110 185 112 173 119 160 C126 173 126 188 138 188 C151 188 151 175 144 161 C137 147 142 134 131 119 C127 112 127 105 127 101 Z",
      doraji: "M101 107 C92 125 98 140 89 158 C80 177 91 188 103 182 C111 178 111 163 118 152 C125 167 123 187 138 190 C151 192 152 179 144 165 C137 152 142 137 132 121 C127 113 127 105 127 101 Z",
    };
    const herbId = herb.id;
    const rootPath = rootPaths[herbId] || rootPaths.danggui;
    const isFlower = herbId === "doraji";
    return `
      <svg class="character-svg ${className}" viewBox="0 0 240 240" role="img" aria-label="${escapeHtml(herb.name)} 캐릭터 일러스트">
        <circle cx="120" cy="120" r="106" fill="${palette.backdrop}" />
        <circle cx="37" cy="84" r="5" fill="#fffaf0" opacity=".9" />
        <circle cx="193" cy="62" r="4" fill="#fffaf0" opacity=".8" />
        <path d="M119 108 C116 81 103 64 83 55 C79 78 91 98 114 111Z" fill="${palette.leaf}" />
        <path d="M122 108 C125 78 144 62 165 59 C164 84 148 103 124 112Z" fill="#849771" />
        <path d="M118 102 C109 77 112 57 122 43 C137 63 137 84 124 106Z" fill="#95a67c" />
        <path d="M91 67 C100 81 107 91 116 102" fill="none" stroke="#e8ebd7" stroke-width="2" opacity=".75" />
        <path d="M158 68 C147 82 137 91 125 103" fill="none" stroke="#e8ebd7" stroke-width="2" opacity=".75" />
        ${isFlower ? '<path d="M121 44 C110 35 111 25 120 21 C124 31 126 35 121 44Z M121 43 C129 31 139 32 141 41 C133 44 128 46 121 43Z M120 43 C107 43 101 51 108 58 C115 53 119 50 120 43Z" fill="#f5f0f4" stroke="#ba8ba8" stroke-width="2"/><circle cx="121" cy="43" r="4" fill="#d8a95a"/>' : ""}
        <path d="${rootPath}" fill="${palette.root}" stroke="#ab735b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M102 130 C107 136 112 137 119 137 C126 137 132 134 137 129" fill="none" stroke="#edbd8f" stroke-width="3" opacity=".7" />
        <ellipse cx="109" cy="125" rx="3.2" ry="4" fill="#3c4135" />
        <ellipse cx="131" cy="125" rx="3.2" ry="4" fill="#3c4135" />
        <path d="M113 137 Q120 144 127 137" fill="none" stroke="#744f46" stroke-width="2.5" stroke-linecap="round" />
        <circle cx="101" cy="133" r="5" fill="${palette.blush}" opacity=".7" />
        <circle cx="139" cy="133" r="5" fill="${palette.blush}" opacity=".7" />
        <path d="M74 198 Q120 184 166 198" fill="none" stroke="#fffaf0" stroke-width="3" stroke-linecap="round" opacity=".8" />
      </svg>`;
  }

  function productArtwork(product, herb) {
    return `
      <div class="product-art" aria-label="${escapeHtml(product.name)} 시연 상품 이미지">
        <img src="${productImage(product, true)}" alt="${escapeHtml(product.name)} 시연 이미지" loading="lazy" />
        <span class="product-art-label">HERB / ${escapeHtml(herb.shortName)}</span>
      </div>`;
  }

  function renderPrimaryNav() {
    const { targetId } = routeFromAddress();
    return PRIMARY_NAV.map(({ label, action, view, target }) => {
      const active = state.view === view && (!target || target === targetId);
      return `<button type="button" data-action="${action}" data-view="${view}"${target ? ' data-target="' + target + '"' : ""}${active ? ' aria-current="' + (target ? "location" : "page") + '"' : ""}>${label}</button>`;
    }).join("");
  }

  function renderHeader() {
    const orderCurrent = state.view === "order" ? ' aria-current="page"' : "";
    return `
      <header class="inside-top">
        <button class="inside-brand" type="button" data-action="navigate" data-view="discover" aria-label="HERB DISCOVERY 홈">HERB DISCOVERY<small>GEUMSAN</small></button>
        ${state.view === "seller" ? "" : `
        <button class="inside-order-link" type="button" data-action="navigate" data-view="boxes">박스 상품</button>
        <button class="service-menu-toggle" type="button" aria-controls="service-navigation" aria-expanded="false" data-action="toggle-service-menu">메뉴</button>
        <nav class="inside-nav" id="service-navigation" aria-label="주요 메뉴">
          <div class="inside-nav-main">${renderPrimaryNav()}</div>
          <button class="inside-order-history" type="button" data-action="navigate" data-view="order"${orderCurrent}>내 주문·평가</button>
        </nav>`}
      </header>`;
  }

  function dismissServiceMenu(event) {
    const toggle = ROOT.querySelector('.service-menu-toggle[aria-expanded="true"]');
    if (!toggle) return;
    const header = toggle.closest(".inside-top");
    const escape = event.type === "keydown" && event.key === "Escape" && header.contains(event.target);
    const outsideClick = event.type === "click" && !header.contains(event.target);
    const outsideFocus = event.type === "focusout" && header.contains(event.target) && !header.contains(event.relatedTarget);
    if (!escape && !outsideClick && !outsideFocus) return;
    toggle.setAttribute("aria-expanded", "false");
    if (escape && toggle.getClientRects().length) {
      event.preventDefault();
      toggle.focus();
    }
  }

  function renderServiceIntro({ title, description, actions = "", className = "" }) {
    return `
      <section class="service-intro ${className}" aria-labelledby="service-title">
        <h1 id="service-title">${title}</h1>
        <p>${description}</p>
        ${actions ? `<div class="service-intro-actions">${actions}</div>` : ""}
      </section>`;
  }

  function renderHealthSources(health) {
    return health.sources.map((source) => source.url
      ? `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">${escapeHtml(source.label)}</a>`
      : escapeHtml(source.label)).join(", ");
  }

  /* 상품 카드에 쓰는 원료 약초의 쓰임. 사업주가 직접 등록한 상품에는 붙이지 않고 입력한 맛 설명을 그대로 보여준다. */
  function productHealth(product) {
    if (product.source === "seller-input-demo") return null;
    return product.health || getHerb(product.herbId)?.health || null;
  }

  function renderHerbHealth(herb) {
    const health = herb.health;
    if (!health) return "";
    const sources = renderHealthSources(health);
    return `
          <section class="birth-health" aria-labelledby="birth-health-title">
            <h4 id="birth-health-title">건강에 이로운 점</h4>
            <strong>${escapeHtml(health.part)}</strong>
            <p>${escapeHtml(health.use)}</p>
            <p class="birth-health-care"><b>주의</b>${escapeHtml(health.care)}</p>
            <small>예로부터 전해 오는 쓰임이에요. 관련 상품의 효능을 뜻하지 않아요. 임신 중이거나 약을 먹고 있다면 의사·약사와 먼저 상담하세요.<br />출처 ${sources}</small>
          </section>`;
  }

  function renderBirthResult(herb, month = selectedMonth()) {
    const matchingProducts = productsForHerb(herb.id);
    const product = getProduct(herb.productId) || matchingProducts[0] || null;
    const tastes = herb.tastes || [];
    return `
      <article class="res" id="birth-result" data-herb="${escapeHtml(herb.id)}" aria-labelledby="birth-result-title">
        <div class="birth-result-photo">
          <img src="${herbImage(herb)}" width="900" height="900" alt="${escapeHtml(herb.name)} 연출 이미지" />
          <span class="birth-photo-stamp">HERB<br />DISCOVERY</span>
        </div>
        <div class="birth-result-copy">
          <small>YOUR BIRTH HERB · ${month}월 · 시연 매칭</small>
          <h3 id="birth-result-title">${escapeHtml(herb.name)}</h3>
          <p class="birth-result-subtitle">${escapeHtml(herb.characterTitle)} · ${escapeHtml(herb.kind || "약초")}</p>
          <div class="chips" aria-label="맛과 향 정보">${tastes.map((taste) => `<span class="chip">${escapeHtml(taste)}</span>`).join("")}</div>
          ${renderHerbHealth(herb)}
          <p class="birth-product-line">관련 상품 · <b>${product ? escapeHtml(product.name) : "연결 상품 없음"}</b> ${product ? renderPrice(product) : ""}</p>
          <div class="birth-result-actions">
            <button class="inside-btn" type="button" data-action="scroll-to" data-target="shop">관련 상품 보기</button>
            ${product ? `<button class="inside-btn is-ghost" type="button" data-action="open-product" data-product-id="${escapeHtml(product.id)}">상품 상세</button>` : `<button class="inside-btn is-ghost" type="button" data-action="navigate" data-view="products">상품 둘러보기</button>`}
            <button class="inside-btn is-ghost" type="button" data-action="choose-box" data-box-type="birthday">탄생 약초 박스</button>
            ${HERB_GO_AVAILABLE ? `<button class="inside-btn is-ghost" type="button" data-action="navigate" data-view="taste" data-target="herb-go">약초 도감 보기</button>` : ""}
          </div>
        </div>
      </article>`;
  }

  /* 전용 사진(products/{상품 id})이 없는 상품은 같은 포장 사진을 쓰므로, 원료 약초를 작게 겹쳐 구분한다. */
  function renderHerbPhoto(herb, product) {
    if (String(product.imageKey || "").startsWith("products/")) return "";
    return `<img class="inside-product-herb-photo" src="${herbImage(herb, true)}" width="280" height="280" alt="" loading="lazy" />`;
  }

  function renderCatalogCard(product, birthHerb, showBuy = true) {
    const herb = getHerb(product.herbId) || birthHerb || DATA.herbs[0];
    const health = productHealth(product);
    const isBirthMatch = birthHerb && (product.herbId === birthHerb.id || (product.herbIds || []).includes(birthHerb.id));
    return `
      <article class="inside-product-card">
        <div class="inside-product-visual"><button class="inside-product-image" type="button" data-action="open-product" data-product-id="${escapeHtml(product.id)}" aria-label="${escapeHtml(product.name)} 상세 보기"><img src="${productImage(product, true)}" alt="${escapeHtml(product.name)} 시연 이미지" loading="lazy" /></button>${isBirthMatch ? '<span class="inside-product-tag">탄생 약초와 연결</span>' : ""}<span class="inside-product-format">${escapeHtml(product.format)}</span>${renderHerbPhoto(herb, product)}</div>
        <div class="inside-product-copy"><span class="inside-product-herb">${escapeHtml(herb.name)} · ${escapeHtml(product.unit || product.format)}</span><h3>${escapeHtml(product.name)}</h3>${health ? `<p class="inside-product-health"><b>${escapeHtml(health.part)}</b>${escapeHtml(health.short)}</p>` : `<p>${escapeHtml(product.flavor)}</p>`}<div>${renderPrice(product)}<small>${isOnSale(product) ? `${selectedMonth()}월 출하 할인 · 시연가` : "시연 예시 가격"}</small></div></div>
        <div class="inside-product-actions"><button class="inside-product-detail" type="button" data-action="open-product" data-product-id="${escapeHtml(product.id)}">상품 정보</button>${showBuy ? `<button class="inside-product-buy" type="button" data-action="buy-product" data-product-id="${escapeHtml(product.id)}">${hasPurchasedProduct(product.id) ? "다시 구매" : "모의 구매"}</button>` : ""}</div>
      </article>`;
  }

  function popularImage(item) {
    return `/reference-assets/popular/${item.id}.webp`;
  }

  function renderPopular() {
    return `
        <section class="popular" id="popular" aria-labelledby="popular-title">
          <div class="popular-wash" aria-hidden="true"></div>
          <div class="popular-head"><h3 id="popular-title">요즘 많이 찾는 <br />약초 한 잔</h3><p>금산 약초로 만들 수 있는 인기 음료 세 가지예요. 카드를 누르면 상품 페이지 예시로 들어가요.</p><small>인기 근거는 2026년 언론 보도에 나온 판매 기록이에요.</small></div>
          <ol class="popular-cards">
            ${DATA.popular.map((item) => `<li><a class="popular-card" href="#/popular/${item.id}" data-action="open-popular" data-popular-id="${item.id}" data-tilt="${item.tilt}" data-tint="${item.color}" draggable="false" aria-label="${escapeHtml(item.name)}, ${escapeHtml(item.proof.join(" "))}. 예시 페이지 보기"><span><img src="${popularImage(item)}" width="840" height="1120" alt="" draggable="false" /></span><b aria-hidden="true">${escapeHtml(item.name)}</b></a><p>${item.proof.map(escapeHtml).join("<br />")}</p></li>`).join("")}
          </ol>
        </section>`;
  }

  /* 카드에서 들어가는 빈 예시 페이지. 점선 칸을 실제 상품 내용으로 바꾸면 된다. */
  function renderPopularPage() {
    const index = DATA.popular.findIndex((entry) => entry.id === state.popularId);
    const item = DATA.popular[index];
    const next = DATA.popular[(index + 1) % DATA.popular.length];
    const herbs = item.herbIds.map(getHerb).filter(Boolean);
    return `
      <main class="popular-page" style="--tint: ${item.color}; --tint-ink: ${item.ink}">
        <div class="popular-page-wrap">
          <button class="button button-outline" type="button" data-action="close-popular"><span aria-hidden="true">←</span> 인기 상품으로 돌아가기</button>
          <div class="popular-one">
            <img class="popular-hero" src="${popularImage(item)}" width="840" height="1120" alt="${escapeHtml(item.name)} 연출 이미지" />
            <div class="popular-copy">
              <h1>${escapeHtml(item.name)}</h1>
              <ul class="popular-herbs" aria-label="들어가는 금산 약초">${herbs.map((herb) => `<li><img src="${herbImage(herb, true)}" width="280" height="280" alt="" />${escapeHtml(herb.shortName || herb.name)}</li>`).join("")}</ul>
              <section class="popular-why"><h2>많이 찾는 이유</h2><p>${escapeHtml(item.why)}</p><p class="popular-source">출처 <a href="${escapeHtml(item.source.url)}" target="_blank" rel="noopener">${escapeHtml(item.source.label)}</a> · 금산 상품의 판매 기록은 아니에요.</p></section>
              <section class="popular-blank"><h2>상품 내용</h2><p>아직 비어 있는 예시 페이지예요. 아래 칸에 상품 내용을 채우면 돼요.</p><ul><li>상품 소개</li><li>맛과 향</li><li>가격과 용량</li></ul></section>
              <button class="button button-dark" type="button" data-action="open-popular" data-popular-id="${next.id}">다음: ${escapeHtml(next.name)}</button>
            </div>
          </div>
        </div>
      </main>`;
  }

  /* 그림이 커지며 페이지로 들어가고, 뒤로 가면 카드 자리로 돌아온다. */
  function morphPopular(from, swap, findTarget) {
    const rect = from?.getBoundingClientRect();
    const source = rect && rect.bottom > 0 && rect.top < window.innerHeight ? from : null;
    if (!document.startViewTransition || document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      swap();
      return;
    }
    let target = null;
    if (source) source.style.viewTransitionName = "popular-picture";
    const transition = document.startViewTransition(() => {
      if (source) source.style.viewTransitionName = "";
      swap();
      target = source && findTarget();
      if (target) target.style.viewTransitionName = "popular-picture";
    });
    transition.ready.catch(() => {});
    transition.finished.catch(() => {}).finally(() => { if (target) target.style.viewTransitionName = ""; });
  }

  const popularCard = (id) => ROOT.querySelector(`.popular-card[data-popular-id="${id}"]`);

  function openPopular(id, control) {
    const depth = state.view === "popular" ? window.history.state?.popularDepth || 0 : 0;
    if (state.view === "discover") {
      homeScroll = window.scrollY;
      window.history.scrollRestoration = "manual";
    }
    morphPopular(control?.querySelector("img"), () => setView("popular", { popularId: id, historyState: { popularDepth: depth + 1 } }), () => ROOT.querySelector(".popular-hero"));
  }

  function returnToPopular(leave, id) {
    morphPopular(ROOT.querySelector(".popular-hero"), () => {
      leave();
      if (homeScroll === null) document.getElementById("popular")?.scrollIntoView({ block: "center", behavior: "instant" });
      else window.scrollTo({ top: homeScroll, behavior: "instant" });
      homeScroll = null;
      popularCard(id)?.focus({ preventScroll: true });
    }, () => popularCard(id)?.querySelector("img"));
  }

  function closePopular() {
    const depth = window.history.state?.popularDepth || 0;
    if (depth && homeScroll !== null) window.history.go(-depth);
    else returnToPopular(() => setView("discover"), state.popularId);
  }

  /* 카드 움직임: 커서가 가까울수록(0~1) 끌려오며 기울고, 옆 카드는 비켜주고, 카드 색이 배경에 번진다. */
  function initPopularMotion() {
    return initFloatingCards(document.getElementById("popular"), "popular", { amount: 1, idle: 1 });
  }

  function initRecommendMotion() {
    return initFloatingCards(ROOT.querySelector("[data-recommend-stage]"), "recommend", { amount: .55, idle: 0 });
  }

  /* amount: 움직임의 크기, idle: 가만히 있을 때의 흔들림. 추천 카드는 정보를 읽는 곳이라 커서가 다가올 때만 작게 움직인다. */
  function initFloatingCards(panel, key, { amount, idle }) {
    if (!panel) return null;
    const wash = panel.querySelector(".popular-wash");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const clamp = (value) => Math.max(-1, Math.min(1, value));
    const smooth = (value) => { const u = Math.max(0, Math.min(1, value)); return u * u * (3 - 2 * u); };
    const cards = [...panel.querySelectorAll(".popular-card")].map((element, index) => ({
      element, index, slot: element.parentElement, inner: element.firstElementChild, tilt: Number(element.dataset.tilt), tint: element.dataset.tint, phase: index * 1.7,
      now: { x: 0, y: 0, r: 0, s: 1, a: 0, b: 0 }, speed: { x: 0, y: 0, r: 0, s: 0, a: 0, b: 0 },
    }));
    const glow = { x: 0, y: 0 };
    let pointer = null;
    let focused = null;
    let width = 0;
    let frame = 0;
    let last = 0;
    let started = 0;

    function measure() {
      const box = panel.getBoundingClientRect();
      width = box.width;
      cards.forEach((card) => {
        const slot = card.slot.getBoundingClientRect();
        card.w = card.element.offsetWidth;
        card.h = card.element.offsetHeight;
        card.x = slot.left - box.left + card.element.offsetLeft + card.w / 2;
        card.y = slot.top - box.top + card.element.offsetTop + card.h / 2;
      });
    }

    function draw(time, step, snap) {
      const seconds = (time - started) / 1000;
      const box = panel.getBoundingClientRect();
      const mouse = pointer && { x: pointer.x - box.left, y: pointer.y - box.top };
      const reach = Math.max(150, Math.min(width, 620) * .34);
      let top = null;
      cards.forEach((card) => {
        card.dx = mouse ? mouse.x - card.x : 0;
        card.dy = mouse ? mouse.y - card.y : 0;
        card.near = focused === card.element ? 1 : mouse ? smooth(1 - Math.max(0, Math.hypot(card.dx, card.dy * .8) - card.w * .5) / reach) : 0;
        if (focused === card.element) card.dx = card.dy = 0;
        const distance = focused === card.element ? -1 : Math.hypot(card.dx / card.w, card.dy / card.h);
        if (card.near > .5 && (!top || distance < top.distance)) top = Object.assign(card, { distance });
      });
      const driftX = mouse ? mouse.x / width - .5 : 0;
      const driftY = mouse ? mouse.y / Math.max(1, box.height) - .5 : 0;
      cards.forEach((card) => {
        const near = card.near;
        const active = card === top;
        const goal = {
          x: (card.dx * .15 * near - driftX * 12 + Math.cos(seconds * .5 + card.phase) * 3 * idle) * amount,
          y: (card.dy * .15 * near - driftY * 12 + Math.sin(seconds * .8 + card.phase) * 5 * (1 - near * .7) * idle) * amount,
          r: card.tilt * (1 - near * .8) + Math.sin(seconds * .6 + card.phase) * .9 * idle,
          s: 1 + (.05 * near + (active ? .08 : 0)) * amount,
          a: clamp(card.dy / card.h) * -15 * near * amount,
          b: clamp(card.dx / card.w) * 17 * near * amount,
        };
        if (top && !active) {
          const awayX = card.x - top.x;
          const awayY = card.y - top.y;
          const gap = Math.hypot(awayX, awayY) || 1;
          const push = Math.max(0, 1 - gap / (top.w * 2.6)) * top.near * Math.min(34, card.w * .16) * amount;
          goal.x += awayX / gap * push;
          goal.y += awayY / gap * push;
        }
        Object.keys(goal).forEach((part) => {
          if (calm) card.now[part] = part === "s" ? 1 + (active ? .04 : 0) : part === "r" ? card.tilt : 0;
          else if (snap) { card.now[part] = goal[part]; card.speed[part] = 0; }
          else if (seconds >= card.index * .07) {
            card.speed[part] += ((goal[part] - card.now[part]) * (part === "s" ? 150 : 95) - card.speed[part] * (part === "s" ? 15 : 12.5)) * step;
            card.now[part] += card.speed[part] * step;
          }
        });
        const { x, y, r, s, a, b } = card.now;
        card.element.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${r.toFixed(2)}deg) scale(${Math.max(.05, s).toFixed(4)})`;
        card.inner.style.transform = `perspective(${Math.round(card.w * 3.4)}px) rotateX(${a.toFixed(2)}deg) rotateY(${b.toFixed(2)}deg)`;
        card.element.style.zIndex = active ? "3" : "1";
        card.element.classList.toggle("is-near", active);
      });
      const follow = calm || snap ? 1 : 1 - Math.exp(-step * 5);
      const spot = top || cards[1] || cards[0];
      glow.x += (spot.x - glow.x) * follow;
      glow.y += (spot.y - glow.y) * follow;
      wash.style.transform = `translate3d(${glow.x.toFixed(1)}px,${glow.y.toFixed(1)}px,0)`;
      wash.classList.toggle("is-on", Boolean(top));
      if (top) wash.style.backgroundColor = top.tint;
    }

    function tick(time) {
      const step = Math.min(.033, Math.max(0, (time - last) / 1000));
      last = time;
      draw(time, step, false);
      frame = window.requestAnimationFrame(tick);
    }
    function run(on) {
      if (on && !frame) {
        last = performance.now();
        if (!started) started = last;
        floatingEntered[key] = true;
        frame = window.requestAnimationFrame(tick);
      } else if (!on && frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
    }

    const onMove = (event) => { pointer = { x: event.clientX, y: event.clientY }; };
    const onLeave = () => { pointer = null; };
    const onUp = (event) => { if (event.pointerType !== "mouse") pointer = null; };
    const onFocus = (event) => { const card = event.target.closest(".popular-card"); if (card?.matches(":focus-visible")) focused = card; };
    const onBlur = () => { focused = null; };
    panel.addEventListener("pointermove", onMove);
    panel.addEventListener("pointerdown", onMove);
    panel.addEventListener("pointerleave", onLeave);
    panel.addEventListener("pointercancel", onLeave);
    panel.addEventListener("pointerup", onUp);
    panel.addEventListener("focusin", onFocus);
    panel.addEventListener("focusout", onBlur);
    const resize = new ResizeObserver(measure);
    resize.observe(panel);
    const sight = new IntersectionObserver(([entry]) => run(entry.isIntersecting), { rootMargin: "60px" });
    sight.observe(panel);

    measure();
    draw(performance.now(), 0, true);
    if (!floatingEntered[key] && !calm && cards.length > 1) {   // 처음 보일 때 한 번: 겹친 카드가 펼쳐진다
      cards.forEach((card) => { card.now.x = (cards[1].x - card.x) * .8; card.now.s = .7; card.now.r = 0; });
    }
    return () => {
      run(false);
      resize.disconnect();
      sight.disconnect();
    };
  }

  function renderHomeShop(herb) {
    const filter = state.homeFilter || "all";
    let products = availableProducts();
    if (filter === "rec") products = hasPersonalizationSignals() ? recommendedProducts(availableProducts().length).map((entry) => entry.product) : [];
    else if (filter !== "all") products = products.filter((product) => filter.split(",").includes(product.format));
    const filters = [
      ["all", "전체"],
      ["rec", "내 취향 추천"],
      ["차", "차"],
      ["원액,청", "원액·청"],
      ["스낵", "스낵"],
    ];
    return `
      <div class="inside-market"><section class="inside-catalog" id="shop" aria-labelledby="shop-title">
        <div class="inside-catalog-head"><div><div class="inside-eyebrow">GEUMSAN HERB · DISCOVERY CATALOG</div><h2 id="shop-title">인기 상품을<br />찾아보세요.</h2><p>상품을 한 번 경험한 뒤, 내 평가가 다음 신제품 기획의 근거가 됩니다.</p></div><button class="inside-text-link" type="button" data-action="navigate" data-view="products">전체 상품 보기 <span aria-hidden="true">↗</span></button></div>
        ${renderPopular()}
        <div class="filters" role="group" aria-label="상품 종류 필터">
          ${filters.map(([key, label]) => `<button type="button" data-action="product-filter" data-filter="${escapeHtml(key)}" aria-pressed="${filter === key}">${escapeHtml(label)}</button>`).join("")}
        </div>
        <p class="inside-health-note">카드의 건강 정보는 원료 약초가 예로부터 쓰여 온 내용이에요. 상품의 효능이 아니에요. 주의할 점은 상품 정보에서 확인하세요.</p>
        ${renderSeasonNote()}
        <div class="inside-product-grid">${products.length ? products.map((product) => renderCatalogCard(product, herb)).join("") : filter === "rec" && !hasPersonalizationSignals() ? `<div class="inside-empty-prompt"><span>상품 평가나 취향 설정을 남기면, 등록 상품 중에서 골라 추천해 드려요.</span><button class="inside-btn is-ghost" type="button" data-action="navigate" data-view="taste">취향 설정하기</button></div>` : `<div class="inside-empty-prompt">선택한 조건에 맞는 등록 상품이 없어요.</div>`}</div>
      </section></div>`;
  }

  function renderBoxEmblem() {
    return `<div class="inside-box-emblem"><img src="${INSIDE_BOX_PART_IMAGES.lid}" alt="크라프트 박스 뚜껑 이미지" loading="lazy" /><span>${Object.keys(BOX_PRICES).length}<small>BOXES</small></span></div>`;
  }

  function renderHomeBox(herb) {
    const openTests = getOpenTestCampaigns();
    return `
      <section class="inside-box-section" id="box" aria-labelledby="box-title">
        <div class="inside-box-section-head"><div><div class="inside-eyebrow">A BOX OF GEUMSAN · TASTE & TEST</div><h2 id="box-title">어떤 박스를<br />열어볼까요?</h2><p>열어 볼 때까지 비밀인 박스도, 하나하나 직접 골라 담는 선물 박스도 있어요.</p></div>${renderBoxEmblem()}</div>
        <div class="inside-box-choice-grid">
          <article class="inside-box-choice"><img class="inside-box-choice-photo" src="/reference-assets/box-s.webp" width="1024" height="1024" alt="약초 상품이 담긴 랜덤 박스 연출 이미지" loading="lazy" /><span class="inside-eyebrow">01 · PRODUCT DISCOVERY</span><h3>약초 랜덤 박스</h3><p>취향에 맞는 상품을 일부 먼저 고려하고, 나머지는 기존 판매 상품 중 무작위로 구성합니다. 상품명은 개봉 전 비공개예요.</p><div class="inside-box-choice-meta"><span>${BOX_ITEMS}개 구성</span><strong>${money(BOX_PRICES.basic)}</strong></div><button class="inside-btn" type="button" data-action="choose-box" data-box-type="basic">랜덤 박스 구성 보기 <span aria-hidden="true">→</span></button></article>
          <article class="inside-box-choice inside-box-birthday"><img class="inside-box-choice-photo" src="${herbImage(herb)}" width="1024" height="1024" alt="${escapeHtml(herb.name)} 연출 이미지" loading="lazy" /><span class="inside-eyebrow">02 · BIRTH HERB</span><h3>${escapeHtml(herb.name)} 탄생 약초 박스</h3><p>탄생 약초 ${escapeHtml(herb.name)} 관련 상품을 최소 1개 포함하고, 남은 자리는 취향과 제외 조건을 반영해 구성합니다.</p><div class="inside-box-choice-meta"><span>${BOX_ITEMS}개 구성</span><strong>${money(BOX_PRICES.birthday)}</strong></div><button class="inside-btn is-ghost" type="button" data-action="choose-box" data-box-type="birthday">탄생 약초 박스 구성 보기 <span aria-hidden="true">→</span></button></article>
          <article class="inside-box-choice inside-box-gift"><img class="inside-box-choice-photo" src="/reference-assets/bottle-s.webp" width="1024" height="1024" alt="약초와 약초 상품을 함께 놓은 연출 이미지" loading="lazy" /><span class="inside-eyebrow">03 · PICK YOUR GIFT</span><h3>선물 선택 박스</h3><p>약초와 상품 중에서 ${BOX_ITEMS}가지를 직접 골라 담아요. 받는 분을 떠올리며 한 칸씩 채워 보세요.</p><div class="inside-box-choice-meta"><span>${BOX_ITEMS}개 구성</span><strong>${money(BOX_PRICES.gift)}</strong></div><button class="inside-btn" type="button" data-action="select-box" data-box-type="gift">직접 골라 담기 <span aria-hidden="true">→</span></button></article>
          ${openTests.length ? `<article class="inside-box-choice inside-box-test"><img class="inside-box-choice-photo" src="/reference-assets/cup-s.webp" width="1024" height="1024" alt="약초차를 맛보는 찻잔 연출 이미지" loading="lazy" /><span class="inside-eyebrow">04 · NEW LAUNCH</span><h3>신제품 런칭 박스</h3><p>금산의 새 약초 상품, 먼저 맛볼 사람을 찾아요. 무엇인지는 박스를 여는 순간 공개돼요. 맛보고 남긴 한마디는 출시를 정하는 데 쓰여요.</p><div class="inside-box-choice-meta"><span>${LAUNCH_ITEMS}개 구성 · 샘플 ${Math.max(0,Number(openTests[0].sampleSupply)-campaignSampleCount(openTests[0].id))}개 남음</span><strong>${money(BOX_PRICES.test)}</strong></div><button class="inside-btn" type="button" data-action="choose-box" data-box-type="test" data-test-campaign-id="${escapeHtml(openTests[0].id)}">런칭 박스 참여 <span aria-hidden="true">→</span></button></article>` : `<article class="inside-box-choice inside-box-test is-closed"><img class="inside-box-choice-photo" src="/reference-assets/cup-s.webp" width="1024" height="1024" alt="약초차를 맛보는 찻잔 연출 이미지" loading="lazy" /><span class="inside-eyebrow">04 · NEW LAUNCH</span><h3>신제품 런칭 박스</h3><p>다음 신제품을 기다리는 중이에요. 모집이 열리면 남들보다 먼저 맛보고, 출시에 내 의견을 보탤 수 있어요.</p><div class="inside-box-choice-meta"><span>${LAUNCH_ITEMS}개 구성 · 모집 전</span><strong>${money(BOX_PRICES.test)}</strong></div><button class="inside-btn is-ghost" type="button" data-action="scroll-to" data-target="test-results">공개된 테스트 결과 보기 <span aria-hidden="true">↓</span></button></article>`}
        </div>
      </section>`;
  }

  function insideBoxParts(herb, month) {
    const sampleCount = getOpenTestCampaigns().length;
    return [
      { id: 1, key: "lid", file: "01-lid.webp", x: 317, y: 53, w: 383, h: 228, ay: 1084, dy: 0, title: "뚜껑", desc: `${month}월 출하 달과 금산 약초를 만나는 크라프트 박스` },
      { id: 2, key: "cards", file: "02-cards.webp", x: 319, y: 281, w: 357, h: 210, ay: 1196, dy: 0, title: "설명 카드", desc: "약초의 탄생 비화 또는 생일자의 생일 축하 문구와 약초 설명 카드" },
      { id: 3, key: "herb", file: "03-herb.webp", x: 376, y: 504, w: 266, h: 299, ay: 1150, dy: 0, title: "탄생 약초", desc: `${month}월 시연 매칭 · ${herb.name}` },
      { id: 4, key: "jar", file: "04-jar.webp", x: 406, y: 812, w: 203, h: 321, ay: 1140, dy: 0, title: sampleCount ? "신제품 테스트 샘플" : "약초 가공상품", desc: sampleCount ? "남들보다 먼저 맛보는 신제품 한 가지" : "집에서 바로 즐기는 금산 약초 상품" },
      { id: 5, key: "base", file: "05-base.webp", x: 320, y: 1128, w: 377, h: 354, ay: 1128, dy: 0, title: "칸막이 박스", desc: `상품 ${BOX_ITEMS}종을 담는 랜덤 박스 본체` },
    ];
  }

  function renderInsideBoxLanding(herb, month) {
    const parts = insideBoxParts(herb, month);
    const testAvailable = getOpenTestCampaigns().length > 0;
    return `
      <main class="inside-home" id="inside-home">
        <section id="explode" class="inside-explode" aria-label="스크롤하며 열어 보는 HERB DISCOVERY 랜덤 박스">
          <div class="inside-stage" id="inside-stage">
            <div class="inside-light" id="inside-light" aria-hidden="true"></div>
            <div id="inside-scene" aria-hidden="true"></div>
            <svg class="inside-lines" id="inside-lines" aria-hidden="true"></svg>
            <div id="inside-labels" aria-hidden="true"></div>

            <div class="inside-hero" id="inside-hero">
              <div class="inside-eyebrow">HERB DISCOVERY · 랜덤 박스</div>
              <h1 id="hero-title">Inside<br />the Box.</h1>
              <p>한 박스에 금산의 한 달.<br />스크롤하면 구성품이 하나씩 열립니다.</p>
              <div class="inside-hero-actions">
                <button class="inside-btn" type="button" data-action="navigate" data-view="discover" data-target="birth-experience">탄생 약초 확인</button>
                <button class="inside-btn is-ghost" type="button" data-action="navigate" data-view="products">상품 둘러보기</button>
              </div>
              <div class="inside-cue"><i></i>SCROLL</div>
            </div>

            <div class="inside-zoom is-hidden" id="inside-zoom">
              <div class="inside-eyebrow">03 · 탄생 약초</div>
              <h2>이달의 약초는<br />출하 달이 정합니다.</h2>
              <p>${month}월 시연 매칭은 <strong>${escapeHtml(herb.name)}</strong>이에요. 태어난 달과 출하 시기에서 금산 약초를 처음 발견해 보세요.</p>
              <div class="inside-stats"><div><b>12</b><span>달마다 바뀌는<br />탄생 약초</span></div><div><b>${BOX_ITEMS}</b><span>랜덤 박스에<br />담기는 상품</span></div></div>
              <p class="inside-data-caveat">탄생 약초는 출하 달로 이어 본 이야기예요. 의학적인 추천은 아니에요.</p>
            </div>

            <div class="inside-closing is-hidden" id="inside-closing">
              <div class="inside-eyebrow">A BOX OF GEUMSAN · TRY & TELL US</div>
              <h2>금산을<br />한 박스에 품다</h2>
              <p>내 취향에 맞춘 약초를 만나거나,<br />다음 신제품을 먼저 맛보세요.</p>
              <div class="inside-closing-actions">
                <button class="inside-btn" type="button" data-action="navigate" data-view="boxes">박스 상품 보기</button>
                <button class="inside-btn is-ghost" type="button" data-action="navigate" data-view="test-results">신제품 테스트 결과</button>
              </div>
              <button class="inside-text-link" type="button" data-action="navigate" data-view="taste" data-target="taste-test">내 취향으로 약초 찾기 <span aria-hidden="true">→</span></button>
              ${!testAvailable ? `<small class="inside-closing-note">신제품 맛보기는 모집이 열리면 참여할 수 있어요.</small>` : ""}
            </div>

            <div class="inside-state" id="inside-state" aria-hidden="true"><span>CLOSED</span><span>OPEN</span><span>HERB</span><span>CLOSED</span></div>
            <div class="inside-progress" id="inside-progress"></div>
          </div>
        </section>

        <section class="inside-after" aria-labelledby="inside-list-title">
          <div class="inside-eyebrow">WHAT'S INSIDE</div>
          <h2 id="inside-list-title">박스 속 구성품</h2>
          <ol class="inside-part-list">
            ${parts.map((part) => `<li><span class="inside-part-image"><img src="/reference-assets/inside-box/${part.file}" width="${part.w}" height="${part.h}" alt="" loading="lazy" /></span><span class="inside-part-number">${String(part.id).padStart(2,"0")}</span><span class="inside-part-title">${escapeHtml(part.title)}</span><span class="inside-part-desc">${escapeHtml(part.desc)}</span></li>`).join("")}
          </ol>
          <p class="inside-after-note">기본 랜덤 박스에는 지금 판매하는 약초 상품이 담겨요. 신제품 런칭 박스에는 먼저 맛보는 신제품이 꼭 하나 들어 있고, 모집이 열렸을 때만 만날 수 있어요.</p>
          <div class="inside-next-actions"><button class="inside-btn is-ghost" type="button" data-action="navigate" data-view="taste" data-target="taste-test">내 취향으로 추천받기</button><button class="inside-btn" type="button" data-action="choose-box" data-box-type="basic">랜덤 박스 살펴보기</button></div>
        </section>

        <svg class="inside-ridge" viewBox="0 0 1440 140" preserveAspectRatio="none" aria-hidden="true"><path d="M0 60Q32 56.2 48 56.7Q64 57.1 80 56.4Q96 55.8 112 54.7Q128 53.6 144 53.9Q160 54.3 176 52.4Q192 50.5 208 44.6Q224 38.7 240 33.6Q256 28.4 272 25.9Q288 23.3 304 20.8Q320 18.4 336 17.9Q352 17.5 368 20.9Q384 24.4 400 27.4Q416 30.3 432 30.7Q448 31.1 464 32.7Q480 34.3 496 37.6Q512 41.0 528 43.2Q544 45.5 560 48.8Q576 52.2 592 57.9Q608 63.7 624 67.2Q640 70.6 656 69.9Q672 69.1 688 68.1Q704 67.1 720 66.0Q736 65.0 752 62.2Q768 59.4 784 58.5Q800 57.6 816 60.4Q832 63.2 848 65.2Q864 67.1 880 66.8Q896 66.5 912 67.1Q928 67.7 944 68.3Q960 68.8 976 67.4Q992 66.0 1008 66.2Q1024 66.5 1040 69.6Q1056 72.8 1072 74.0Q1088 75.3 1104 73.4Q1120 71.5 1136 69.3Q1152 67.0 1168 63.1Q1184 59.1 1200 52.2Q1216 45.3 1232 40.2Q1248 35.2 1264 34.0Q1280 32.7 1296 31.3Q1312 29.9 1328 28.0Q1344 26.2 1360 26.4Q1376 26.5 1392 26.3Q1408 26.1 1424 24.1L1440 22V140H0Z" /><path d="M0 67Q32 68.5 48 70.0Q64 71.5 80 70.4Q96 69.3 112 66.6Q128 63.8 144 63.7Q160 63.6 176 64.8Q192 66.0 208 65.6Q224 65.2 240 65.1Q256 65.0 272 65.7Q288 66.4 304 64.8Q320 63.3 336 61.1Q352 58.9 368 60.3Q384 61.7 400 65.3Q416 69.0 432 72.3Q448 75.6 464 80.3Q480 84.9 496 90.1Q512 95.3 528 97.2Q544 99.0 560 98.6Q576 98.2 592 99.4Q608 100.6 624 101.7Q640 102.9 656 102.4Q672 101.9 688 102.1Q704 102.3 720 102.5Q736 102.7 752 99.3Q768 95.9 784 90.8Q800 85.7 816 82.9Q832 80.0 848 78.1Q864 76.2 880 74.5Q896 72.7 912 73.8Q928 74.9 944 77.4Q960 79.9 976 79.5Q992 79.0 1008 77.2Q1024 75.3 1040 74.7Q1056 74.2 1072 73.1Q1088 72.1 1104 70.2Q1120 68.3 1136 68.6Q1152 68.9 1168 69.9Q1184 70.9 1200 68.7Q1216 66.5 1232 63.1Q1248 59.6 1264 57.6Q1280 55.6 1296 53.4Q1312 51.2 1328 49.5Q1344 47.9 1360 50.3Q1376 52.8 1392 57.5Q1408 62.2 1424 65.1L1440 68V140H0Z" /><path d="M0 120Q32 120.9 48 122.5Q64 124.1 80 124.3Q96 124.4 112 123.5Q128 122.7 144 121.8Q160 121.0 176 118.6Q192 116.1 208 112.1Q224 108.1 240 105.7Q256 103.3 272 102.8Q288 102.3 304 101.6Q320 101.0 336 100.9Q352 100.8 368 101.9Q384 103.0 400 102.7Q416 102.5 432 100.8Q448 99.1 464 98.7Q480 98.3 496 99.0Q512 99.6 528 99.6Q544 99.5 560 99.7Q576 99.9 592 100.7Q608 101.5 624 100.4Q640 99.3 656 96.5Q672 93.7 688 92.3Q704 90.8 720 90.5Q736 90.3 752 90.1Q768 89.9 784 91.3Q800 92.8 816 95.9Q832 99.1 848 101.0Q864 102.9 880 103.6Q896 104.3 912 106.0Q928 107.8 944 109.9Q960 112.0 976 113.3Q992 114.6 1008 116.8Q1024 119.0 1040 121.8Q1056 124.7 1072 125.3Q1088 125.8 1104 124.2Q1120 122.6 1136 121.3Q1152 119.9 1168 118.1Q1184 116.4 1200 113.9Q1216 111.4 1232 110.7Q1248 110.0 1264 110.9Q1280 111.9 1296 111.6Q1312 111.4 1328 110.3Q1344 109.1 1360 108.9Q1376 108.6 1392 108.0Q1408 107.3 1424 106.0L1440 105V140H0Z" /></svg>
        <section class="inside-birth-section" id="birth-experience" aria-labelledby="inside-birth-title">
          <div class="inside-birth-wrap">
            <div class="inside-eyebrow">01 · YOUR BIRTH HERB</div>
            <h2 id="inside-birth-title">태어난 달의<br />약초를 만나보세요.</h2>
            <p>달을 선택하면 출하 달 후보에 연결된 탄생 약초와 관련 상품을 볼 수 있어요.</p>
            <div class="inside-month-grid" role="group" aria-label="탄생 월">
              ${Array.from({length:12},(_,index)=>{const itemMonth=index+1;const itemHerb=getBirthHerb(itemMonth)||DATA.herbs[0];return `<button type="button" data-action="pick-month" data-month="${itemMonth}" aria-pressed="${itemMonth===month}"><img src="${herbImage(itemHerb,true)}" width="280" height="280" alt="" loading="lazy" /><b>${itemMonth}월</b><span>${escapeHtml(itemHerb.shortName||itemHerb.name)}</span></button>`;}).join("")}
            </div>
            <button class="inside-btn" type="button" data-action="confirm-birth">탄생 약초 확인</button>
            ${renderBirthResult(herb, month)}
          </div>
        </section>

        ${renderHomeShop(herb)}
        ${renderHomeBox(herb)}
        ${renderPublishedTestResults()}
        <section class="inside-service-bridge"><img class="inside-bridge-photo" src="/reference-assets/valley.webp" width="640" height="427" alt="산자락 약초밭의 아침 풍경 연출 이미지" loading="lazy" /><div><div class="inside-eyebrow">ROOT TO NEXT</div><h2>맛본 경험이<br />금산 약초의 다음 상품이 됩니다.</h2><p>시연 구매와 평가는 이 브라우저에 저장되고, 사업주 대시보드에 반영됩니다.</p></div></section>
      </main>`;
  }

  function renderDiscover() {
    const month = selectedMonth();
    const herb = getBirthHerb(month) || DATA.herbs[0];
    return renderInsideBoxLanding(herb, month);
  }

  function renderProductCard(product, compact = false) {
    const herb = getHerb(product.herbId) || DATA.herbs[0];
    return `
      <article class="product-card ${compact ? "product-card-compact" : ""}">
        <button class="product-image-button" type="button" data-action="open-product" data-product-id="${escapeHtml(product.id)}" aria-label="${escapeHtml(product.name)} 상세 정보 보기">
          ${productArtwork(product, herb)}
          <span class="product-image-tag">시연 상품</span>
        </button>
        <div class="product-card-body">
          <div class="product-card-meta"><span>${escapeHtml(herb.name)}</span><span>${escapeHtml(product.format)}</span></div>
          <h3>${escapeHtml(product.name)}</h3>
          <p class="product-note">${escapeHtml(productHealth(product)?.part || product.flavor)}</p>
          <div class="product-card-bottom"><span class="product-price">${renderPrice(product)}<small>시연가</small></span><button class="small-arrow" type="button" data-action="open-product" data-product-id="${escapeHtml(product.id)}" aria-label="${escapeHtml(product.name)} 상세 정보">↗</button></div>
        </div>
      </article>`;
  }

  function renderProducts() {
    const products = availableProducts();
    const birthHerb = getBirthHerb();
    return `
      <main class="page-shell service-catalog">
        ${renderServiceIntro({
          title: "금산 약초 상품",
          description: "원료 약초가 몸 어디에 쓰여 왔는지 살펴보고, 마음에 드는 상품의 맛과 향을 확인해 보세요.",
          actions: `<button class="button button-outline" type="button" data-action="navigate" data-view="taste" data-target="taste-test">내 취향으로 추천받기 <span aria-hidden="true">→</span></button>`,
        })}
        ${renderCatalogRecommendations()}
        <section class="section-block" aria-labelledby="all-products-title">
          <div class="section-heading"><div><h2 id="all-products-title">상품 둘러보기</h2><p>${products.length}개 상품 · 건강 정보는 원료 약초가 예로부터 쓰여 온 내용이고, 상품의 효능이 아니에요.</p></div><button class="text-button" type="button" data-action="navigate" data-view="boxes">박스 상품 보기 <span aria-hidden="true">→</span></button></div>
          ${renderSeasonNote()}
          <div class="inside-product-grid">${products.map((product) => renderCatalogCard(product, birthHerb, false)).join("")}</div>
        </section>
      </main>`;
  }

  function renderCatalogRecommendations() {
    if (!hasPersonalizationSignals()) return "";
    const description = activeLatestReactions().length
      ? "내 따봉·비추와 취향 설정을 함께 반영했어요. 카드를 누르면 상품 정보가 열려요."
      : "저장한 맛·향·형태 취향과 가격 조건을 반영했어요.";
    return `<section class="recommendations-section catalog-recommendations" aria-labelledby="catalog-recommendations-title"><div class="section-heading"><div><h2 id="catalog-recommendations-title">내 취향 추천</h2><p>${description}</p></div>${state.orders.some((order) => order.status !== "sealed") ? `<button class="text-button" type="button" data-action="navigate" data-view="order">내 평가 바꾸기 <span aria-hidden="true">→</span></button>` : ""}</div>${renderRecommendationCards()}</section>`;
  }

  /* 추천의 중심 화면은 내 주문·평가다. 평가 카드 바로 아래에서 평가가 바꾼 추천과 다음 박스를 이어서 보여준다. */
  function renderOrderRecommendations() {
    const reactions = activeLatestReactions();
    const likes = reactions.filter((reaction) => reaction.reaction === "like").length;
    const dislikes = reactions.length - likes;
    const basis = [likes ? `따봉 ${likes}개` : "", dislikes ? `비추 ${dislikes}개` : "", state.tasteProfile ? "취향 설정" : ""].filter(Boolean).join(" · ");
    const ready = hasPersonalizationSignals();
    const candidates = productsAllowedByProfile().length;
    const nextBox = candidates >= BOX_ITEMS
      ? `<div class="order-next-box"><div><h3>다음 랜덤 박스에도 반영돼요</h3><p>취향에 맞는 상품 1개와 무작위 상품 3개로 구성해요. 비추한 상품은 나올 가능성이 낮아져요.</p></div><button class="button button-dark" type="button" data-action="select-box" data-box-type="basic">내 취향 랜덤 박스 보기 <span aria-hidden="true">→</span></button></div>`
      : `<div class="order-next-box"><div><h3>다음 랜덤 박스를 채우기엔 상품이 부족해요</h3><p>취향 설정에 맞는 상품이 ${candidates}종이에요. 박스에는 ${BOX_ITEMS}종이 필요하니 빼 둔 상품이나 가격 조건을 바꿔 보세요.</p></div><button class="button button-dark" type="button" data-action="navigate" data-view="taste" data-target="taste-test">취향 설정 바꾸기</button></div>`;
    return `
      <section class="recommendations-section section-block order-recommendations" id="order-recommendations" aria-labelledby="order-recommendations-title">
        <div class="section-heading"><div><h2 id="order-recommendations-title">내 취향 추천</h2><p>${ready ? "평가를 바꾸면 바로 달라져요. 카드를 누르면 상품 정보가 열려요." : "위에서 따봉이나 비추를 누르면, 내 평가에 맞춘 상품이 여기에 나와요."}</p></div>${basis ? `<span class="step-chip">${escapeHtml(basis)} 반영</span>` : ""}</div>
        ${ready ? renderRecommendationCards(nextBox) : ""}
      </section>`;
  }

  function renderChoiceGroup(name, label, options, selected = []) {
    const selectedSet = new Set(selected || []);
    return `
      <fieldset class="taste-choice-group">
        <legend>${escapeHtml(label)} <small>여러 개 선택 가능</small></legend>
        <div class="taste-choice-options">
          ${options.map((option) => `<label class="taste-choice"><input type="checkbox" name="${escapeHtml(name)}" value="${escapeHtml(option)}" ${selectedSet.has(option) ? "checked" : ""} /><span>${escapeHtml(option)}</span></label>`).join("")}
        </div>
      </fieldset>`;
  }

  function renderProfileProductExclusions(profile) {
    const profileProducts = [...availableProducts(), ...state.testCampaigns.filter((campaign) => campaign.status === "open").map((campaign) => getProduct(campaign.productId)).filter(Boolean)];
    const uniqueProducts = [...new Map(profileProducts.map((product) => [product.id, product])).values()];
    return `
      <fieldset class="profile-exclusions">
        <legend>추천에서 빼고 싶은 상품 <small>선택 상품은 추천과 박스 구성 후보에서 제외</small></legend>
        <div class="exclude-product-grid">
          ${uniqueProducts.map((product) => `<label><input type="checkbox" name="excludedProductIds" value="${escapeHtml(product.id)}" ${(profile.excludedProductIds || []).includes(product.id) ? "checked" : ""} /><span>${escapeHtml(product.name)}${product.testEligible ? " · 테스트 샘플" : ""}</span></label>`).join("")}
        </div>
      </fieldset>`;
  }

  /* 추천 카드는 홈의 ‘요즘 많이 찾는 약초 한 잔’과 같은 카드다. 전용 사진은 약초 색 배경의 세로 사진(products/{상품 id}-tall)을 쓴다. */
  const HERB_TINTS = { danggui: "#d19a5c", omija: "#e8968b", doraji: "#b3a5d6", hwanggi: "#e3b95c", jiwhang: "#b98a76", deodeok: "#d9b27f", mugwort: "#b0c67c", mint: "#8fc7b6" };

  function recommendImage(product) {
    return String(product.imageKey || "").startsWith("products/") ? `/reference-assets/${product.imageKey}-tall.webp` : productImage(product);
  }

  function renderRecommendationCards(footer = "") {
    const profile = state.tasteProfile;
    if (!hasPersonalizationSignals()) {
      return `<div class="recommend-empty"><span class="eyebrow">RECOMMENDATION</span><h3>상품을 평가하거나 취향을 설정해 주세요.</h3><p>따봉·비추 또는 선호하는 맛과 향을 저장하면 확인된 시연 상품 중에서 추천해 드려요.</p></div>`;
    }
    const entries = recommendedProducts(4);
    if (!entries.length) {
      return `<div class="recommend-empty"><span class="eyebrow">NO MATCH</span><h3>조건에 맞는 등록 상품이 없어요.</h3><p>제외 조건이나 가격 범위를 바꾸면 다른 상품을 확인할 수 있습니다.</p></div>`;
    }
    const receivedProductIds = new Set(state.orders.filter((order) => order.status !== "sealed").flatMap((order) => (order.boxes || []).flatMap((box) => box.productIds || [])));
    return `
      <div class="recommend-stage" data-recommend-stage>
        <div class="popular-wash" aria-hidden="true"></div>
        <ol class="recommend-cards" style="--cards: ${entries.length}">
          ${entries.map(({ product, reasons }, index) => {
            const explanation = reasons.length ? reasons[0] : receivedProductIds.has(product.id) ? "지금 구매할 수 있는 상품이에요" : "아직 받아보지 않은 상품이에요";
            return `
            <li class="recommend-item">
              <h3><button class="popular-card recommend-card" type="button" data-action="open-product" data-product-id="${escapeHtml(product.id)}" data-tilt="${[-4, 2.5, -2.5, 4][index]}" data-tint="${HERB_TINTS[product.herbId] || "#d2a571"}" aria-label="${escapeHtml(product.name)} 상품 정보 보기"><span><img src="${recommendImage(product)}" width="600" height="800" alt="" draggable="false" /></span><b>${escapeHtml(product.name)}</b></button></h3>
              <p>${escapeHtml(explanation)}</p>
              <p class="recommend-price">${renderPrice(product)} <small>시연가</small></p>
              <button class="button button-dark" type="button" data-action="buy-product" data-product-id="${escapeHtml(product.id)}" aria-label="${escapeHtml(product.name)} ${receivedProductIds.has(product.id) ? "다시 구매" : "시연 구매"}">${receivedProductIds.has(product.id) ? "다시 구매" : "시연 구매"}</button>
            </li>`;
          }).join("")}
        </ol>
        ${footer}
      </div>`;
  }

  function renderBoxRecommendations() {
    if (!hasPersonalizationSignals()) {
      return `<div class="recommend-empty"><h3>상품 평가도 다음 박스에 반영돼요.</h3><p>상품에 따봉·비추를 남기거나 취향을 설정하면, 기본 랜덤 박스에 먼저 담기는 상품과 선택 확률이 달라집니다.</p><button class="button button-outline" type="button" data-action="navigate" data-view="order">주문·평가 보기</button></div>`;
    }
    const openTests = getOpenTestCampaigns();
    return `
      <div class="box-recommendation-grid">
        <article class="box-recommend-card"><span class="eyebrow">PARTIAL RANDOM · TASTE MATCH</span><h3>내 취향 랜덤 박스</h3><p>${activeLatestReactions().length ? "최근 따봉·비추와 직접 설정한 취향을 함께 반영해요. 우선 상품 1개를 고려하고, 나머지는 선택 가능성을 조정한 무작위 구성입니다." : "취향에 맞는 기존 상품을 일부 고려하고, 나머지는 등록 상품 중 무작위로 구성합니다."}</p><button class="button button-dark" type="button" data-action="choose-box" data-box-type="basic">박스 구성 보기 · ${money(BOX_PRICES.basic)} <span aria-hidden="true">→</span></button></article>
        ${openTests.length ? `<article class="box-recommend-card box-recommend-test"><span class="eyebrow">NEW PRODUCT · TEST</span><h3>신제품 런칭 박스</h3><p>이번 신제품은 무엇일까요? 신제품 1개와 내 취향을 반영한 상품 1개를 만 원에 맛볼 수 있어요. 먼저 맛보고 솔직한 한마디를 들려주세요.</p><button class="button button-dark" type="button" data-action="choose-box" data-box-type="test" data-test-campaign-id="${escapeHtml(openTests[0].id)}">런칭 박스 보기 · ${money(BOX_PRICES.test)} <span aria-hidden="true">→</span></button></article>` : `<article class="box-recommend-card box-recommend-test is-unavailable"><span class="eyebrow">NEW PRODUCT · TEST</span><h3>신제품 런칭 박스</h3><p>다음 신제품을 기다리는 중이에요. 모집이 열리면 여기서 바로 먼저 맛볼 수 있어요.</p><button class="button button-outline" type="button" disabled>현재 모집 없음</button></article>`}
      </div>`;
  }

  function renderHerbGoPanel() {
    const discoveredIds = [...new Set(state.herbGo.discoveredHerbIds || [])].filter((id) => getHerb(id));
    const lastHerb = getHerb(state.herbGo.lastHerbId);
    const lastProduct = lastHerb ? getProduct(lastHerb.productId) || productsForHerb(lastHerb.id)[0] : null;
    return `
      <section class="herbgo-panel" id="herb-go" aria-labelledby="herbgo-title">
        <div class="herbgo-intro"><h2 id="herbgo-title">오늘의 약초를 발견해요</h2><p>약초를 하나 발견하면 도감에 기록돼요. 어떤 약초인지 살펴보고 관련 상품도 만나보세요.</p><div class="herbgo-counter"><strong>${discoveredIds.length}</strong><span> / ${DATA.herbs.length} 약초 발견</span></div><button class="button button-dark herbgo-button" type="button" data-action="discover-herb" ${discoveredIds.length >= DATA.herbs.length ? "disabled" : ""}>${discoveredIds.length >= DATA.herbs.length ? "모든 약초를 발견했어요" : "약초 발견하기"} <span aria-hidden="true">✦</span></button><p class="herbgo-note">이 화면에서 모은 약초는 이 브라우저에 저장돼요.</p></div>
        <div class="herbgo-result">
          ${lastHerb ? `
            <article class="herbgo-found-card tone-${escapeHtml(lastHerb.color)}"><div class="herbgo-character">${characterSvg(lastHerb, "herbgo-character-svg")}</div><div class="herbgo-found-copy"><span class="eyebrow">NEW HERB FOUND · 시연 발견 기록</span><h3>${escapeHtml(lastHerb.name)}</h3><p>${escapeHtml(lastHerb.characterTitle)}</p><div class="herbgo-tastes">${(lastHerb.tastes || []).map((taste) => `<span>${escapeHtml(taste)}</span>`).join("")}</div><button class="text-button" type="button" data-action="open-herb" data-herb-id="${escapeHtml(lastHerb.id)}">약초 이야기 보기 <span aria-hidden="true">↗</span></button>${lastProduct ? `<button class="button button-outline full-width" type="button" data-action="open-product" data-product-id="${escapeHtml(lastProduct.id)}">관련 상품 · ${escapeHtml(lastProduct.name)}</button>` : `<p class="herbgo-no-product">연결된 판매 상품이 없습니다.</p>`}</div></article>` : `<div class="herbgo-first-state"><span class="herbgo-first-mark">ROOT</span><h3>다음 발견의 주인공은?</h3><p>버튼을 눌러 금산 약초를 하나 발견해 보세요.</p></div>`}
        </div>
        <div class="herb-dex" role="group" aria-labelledby="herb-dex-title"><div class="herb-dex-heading"><div><span class="eyebrow">MY HERB DEX</span><h3 id="herb-dex-title">나의 약초 도감</h3></div><span class="dex-count">${discoveredIds.length} / ${DATA.herbs.length}</span></div><div class="herb-dex-grid">${DATA.herbs.map((herb) => { const found = discoveredIds.includes(herb.id); const birth = getBirthHerb() && getBirthHerb().id === herb.id; return `<button class="herb-dex-card ${found ? "is-found" : "is-locked"}" type="button" data-action="open-herb" data-herb-id="${escapeHtml(herb.id)}" aria-label="${escapeHtml(herb.name)} ${found ? "발견" : "미발견"} 약초 정보 보기"><span class="herb-dex-art ${found ? `tone-${escapeHtml(herb.color)}` : ""}">${found ? characterSvg(herb, "herb-dex-character") : `<span class="herb-dex-question">?</span>`}</span><span class="herb-dex-name">${escapeHtml(herb.name)}</span><span class="herb-dex-status">${birth ? "탄생 약초" : found ? "발견 완료" : "미발견"}</span></button>`; }).join("")}</div><p class="herb-dex-note">탄생 약초는 출생 월 콘텐츠이고, 도감에는 이 화면에서 직접 발견한 약초가 기록돼요.</p></div>
      </section>`;
  }

  function renderTasteAndDex() {
    const profile = currentTasteProfile();
    return `
      <main class="page-shell explore-shell">
        ${renderServiceIntro({
          title: HERB_GO_AVAILABLE ? "내 취향과 약초 도감" : "내 취향으로 상품 찾기",
          description: "취향 설정과 구매 후 남긴 평가를 상품 추천과 기본 랜덤 박스에 반영해요.",
          actions: `
            <button class="button button-light" type="button" data-action="scroll-to" data-target="taste-test" data-focus>내 취향 고르기 <span aria-hidden="true">↓</span></button>
            ${HERB_GO_AVAILABLE ? `<button class="button button-outline" type="button" data-action="scroll-to" data-target="herb-go" data-focus>약초 도감 보기 <span aria-hidden="true">↓</span></button>` : ""}`,
        })}
        <section class="taste-test-section" id="taste-test" aria-labelledby="taste-test-title">
          <div class="section-heading"><div><h2 id="taste-test-title">어떤 맛과 향을 좋아하세요?</h2><p>취향 설정과 주문 후 남긴 따봉·비추를 함께 상품 추천과 기본 박스에 반영해요.</p></div></div>
          <form class="taste-profile-form" data-taste-form>
            ${renderChoiceGroup("tastes", "선호하는 맛", TASTE_OPTIONS, profile.tastes)}
            ${renderChoiceGroup("aromas", "선호하는 향", AROMA_OPTIONS, profile.aromas)}
            ${renderChoiceGroup("forms", "관심 상품 형태", FORM_OPTIONS, profile.forms)}
            <div class="profile-form-row"><label for="profile-budget">상품당 희망 가격 상한</label><select id="profile-budget" name="maxPrice"><option value="0" ${!Number(profile.maxPrice) ? "selected" : ""}>가격 제한 없음</option>${[8000,12000,16000,20000,25000].map((price) => `<option value="${price}" ${Number(profile.maxPrice) === price ? "selected" : ""}>${money(price)} 이하</option>`).join("")}</select></div>
            ${renderProfileProductExclusions(profile)}
            <label class="excluded-ingredient-field" for="excluded-ingredients">제외할 원재료 이름 <small>쉼표로 구분 · 상품의 확인된 원재료 문구와 일치할 때 제외합니다.</small><input id="excluded-ingredients" name="excludedIngredients" type="text" value="${escapeHtml(profile.excludedIngredients || "")}" placeholder="예: 대추, 꿀" autocomplete="off" /></label>
            <p class="profile-safety-note">원재료와 알레르기 정보가 미등록인 상품은 알레르기 안전을 보장하지 않습니다. 실제 섭취 전 반드시 상품 표시사항을 확인해 주세요.</p>
            <div class="profile-form-actions"><button class="button button-dark" type="submit">내 취향 저장하고 추천 보기 <span aria-hidden="true">→</span></button>${state.tasteProfile ? `<button class="button button-outline" type="button" data-action="clear-profile">취향 지우기</button>` : ""}</div>
          </form>
        </section>
        <section class="recommendations-section" aria-labelledby="recommendations-title"><div class="section-heading"><div><h2 id="recommendations-title">내 취향 추천</h2><p>설정한 취향과 상품 평가에 맞춰 시연 상품을 골랐어요.</p></div><button class="text-button" type="button" data-action="navigate" data-view="products">전체 상품 보기 <span aria-hidden="true">→</span></button></div>${renderRecommendationCards()}</section>
        <section class="box-recommendations-section"><div class="section-heading"><div><h2>취향을 반영한 랜덤 박스</h2><p>따봉·비추와 취향 설정이 반영되는 기본 박스, 그리고 참여 가능한 신제품 테스트를 확인해 보세요.</p></div></div>${renderBoxRecommendations()}</section>
        ${HERB_GO_AVAILABLE ? renderHerbGoPanel() : ""}
      </main>`;
  }

  function renderPublishedTestResults(compact = false) {
    const published = state.testCampaigns.filter((campaign) => campaign.outcome && campaign.outcome.decision && campaign.outcome.published);
    if (compact && !published.length) {
      return `
        <section class="published-tests-section" id="test-results" aria-labelledby="published-tests-title">
          <div class="public-test-empty"><h2 id="published-tests-title">아직 공개된 테스트 결과가 없어요.</h2><p>사업주가 테스트 결과와 개선 내용을 공개하면 여기에서 볼 수 있어요.</p></div>
        </section>`;
    }
    const heading = compact
      ? '<div class="section-heading"><h2 id="published-tests-title">공개된 결과</h2></div>'
      : '<div class="section-heading"><div><span class="eyebrow">신제품 테스트</span><h2 id="published-tests-title">소비자 의견이 반영된 약초 상품</h2><p>테스트 결과와 사업주가 등록한 개선 내용을 공개합니다.</p></div><span class="section-index">결과는 사업주 등록 기준</span></div>';
    return `
      <section class="published-tests-section" id="test-results" aria-labelledby="published-tests-title">
        <div class="wrap">${heading}
          ${published.length ? `<div class="published-test-grid">${published.map((campaign) => { const product = getProduct(campaign.productId); const result = campaign.outcome; const itemReviews = state.reviews.filter((review) => review.campaignId === campaign.id); const herb = product ? getHerb(product.herbId) : null; return `<article class="published-test-card"><div class="published-test-top"><span class="demo-badge">${result.decision === "launch" ? "테스트 후 출시" : result.decision === "retest" ? "추가 테스트" : "출시 보류"}</span><span class="published-test-count">평가 ${itemReviews.length}건</span></div><h3>${escapeHtml(product?.name || campaign.name)}</h3><p class="published-test-herb">${escapeHtml(herb?.name || "금산 약초")} · ${escapeHtml(campaign.name)}</p><div class="published-test-stats">${itemReviews.length ? `평균 만족도 ${formatAverage(average(itemReviews,"satisfaction"))}/5 · 구매 의향 ${formatAverage(average(itemReviews,"purchaseIntent"))}/5` : "평가 자료가 아직 없어 통계를 표시하지 않습니다."}</div><div class="published-improvement"><span>사업주가 등록한 결과</span><p>${escapeHtml(result.improvementText || result.note || "결과 내용 미등록")}</p></div>${result.decision === "launch" && product?.available ? `<button class="button button-outline" type="button" data-action="open-product" data-product-id="${escapeHtml(product.id)}">정식 상품 보기 <span aria-hidden="true">↗</span></button>` : ""}</article>`; }).join("")}</div>` : `<div class="public-test-empty"><span class="eyebrow">TEST · IMPROVE · SHARE</span><h3>아직 공개된 테스트 결과가 없어요.</h3><p>소비자 평가 후 사업주가 출시 결정과 개선 내용을 등록하면 여기에 공개됩니다. 임의의 결과나 통계는 표시하지 않습니다.</p></div>`}
        </div>
      </section>`;
  }

  function renderTestResults() {
    return `
      <main class="page-shell test-results-shell">
        ${renderServiceIntro({
          title: "신제품 테스트 결과",
          description: "어떤 의견이 다음 상품에 반영됐는지 확인해 보세요. 사업주가 공개한 결과를 모았어요.",
        })}
        ${renderPublishedTestResults(true)}
        <div class="test-result-actions"><button class="button button-dark" type="button" data-action="navigate" data-view="products">상품 둘러보기</button><button class="button button-outline" type="button" data-action="navigate" data-view="taste" data-target="taste-test">내 취향으로 추천받기</button></div>
      </main>`;
  }

  function renderBoxSteps(current, gift = false) {
    const steps = gift ? ["박스 선택", "담기·주문", "확인·평가"] : ["박스 선택", "시연 주문", "개봉·평가"];
    return `
      <ol class="box-flow-steps service-steps" aria-label="박스 이용 단계">
        ${steps.map((label, index) => `<li${index === current ? ' aria-current="step"' : ""}><b aria-hidden="true">${index + 1}</b>${label}</li>`).join("")}
      </ol>`;
  }

  function renderBoxOption(type, herb) {
    const isBirthday = type === "birthday";
    const isTest = type === "test";
    const isGift = type === "gift";
    const relatedCount = herb ? productsAllowedByProfile(productsForHerb(herb.id)).length : 0;
    const campaigns = getOpenTestCampaigns();
    const selectedCampaign = campaigns.find((campaign) => campaign.id === state.testCampaignId) || campaigns[0] || null;
    const testFillers = productsAllowedByProfile().filter((product) => product.id !== selectedCampaign?.productId);
    const enabled = isBirthday
      ? Boolean(herb && relatedCount > 0 && productsAllowedByProfile().length >= BOX_ITEMS)
      : isTest
        ? Boolean(selectedCampaign && testFillers.length >= LAUNCH_ITEMS - 1)
        : isGift || productsAllowedByProfile().length >= BOX_ITEMS;
    const selected = state.boxType === type;
    const label = isBirthday ? "탄생 약초 포함" : isTest ? "출시 전 맛보기" : isGift ? "직접 골라 담기" : activeLatestReactions().length ? "취향·평가 반영" : "취향 반영";
    const title = BOX_TITLES[type];
    const description = isBirthday
      ? herb
        ? `${herb.name} 판매 상품을 최소 1개 포함하고, 나머지는 취향 조건을 반영해 무작위로 구성합니다.`
        : "탄생 약초를 먼저 확인하면 해당 약초 상품을 포함한 박스를 주문할 수 있어요."
      : isTest
        ? selectedCampaign
          ? `어떤 신제품이 들었는지는 열어 볼 때까지 비밀이에요. 신제품 1개와 내 취향을 반영한 상품 1개가 함께 담겨요. 맛보고 남긴 한마디는 출시를 정하는 데 쓰여요.`
          : "다음 신제품을 기다리는 중이에요. 모집이 열리면 남들보다 먼저 맛보고, 출시에 내 의견을 보탤 수 있어요."
        : isGift
        ? `약초와 상품 중에서 ${BOX_ITEMS}가지를 직접 골라 담아요. 받는 분을 떠올리며 한 칸씩 채워 보세요.`
        : activeLatestReactions().length
          ? "최근 따봉·비추와 취향 점수를 반영해 상품 1개를 우선 고려하고, 나머지는 무작위로 구성합니다. 비추하거나 직전 박스에 담긴 상품도 후보로 남지만 선택 가능성은 낮아져요."
          : "판매 가능한 약초 상품 중 취향에 맞는 상품을 먼저 고려하고, 정해진 수량을 무작위로 구성합니다.";
    const cardCampaignAttr = isTest && selectedCampaign ? `data-test-campaign-id="${escapeHtml(selectedCampaign.id)}"` : "";
    const testPrice = selectedCampaign ? salePrice(getProduct(selectedCampaign.productId)) : 0;
    return `
      <article class="inside-box-choice service-box-option${isBirthday ? " inside-box-birthday" : isTest ? " inside-box-test" : ""}${selected && enabled ? " is-selected" : ""}">
        <span class="eyebrow">${label}</span>
        <h2>${title}</h2>
        <p>${description}</p>
        ${isBirthday && herb && !relatedCount ? `<p class="service-box-note">${escapeHtml(herb.name)} 관련 상품이 아직 없어요.</p>` : ""}
        ${isTest && selectedCampaign ? `<p class="service-box-note">신제품 시연가 ${money(testPrice)} · 이번 회차 ${Math.max(0, Number(selectedCampaign.sampleSupply) - campaignSampleCount(selectedCampaign.id))}개 남음</p>` : ""}
        <div class="inside-box-choice-meta"><span>${boxItems(type)}개 구성</span><strong>${money(BOX_PRICES[type])}</strong></div>
        ${isTest && !selectedCampaign
          ? '<button class="button button-outline full-width" type="button" data-action="navigate" data-view="test-results">테스트 결과 보기</button>'
          : isBirthday && !herb
            ? '<button class="button button-outline full-width" type="button" data-action="navigate" data-view="discover" data-target="birth-experience">탄생 약초 먼저 찾기</button>'
            : `<button class="button ${selected || type === "basic" ? "button-dark" : "button-outline"} full-width" type="button" data-action="select-box" data-box-type="${type}" ${cardCampaignAttr} ${enabled ? "" : "disabled"}>${enabled ? (isTest ? "참여하기" : isGift ? "골라 담기" : "구성하기") : "주문 가능한 상품 없음"} ${enabled ? '<span aria-hidden="true">→</span>' : ""}</button>`}
      </article>`;
  }

  function renderGiftItem(item, selected, full) {
    const chosen = selected.some((entry) => entry.id === item.id);
    return `<li><button class="gift-item" type="button" data-action="toggle-gift" data-gift-id="${escapeHtml(item.id)}" aria-pressed="${chosen}"${full && !chosen ? " disabled" : ""}><img src="${productImage(item, true)}" width="420" height="420" alt="" /><span class="gift-check" aria-hidden="true">${chosen ? "✓" : "+"}</span><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.isHerb ? item.format : `${item.format} · ${item.unit || ""}`)}</small></button></li>`;
  }

  /* 선물 선택 박스: 왼쪽에서 고르면 오른쪽 네 칸에 바로 담긴다. */
  function renderGiftBuilder() {
    const selected = selectedGiftItems();
    const left = BOX_ITEMS - selected.length;
    const full = left === 0;
    const slots = Array.from({ length: BOX_ITEMS }, (_, index) => {
      const item = selected[index];
      return item
        ? `<li class="is-filled"><img src="${productImage(item, true)}" width="420" height="420" alt="" /><b>${escapeHtml(item.name)}</b><button type="button" data-action="toggle-gift" data-gift-id="${escapeHtml(item.id)}" data-from-tray aria-label="${escapeHtml(item.name)} 빼기">×</button></li>`
        : `<li><span>${index + 1}</span></li>`;
    }).join("");
    return `
      <section class="box-builder gift-builder section-block" id="box-builder" aria-labelledby="box-builder-title">
        ${renderBoxSteps(1, true)}
        <div class="section-heading"><div><h1 id="box-builder-title">선물 선택 박스</h1><p>받는 분을 떠올리며 약초와 상품 중에서 ${BOX_ITEMS}가지를 골라 담아 보세요.</p></div><button class="text-button" type="button" data-action="navigate" data-view="boxes"><span aria-hidden="true">←</span> 박스 다시 고르기</button></div>
        <div class="gift-layout">
          <div class="gift-side">
          <div class="gift-tray">
            <div class="gift-tray-head"><h2 id="gift-tray-title">담은 것</h2><span><b>${selected.length}</b> / ${BOX_ITEMS}</span></div>
            <ol class="gift-slots" aria-labelledby="gift-tray-title">${slots}</ol>
          </div>
          <div class="gift-order">
            <div class="order-price-line"><span>선물 박스 시연가</span><strong class="total-price">${money(BOX_PRICES.gift)}</strong></div>
            <p class="gift-status" id="gift-status" role="status">${full ? "네 칸을 모두 채웠어요. 바꾸고 싶으면 담은 것을 빼 주세요." : `${left}가지를 더 고르면 주문할 수 있어요.`}</p>
            <button class="button button-dark full-width order-submit" type="button" data-action="place-order" ${full ? "" : 'disabled aria-describedby="gift-status"'}>시연 주문 완료하기 <span aria-hidden="true">→</span></button>
            <p class="allergen-warning">알레르기 정보는 아직 등록되지 않았어요. 받는 분이 임신 중이거나 약을 먹고 있다면 의사·약사와 먼저 상의해 주세요.</p>
            <p class="demo-transaction-note">실제 결제와 배송은 진행되지 않습니다. 주문은 이 브라우저에 저장됩니다.</p>
          </div>
          </div>
          <div class="gift-picker">
            <section aria-labelledby="gift-herbs-title"><h2 id="gift-herbs-title">약초</h2><ul class="gift-grid">${HERB_POUCHES.map((item) => renderGiftItem(item, selected, full)).join("")}</ul></section>
            <section aria-labelledby="gift-products-title"><h2 id="gift-products-title">상품</h2><ul class="gift-grid">${availableProducts().map((item) => renderGiftItem(item, selected, full)).join("")}</ul></section>
          </div>
        </div>
      </section>`;
  }

  function toggleGiftItem(id, fromTray) {
    const selected = selectedGiftItems().map((item) => item.id);
    if (selected.includes(id)) state.giftItems = selected.filter((entry) => entry !== id);
    else if (selected.length < BOX_ITEMS && giftChoices().some((item) => item.id === id)) state.giftItems = [...selected, id];
    else return;
    storeValue("giftItems", state.giftItems);
    renderApp();
    const item = ROOT.querySelector(`.gift-item[data-gift-id="${CSS.escape(id)}"]`);
    (fromTray ? ROOT.querySelector(".gift-slots button") || item : item)?.focus({ preventScroll: true });
  }

  function renderBoxBuilder(herb) {
    if (!state.boxType) return "";
    if (state.boxType === "gift") return renderGiftBuilder();
    const isBirthday = state.boxType === "birthday";
    const isTest = state.boxType === "test";
    const related = herb ? productsForHerb(herb.id) : [];
    if (isBirthday && !herb) {
      return `<section class="box-builder section-block" id="box-builder"><div class="empty-state"><h1>탄생 약초를 먼저 확인해 주세요.</h1><p>태어난 달을 고르면 그 약초를 담은 박스를 주문할 수 있어요.</p><button class="button button-dark" type="button" data-action="navigate" data-view="discover" data-target="birth-experience">탄생 약초 찾기</button></div></section>`;
    }
    const openCampaigns = getOpenTestCampaigns();
    const campaign = isTest ? openCampaigns.find((entry) => entry.id === state.testCampaignId) || openCampaigns[0] || null : null;
    const testProduct = campaign ? getProduct(campaign.productId) : null;
    const allowedProducts = productsAllowedByProfile();
    const testPool = allowedProducts.filter((product) => product.id !== testProduct?.id);
    const possibleProductList = isTest
      ? [...(testProduct ? [testProduct] : []), ...testPool]
      : isBirthday
        ? [...productsAllowedByProfile(related), ...allowedProducts]
        : allowedProducts;
    const possibleProducts = [...new Map(possibleProductList.map((product) => [product.id, product])).values()];
    const knownAllergens = [...new Set(possibleProducts.map((product) => product.allergens).filter(Boolean))];
    const unknownAllergenProducts = possibleProducts.filter((product) => !product.allergens).length;
    const maxBoxCount = isTest ? 1 : Math.min(2, Math.floor(allowedProducts.length / BOX_ITEMS));
    const canOrder = isTest
      ? Boolean(campaign && testProduct && testPool.length >= LAUNCH_ITEMS - 1)
      : allowedProducts.length >= BOX_ITEMS && (!isBirthday || productsAllowedByProfile(related).length > 0);
    const blockedReason = canOrder ? "" : isTest
      ? "지금 신청할 수 있는 신제품 테스트가 없거나, 함께 담을 상품이 부족해요."
      : allowedProducts.length < BOX_ITEMS
        ? `조건에 맞는 상품이 ${allowedProducts.length}종이라 박스에 담을 ${BOX_ITEMS}종을 채울 수 없어요. 취향 설정에서 빼 둔 상품이나 가격 조건을 바꿔 보세요.`
        : `${herb?.name || "탄생 약초"} 상품 중 조건에 맞는 것이 없어요. 취향 설정에서 빼 둔 상품이나 가격 조건을 바꿔 보세요.`;
    const total = BOX_PRICES[state.boxType] * Number(state.boxCount || 1);
    const birthdayMinimums = productsAllowedByProfile(related).map((anchor) => salePrice(anchor) + allowedProducts.filter((product) => product.id !== anchor.id).map((product) => salePrice(product)).sort((a, b) => a - b).slice(0, BOX_ITEMS - 1).reduce((sum, price) => sum + price, 0));
    const regularMinimum = isTest && testProduct
      ? salePrice(testProduct) + testPool.map((product) => salePrice(product)).sort((a, b) => a - b).slice(0, LAUNCH_ITEMS - 1).reduce((sum, price) => sum + price, 0)
      : isBirthday && herb
        ? (birthdayMinimums.length ? Math.min(...birthdayMinimums) : 0)
        : allowedProducts.map((product) => salePrice(product)).sort((a, b) => a - b).slice(0, BOX_ITEMS).reduce((sum, price) => sum + price, 0);
    const minimumSaving = regularMinimum > BOX_PRICES[state.boxType] ? regularMinimum - BOX_PRICES[state.boxType] : 0;
    return `
      <section class="box-builder section-block" id="box-builder" aria-labelledby="box-builder-title">
        ${renderBoxSteps(1)}
        <div class="section-heading"><h1 id="box-builder-title">주문 전 구성 안내</h1><button class="text-button" type="button" data-action="navigate" data-view="boxes"><span aria-hidden="true">←</span> 박스 다시 고르기</button></div>
        <div class="box-builder-grid">
          <div class="box-builder-summary">
            <h2>${isBirthday ? `${escapeHtml(herb.name)} 탄생 약초 랜덤 박스` : isTest ? "신제품 런칭 박스" : "약초 랜덤 박스"}</h2>
            <p>${isBirthday ? `${escapeHtml(herb.name)} 관련 상품 1개 이상 + 취향 조건 기반 무작위 구성` : isTest ? "먼저 맛보는 신제품 1개 + 취향을 반영한 상품 1개" : activeLatestReactions().length ? "최근 상품 반응을 고려한 우선 상품 1개 + 선택 가능성을 조정한 무작위 상품 3개" : "취향에 맞는 상품을 일부 반영하고 나머지는 무작위 구성"}</p>
            ${isTest ? `<div class="test-campaign-picker"><label for="test-campaign-select">런칭 회차</label><select id="test-campaign-select" name="test-campaign" ${openCampaigns.length ? "" : "disabled"}>${openCampaigns.map((entry, index) => `<option value="${escapeHtml(entry.id)}" ${entry.id === campaign?.id ? "selected" : ""}>런칭 회차 ${String(index + 1).padStart(2,"0")} · 신제품 샘플 1종 포함</option>`).join("")}</select>${campaign ? `<p>이번 신제품의 이름은 아직 비밀이에요. 박스를 열면 함께 담긴 상품과 같이 공개돼요.</p>` : `<p>지금은 모집 중인 신제품이 없어요.</p>`}</div>` : ""}
            <div class="box-builder-spec"><span>박스당 구성</span><strong>${boxItems(state.boxType)}개</strong></div>
            <div class="box-builder-spec"><span>포함 가능 범위</span><strong>${isBirthday ? `${escapeHtml(herb.name)} 상품 1개 이상 · 판매 상품` : isTest ? "신제품 1개 · 취향을 반영한 판매 상품 1개" : activeLatestReactions().length ? "최근 평가 점수 1개 우선 고려 · 나머지 무작위" : "취향 조건 반영 · 기존 판매 상품"}</strong></div>
            <div class="box-builder-spec"><span>알레르기 정보</span><strong>${knownAllergens.length ? escapeHtml(knownAllergens.join(" · ")) : "미등록"}</strong></div>
            <p class="allergen-warning">${unknownAllergenProducts ? `포함 가능 상품 ${unknownAllergenProducts}종의 알레르기 표시 자료가 미등록입니다. 주문 전 각 상품 표시사항을 확인해 주세요.` : "포함 가능 상품의 등록 알레르기 정보입니다. 실제 섭취 전 개별 상품 표시사항도 확인해 주세요."}</p>
            ${canOrder ? `<details class="box-savings">
              <summary>예상 최소 절약액 <strong>${money(minimumSaving)}</strong></summary>
              <div class="box-builder-spec"><span>개별 상품가 기준 최저 합계</span><strong>${money(regularMinimum)}</strong></div>
              <p>실제 절약액은 배정된 상품과 시연가를 기준으로 주문한 뒤 확인할 수 있어요.</p>
            </details>` : ""}
          </div>
          <div class="box-order-panel">
            <label for="box-count">랜덤 박스 수량</label>
            <select id="box-count" name="box-count" ${maxBoxCount < 2 ? "disabled" : ""}>
              ${Array.from({ length: Math.max(1, maxBoxCount) }, (_, index) => `<option value="${index + 1}" ${Number(state.boxCount) === index + 1 ? "selected" : ""}>${index + 1}개</option>`).join("")}
            </select>
            <div class="order-price-line"><span>박스당 시연가</span><strong>${money(BOX_PRICES[state.boxType])}</strong></div>
            <div class="order-price-line"><span>총 시연 금액</span><strong class="total-price">${money(total)}</strong></div>
            <div class="sealed-reminder"><span class="sealed-dot"></span><p>주문 전에 개별 상품명은 비공개입니다. 주문 저장 시 배정된 구성은 고정되고, 개봉 버튼을 누르면 공개됩니다.${isTest ? " 신제품이 무엇인지도 그때 밝혀져요." : ""}</p></div>
            <button class="button button-dark full-width order-submit" type="button" data-action="place-order" ${canOrder ? "" : `disabled aria-describedby="order-blocked-reason"`}>시연 주문 완료하기 <span aria-hidden="true">→</span></button>
            ${canOrder ? "" : `<p class="order-blocked-reason" id="order-blocked-reason" role="status">${escapeHtml(blockedReason)}</p>${isTest ? "" : `<button class="button button-outline full-width" type="button" data-action="navigate" data-view="taste">취향 설정 바꾸기</button>`}`}
            <p class="demo-transaction-note">실제 결제와 배송은 진행되지 않습니다. 주문·상품 배정은 이 브라우저에 저장됩니다.</p>
          </div>
        </div>
      </section>`;
  }

  function renderRecentOrder(order) {
    if (!order) return "";
    const label = order.type === "single" ? "개별 상품 구매" : BOX_TITLES[order.boxType] || BOX_TITLES.basic;
    const stateLabel = order.status === "sealed" ? "개봉 대기" : order.status === "reviewed" ? "평가 완료" : "개봉 완료";
    return `
      <section class="recent-order-strip">
        <div><span class="eyebrow">RECENT DEMO ORDER</span><h2>마지막 시연 주문 · ${label}</h2><p>${order.type === "single" ? "개별 상품 1개" : `${order.boxCount}개 박스`} · ${stateLabel} · 저장된 구성은 유지됩니다.</p></div>
        <button class="button button-outline" type="button" data-action="navigate" data-view="order">주문 이어보기 <span aria-hidden="true">→</span></button>
      </section>`;
  }

  function renderBoxes() {
    const herb = getBirthHerb();
    const openTests = getOpenTestCampaigns();
    if (!openTests.some((campaign) => campaign.id === state.testCampaignId)) {
      state.testCampaignId = openTests[0]?.id || "";
      storeValue("testCampaignId", state.testCampaignId);
    }
    if (state.boxConfiguring && state.boxType) {
      return `<main class="page-shell ${state.boxType === "gift" ? "" : "page-shell-narrow "}box-checkout-shell">${renderBoxBuilder(herb)}</main>`;
    }
    return `
      <main class="page-shell page-shell-narrow box-selection-shell">
        <section class="service-intro box-service-intro" aria-labelledby="service-title">
          <div>
            <h1 id="service-title">어떤 박스를<br />열어볼까요?</h1>
            <p>열어 볼 때까지 비밀인 박스도, 하나하나 직접 골라 담는 선물 박스도 있어요.</p>
            ${renderBoxSteps(0)}
          </div>
          ${renderBoxEmblem()}
        </section>
        <section class="box-options-section" aria-label="박스 상품 종류">
          <div class="inside-box-choice-grid service-box-grid">${renderBoxOption("basic", herb)}${renderBoxOption("birthday", herb)}${renderBoxOption("gift", herb)}${renderBoxOption("test", herb)}</div>
          ${openTests.length ? `<div class="box-result-link"><button class="text-button" type="button" data-action="navigate" data-view="test-results">신제품 테스트 결과 보기 <span aria-hidden="true">→</span></button></div>` : ""}
        </section>
        ${renderRecentOrder(getLastOrder())}
      </main>`;
  }

  function renderOrder() {
    const order = getCurrentOrder();
    if (!order) {
      return `
        <main class="page-shell page-shell-narrow">
          <section class="order-empty" aria-labelledby="order-empty-title"><h1 id="order-empty-title">아직 주문이 없어요.</h1><p>랜덤 박스 또는 개별 상품을 시연 주문하면 여기서 확인하고 평가할 수 있습니다.</p><button class="button button-dark" type="button" data-action="navigate" data-view="boxes">박스 상품 보기 <span aria-hidden="true">→</span></button></section>
        </main>`;
    }

    const isSingleOrder = order.type === "single";
    const isGift = order.boxType === "gift";
    const orders = [...state.orders].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const boxLabel = isSingleOrder
      ? "개별 상품 모의 주문"
      : BOX_TITLES[order.boxType] || BOX_TITLES.basic;
    const packedIds = [...new Set((order.boxes || []).flatMap((box) => box.productIds || []))];
    const uniqueProductIds = packedIds.filter((id) => !getProduct(id)?.isHerb);
    const orderReviews = state.reviews.filter((review) => review.orderId === order.id);
    const allReviewed = uniqueProductIds.length > 0 && uniqueProductIds.every((productId) => orderReviews.some((review) => review.productId === productId));
    const latestReview = orderReviews.at(-1);
    const latestOrderReaction = state.reactions
      .filter((reaction) => reaction.orderId === order.id && (reaction.reaction === "like" || reaction.reaction === "dislike"))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
    const evidenceProductId = latestReview?.productId || latestOrderReaction?.productId;
    const opened = isSingleOrder || order.status !== "sealed";
    const testCampaign = order.testCampaignId ? getCampaign(order.testCampaignId) : null;
    const orderArtwork = isSingleOrder
      ? `<img class="single-order-image" src="${productImage(getProduct(order.productId) || DATA.products[0])}" alt="주문 상품 이미지" />`
      : opened
        ? '<img class="opened-box-image" src="/reference-assets/box-s.webp" alt="" />'
        : `<div class="sealed-box-image" aria-hidden="true"><img src="${INSIDE_BOX_PART_IMAGES.base}" alt="" /><img src="${INSIDE_BOX_PART_IMAGES.lid}" alt="" /></div>`;

    return `
      <main class="page-shell page-shell-narrow">
        ${isSingleOrder ? "" : renderBoxSteps(2, isGift)}
        <section class="order-page-heading"><div><h1>${isSingleOrder ? "상품 주문 · 평가" : isGift ? "나의 선물 박스" : order.boxType === "test" ? "나의 런칭 박스" : "나의 랜덤 박스"}</h1><p>${boxLabel} · 주문번호 ${escapeHtml(order.id)}</p></div><button class="text-button" type="button" data-action="navigate" data-view="boxes">${isSingleOrder ? "박스 상품 보기" : "다른 박스 보기"} <span aria-hidden="true">↗</span></button></section>
        ${orders.length > 1 ? `<div class="seller-toolbar"><div><label for="order-history">시연 주문 선택</label><select id="order-history">${orders.map((item) => `<option value="${escapeHtml(item.id)}"${item.id === order.id ? " selected" : ""}>${escapeHtml(new Date(item.createdAt).toLocaleString("ko-KR"))} · ${escapeHtml(item.id)}</option>`).join("")}</select></div></div>` : ""}
        <section class="order-status-card ${opened ? "is-opened" : "is-sealed"}">
          <div class="order-status-illustration">${orderArtwork}</div>
          <div class="order-status-copy"><h2>${isSingleOrder ? "선택한 상품을 평가해 주세요." : isGift ? "고른 그대로 담았어요." : opened ? "오늘의 발견을 확인해요." : "박스 안의 구성은 아직 비밀이에요."}</h2><p>${isSingleOrder ? "상품 정보를 살펴보고, 맛과 향이 어땠는지 들려주세요." : isGift ? "선물 박스에 담긴 구성을 확인해 보세요. 이미 먹어 본 상품이 있다면 평가도 남길 수 있어요." : opened ? order.boxType === "test" ? "이번 신제품은 어땠나요? 맛과 향, 사고 싶은 마음이 드는지 솔직하게 들려주세요. 출시를 정하는 데 쓰여요." : "주문 시 무작위 배정된 상품을 확인하고, 경험한 상품을 평가해 주세요." : "상품은 주문이 저장될 때 한 번 배정됐어요. 개봉 전에는 실제 구성을 공개하지 않습니다."}</p>
            ${opened ? `<div class="order-meta"><span>${Number(order.boxCount)}개 ${isSingleOrder ? "상품" : "박스"}</span><span>${money(order.totalAmount)} · 모의 금액</span>${order.savings > 0 ? `<span>${isSingleOrder ? "원래 가격" : "개별가 합계"} ${money(order.retailValue)} · 절약 ${money(order.savings)}</span>` : ""}${testCampaign ? `<span>테스트: ${escapeHtml(testCampaign.name)}</span>` : ""}<span>${escapeHtml(new Date(order.createdAt).toLocaleString("ko-KR"))}</span></div>` : `<button class="button button-dark" type="button" data-action="open-order">${order.boxType === "test" ? "런칭 박스" : "랜덤 박스"} 개봉하기 <span aria-hidden="true">→</span></button>`}
          </div>
        </section>
        ${opened ? `
          <section class="opened-boxes section-block" aria-labelledby="opened-boxes-title">
            <div class="section-heading"><div><h2 id="opened-boxes-title">${isSingleOrder ? "주문한 상품" : "이번 박스의 구성"}</h2><p>${isSingleOrder ? "선택한 시연 상품의 정보를 확인해 보세요." : isGift ? "직접 고른 구성이에요. 새로고침해도 바뀌지 않아요." : "주문 때 저장된 무작위 배정 결과입니다. 새로고침해도 바뀌지 않습니다."}</p></div><span class="step-chip">${packedIds.length}종 ${isSingleOrder ? "상품" : isGift ? "담음" : "배정"}</span></div>
            <div class="opened-box-list">${(order.boxes || []).map((box) => renderOpenedBox(box, isSingleOrder)).join("")}</div>
          </section>
          ${uniqueProductIds.length ? `<section class="review-section section-block" aria-labelledby="review-section-title">
            <div class="section-heading"><div><h2 id="review-section-title">경험한 상품을 평가해 주세요.</h2><p>따봉·비추는 다음 상품 추천과 기본 랜덤 박스에, 상세 평가는 사업주 분석에 반영됩니다.</p></div><span class="step-chip">${allReviewed ? "상세 평가 완료" : `${orderReviews.length} / ${uniqueProductIds.length} 완료`}</span></div>
            ${allReviewed ? `<div class="review-complete-banner"><span class="complete-mark">✓</span><div><h3>상세 평가를 모두 저장했어요.</h3><p>${order.boxType === "test" ? "테스트 응답이 사업주 분석에 반영됐습니다. 결과 공개는 사업주가 결정합니다." : "빠른 따봉·비추는 상세 평가와 별도로 언제든 변경할 수 있어요."}</p></div></div>` : ""}
            <div class="review-form-grid">${uniqueProductIds.map((productId) => renderReviewForm(order, productId)).join("")}</div>
            ${evidenceProductId ? `<div class="box-result-link"><button class="text-button" type="button" data-action="review-evidence" data-product-id="${escapeHtml(evidenceProductId)}">사업주 화면에서 반응 확인 <span aria-hidden="true">→</span></button></div>` : ""}
          </section>` : ""}
          ${renderOrderRecommendations()}` : ""}
      </main>`;
  }

  function renderOpenedBox(box, isSingleOrder = false) {
    const products = (box.productIds || []).map(getProduct).filter(Boolean);
    return `
      <article class="opened-box-card">
        <div class="opened-box-heading"><span class="eyebrow">${isSingleOrder ? "SINGLE PRODUCT ORDER" : `BOX 0${Number(box.boxNumber)}`}</span><span>${products.length}개 상품</span></div>
        <div class="opened-products">${products.map((product) => {
          const herb = getHerb(product.herbId) || DATA.herbs[0];
          return `<article class="opened-product"><div class="opened-product-art">${productArtwork(product, herb)}</div><div class="opened-product-copy"><span class="product-card-meta">${escapeHtml(herb.name)} · ${escapeHtml(product.format)}</span><h3>${escapeHtml(product.name)}</h3><p>${escapeHtml(product.flavor)}</p>${product.isHerb ? "" : `<button class="text-button" type="button" data-action="open-product" data-product-id="${escapeHtml(product.id)}">상품 정보 보기 <span aria-hidden="true">↗</span></button>`}</div></article>`;
        }).join("")}</div>
      </article>`;
  }

  function renderPreferenceReactionControls(order, product) {
    const reaction = reactionForOrder(order.id, product.id);
    const controlId = (value) => `preference-${order.id}-${product.id}-${value}`;
    return `
      <div class="preference-reaction" role="group" aria-label="${escapeHtml(product.name)} 빠른 선호도">
        <div class="preference-reaction-copy"><strong>빠른 선호도</strong><span>선택하면 다음 추천과 기본 박스에 반영돼요.</span></div>
        <div class="preference-reaction-actions">
          <button id="${escapeHtml(controlId("like"))}" class="preference-reaction-button${reaction === "like" ? " is-selected" : ""}" type="button" data-action="toggle-reaction" data-order-id="${escapeHtml(order.id)}" data-product-id="${escapeHtml(product.id)}" data-reaction="like" aria-pressed="${reaction === "like"}"><span aria-hidden="true">👍</span> 따봉</button>
          <button id="${escapeHtml(controlId("dislike"))}" class="preference-reaction-button${reaction === "dislike" ? " is-selected" : ""}" type="button" data-action="toggle-reaction" data-order-id="${escapeHtml(order.id)}" data-product-id="${escapeHtml(product.id)}" data-reaction="dislike" aria-pressed="${reaction === "dislike"}"><span aria-hidden="true">👎</span> 비추</button>
        </div>
        <span class="preference-reaction-state">${reaction === "like" ? "따봉 선택됨 · 다시 누르면 취소돼요" : reaction === "dislike" ? "비추 선택됨 · 다시 누르면 취소돼요" : "하나만 눌러도 추천에 반영돼요"}</span>
        ${reaction ? `<button class="text-button preference-reaction-jump" type="button" data-action="scroll-to" data-target="order-recommendations" data-focus>바뀐 추천 보기 <span aria-hidden="true">↓</span></button>` : ""}
      </div>`;
  }

  function renderReviewForm(order, productId) {
    const product = getProduct(productId);
    if (!product) return "";
    const herb = getHerb(product.herbId) || DATA.herbs[0];
    const savedReview = state.reviews.find((review) => review.orderId === order.id && review.productId === productId);
    const testOrder = order.boxType === "test" && Boolean(order.testCampaignId);
    const testSample = testOrder && getCampaign(order.testCampaignId)?.productId === product.id;
    const testCampaign = testSample ? getCampaign(order.testCampaignId) : null;
    const testCriteria = new Set(testCampaign?.criteria || ["taste", "aroma", "satisfaction", "packageRating", "purchaseIntent", "improvements"]);
    const reviewFields = [
      ["taste", "맛", "상품의 맛은 어떠셨나요?"],
      ["aroma", "향", "상품의 향은 어떠셨나요?"],
      ["packageRating", "패키지", "포장과 설명은 이해하기 쉬웠나요?"],
      ["satisfaction", "만족도", "전체적으로 만족하셨나요?"],
      ["purchaseIntent", "구매 의향", testSample ? "정식 출시되면 구매하시겠어요?" : "다른 소비자에게 추천하고 싶나요?"],
      ["repurchaseIntent", "재구매 의향", "다시 선택할 의향이 있나요?"],
    ].filter(([key]) => !testSample || testCriteria.has(key));
    if (savedReview) {
      return `
        <article class="review-card review-saved-card"><div class="review-product-head"><div class="review-product-thumb">${productArtwork(product, herb)}</div><div><span class="eyebrow">${escapeHtml(herb.name)} · 상세 평가 저장됨</span><h3>${escapeHtml(product.name)}</h3></div></div>${renderPreferenceReactionControls(order, product)}<div class="saved-rating-grid">${ratingSummary("맛", savedReview.taste)}${ratingSummary("향", savedReview.aroma)}${ratingSummary("패키지", savedReview.packageRating)}${ratingSummary("만족도", savedReview.satisfaction)}${ratingSummary("구매 의향", savedReview.purchaseIntent)}${ratingSummary("재구매", savedReview.repurchaseIntent)}${savedReview.expectedPrice ? `<div><span>희망 가격</span><strong>${money(savedReview.expectedPrice)}</strong></div>` : ""}</div><p class="saved-note">상세 평가와 따봉·비추는 서로 독립적으로 저장돼요.</p></article>`;
    }
    return `
      <article class="review-card">
        <div class="review-product-head"><div class="review-product-thumb">${productArtwork(product, herb)}</div><div><span class="eyebrow">${escapeHtml(herb.name)} · ${escapeHtml(product.format)}</span><h3>${escapeHtml(product.name)}</h3><p>${testSample ? "신제품 테스트 샘플" : "시연 상품"}</p></div></div>
        ${renderPreferenceReactionControls(order, product)}
        <form class="rating-form" data-review-form data-order-id="${escapeHtml(order.id)}" data-product-id="${escapeHtml(product.id)}" data-campaign-id="${escapeHtml(testSample ? order.testCampaignId : "")}">
          ${reviewFields.map(([key, label, question]) => ratingField(key, label, question)).join("")}
          ${!testSample || testCriteria.has("improvements") ? `<label class="review-comment-field" for="likes-${escapeHtml(order.id)}-${escapeHtml(product.id)}">좋았던 점 <textarea id="likes-${escapeHtml(order.id)}-${escapeHtml(product.id)}" name="likes" rows="2" maxlength="500" placeholder="예: 향이 은은해서 마시기 편했어요"></textarea></label><label class="review-comment-field" for="improvement-${escapeHtml(order.id)}-${escapeHtml(product.id)}">개선됐으면 하는 점 <textarea id="improvement-${escapeHtml(order.id)}-${escapeHtml(product.id)}" name="improvements" rows="2" maxlength="500" placeholder="예: 맛을 조금 더 연하게 해주세요"></textarea></label>` : ""}
          <button class="button button-dark full-width" type="submit">이 상품 평가 저장 <span aria-hidden="true">→</span></button>
          <p class="rating-scale-note">1점: 전혀 그렇지 않음 · 5점: 매우 그렇다. 의견은 상품 개선 분석에만 사용합니다.</p>
        </form>
      </article>`;
  }

  function ratingField(name, label, question) {
    return `
      <fieldset class="rating-field">
        <legend><span>${escapeHtml(label)}</span><small>${escapeHtml(question)}</small></legend>
        <div class="rating-options" role="radiogroup" aria-label="${escapeHtml(label)} 평가">
          ${[1, 2, 3, 4, 5].map((value) => `<label class="rating-option"><input type="radio" name="${name}" value="${value}" required /><span>${value}</span></label>`).join("")}
        </div>
      </fieldset>`;
  }

  function ratingSummary(label, value) {
    const numeric = Number(value);
    return `<div><span>${label}</span><strong>${Number.isFinite(numeric) ? numeric.toFixed(1) : "—"}<small> / 5</small></strong></div>`;
  }

  function targetFromKey(key) {
    const [type, id] = String(key || "").split(":");
    if (type === "herb") {
      const herb = getHerb(id);
      if (herb) return { type, id, label: herb.name, herb, product: null };
    }
    if (type === "product") {
      const product = getProduct(id);
      if (product) {
        const herb = getHerb(product.herbId);
        return { type, id, label: product.name, herb, product };
      }
    }
    return firstProduct
      ? { type: "product", id: firstProduct.id, label: firstProduct.name, herb: getHerb(firstProduct.herbId), product: firstProduct }
      : { type: "herb", id: DATA.herbs[0].id, label: DATA.herbs[0].name, herb: DATA.herbs[0], product: null };
  }

  function productIdsForTarget(target) {
    if (target.type === "product") return [target.id];
    return [...new Set([...DATA.products, ...state.businessProducts]
      .filter((product) => product.herbId === target.id || (product.herbIds || []).includes(target.id))
      .map((product) => product.id))];
  }

  /* 발표용 예시 데이터(presentation-data.js)는 사업주 화면 집계에만 더하고, 소비자 추천·박스 구성에는 쓰지 않는다. */
  function presentationData(include) {
    return include && DATA.presentationData ? DATA.presentationData : { reviews: [], reactions: [] };
  }

  function reviewsForTarget(target, includePresentation = state.includePresentation) {
    const productIds = new Set(productIdsForTarget(target));
    const presentation = presentationData(includePresentation).reviews.filter((review) => productIds.has(review.productId));
    const hosted = (DATA.organizerReviews || [])
      .filter((review) => productIds.has(review.productId))
      .map((review) => ({ ...review, source: "organizer" }));
    const service = state.reviews
      .filter((review) => productIds.has(review.productId))
      .map((review) => ({ ...review, source: "serviceDemo" }));
    /* 실제 시연 평가를 앞에 둬서 방금 남긴 의견이 유지할 점·개선 검토 인용에 먼저 쓰이게 한다. */
    return [...service, ...hosted, ...presentation];
  }

  function reactionsForTarget(target, includePresentation = state.includePresentation) {
    const productIds = new Set(productIdsForTarget(target));
    return [...presentationData(includePresentation).reactions, ...state.reactions].filter((reaction) => productIds.has(reaction.productId) && (reaction.reaction === "like" || reaction.reaction === "dislike"));
  }

  function reactionCounts(reactions) {
    return {
      like: reactions.filter((reaction) => reaction.reaction === "like").length,
      dislike: reactions.filter((reaction) => reaction.reaction === "dislike").length,
      total: reactions.length,
    };
  }

  function average(reviews, key) {
    const values = reviews.map((review) => Number(review[key])).filter((value) => Number.isFinite(value) && value >= 1 && value <= 5);
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  }

  function ratingCount(reviews, key) {
    return reviews.map((review) => Number(review[key])).filter((value) => Number.isFinite(value) && value >= 1 && value <= 5).length;
  }

  function median(values) {
    const sorted = values.map(Number).filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
    if (!sorted.length) return null;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function priceResponseStats(reviews) {
    const values = reviews.map((review) => Number(review.expectedPrice)).filter((value) => Number.isFinite(value) && value > 0);
    const counts = new Map();
    values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
    return {
      count: values.length,
      median: median(values),
      options: [...counts.entries()].map(([price, count]) => ({ price, count })).sort((a, b) => a.price - b.price),
    };
  }

  function renderPriceAnalysis(reviews) {
    const data = priceResponseStats(reviews);
    if (!data.count) return `<div class="no-rating-data"><span>—</span><p>희망 가격 응답이 없어 가격 분석을 표시하지 않습니다.</p></div>`;
    const max = Math.max(...data.options.map((item) => item.count));
    return `<div class="price-analysis"><p class="price-median-label">응답 중앙값 <strong>${money(data.median)}</strong> · ${data.count}건</p>${data.options.map((item) => `<div class="price-row"><span>${money(item.price)}</span><div class="rating-track"><span style="width:${Math.round(item.count / max * 100)}%"></span></div><small>${item.count}건</small></div>`).join("")}<p class="price-analysis-note">표본 응답 분포입니다. 실제 적정 판매가를 보장하지 않습니다.</p></div>`;
  }

  function formatAverage(value) {
    return Number.isFinite(value) ? value.toFixed(1) : "—";
  }

  function dashboardMetric(title, value, suffix, note) {
    return `<article class="metric-card"><span>${escapeHtml(title)}</span><strong>${escapeHtml(value)}<small>${escapeHtml(suffix)}</small></strong><p>${escapeHtml(note)}</p></article>`;
  }

  function renderRatingBar(label, value, count) {
    const width = Number.isFinite(value) ? Math.max(0, Math.min(100, (value / 5) * 100)) : 0;
    return `
      <div class="rating-bar-row"><div class="rating-bar-label"><span>${escapeHtml(label)}</span><strong>${formatAverage(value)}<small> / 5</small></strong></div><div class="rating-track"><span style="width:${width}%"></span></div><small class="rating-count">${count}건</small></div>`;
  }

  function textSignals(reviews) {
    const { positive, concerns, count, sources } = window.HerbPlanner.splitFeedback(reviews);
    if (!count) return null;
    return { positive, concerns, sources };
  }

  function sourceLabel(source) {
    return source === "organizer" ? "주최 측 가상 후기" : source === "presentation" ? "발표용 예시 데이터" : "서비스 시연 평가";
  }

  /* 실제 의견 한 건과 활용 방향, 근거(건수·출처)를 함께 보여준다. */
  function renderOpinion(opinions, sources, direction, kind) {
    const origin = sourceLabel(sources[0]);
    const basis = opinions.length === 1
      ? `소비자 한 명이 남긴 ${kind} 의견이에요. 전체 소비자의 공통 반응은 아니에요.`
      : `${kind} 의견 ${opinions.length}건 중 하나예요.`;
    return `<strong>“${escapeHtml(opinions[0])}”</strong><p><b>활용 방향</b> ${escapeHtml(direction(opinions[0]))}</p><p class="signal-basis">${basis} 출처 · ${origin}</p>`;
  }

  function renderSignalCards(reviews, reactions) {
    if (!reviews.length && !reactions.length) {
      return `<div class="signal-empty"><span class="empty-icon">i</span><div><h3>아직 분석할 평가가 없어요.</h3><p>소비자가 랜덤 박스에서 상품 평가를 저장하면 해당 상품의 통계와 분석 신호가 이곳에 반영됩니다. 지금은 임의의 수치를 표시하지 않습니다.</p></div></div>`;
    }
    const counts = reactionCounts(reactions);
    const dimensions = [
      { key: "taste", label: "맛" },
      { key: "aroma", label: "향" },
      { key: "packageRating", label: "패키지" },
      { key: "satisfaction", label: "만족도" },
    ].map((dimension) => ({ ...dimension, value: average(reviews, dimension.key), count: ratingCount(reviews, dimension.key) }))
      .filter((item) => Number.isFinite(item.value));
    const highest = dimensions.length ? Math.max(...dimensions.map((item) => item.value)) : null;
    const lowest = dimensions.length ? Math.min(...dimensions.map((item) => item.value)) : null;
    const hasRatingDifference = dimensions.length > 1 && Math.abs(highest - lowest) >= 0.0001;
    const strongest = dimensions.filter((item) => Math.abs(item.value - highest) < 0.0001);
    const weakest = dimensions.filter((item) => Math.abs(item.value - lowest) < 0.0001);
    const text = textSignals(reviews);
    let keepBlock;
    if (text?.positive.length) {
      keepBlock = renderOpinion(text.positive, text.sources.positive, window.HerbPlanner.keepDirection, "긍정");
    } else if (!dimensions.length) {
      keepBlock = counts.like
        ? `<strong>따봉 ${counts.like}건</strong><p>선호 신호는 있지만 따봉만으로 구체적인 만족 이유를 알 수는 없어요.</p>`
        : `<strong>유지할 점 근거 부족</strong><p>확인된 긍정 의견이 없습니다. 추가 평가에서 좋아한 이유를 확인해 주세요.</p>`;
    } else if (dimensions.length === 1) {
      keepBlock = `<strong>${dimensions[0].label} ${dimensions[0].value.toFixed(1)} / 5</strong><p>${dimensions[0].count}건의 상세 평가만 있어 다른 항목과 비교할 수 없습니다. 유지할 점으로 단정하지 않습니다.</p>`;
    } else if (!hasRatingDifference) {
      keepBlock = `<strong>별점 차이 없음 · ${highest.toFixed(1)} / 5</strong><p>${dimensions.map((item) => `${item.label} ${item.count}건`).join(" · ")}의 점수가 같아 특정 항목을 유지할 점으로 고르지 않았습니다.</p>`;
    } else {
      keepBlock = `<strong>${strongest.map((item) => `${item.label} ${item.value.toFixed(1)}`).join(" · ")} / 5</strong><p>가장 높은 세부 평가입니다. 응답 ${strongest.map((item) => `${item.label} ${item.count}건`).join(" · ")} 기준이며, ${highest >= 4 ? "상대적인 선호 신호로 참고하세요." : "절대 점수가 높지 않아 유지할 점으로 단정하지 않습니다."}</p>`;
    }

    let improveBlock;
    if (text?.concerns.length) {
      improveBlock = renderOpinion(text.concerns, text.sources.concerns, window.HerbPlanner.improveDirection, "개선");
    } else if (!dimensions.length) {
      improveBlock = counts.dislike
        ? `<strong>비추 ${counts.dislike}건</strong><p>비추 반응만으로는 맛·향 중 어떤 이유인지 알 수 없습니다. 상세 평가에서 원인을 확인해 주세요.</p>`
        : `<strong>개선 근거 부족</strong><p>확인된 개선 의견이 없습니다. 추가 평가에서 원인을 확인해 주세요.</p>`;
    } else if (dimensions.length === 1) {
      improveBlock = `<strong>비교할 상세 평가 부족</strong><p>${dimensions[0].label} ${dimensions[0].value.toFixed(1)} / 5 평가 ${dimensions[0].count}건만 있어 개선 우선순위를 정하지 않았습니다.</p>`;
    } else if (!hasRatingDifference) {
      improveBlock = `<strong>별점 차이 없음 · ${lowest.toFixed(1)} / 5</strong><p>${dimensions.map((item) => `${item.label} ${item.count}건`).join(" · ")}의 점수가 같아 특정 개선 항목을 고르지 않았습니다. 따봉·비추만으로는 구체적인 이유를 알 수 없어요.</p>`;
    } else if (weakest.length > 1) {
      improveBlock = `<strong>최저점 동률 · ${weakest.map((item) => `${item.label} ${item.value.toFixed(1)}`).join(" · ")} / 5</strong><p>상대적으로 낮은 항목이 동률입니다. 특정 항목 하나를 우선 개선 대상으로 단정하지 말고 추가 평가로 확인해 주세요.</p>`;
    } else {
      improveBlock = `<strong>${weakest[0].label} ${weakest[0].value.toFixed(1)} / 5</strong><p>${weakest[0].count}건의 상세 평가 중 상대적으로 낮은 항목입니다. 불만으로 단정하지 말고 원인을 추가로 확인해 주세요.</p>`;
    }
    return `
      <div class="signal-grid">
        <article class="signal-card signal-positive"><span class="signal-label">유지할 점 · 소비자 근거</span>${keepBlock}</article>
        <article class="signal-card signal-watch"><span class="signal-label">개선 검토 · 소비자 근거</span>${improveBlock}</article>
        <article class="signal-card signal-quote"><span class="signal-label">상품별 빠른 선호도</span><strong>👍 ${counts.like}건 · 👎 ${counts.dislike}건</strong><p>${counts.total}건의 주문별 따봉·비추 응답, ${reviews.length}건의 상세 평가입니다. 응답 건수는 소비자 수·재구매율·전체 만족도를 뜻하지 않습니다.</p></article>
      </div>`;
  }

  function targetOptions() {
    const herbOptions = DATA.herbs.map((herb) => `<option value="herb:${escapeHtml(herb.id)}" ${state.sellerTargetKey === `herb:${herb.id}` ? "selected" : ""}>${escapeHtml(herb.name)} · 약초 전체</option>`).join("");
    const productOptions = [...DATA.products.filter((product) => product.available), ...state.businessProducts].map((product) => `<option value="product:${escapeHtml(product.id)}" ${state.sellerTargetKey === `product:${product.id}` ? "selected" : ""}>${escapeHtml(product.name)}${product.testEligible ? " · 테스트 후보" : ""}</option>`).join("");
    return `<optgroup label="약초별 반응">${herbOptions}</optgroup><optgroup label="상품별 반응">${productOptions}</optgroup>`;
  }

  function renderSourceCards(reviews) {
    const organizerCount = reviews.filter((review) => review.source === "organizer").length;
    const serviceCount = reviews.filter((review) => review.source === "serviceDemo").length;
    const presentationCount = reviews.filter((review) => review.source === "presentation").length;
    const presentation = DATA.presentationData;
    return `
      <div class="source-cards">
        <article class="source-card"><span class="source-dot source-pending"></span><div><span class="eyebrow">주최 측 가상 구매 후기</span><strong>${organizerCount}건 집계</strong><p>${escapeHtml((DATA.organizerReviews || []).length ? "주최 측이 제공한 가상 후기예요. 실제 구매자의 의견이 아니에요." : DATA.sources.organizerReviews.note)}</p><small>${escapeHtml(DATA.sources.organizerReviews.label)}</small></div></article>
        ${presentation ? `<article class="source-card"><span class="source-dot ${state.includePresentation ? "source-active" : "source-pending"}"></span><div><span class="eyebrow">${escapeHtml(presentation.label)}</span><strong>${state.includePresentation ? `${presentationCount}건 집계` : "집계에서 제외됨"}</strong><p>${escapeHtml(presentation.note)}</p><small>출처: presentation-data.js</small></div></article>` : ""}
        <article class="source-card"><span class="source-dot source-active"></span><div><span class="eyebrow">서비스 내 시연 평가</span><strong>${serviceCount}건 집계</strong><p>박스 체험 또는 개별 상품 모의 구매에서 저장된 평가입니다.</p><small>출처: 이 브라우저에 저장된 주문·평가 데이터</small></div></article>
      </div>`;
  }

  function renderReactionAnalytics(reactions, reviewCount) {
    const counts = reactionCounts(reactions);
    const presentationCount = reactions.filter((reaction) => reaction.source === "presentation").length;
    return `
      <article class="analytics-card reaction-analytics">
        <div class="analytics-card-heading"><h3>상품 선호도 응답</h3><span class="sample-count">주문별 응답</span></div>
        <div class="reaction-count-grid">
          <div><span>👍 따봉</span><strong>${counts.like}건</strong></div>
          <div><span>👎 비추</span><strong>${counts.dislike}건</strong></div>
          <div><span>전체 카드 응답</span><strong>${counts.total}건</strong></div>
          <div><span>상세 평가</span><strong>${reviewCount}건</strong></div>
        </div>
        <p class="reaction-analytics-note">취소한 반응은 제외합니다. 같은 소비자의 다른 주문은 별도 응답으로 집계하며, 이 수치는 재구매율이나 전체 구매자 만족도를 뜻하지 않습니다.${presentationCount ? ` 이 중 ${presentationCount}건은 발표용 예시 데이터예요.` : ""}</p>
      </article>`;
  }

  /* 선택한 대상의 실제 상세 평가를 최신순으로 보여준다. 집계 수치만으로 알 수 없는 이유를 사업주가 직접 읽게 한다. */
  function renderReviewList(reviews, showProductName, product) {
    const clean = (value) => String(value || "").replace(/\s*\([^)]*\)\s*/g, " ").trim();
    const registered = product && (clean(product.flavor) || clean(product.aroma))
      ? `<p class="review-registered-traits">등록된 상품 정보 · 맛 <strong>${escapeHtml(clean(product.flavor) || "미등록")}</strong> · 향 <strong>${escapeHtml(clean(product.aroma) || "미등록")}</strong> — 소비자 의견과 비교해 보세요.</p>`
      : "";
    const scoreLabels = [["taste", "맛"], ["aroma", "향"], ["packageRating", "패키지"], ["satisfaction", "만족도"]];
    const sorted = [...reviews].sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
    const entry = (review) => {
      const product = getProduct(review.productId);
      const scores = scoreLabels
        .map(([key, label]) => [label, Number(review[key])])
        .filter(([, value]) => Number.isFinite(value) && value >= 1 && value <= 5)
        .map(([label, value]) => `${label} ${value}`)
        .join(" · ");
      const likes = String(review.likes || "").trim();
      const improvements = String(review.improvements || "").trim();
      const text = String(review.text || "").trim();
      const opinions = likes || improvements
        ? `${likes ? `<p><b>좋았던 점</b> ${escapeHtml(likes)}</p>` : ""}${improvements ? `<p><b>개선됐으면 하는 점</b> ${escapeHtml(improvements)}</p>` : ""}`
        : text ? `<p>${escapeHtml(text)}</p>` : `<p class="review-entry-empty">의견 없이 별점만 남긴 평가예요.</p>`;
      const date = Date.parse(review.createdAt) ? new Date(review.createdAt).toLocaleDateString("ko-KR") : "";
      return `<li class="review-entry"><div class="review-entry-head">${showProductName && product ? `<strong>${escapeHtml(product.name)}</strong>` : ""}<span class="demo-badge">${sourceLabel(review.source)}</span>${date ? `<small>${escapeHtml(date)}</small>` : ""}</div>${scores ? `<p class="review-entry-scores">${escapeHtml(scores)} <small>/ 5</small></p>` : ""}${opinions}</li>`;
    };
    const visible = sorted.slice(0, 4);
    const rest = sorted.slice(4);
    return `
      <article class="analytics-card review-analytics">
        <div class="analytics-card-heading"><h3>상세 평가</h3><span class="sample-count">${reviews.length}건 · 최신순</span></div>
        ${registered}
        ${reviews.length
          ? `<ul class="review-entry-list">${visible.map(entry).join("")}</ul>${rest.length ? `<details class="review-entry-more"><summary>나머지 ${rest.length}건 보기</summary><ul class="review-entry-list">${rest.map(entry).join("")}</ul></details>` : ""}`
          : `<div class="no-rating-data"><span>—</span><p>아직 상세 평가가 없어요. 소비자가 내 주문·평가에서 별점과 의견을 저장하면 여기에 그대로 보여요.</p></div>`}
      </article>`;
  }

  function renderPlanningResult() {
    if (!state.planOutput) return "";
    const output = state.planOutput;
    const draft = output.planDraft;
    const jsonRequest = escapeHtml(JSON.stringify(state.planRequest, null, 2));
    const jsonResponse = escapeHtml(JSON.stringify(output, null, 2));
    return `
      <section class="plan-result" id="planner-result" aria-labelledby="plan-result-title">
        <div class="plan-result-header"><div><span class="eyebrow">PLANNING + BRANDING</span><h3 id="plan-result-title">기획·브랜딩 초안</h3><p class="seller-section-context">기획 대상 <strong>${escapeHtml(state.planRequest.target.label)}</strong></p></div><span class="demo-badge">${escapeHtml(output.displayLabel)}</span></div>
        <div class="plan-insight-feature"><span class="plan-card-label">CONSUMER INSIGHT</span><p>${escapeHtml(output.consumerInsight)}</p>${output.keepPoint ? `<p class="plan-keep-point"><b>유지할 점</b> ${escapeHtml(output.keepPoint)}</p>` : ""}<small>${escapeHtml(output.evidence.summary)}</small></div>
        <div class="plan-result-grid plan-draft-grid">
          <article class="plan-result-card plan-draft-card"><span class="plan-card-label">${draft.improvement.kind === "direction" ? "PRODUCT IMPROVEMENT" : "NEXT QUESTION"}</span><h4>${draft.improvement.kind === "direction" ? "상품 개선 방향" : "다음 평가에서 물어볼 질문"}</h4><p class="plan-draft-sentence">${draft.improvement.kind === "direction" ? escapeHtml(draft.improvement.text) : `“${escapeHtml(draft.improvement.text)}”`}</p>${draft.improvement.note ? `<p class="plan-muted">${escapeHtml(draft.improvement.note)}</p>` : ""}</article>
          <article class="plan-result-card plan-draft-card"><span class="plan-card-label">PRODUCT COPY</span><h4>상품 소개 문구</h4><p class="plan-draft-sentence">${escapeHtml(draft.productCopy.text)}</p><p class="plan-muted">${escapeHtml(draft.productCopy.basis)}</p></article>
          <article class="plan-result-card plan-draft-card"><span class="plan-card-label">ANALYSIS BASIS</span><h4>분석 근거</h4><p>${escapeHtml(draft.evidence.counts)}</p><p class="plan-muted">${escapeHtml(draft.evidence.used)}</p>${output.evidence.priceResponse?.count ? `<p class="plan-muted">희망 가격 응답 ${output.evidence.priceResponse.count}건 · ${output.evidence.priceResponse.median ? `중앙값 ${money(output.evidence.priceResponse.median)}` : "가격 분포 자료 없음"}</p>` : ""}</article>
        </div>
        <div class="plan-result-grid">
          <article class="plan-result-card"><span class="plan-card-label">NEW PRODUCT · IDEA</span><h4>${escapeHtml(output.newProductConcept.name)}</h4><p>${escapeHtml(output.newProductConcept.description)}</p><span class="plan-status-tag">${escapeHtml(output.newProductConcept.status)}</span></article>
          <article class="plan-result-card"><span class="plan-card-label">TARGET CUSTOMER</span><h4>${escapeHtml(output.targetCustomer.description)}</h4><p>${escapeHtml(output.targetCustomer.status)}</p></article>
          <article class="plan-result-card plan-brand-card"><span class="plan-card-label">BRAND CONCEPT</span><h4>${escapeHtml(output.brand.concept)}</h4><div class="name-candidates">${output.brand.nameCandidates.map((name) => `<span>${escapeHtml(name)}</span>`).join("")}</div></article>
          <article class="plan-result-card plan-brand-card"><span class="plan-card-label">PRODUCT & BRAND STORY</span><h4>브랜드 이야기 초안</h4><p>${escapeHtml(output.brand.story)}</p></article>
        </div>
        <p class="plan-disclaimer">${escapeHtml(output.disclaimer)}</p>
        <details class="schema-details"><summary>요청·응답 데이터 보기</summary><div class="schema-columns"><div><h4>요청 데이터</h4><pre>${jsonRequest}</pre></div><div><h4>응답 데이터</h4><pre>${jsonResponse}</pre></div></div></details>
      </section>`;
  }

  function renderSellerProductRegistration() {
    return `
      <section class="seller-ops-section" id="seller-products" aria-labelledby="seller-products-title">
        <div class="section-heading"><div><h2 id="seller-products-title">상품 등록</h2><p>기존 판매 상품과 출시 가능한 신제품 후보를 이 브라우저에 등록할 수 있어요.</p></div></div>
        <form class="seller-form" data-product-form>
          <fieldset class="seller-field-group"><legend>상품 기본 정보</legend><div class="seller-form-grid">
            <label>상품명<input name="name" type="text" required maxlength="80" placeholder="예: 금산 약초 블렌딩 티" /></label>
            <label>연결 약초<select name="herbId" required>${DATA.herbs.map((herb) => `<option value="${escapeHtml(herb.id)}">${escapeHtml(herb.name)}</option>`).join("")}</select></label>
            <label>상품 형태<select name="format" required>${FORM_OPTIONS.map((form) => `<option value="${escapeHtml(form)}">${escapeHtml(form)}</option>`).join("")}</select></label>
            <label>판매 단위<input name="unit" type="text" required maxlength="40" placeholder="예: 티백 10입" /></label>
            <label>가격(원)<input name="price" type="number" inputmode="numeric" min="100" max="1000000" step="100" required placeholder="12000" /></label>
            <label>맛 설명<input name="flavor" type="text" required maxlength="100" placeholder="예: 구수하고 담백함" /></label>
            <label>향 설명<input name="aroma" type="text" required maxlength="100" placeholder="예: 은은한 약초 향" /></label>
          </div></fieldset>
          <fieldset class="seller-field-group"><legend>상품 표시 정보</legend><div class="seller-form-grid">
            <label>원재료 표시<input name="ingredients" type="text" required maxlength="160" placeholder="표시사항 기준 원재료를 입력하세요" /></label>
            <label>원산지<input name="origin" type="text" maxlength="80" placeholder="자료가 확인된 경우만 입력" /></label>
            <label>브랜드명<input name="brand" type="text" maxlength="80" placeholder="확인된 브랜드명" /></label>
            <label>생산자·업체<input name="producer" type="text" maxlength="100" placeholder="실제 업체명" /></label>
            <label>알레르기 정보<input name="allergens" type="text" maxlength="160" placeholder="표시사항 기준 · 미확인 시 비워두기" /></label>
          </div></fieldset>
          <fieldset class="seller-product-stage"><legend>제품 분류</legend><div class="seller-stage-choices"><label class="seller-stage-choice"><input type="radio" name="stage" value="existing" checked /><span><strong>기존 판매 상품</strong><small>바로 상품 목록에 공개</small></span></label><label class="seller-stage-choice"><input type="radio" name="stage" value="new-product" /><span><strong>출시 예정·초기 신제품</strong><small>런칭 박스 참여 후보로 등록 · 소비자 목록에는 비공개</small></span></label></div></fieldset>
          <label class="seller-check-label"><input type="checkbox" name="saleableConfirmed" value="yes" required /><span>판매·표시 준비를 확인했습니다. 원재료와 알레르기 표시사항은 실제 자료를 검토했습니다.</span></label>
          <div class="seller-form-actions"><button class="button button-dark" type="submit">상품 등록하기 <span aria-hidden="true">→</span></button><span class="seller-local-note">상품은 다른 기기와 공유되지 않는 이 브라우저의 시연 자료로 저장됩니다.</span></div>
          ${state.notice ? `<p class="form-notice" role="status">${escapeHtml(state.notice)}</p>` : ""}
        </form>
        <div class="seller-record-list"><h3>등록한 상품 <span>${state.businessProducts.length}개</span></h3>${state.businessProducts.length ? `<div class="seller-product-records">${state.businessProducts.map((product) => { const herb = getHerb(product.herbId) || DATA.herbs[0]; return `<article class="seller-product-record"><div class="seller-record-art"><img src="${productImage(product, true)}" alt="" loading="lazy" /></div><div><span class="eyebrow">${escapeHtml(herb.name)} · ${escapeHtml(product.format)} · ${product.testEligible ? "신제품 후보" : "기존 상품"}</span><h4>${escapeHtml(product.name)}</h4><p>${money(product.price)} · ${escapeHtml(product.unit || product.format)} · ${product.available ? "판매 가능" : "테스트 전용·목록 비공개"}</p></div><span class="demo-badge">사업주 입력</span></article>`; }).join("")}</div>` : `<div class="seller-empty-inline">아직 사업주가 등록한 상품이 없습니다. 위 양식을 사용해 기존 상품 또는 판매 가능한 신제품 후보를 등록하세요.</div>`}</div>
      </section>`;
  }

  function renderSellerTestManagement() {
    const candidates = state.businessProducts.filter((product) => product.testEligible && product.saleableConfirmed);
    const campaigns = [...state.testCampaigns].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return `
      <section class="seller-ops-section" id="seller-tests" aria-labelledby="seller-tests-title">
        <div class="section-heading"><div><h2 id="seller-tests-title">신제품 테스트 신청·현황</h2><p>런칭 박스에는 등록된 판매 가능 신제품 1개가 포함돼요.</p></div><span class="demo-badge">테스트 결과는 실제 응답 기준</span></div>
        ${candidates.length ? `
          <form class="seller-form" data-test-form>
            <div class="seller-form-grid">
              <label>테스트 대상<select name="productId" required>${candidates.map((product) => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.name)}</option>`).join("")}</select></label>
              <label>테스트 캠페인 이름<input name="name" type="text" maxlength="80" required placeholder="예: 봄 약초 신제품 첫 시음" /></label>
              <label>테스트 목표 응답 수<input name="targetResponses" type="number" min="1" max="1000" value="20" required /></label>
              <label>공급 샘플 수<input name="sampleSupply" type="number" min="1" max="1000" value="20" required /></label>
              <label class="seller-full-row">테스트 목적<textarea name="description" rows="2" maxlength="240" placeholder="확인하려는 상품 가설을 적어주세요."></textarea></label>
              <fieldset class="seller-test-criteria seller-full-row"><legend>평가 항목 <small>맛·향·만족도·구매 의향·개선 의견은 필수 P0</small></legend><div>${[["taste","맛"],["aroma","향"],["packageRating","패키지"],["satisfaction","전체 만족도"],["purchaseIntent","정식 구매 의향"],["repurchaseIntent","재구매 의향"],["improvements","장점·개선 의견"]].map(([key,label]) => { const required = ["taste","aroma","satisfaction","purchaseIntent","improvements"].includes(key); return `<label><input type="checkbox" name="criteria" value="${key}" ${required ? "checked disabled" : ""} /><input type="hidden" name="criteria" value="${key}" ${required ? "" : "disabled"} /><span>${label}${required ? " · 필수" : ""}</span></label>`; }).join("")}</div></fieldset>
              <label class="seller-full-row seller-check-label"><input type="checkbox" name="saleableConfirmed" value="yes" required /><span>이 테스트 후보는 판매 가능한 출시 예정 또는 출시 초기 상품이며, 법정 표시·알레르기 정보를 확인했습니다.</span></label>
            </div>
            <div class="seller-form-actions"><button class="button button-dark" type="submit">신제품 테스트 신청하기 <span aria-hidden="true">→</span></button><span class="seller-local-note">테스트 신청 후 소비자 화면의 신제품 런칭 박스에 노출됩니다.</span></div>
          </form>` : `<div class="seller-empty-inline"><h3>테스트 후보 상품이 필요해요.</h3><p>먼저 ‘상품 등록’에서 ‘출시 예정·초기 신제품’을 선택하고, 판매·표시 준비 확인을 체크해 주세요. 미완성 시제품은 런칭 박스에 넣지 않습니다.</p><button class="button button-outline" type="button" data-action="scroll-to" data-target="seller-products">상품 등록으로 이동</button></div>`}
        <div class="seller-record-list"><h3>테스트 캠페인 <span>${campaigns.length}건</span></h3>${campaigns.length ? `<div class="seller-campaign-list">${campaigns.map((campaign) => renderSellerCampaign(campaign)).join("")}</div>` : `<div class="seller-empty-inline">등록된 테스트가 없습니다. 신제품을 등록한 후 테스트를 신청하세요.</div>`}</div>
      </section>`;
  }

  function renderSellerCampaign(campaign) {
    const product = getProduct(campaign.productId);
    const campaignReviews = state.reviews.filter((review) => review.campaignId === campaign.id);
    const responseCount = campaignReviews.length;
    const target = Math.max(1, Number(campaign.targetResponses) || 1);
    const completion = Math.min(100, Math.round((responseCount / target) * 100));
    const campaignOrders = state.orders.filter((order) => order.testCampaignId === campaign.id);
    const supplied = campaignSampleCount(campaign.id);
    const decision = campaign.outcome?.decision || "";
    const supplyFinished = supplied >= Number(campaign.sampleSupply);
    const statusText = decision === "launch" ? "정식 출시 결정" : decision === "retest" ? "추가 테스트 결정" : decision === "hold" ? "출시 보류" : supplyFinished ? "샘플 소진 · 응답 대기" : "모집 중";
    const priceValues = campaignReviews.map((review) => Number(review.expectedPrice)).filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
    const medianPrice = median(priceValues);
    return `
      <article class="seller-campaign-card">
        <div class="campaign-card-head"><div><span class="eyebrow">TEST CAMPAIGN · ${escapeHtml(campaign.id)}</span><h4>${escapeHtml(campaign.name)}</h4><p>${escapeHtml(product?.name || "등록 상품 없음")} · ${escapeHtml(campaign.description || "목표: 소비자 맛·향·구매 반응 확인")}</p></div><span class="campaign-status ${decision ? "is-complete" : "is-open"}">${statusText}</span></div>
        <div class="campaign-metrics"><div><span>공급 수량</span><strong>${Number(campaign.sampleSupply) || 0}개</strong></div><div><span>체험 주문</span><strong>${supplied}개</strong></div><div><span>평가 응답</span><strong>${responseCount}건 / 목표 ${target}건</strong></div><div><span>참여율</span><strong>${completion}%</strong></div><div><span>정식 구매 의향</span><strong>${formatAverage(average(campaignReviews,"purchaseIntent"))} / 5</strong></div>${medianPrice ? `<div><span>희망 가격 중앙값</span><strong>${money(medianPrice)}</strong></div>` : ""}</div>
        <div class="campaign-progress" role="progressbar" aria-label="테스트 응답률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${completion}"><span style="width:${completion}%"></span></div>
        ${campaignReviews.length ? `<div class="campaign-review-summary"><span>맛 ${formatAverage(average(campaignReviews,"taste"))}</span><span>향 ${formatAverage(average(campaignReviews,"aroma"))}</span><span>패키지 ${formatAverage(average(campaignReviews,"packageRating"))}</span><span>만족도 ${formatAverage(average(campaignReviews,"satisfaction"))}</span></div>` : `<p class="campaign-no-responses">실제 평가가 등록되면 응답 통계가 표시됩니다.</p>`}
         ${campaign.outcome ? `<div class="campaign-outcome"><strong>사업주 결정 · ${statusText}</strong><p>${escapeHtml(campaign.outcome.improvementText || campaign.outcome.note || "추가 개선 내용 미등록")}</p><small>공개 상태: ${campaign.outcome.published ? "소비자에게 공개" : "내부 기록"}</small></div>` : campaignReviews.length ? `<form class="campaign-outcome-form" data-outcome-form data-campaign-id="${escapeHtml(campaign.id)}"><fieldset class="campaign-decision-field"><legend>테스트 결과 결정</legend><div class="campaign-decision-options"><label><input type="radio" name="decision" value="launch" required /><span>개선 후 정식 출시</span></label><label><input type="radio" name="decision" value="retest" required /><span>추가 테스트</span></label><label><input type="radio" name="decision" value="hold" required /><span>출시 보류</span></label></div></fieldset><label>개선·결정 내용<textarea name="improvementText" rows="3" maxlength="1000" required placeholder="평가에서 확인한 내용을 어떻게 반영했는지, 또는 왜 추가 테스트/보류하는지 입력하세요."></textarea></label><label class="seller-check-label"><input type="checkbox" name="publish" value="yes" /><span>이 결정과 개선 내용을 소비자 테스트 결과에 공개</span></label><button class="button button-dark" type="submit">사업주 결과 등록 <span aria-hidden="true">→</span></button></form>` : `<p class="campaign-no-responses">소비자 반응이 들어온 뒤 출시·추가 테스트·보류 결정을 등록할 수 있습니다.</p>`}
      </article>`;
  }

  function renderSeller() {
    const target = targetFromKey(state.sellerTargetKey);
    const reviews = reviewsForTarget(target);
    const reactions = reactionsForTarget(target);
    const reviewCount = reviews.length;
    const taste = average(reviews, "taste");
    const aroma = average(reviews, "aroma");
    const satisfaction = average(reviews, "satisfaction");
    const repurchase = average(reviews, "repurchaseIntent");
    const purchaseIntent = average(reviews, "purchaseIntent");
    const packageRating = average(reviews, "packageRating");
    /* 소비자 평가에서는 가격을 묻지 않는다. 이전 응답이나 주최 측 후기에 가격이 있을 때만 가격 분석을 보여준다. */
    const price = priceResponseStats(reviews);
    const targetType = target.type === "herb" ? "약초별 통합" : "상품별 반응";
    return `
      <main class="seller-shell">
        ${renderServiceIntro({
          className: "seller-service-intro",
          title: "사업주 화면",
          description: "어떤 반응이 있었는지 먼저 살펴보세요. 등록한 신제품은 런칭 박스로 선보이고, 평가를 모아 개선 방향을 정할 수 있어요.",
        })}
        <nav class="seller-section-links" aria-label="사업주 화면에서 이동">
          <button class="text-button" type="button" data-action="scroll-to" data-target="dashboard" data-focus>소비자 반응 <span aria-hidden="true">↓</span></button>
          <button class="text-button" type="button" data-action="scroll-to" data-target="seller-products" data-focus>상품 등록 <span aria-hidden="true">↓</span></button>
          <button class="text-button" type="button" data-action="scroll-to" data-target="seller-tests" data-focus>신제품 테스트 <span aria-hidden="true">↓</span></button>
          <button class="text-button" type="button" data-action="scroll-to" data-target="planning" data-focus>상품 기획 <span aria-hidden="true">↓</span></button>
        </nav>
        <section class="dashboard-section" id="dashboard" aria-labelledby="dashboard-title">
          <div class="section-heading"><div><h2 id="dashboard-title">소비자 반응</h2><p class="seller-section-context"><strong>${escapeHtml(target.label)}</strong>에 연결된 평가만 집계해요.</p></div><span class="dashboard-period">시연 대시보드 · 실시간 집계</span></div>
          <div class="seller-toolbar">
            <div><label for="seller-target">분석할 약초 또는 상품</label><select id="seller-target" name="seller-target">${targetOptions()}</select></div>
            <div class="seller-toolbar-actions">${DATA.presentationData ? `<button class="button button-outline presentation-toggle" type="button" data-action="toggle-presentation" aria-pressed="${state.includePresentation}">발표용 예시 데이터 ${state.includePresentation ? "포함 중" : "꺼짐"}</button>` : ""}<span class="target-kind">${targetType}</span></div>
          </div>
          <div class="metric-grid metric-grid-p0${price.count ? "" : " is-without-price"}">
            ${dashboardMetric("평가 건수", String(reviewCount), "건", reviewCount ? "출처별 집계 내역은 아래에서 확인" : "아직 연결된 평가가 없습니다")}
            ${dashboardMetric("평균 만족도", formatAverage(satisfaction), "/ 5", reviewCount ? "저장된 평가 기준" : "평가 저장 후 표시")}
            ${dashboardMetric("정식 구매 의향", formatAverage(purchaseIntent), "/ 5", reviewCount ? "테스트 상품 출시 시 선택 의향" : "평가 저장 후 표시")}
            ${price.count ? dashboardMetric("희망 가격 중앙값", money(price.median), "", `${price.count}건 응답`) : ""}
            ${dashboardMetric("맛 · 향 · 패키지", `${formatAverage(taste)} · ${formatAverage(aroma)} · ${formatAverage(packageRating)}`, "/ 5", reviewCount ? "항목별 평가 평균" : "평가 저장 후 표시")}
          </div>
          <div class="analytics-grid${price.count ? "" : " is-without-price"}">
            <article class="analytics-card rating-analytics"><div class="analytics-card-heading"><h3>맛과 향에 대한 평가</h3><span class="sample-count">${reviewCount}건</span></div>
              ${reviewCount ? `<div class="rating-bars">${renderRatingBar("맛", taste, ratingCount(reviews, "taste"))}${renderRatingBar("향", aroma, ratingCount(reviews, "aroma"))}${renderRatingBar("패키지", packageRating, ratingCount(reviews, "packageRating"))}${renderRatingBar("만족도", satisfaction, ratingCount(reviews, "satisfaction"))}${renderRatingBar("구매 의향", purchaseIntent, ratingCount(reviews, "purchaseIntent"))}${renderRatingBar("재구매 의향", repurchase, ratingCount(reviews, "repurchaseIntent"))}</div>` : `<div class="no-rating-data"><span>—</span><p>평가 데이터가 없어 차트를 표시하지 않습니다.</p></div>`}
            </article>
            ${price.count ? `<article class="analytics-card price-analytics"><div class="analytics-card-heading"><h3>희망 구매 가격</h3></div>${renderPriceAnalysis(reviews)}</article>` : ""}
            ${renderReactionAnalytics(reactions, reviewCount)}
            ${renderReviewList(reviews, target.type === "herb", target.product)}
            <article class="analytics-card source-analytics"><div class="analytics-card-heading"><h3>분석 데이터 출처</h3><span class="source-lock">출처 분리</span></div>${renderSourceCards(reviews)}</article>
          </div>
          <div class="signals-section"><div class="section-heading compact-heading"><div><h3>유지할 점과 개선 검토</h3><p>실제 후기·별점만 근거로 사용합니다. 적은 응답이나 따봉·비추만으로 원인을 단정하지 않습니다.</p></div></div>${renderSignalCards(reviews, reactions)}</div>
        </section>
        ${renderSellerProductRegistration()}
        ${renderSellerTestManagement()}
        <section class="planning-section" id="planning" aria-labelledby="planning-title">
          <div class="planning-intro"><h2 id="planning-title">반응을 읽고,<br /><em>다음 이야기를 기획해요.</em></h2><p>선택한 약초·상품 정보와 확인 가능한 반응을 바탕으로 개선 방향과 브랜드 초안을 함께 살펴보세요.</p></div>
          <div class="planning-request-card"><div class="request-step"><span>01</span><div><strong>대상 선택</strong><p>위의 분석 대상을 사용합니다.</p></div></div><div class="request-step"><span>02</span><div><strong>근거 확인</strong><p>집계 건수와 자료 출처를 함께 표시합니다.</p></div></div><div class="request-step"><span>03</span><div><strong>반응 분석·초안</strong><p>실제 평가를 집계해 반응 분석과 기획·브랜딩 초안을 만들어요.</p></div></div><button class="button button-dark full-width" type="button" data-action="generate-plan" ${state.planLoading ? 'disabled aria-busy="true"' : ""}>반응 분석·기획 초안 만들기 <span aria-hidden="true">→</span></button><p class="api-status-note" role="status"><span class="status-pulse"></span> 평가 데이터만 근거로 작성 · 외부 전송 없음</p></div>
          ${renderPlanningResult()}
        </section>
        <section class="seller-footer-note"><span class="notice-mark" aria-hidden="true">i</span><p>기획 문안은 판매자가 실제 상품 정보와 제조 가능성을 확인한 뒤 사용해야 합니다. 확인되지 않은 효능, 원산지, 생산자 정보는 표시하지 않습니다.</p></section>
      </main>`;
  }

  function renderDetailDialog() {
    if (!state.detail) return `<dialog class="detail-dialog" id="detail-dialog" aria-label="상품 상세"></dialog>`;
    if (state.detail.type === "herb") {
      const herb = getHerb(state.detail.id);
      if (!herb) return `<dialog class="detail-dialog" id="detail-dialog"></dialog>`;
      const related = productsForHerb(herb.id);
      return `
        <dialog class="detail-dialog herb-dialog" id="detail-dialog" aria-labelledby="dialog-title">
          <form method="dialog"><button class="dialog-close" aria-label="닫기">×</button></form>
          <div class="dialog-herb-head tone-${escapeHtml(herb.color)}"><div>${characterSvg(herb, "dialog-character")}</div><div><span class="eyebrow">HERB STORY · 시연 소개</span><h2 id="dialog-title">${escapeHtml(herb.name)}</h2><p>${escapeHtml(herb.characterTitle)}</p></div></div>
          <div class="dialog-body"><p class="dialog-description">${escapeHtml(herb.demoDescription)}</p><div class="dialog-info-grid"><div><span>출하시기</span><strong>${escapeHtml(herb.harvestLabel)}</strong></div><div><span>생산·재배 이야기</span><strong>확인 자료 연결 대기</strong></div></div>
            <div class="dialog-related"><h3>${escapeHtml(herb.name)} 관련 시연 상품</h3>${related.length ? `<div class="product-grid product-grid-compact">${related.map((product) => renderProductCard(product, true)).join("")}</div>` : `<p>연결된 상품이 없습니다.</p>`}</div>
          </div>
        </dialog>`;
    }
    const product = getProduct(state.detail.id);
    if (!product) return `<dialog class="detail-dialog" id="detail-dialog"></dialog>`;
    const herb = getHerb(product.herbId) || DATA.herbs[0];
    const health = productHealth(product);
    const actionsFirst = state.view === "taste";
    const orderActions = `<div class="dialog-order-actions"><button class="button button-dark full-width" type="button" data-action="buy-product" data-product-id="${escapeHtml(product.id)}">${hasPurchasedProduct(product.id) ? "다시 구매하기" : "시연 구매하기"} · ${money(salePrice(product))}</button><button class="button button-outline full-width" type="button" data-action="navigate" data-view="boxes">랜덤 박스에서 발견하기</button></div>`;
    return `
      <dialog class="detail-dialog product-dialog" id="detail-dialog" aria-labelledby="dialog-title">
        <form method="dialog"><button class="dialog-close" aria-label="닫기">×</button></form>
        <div class="dialog-product-grid"><div class="dialog-product-art">${productArtwork(product, herb)}</div><div class="dialog-product-info"><span class="eyebrow">${escapeHtml(herb.name)} · ${escapeHtml(product.format)}</span><h2 id="dialog-title">${escapeHtml(product.name)}</h2><p class="dialog-price">${renderPrice(product)} <small>시연가 · 실제 판매 가격 아님</small></p><span class="demo-badge">시연 상품 정보</span></div></div>
        <div class="dialog-body">${actionsFirst ? orderActions : ""}<dl class="product-detail-list"><div><dt>주원료</dt><dd>${escapeHtml(product.ingredients)}</dd></div><div><dt>상품 형태·용량</dt><dd>${escapeHtml(product.format)} · ${escapeHtml(product.unit || "단위 미등록")}</dd></div><div><dt>맛</dt><dd>${escapeHtml(product.flavor)}</dd></div><div><dt>향</dt><dd>${escapeHtml(product.aroma)}</dd></div>${health ? `<div><dt>약초의 쓰임</dt><dd><b>${escapeHtml(health.part)}</b><br />${escapeHtml(health.short)}</dd></div><div><dt>주의할 점</dt><dd>${escapeHtml(health.care)}</dd></div><div><dt>쓰임 출처</dt><dd>${renderHealthSources(health)}</dd></div>` : ""}<div><dt>브랜드</dt><dd>${product.brand ? escapeHtml(product.brand) : "미등록 · 자료 연결 대기"}</dd></div><div><dt>원산지</dt><dd>${product.origin ? escapeHtml(product.origin) : "미등록 · 자료 연결 대기"}</dd></div><div><dt>생산자</dt><dd>${product.producer ? escapeHtml(product.producer) : "미등록 · 자료 연결 대기"}</dd></div><div><dt>알레르기</dt><dd>${product.allergens ? escapeHtml(product.allergens) : "미등록 · 실제 표시사항 확인 필요"}</dd></div></dl><p class="dialog-source-note">${health ? "약초의 쓰임은 예로부터 전해 오는 내용이며, 이 상품의 효능이 아니에요. 임신 중이거나 약을 먹고 있다면 의사·약사와 먼저 상담하세요." : "건강 효능 정보는 제공하지 않습니다."}</p>${actionsFirst ? "" : orderActions}</div>
      </dialog>`;
  }

  function renderFooter() {
    const footerNav = state.view === "seller" ? "" : `
      <nav class="footer-nav" aria-label="하단 메뉴">
        <button class="text-button" type="button" data-action="navigate" data-view="seller">사업주</button>
        ${HERB_GO_AVAILABLE
          ? `<button class="text-button" type="button" data-action="navigate" data-view="taste" data-target="herb-go">약초GO</button>`
          : `<a class="text-button" href="${K_HEOJUN_URL}">K-허준</a>`}
      </nav>`;
    if (state.view === "discover") {
      return `
        <footer class="inside-footer"><div class="inside-brand">HERB DISCOVERY <small>GEUMSAN</small></div><p>금산 약초 체험 커머스 · 소비자 평가를 지역 상품의 다음 장으로 연결합니다.</p>${footerNav}</footer>`;
    }
    return `
      <footer class="site-footer"><div class="inside-brand service-brand">HERB DISCOVERY<small>GEUMSAN</small></div><p>상품과 주문은 시연용이에요.</p>${footerNav}</footer>`;
  }

  function renderApp() {
    if (homeMotionCleanup) {
      homeMotionCleanup();
      homeMotionCleanup = null;
    }
    const isHome = state.view === "discover";
    const serviceNavigation = !isHome && state.view !== "taste";
    const focusId = !isHome && ROOT.contains(document.activeElement) ? document.activeElement.id : "";
    const body = {
      discover: renderDiscover,
      taste: renderTasteAndDex,
      products: renderProducts,
      boxes: renderBoxes,
      order: renderOrder,
      "test-results": renderTestResults,
      seller: renderSeller,
      popular: renderPopularPage,
    }[state.view]();
    ROOT.innerHTML = `${renderHeader()}${body}${renderFooter()}${renderDetailDialog()}${state.notice ? `<div class="toast-message" data-toast role="status">${escapeHtml(state.notice)}</div>` : ""}${state.storageWarning ? `<div class="toast-message" role="status">브라우저 저장에 실패했습니다. 이 탭을 닫으면 시연 데이터가 사라질 수 있습니다.</div>` : ""}`;
    /* 안내는 읽을 시간만큼 보여준 뒤 스스로 사라진다. */
    const toast = ROOT.querySelector("[data-toast]");
    if (toast) window.setTimeout(() => toast.remove(), 3500 + state.notice.length * 60);
    state.notice = "";
    ROOT.classList.toggle("is-consumer-home", isHome);
    ROOT.classList.toggle("is-service-view", !isHome);
    ROOT.classList.toggle("service-shell", serviceNavigation);
    ROOT.classList.toggle("is-popular-page", state.view === "popular");
    if (isHome) {
      const stops = [initExplodedHome(), initPopularMotion()];
      homeMotionCleanup = () => stops.forEach((stop) => stop?.());
    } else {
      homeMotionCleanup = initRecommendMotion();
    }
    const dialog = document.getElementById("detail-dialog");
    dialog.addEventListener("close", () => {
      if (!dialog.isConnected) return;
      state.detail = null;
      if (detailOpener) {
        ROOT.querySelectorAll(detailOpener.selector)[detailOpener.index]?.focus({ preventScroll: true });
        detailOpener = null;
      }
    });
    if (state.detail && typeof dialog.showModal === "function") {
      dialog.showModal();
    } else if (focusId) {
      document.getElementById(focusId)?.focus({ preventScroll: true });
    }
  }

  function openDetail(type, id, control) {
    if (!control.closest("dialog")) {
      const selector = `[data-action="open-${type}"][data-${type}-id="${CSS.escape(id)}"]`;
      detailOpener = { selector, index: Array.from(ROOT.querySelectorAll(selector)).indexOf(control) };
    }
    state.detail = { type, id };
    renderApp();
  }

  function initExplodedHome() {
    const section = document.getElementById("explode");
    const stage = document.getElementById("inside-stage");
    const scene = document.getElementById("inside-scene");
    const lines = document.getElementById("inside-lines");
    const labels = document.getElementById("inside-labels");
    const hero = document.getElementById("inside-hero");
    const zoom = document.getElementById("inside-zoom");
    const closing = document.getElementById("inside-closing");
    const stateMarks = [...document.querySelectorAll("#inside-state span")];
    const progressBar = document.getElementById("inside-progress");
    const light = document.getElementById("inside-light");
    const header = ROOT.querySelector(".inside-top");
    if (!section || !stage || !scene || !lines || !labels) return null;

    const month = selectedMonth();
    const herb = getBirthHerb(month) || DATA.herbs[0];
    const parts = insideBoxParts(herb, month);
    const zOrder = { cards: 2, herb: 2, jar: 2, base: 3, lid: 4 };
    const elements = {};
    const NS = "http://www.w3.org/2000/svg";
    parts.forEach((part) => {
      const image = new Image();
      image.src = `/reference-assets/inside-box/${part.file}`;
      image.alt = part.title;
      image.className = "inside-part";
      image.width = part.w;
      image.height = part.h;
      image.style.zIndex = String(zOrder[part.key]);
      image.decoding = "async";
      image.draggable = false;
      scene.appendChild(image);

      const label = document.createElement("div");
      label.className = "inside-label";
      label.innerHTML = `<div class="n">${String(part.id).padStart(2, "0")}</div><div class="t">${escapeHtml(part.title)}</div><div class="d">${escapeHtml(part.desc)}</div>`;
      labels.appendChild(label);

      const line = document.createElementNS(NS, "line");
      const dot = document.createElementNS(NS, "circle");
      dot.setAttribute("r", "2.5");
      lines.appendChild(line);
      lines.appendChild(dot);
      elements[part.id] = { image, label, line, dot };
    });

    const heroHerbs = HERO_HERBS.map((herbItem) => {
      const image = new Image();
      image.src = `/reference-assets/inside-box/${herbItem.file}`;
      image.alt = "";
      image.className = "inside-part";
      image.style.width = `${herbItem.w}px`;
      image.style.zIndex = herbItem.back ? "1" : "5";
      image.decoding = "async";
      image.draggable = false;
      scene.appendChild(image);
      return { ...herbItem, image };
    });

    const boxOf = (items) => {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      items.forEach((item) => {
        x0 = Math.min(x0, item.x);
        y0 = Math.min(y0, item.y);
        x1 = Math.max(x1, item.x + item.w);
        y1 = Math.max(y1, item.y + item.h);
      });
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    };
    const explodedBounds = boxOf(parts.map((part) => ({ ...part, y: part.y + part.dy })));
    const assembledBounds = boxOf([parts[0], parts[4]].map((part) => ({ ...part, y: part.ay })));
    const zoomPart = parts.find((part) => part.id === 3);
    const split = { 1: [0.10, 0.22], 2: [0.17, 0.29], 3: [0.24, 0.36], 4: [0.31, 0.43], 5: [0.40, 0.46] };
    const close = { 4: [0.75, 0.83], 3: [0.77, 0.85], 2: [0.79, 0.87], 1: [0.81, 0.89], 5: [0.75, 0.89] };
    const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
    const lerp = (from, to, amount) => from + (to - from) * amount;
    const ease = (amount) => amount < 0.5 ? 4 * amount * amount * amount : 1 - Math.pow(-2 * amount + 2, 3) / 2;
    const segment = (progress, start, end) => clamp((progress - start) / (end - start));
    const easedSegment = (progress, start, end) => ease(segment(progress, start, end));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let cameras = null;
    let frame = 0;
    let captureFrame = 0;

    function cameraFor(bounds, fraction, anchorX, anchorY) {
      return {
        fx: bounds.cx,
        fy: bounds.cy,
        scale: (height * fraction) / Math.max(1, bounds.h),
        ax: width * anchorX,
        ay: height * anchorY,
      };
    }

    /* 글자와 박스가 겹치지 않도록 실제 글자 크기를 재서 박스 크기와 위치를 정한다. */
    function textRight(element) {
      const range = document.createRange();
      return Math.max(...[...element.querySelectorAll("h1, p, .inside-hero-actions button")].map((node) => {
        range.selectNodeContents(node);
        return range.getBoundingClientRect().right;
      }));
    }

    function cameraBetween(bounds, top, bottom, maxFraction, anchorX) {
      const space = Math.max(90, bottom - top);
      const camera = cameraFor(bounds, Math.min(maxFraction, space / height), anchorX, 0);
      return { ...camera, ay: top + space / 2 };
    }

    function calculateCameras() {
      const mobile = width < 700;
      const headerBottom = header?.offsetHeight || 64;
      const zoomBounds = { ...zoomPart, cx: zoomPart.x + zoomPart.w / 2, cy: zoomPart.y + zoomPart.dy + zoomPart.h / 2 };
      const closingTop = Math.min(height - (mobile ? 68 : 52) - closing.offsetHeight, mobile ? height : height * 0.48);
      if (mobile) closing.style.removeProperty("top");
      else closing.style.top = `${closingTop}px`;
      const closingCamera = cameraBetween(assembledBounds, headerBottom + 6, closingTop - 26, mobile ? 0.32 : 0.36, 0.5);
      if (mobile) {
        const zoomTop = height - 64 - zoom.offsetHeight;
        return {
          start: cameraFor(assembledBounds, 0.34, 0.5, 0.66),
          exploded: cameraFor(explodedBounds, 0.74, 0.30, 0.535),
          zoom: cameraBetween(zoomBounds, headerBottom + 12, zoomTop - 22, 0.34, 0.5),
          close: closingCamera,
        };
      }
      const start = cameraFor(assembledBounds, 0.56, 0.66, 0.52);
      const heroEdge = textRight(hero) + 10;
      start.scale = Math.min(start.scale, (width - heroEdge - 16) / 605);
      start.ax = Math.min(Math.max(start.ax, heroEdge + 355 * start.scale), width - 16 - 250 * start.scale);
      /* 봉투가 56vw에서 시작하는 설명을 넘지 않게 */
      const zoomCamera = cameraFor(zoomBounds, 0.62, 0.34, 0.52);
      zoomCamera.scale = Math.min(zoomCamera.scale, (width * 0.22 - 18) * 2 / zoomPart.w);
      return {
        start,
        exploded: cameraFor(explodedBounds, 0.84, 0.42, 0.53),
        zoom: zoomCamera,
        close: closingCamera,
      };
    }

    function measure() {
      width = stage.clientWidth || window.innerWidth;
      height = stage.clientHeight || window.innerHeight;
      cameras = calculateCameras();
      lines.setAttribute("viewBox", `0 0 ${width} ${height}`);
    }

    function cameraAt(progress) {
      if (progress < 0.08) return cameras.start;
      if (progress < 0.22) return mixCamera(cameras.start, cameras.exploded, ease(segment(progress, 0.08, 0.22)));
      if (progress < 0.53) return cameras.exploded;
      if (progress < 0.59) return mixCamera(cameras.exploded, cameras.zoom, ease(segment(progress, 0.53, 0.59)));
      if (progress < 0.70) return cameras.zoom;
      if (progress < 0.75) return mixCamera(cameras.zoom, cameras.exploded, ease(segment(progress, 0.70, 0.75)));
      if (progress < 0.89) return mixCamera(cameras.exploded, cameras.close, ease(segment(progress, 0.75, 0.89)));
      return cameras.close;
    }

    function mixCamera(from, to, amount) {
      return {
        fx: lerp(from.fx, to.fx, amount),
        fy: lerp(from.fy, to.fy, amount),
        scale: lerp(from.scale, to.scale, amount),
        ax: lerp(from.ax, to.ax, amount),
        ay: lerp(from.ay, to.ay, amount),
      };
    }

    function partOpenAt(id, progress) {
      if (progress < 0.75) return ease(segment(progress, split[id][0], split[id][1]));
      return 1 - ease(segment(progress, close[id][0], close[id][1]));
    }

    function getProgress() {
      const rect = section.getBoundingClientRect();
      return clamp(-rect.top / Math.max(1, section.offsetHeight - height));
    }

    function render(progress) {
      if (!cameras) return;
      const camera = cameraAt(progress);
      const mobile = width < 700;
      const zoomAmount = progress < 0.53 ? 0 : progress < 0.59 ? segment(progress, 0.55, 0.59) : progress < 0.70 ? 1 : 1 - segment(progress, 0.70, 0.73);
      const toScreen = (x, y) => [(x - camera.fx) * camera.scale + camera.ax, (y - camera.fy) * camera.scale + camera.ay];
      let rightEdge = -Infinity;
      const positions = {};

      parts.forEach((part) => {
        const openness = part.id === 5 ? 1 : partOpenAt(part.id, progress);
        const sourceY = lerp(part.ay, part.y + part.dy, openness);
        const [x, y] = toScreen(part.x, sourceY);
        const screenWidth = part.w * camera.scale;
        const screenHeight = part.h * camera.scale;
        positions[part.id] = { openness, x, y, width: screenWidth, height: screenHeight };
        rightEdge = Math.max(rightEdge, x + screenWidth);

        const partElement = elements[part.id];
        partElement.image.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${camera.scale.toFixed(4)})`;
        const isInside = ["cards", "herb", "jar"].includes(part.key);
        const zoomOpacity = part.id === 3 ? 1 : 1 - zoomAmount * (mobile ? 1 : 0.8);
        partElement.image.style.opacity = String((isInside ? clamp(openness / 0.35) : 1) * zoomOpacity);
      });

      const herbOut = reducedMotion ? segment(progress, 0.04, 0.09) : easedSegment(progress, 0.03, 0.15);
      const herbBack = reducedMotion ? segment(progress, 0.88, 0.92) : easedSegment(progress, 0.85, 0.93);
      heroHerbs.forEach((herbItem) => {
        const away = progress < 0.5 ? herbOut : herbItem.closing ? 1 - herbBack : 1;
        const drift = reducedMotion ? 0 : away;
        const spread = mobile ? 0.82 : 1;
        const centerX = assembledBounds.cx + (herbItem.cx - assembledBounds.cx) * spread + herbItem.dx * drift;
        const [x, y] = toScreen(centerX - herbItem.w / 2, herbItem.cy - herbItem.w * herbItem.ratio / 2 + herbItem.dy * drift);
        herbItem.image.style.opacity = String(1 - segment(away, 0.25, 0.9));
        herbItem.image.style.visibility = away > 0.9 ? "hidden" : "visible";
        herbItem.image.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${camera.scale.toFixed(4)})`;
      });
      if (light) light.style.transform = `translate3d(${camera.ax.toFixed(1)}px,${camera.ay.toFixed(1)}px,0)`;
      header?.classList.toggle("is-solid", section.getBoundingClientRect().bottom <= header.offsetHeight);

      const labelWidth = mobile ? 160 : 300;
      const labelX = Math.min(rightEdge + (mobile ? 14 : 44), width - labelWidth - (mobile ? 18 : 32));
      parts.forEach((part) => {
        const partElement = elements[part.id];
        const position = positions[part.id];
        let opacity = part.id === 5
          ? (progress < 0.75 ? segment(progress, 0.42, 0.47) : 1 - segment(progress, 0.75, 0.80))
          : clamp((position.openness - 0.82) / 0.18);
        opacity *= 1 - zoomAmount;
        const centerY = position.y + position.height * (part.key === "base" ? 0.55 : 0.5);
        const partRight = position.x + position.width - 8 * camera.scale * 2;
        partElement.label.style.opacity = String(opacity);
        partElement.line.style.opacity = String(opacity);
        partElement.dot.style.opacity = String(opacity);
        partElement.label.style.width = `${labelWidth}px`;
        partElement.label.style.transform = `translate3d(${labelX + 8}px,${centerY}px,0) translateY(-50%)`;
        partElement.line.setAttribute("x1", String(partRight));
        partElement.line.setAttribute("y1", String(centerY));
        partElement.line.setAttribute("x2", String(labelX));
        partElement.line.setAttribute("y2", String(centerY));
        partElement.dot.setAttribute("cx", String(partRight));
        partElement.dot.setAttribute("cy", String(centerY));
      });

      const heroOpacity = 1 - segment(progress, 0.04, 0.11);
      hero.style.opacity = String(heroOpacity);
      hero.style.visibility = progress > 0.12 ? "hidden" : "visible";
      zoom.style.opacity = String(zoomAmount);
      zoom.style.visibility = zoomAmount > 0.01 ? "visible" : "hidden";
      closing.style.opacity = String(segment(progress, 0.85, 0.91));
      closing.style.visibility = progress > 0.86 ? "visible" : "hidden";
      closing.style.pointerEvents = progress > 0.88 ? "auto" : "none";
      const currentState = progress < 0.10 ? 0 : progress < 0.55 ? 1 : progress < 0.73 ? 2 : 3;
      stateMarks.forEach((mark, index) => mark.classList.toggle("on", index === currentState));
      progressBar.style.width = `${(progress * 100).toFixed(2)}%`;
    }

    function schedule() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        render(getProgress());
      });
    }

    function onResize() {
      measure();
      schedule();
    }

    function applyCaptureProgress() {
      const query = new URLSearchParams(window.location.search);
      if (!query.has("p")) return;
      const requested = Number.parseFloat(query.get("p"));
      if (!Number.isFinite(requested)) return;
      const target = clamp(requested) * Math.max(0, section.offsetHeight - height);
      captureFrame = window.requestAnimationFrame(() => {
        window.scrollTo(0, section.offsetTop + target);
        schedule();
      });
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    measure();
    render(getProgress());
    applyCaptureProgress();
    document.fonts?.ready.then(() => { if (section.isConnected) onResize(); });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      if (captureFrame) window.cancelAnimationFrame(captureFrame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
    };
  }

  function saveOrders() {
    if (!saveValue("orders", state.orders)) state.storageWarning = true;
    if (!saveValue("lastOrderId", state.lastOrderId)) state.storageWarning = true;
  }

  function createSingleOrder(productId) {
    const product = getProduct(productId);
    if (!product || !product.available || state.orderSubmitting) return;
    state.orderSubmitting = true;
    const now = new Date();
    const previous = state.orders.some((order) => order.productId === product.id || (order.boxes || []).some((box) => (box.productIds || []).includes(product.id)));
    const order = {
      id: `DEMO-${now.getTime()}-${Math.floor(Math.random() * 900 + 100)}`,
      type: "single",
      source: "demo-order",
      createdAt: now.toISOString(),
      openedAt: now.toISOString(),
      productId: product.id,
      boxType: "single",
      boxCount: 1,
      unitPrice: salePrice(product),
      totalAmount: salePrice(product),
      retailValue: Number(product.price) || 0,
      savings: Math.max(0, (Number(product.price) || 0) - salePrice(product)),
      status: "opened",
      repeatPurchase: previous,
      testCampaignId: product.testCampaignId || null,
      boxes: [{ boxNumber: 1, productIds: [product.id] }],
    };
    state.orders = [...state.orders, order];
    state.lastOrderId = order.id;
    state.storageWarning = !saveValue("orders", state.orders) || !saveValue("lastOrderId", order.id);
    state.orderSubmitting = false;
    setView("order");
  }

  function createOrder() {
    if (state.orderSubmitting) return;
    state.orderSubmitting = true;
    const birthHerb = getBirthHerb();
    const count = ["test", "gift"].includes(state.boxType) ? 1 : Math.max(1, Math.min(2, Number(state.boxCount) || 1));
    const campaign = state.boxType === "test" ? getCampaign(state.testCampaignId) || getOpenTestCampaigns()[0] : null;
    if (campaign) state.testCampaignId = campaign.id;
    const isGift = state.boxType === "gift";
    const giftItems = isGift ? selectedGiftItems() : [];
    const boxes = isGift
      ? giftItems.length === BOX_ITEMS ? [{ boxNumber: 1, productIds: giftItems.map((item) => item.id) }] : null
      : allocateBoxItems(state.boxType, count, birthHerb, campaign?.id);
    if (!state.boxType || !boxes) {
      state.orderSubmitting = false;
      state.notice = "선택한 박스의 구성 조건을 충족하는 상품이 부족하거나 테스트가 종료되었습니다. 취향 제외조건과 등록 상품을 확인해 주세요.";
      renderApp();
      return;
    }
    const now = new Date();
    const retailValue = boxes.flatMap((box) => box.productIds).map(getProduct).filter(Boolean).reduce((sum, product) => sum + salePrice(product), 0);
    const order = {
      id: `DEMO-${now.getTime()}-${Math.floor(Math.random() * 900 + 100)}`,
      type: "box",
      createdAt: now.toISOString(),
      boxType: state.boxType,
      boxCount: count,
      unitPrice: BOX_PRICES[state.boxType],
      totalAmount: BOX_PRICES[state.boxType] * count,
      retailValue,
      savings: isGift ? 0 : Math.max(0, retailValue - BOX_PRICES[state.boxType] * count),
      birthHerbId: state.boxType === "birthday" && birthHerb ? birthHerb.id : null,
      testCampaignId: state.boxType === "test" ? campaign?.id || null : null,
      status: isGift ? "opened" : "sealed",
      ...(isGift ? { openedAt: now.toISOString() } : {}),
      source: "demo-order",
      boxes,
    };
    state.orders = [...state.orders, order];
    state.lastOrderId = order.id;
    state.storageWarning = !saveValue("orders", state.orders) || !saveValue("lastOrderId", order.id);
    state.orderSubmitting = false;
    storeValue("reviews", state.reviews);
    if (isGift) {
      state.giftItems = [];
      storeValue("giftItems", []);
    }
    setView("order");
  }

  function openOrder() {
    const order = getCurrentOrder();
    if (!order || order.status !== "sealed") return;
    order.status = "opened";
    order.openedAt = new Date().toISOString();
    saveOrders();
    state.planOutput = null;
    renderApp();
    showServiceSection(document.getElementById("opened-boxes-title"), true);
  }

  function togglePreferenceReaction(orderId, productId, chosenReaction) {
    if (!["like", "dislike"].includes(chosenReaction)) return;
    const order = state.orders.find((item) => item.id === orderId);
    const orderProductIds = new Set((order?.boxes || []).flatMap((box) => box.productIds || []));
    if (!order || order.status === "sealed" || !orderProductIds.has(productId) || !getProduct(productId)) {
      state.notice = "이 주문에서 받은 상품만 평가할 수 있어요.";
      renderApp();
      return;
    }

    const existingIndex = state.reactions.findIndex((reaction) => reaction.orderId === orderId && reaction.productId === productId);
    const existing = existingIndex >= 0 ? state.reactions[existingIndex] : null;
    const reaction = existing?.reaction === chosenReaction ? null : chosenReaction;
    const lastTimestamp = state.reactions.reduce((latest, item) => Math.max(latest, Date.parse(item.updatedAt) || 0), 0);
    const updatedAt = new Date(Math.max(Date.now(), lastTimestamp + 1)).toISOString();
    const record = { orderId, productId, reaction, updatedAt };
    if (existingIndex >= 0) state.reactions[existingIndex] = record;
    else state.reactions.push(record);
    state.reactions = normalizeReactionRecords(state.reactions);
    state.storageWarning = !saveValue("reactions", state.reactions);
    state.notice = reaction === null
      ? "이 주문의 따봉·비추를 취소했어요."
      : reaction === "like"
        ? "따봉을 저장했어요. 다음 추천과 기본 박스에 반영됩니다."
        : "비추를 저장했어요. 다음 추천과 기본 박스에서 선택 가능성을 낮춥니다.";

    const sellerTarget = targetFromKey(state.sellerTargetKey);
    if (!reviewsForTarget(sellerTarget, false).length && !reactionsForTarget(sellerTarget, false).length) {
      state.sellerTargetKey = `product:${productId}`;
      storeValue("sellerTargetKey", state.sellerTargetKey);
    }
    state.planOutput = null;
    state.planRequest = null;
    renderApp();
  }

  function handleClick(event) {
    dismissServiceMenu(event);
    const control = event.target.closest("[data-action]");
    if (!control) return;
    if (control.matches("a[href]") && (event.metaKey || event.ctrlKey || event.shiftKey)) return;
    const action = control.dataset.action;
    if (action === "toggle-service-menu") {
      control.setAttribute("aria-expanded", String(control.getAttribute("aria-expanded") !== "true"));
    } else if (action === "navigate") {
      setView(control.dataset.view, { targetId: control.dataset.target });
    } else if (action === "open-popular") {
      event.preventDefault();
      openPopular(control.dataset.popularId, control);
    } else if (action === "close-popular") {
      closePopular();
    } else if (action === "review-evidence") {
      state.sellerTargetKey = "product:" + control.dataset.productId;
      state.planOutput = null;
      state.planRequest = null;
      storeValue("sellerTargetKey", state.sellerTargetKey);
      setView("seller", { targetId: "dashboard" });
    } else if (action === "scroll-to") {
      showServiceSection(document.getElementById(control.dataset.target), control.hasAttribute("data-focus"));
    } else if (action === "hero-month" || action === "pick-month") {
      const month = Number(control.dataset.month);
      if (!month || month < 1 || month > 12) return;
      state.month = month;
      state.draftMonth = month;
      state.storageWarning = !saveValue("month", month);
      renderApp();
      ROOT.querySelector('[data-action="' + action + '"][data-month="' + month + '"]')?.focus({ preventScroll: true });
    } else if (action === "confirm-birth") {
      state.month = selectedMonth();
      state.draftMonth = state.month;
      state.storageWarning = !saveValue("month", state.month);
      renderApp();
      showServiceSection(document.getElementById("birth-result"), true);
    } else if (action === "product-filter") {
      state.homeFilter = control.dataset.filter || "all";
      renderApp();
    } else if (action === "discover-herb" && HERB_GO_AVAILABLE) {
      const foundIds = new Set(state.herbGo.discoveredHerbIds || []);
      const candidates = DATA.herbs.filter((herb) => !foundIds.has(herb.id));
      if (!candidates.length) {
        state.notice = "모든 시연 약초를 이미 발견했어요.";
      } else {
        const found = randomSample(candidates, 1)[0];
        state.herbGo = { discoveredHerbIds: [...foundIds, found.id], lastHerbId: found.id };
        state.notice = `${window.HerbPlanner.withJosa(found.name, "을", "를")} 약초 도감에 기록했어요.`;
        storeValue("herbGo", state.herbGo);
      }
      renderApp();
      document.getElementById("herb-go")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (action === "clear-profile") {
      state.tasteProfile = null;
      state.notice = "취향 프로필을 지웠어요.";
      storeValue("tasteProfile", null);
      state.planOutput = null;
      renderApp();
    } else if (action === "choose-box" || action === "select-box") {
      state.boxType = control.dataset.boxType;
      state.boxCount = 1;
      if (control.dataset.testCampaignId) state.testCampaignId = control.dataset.testCampaignId;
      if (state.boxType === "test" && !getCampaign(state.testCampaignId)) state.testCampaignId = getOpenTestCampaigns()[0]?.id || "";
      storeValue("testCampaignId", state.testCampaignId);
      setView("boxes", { boxType: action === "select-box" ? state.boxType : null });
    } else if (action === "scroll-top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (action === "open-product") {
      openDetail("product", control.dataset.productId, control);
    } else if (action === "open-herb") {
      openDetail("herb", control.dataset.herbId, control);
    } else if (action === "toggle-gift") {
      toggleGiftItem(control.dataset.giftId, control.hasAttribute("data-from-tray"));
    } else if (action === "place-order") {
      createOrder();
    } else if (action === "buy-product") {
      createSingleOrder(control.dataset.productId);
    } else if (action === "open-order") {
      openOrder();
    } else if (action === "toggle-reaction") {
      togglePreferenceReaction(control.dataset.orderId, control.dataset.productId, control.dataset.reaction);
    } else if (action === "toggle-presentation") {
      state.includePresentation = !state.includePresentation;
      storeValue("includePresentation", state.includePresentation);
      state.planOutput = null;
      state.planRequest = null;
      state.notice = state.includePresentation ? "발표용 예시 데이터를 사업주 집계에 포함했어요." : "발표용 예시 데이터를 빼고 실제 시연 평가만 집계해요.";
      renderApp();
    } else if (action === "generate-plan") {
      generatePlan();
    }
  }

  /* 기획 초안: 화면의 평가 데이터로 규칙 기반 반응 분석과 기획·브랜딩 초안을 만든다. */
  function generatePlan() {
    if (state.planLoading) return;
    const target = targetFromKey(state.sellerTargetKey);
    const reviews = reviewsForTarget(target);
    const reactions = reactionsForTarget(target);
    const request = window.HerbPlanner.createRequest({
      target: { type: target.type, id: target.id, label: target.label },
      herb: target.herb,
      product: target.product,
      reviews,
      reactions,
      sources: DATA.sources,
    });
    state.planRequest = request;
    state.planOutput = window.HerbPlanner.createDemoResponse(request);
    state.planLoading = false;
    renderApp();
    document.getElementById("planner-result")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleChange(event) {
    const target = event.target;
    if (target.id === "order-history") {
      if (state.orders.some((order) => order.id === target.value)) setView("order", { orderId: target.value });
    } else if (target.id === "box-count") {
      state.boxCount = state.boxType === "test" ? 1 : Math.max(1, Math.min(2, Number(target.value) || 1));
      renderApp();
    } else if (target.id === "test-campaign-select") {
      state.testCampaignId = target.value;
      storeValue("testCampaignId", state.testCampaignId);
      renderApp();
    } else if (target.id === "seller-target") {
      state.sellerTargetKey = target.value;
      state.planOutput = null;
      state.planRequest = null;
      storeValue("sellerTargetKey", state.sellerTargetKey);
      renderApp();
    }
  }

  function handleSubmit(event) {
    const form = event.target;
    if (form.matches("[data-taste-form]")) {
      event.preventDefault();
      const formData = new FormData(form);
      const tastes = formData.getAll("tastes").map(String);
      const aromas = formData.getAll("aromas").map(String);
      const forms = formData.getAll("forms").map(String);
      if (!tastes.length && !aromas.length && !forms.length) {
        state.notice = "맛, 향, 상품 형태 중 하나 이상 선택해 주세요.";
        renderApp();
        document.getElementById("taste-test")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      state.tasteProfile = {
        tastes,
        aromas,
        forms,
        maxPrice: Number(formData.get("maxPrice")) || 0,
        excludedProductIds: formData.getAll("excludedProductIds").map(String),
        excludedIngredients: String(formData.get("excludedIngredients") || "").trim(),
        updatedAt: new Date().toISOString(),
        source: "consumer-demo",
      };
      state.notice = "취향 프로필을 저장하고 추천 조건에 적용했어요.";
      storeValue("tasteProfile", state.tasteProfile);
      state.boxType = null;
      renderApp();
      showServiceSection(document.getElementById("recommendations-title"), true);
      return;
    }

    if (form.matches("[data-product-form]")) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const formData = new FormData(form);
      const stage = String(formData.get("stage"));
      const saleableConfirmed = formData.get("saleableConfirmed") === "yes";
      if (stage === "new-product" && !saleableConfirmed) {
        state.notice = "테스트 상품은 판매 가능한 출시 예정·초기 상품이며 표시사항을 확인해야 합니다.";
        renderApp();
        return;
      }
      const now = new Date();
      const herbId = String(formData.get("herbId"));
      const herb = getHerb(herbId);
      const id = `seller-${now.getTime()}-${Math.floor(Math.random() * 90 + 10)}`;
      const product = {
        id,
        herbId,
        herbIds: [herbId],
        name: String(formData.get("name")).trim(),
        format: String(formData.get("format")),
        unit: String(formData.get("unit")).trim(),
        price: Number(formData.get("price")),
        ingredients: String(formData.get("ingredients")).trim(),
        flavor: String(formData.get("flavor")).trim(),
        aroma: String(formData.get("aroma")).trim(),
        tastes: [...new Set([...(herb?.tastes || []), ...String(formData.get("flavor")).split(/[·,，]/).map((value) => value.trim()).filter(Boolean)])],
        aromas: String(formData.get("aroma")).split(/[·,，]/).map((value) => value.trim()).filter(Boolean),
        origin: String(formData.get("origin") || "").trim() || null,
        brand: String(formData.get("brand") || "").trim() || null,
        producer: String(formData.get("producer") || "").trim() || null,
        allergens: String(formData.get("allergens") || "").trim() || null,
        imageKey: ["원액", "청"].includes(String(formData.get("format"))) ? "bottle" : "pouch",
        available: stage === "existing",
        testEligible: stage === "new-product",
        saleableConfirmed,
        launchStage: stage === "existing" ? "existing" : "test-candidate",
        demo: true,
        source: "seller-input-demo",
        createdAt: now.toISOString(),
      };
      state.businessProducts = [...state.businessProducts, product];
      state.sellerTargetKey = `product:${product.id}`;
      state.notice = stage === "new-product"
        ? "판매 준비를 확인한 신제품 후보를 등록했어요. 신제품 테스트 신청을 이어서 진행할 수 있습니다."
        : "사업주 입력 상품을 등록했어요. 이 브라우저의 소비자 상품 목록에 표시됩니다.";
      storeValue("businessProducts", state.businessProducts);
      storeValue("sellerTargetKey", state.sellerTargetKey);
      renderApp();
      document.getElementById("seller-products")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (form.matches("[data-test-form]")) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const formData = new FormData(form);
      const product = state.businessProducts.find((item) => item.id === String(formData.get("productId")));
      const criteria = formData.getAll("criteria").map(String);
      if (!product || !product.testEligible || !product.saleableConfirmed) {
        state.notice = "판매 가능 확인이 된 출시 예정·초기 신제품을 등록한 후 테스트를 신청해 주세요.";
        renderApp();
        return;
      }
      if (state.testCampaigns.some((campaign) => campaign.productId === product.id && campaign.status === "open")) {
        state.notice = "이 상품에는 이미 모집 중인 테스트가 있습니다. 기존 캠페인 현황을 확인해 주세요.";
        renderApp();
        return;
      }
      if (!criteria.length) {
        state.notice = "테스트 평가 항목을 하나 이상 선택해 주세요.";
        renderApp();
        return;
      }
      const requiredCriteria = ["taste", "aroma", "satisfaction", "purchaseIntent", "improvements"];
      if (requiredCriteria.some((criterion) => !criteria.includes(criterion))) {
        state.notice = "P0 신제품 테스트에는 맛·향·만족도·구매 의향·개선 의견이 필요합니다.";
        renderApp();
        return;
      }
      const now = new Date();
      const campaign = {
        id: `TEST-${now.getTime()}-${Math.floor(Math.random() * 90 + 10)}`,
        name: String(formData.get("name")).trim(),
        productId: product.id,
        description: String(formData.get("description") || "").trim(),
        status: "open",
        targetResponses: Number(formData.get("targetResponses")) || 20,
        sampleSupply: Number(formData.get("sampleSupply")) || 1,
        criteria,
        outcome: null,
        createdAt: now.toISOString(),
        source: "seller-input-demo",
      };
      state.testCampaigns = [...state.testCampaigns, campaign];
      state.testCampaignId = campaign.id;
      state.notice = "테스트 신청을 저장했어요. 이 브라우저의 소비자 화면에서 런칭 박스를 확인할 수 있습니다.";
      storeValue("testCampaigns", state.testCampaigns);
      storeValue("testCampaignId", state.testCampaignId);
      renderApp();
      document.getElementById("seller-tests")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (form.matches("[data-outcome-form]")) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const formData = new FormData(form);
      const campaignId = form.dataset.campaignId;
      const campaign = getCampaign(campaignId);
      const decision = String(formData.get("decision"));
      const improvementText = String(formData.get("improvementText") || "").trim();
      if (!campaign || !improvementText) {
        state.notice = "테스트 캠페인과 개선·결정 내용을 확인해 주세요.";
        renderApp();
        return;
      }
      const campaignReviews = state.reviews.filter((review) => review.campaignId === campaign.id);
      if (!campaignReviews.length) {
        state.notice = "실제 평가가 등록되기 전에는 테스트 결과를 결정할 수 없습니다.";
        renderApp();
        return;
      }
      campaign.outcome = {
        decision,
        improvementText,
        published: formData.get("publish") === "yes",
        registeredAt: new Date().toISOString(),
        reviewCount: campaignReviews.length,
        averages: {
          taste: average(campaignReviews, "taste"),
          aroma: average(campaignReviews, "aroma"),
          packageRating: average(campaignReviews, "packageRating"),
          satisfaction: average(campaignReviews, "satisfaction"),
          purchaseIntent: average(campaignReviews, "purchaseIntent"),
        },
      };
      campaign.status = decision === "launch" ? "launched" : decision === "retest" ? "retest" : "closed";
      const productIndex = state.businessProducts.findIndex((item) => item.id === campaign.productId);
      if (productIndex >= 0) {
        const updated = { ...state.businessProducts[productIndex] };
        if (decision === "launch") {
          updated.available = true;
          updated.testEligible = false;
          updated.launchStage = "launched-after-test";
        }
        updated.lastTestOutcome = campaign.outcome;
        state.businessProducts[productIndex] = updated;
      }
      state.notice = decision === "launch"
        ? "테스트 결과와 개선 내용을 등록하고 상품을 정식 상품 목록에 공개했어요."
        : "사업주가 테스트 결과와 다음 결정을 등록했어요.";
      state.planOutput = null;
      storeValue("testCampaigns", state.testCampaigns);
      storeValue("businessProducts", state.businessProducts);
      renderApp();
      document.getElementById("seller-tests")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (form.matches("[data-review-form]")) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const orderId = form.dataset.orderId;
      const productId = form.dataset.productId;
      if (state.reviews.some((review) => review.orderId === orderId && review.productId === productId)) return;
      const formData = new FormData(form);
      const review = {
        id: `${orderId}:${productId}`,
        orderId,
        productId,
        herbId: (getProduct(productId) || {}).herbId || null,
        taste: Number(formData.get("taste")),
        aroma: Number(formData.get("aroma")),
        packageRating: Number(formData.get("packageRating")),
        satisfaction: Number(formData.get("satisfaction")),
        purchaseIntent: Number(formData.get("purchaseIntent")),
        repurchaseIntent: Number(formData.get("repurchaseIntent")),
        likes: String(formData.get("likes") || "").trim(),
        improvements: String(formData.get("improvements") || "").trim(),
        text: [String(formData.get("likes") || "").trim(), String(formData.get("improvements") || "").trim()].filter(Boolean).join(" · "),
        campaignId: form.dataset.campaignId || null,
        source: "serviceDemo",
        createdAt: new Date().toISOString(),
      };
      state.reviews = [...state.reviews, review];
      state.storageWarning = !saveValue("reviews", state.reviews);
      if (!reviewsForTarget(targetFromKey(state.sellerTargetKey), false).length) {
        state.sellerTargetKey = `product:${productId}`;
        saveValue("sellerTargetKey", state.sellerTargetKey);
      }
      const order = state.orders.find((item) => item.id === orderId);
      if (order) {
        const uniqueIds = [...new Set((order.boxes || []).flatMap((box) => box.productIds || []))];
        const orderReviews = state.reviews.filter((item) => item.orderId === orderId);
        if (uniqueIds.length && uniqueIds.every((id) => orderReviews.some((item) => item.productId === id))) order.status = "reviewed";
        saveOrders();
      }
      state.planOutput = null;
      state.planRequest = null;
      renderApp();
    }
  }

  document.addEventListener("click", handleClick);
  ROOT.addEventListener("keydown", dismissServiceMenu);
  ROOT.addEventListener("focusout", dismissServiceMenu);

  function restoreRoute() {
    if (window.location.href === renderedLocation) return;
    renderedLocation = window.location.href;   // popstate와 hashchange가 함께 와도 한 번만 옮긴다
    const route = routeFromAddress();
    const apply = () => setView(route.view, { ...route, recordNavigation: false });
    if (state.view === "popular" && route.view === "discover" && !route.targetId) returnToPopular(apply, state.popularId);
    else if (state.view === "discover" && route.view === "popular") {
      homeScroll = window.scrollY;
      morphPopular(popularCard(route.popularId)?.querySelector("img"), apply, () => ROOT.querySelector(".popular-hero"));
    } else apply();
  }

  /* 예시 페이지를 오갈 때는 스크롤을 직접 되돌린다. 새로고침할 때는 브라우저가 기억한 자리를 쓴다. */
  window.addEventListener("pagehide", () => { window.history.scrollRestoration = "auto"; });
  window.addEventListener("hashchange", () => window.requestAnimationFrame(restoreRoute));
  window.addEventListener("popstate", () => window.requestAnimationFrame(restoreRoute));
  document.addEventListener("change", handleChange);
  document.addEventListener("submit", handleSubmit);
  window.addEventListener("storage", (event) => {
    if (!event.key || !event.key.startsWith(PREFIX)) return;
    state.month = Number(loadValue("month", state.month)) || 0;
    state.orders = loadValue("orders", state.orders);
    state.reviews = loadValue("reviews", state.reviews);
    state.reactions = normalizeReactionRecords(loadValue("reactions", state.reactions));
    state.businessProducts = loadValue("businessProducts", state.businessProducts);
    state.testCampaigns = loadValue("testCampaigns", state.testCampaigns);
    state.tasteProfile = loadValue("tasteProfile", state.tasteProfile);
    state.herbGo = loadValue("herbGo", state.herbGo);
    state.testCampaignId = loadValue("testCampaignId", state.testCampaignId);
    state.lastOrderId = loadValue("lastOrderId", state.lastOrderId);
    renderApp();
  });

  renderApp();
  if (initialRoute.targetId) {
    window.requestAnimationFrame(() => showServiceSection(document.getElementById(initialRoute.targetId), false));
  }
})();
