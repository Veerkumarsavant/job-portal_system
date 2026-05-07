const User = require("../models/User");
const Notification = require("../models/Notification");

const trackProfileView = async (req, res) => {
  try {
    const profileId = req.params.id;
    const viewerId = req.user.id;

    if (profileId === viewerId) {
      return res.json({ message: "Self view ignored" });
    }

    const now = new Date();

    const result = await User.updateOne(
      { _id: profileId },
      [
        {
          $set: {
            visitors: {
              $let: {
                vars: {
                  exists: {
                    $in: [viewerId, "$visitors.user"]
                  }
                },
                in: {
                  $cond: [
                    "$$exists",
                    {
                      $map: {
                        input: "$visitors",
                        as: "v",
                        in: {
                          $cond: [
                            { $eq: ["$$v.user", viewerId] },
                            { user: viewerId, date: now },
                            "$$v"
                          ]
                        }
                      }
                    },
                    {
                      $slice: [
                        {
                          $concatArrays: [
                            [{ user: viewerId, date: now }],
                            "$visitors"
                          ]
                        },
                        100
                      ]
                    }
                  ]
                }
              }
            }
          }
        }
      ]
    );

    // detect new visitor
    const isNewVisitor = result.modifiedCount > 0;

    let viewer = null;
    if (isNewVisitor) {
      viewer = await User.findById(viewerId)
        .select("name headline")
        .lean();
    }

    const io = req.app.get("io");

    if (isNewVisitor && io && viewer) {
      io.to(`profile_${profileId}`).emit("newVisitor", {
        name: viewer.name,
        headline: viewer.headline
      });
    }

    res.json({ message: "Profile view recorded" });

  } catch (err) {
    console.error("Track profile error:", err);
    res.status(500).json({ message: err.message });
  }
};

const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select("name email headline avatar connections visitors")
      .lean();

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.connectionsCount = user.connections?.length || 0;
    user.visitorsCount = user.visitors?.length || 0;

    res.json(user);

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateProfile = async (req,res)=>{
 try{

  const user = await User.findById(req.user.id);
  if(!user) return res.status(404).json({message:"User not found"});

  user.name = req.body.name ?? user.name;
  user.headline = req.body.headline ?? user.headline;
  user.location = req.body.location ?? user.location;
  user.about = req.body.about ?? user.about;
  user.email = req.body.email ?? user.email;
  user.phone = req.body.phone ?? user.phone;
  user.address = req.body.address ?? user.address;

  await user.save();

  res.json(user);

 }catch(err){
  res.status(500).json({message:err.message});
 }
};

const uploadCover = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.cover = `covers/${req.file.filename}`;
    await user.save();

    res.json({ cover: user.cover });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select(`name headline location about avatar cover resume followers connections visitors education projects certificates skills`)
      .lean();

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.followersCount = user.followers?.length || 0;
    user.connectionsCount = user.connections?.length || 0;

    res.json(user);

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const followUser = async (req, res) => {
  try {
    const targetId = req.params.id;
    const userId = req.user.id;

    if (targetId === userId) {
      return res.status(400).json({ message: "Cannot follow yourself" });
    }

    const result = await User.updateOne(
      { _id: targetId, followers: { $ne: userId } },
      { $addToSet: { followers: userId } }
    );

    const isNewFollow = result.modifiedCount > 0;

    if (isNewFollow) {
      await User.updateOne(
        { _id: userId },
        { $addToSet: { following: targetId } }
      );
      await Notification.updateOne(
        {
          recipient: targetId,
          sender: userId,
          type: "connection"
        },
        {
          $setOnInsert: {
            recipient: targetId,
            sender: userId,
            type: "connection",
            message: "started following you"
          }
        },
        { upsert: true }
      );



      
      const io = req.app.get("io");
      const onlineUsers = req.app.get("onlineUsers");
      const socketId = onlineUsers?.get(targetId);

      if (socketId && io) {
        const viewer = await User.findById(userId)
          .select("name")
          .lean();

        io.to(socketId).emit("notification", {
          message: `${viewer?.name || "Someone"} started following you`
        });
      }
    }

    res.json({
      message: isNewFollow ? "Followed successfully" : "Already following"
    });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const connectUser = async (req, res) => {
  try {
    const targetId = req.params.id;
    const userId = req.user.id;

    if (targetId === userId) {
      return res.status(400).json({ message: "Cannot connect to yourself" });
    }

    const result = await User.updateOne(
      { _id: targetId },
      { $addToSet: { connections: userId } }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    const isNewConnection = result.modifiedCount > 0;

    if (isNewConnection) {
      await Notification.updateOne(
        {
          recipient: targetId,
          sender: userId,
          type: "connection"
        },
        {
          $setOnInsert: {
            recipient: targetId,
            sender: userId,
            type: "connection",
            message: "sent you a connection request"
          }
        },
        { upsert: true }
      );

      const io = req.app.get("io");
      const onlineUsers = req.app.get("onlineUsers");
      const socketId = onlineUsers?.get(targetId);

      if (socketId && io) {
        io.to(socketId).emit("notification", {
          message: "sent you a connection request"
        });
      }
    }

    res.json({
      message: isNewConnection
        ? "Connection request sent"
        : "Already connected"
    });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getSuggestions = async (req,res)=>{
 try{

  const user = await User.findById(req.user.id);

  const suggested = await User.find({
   _id:{ $nin:[...(user.following || []), user._id] }
  })
  .limit(5)
  .select("name headline avatar");

  res.json(suggested);

 }catch(err){
  res.status(500).json({message:err.message});
 }
};

const getProfileVisitors = async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select("visitors")
      .populate("visitors.user", "name headline avatar")
      .lean();

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const visitors = (user.visitors || [])
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 20);

    res.json(visitors);

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getUserStats = async (req,res)=>{
 try{

  const user = await User.findById(req.user.id);

  res.json({
   followers:user.followers?.length || 0,
   connections:user.connections?.length || 0,
   visitors:user.visitors?.length || 0
  });

 }catch(err){
  res.status(500).json({message:err.message});
 }
};

const addEducation = async (req,res)=>{
 const user = await User.findById(req.user.id);
 if(!user) return res.status(404).json({message:"User not found"});

 user.education.push(req.body);
 await user.save();

 res.json(user.education);
};

const addProject = async (req,res)=>{
 const user = await User.findById(req.user.id);
 if(!user) return res.status(404).json({message:"User not found"});

 user.projects.push(req.body);
 await user.save();

 res.json(user.projects);
};


const addCertificate = async (req, res) => {
  try {
    const { name, organization } = req.body;

    if (!name || !organization) {
      return res.status(400).json({
        message: "All fields required"
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.certificates.push({
      name,
      organization 
    });

    await user.save();

    res.json(user.certificates);

  } catch (err) {
    console.error("Add certificate error:", err);
    res.status(500).json({ message: "Failed to add certificate" });
  }
};

const addSkill = async (req, res) => {
  try {
    const { skill } = req.body;
    if (!skill || typeof skill !== "string") {
      return res.status(400).json({ message: "Invalid skill" });
    }

    const user = await User.findById(req.user.id);
    const exists = user.skills.find(
      s => s.name.toLowerCase() === skill.toLowerCase()
    );

    if (!exists) {
      user.skills.push({ name: skill.trim() });
      await user.save();
    }

    res.json(user.skills);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const uploadResume = async (req,res)=>{
 const user = await User.findById(req.user.id);
 if(!user) return res.status(404).json({message:"User not found"});

 user.resume = `resumes/${req.file.filename}`;
 await user.save();

 res.json({
  resume: user.resume
});
};


const getAllUsers = async (req, res) => {
  try {
    const users = await User.find({
  _id: { $ne: req.user.id }
})
.select("name avatar headline");

    res.json(users);

  } catch (err) {
    res.status(500).json({
      message: "Failed to fetch users"
    });
  }
};


module.exports = {
 trackProfileView,
 getMe,
 updateProfile,
 getUser,
 followUser,
 connectUser,
 getSuggestions,
 getProfileVisitors,
 getUserStats,
 addEducation,
 addProject,
 addCertificate,
 addSkill,
 uploadResume,
 getAllUsers,
 uploadCover
};