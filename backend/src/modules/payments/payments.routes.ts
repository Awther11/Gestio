import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { validate } from "../../middlewares/validate";
import { authenticate } from "../../middlewares/auth";
import * as controller from "./payments.controller";
import { createPaymentSchema, listPaymentsSchema } from "./payments.schemas";

export const paymentsRoutes = Router();

paymentsRoutes.use(authenticate);

paymentsRoutes.get("/", validate(listPaymentsSchema), asyncHandler(controller.list));
paymentsRoutes.post("/", validate(createPaymentSchema), asyncHandler(controller.create));
