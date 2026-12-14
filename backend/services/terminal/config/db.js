import mongoose from "mongoose";

export const connectDb = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("Terminal Service MongoDB connected");
    } catch (error) {
        console.error("Terminal Service MongoDB connection error:", error.message);
        throw error;
    }
};