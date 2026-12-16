function tokenize(text) {
  return String(text || "").toLowerCase().split(/\W+/).filter(Boolean);
}

function buildVocabulary(docs) {
  const vocab = new Set();
  docs.forEach((doc) => tokenize(doc).forEach((word) => vocab.add(word)));
  return [...vocab];
}

function tfidfVector(doc, vocab, docs) {
  const words = tokenize(doc);
  return vocab.map((term) => {
    const tf = words.length ? words.filter((word) => word === term).length / words.length : 0;
    const df = docs.filter((item) => tokenize(item).includes(term)).length;
    const idf = Math.log(docs.length / (1 + df));
    return tf * idf;
  });
}

function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length || !vecA.length) return 0;
  const dot = vecA.reduce((sum, value, index) => sum + value * vecB[index], 0);
  const normA = Math.sqrt(vecA.reduce((sum, value) => sum + value * value, 0));
  const normB = Math.sqrt(vecB.reduce((sum, value) => sum + value * value, 0));
  const denominator = normA * normB;
  return denominator ? dot / denominator : 0;
}

module.exports = { tokenize, buildVocabulary, tfidfVector, cosineSimilarity };
