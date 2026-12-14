import express from "express";
import { login, logout } from "../contollers/auth.controller.js";


const router = express.Router()

router.post("/login", login)
router.get("/logout", logout);
router.post("/logout", logout);
export default router;