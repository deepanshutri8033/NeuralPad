import express from "express";
import dotenv from "dotenv"
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import proxy from "express-http-proxy";
dotenv.config();
import { protect } from "./middleware/protect.js";
import { getCurrentUser } from "./controllers/user.controller.js";
import { proxyWithHeader } from "./utils/proxyWithHeader.js";
const port=process.env.PORT||8000
const app = express();
app.use(cors({
    origin:process.env.FRONTEND_URL,
    credentials:true
}));
app.use(cookieParser());
app.use(morgan("dev"))
app.use("/api/auth",proxy(process.env.AUTH_SERVICE))
app.use("/api/project", protect,proxyWithHeader(process.env.PROJECT_SERVICE));
app.use("/api/file", protect,proxyWithHeader(process.env.FILE_SERVICE));
app.use("/api/ai", protect,proxyWithHeader(process.env.AI_SERVICE || "http://localhost:8004"));
app.get("/api/me",protect,getCurrentUser)
app.get("/",(req,res)=>{
    res.json({"message":"HEllo from gateway"})
})
app.listen(port,()=>{
    console.log(`Gateway strted at ${port}`)
})
