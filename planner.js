/* AI API 연결 전까지 사용하는 규칙 기반 시연 처리기입니다. */
(function () {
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
      median: prices.length ? prices[Math.floor(prices.length / 2)] : null,
      distribution: [...new Set(prices)].map((price) => ({ price, count: prices.filter((value) => value === price).length })),
    };
    const positive = reviews.map((review) => String(review.likes || "").trim()).filter(Boolean);
    const concerns = reviews.map((review) => String(review.improvements || "").trim()).filter(Boolean);
    const positiveWords = ["깔끔", "은은", "향긋", "부드럽", "간편", "좋", "고소", "만족"];
    const concernWords = ["아쉽", "쓰다", "쓴맛", "강하다", "부담", "불편", "비싸", "가격", "개선", "줄여", "늘려"];
    const keywordCounts = (texts, words) => words
      .map((word) => ({ word, count: texts.filter((text) => text.includes(word)).length }))
      .filter((entry) => entry.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    result.feedback = {
      positiveCount: positive.length,
      concernCount: concerns.length,
      positiveKeywords: keywordCounts(positive, positiveWords),
      concernKeywords: keywordCounts(concerns, concernWords),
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
      insight = `현재 ${evidence.sampleCount}건의 평가에서 ${strongest[0]} 평균이 ${strongest[1].toFixed(1)}/5로 가장 높고, ${weakest[0]} 평균은 ${weakest[1].toFixed(1)}/5로 가장 낮습니다. 소수 시연 평가에서 관찰된 값입니다.`;
      improvement = `${strongest[0]}에서 관찰된 반응을 유지하고, ${weakest[0]}은 추가 시식과 원인 확인 후 개선 우선순위를 검토하세요.`;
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
        story: `${productName}을 통해 ${herbName} 가공품을 가볍게 발견하는 경험을 제안합니다. 원산지, 생산자, 재배 과정에 관한 실제 정보가 확인되기 전까지 해당 사실은 이야기 문안에 넣지 않습니다.`,
        productCopy: `${productName} — ${herbName}를 활용한 ${format} 시연 상품입니다. 상품 정보와 원재료 표시는 실제 자료 확인 후 확정해 주세요.`,
      },
      disclaimer: "기획 검토를 위한 규칙 기반 시연 결과입니다. 실제 AI API를 호출하지 않았으며, 제조 가능성·시장성·표시 광고 적합성을 보장하지 않습니다.",
    };
  }

  window.HerbPlanner = {
    createRequest,
    createDemoResponse,
  };
})();
