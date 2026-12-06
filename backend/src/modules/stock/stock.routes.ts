import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { validate } from "../../middlewares/validate";
import { authenticate } from "../../middlewares/auth";
import * as controller from "./stock.controller";
import { createEntrySchema, listEntriesSchema } from "./stock.schemas";

export const stockRoutes = Router();

stockRoutes.use(authenticate);

stockRoutes.get("/low", asyncHandler(controller.lowStock));
stockRoutes.get("/entries", validate(listEntriesSchema), asyncHandler(controller.listEntries));
stockRoutes.post("/entries", validate(createEntrySchema), asyncHandler(controller.createEntry));
