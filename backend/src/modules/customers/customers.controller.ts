import { Request, Response } from "express";
import * as service from "./customers.service";
import { ListCustomersQuery } from "./customers.schemas";

export async function create(req: Request, res: Response) {
  res.status(201).json(await service.createCustomer(req.user!.id, req.body));
}

export async function list(req: Request, res: Response) {
  res.json(await service.listCustomers(req.user!.id, req.query as unknown as ListCustomersQuery));
}

export async function getById(req: Request, res: Response) {
  res.json(await service.getCustomerById(req.user!.id, req.params.id));
}

export async function update(req: Request, res: Response) {
  res.json(await service.updateCustomer(req.user!.id, req.params.id, req.body));
}

export async function remove(req: Request, res: Response) {
  await service.deleteCustomer(req.user!.id, req.params.id);
  res.status(204).send();
}

export async function balance(req: Request, res: Response) {
  res.json(await service.getCustomerBalance(req.user!.id, req.params.id));
}

export async function debtors(req: Request, res: Response) {
  res.json(await service.listDebtors(req.user!.id));
}
