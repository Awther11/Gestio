import { Request, Response } from "express";
import * as service from "./sales.service";
import { ListSalesQuery } from "./sales.schemas";

export async function create(req: Request, res: Response) {
  res.status(201).json(await service.createSale(req.user!.id, req.body));
}

export async function list(req: Request, res: Response) {
  res.json(await service.listSales(req.user!.id, req.query as unknown as ListSalesQuery));
}

export async function getById(req: Request, res: Response) {
  res.json(await service.getSaleById(req.user!.id, req.params.id));
}
