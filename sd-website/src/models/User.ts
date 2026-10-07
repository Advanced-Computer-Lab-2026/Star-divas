import mongoose, { Schema } from "mongoose";

const UserSchema = new Schema(
  {
    fullName: { type: String, required: true },
    email: { type: String, required: true },
    role: { type: String, required: true },
    accountStatus: { type: String, required: true },
    studentId: String,
    major: String,
    currentSemester: Number,
    academicStanding: String,
    assignedAdvisorId: String,
  },
  { collection: "users", strict: false, timestamps: true },
);

export const UserModel = mongoose.models.User ?? mongoose.model("User", UserSchema);