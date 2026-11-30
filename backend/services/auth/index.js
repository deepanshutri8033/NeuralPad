import express from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import { connectDb } from "./config/db.js";
import router from "./routes/auth.route.js";

dotenv.config();

const port = process.env.PORT || 8001;

const app = express();

app.use(express.json());
app.use(cookieParser());

app.use("/", router);

app.get("/", (req, res) => {
    res.json({
        message: "Hello from auth"
    });
});

const startServer = async () => {
    try {
        await connectDb();
        app.listen(port, () => {
            console.log(`auth started at ${port}`);
        });
    } catch (error) {
        console.error("Auth Service failed to start:", error);
    }
};

startServer();