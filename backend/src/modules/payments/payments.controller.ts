import { Request, Response } from "express";
import * as service from "./payments.service";
import { ListPaymentsQuery } from "./payments.schemas";

export async function create(req: Request, res: Response) {
  res.status(201).json(await service.createPayment(req.user!.id, req.body));
}

export async function list(req: Request, res: Response) {
  res.json(await service.listPayments(req.user!.id, req.query as unknown as ListPaymentsQuery));
}
