import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import dns from "node:dns/promises";

// Gives seeded accounts a real bcrypt password so they can log in.
// Only accounts whose passwordHash is still a placeholder (not a bcrypt hash)
// are touched; passwords that users already set or reset are left alone.

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const uri = process.env.MONGODB_URI;
const password = process.env.AUTH_SEED_PASSWORD;
if (!uri) throw new Error("MONGODB_URI is required");
if (process.env.AUTH_SEED_CONFIRM !== "auth") {
  throw new Error("Set AUTH_SEED_CONFIRM=auth to run the login seed");
}
if (!password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
  throw new Error(
    "Set AUTH_SEED_PASSWORD to at least 8 characters with a letter and a number"
  );
}

await mongoose.connect(uri);
try {
  const result = await mongoose.connection.db.collection("users").updateMany(
    { passwordHash: { $not: /^\$2[aby]\$/ } },
    {
      $set: {
        passwordHash: await bcrypt.hash(password, 10),
        passwordChangedAt: null,
        resetOtp: null,
      },
    }
  );
  console.log(`Login seed: set the password on ${result.modifiedCount} account(s).`);
} finally {
  await mongoose.disconnect();
}
