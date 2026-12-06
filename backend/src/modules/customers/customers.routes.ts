import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { validate } from "../../middlewares/validate";
import { authenticate } from "../../middlewares/auth";
import * as controller from "./customers.controller";
import {
  createCustomerSchema,
  customerIdSchema,
  listCustomersSchema,
  updateCustomerSchema,
} from "./customers.schemas";

export const customersRoutes = Router();

customersRoutes.use(authenticate);

customersRoutes.get("/", validate(listCustomersSchema), asyncHandler(controller.list));
customersRoutes.post("/", validate(createCustomerSchema), asyncHandler(controller.create));

customersRoutes.get("/debtors", asyncHandler(controller.debtors));
customersRoutes.get("/:id", validate(customerIdSchema), asyncHandler(controller.getById));
customersRoutes.get("/:id/balance", validate(customerIdSchema), asyncHandler(controller.balance));
customersRoutes.patch("/:id", validate(updateCustomerSchema), asyncHandler(controller.update));
customersRoutes.delete("/:id", validate(customerIdSchema), asyncHandler(controller.remove));
