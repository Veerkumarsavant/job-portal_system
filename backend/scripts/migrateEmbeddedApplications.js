const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const mongoose = require("mongoose");
const Application = require("../models/Application");
const Job = require("../models/Job");

const validStatuses = new Set([
  "applied",
  "reviewing",
  "shortlisted",
  "accepted",
  "hired",
  "rejected"
]);

async function migrateEmbeddedApplications() {
  const mongoUri = process.env.MONGO_URI?.trim();
  if (!mongoUri) {
    throw new Error("MONGO_URI is required to migrate applications.");
  }

  await mongoose.connect(mongoUri);

  let migratedJobs = 0;
  let migratedApplications = 0;
  const jobs = Job.collection.find(
    { applications: { $exists: true } },
    { projection: { _id: 1, applications: 1, createdAt: 1 } }
  );

  for await (const job of jobs) {
    for (const legacyApplication of job.applications || []) {
      const applicant = legacyApplication.user?._id || legacyApplication.user;

      if (!mongoose.Types.ObjectId.isValid(applicant)) {
        throw new Error(`Job ${job._id} contains an application with an invalid user ID.`);
      }

      const appliedAt = new Date(
        legacyApplication.appliedAt || job.createdAt || Date.now()
      );
      const createdAt = Number.isNaN(appliedAt.getTime())
        ? new Date()
        : appliedAt;

      const result = await Application.collection.updateOne(
        { job: job._id, applicant },
        {
          $setOnInsert: {
            job: job._id,
            applicant,
            status: validStatuses.has(legacyApplication.status)
              ? legacyApplication.status
              : "applied",
            createdAt,
            updatedAt: createdAt
          }
        },
        { upsert: true }
      );

      migratedApplications += result.upsertedCount || 0;
    }

    await Job.collection.updateOne(
      { _id: job._id },
      { $unset: { applications: "" } }
    );
    migratedJobs += 1;
  }

  console.log(
    `Migrated ${migratedApplications} applications from ${migratedJobs} jobs.`
  );
}

async function main() {
  try {
    await migrateEmbeddedApplications();
  } catch (error) {
    console.error("Application migration failed:", error);
    process.exitCode = 1;
  } finally {
    try {
      await mongoose.disconnect();
    } catch (error) {
      console.error("Failed to disconnect from MongoDB:", error);
      process.exitCode = 1;
    }
  }
}

main();
