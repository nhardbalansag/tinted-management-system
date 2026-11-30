export interface CustomerInput {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
}

export interface CustomerSummary {
  id: number;
  name: string;
  phone: string;
  email: string;
  vehicleCount: number;
}

export interface CustomerVehicleInput {
  make: string;
  model: string;
  year: number | null;
  plate: string | null;
  color: string;
  variantId: number | null;
  notes: string;
}

export interface CustomerVehicle extends CustomerVehicleInput {
  id: number;
  revision: number;
}

export interface CustomerProfile extends CustomerInput {
  id: number;
  revision: number;
  vehicles: CustomerVehicle[];
}

export interface CustomerServiceInput {
  vehicleId: number | null;
  serviceDate: string;
  service: string;
  reference: string;
  notes: string;
}

export interface CustomerServiceEntry extends Omit<CustomerServiceInput, 'vehicleId'> {
  id: number;
  vehicle: { id: number; make: string; model: string; plate: string | null } | null;
}
