/*
 * 발표용 예시 데이터.
 * 해커톤 발표에서 사업주 화면(소비자 반응·상세 평가·유지할 점·기획 초안)이 비어 보이지 않도록 팀이 임의로 만든 평가입니다.
 * 실제 소비자 응답이 아니며, 화면에는 "발표용 예시 데이터"라는 별도 출처로 표시됩니다.
 * 사업주 화면의 "발표용 예시 데이터" 버튼으로 켜고 끌 수 있고, 이 파일을 지우면 완전히 빠집니다.
 */
(function () {
  /* [상품 ID, 맛, 향, 패키지, 만족도, 구매 의향, 재구매 의향, 좋았던 점, 개선됐으면 하는 점, 날짜] */
  const REVIEWS = [
    ["danggui-tea", 5, 3, 4, 4, 4, 4, "달콤하고 부담 없이 마시기 좋아요", "약초 특유의 향이 다소 강하게 느껴져요", "2026-12-02"],
    ["danggui-tea", 4, 3, 4, 4, 3, 3, "따뜻하게 마시니 맛이 부드러워요", "향이 강해서 처음엔 낯설었어요", "2026-12-04"],
    ["danggui-tea", 5, 4, 5, 5, 5, 4, "향긋하고 깔끔해서 매일 마시고 싶어요", "", "2026-12-06"],
    ["danggui-tea", 4, 2, 4, 3, 3, 2, "맛은 괜찮아요", "향을 조금 줄여주면 좋겠어요", "2026-12-09"],
    ["danggui-tea", 4, 4, 4, 4, 4, 4, "", "", "2026-12-11"],
    ["danggui-tea", 5, 3, 4, 4, 4, 3, "티백이라 간편하게 우려 마시기 좋아요", "", "2026-12-13"],

    ["omija-extract", 5, 4, 4, 5, 5, 5, "새콤달콤해서 탄산수에 타 먹기 좋아요", "", "2026-12-01"],
    ["omija-extract", 4, 4, 3, 4, 4, 4, "상큼하고 맛있어요", "병이 무거워서 들고 다니기 불편해요", "2026-12-05"],
    ["omija-extract", 3, 4, 3, 3, 3, 3, "", "너무 시큼해서 더 연하게 했으면 좋겠어요", "2026-12-08"],
    ["omija-extract", 5, 5, 4, 5, 5, 4, "열매 향이 은은하고 좋아요", "", "2026-12-12"],

    ["doraji-syrup", 4, 4, 4, 4, 4, 4, "목이 칼칼할 때 따뜻한 물에 타 마시기 좋아요", "", "2026-12-03"],
    ["doraji-syrup", 3, 4, 4, 3, 3, 3, "은은한 뿌리 향이 좋아요", "끝맛이 씁쓸해서 아쉬워요", "2026-12-07"],
    ["doraji-syrup", 3, 3, 3, 3, 2, 2, "", "쓴맛이 강해서 아이들은 먹기 어려워요", "2026-12-10"],
    ["doraji-syrup", 4, 4, 5, 4, 4, 3, "달큰해서 생각보다 먹기 편해요", "", "2026-12-14"],

    ["hwanggi-tea", 5, 4, 4, 5, 5, 5, "구수해서 보리차 대신 마시기 좋아요", "", "2026-12-02"],
    ["hwanggi-tea", 5, 4, 4, 5, 4, 5, "부담 없이 물처럼 마셔요", "", "2026-12-06"],
    ["hwanggi-tea", 4, 3, 4, 4, 4, 4, "고소하고 깔끔해요", "향이 조금 약해서 진하게 우리면 좋겠어요", "2026-12-11"],

    ["jiwhang-tea", 4, 3, 4, 4, 3, 3, "깊은 단맛이 있어요", "색이 진해서 처음엔 부담스러웠어요", "2026-12-04"],
    ["jiwhang-tea", 3, 3, 4, 3, 3, 2, "", "맛이 너무 진해서 연하게 했으면 해요", "2026-12-09"],
    ["jiwhang-tea", 4, 4, 4, 4, 4, 3, "따뜻하게 마시니 좋아요", "", "2026-12-13"],

    ["deodeok-chips", 5, 4, 3, 4, 4, 4, "고소하고 바삭해서 간식으로 좋아요", "봉투가 잘 안 닫혀서 포장이 아쉬워요", "2026-12-01"],
    ["deodeok-chips", 4, 4, 2, 4, 4, 3, "더덕 향이 향긋해요", "양에 비해 포장이 커요", "2026-12-05"],
    ["deodeok-chips", 5, 5, 3, 5, 5, 5, "생각보다 맛있어서 또 사고 싶어요", "", "2026-12-08"],
    ["deodeok-chips", 4, 4, 3, 4, 3, 3, "", "용량이 적어서 금방 먹었어요", "2026-12-12"],

    ["mugwort-rice-tea", 4, 4, 4, 4, 4, 4, "풀 향이 은은하고 구수해요", "", "2026-12-03"],
    ["mugwort-rice-tea", 3, 2, 4, 3, 3, 3, "", "쑥 향이 너무 강해요", "2026-12-07"],
    ["mugwort-rice-tea", 4, 3, 4, 4, 4, 3, "현미 맛이 고소해요", "", "2026-12-10"],

    ["summer-herb-blend", 4, 5, 4, 4, 4, 4, "시원한 향이 상쾌해요", "", "2026-12-06"],
    ["summer-herb-blend", 4, 4, 4, 4, 3, 3, "냉침해서 마시기 좋아요", "가격이 조금 비싸요", "2026-12-12"],
  ];

  /* 상품별 따봉·비추 응답 건수 [따봉, 비추] */
  const REACTIONS = {
    "danggui-tea": [18, 5],
    "omija-extract": [14, 3],
    "doraji-syrup": [8, 6],
    "hwanggi-tea": [16, 1],
    "jiwhang-tea": [7, 5],
    "deodeok-chips": [15, 4],
    "mugwort-rice-tea": [9, 4],
    "summer-herb-blend": [6, 2],
  };

  const keys = ["taste", "aroma", "packageRating", "satisfaction", "purchaseIntent", "repurchaseIntent"];
  const reviews = REVIEWS.map(([productId, ...rest], index) => {
    const [likes, improvements, date] = rest.slice(6);
    const review = {
      id: `presentation-${index + 1}`,
      orderId: `presentation-order-${index + 1}`,
      productId,
      likes,
      improvements,
      text: [likes, improvements].filter(Boolean).join(" · "),
      campaignId: null,
      source: "presentation",
      createdAt: `${date}T10:00:00+09:00`,
    };
    keys.forEach((key, position) => { review[key] = rest[position]; });
    return review;
  });

  const reactions = Object.entries(REACTIONS).flatMap(([productId, [likeCount, dislikeCount]]) => [
    ...Array.from({ length: likeCount }, (_, index) => ({ orderId: `presentation-${productId}-like-${index + 1}`, productId, reaction: "like", source: "presentation" })),
    ...Array.from({ length: dislikeCount }, (_, index) => ({ orderId: `presentation-${productId}-dislike-${index + 1}`, productId, reaction: "dislike", source: "presentation" })),
  ]);

  if (window.HERB_DATA) {
    window.HERB_DATA.presentationData = {
      label: "발표용 예시 데이터",
      note: "발표 시연을 위해 팀이 임의로 만든 평가예요. 실제 소비자 응답이 아니에요.",
      reviews,
      reactions,
    };
  }
})();
