import { Router } from "express";
import rateLimit from "express-rate-limit";
import { asyncHandler } from "../../utils/asyncHandler";
import { validate } from "../../middlewares/validate";
import { authenticate } from "../../middlewares/auth";
import * as controller from "./auth.controller";
import { loginSchema, registerSchema, updateMeSchema } from "./auth.schemas";

export const authRoutes = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: { message: "Muitas tentativas. Tente novamente em alguns minutos." },
});

authRoutes.post("/register", authLimiter, validate(registerSchema), asyncHandler(controller.register));
authRoutes.post("/login", authLimiter, validate(loginSchema), asyncHandler(controller.login));
authRoutes.get("/me", authenticate, asyncHandler(controller.me));
authRoutes.patch("/me", authenticate, validate(updateMeSchema), asyncHandler(controller.updateMe));
