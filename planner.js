/* AI API 연결 전까지 사용하는 규칙 기반 시연 처리기입니다. */
(function () {
  /* 후기에서 찾을 표현. [화면에 보일 이름, 본문에서 찾을 어간들] */
  const KEYWORDS = {
    positive: [
      ["깔끔함", ["깔끔"]], ["은은함", ["은은"]], ["향긋함", ["향긋"]], ["부드러움", ["부드럽", "부드러"]], ["간편함", ["간편"]],
      ["고소함", ["고소"]], ["만족", ["만족"]], ["괜찮음", ["괜찮"]], ["좋음", ["좋"]],
    ],
    concerns: [
      ["아쉬움", ["아쉽", "아쉬"]], ["쓴맛", ["쓴맛", "쓴 맛", "쓰다", "씁쓸"]], ["너무 강함", ["강하"]], ["더 연하게", ["연하"]], ["더 진하게", ["진하"]],
      ["부담", ["부담"]], ["불편", ["불편"]], ["가격", ["가격", "비싸", "비쌉"]], ["개선", ["개선"]], ["줄이기", ["줄여", "줄이"]], ["늘리기", ["늘려", "늘리"]],
    ],
  };

  function findKeywords(texts, kind, limit = 3) {
    return KEYWORDS[kind]
      .map(([word, stems]) => ({ word, count: texts.filter((text) => stems.some((stem) => text.includes(stem))).length }))
      .filter((entry) => entry.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }

  /* 좋았던 점과 개선 의견을 나눠 적은 후기는 나눠서, 한 문장으로 온 후기는 양쪽에서 살펴본다. */
  function splitFeedback(reviews) {
    const clean = (value) => String(value || "").trim();
    const positive = [];
    const concerns = [];
    let count = 0;
    reviews.forEach((review) => {
      const likes = clean(review.likes);
      const improvements = clean(review.improvements);
      const text = clean(review.text);
      if (!likes && !improvements && !text) return;
      count += 1;
      if (likes || improvements) {
        if (likes) positive.push(likes);
        if (improvements) concerns.push(improvements);
      } else {
        positive.push(text);
        concerns.push(text);
      }
    });
    return { positive, concerns, count };
  }

  /* 받침에 맞는 조사: withJosa("쑥", "을", "를") → "쑥을" */
  function withJosa(word, closed, open) {
    const code = String(word).trim().slice(-1).charCodeAt(0) - 0xac00;
    return `${word}${code >= 0 && code <= 11171 && code % 28 ? closed : open}`;
  }

  const DIMENSIONS = ["taste", "aroma", "packageRating", "satisfaction", "purchaseIntent", "repurchaseIntent"];

  function average(values) {
    if (!values.length) return null;
    return values.reduce((total, value) => total + Number(value), 0) / values.length;
  }

  function summarizeReviews(reviews) {
    const result = { count: reviews.length, averages: {} };
    DIMENSIONS.forEach((key) => {
      const values = reviews
        .map((review) => Number(review[key]))
        .filter((value) => Number.isFinite(value) && value >= 1 && value <= 5);
      result.averages[key] = average(values);
    });
    const prices = reviews.map((review) => Number(review.expectedPrice)).filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
    result.priceResponse = {
      count: prices.length,
      median: prices.length ? (prices[Math.floor((prices.length - 1) / 2)] + prices[Math.floor(prices.length / 2)]) / 2 : null,
      distribution: [...new Set(prices)].map((price) => ({ price, count: prices.filter((value) => value === price).length })),
    };
    const positive = reviews.map((review) => String(review.likes || "").trim()).filter(Boolean);
    const concerns = reviews.map((review) => String(review.improvements || "").trim()).filter(Boolean);
    const split = splitFeedback(reviews);
    result.feedback = {
      positiveCount: positive.length,
      concernCount: concerns.length,
      positiveKeywords: findKeywords(split.positive, "positive", 5),
      concernKeywords: findKeywords(split.concerns, "concerns", 5),
    };
    return result;
  }

  function createRequest({ target, herb, product, reviews, sources }) {
    const metrics = summarizeReviews(reviews);
    const sourceCounts = reviews.reduce(
      (counts, review) => {
        const source = review.source === "organizer" ? "organizer" : "serviceDemo";
        counts[source] += 1;
        return counts;
      },
      { organizer: 0, serviceDemo: 0 }
    );

    return {
      schemaVersion: "herb-planning-request.v1",
      mode: "demo-rule-based",
      requestedAt: new Date().toISOString(),
      target: {
        type: target.type,
        id: target.id,
        label: target.label,
      },
      confirmedFacts: {
        herb: herb
          ? {
              id: herb.id,
              name: herb.name,
              harvestLabel: herb.harvestLabel,
              dataStatus: "demo",
            }
          : null,
        product: product
          ? {
              id: product.id,
              name: product.name,
              format: product.format,
              ingredients: product.ingredients,
              brand: product.brand || null,
              origin: product.origin,
              producer: product.producer,
              dataStatus: product.demo ? "demo" : "registered",
            }
          : null,
      },
      consumerEvidence: {
        sampleCount: metrics.count,
        sourceCounts,
        averages: metrics.averages,
        priceResponse: metrics.priceResponse,
        feedback: metrics.feedback,
        evaluatedTestCampaigns: [...new Set(reviews.map((review) => review.campaignId).filter(Boolean))].length,
        organizerReviewSource: sources.organizerReviews,
      },
      guardrails: [
        "건강 효능이나 질병 치료 효과를 만들지 않는다.",
        "확인되지 않은 원산지, 생산자, 원료 정보를 사실처럼 만들지 않는다.",
        "소비자 데이터가 없으면 데이터 기반 인사이트라고 표현하지 않는다.",
        "신규 상품 제안은 출시된 상품과 구분한다.",
      ],
    };
  }

  function createDemoResponse(request) {
    const facts = request.confirmedFacts;
    const herbName = facts.herb ? facts.herb.name : "선택 약초";
    const productName = facts.product ? facts.product.name : `${herbName} 가공품`;
    const format = facts.product ? facts.product.format : "가공품";
    const evidence = request.consumerEvidence;
    const averages = evidence.averages;
    const usable = [
      ["맛", averages.taste],
      ["향", averages.aroma],
      ["패키지", averages.packageRating],
      ["만족도", averages.satisfaction],
      ["정식 구매 의향", averages.purchaseIntent],
      ["재구매 의향", averages.repurchaseIntent],
    ].filter(([, value]) => Number.isFinite(value));
    const feedback = evidence.feedback || { positiveCount: 0, concernCount: 0, positive: [], concerns: [] };
    const priceResponse = evidence.priceResponse || { count: 0, median: null, distribution: [] };
    const evidenceText = evidence.sampleCount
      ? `시연 평가 ${evidence.sourceCounts.serviceDemo}건, 주최 측 후기 ${evidence.sourceCounts.organizer}건을 확인했습니다. 긍정 메모 ${evidence.feedback.positiveCount}건, 개선 의견 ${evidence.feedback.concernCount}건입니다. 표본이 적을 수 있어 방향 탐색용으로만 해석합니다.`
      : "연결된 소비자 평가가 없어 데이터 기반 인사이트는 아직 없습니다. 아래 제안은 상품 기본 정보로 만든 기획 가설입니다.";

    let insight = "소비자 평가 자료가 아직 없습니다. 상품의 원료·형태 정보만 확인할 수 있습니다.";
    let improvement = "실제 생산·원료 정보와 시식 반응을 확인한 뒤 상품 설명과 구성을 검토하세요.";
    if (usable.length) {
      const strongest = [...usable].sort((a, b) => b[1] - a[1])[0];
      const weakest = [...usable].sort((a, b) => a[1] - b[1])[0];
      if (strongest[1].toFixed(1) === weakest[1].toFixed(1)) {
        insight = `현재 ${evidence.sampleCount}건의 평가에서 ${usable.length > 1 ? "항목별 평균이 모두" : `${strongest[0]} 평균이`} ${strongest[1].toFixed(1)}/5입니다. 소수 시연 평가에서 관찰된 값이며, 아직 강점과 약점을 나눌 수 없습니다.`;
        improvement = "항목별 점수 차이가 아직 없습니다. 평가를 더 모은 뒤 개선 우선순위를 검토하세요.";
      } else {
        insight = `현재 ${evidence.sampleCount}건의 평가에서 ${strongest[0]} 평균이 ${strongest[1].toFixed(1)}/5로 가장 높고, ${weakest[0]} 평균은 ${weakest[1].toFixed(1)}/5로 가장 낮습니다. 소수 시연 평가에서 관찰된 값입니다.`;
        improvement = `${strongest[0]}에서 관찰된 반응을 유지하고, ${withJosa(weakest[0], "은", "는")} 추가 시식과 원인 확인 후 개선 우선순위를 검토하세요.`;
      }
    }
    if (feedback.concernCount) {
      improvement += ` 개선 의견 ${feedback.concernCount}건을 함께 검토하세요.`;
    }
    const feedbackInsight = feedback.positiveCount || feedback.concernCount
      ? `좋았던 점 ${feedback.positiveCount}건, 개선 의견 ${feedback.concernCount}건이 접수됐습니다.${feedback.positiveKeywords.length ? ` 선호 키워드: ${feedback.positiveKeywords.map((item) => item.word).join("·")}.` : ""}${feedback.concernKeywords.length ? ` 개선 키워드: ${feedback.concernKeywords.map((item) => item.word).join("·")}.` : ""}`
      : "서술형 의견이 없어 맛·향·패키지의 이유는 아직 파악할 수 없습니다.";

    const nameCandidates = [
      `${herbName} 오늘의 한 잔`,
      `${herbName} 작은 발견`,
      `${herbName} 데일리 셀렉션`,
    ];

    return {
      schemaVersion: "herb-planning-response.v1",
      generatedBy: "rule-based-demo",
      displayLabel: "시연용 결과 · 실제 AI 생성 아님",
      consumerInsight: insight,
      evidence: {
        summary: evidenceText,
        count: evidence.sampleCount,
        sourceCounts: evidence.sourceCounts,
        averages,
        priceResponse,
        feedbackSummary: feedbackInsight,
        testCampaignCount: evidence.evaluatedTestCampaigns,
      },
      improvementDirection: improvement,
      newProductConcept: {
        name: `${herbName} 미니 테이스팅 세트 (기획 가설)`,
        description: `${herbName} 가공품을 소량씩 경험하도록 구성하는 아이디어입니다. 실제 상품 구성과 제조 가능성은 별도로 검토해야 합니다.`,
        format,
        status: "미출시 기획 아이디어",
      },
      targetCustomer: {
        description: "약초 상품을 처음 탐색하는 20~30대 소비자",
        status: "기획 가설 · 검증 필요",
      },
      brand: {
        nameCandidates,
        concept: `금산 약초를 일상의 새로운 맛 경험으로 소개하는 ${herbName} 브랜드 방향`,
        story: `${withJosa(productName, "을", "를")} 통해 ${herbName} 가공품을 가볍게 발견하는 경험을 제안합니다. 원산지, 생산자, 재배 과정에 관한 실제 정보가 확인되기 전까지 해당 사실은 이야기 문안에 넣지 않습니다.`,
        productCopy: `${productName} — ${withJosa(herbName, "을", "를")} 활용한 ${format} 시연 상품입니다. 상품 정보와 원재료 표시는 실제 자료 확인 후 확정해 주세요.`,
      },
      disclaimer: "기획 검토를 위한 규칙 기반 시연 결과입니다. 실제 AI API를 호출하지 않았으며, 제조 가능성·시장성·표시 광고 적합성을 보장하지 않습니다.",
    };
  }

  window.HerbPlanner = {
    createRequest,
    createDemoResponse,
    findKeywords,
    splitFeedback,
    withJosa,
  };
})();
