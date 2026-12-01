import { Car, Factory } from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { CatalogLoadError } from '../materials/catalog-controls.js';
import { Directory } from '../materials/directories.js';
import { useVehicleOptions, vehicleMakeResource, vehicleModelResource } from './vehicle-api.js';

export function VehicleLayout() {
  return (
    <div className="catalog-workspace">
      <div className="page-heading">
        <div><h1>Vehicles</h1><p>Save the window measurements your shop uses for each vehicle.</p></div>
      </div>
      <nav className="catalog-tabs" aria-label="Vehicle sections">
        <NavLink to="/vehicles" end>Templates</NavLink>
        <NavLink to="/vehicles/reference">Philippine catalog</NavLink>
        <NavLink to="/vehicles/makes">Makes</NavLink>
        <NavLink to="/vehicles/models">Models</NavLink>
      </nav>
      <Outlet />
    </div>
  );
}

export function MakeDirectory() {
  return <Directory entity="Make" title="Makes" description="Manage the manufacturers in your vehicle catalog."
    icon={<Factory size={19} aria-hidden="true" />} resource={vehicleMakeResource}
    fields={[{ name: 'name', label: 'Make name', max: 100, required: true }]} columns={[]} />;
}

export function ModelDirectory() {
  const options = useVehicleOptions();
  if (options.isPending) return <p className="catalog-empty" role="status">Loading vehicle makes…</p>;
  if (options.isError) return <CatalogLoadError error={options.error} retry={() => void options.refetch()} />;
  const makes = options.data.makes;

  return <Directory entity="Model" title="Models" description="Organize vehicle models by make."
    icon={<Car size={19} aria-hidden="true" />} resource={vehicleModelResource}
    addBlockedMessage={makes.length ? undefined : 'Add a make first.'}
    fields={[
      { name: 'name', label: 'Model name', max: 100, required: true },
      { name: 'makeId', label: 'Make', required: true, options: makes.map(({ id, name }) => ({ value: id, label: name })) },
    ]}
    columns={[{ label: 'Make', content: (model) => model.makeName }]} />;
}
