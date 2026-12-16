const { buildVocabulary, tfidfVector, cosineSimilarity } = require("./textVectorizer");

function rankCandidates(jobDescription, resumes) {
  const docs = [jobDescription, ...resumes.map((resume) => resume.summary || "")];
  const vocabulary = buildVocabulary(docs);
  const jobVector = tfidfVector(jobDescription, vocabulary, docs);

  return resumes.map((resume) => {
    const resumeVector = tfidfVector(resume.summary || "", vocabulary, docs);
    const score = cosineSimilarity(jobVector, resumeVector);
    return { ...resume._doc, aiScore: Number.isFinite(score) ? score : 0 };
  }).sort((a, b) => b.aiScore - a.aiScore);
}

module.exports = { rankCandidates };
