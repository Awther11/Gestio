import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { validate } from "../../middlewares/validate";
import { authenticate } from "../../middlewares/auth";
import * as controller from "./sales.controller";
import { createSaleSchema, listSalesSchema, saleIdSchema } from "./sales.schemas";

export const salesRoutes = Router();

salesRoutes.use(authenticate);

salesRoutes.get("/", validate(listSalesSchema), asyncHandler(controller.list));
salesRoutes.post("/", validate(createSaleSchema), asyncHandler(controller.create));
salesRoutes.get("/:id", validate(saleIdSchema), asyncHandler(controller.getById));
