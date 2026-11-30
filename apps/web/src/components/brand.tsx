import { Layers3 } from 'lucide-react';

export function Brand() {
  return (
    <div className="brand" role="img" aria-label="Tint Shop Management">
      <div className="brand-mark"><Layers3 aria-hidden="true" size={21} strokeWidth={2.3} /></div>
      <div className="brand-copy" aria-hidden="true">
        <strong>Tint Shop</strong>
        <span>Management</span>
      </div>
    </div>
  );
}
