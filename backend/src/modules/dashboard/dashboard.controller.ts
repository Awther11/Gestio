import { Request, Response } from "express";
import * as service from "./dashboard.service";
import { DashboardQuery } from "./dashboard.schemas";

export async function get(req: Request, res: Response) {
  const { data } = req.query as unknown as DashboardQuery;
  res.json(await service.getDashboard(req.user!.id, data));
}
