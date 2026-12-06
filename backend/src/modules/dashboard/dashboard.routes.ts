import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { validate } from "../../middlewares/validate";
import { authenticate } from "../../middlewares/auth";
import * as controller from "./dashboard.controller";
import { dashboardSchema } from "./dashboard.schemas";

export const dashboardRoutes = Router();

dashboardRoutes.get("/", authenticate, validate(dashboardSchema), asyncHandler(controller.get));
