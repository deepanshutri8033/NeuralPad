import mongoose from "mongoose";

export const connectDb = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("AI Service MongoDB connected");
    } catch (error) {
        console.error("AI Service MongoDB connection error:", error.message);
        throw error;
    }
};