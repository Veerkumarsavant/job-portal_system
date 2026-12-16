function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length || !vecA.length) return 0;
  const dot = vecA.reduce((sum, value, index) => sum + value * vecB[index], 0);
  const normA = Math.sqrt(vecA.reduce((sum, value) => sum + value * value, 0));
  const normB = Math.sqrt(vecB.reduce((sum, value) => sum + value * value, 0));
  const denominator = normA * normB;
  return denominator ? dot / denominator : 0;
}

module.exports = { cosineSimilarity };
