"use client";

import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { payload } from "./api-client";
import { formField } from "./form-field";
import { StatusPill } from "./status-pill";
import type { Invoice, Patient, Payment } from "./types";

export function BillingPanel({
  base,
  branchId,
  role,
  patients,
  invoices,
  onSubmit,
  onRecordPayment,
  onStartCheckout,
  onRequestRefund,
  onReviewRefund,
}: {
  base: string;
  branchId: string;
  role: string;
  patients: Patient[];
  invoices: Invoice[];
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    path: string,
    success: string,
    options?: { method?: string; body?: unknown },
  ) => Promise<void>;
  onRecordPayment: (invoice: Invoice) => Promise<void>;
  onStartCheckout: (invoice: Invoice) => Promise<void>;
  onRequestRefund: (invoice: Invoice, payment: Payment, remainingPaise: number) => Promise<void>;
  onReviewRefund: (refundId: string, decision: "APPROVE" | "REJECT") => Promise<void>;
}) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Create an invoice</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="module-form module-form-wide"
            onSubmit={(event) => {
              const data = payload(event.currentTarget);
              void onSubmit(event, `${base}/invoices`, "Invoice created.", {
                body: {
                  branchId,
                  patientId: data.patientId,
                  items: [{ description: data.description, quantity: 1, unitPrice: Number(data.unitPrice) }],
                  discount: Number(data.discount || 0),
                  taxRate: Number(data.taxRate || 0),
                },
              });
            }}
          >
            <label className="field">
              Patient
              <Select name="patientId" required defaultValue="">
                <option value="" disabled>Select patient</option>
                {patients.map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.patientNumber} · {patient.fullName}
                  </option>
                ))}
              </Select>
            </label>
            {formField("Service", "description", "text", true)}
            {formField("Amount (INR)", "unitPrice", "number", true)}
            {formField("Discount (INR)", "discount", "number")}
            {formField("Tax rate (%)", "taxRate", "number")}
            <Button type="submit" className="self-end mb-1.5 w-full">Create invoice</Button>
          </form>
        </CardContent>
      </Card>
      <Card className="mt-3">
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
          <span className="muted-copy tabular-nums">{invoices.length} records</span>
        </CardHeader>
        <CardContent>
          {invoices.length ? (
            <Table label="Invoices">
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Patient</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="num-col">Total</TableHead>
                  <TableHead className="num-col">Due</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell>
                      <strong className="mono">{invoice.invoiceNumber}</strong>
                    </TableCell>
                    <TableCell>
                      <strong>{invoice.patient.fullName}</strong>
                      <small><span className="code-chip">{invoice.patient.patientNumber}</span></small>
                    </TableCell>
                    <TableCell>
                      <StatusPill status={invoice.status} />
                    </TableCell>
                    <TableCell className="num-col">₹{invoice.total}</TableCell>
                    <TableCell className="num-col">
                      <strong style={{ color: Number(invoice.outstanding) > 0 ? "var(--warning-ink)" : "var(--success-ink)" }}>
                        ₹{invoice.outstanding}
                      </strong>
                    </TableCell>
                    <TableCell className="action-cell">
                      {Number(invoice.outstanding) > 0 ? (
                        <div className="button-group">
                          <Button size="xs" type="button" onClick={() => void onRecordPayment(invoice)}>
                            Record cash
                          </Button>
                          <Button
                            size="xs"
                            variant="outline"
                            type="button"
                            onClick={() => void onStartCheckout(invoice)}
                          >
                            Online checkout
                          </Button>
                        </div>
                      ) : (
                        <span className="muted-copy">Settled</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="empty-state">
              <strong>No invoices created yet</strong>
              <span>Create an invoice above to record cash or Razorpay payments.</span>
            </div>
          )}
          {invoices.some((invoice) => invoice.refunds.some((refund) => refund.status === "PENDING")) && (
            <div className="refund-queue">
              <h3>Refund approvals</h3>
              {invoices.flatMap((invoice) =>
                invoice.refunds
                  .filter((refund) => refund.status === "PENDING")
                  .map((refund) => (
                    <article className="list-row" key={refund.id}>
                      <div>
                        <strong>
                          <span className="code-chip">{invoice.invoiceNumber}</span> · ₹{refund.amount}
                        </strong>
                        <span>{refund.reason}</span>
                      </div>
                      {["OWNER", "ORG_ADMIN"].includes(role) && (
                        <div className="button-group">
                          <Button size="xs" type="button" onClick={() => void onReviewRefund(refund.id, "APPROVE")}>
                            Approve
                          </Button>
                          <Button
                            size="xs"
                            variant="outline"
                            type="button"
                            onClick={() => void onReviewRefund(refund.id, "REJECT")}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </article>
                  )),
              )}
            </div>
          )}
          {["OWNER", "ORG_ADMIN", "BRANCH_MANAGER", "ACCOUNTANT"].includes(role) &&
            invoices.some((invoice) => invoice.payments.some((payment) => payment.status === "COMPLETED")) && (
              <div className="refund-queue">
                <h3>Request a refund</h3>
                {invoices.flatMap((invoice) =>
                  invoice.payments
                    .filter((payment) => payment.status === "COMPLETED")
                    .map((payment) => {
                      const reservedPaise = invoice.refunds
                        .filter(
                          (refund) =>
                            refund.paymentId === payment.id &&
                            ["PENDING", "PROCESSING", "REFUNDING", "REFUNDED"].includes(refund.status),
                        )
                        .reduce((sum, refund) => sum + Math.round(Number(refund.amount) * 100), 0);
                      const remainingPaise = Math.round(Number(payment.amount) * 100) - reservedPaise;
                      return remainingPaise > 0 ? (
                        <article className="list-row" key={payment.id}>
                          <div>
                            <strong className="tabular-nums">
                              <span className="code-chip">{invoice.invoiceNumber}</span> · ₹{(remainingPaise / 100).toFixed(2)} refundable
                            </strong>
                            <span>{payment.method.replaceAll("_", " ")}</span>
                          </div>
                          <Button
                            size="xs"
                            variant="outline"
                            type="button"
                            onClick={() => void onRequestRefund(invoice, payment, remainingPaise)}
                          >
                            Request refund
                          </Button>
                        </article>
                      ) : null;
                    }),
                )}
              </div>
            )}
        </CardContent>
      </Card>
    </>
  );
}
