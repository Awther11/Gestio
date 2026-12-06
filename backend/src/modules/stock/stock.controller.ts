import { Request, Response } from "express";
import * as service from "./stock.service";
import { ListEntriesQuery } from "./stock.schemas";

export async function createEntry(req: Request, res: Response) {
  res.status(201).json(await service.createEntry(req.user!.id, req.body));
}

export async function listEntries(req: Request, res: Response) {
  res.json(await service.listEntries(req.user!.id, req.query as unknown as ListEntriesQuery));
}

export async function lowStock(req: Request, res: Response) {
  res.json(await service.listLowStock(req.user!.id));
}
