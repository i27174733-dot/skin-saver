// 온톨로지(지식 그래프) + RAG 비교 API: POST /api/compare
import ONT from "./ontology.json";

const MODEL = "gemini-3.5-flash-lite";

const CLASSES = ONT.classes; // 개념(클래스)별 개별 항목
const T = ONT.triples; // (주어, 관계, 대상) 목록
const ALIAS = { AHA: "글리콜산", BHA: "살리실산", 센텔라: "병풀추출물", 병풀: "병풀추출물", 비타민A: "레티놀" };
const ENT = Object.values(CLASSES).flat();

// RAG 문서 (직접 정리한 일반 설명, 샘플 제품은 가상)
const DOCS = [
  { id: "D1", title: "레티놀", text: "레티놀은 비타민A 계열(레티노이드) 성분으로 주름 개선에 쓰입니다. 사용 초기에 건조함과 자극이 생길 수 있어 저녁에 소량부터 쓰고, 임신 중이라면 사용 전 전문가와 상담하는 것이 좋습니다." },
  { id: "D2", title: "AHA(글리콜산)", text: "글리콜산은 수용성 각질제거 성분(AHA)입니다. 표면 각질을 정리해 주지만 민감한 피부에는 자극이 될 수 있고, 사용 후 자외선 차단이 필요합니다." },
  { id: "D3", title: "BHA(살리실산)", text: "살리실산은 지용성 각질제거 성분(BHA)으로 모공 속 피지 관리에 쓰여 여드름 피부에 자주 사용됩니다. 레티놀 등 다른 활성 성분과 한꺼번에 쓰면 자극이 커질 수 있습니다." },
  { id: "D4", title: "비타민C", text: "비타민C는 항산화 성분으로 톤과 잡티, 주름 케어에 쓰입니다. 불안정한 편이라 어두운 용기에 보관하며, 레티놀 같은 강한 성분과는 아침·저녁으로 나누어 쓰는 경우가 많습니다. 비타민E와 함께 쓰면 좋다고 알려져 있습니다." },
  { id: "D5", title: "나이아신아마이드", text: "나이아신아마이드는 비타민B3 계열로 피지와 모공, 피부 장벽 관리에 쓰입니다. 비교적 순한 편이며 히알루론산과 함께 쓰기 좋습니다." },
  { id: "D6", title: "히알루론산", text: "히알루론산은 수분을 끌어당겨 유지하는 보습 성분으로 건조한 피부에 도움이 됩니다." },
  { id: "D7", title: "세라마이드와 판테놀", text: "세라마이드는 피부 장벽을 이루는 지질 성분이고 판테놀은 보습과 진정에 쓰입니다. 둘 다 건조하고 예민한 피부의 장벽 관리에 도움이 되며 함께 쓰기 좋습니다." },
  { id: "D8", title: "병풀추출물(센텔라)", text: "병풀추출물은 진정 성분으로 붉어지거나 예민해진 피부, 홍조 케어에 쓰입니다." },
  { id: "D9", title: "알코올(에탄올)", text: "에탄올은 산뜻한 사용감과 침투를 위해 쓰입니다. 건성이나 민감성 피부에서는 건조함과 자극을 느낄 수 있어 주의가 필요합니다." },
  { id: "D10", title: "향료", text: "향료는 향을 내기 위한 성분으로, 민감성 피부에서는 자극이나 알레르기 반응이 생길 수 있어 무향 제품을 선호하기도 합니다." },
  { id: "D11", title: "코코넛오일 등 오일", text: "코코넛오일 같은 일부 오일은 여드름 피부에서 모공을 막을 수 있다고 알려져 있어 주의합니다. 반응에는 개인차가 있습니다." },
  { id: "D12", title: "활성 성분 병용 원칙", text: "레티놀, AHA, BHA 같은 활성 성분은 한꺼번에 쓰지 말고 아침·저녁이나 격일로 나누어 쓰며, 처음에는 횟수를 적게 시작하는 것이 일반적인 원칙입니다." },
  { id: "D13", title: "샘플 제품 설명(가상)", text: "서비스 시연용 가상 제품입니다. 레티놀 세럼은 밤에 쓰는 주름 케어 세럼, 비타민C 세럼은 아침용 톤 케어 세럼, 살리실산 토너는 모공·피지 관리용 토너(알코올 포함), 세라마이드 크림은 건조 피부용 보습 크림입니다." },
];

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const cos = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / Math.sqrt(x * y); };
const bi = (s) => { const t = s.replace(/\s/g, ""), r = new Set(); for (let i = 0; i < t.length - 1; i++) r.add(t.slice(i, i + 2)); return r; };

let DOC_VEC;
async function retrieve(q, env) {
  let sc, mode = "임베딩";
  try {
    if (!DOC_VEC) DOC_VEC = (await env.AI.run("@cf/baai/bge-m3", { text: DOCS.map((d) => d.title + " " + d.text) })).data;
    const qv = (await env.AI.run("@cf/baai/bge-m3", { text: [q] })).data[0];
    sc = DOC_VEC.map((v) => cos(qv, v));
  } catch {
    mode = "키워드";
    const Q = bi(q);
    sc = DOCS.map((d) => { const D = bi(d.title + d.text); let n = 0; for (const g of Q) if (D.has(g)) n++; return n / (Q.size || 1); });
  }
  return { mode, docs: DOCS.map((d, i) => ({ ...d, score: sc[i] })).sort((a, b) => b.score - a.score).slice(0, 3) };
}

function kg(q) {
  const n = q.replace(/\s/g, "").toUpperCase();
  const seed = new Set(ENT.filter((e) => n.includes(e.replace(/\s/g, "").toUpperCase())));
  for (const [a, e] of Object.entries(ALIAS)) if (n.includes(a.toUpperCase())) seed.add(e);
  const facts = [], seen = new Set(); let front = seed;
  for (let hop = 0; hop < 2; hop++) {
    const next = new Set();
    for (const t of T) if ((front.has(t[0]) || front.has(t[2])) && !seen.has(t.join())) { seen.add(t.join()); facts.push(t); next.add(t[0]); next.add(t[2]); }
    front = next;
  }
  return { entities: [...seed], facts: facts.slice(0, 40) };
}

async function llm(env, prompt) {
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: "너는 화장품 성분 안내 도우미야. 주어진 근거(문서, 지식 그래프 사실)만 사용해 한국어로 5문장 이내로 답해. 근거에 없으면 '근거 부족'이라고 말하고, 의학적 진단은 하지 마." }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { maxOutputTokens: 1024 },
  });
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY }, body });
    if (r.status === 503 || r.status === 429) { await new Promise((x) => setTimeout(x, 1500 * (i + 1))); continue; }
    if (!r.ok) throw new Error("AI 호출 실패 (" + r.status + ")");
    const d = await r.json();
    return (d.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
  }
  throw new Error("AI가 혼잡해요. 잠시 후 다시 시도해주세요.");
}

export async function compare(request, env) {
  try {
    const { question } = await request.json();
    if (!question || question.length > 300) return json({ error: "질문을 300자 이내로 입력해주세요." }, 400);
    if (!env.GEMINI_API_KEY) return json({ error: "서버에 API 키가 설정되지 않았어요." }, 500);
    const { mode, docs } = await retrieve(question, env);
    const g = kg(question);
    const ctx = docs.map((d) => `[${d.id} ${d.title}] ${d.text}`).join("\n");
    const base = `질문: ${question}\n\n[검색된 문서]\n${ctx}\n`;
    const factText = g.facts.map((f) => `(${f.join(", ")})`).join("\n");
    const [a, b] = await Promise.all([
      llm(env, base),
      llm(env, base + `\n[지식 그래프 사실 (주어, 관계, 대상)]\n${factText || "(관련 사실 없음)"}\n관계를 2단계 이상 따라가며 추론해서 답해. 질문이 제품을 묻는다면 (제품, 포함한다, 성분) 관계를 따라가 해당하는 제품 이름을 먼저 답하고, 어떤 성분 때문인지 관계 사실로 설명해.`),
    ]);
    const src = docs.map((d) => ({ id: d.id, title: d.title, score: Number(d.score.toFixed(3)) }));
    return json({ mode, rag: { answer: a, sources: src }, kg: { answer: b, sources: src, entities: g.entities, facts: g.facts.map((f) => f.join(" · ")) } });
  } catch (e) {
    return json({ error: String(e.message || e) }, 502);
  }
}
