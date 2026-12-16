function tokenize(value) {
  return String(value || "").toLowerCase().match(/[a-z0-9+#.]{2,}/g) || [];
}

function calculateAIScore(user, post) {
  const skills = Array.isArray(user?.skills)
    ? user.skills.map((skill) => skill?.name || skill).join(" ")
    : user?.skills;
  const interests = new Set(tokenize([user?.headline, user?.industry, skills].join(" ")));
  const words = tokenize([post?.content, post?.industry, post?.title].join(" "));
  if (!interests.size || !words.length) return 0;

  const matchingWords = words.reduce((count, word) => count + Number(interests.has(word)), 0);
  return (matchingWords / words.length) * 10;
}

module.exports = { calculateAIScore };
