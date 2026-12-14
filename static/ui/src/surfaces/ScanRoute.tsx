// The packet check lives in ./scan (built separately). Until that file exists the build still works:
// import.meta.glob returns an empty map and a short placeholder is shown instead.
import { Suspense, lazy, type ComponentType } from 'react';
import { Spinner } from '../components/ui';
import { Phone } from '../components/icons';

type ScanProps = { gtin?: string; job?: string };
const loaders = import.meta.glob<{ default: ComponentType<ScanProps> }>('../scan/ScanPage.tsx');
const loader = loaders['../scan/ScanPage.tsx'];
const ScanPage = loader ? lazy(loader) : null;

function Placeholder({ gtin, job }: ScanProps) {
  return (
    <div className="mc-empty">
      <Phone size={40} />
      <h1 className="mc-h2">Packet check</h1>
      <p className="mc-p mc-subtle">
        The camera check is not in this build yet.{gtin ? ` Barcode ${gtin}` : ''}
        {job ? ` for ${job}` : ''}
      </p>
    </div>
  );
}

export function ScanRoute(props: ScanProps) {
  if (!ScanPage) return <Placeholder {...props} />;
  return (
    <Suspense fallback={<Spinner label="Loading the packet check" />}>
      <ScanPage {...props} />
    </Suspense>
  );
}
