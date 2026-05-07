function calculateAIScore(user, post) {
  let score = 0;

  if (!user.skills) return 0;

  const userSkills = user.skills.map(s =>
    (typeof s === "string" ? s : s.name || "")
      .toLowerCase()
  );

  const content = post.content?.toLowerCase() || "";
  const words = content.split(/\W+/);

  userSkills.forEach(skill => {
    if (words.includes(skill)) {
      score += 5;
    }
  });

  if (
    user.industry &&
    post.author?.industry &&
    post.author.industry === user.industry
  ) {
    score += 15;
  }

  return score;
}

module.exports = {
  calculateAIScore
};