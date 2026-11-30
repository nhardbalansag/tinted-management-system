export function customerVehicleName(vehicle: { make: string; model: string; plate: string | null }) {
  return vehicle.make + ' ' + vehicle.model + (vehicle.plate ? ' · ' + vehicle.plate : '');
}
