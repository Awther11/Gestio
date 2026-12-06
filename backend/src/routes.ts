import { Router } from "express";
import { authRoutes } from "./modules/auth/auth.routes";
import { usersRoutes } from "./modules/users/users.routes";
import { productsRoutes } from "./modules/products/products.routes";
import { stockRoutes } from "./modules/stock/stock.routes";
import { customersRoutes } from "./modules/customers/customers.routes";
import { salesRoutes } from "./modules/sales/sales.routes";
import { paymentsRoutes } from "./modules/payments/payments.routes";
import { dashboardRoutes } from "./modules/dashboard/dashboard.routes";

export const routes = Router();

routes.get("/health", (_req, res) => res.json({ status: "ok" }));
routes.use("/auth", authRoutes);
routes.use("/users", usersRoutes);
routes.use("/products", productsRoutes);
routes.use("/stock", stockRoutes);
routes.use("/customers", customersRoutes);
routes.use("/sales", salesRoutes);
routes.use("/payments", paymentsRoutes);
routes.use("/dashboard", dashboardRoutes);
