import mongoose from "mongoose";

export const connectDb = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("File Service MongoDB connected");
    } catch (error) {
        console.error("File Service MongoDB connection error:", error.message);
        throw error;
    }
};