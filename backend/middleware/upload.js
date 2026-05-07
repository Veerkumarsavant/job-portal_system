const multer = require("multer");
const path = require("path");
const fs = require("fs");

const avatarDir = path.join(__dirname, "../uploads/avatars");
const coverDir = path.join(__dirname, "../uploads/covers");
const resumeDir = path.join(__dirname, "../uploads/resumes");
const postDir = path.join(__dirname, "../uploads/posts");
const voiceDir = path.join(__dirname, "../uploads/voices");
const logoDir = path.join(__dirname, "../uploads/logos");

function ensureDir(dir) {

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, {
      recursive: true
    });
  }
}

[
  avatarDir,
  coverDir,
  resumeDir,
  postDir,
  voiceDir,
  logoDir
].forEach(ensureDir);

const generateName = (file) => {

  const ext = path.extname(file.originalname);

  return (
    Date.now() +
    "-" +
    Math.round(Math.random() * 1e9) +
    ext
  );
};

const imageFilter = (req, file, cb) => {

  file.mimetype.startsWith("image/")
    ? cb(null, true)
    : cb(new Error("Only images allowed"));
};

function makeImageUpload(dir, sizeMB = 5) {

  return multer({

    storage: multer.diskStorage({

      destination: (req, file, cb) => {
        cb(null, dir);
      },

      filename: (req, file, cb) => {
        cb(null, generateName(file));
      }
    }),

    fileFilter: imageFilter,

    limits: {
      fileSize: sizeMB * 1024 * 1024
    }
  });
}

const avatarUpload = makeImageUpload(avatarDir);

const coverUpload = makeImageUpload(coverDir);

const logoUpload = makeImageUpload(logoDir,2);

const postUpload = makeImageUpload(postDir);

const resumeUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, resumeDir);
    },

    filename: (req, file, cb) => {
      cb(null, generateName(file));
    }
  }),

  fileFilter: (req, file, cb) => {

    const allowed = [

      "application/pdf",

      "application/msword",

      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ];

    allowed.includes(file.mimetype)

      ? cb(null, true)

      : cb(
          new Error(
            "Only PDF/DOC/DOCX allowed"
          )
        );
  },

  limits: {
    fileSize: 5 * 1024 * 1024
  }
});

const voiceUpload = multer({

  storage: multer.diskStorage({

    destination: (req, file, cb) => {
      cb(null, voiceDir);
    },

    filename: (req, file, cb) => {
      cb(null, generateName(file));
    }
  }),

  fileFilter: (req, file, cb) => {

    file.mimetype.startsWith("audio/")

      ? cb(null, true)

      : cb(new Error("Only audio allowed"));
  },

  limits: {
    fileSize: 10 * 1024 * 1024
  }
});

module.exports = {
  avatarUpload,
  coverUpload,
  logoUpload,
  resumeUpload,
  postUpload,
  voiceUpload
};