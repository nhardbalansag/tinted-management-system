export const auditActions = {
  created: 'Created', updated: 'Updated', deleted: 'Deleted', issued: 'Issued', revised: 'Revised',
  approved: 'Approved', declined: 'Declined', converted: 'Converted', scheduled: 'Scheduled', replanned: 'Replanned',
  started: 'Started', completed: 'Completed', cancelled: 'Cancelled', reversed: 'Reversed', posted: 'Posted',
  used: 'Used', returned: 'Returned', damaged: 'Damaged', waste: 'Recorded waste', countDecrease: 'Reduced stock count',
  refunded: 'Refunded', signedIn: 'Signed in', signInRejected: 'Sign-in rejected', signedOut: 'Signed out',
  passwordReset: 'Password reset', backupCreated: 'Backup prepared', restored: 'Restored',
} as const;

export const auditEntities = {
  owner: 'Owner account', backup: 'Database', material: 'Material', materialCategory: 'Material category', supplier: 'Supplier',
  vehicleMake: 'Vehicle make', vehicleModel: 'Vehicle model', vehicleTemplate: 'Vehicle template',
  servicePackage: 'Service package', laborRate: 'Labor rate', pricingDefaults: 'Pricing defaults',
  customer: 'Customer', customerVehicle: 'Customer vehicle', customerHistory: 'Customer service history',
  quotation: 'Quotation', job: 'Job order', stockReceipt: 'Stock receipt', stockMovement: 'Stock movement',
  payment: 'Customer payment', supplierPayment: 'Supplier payment', expenseCategory: 'Expense category', expense: 'Expense',
} as const;

export const auditActors = { owner: 'Owner', system: 'System' } as const;

export type AuditAction = keyof typeof auditActions;
export type AuditEntity = keyof typeof auditEntities;
export type AuditActor = keyof typeof auditActors;

export interface AuditEntry {
  id: number;
  occurredAt: number;
  actor: AuditActor;
  action: AuditAction;
  entity: AuditEntity;
  entityId: number | null;
  relatedId: number | null;
}
