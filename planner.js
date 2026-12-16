/* 평가 데이터로 요청 데이터를 만들고, 규칙 기반 기획 초안을 만든다. */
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

  const LIKED = /좋(?!겠|지 ?않)|만족(?!스럽지)|깔끔|은은|향긋|부드러|부드럽|고소|구수|달콤|간편|(?<!불)편하|(?<!불)편해|맛있(?!지 ?않)|괜찮|추천|부담 ?없|상쾌|시원/g;
  const DISLIKED = /좋지 ?않|맛있지 ?않|만족스럽지|아쉽|아쉬|강해|강하|강한|비싸|비쌉|불편|별로|싫|밍밍|싱거|싱겁|부담(?! ?없)|쓴맛|씁쓸|써요|텁텁|떫|약해|약하|부족|실망|어려|적어요/g;
  const WISHED = /좋겠|했으면|였으면|았으면|었으면|바라|바랍/;

  /* 한 문장으로 온 후기를 "지만·는데" 앞뒤로 나눠 좋았던 부분과 아쉬운 부분을 가른다. 어느 쪽인지 알 수 없으면 넣지 않는다. */
  function splitOpinion(text) {
    const parts = text.split(/(?<=지만|는데|은데|[.!?])[,\s]+|\n+/).map((part) => part.trim()).filter(Boolean);
    return parts.flatMap((part, index) => {
      const last = (pattern) => [...part.matchAll(pattern)].pop()?.index ?? -1;
      const liked = last(LIKED);
      const notBad = /(?:쓰|강하|불편하|비싸|부담스럽|떫|텁텁하)지 ?않/.test(part);
      const kind = WISHED.test(part) || (!notBad && last(DISLIKED) > liked) ? "concerns" : notBad || liked >= 0 ? "positive" : null;
      return kind ? [[kind, `${index > 0 ? "… " : ""}${part}${index < parts.length - 1 && !/[.!?]$/.test(part) ? " …" : ""}`]] : [];
    });
  }

  /* 좋았던 점과 개선 의견을 나눠 적은 후기는 나눠서, 한 문장으로 온 후기는 좋았던 부분과 아쉬운 부분을 갈라서 본다. */
  function splitFeedback(reviews) {
    /* "없어요"처럼 내용이 없는 답은 의견으로 세지 않는다. */
    const isBlank = (value) => /^(?:(?:딱히|특별히|아직|별로|개선할|아쉬운|좋았던)?\s*(?:점은?|것은?|건)?\s*없(?:음|어요|습니다|다|네요|었어요|었습니다)?|[-.xX]+)[.!~\s]*$/.test(value);
    const clean = (value) => { const text = String(value || "").trim(); return isBlank(text) ? "" : text; };
    const positive = [];
    const concerns = [];
    const sources = { positive: [], concerns: [] };
    let count = 0;
    const add = (list, key, text, review) => { list.push(text); sources[key].push(["organizer", "presentation"].includes(review.source) ? review.source : "serviceDemo"); };
    reviews.forEach((review) => {
      const likes = clean(review.likes);
      const improvements = clean(review.improvements);
      const text = clean(review.text);
      if (!likes && !improvements && !text) return;
      count += 1;
      if (likes || improvements) {
        if (likes) add(positive, "positive", likes, review);
        if (improvements) add(concerns, "concerns", improvements, review);
      } else {
        splitOpinion(text).forEach(([kind, part]) => add(kind === "positive" ? positive : concerns, kind, part, review));
      }
    });
    return { positive, concerns, count, sources };
  }

  /* 의견에 실제로 나온 낱말로만 무엇에 대한 이야기인지 찾는다. 찾지 못하면 추측하지 않는다. */
  const ASPECTS = [
    ["포장", /포장|패키지|봉투|뚜껑|용기|상자|박스/], ["가격", /가격|비싸|비쌉|저렴/], ["양", /용량|양이|양은|양을/],
    ["향", /향(?!상)|냄새/], ["맛", /맛|쓰다|써요|씁쓸|달콤|달달|고소|구수|새콤|단맛|마시기/],
  ];

  function findAspect(text) {
    return ASPECTS.find(([, pattern]) => pattern.test(text))?.[0] || null;
  }

  function keepDirection(text) {
    const aspect = findAspect(text);
    if (/간편|편하|편리|부담 ?없/.test(text)) return "간편하게 즐길 수 있는 점을 상품의 장점으로 살리는 것을 검토해 보세요.";
    if (!aspect) return "어떤 점이 좋았는지 다음 평가에서 한 가지 더 물어보세요.";
    return `현재의 ${withJosa(aspect, "을", "를")} 상품의 장점으로 유지하는 것을 검토해 보세요.`;
  }

  function improveDirection(text) {
    const aspect = findAspect(text);
    if (aspect === "가격") return "가격이나 용량을 바꾼 구성의 반응을 다음 평가에서 비교해 보세요.";
    if (aspect === "포장") return "포장을 바꾼 구성의 반응을 다음 평가에서 확인해 보세요.";
    if (aspect === "양") return "용량을 바꾼 구성의 반응을 다음 평가에서 확인해 보세요.";
    const stronger = /싱겁|싱거|밍밍|약하|약해|연해|연한 편|진하(?:면|게)|진했으면/.test(text);
    const weaker = /강하|강해|강한|너무 진|연하(?:면|게)|연했으면|줄여|줄이|줄였|부담|쓴맛|쓰다|써요|씁쓸|자극/.test(text);
    if (stronger !== weaker) {
      const subject = aspect || "맛이나 향";
      return weaker
        ? `${subject}의 강도를 낮춘 구성의 반응을 다음 시식에서 확인해 보세요.`
        : `${withJosa(subject, "을", "를")} 더 진하게 한 구성의 반응을 다음 시식에서 확인해 보세요.`;
    }
    return aspect
      ? `${withJosa(aspect, "이", "가")} 어떻게 아쉬웠는지 다음 평가에서 한 가지 더 물어보세요.`
      : "아쉬웠던 이유가 맛인지 향인지 다음 평가에서 한 가지 더 물어보세요.";
  }

  /* 개선 의견에서 검토할 구성을 한 구절로 찾는다. 의견에 근거가 없으면 null을 돌려 임의로 만들지 않는다. */
  function improveAction(text) {
    const aspect = findAspect(text);
    if (aspect === "가격") return "가격이나 용량을 조정한 구성";
    if (aspect === "포장") return "포장을 바꾼 구성";
    if (aspect === "양") return "용량을 바꾼 구성";
    const stronger = /싱겁|싱거|밍밍|약하|약해|연해|연한 편|진하(?:면|게)|진했으면/.test(text);
    const weaker = /강하|강해|강한|너무 진|연하(?:면|게)|연했으면|줄여|줄이|줄였|부담|쓴맛|쓰다|써요|씁쓸|자극/.test(text);
    if (stronger === weaker) return null;
    const subject = aspect || "맛이나 향";
    return weaker ? `${subject}의 강도를 낮춘 구성` : `${withJosa(subject, "을", "를")} 더 진하게 한 구성`;
  }

  /* 근거가 부족할 때 사업주가 다음 소비자 평가에서 물어볼 질문 */
  function nextQuestion(aspect) {
    return aspect ? `${withJosa(aspect, "이", "가")} 어떤 점에서 아쉬우셨나요?` : "맛과 향 중 어떤 점이 가장 좋았고, 어떤 점이 아쉬우셨나요?";
  }

  /* 등록된 맛·향을 소개 문구에 쓰기 좋은 꼴로 다듬는다. */
  function registeredTraits(product) {
    const clean = (value) => String(value || "").replace(/\s*\([^)]*\)\s*/g, " ").trim();
    const rawFlavor = clean(product.flavor);
    const flavor = !rawFlavor || /(?:함|맛|향)$/.test(rawFlavor) ? rawFlavor : `${rawFlavor}${/콤$/.test(rawFlavor) ? "한" : ""} 맛`;
    return { flavor, aroma: clean(product.aroma) };
  }

  /* 소개 문구는 등록된 맛·향·단위로만 만든다. 후기나 효능은 넣지 않는다. */
  function productIntro(product) {
    const { flavor, aroma } = registeredTraits(product);
    const traits = flavor && aroma && !aroma.includes(flavor) && !flavor.includes(aroma)
      ? `${withJosa(flavor, "과", "와")} ${withJosa(aroma, "을", "를")} 담은 `
      : flavor || aroma ? `${withJosa(aroma.includes(flavor) ? aroma : flavor, "을", "를")} 담은 ` : "";
    return `${traits}${product.name}${product.unit ? ` (${product.unit})` : ""}`;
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
    const split = splitFeedback(reviews);
    result.feedback = {
      positiveCount: split.positive.length,
      concernCount: split.concerns.length,
      positiveKeywords: findKeywords(split.positive, "positive", 5),
      concernKeywords: findKeywords(split.concerns, "concerns", 5),
      positiveExamples: split.positive.slice(0, 2),
      concernExamples: split.concerns.slice(0, 2),
      /* 긍정 의견이 무엇에 대한 이야기인지 센다. 소개 문구에서 확인된 장점을 고를 때 쓴다. */
      positiveAspects: ["맛", "향"].map((aspect) => ({ aspect, count: split.positive.filter((text) => findAspect(text) === aspect).length })).filter((item) => item.count > 0).sort((a, b) => b.count - a.count),
    };
    return result;
  }

  function createRequest({ target, herb, product, reviews, reactions = [], sources }) {
    const metrics = summarizeReviews(reviews);
    const preferenceResponses = {
      count: reactions.length,
      likeCount: reactions.filter((reaction) => reaction.reaction === "like").length,
      dislikeCount: reactions.filter((reaction) => reaction.reaction === "dislike").length,
    };
    const sourceCounts = reviews.reduce(
      (counts, review) => {
        const source = ["organizer", "presentation"].includes(review.source) ? review.source : "serviceDemo";
        counts[source] += 1;
        return counts;
      },
      { organizer: 0, serviceDemo: 0, presentation: 0 }
    );

    return {
      schemaVersion: "herb-planning-request.v1",
      mode: "rule-based",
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
              flavor: product.flavor || null,
              aroma: product.aroma || null,
              unit: product.unit || null,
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
        preferenceResponses,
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
    const feedback = evidence.feedback || { positiveCount: 0, concernCount: 0, positiveKeywords: [], concernKeywords: [], positiveExamples: [], concernExamples: [] };
    const preferenceResponses = evidence.preferenceResponses || { count: 0, likeCount: 0, dislikeCount: 0 };
    const priceResponse = evidence.priceResponse || { count: 0, median: null, distribution: [] };
    const sourceText = [`서비스 시연 ${evidence.sourceCounts.serviceDemo}건`, `주최 측 가상 후기 ${evidence.sourceCounts.organizer}건`, evidence.sourceCounts.presentation ? `발표용 예시 ${evidence.sourceCounts.presentation}건` : ""].filter(Boolean).join(" · ");
    const evidenceText = evidence.sampleCount
      ? `상세 평가 ${evidence.sampleCount}건(${sourceText})과 빠른 선호도 응답 ${preferenceResponses.count}건을 확인했습니다. 긍정 의견 ${feedback.positiveCount}건, 개선 의견 ${feedback.concernCount}건입니다. 표본이 적을 수 있어 방향 탐색용으로만 해석합니다.`
      : preferenceResponses.count
        ? `상세 평가 없이 따봉 ${preferenceResponses.likeCount}건, 비추 ${preferenceResponses.dislikeCount}건의 빠른 선호도만 확인했습니다. 구체적인 이유를 알 수 없어 다음 평가 질문을 제안합니다.`
        : "연결된 소비자 평가가 없어 데이터 기반 인사이트는 아직 없습니다. 아래 제안은 상품 기본 정보로 만든 기획 가설입니다.";

    let insight = "소비자 평가 자료가 아직 없습니다. 상품의 원료·형태 정보만 확인할 수 있습니다.";
    let improvement = "실제 생산·원료 정보와 시식 반응을 확인한 뒤 상품 설명과 구성을 검토하세요.";
    if (usable.length) {
      const highest = Math.max(...usable.map(([, value]) => value));
      const lowest = Math.min(...usable.map(([, value]) => value));
      const strongest = usable.filter(([, value]) => Math.abs(value - highest) < 0.0001);
      const weakest = usable.filter(([, value]) => Math.abs(value - lowest) < 0.0001);
      if (Math.abs(highest - lowest) < 0.0001) {
        insight = `현재 ${evidence.sampleCount}건의 상세 평가에서 비교 항목 평균이 모두 ${highest.toFixed(1)}/5로 같아 특정 강점이나 약점을 구분하기 어렵습니다.`;
        improvement = "평가 간 차이가 확인되지 않았습니다. 다음 시식에서 맛·향 중 어떤 요소가 기억에 남았는지 질문해 보세요.";
      } else {
        insight = `현재 ${evidence.sampleCount}건의 상세 평가에서 ${strongest.map(([label]) => label).join("·")} 평균이 ${highest.toFixed(1)}/5로 가장 높고, ${weakest.map(([label]) => label).join("·")} 평균은 ${lowest.toFixed(1)}/5로 가장 낮습니다. 소수 평가에서 관찰된 값입니다.`;
        improvement = `${weakest.map(([label]) => label).join("·")} 평가가 상대적으로 낮게 나타났습니다. 원인을 단정하지 말고 추가 시식으로 확인한 뒤 개선 여부를 검토하세요.`;
      }
    } else if (preferenceResponses.count) {
      insight = `상품에 따봉 ${preferenceResponses.likeCount}건, 비추 ${preferenceResponses.dislikeCount}건이 접수됐습니다. 빠른 선호도만으로는 어떤 점이 좋거나 아쉬웠는지 알 수 없습니다.`;
      improvement = "다음 평가에서 맛·향 중 선호 또는 비선호 이유를 한 가지씩 물어보세요.";
    }
    if (feedback.concernExamples?.length) {
      improvement = `실제 개선 의견 ${feedback.concernCount}건 중 “${feedback.concernExamples[0]}”라는 의견이 있었습니다. ${improveDirection(feedback.concernExamples[0])}`;
    }
    const feedbackInsight = feedback.positiveCount || feedback.concernCount
      ? `좋았던 점 ${feedback.positiveCount}건, 개선 의견 ${feedback.concernCount}건이 접수됐습니다.${feedback.positiveKeywords.length ? ` 선호 키워드: ${feedback.positiveKeywords.map((item) => item.word).join("·")}.` : ""}${feedback.concernKeywords.length ? ` 개선 키워드: ${feedback.concernKeywords.map((item) => item.word).join("·")}.` : ""}${feedback.positiveExamples?.length ? ` 긍정 의견 예: “${feedback.positiveExamples[0]}”.` : ""}${feedback.concernExamples?.length ? ` 개선 의견 예: “${feedback.concernExamples[0]}”.` : ""}`
      : "서술형 의견이 없어 맛·향·패키지의 이유는 아직 파악할 수 없습니다.";

    /* 평가 기반 기획 초안: 개선 방향 1문장, 소개 문구 1문장, 분석 근거. 근거가 없으면 방향 대신 다음 평가 질문을 준다. */
    const concern = feedback.concernExamples?.[0] || null;
    const concernAspect = concern ? findAspect(concern) : null;
    let draftImprovement;
    if (concern && improveAction(concern)) {
      draftImprovement = { kind: "direction", text: `“${concern}”라는 의견을 바탕으로 ${withJosa(improveAction(concern), "을", "를")} 검토해 보세요.`, note: feedback.concernCount === 1 ? "소비자 한 명이 남긴 의견이에요. 전체 소비자의 공통 반응은 아니에요." : `개선 의견 ${feedback.concernCount}건 중 하나예요.`, used: `${concernAspect || "상품"}에 대한 개선 의견` };
    } else if (concern) {
      draftImprovement = { kind: "question", text: nextQuestion(concernAspect), note: `개선 의견 “${concern}”만으로는 무엇을 바꿀지 정할 수 없어 질문을 제안해요.`, used: `${concernAspect || "상품"}에 대한 개선 의견` };
    } else if (usable.length > 1) {
      const lowest = Math.min(...usable.map(([, value]) => value));
      const weakest = usable.filter(([, value]) => Math.abs(value - lowest) < 0.0001);
      const tied = Math.abs(Math.max(...usable.map(([, value]) => value)) - lowest) < 0.0001 || weakest.length > 1;
      const label = !tied && ["맛", "향", "패키지"].includes(weakest[0][0]) ? weakest[0][0] : null;
      draftImprovement = { kind: "question", text: nextQuestion(label), note: tied ? "별점 차이가 없어 특정 항목을 개선 대상으로 고르지 않았어요." : `${weakest[0][0]} 평균 ${lowest.toFixed(1)}/5가 가장 낮지만(상세 평가 ${evidence.sampleCount}건${evidence.sampleCount === 1 ? " · 소비자 한 명의 평가" : ""}) 이유를 적은 의견이 없어 질문을 제안해요.`, used: tied ? "상세 평가 별점" : `${weakest[0][0]} 별점` };
    } else {
      draftImprovement = { kind: "question", text: nextQuestion(null), note: preferenceResponses.count ? "따봉·비추만으로는 좋거나 아쉬운 이유를 알 수 없어 질문을 제안해요." : evidence.sampleCount ? "비교할 수 있는 별점이나 의견이 부족해 질문을 제안해요." : "연결된 평가가 없어 개선 방향을 만들지 않았어요.", used: null };
    }

    let draftCopy;
    if (facts.product) {
      const traits = registeredTraits(facts.product);
      const unit = facts.product.unit ? ` (${facts.product.unit})` : "";
      const liked = (feedback.positiveAspects || []).find((item) => (item.aspect === "맛" && traits.flavor) || (item.aspect === "향" && traits.aroma));
      if (liked) {
        const phrase = liked.aspect === "맛" ? traits.flavor : traits.aroma;
        draftCopy = { text: `${withJosa(phrase, "이", "가")} 돋보이는 ${productName}${unit}.`, basis: `등록된 ${liked.aspect} 정보와 ${liked.aspect}에 대한 긍정 의견 ${liked.count}건을 함께 사용했어요.`, used: `${liked.aspect}에 대한 긍정 의견` };
      } else {
        draftCopy = { text: `${productIntro(facts.product)}.`, basis: feedback.positiveCount ? "긍정 의견이 등록된 맛·향과 이어지지 않아 등록 정보만 사용했어요." : "확인된 장점이 없어 등록된 맛·향·판매 단위만 사용했어요.", used: null };
      }
    } else {
      draftCopy = { text: `${withJosa(herbName, "을", "를")} 활용한 금산 ${format}.`, basis: "약초 전체를 고르면 등록된 약초 정보만 사용해요. 상품을 고르면 맛·향과 긍정 의견을 함께 써요.", used: null };
    }
    const usedEvidence = [draftCopy.used, draftImprovement.used].filter(Boolean);
    const planDraft = {
      improvement: draftImprovement,
      productCopy: draftCopy,
      evidence: {
        counts: `상세 평가 ${evidence.sampleCount}건(${sourceText}) · 따봉 ${preferenceResponses.likeCount}건 · 비추 ${preferenceResponses.dislikeCount}건 · 긍정 의견 ${feedback.positiveCount}건 · 개선 의견 ${feedback.concernCount}건`,
        used: usedEvidence.length ? `사용한 근거: ${usedEvidence.join(", ")}` : "사용한 평가 근거 없음 · 등록된 상품 정보만 사용",
      },
    };

    const nameCandidates = [
      `${herbName} 오늘의 한 잔`,
      `${herbName} 작은 발견`,
      `${herbName} 데일리 셀렉션`,
    ];

    return {
      schemaVersion: "herb-planning-response.v1",
      generatedBy: "rule-based-demo",
      displayLabel: "평가 데이터 기반 자동 초안",
      consumerInsight: insight,
      evidence: {
        summary: evidenceText,
        count: evidence.sampleCount,
        sourceCounts: evidence.sourceCounts,
        averages,
        priceResponse,
        preferenceResponses,
        feedbackSummary: feedbackInsight,
        testCampaignCount: evidence.evaluatedTestCampaigns,
      },
      improvementDirection: improvement,
      planDraft,
      newProductConcept: {
        name: `${herbName} 미니 테이스팅 세트 (기획 가설)`,
        description: `${herbName} 가공품을 소량씩 경험하도록 구성하는 아이디어입니다. 실제 상품 구성과 제조 가능성은 별도로 검토해야 합니다.`,
        format,
        status: "미출시 기획 아이디어",
      },
      targetCustomer: {
        description: "대상 소비자 정보 미수집",
        status: "연령·고객 특성 정보 추가 확인 필요",
      },
      brand: {
        nameCandidates,
        concept: `금산 약초를 일상의 새로운 맛 경험으로 소개하는 ${herbName} 브랜드 방향`,
        story: `${withJosa(productName, "을", "를")} 통해 ${herbName} 가공품을 가볍게 발견하는 경험을 제안합니다. 원산지, 생산자, 재배 과정에 관한 실제 정보가 확인되기 전까지 해당 사실은 이야기 문안에 넣지 않습니다.`,
        productCopy: draftCopy.text,
        copyBasis: draftCopy.basis,
      },
      disclaimer: "이 화면의 평가 데이터만 근거로 자동 작성한 기획 검토용 초안입니다. 제조 가능성·시장성·표시 광고 적합성은 사업주가 확인해 주세요.",
    };
  }

  window.HerbPlanner = {
    createRequest,
    createDemoResponse,
    findKeywords,
    splitFeedback,
    keepDirection,
    improveDirection,
    withJosa,
  };
})();
