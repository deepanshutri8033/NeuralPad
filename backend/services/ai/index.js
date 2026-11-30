import express from "express";
import dotenv from "dotenv";
import { connectDb } from "./config/db.js";
import router from "./routes/ai.routes.js";

dotenv.config();

const port = process.env.PORT || 8004;

const app = express();

app.use(express.json());
app.use("/", router);

const startServer = async () => {
    try {
        await connectDb();
        app.listen(port, () => {
            console.log(`AI Service started at ${port}`);
        });
    } catch (error) {
        console.error("AI Service failed to start:", error);
    }
};

startServer();
