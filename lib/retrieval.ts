import type { DocumentPayload, Passage } from "@/lib/types";

const STOP_WORDS = new Set(
  "a an the and or but if then to of in on at by for from with about into over under is are was were be been being do does did can could should would may might will what which who when where why how i we you they it this that these those my your our their as than so not no yes please tell me find show list explain summarize compare give based according document documents file files".split(
    " ",
  ),
);

export function searchDocuments(question: string, documents: DocumentPayload[], limit = 6): Passage[] {
  const passages = documents.flatMap((document) =>
    document.passages.map((passage) => ({ ...passage, documentId: document.id, documentName: document.name })),
  );
  if (!passages.length) return [];

  const queryTokens = tokenize(question).filter((token) => !STOP_WORDS.has(token));
  const tokens = queryTokens.length ? queryTokens : tokenize(question);
  const querySet = new Set(tokens);
  if (!querySet.size) return [];

  const tokenized = passages.map((passage) => tokenize(passage.text));
  const documentFrequency = new Map<string, number>();
  tokenized.forEach((terms) => {
    for (const term of new Set(terms)) documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
  });
  const averageLength = Math.max(1, tokenized.reduce((sum, terms) => sum + terms.length, 0) / tokenized.length);
  const scored = passages.map((passage, index) => {
    const terms = tokenized[index];
    const frequencies = new Map<string, number>();
    terms.forEach((term) => frequencies.set(term, (frequencies.get(term) ?? 0) + 1));
    let score = 0;
    for (const term of querySet) {
      const frequency = frequencies.get(term) ?? 0;
      if (!frequency) continue;
      const df = documentFrequency.get(term) ?? 0;
      const idf = Math.log(1 + (passages.length - df + 0.5) / (df + 0.5));
      const lengthFactor = frequency * 2.2 / (frequency + 1.2 * (0.25 + 0.75 * terms.length / averageLength));
      score += idf * lengthFactor;
    }
    if (passage.documentName.toLowerCase().includes(question.toLowerCase())) score += 1;
    return { ...passage, score };
  });

  return scored
    .filter((passage) => passage.score > 0)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, limit);
}

export function makeLocalAnswer(question: string, passages: Passage[]): string {
  if (!passages.length) return "I couldn’t find a relevant passage in your documents. Try another wording or add a document that covers this topic.";

  const query = new Set(tokenize(question).filter((token) => !STOP_WORDS.has(token)));
  const sentences = passages.flatMap((passage) =>
    passage.text
      .split(/(?<=[.!?])\s+|\n+/)
      .map((sentence) => ({
        sentence: sentence.trim(),
        passage,
        score: tokenize(sentence).reduce((sum, token) => sum + (query.has(token) ? 1 : 0), 0),
      }))
      .filter((item) => item.sentence.length > 25),
  );

  const selected = sentences.sort((a, b) => b.score - a.score).slice(0, 3);
  const relevant = selected.filter((item) => item.score > 0);
  if (!relevant.length) {
    const first = passages[0];
    return `I found a nearby passage, but it doesn’t clearly answer the question. Here’s the source text: “${first.text.slice(0, 420).trim()}${first.text.length > 420 ? "…" : ""}”`;
  }
  return `Here’s what the retrieved passages say:\n\n${relevant.map((item) => `• ${item.sentence}`).join("\n\n")}\n\nThis is an extractive answer. Check the cited source before relying on it.`;
}

function tokenize(value: string): string[] {
  return value
    .toLocaleLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/[\p{L}\p{N}]{2,}/gu) ?? [];
}
