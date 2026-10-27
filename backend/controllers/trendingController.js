const Post = require("../models/Post");
const redisClient = require("../config/redis");
<<<<<<< HEAD
const getTrending = async (req, res) => {
  try {
    const ids = await redisClient.zRevRange("trending:global",0,9);
=======

const getTrending = async (req, res) => {

  try {
    const ids = await redisClient.zRevRange("trending:global",0,9);

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
    if (!ids.length) {
      return res.json([]);
    }
    const posts = await Post.find({
      _id: { $in: ids }
    })
    .populate("author", "name avatar")
    .lean();

    const orderedPosts = ids.map(id =>
      posts.find(p => p._id.toString() === id)
    ).filter(Boolean);
<<<<<<< HEAD
    res.json(orderedPosts);
  } catch (err) {
    console.error("Trending error:", err);
    res.status(500).json({
      message: "Trending error"
    });
  }
};
module.exports = {getTrending};
=======

    res.json(orderedPosts);

  } catch (err) {

    console.error("Trending error:", err);

    res.status(500).json({
      message: "Trending error"
    });

  }

};

module.exports = {
  getTrending
};
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
