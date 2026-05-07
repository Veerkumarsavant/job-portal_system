const Post = require("../models/Post");
const redisClient = require("../config/redis");
const notify = require("../utils/notify");
const fs = require("fs");
const path = require("path");

function extractHashtags(text) {
  return text?.match(/#\w+/g)?.map(tag => tag.toLowerCase()) || [];
}
const createPost = async (req, res) => {
  try {

    const content = req.body.content || "";
    const image = req.file ? `/uploads/posts/${req.file.filename}` : "";

    if (!content && !image) {
      return res.status(400).json({
        message: "Post must contain text or image"
      });
    }

    const hashtags = extractHashtags(content);

    const post = await Post.create({
      author: req.user.id,
      content,
      image,
      hashtags
    });

    // example (advanced feature)
/*followers.forEach(followerId => {
  notify(req, {
    recipient: followerId,
    sender: req.user.id,
    type: "post",
    message: "posted something new",
    link: `/posts/${post._id}`
  });
});*/

    const populatedPost = await Post.findById(post._id)
      .populate("author", "name avatar headline")
      .populate("comments.user", "name avatar");


    if (redisClient) {
      try {
        await redisClient.zAdd("feed:global", [
          { score: Date.now(), value: post._id.toString() }
        ]);

        await redisClient.set(
          `post:${post._id}`,
          JSON.stringify(populatedPost)
        );
      } catch {
        console.log("Redis skipped");
      }
    }

    const io = req.app.get("io");
    if (io) io.emit("newPost", populatedPost);

    res.status(201).json(populatedPost);

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Post creation failed" });
  }
};


const getFeed = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 10;
    const skip = (page - 1) * limit;

    let posts = await Post.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("author", "name avatar headline")
      .populate("comments.user", "name avatar");

    posts = posts.map(post => {
      if (post.image) {
        if (post.image.startsWith("/uploads/") && !post.image.includes("/posts/")) {
          post.image = post.image.replace("/uploads/", "/uploads/posts/");
        }
      }
      return post;
    });

    res.json(posts);

  } catch (err) {
    res.status(500).json({ message: "Failed to load feed" });
  }
};


const likePost = async (req, res) => {
  try {

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    const userId = req.user.id;

    let isLiked = false;

    if (post.likes.includes(userId)) {
      post.likes.pull(userId);
    } else {
      post.likes.push(userId);
      isLiked = true;
    }

    await post.save();

    if (isLiked && post.author.toString() !== userId) {
      await notify(req, {
        recipient: post.author,
        sender: userId,
        type: "post_like",
        message: "liked your post",
        link: `/posts/${post._id}`
      });
    }

    const updatedPost = await Post.findById(post._id)
      .populate("author", "name avatar headline")
      .populate("comments.user", "name avatar");


    const io = req.app.get("io");
    if (io) io.emit("postReactionUpdate", updatedPost);

    res.json(updatedPost);

  } catch (err) {
    res.status(500).json({ message: "Like failed" });
  }
};


const addComment = async (req, res) => {
  try {

    const { text } = req.body;

    if (!text) {
      return res.status(400).json({ message: "Comment cannot be empty" });
    }

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    post.comments.push({
      user: req.user.id,
      text
    });

    await post.save();

    if (post.author.toString() !== req.user.id) {
      await notify(req, {
        recipient: post.author,
        sender: req.user.id,
        type: "post_comment",
        message: "commented on your post",
        link: `/posts/${post._id}`
      });
    }

    const updatedPost = await Post.findById(post._id)
      .populate("author", "name avatar headline")
      .populate("comments.user", "name avatar");


    const io = req.app.get("io");
    if (io) io.emit("newComment", updatedPost);

    res.json(updatedPost);

  } catch (err) {
    res.status(500).json({ message: "Comment failed" });
  }
};



const deletePost = async (req, res) => {
  try {

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    if (post.author.toString() !== req.user.id) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    await post.deleteOne();

    res.json({ message: "Post deleted" });

  } catch (err) {
    res.status(500).json({ message: "Delete failed" });
  }
};


const getUserPosts = async (req, res) => {
  try {

    const posts = await Post.find({ author: req.params.id })
      .sort({ createdAt: -1 })
      .populate("author", "name avatar headline");

    res.json(posts);

  } catch (err) {
    res.status(500).json({ message: "Failed to load user posts" });
  }
};

const getMyPosts = async (req, res) => {
  try {

    const posts = await Post.find({ author: req.user.id })
      .sort({ createdAt: -1 })
      .populate("author", "name avatar headline");

    res.json(posts);

  } catch (err) {
    res.status(500).json({ message: "Failed to load posts" });
  }
};


const updatePost = async (req, res) => {
  try {

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    if (post.author.toString() !== req.user.id) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    post.content = req.body.content || post.content;

    await post.save();

    res.json(post);

  } catch (err) {
    res.status(500).json({ message: "Update failed" });
  }
};


const getTrendingPosts = async (req, res) => {
  try {

    const posts = await Post.aggregate([
      {
        $addFields: {
          likeCount: { $size: "$likes" }
        }
      },
      { $sort: { likeCount: -1 } },
      { $limit: 10 }
    ]);

    res.json(posts);

  } catch (err) {
    res.status(500).json({ message: "Trending failed" });
  }
};


const getPersonalizedFeed = async (req, res) => {
  try {

    const posts = await Post.find()
      .sort({ createdAt: -1 });

    res.json(posts);

  } catch (err) {
    res.status(500).json({ message: "Feed failed" });
  }
};


module.exports = {
  createPost,
  getFeed,
  likePost,
  addComment,
  deletePost,
  getUserPosts,
  getMyPosts,
  updatePost,
  getTrendingPosts,
  getPersonalizedFeed
};